#!/usr/bin/env node
// test-jeux-deux-versions.mjs — 01/01/2027 : quinze jeux existent en deux versions, avec et sans internet (spaces.js, exerciseFor). L'adulte doit
// trouver les mêmes onglets dans les deux. Depuis la 10.22, avec internet, C.3 avait perdu « En vrai » et Q.1 « Nomme », et aucun contrôle ne le voyait.
//   A : les mêmes onglets, et le même contenu dans l'onglet de l'adulte ;  B : les autres choix de l'adulte, avec les écarts connus, nommés un par un ;
//   C : les notes de C.3 et de Q.1 comptent pareil ;  D : un objectif déjà atteint le reste ;  E : une montée de niveau ne chasse pas l'adulte de son onglet.
// Les vrais jeux sont ouverts dans la fausse page, comme une famille les ouvre. Node seul. Enfant inventé, aucune donnée de famille.
// RACINE=/autre/copie essaie une autre version de l'application (celle d'avant doit être rouge). PARTIE=A,C n'essaie que ces parties.
import assert from 'node:assert/strict';
import path from 'node:path';
const { ROOT, journal, attendre, jusque, tables, rejets, avancerHeure } = await import('./fausse-page-j.mjs');
const M = (f) => import(path.join(ROOT, f));
// Les minuteurs de l'application sont comptés : « fini » et « repos » regardent un état, jamais une durée.
const minuteurs = new Map(); const reveils = new Set(); const vrais = { setTimeout, clearTimeout, setInterval, clearInterval };
globalThis.setTimeout = (f, ms = 0, ...a) => { const id = vrais.setTimeout(() => { minuteurs.delete(id); f(...a); }, ms); minuteurs.set(id, ms); return id; };
globalThis.setInterval = (...a) => { const id = vrais.setInterval(...a); reveils.add(id); return id; };
globalThis.clearTimeout = (id) => { minuteurs.delete(id); reveils.delete(id); vrais.clearTimeout(id); }; globalThis.clearInterval = globalThis.clearTimeout;
const LIMITE = 60000; const voir = async (test, quoi) => { assert.ok(await jusque(test, LIMITE), quoi); };
const enRoute = () => { const n = process.getActiveResourcesInfo().filter((x) => !/Wrap$/.test(x)); return n.some((x) => x !== 'Timeout') || n.length > [...minuteurs.keys(), ...reveils].filter((t) => t.hasRef()).length; };
const fini = async () => { do await attendre(0); while (enRoute()); };
const repos = async () => { for (const fin = Date.now() + LIMITE; ;) { await fini(); if (!minuteurs.size) return; assert.ok(Date.now() < fin, `des minuteurs sans fin : ${[...minuteurs.values()].join()}`); } };

const speech = await M('speech.js'); const S = await M('modules/section-i18n.js'); const E = await M('modules/ecran-arabe.js'); const db = await M('db.js');
const langues = await M('modules/languages.js'); const niveaux = await M('modules/levels.js'); const { defaultCards } = await M('data.js'); const W = await M('modules/widgets.js');
const { createNavigator, evaluateAll } = await M('modules/spaces.js'); const { h } = await M('modules/util.js'); const aba = await M('modules/aba.js'); const contenu = await M('modules/content.js');
const { ONLINE_EXERCISES } = await M('modules/ex-online.js'); const { rateFromOutcome } = await M('modules/auto-rating.js'); const recompenses = await M('modules/rewards-kids.js'); const { ATTEINTS_KEY } = await M('modules/objectifs-atteints.js');
const cards = defaultCards(); speech.setCardCatalog(cards); await aba.loadContext(); await niveaux.loadLevels();
const vue = h('main', {}); document.body.append(vue);
const state = { lang: 'fr', parent: false, cards, onlyReviewed: false, space: 'session' };
const nav = createNavigator({ container: vue, state, goHome() {} });
const LANGUES = langues.LANGS.flatMap((l) => (l.code === 'dr' ? [['dr', 'arabe'], ['dr', 'latin']] : [[l.code, 'arabe']]));
const langue = async (l, ecriture = 'arabe') => { langues.setDarijaScript(ecriture); S.setActiveLang(l); state.lang = l; await E.syncArabicScreen(l); await speech.loadDefaultVoices(); };
const ouvrir = async (id, { parent = false, enLigne = false } = {}) => { nav.leave(); state.parent = parent; navigator.onLine = enLigne; nav.openGoal(id); await voir(() => vue.querySelector('.exercise-body'), `${id} s’ouvre`); await fini(); journal.length = 0; };
const corps = () => vue.querySelector('.exercise-body'); const onglets = () => corps().querySelectorAll('.seg button'); const ongletOuvert = () => onglets().findIndex((b) => b.classList.contains('active'));
const toucher = async (b) => { assert.ok(b, 'le bouton existe'); await voir(() => !b.disabled, 'le bouton se touche'); avancerHeure(2000); if (b.classList.contains('choice') && b.onclick) b.onclick({ currentTarget: b, target: b, preventDefault() {} }); else b.click(); await fini(); }; // C.3 lit currentTarget
// La fenêtre de l'autocollant, restée ouverte, bloque toutes les étoiles : l'enfant choisit, et chaque essai repart d'étoiles vides.
const { perChildKey } = await M('modules/child-profiles.js');
const choisirAutocollant = async () => { await repos(); const f = document.body.querySelector('.kid-overlay'); if (!f) return; for (const c of ['.theme-tile', '.sticker-pick']) await toucher(f.querySelector(c)); await toucher(f.querySelectorAll('.picker-body button').at(-1)); await repos(); };
const vider = async () => { nav.leave(); W.stopAllChoiceTimers(); await choisirAutocollant(); document.body.querySelectorAll('.level-toast').forEach((x) => x.remove()); globalThis.KalimatiStorage.setItem(perChildKey('kalimati-rewards-v1'), '{}'); assert.equal(recompenses.rewardState().total, 0); for (const t of tables.values()) t.clear(); state.parent = false; await niveaux.loadLevels(); await langue('fr'); journal.length = 0; };
const essais = async (id) => (await db.getAllTrials()).filter((t) => t.goalId === id).sort((a, b) => a.ts - b.ts);
const JOUR = 86400000; const jourDe = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let numero = 0; const note = (goalId, result, item, meta, ts) => { numero += 1; return { id: `n${numero}`, goalId, result, item, prompt: null, ts: ts + numero, day: jourDe(ts + numero), week: '2026-W01', meta, intervenant: 'parents', environment: 'home', reinforcer: null }; };

const parties = (process.env.PARTIE || 'A,B,C,D,E').split(','); let bons = 0; const rates = [];
async function essai(partie, nom, fn) {
  if (!parties.includes(partie)) return;
  await vider();
  try { await fn(); bons += 1; console.log(`✅ ${partie} ${nom}`); } catch (e) { rates.push(nom); console.log(`❌ ${partie} ${nom}\n   ${String(e?.stack || e).split('\n').slice(0, 6).join('\n   ')}`); }
}
const QUINZE = ['B.1', 'B.2', 'B.3', 'B.4', 'B.5', 'B.6', 'C.2', 'C.3', 'C.4', 'G.1', 'Q.1', 'R.1', 'R.2', 'T.2', 'T.3'];
const DEUX = { 'C.3': ['📱 Sur l’écran', '🧍 En vrai'], 'Q.1': ['👉 Montre-moi', '🗣️ Nomme'] }; // les seuls de ces jeux qui ont des onglets

// ==================== A. Les onglets ====================
await essai('A', 'les quinze jeux, dans toutes les langues, cadenas ouvert et fermé : les mêmes onglets avec et sans internet', async () => {
  assert.deepEqual(Object.keys(ONLINE_EXERCISES).sort(), [...QUINZE].sort(), 'un jeu de plus en deux versions doit entrer dans ce contrôle');
  const ecarts = [];
  for (const [l, ecriture] of LANGUES) { await langue(l, ecriture); for (const parent of [true, false]) for (const id of QUINZE) {
    const vus = []; for (const enLigne of [false, true]) { await ouvrir(id, { parent, enLigne }); vus.push(onglets().map((b) => b.textContent)); if (onglets().length) assert.equal(ongletOuvert(), 0, `${id} s’ouvre sur le jeu de l’enfant`); }
    if (JSON.stringify(vus[0]) !== JSON.stringify(vus[1])) ecarts.push(`${id}, ${l} ${ecriture}, cadenas ${parent ? 'ouvert' : 'fermé'} : sans internet [${vus[0]}], avec [${vus[1]}]`);
    if (l === 'fr') assert.deepEqual(vus[0], DEUX[id] || [], id);
  } }
  assert.deepEqual(ecarts, [], `${ecarts.length} écarts`);
});

await essai('A', 'les mêmes onglets à tous les niveaux, du premier au dernier palier', async () => {
  for (const niveau of [1, 60, 160, 320, 520, 800, 1000]) for (const id of QUINZE) { const vus = [];
    for (const enLigne of [false, true]) { await niveaux.setLevel(id, niveau); await ouvrir(id, { parent: true, enLigne }); assert.equal(niveaux.levelOf(id).currentLevel, niveau); vus.push(onglets().map((b) => b.textContent)); }
    assert.deepEqual(vus, [DEUX[id] || [], DEUX[id] || []], `${id}, niveau ${niveau}`); }
});

// La version enrichie n'est pas perdue en chemin : avec internet, l'essai de l'enfant écrit ce que seule cette version écrit.
const jouer = async (id) => { const avant = (await essais(id)).length; for (let i = 0; i < 12 && (await essais(id)).length === avant; i += 1) { const l = corps().querySelectorAll('.choice').filter((x) => !x.disabled && !x.classList.contains('picked')); if (l.length) await toucher(l[i % l.length]); await fini(); } const tous = await essais(id); assert.equal(tous.length, avant + 1, `${id} : l’essai est noté`); return tous.at(-1); };
await essai('A', 'le premier onglet reste celui de chaque version : plus riche avec internet, d’origine sans', async () => {
  for (const [id, riche] of [['C.3', (m) => Number.isFinite(m.level) && !m.clickOrder], ['Q.1', (m) => Boolean(m.modelCase && m.answerCase)]]) for (const enLigne of [false, true]) { await vider(); await ouvrir(id, { enLigne }); const { meta } = await jouer(id); assert.equal(riche(meta), enLigne, `${id} ${enLigne ? 'avec' : 'sans'} internet : ${JSON.stringify(meta)}`); }
});

// L'onglet de l'adulte, vu par lui : ses boutons, sa liste de consignes, ses notes. La lettre de « Nomme » est tirée au sort : elle est mise à part.
const adulte = () => { const c = corps(); const lettre = c.querySelector('.letter-card'); return { boutons: c.querySelectorAll('button').map((b) => b.textContent.trim()), listes: c.querySelectorAll('select').map((s) => s.querySelectorAll('option').map((o) => o.textContent)), notes: c.querySelectorAll('.rating-adult').length, textes: c.querySelectorAll('p').map((p) => p.textContent), lettre: Boolean(lettre?.textContent.trim()) }; };
await essai('A', '« En vrai » et « Nomme » : le même contenu avec et sans internet, dans toutes les langues ; toutes les consignes y sont, et la consigne choisie se dit', async () => {
  for (const [l, ecriture] of LANGUES) { await langue(l, ecriture); for (const parent of [true, false]) for (const id of Object.keys(DEUX)) {
    const vus = []; for (const enLigne of [false, true]) { await ouvrir(id, { parent, enLigne }); await toucher(onglets()[1]); assert.equal(ongletOuvert(), 1); vus.push(adulte()); }
    assert.deepEqual(vus[1], vus[0], `${id}, ${l} ${ecriture}`); assert.equal(vus[1].notes, 1, 'l’adulte peut noter'); if (id === 'C.3') assert.equal(vus[1].listes[0].length, contenu.TWO_STEP_REAL.length); else assert.ok(vus[1].lettre);
  } }
  // La consigne 631, acceptée par Aziz le 01/01/2027 : avec internet aussi, choisie dans la liste, elle est dite par la voix enregistrée, pas par le téléphone.
  await langue('dr'); const dites = {}; for (const enLigne of [false, true]) {
    await ouvrir('C.3', { enLigne }); await toucher(onglets()[1]); const liste = corps().querySelector('select'); assert.ok(contenu.TWO_STEP_REAL.includes('Range le crayon et assieds-toi')); liste.value = 'Range le crayon et assieds-toi'; (liste.onchange || ((e) => liste.dispatchEvent(e)))({ target: liste });
    journal.length = 0; await toucher(liste.closest('.row').querySelectorAll('button')[0]); await repos(); dites[enLigne] = journal.map((x) => ({ ...x, ts: undefined, heure: undefined }));
  }
  assert.ok(dites.true.length, 'la consigne se dit'); assert.deepEqual(dites.true, dites.false); assert.ok(dites.true.every((x) => x.voix === 'dr' && x.id), `par la voix enregistrée : ${JSON.stringify(dites.true)}`);
});

await essai('A', '« Nomme » : une autre lettre vient après la note de l’adulte, et avec « Encore » quand le cadenas est fermé, avec et sans internet', async () => {
  for (const enLigne of [false, true]) for (const parent of [true, false]) { await ouvrir('Q.1', { parent, enLigne }); await toucher(onglets()[1]); const vues = new Set(); const lettre = () => corps().querySelector('.letter-card').textContent;
    for (let i = 0; i < 12; i += 1) { vues.add(lettre()); const b = parent ? corps().querySelector('.rating-adult .rate-minus') : corps().querySelectorAll('button').find((x) => !x.closest('.seg') && !x.closest('.rating-adult')); await toucher(b); await repos(); } assert.ok(vues.size > 2, `${enLigne ? 'avec' : 'sans'} internet, cadenas ${parent ? 'ouvert' : 'fermé'} : ${[...vues]}`); }
});

// ==================== B. Les autres choix de l'adulte ====================
// Écarts connus et PAS réparés (suivi K-297) : avec internet, l'adulte ne choisit plus lui-même. Ils sont nommés ici pour qu'un sixième se voie, et pour
// que cette liste ne mente pas : un jeu réparé doit en sortir.
const PERDUS = {
  'B.2': { quoi: 'choisir le puzzle', sans: { listes: 1 }, avec: { listes: 0 } },
  'B.3': { quoi: 'choisir la tour ou la suite de formes', sans: { boutons: ['🧱 Nouvelle tour', '🔺 Suite de formes'] }, avec: { boutons: ['🔀 Nouveau modèle'] } },
  'R.1': { quoi: 'choisir le nombre à compter', sans: { listes: 1 }, avec: { listes: 0 } },
  'T.2': { quoi: 'choisir le mot', sans: { listes: 3 }, avec: { listes: 2 } },
  'T.3': { quoi: 'choisir le mot', sans: { listes: 1 }, avec: { listes: 0 } },
};
await essai('B', 'les listes, les cases, les boutons et les notes de l’adulte : pareils avec et sans internet, sauf les cinq écarts connus, décrits un par un', async () => {
  // Les images et les jetons changent à chaque tirage : seuls comptent les boutons écrits avec des mots, ni une réponse ni un jeton à déplacer.
  const choix = () => { const c = corps(); return { listes: c.querySelectorAll('select').length, cases: c.querySelectorAll('input').map((i) => i.type || i.getAttribute('type')), notes: c.querySelectorAll('.rating-adult').length, boutons: c.querySelectorAll('button').filter((b) => /\p{L}{3}/u.test(b.textContent) && !b.closest('.choices') && !b.closest('.rating-adult')).map((b) => b.textContent.trim()) }; };
  for (const id of QUINZE) { const vus = []; for (const enLigne of [false, true]) { await ouvrir(id, { parent: true, enLigne }); vus.push(choix()); }
    // B.2 : le même bouton a deux noms (« Nouveau puzzle », « Autre puzzle »). Ce n'est pas un choix perdu.
    for (const v of vus) v.boutons = v.boutons.map((x) => x.replace('🔀 Nouveau puzzle', '🔀 Autre puzzle'));
    const { sans = {}, avec = {} } = PERDUS[id] || {}; const pareil = (v) => Object.fromEntries(Object.entries(v).filter(([c]) => !(c in sans))); const ecart = (v) => Object.fromEntries(Object.entries(v).filter(([c]) => c in sans));
    assert.deepEqual(pareil(vus[1]), pareil(vus[0]), `${id} : un écart nouveau est un défaut`); assert.deepEqual([ecart(vus[0]), ecart(vus[1])], [sans, avec], `${id} : l’écart connu a changé ; réparé, ce jeu doit sortir de la liste PERDUS`); }
});

// ==================== C. Les notes ====================
const SANS = ['id', 'ts', 'updatedAt']; const PLACE = ['session', 'rank', 'firstOfDay']; // la place de l'essai dans la séance : les deux familles de cet essai se suivent dans la même
const nue = (t) => ({ ...Object.fromEntries(Object.entries(t).filter(([c]) => !SANS.includes(c))), meta: Object.fromEntries(Object.entries(t.meta).filter(([c]) => !PLACE.includes(c))) });
await essai('C', '« En vrai » et « Nomme » : une note s’écrit pareil avec et sans internet, compte pareil pour l’objectif, l’étoile et le niveau', async () => {
  for (const id of Object.keys(DEUX)) { const bilans = [];
    for (const enLigne of [false, true]) {
      // Les deux familles ont la même histoire (soixante vieux essais) : le niveau regarde les derniers essais, gardés en mémoire d'une famille à l'autre.
      await vider(); for (let i = 0; i < 60; i += 1) await db.addTrial(note(id, 'minus', 'vieux', { mode: 'ecran' }, Date.now() - 40 * JOUR)); await niveaux.loadLevels();
      await ouvrir(id, { parent: true, enLigne }); await toucher(onglets()[1]); let etoiles = 0;
      for (let i = 0; i < 14; i += 1) { await toucher(corps().querySelector(`.rating-adult ${i === 12 ? '.rate-minus' : '.rate-plus'}`)); await repos(); etoiles = Math.max(etoiles, recompenses.rewardState().total); await choisirAutocollant(); }
      const notes = (await essais(id)).slice(60).map(nue); assert.equal(notes.length, 14, `${id} : quatorze notes`); for (const n of notes) assert.equal(n.meta.mode, id === 'C.3' ? 'reel' : 'expressif');
      if (id === 'Q.1') notes.forEach((n) => { assert.equal(n.item, n.meta.target); delete n.item; delete n.meta.target; }); // la lettre est tirée au sort
      const { results } = await evaluateAll(); const { status, pct } = results.get(id); bilans.push({ notes, objectif: id === 'C.3' ? [status, pct] : status, niveau: niveaux.levelOf(id).currentLevel, etoiles });
    }
    assert.deepEqual(bilans[1], bilans[0], id); if (id === 'C.3') assert.equal(bilans[1].objectif[0], 'done', 'huit sur dix, l’objectif de C.3 est atteint avec « En vrai »'); assert.equal(bilans[1].niveau, 1, 'n° 61 : ces notes ne font plus bouger le niveau (test-note-de-l-adulte.mjs)'); assert.ok(bilans[1].etoiles > 0, 'une étoile se gagne');
  }
});

// ==================== D. Un objectif déjà atteint ====================
await essai('D', 'un objectif atteint sans l’onglet de l’adulte le reste, avec sa date ; ouvrir le nouvel onglet n’écrit rien ; des « pas encore » disent au plus « à consolider »', async () => {
  const LETTRES = ['A', 'M', 'S', 'I', 'R', 'O', 'L', 'U', 'F', 'N']; const le = (n) => Date.now() - n * JOUR;
  const histoires = { 'Q.1': [9, 8, 7].flatMap((n) => LETTRES.map((x) => note('Q.1', 'plus', x, { mode: 'receptif' }, le(n)))), 'C.3': Array.from({ length: 10 }, (_, i) => note('C.3', 'plus', `a${i}>b`, { mode: 'ecran' }, le(7))) };
  for (const [id, histoire] of Object.entries(histoires)) {
    await vider(); for (const t of histoire) await db.addTrial(t); await niveaux.loadLevels(); const lire = async () => { const r = (await evaluateAll()).results.get(id); return [r.status, r.day]; };
    const avant = await lire(); assert.deepEqual(avant, ['done', jourDe(le(7))], `${id} : atteint en regardant l’écran seulement`);
    for (const enLigne of [false, true]) { await ouvrir(id, { parent: true, enLigne }); await toucher(onglets()[1]); await toucher(onglets()[0]); await toucher(onglets()[1]); await repos(); }
    assert.equal((await essais(id)).length, histoire.length, 'ouvrir un onglet n’écrit aucune note'); assert.deepEqual(await lire(), avant);
    for (let i = 0; i < 10; i += 1) { await toucher(corps().querySelector('.rating-adult .rate-minus')); await repos(); }
    assert.deepEqual(await lire(), avant, `${id} : dix « pas encore » plus tard, toujours atteint, même date`); assert.equal((await evaluateAll()).results.get(id).aConsolider, id === 'C.3', `${id} : l’adulte lit « à consolider » pour C.3 ; pour les lettres, nommer n’enlève rien à ce qui est montré (n° 61)`); assert.equal((await db.getSetting(ATTEINTS_KEY)).atteints[id].jour, avant[1]);
  }
});

// ==================== E. La montée de niveau ====================
// 01/01/2027 (n° 61) : les notes de l'adulte ne font plus monter le niveau. Il monte encore pendant qu'il est dans son onglet : la dernière réussite de
// l'enfant à l'écran vient d'être notée, ou une note de l'écran vient d'être corrigée, ou reçue d'un autre téléphone.
const monterAEcran = async (id, { calme = true } = {}) => { const debut = niveaux.levelOf(id).currentLevel; for (let i = 0; i < 60 && niveaux.levelOf(id).currentLevel === debut; i += 1) await rateFromOutcome(id, { erred: false, helped: false }, { item: `e${i % 10}`, meta: { mode: id === 'C.3' ? 'ecran' : 'receptif' } }); await fini(); if (calme) await repos(); };
await essai('E', 'une montée de niveau pendant « En vrai » ou « Nomme » laisse l’adulte dans son onglet, avec la consigne choisie, sans parler à sa place ; l’autre onglet prend le nouveau niveau', async () => {
  for (const id of Object.keys(DEUX)) for (const enLigne of [false, true]) {
    await vider(); await ouvrir(id, { parent: true, enLigne }); await toucher(onglets()[1]); const liste = corps().querySelector('select'); if (liste) { liste.value = contenu.TWO_STEP_REAL[2]; liste.onchange?.({ target: liste }); }
    const avant = niveaux.levelOf(id).currentLevel; const dire = `${id} ${enLigne ? 'avec' : 'sans'} internet`;
    for (let i = 0; i < 12; i += 1) { await toucher(corps().querySelector('.rating-adult .rate-plus')); await repos(); assert.equal(ongletOuvert(), 1, `${dire} : chassé de l’onglet après ${i + 1} réussites`); await choisirAutocollant(); }
    await monterAEcran(id); assert.equal(ongletOuvert(), 1, `${dire} : chassé de l’onglet par la montée`); assert.ok(niveaux.levelOf(id).currentLevel > avant, `${dire} : le niveau est monté`); if (liste) { assert.equal(corps().querySelector('select'), liste, 'la même liste'); assert.equal((await essais(id)).filter((t) => t.meta.mode === 'reel').at(-1).item, contenu.TWO_STEP_REAL[2], 'la consigne choisie reste'); }
    await toucher(onglets()[0]); assert.equal(ongletOuvert(), 0); const nouveau = niveaux.levelOf(id).currentLevel; const { meta } = await jouer(id); // lu avant : une bonne réponse fait encore monter
    if ('level' in meta) assert.equal(meta.level, nouveau, `${dire} : l’enfant joue au nouveau niveau`); else assert.equal(`${id} ${enLigne}`, 'C.3 false', 'seul C.3 sans internet n’écrit pas son niveau');
  }
});

await essai('E', 'revenu vite au jeu de l’enfant après une montée de niveau, sa question ne change pas sous ses yeux, et l’image déjà touchée reste', async () => {
  for (const id of Object.keys(DEUX)) for (const enLigne of [false, true]) {
    await vider(); await niveaux.setLevel(id, 1); await ouvrir(id, { parent: true, enLigne }); await toucher(onglets()[1]); const dire = `${id} ${enLigne ? 'avec' : 'sans'} internet`; const debut = niveaux.levelOf(id).currentLevel;
    await monterAEcran(id, { calme: false }); assert.ok(niveaux.levelOf(id).currentLevel > debut, dire);
    await toucher(onglets()[0]); const question = corps().querySelector('.ask'); const premiere = corps().querySelector('.choice'); if (id === 'C.3') { await toucher(premiere); assert.ok(premiere.classList.contains('picked')); }
    await repos(); assert.equal(corps().querySelector('.ask'), question, `${dire} : la même question`); if (id === 'C.3') assert.ok(corps().contains(premiere) && premiere.classList.contains('picked'), `${dire} : l’image touchée reste`);
  }
});

await repos(); assert.deepEqual(rejets.map(String), [], 'aucune panne cachée');
console.log(`${bons} essais bons, ${rates.length} ratés`); process.exit(rates.length ? 1 : 0);
