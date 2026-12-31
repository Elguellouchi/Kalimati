#!/usr/bin/env node
// test-securite-enfant.mjs — 31/12/2026, « sécurité de l'enfant » : aucun jeu ne demande à l'enfant de donner son corps, d'obéir en silence ou de
// manger pour gagner. Se taire n'est pas une erreur.
//   A : les ordres sortis des jeux ;  B : manger ne fait rien gagner ;  C : la fiche de crise cachée ;  D : F.3, se taire est un simple passage.
// Les vrais jeux sont ouverts dans la fausse page. Node seul, sans dépendance. Enfant inventé, aucune donnée de famille.
// RACINE=/autre/copie essaie une autre version de l'application (l'ancienne doit être rouge). PARTIE=A,C n'essaie que ces parties.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const F = await import('./fausse-page-j.mjs');
const { ROOT, journal, attendre, jusque, tables, rejets } = F;
const M = (f) => import(path.join(ROOT, f));
// Un vieil iPhone : ses voix passent par le lecteur ordinaire (le journal les entend), et le faux micro par le contexte audio.
// faux micro : { voix: l'enfant fait un son, refus: l'adulte n'a pas permis le micro }
const micro = { voix: false, refus: false }; navigator.userAgent = 'iPhone (essai)';
const noeud = () => new Proxy({}, { get: (_, k) => (k === 'getByteTimeDomainData' ? (d) => d.fill(micro.voix ? 200 : 128) : k === 'fftSize' ? 1024 : ['gain', 'frequency', 'Q'].includes(k) ? { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } : k === 'connect' ? (x) => x : () => {}), set: () => true });
globalThis.AudioContext = class { constructor() { Object.assign(this, { state: 'running', currentTime: 0, destination: {} }); for (const k of ['Analyser', 'MediaStreamSource', 'Oscillator', 'Gain', 'BiquadFilter', 'BufferSource', 'Buffer']) this[`create${k}`] = noeud; } resume() { return Promise.resolve(); } close() { return Promise.resolve(); } };
navigator.mediaDevices = { getUserMedia: async () => { if (micro.refus) throw Object.assign(new Error('refus'), { name: 'NotAllowedError' }); return { getTracks: () => [{ stop() {} }] }; } }; globalThis.MediaRecorder = class {};
// La fausse page ne connaît pas « :not(.x) » : ajouté ici, sinon une assiette pleine passe pour vide.
const { matches } = Element.prototype;
Element.prototype.matches = function correspond(s) { return s.split(',').some((x) => { const sauf = [...x.matchAll(/:not\(([^)]+)\)/g)].map((m) => m[1]); return matches.call(this, x.replace(/:not\([^)]+\)/g, '')) && sauf.every((y) => !matches.call(this, y)); }); };
const speech = await M('speech.js'); const S = await M('modules/section-i18n.js'); const E = await M('modules/ecran-arabe.js'); const db = await M('db.js');
const langues = await M('modules/languages.js'); const niveaux = await M('modules/levels.js'); const { defaultCards } = await M('data.js'); const W = await M('modules/widgets.js');
const { createNavigator } = await M('modules/spaces.js'); const { h } = await M('modules/util.js'); const aba = await M('modules/aba.js'); const contenu = await M('modules/content.js');
const { evaluate } = await M('modules/progress.js'); const { goalById, GOALS } = await M('modules/goals.js'); const visuals = await M('modules/visuals.js');
const recompenses = await M('modules/rewards-kids.js'); const media = await M('media.js');

// ---------- Outils ----------
const cards = defaultCards(); speech.setCardCatalog(cards); await aba.loadContext(); await niveaux.loadLevels();
const vue = h('main', {}); document.body.append(vue);
const state = { lang: 'fr', parent: false, cards, onlyReviewed: false, space: 'session' };
const nav = createNavigator({ container: vue, state, goHome() {} });
// Toutes les langues de l'application, et la darija dans ses deux écritures.
const LANGUES = langues.LANGS.flatMap((l) => (l.code === 'dr' ? [['dr', 'arabe'], ['dr', 'latin']] : [[l.code, 'arabe']]));
const langue = async (l, ecriture = 'arabe') => { langues.setDarijaScript(ecriture); S.setActiveLang(l); state.lang = l; await E.syncArabicScreen(l); await speech.loadDefaultVoices(); };
const ouvrir = async (id, { parent = false, enLigne = false } = {}) => {
  nav.leave(); state.parent = parent; navigator.onLine = enLigne; nav.openGoal(id);
  assert.ok(await jusque(() => vue.querySelector('.exercise-body')), `${id} s’ouvre`); await attendre(3); journal.length = 0;
};
const toucher = async (b, ms = 3) => { assert.ok(b, 'le bouton existe'); F.avancerHeure(2000); b.click(); await attendre(ms); };
const bouton = (re, ou = vue) => ou.querySelectorAll('button').find((b) => re.test(b.textContent));
const nu = (t) => String(t ?? '').replace(/[\u064B-\u0652\u0640.!?؟،؛:«»"“”'’,]/g, '').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const essaisDe = async (id) => (await db.getAllTrials()).filter((t) => t.goalId === id).sort((a, b) => a.ts - b.ts);
const JOUR = 86400000;
const jourDe = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let numero = 0;
const note = (goalId, result, { item = null, meta = {}, ts = Date.now() - 40 * JOUR } = {}) => { numero += 1; const quand = ts + numero; return { id: `n${numero}`, goalId, result, item, prompt: null, ts: quand, day: jourDe(quand), week: '2026-W01', meta, intervenant: 'parents', environment: 'home', reinforcer: null }; };
const garder = async (liste) => { for (const t of liste) await db.addTrial(t); };
const vider = async () => { nav.leave(); W.stopAllChoiceTimers(); for (const t of tables.values()) t.clear(); state.parent = false; await visuals.loadVisuals(); await niveaux.loadLevels(); await langue('fr'); journal.length = 0; };

const parties = (process.env.PARTIE || 'A,B,C,D').split(',');
let bons = 0; const rates = [];
async function essai(partie, nom, fn) {
  if (!parties.includes(partie)) return;
  await vider();
  try { await fn(); bons += 1; console.log(`✅ ${partie} ${nom}`); } catch (e) { rates.push(nom); console.log(`❌ ${partie} ${nom}\n   ${String(e?.stack || e).split('\n').slice(0, 4).join('\n   ')}`); }
}

// ==================== A. Les ordres qui sortent des jeux ====================
// La liste de C.1 telle qu'elle était dans la 11.21 du 31/12/2026 (1cc24cd8), recopiée ici : le numéro d'une consigne ne doit JAMAIS changer, car
// les notes des familles portent ce numéro.
const AVANT = ['Tape des mains', 'Touche ta tête', 'Donne-moi le crayon', 'Assieds-toi', 'Lève-toi', 'Viens ici', 'Ouvre la porte', 'Range le jouet', 'Montre ton nez', 'Fais coucou',
  'Lève les bras', 'Touche tes pieds', 'Tape sur la table', 'Ferme les yeux', 'Ouvre la bouche', 'Montre tes mains', 'Touche ton ventre', 'Saute', 'Tourne-toi', 'Assieds-toi par terre',
  'Donne-moi la balle', 'Donne-moi le livre', 'Prends le verre', 'Ferme la porte', 'Allume la lumière', 'Éteins la lumière', 'Mets ton manteau', 'Enlève ta chaussure', 'Range le crayon',
  'Jette dans la poubelle', 'Va chercher ton sac', 'Donne la main', 'Fais un bisou', 'Fais un câlin', 'Dis au revoir', 'Montre tes yeux', 'Montre ta bouche', 'Touche tes oreilles',
  'Croise les bras', 'Lève un pied', 'Tape des pieds', 'Frotte tes mains', 'Souffle', 'Chut, doigt sur la bouche', 'Pointe la fenêtre', 'Mets la main sur la tête', 'Couche-toi',
  'Arrête-toi', 'Marche doucement', 'Viens t’asseoir à côté de moi'].map((fr, i) => ({ id: `cmd${i + 1}`, fr }));
const RETIREES = [7, 14, 15, 19, 24, 28, 33, 34, 44, 47, 50].map((n) => AVANT[n - 1]);
const DOUBLE_RETIREE = 'Ferme la porte et assieds-toi';
const GESTE_RETIRE = 'Envoyer un bisou';
const CLE_BISOU = 'obj:envoyer-un-bisou';
// Une consigne retirée, dans toutes les écritures où l'application sait l'écrire.
const enToutesLettres = (fr) => [fr, E.arabicText(fr, 'ar'), E.arabicText(fr, 'dr')].map(nu);
const INTERDITS = new Set([...RETIREES.map((c) => c.fr), DOUBLE_RETIREE, GESTE_RETIRE].flatMap(enToutesLettres));
const options = (select) => select.querySelectorAll('option').map((o) => ({ id: o.value, numero: o.childNodes[0].textContent.trim(), fr: o.childNodes[1]?.textContent ?? o.textContent }));

await essai('A', 'les 39 consignes gardées ont exactement leur numéro d’avant, et la liste complète des 50 reste dans le code', async () => {
  assert.equal(AVANT.length, 50);
  assert.deepEqual(contenu.COMMANDS, AVANT.filter((c) => !RETIREES.includes(c)), 'la liste donnée aux jeux est la liste sûre');
  assert.equal(contenu.COMMANDS.length, 39); assert.ok(contenu.COMMANDS.some((c) => c.id === 'cmd32' && c.fr === 'Donne la main'), '« Donne la main » reste');
  assert.deepEqual(contenu.TOUTES_LES_CONSIGNES, AVANT, 'la liste complète, numéro par numéro');
  assert.equal(contenu.GESTURE_SEQUENCE.length, 19); assert.equal(contenu.TOUS_LES_GESTES.length, 20); assert.ok(!contenu.GESTURE_SEQUENCE.some((g) => g.id === 'bisou'));
  assert.equal(contenu.TWO_STEP_REAL.length, 4); assert.equal(contenu.TOUTES_LES_CONSIGNES_DOUBLES.length, 5); assert.ok(!contenu.TWO_STEP_REAL.includes(DOUBLE_RETIREE));
});

await essai('A', 'C.1 : dans toutes les langues, aucune consigne retirée n’est dans la liste, ni proposée, ni dite, même notée, même quand tout le reste est acquis', async () => {
  // La famille a déjà des notes sur les consignes retirées (pas encore acquises : le jeu voudrait donc y revenir), et toutes les autres sont acquises.
  await garder([...RETIREES.flatMap((c) => Array.from({ length: 6 }, () => note('C.1', 'minus', { item: c.id }))), ...AVANT.filter((c) => !RETIREES.includes(c)).flatMap((c) => Array.from({ length: 10 }, () => note('C.1', 'plus', { item: c.id })))]);
  const interdites = new Set(RETIREES.map((c) => c.id)); const proposees = new Set();
  for (const [l, ecriture] of LANGUES) for (const enLigne of [false, true]) {
    await langue(l, ecriture);
    for (let tour = 0; tour < 4; tour += 1) {
      await ouvrir('C.1', { parent: true, enLigne }); const select = vue.querySelector('.exercise-body select'); const liste = options(select);
      assert.equal(liste.length, 39, `${l} : ${liste.length} consignes dans la liste`); assert.deepEqual(liste.filter((o) => interdites.has(o.id) || INTERDITS.has(nu(o.fr))), [], l);
      proposees.add(select.value); await toucher(vue.querySelector('.audio-only'), 6);
      assert.ok(journal.length || !['fr', 'dr', 'ar'].includes(l), `${l} : la consigne est dite`); assert.deepEqual(journal.map((x) => nu(x.texte)).filter((t) => INTERDITS.has(t)), [], `${l} : dit`);
    }
  }
  assert.deepEqual([...proposees].filter((id) => interdites.has(id)), [], 'proposée au départ');
  // Une famille toute neuve : les dix premières consignes sûres, tour après tour.
  await vider(); proposees.clear();
  for (let i = 0; i < 80; i += 1) { await ouvrir('C.1', { parent: true }); proposees.add(vue.querySelector('.exercise-body select').value); }
  const dix = AVANT.filter((c) => !RETIREES.includes(c)).slice(0, 10).map((c) => c.id); assert.deepEqual([...proposees].filter((id) => !dix.includes(id)), []); assert.ok(proposees.size >= 6, [...proposees].join());
});

await essai('A', 'C.1 : le numéro écrit devant la phrase est celui de la consigne, le même que dans le fichier des essais (« cmd16 »)', async () => {
  await ouvrir('C.1', { parent: true }); const liste = options(vue.querySelector('.exercise-body select'));
  assert.equal(liste.length, 39); for (const o of liste) { assert.equal(`cmd${parseInt(o.numero, 10)}`, o.id); assert.equal(AVANT[parseInt(o.numero, 10) - 1].fr, o.fr); }
});

await essai('A', 'les notes déjà écrites sur une consigne retirée restent, et comptent pour l’objectif C.1 comme avant', async () => {
  const acquis = [...AVANT.slice(0, 6), ...RETIREES.slice(1, 5)]; assert.equal(new Set(acquis).size, 10); // six gardées et quatre retirées : dix consignes acquises
  const notes = acquis.flatMap((c) => Array.from({ length: 10 }, () => note('C.1', 'plus', { item: c.id }))); await garder(notes);
  await ouvrir('C.1', { parent: true }); nav.leave(); const lus = await essaisDe('C.1'); assert.deepEqual(lus, [...notes].sort((a, b) => a.ts - b.ts), 'aucune note changée ni effacée');
  const r = evaluate(goalById('C.1'), lus, lus); assert.equal(r.status, 'done'); assert.match(r.detail, /^10\/10 /);
});

await essai('A', 'D.1 et D.4 : le bisou n’est jamais tiré, dans aucune langue', async () => {
  for (const [l, ecriture] of LANGUES) {
    await langue(l, ecriture);
    for (const [id, fois] of [['D.1', 1], ['D.4', 12]]) for (let i = 0; i < fois; i += 1) {
      await ouvrir(id, { parent: true, enLigne: i % 2 === 0 });
      for (let k = 0; k < (id === 'D.1' ? 25 : 1); k += 1) { // 🔀 : une autre suite de gestes
        const gestes = vue.querySelectorAll('.gesture'); assert.ok(gestes.length >= 3); assert.ok(!gestes.some((g) => INTERDITS.has(nu(g.querySelector('.label').textContent)) || /😘/u.test(g.textContent)), `${id} en ${l}`);
        if (id === 'D.1') bouton(/🔀/u).click();
      }
    }
  }
});

await essai('A', 'C.3 en vrai : quatre consignes doubles, jamais « Ferme la porte et assieds-toi »', async () => {
  for (const [l, ecriture] of LANGUES) {
    await langue(l, ecriture); await ouvrir('C.3', { parent: true }); let select = null;
    for (const b of vue.querySelectorAll('.exercise-body .seg button')) { b.click(); await attendre(1); select ||= vue.querySelectorAll('.exercise-body select').find((s) => s.querySelectorAll('option').some((o) => contenu.TWO_STEP_REAL.includes(o.value))) || null; if (select) break; }
    assert.ok(select, `${l} : l’onglet « en vrai »`); const liste = select.querySelectorAll('option').map((o) => o.value); assert.equal(liste.length, 4, l); assert.ok(!liste.includes(DOUBLE_RETIREE));
  }
});

await essai('A', '« Nos vraies photos » : sans photo, pas de case bisou ; avec la photo de la famille, elle est là, on peut l’enlever, et rien ne l’efface tout seul', async () => {
  const { photoGallery } = await M('modules/ex-emotions.js'); const caseBisou = () => { const page = photoGallery(); vue.replaceChildren(page); return page.querySelectorAll('.gallery-tile').find((b) => nu(b.textContent).includes(nu(GESTE_RETIRE))) || null; };
  assert.ok(!caseBisou(), 'pas proposée'); assert.ok(vue.querySelectorAll('.gallery-tile').some((b) => b.textContent.includes('Toucher ses genoux')), 'les autres gestes y sont');
  const photo = Object.assign(new Blob(['x'], { type: 'image/jpeg' }), { nom: 'bisou' }); await visuals.setVisual(CLE_BISOU, photo, { label: GESTE_RETIRE });
  assert.ok(caseBisou(), 'la photo de la famille reste visible'); await visuals.loadVisuals(); assert.ok(caseBisou(), 'après un redémarrage aussi');
  await ouvrir('D.1', { parent: true }); nav.leave(); assert.ok(await db.getAllVisualOverrides().then((l) => l.some((o) => o.key === CLE_BISOU && o.blob)), 'toujours dans la mémoire');
  await toucher(caseBisou(), 6); const enlever = document.body.querySelector('dialog'); assert.ok(enlever, 'la fenêtre de la photo s’ouvre'); enlever.remove();
  // Enlevée par l'adulte, la case ne revient pas, même s'il touche ensuite les boutons « pictogrammes » de cette page restée ouverte.
  const page = photoGallery(); vue.replaceChildren(page); await visuals.clearVisual(CLE_BISOU); const cherches = []; const vraiFetch = globalThis.fetch; navigator.onLine = true; const reseau = await M('modules/network-policy.js'); await reseau.setTeamMode(true);
  globalThis.fetch = async (url) => { cherches.push(decodeURIComponent(String(url))); return new Response('[]', { status: 200 }); };
  try {
    const titre = page.querySelectorAll('h3').find((x) => /Consignes et gestes/.test(x.textContent)); const groupe = titre.closest('.card-box'); groupe.querySelectorAll('button').find((b) => /ARASAAC ici/.test(b.textContent)).click();
    assert.ok(await jusque(() => cherches.length >= 20, 4000), `les autres gestes sont cherchés (${cherches.length})`); await attendre(10); page.querySelectorAll('button').find((b) => /en 1 clic/.test(b.textContent)).click(); assert.ok(await jusque(() => cherches.length > 60, 6000), `tout est cherché (${cherches.length})`);
    await jusque(() => cherches.some((u) => /genoux/i.test(u)), 2000); assert.deepEqual(cherches.filter((u) => /bisou/i.test(u)), [], 'jamais « Envoyer un bisou »');
  } finally { globalThis.fetch = vraiFetch; await reseau.setTeamMode(false); }
  assert.ok(!caseBisou(), 'la case ne revient pas');
});

await essai('A', 'la voix que la famille a mise sur une consigne retirée n’est pas effacée', async () => {
  const V = await M('modules/voix-famille.js'); await V.chargerPhrases(); await ouvrir('C.1', { parent: true }); await V.garderPhrase({ dit: 'Fais un bisou' }, { audio: new Blob(['voix'], { type: 'audio/webm' }), texte: 'Un bisou !' });
  for (const id of ['C.1', 'D.1', 'C.3']) await ouvrir(id, { parent: true }); nav.leave();
  const gardees = await db.getSetting(V.REGLAGE); assert.deepEqual(Object.values(gardees).map((p) => [p.dit, p.texte, Boolean(p.audio)]), [['Fais un bisou', 'Un bisou !', true]]);
});

await essai('A', 'un jeu futur ne peut pas ressortir un ordre retiré sans le vouloir : les listes complètes ne servent qu’aux fichiers nommés ici', async () => {
  const PERMIS = { TOUTES_LES_CONSIGNES: [], TOUS_LES_GESTES: ['ex-emotions.js'], TOUTES_LES_CONSIGNES_DOUBLES: [], MORE_COMMANDS: ['content-plus.js'], MORE_GESTURES: ['content-plus.js'] };
  for (const [nom, permis] of Object.entries(PERMIS)) {
    const lus = fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js') && new RegExp(`\\b${nom}\\b`).test(fs.readFileSync(path.join(ROOT, 'modules', f), 'utf8')));
    assert.ok(lus.includes('content.js'), `${nom} existe`); assert.deepEqual(lus.filter((f) => f !== 'content.js'), permis, nom);
  }
});

// ==================== B. Manger ne fait plus rien gagner ====================
const REPAS = ['V.1', 'V.2', 'V.3'];
const NOTE_REUSSI = '.rate-plus';
// Tout ce que l'enfant peut gagner : étoiles, autocollants, amis, niveaux ; et tout ce qui le fête : petits sons, bandeau, fenêtre.
const gains = async () => ({ etoiles: recompenses.rewardState(), amis: (await db.getSetting('friendsAlbum')) || null, niveaux: (await db.getSetting('levels')) || {}, sons: media.getSoundPlayedCount(),
  fetes: document.body.querySelectorAll('.level-toast, dialog, .kid-overlay, .friend-reward-slot > *, .praise, .session-end-card').length, dits: journal.filter((x) => /bravo|jeton|برافو|أحسنت|gagn/i.test(x.texte)).map((x) => x.texte) });
const manger = async (id, fois) => {
  for (let i = 0; i < fois; i += 1) {
    if (id === 'V.1') await toucher(vue.querySelector('.plate'), 0);
    else if (id === 'V.3') { await toucher(vue.querySelector('.glass'), 0); if (vue.querySelector('.water').style.height === '0%') await toucher(vue.querySelector('.glass'), 0); }
    else {
      let morceau = vue.querySelector('.piece:not(.eaten)'); // l'assiette vide : l'ancien code la remplit tout seul après 1,2 s, le nouveau attend un toucher
      if (!morceau) { await attendre(70); if (!vue.querySelector('.piece:not(.eaten)')) await toucher(vue.querySelectorAll('.fork-plate button').find((b) => !b.disabled), 0); morceau = vue.querySelector('.piece:not(.eaten)'); }
      await toucher(morceau, 0);
    }
  }
};

await essai('B', '30 bouchées, 30 morceaux, 30 gorgées, puis 6 notes « réussi » : ni étoile, ni autocollant, ni ami, ni niveau, ni son de réussite, ni bravo', async () => {
  await db.setSetting('levels', { 'V.1': { currentLevel: 3, starsInLevel: 4, maxUnlocked: 3 } }); await niveaux.loadLevels(); // une famille qui a déjà joué
  for (const parent of [false, true]) for (const id of REPAS) {
    await ouvrir(id, { parent }); const avant = await gains();
    await manger(id, 30); for (let i = 0; i < 6; i += 1) await toucher(vue.querySelector(`.rating-adult ${NOTE_REUSSI}`), 6); await attendre(60);
    assert.deepEqual(await gains(), avant, `${id}, cadenas ${parent ? 'ouvert' : 'fermé'}`);
  }
  for (const id of REPAS) assert.equal((await essaisDe(id)).filter((t) => t.result === 'plus').length, 12, `${id} : les notes de l’adulte restent`);
  const lus = await essaisDe('V.3'); assert.equal(evaluate(goalById('V.3'), lus, lus).status, 'done', 'la note de l’adulte avance l’objectif comme avant');
});

await essai('B', 'à l’écran du repas : aucune étoile, aucun jeton, aucun niveau, cadenas fermé ou ouvert ; l’assiette et le verre répondent encore', async () => {
  for (const [l, ecriture] of [['fr', 'arabe'], ['dr', 'arabe'], ['dr', 'latin'], ['ar', 'arabe'], ['en', 'arabe']]) for (const parent of [false, true]) for (const id of REPAS) {
    await langue(l, ecriture); await ouvrir(id, { parent }); const dire = `${id} en ${l}, cadenas ${parent ? 'ouvert' : 'fermé'}`;
    for (const c of ['.tokens', '.token', '.token-board', '.star-bar', '.kid-star', '.kid-level', '.level-chip', '.level-bar', '.friend-reward-slot']) assert.equal(vue.querySelectorAll(c).length, 0, `${dire} : ${c}`);
    assert.doesNotMatch(vue.textContent, /⭐|★|☆|🏅|🌟/u, dire);
  }
  await langue('fr'); await ouvrir('V.1'); await toucher(vue.querySelector('.plate')); assert.ok(vue.querySelector('.plate').classList.contains('pressed'), 'l’assiette bouge');
  await ouvrir('V.3'); const eau = () => vue.querySelector('.water').style.height; assert.equal(eau(), '100%'); for (const h of ['80%', '60%', '40%', '20%', '0%', '100%']) { await toucher(vue.querySelector('.glass')); assert.equal(eau(), h); }
  await toucher(vue.querySelector('.glass')); await toucher(bouton(/Renversé/)); assert.equal(eau(), '100%', 'renversé : le verre se remplit'); assert.ok(journal.some((x) => /pas grave/.test(x.texte)), 'et c’est dit gentiment');
});

await essai('B', 'V.2 : l’assiette vide reste vide ; un toucher de l’enfant remet les cinq morceaux, au doigt, au clavier et au contacteur', async () => {
  await ouvrir('V.2'); const assiette = vue.querySelector('.fork-plate'); const morceaux = () => assiette.querySelectorAll('.piece:not(.eaten)').length; const actifs = () => assiette.querySelectorAll('button').filter((b) => !b.disabled);
  assert.equal(morceaux(), 5);
  for (let i = 4; i >= 0; i -= 1) { await toucher(assiette.querySelector('.piece:not(.eaten)')); assert.equal(morceaux(), i); if (i) assert.equal(actifs().length, i, 'un morceau mangé ne se touche plus, même au clavier'); }
  await attendre(300); assert.equal(morceaux(), 0, 'six secondes après, toujours vide'); // le temps passe 20 fois plus vite
  assert.equal(actifs().length, 1, 'un seul bouton : l’assiette vide'); const vide = actifs()[0]; assert.equal(vide.tagName, 'BUTTON'); const nom = vide.getAttribute('aria-label'); assert.ok(nom, 'il a un nom');
  for (const l of ['ar', 'dr']) assert.doesNotMatch(E.arabicText(nom, l), /[A-Za-zÀ-ÿ]/, `son nom existe déjà en ${l}`);
  await toucher(vide); assert.equal(morceaux(), 5, 'un toucher la remplit'); assert.equal(actifs().length, 5);
});

await essai('B', 'corriger ou annuler une note du repas ne fait ni montée de niveau, ni bravo', async () => {
  for (const id of REPAS) {
    await ouvrir(id, { parent: true }); const avant = await gains();
    for (let i = 0; i < 6; i += 1) { await toucher(vue.querySelector('.rating-adult .rate-minus'), 6); await toucher(vue.querySelector('.n1-fix-plus'), 8); }
    await toucher(bouton(/Annuler la dernière note/), 8); await attendre(40);
    assert.deepEqual((await essaisDe(id)).map((t) => t.result), Array(5).fill('plus'), `${id} : cinq notes corrigées, une annulée`); assert.deepEqual(await gains(), avant, id);
  }
});

await essai('B', 'la liste « Je fais seul » ne montre à l’enfant ni réussites ni pastille pour les trois jeux du repas, et les montre pour les autres', async () => {
  await garder(REPAS.concat('U.1').flatMap((id) => Array.from({ length: 10 }, () => note(id, 'plus', { ts: Date.now() - 3 * JOUR })))); await db.setSetting('levels', { 'V.1': { currentLevel: 2, starsInLevel: 3, maxUnlocked: 2 }, 'U.1': { currentLevel: 2, starsInLevel: 3, maxUnlocked: 2 } }); await niveaux.loadLevels();
  for (const [l, ecriture] of LANGUES) for (const parent of [false, true]) {
    await langue(l, ecriture); nav.leave(); state.parent = parent; nav.openSession(); await attendre(1); const tuile = vue.querySelectorAll('.kid-tile').find((b) => b.textContent.includes('🍽️')); await toucher(tuile); assert.ok(await jusque(() => vue.querySelectorAll('.kid-goal').length > 5), 'la liste s’ouvre');
    const { goalTitle } = S; const ligne = (id) => vue.querySelectorAll('.kid-goal').find((r) => r.querySelector('.goal-title').textContent === goalTitle(goalById(id), l));
    for (const id of REPAS) { const r = ligne(id); assert.ok(r, `${id} en ${l}`); assert.ok(!r.querySelector('.goal-sub')?.textContent, `${id} en ${l} : « ${r.querySelector('.goal-sub')?.textContent} »`); assert.equal(Boolean(r.querySelector('.chip')), parent, `${id} en ${l} : la pastille est pour l’adulte`); }
    assert.ok(ligne('U.1').querySelector('.goal-sub').textContent && ligne('U.1').querySelector('.chip'), `U.1 en ${l} garde les siens`);
  }
});

// L'enfant choisit son autocollant : la fenêtre se ferme, et les étoiles repartent.
const choisirAutocollant = async () => { await attendre(45); const f = document.body.querySelector('.kid-overlay'); if (!f) return; for (const c of ['.theme-tile', '.sticker-pick']) await toucher(f.querySelector(c)); await toucher(f.querySelectorAll('.picker-body button').at(-1), 25); };
await essai('B', 'les autres jeux gagnent toujours : une note « réussi » donne une étoile, cinq un ami, dix un niveau avec son bravo', async () => {
  for (const id of ['Z.1', 'V.4']) {
    await ouvrir(id); const avant = await gains(); for (const c of ['.star-bar', '.kid-level', '.level-chip']) assert.ok(vue.querySelector(c), `${id} : ${c}`);
    let etoiles = 0; for (let i = 0; i < 11; i += 1) { await toucher(vue.querySelector(`.rating-adult ${NOTE_REUSSI}`), 10); etoiles = Math.max(etoiles, recompenses.rewardState().total); await choisirAutocollant(); }
    await attendre(60); const apres = await gains(); assert.ok(etoiles > avant.etoiles.total, `${id} : étoiles`); assert.ok(apres.sons > avant.sons, `${id} : le petit son`); assert.ok(niveaux.levelOf(id).currentLevel > 1 && journal.some((x) => /Bravo ! Niveau 1 terminé/.test(x.texte)), `${id} : le niveau et son bravo`); assert.ok(apres.amis?.unlocked?.length > 1 || vue.querySelector('.friend-reward-slot > *'), `${id} : l’ami`);
    await choisirAutocollant(); document.body.querySelectorAll('.level-toast').forEach((d) => d.remove());
  }
});

// ==================== C. La fiche « Auto-agression ou mise en danger » ====================
await essai('C', 'la fiche est cachée partout, les quatre autres sont là, mot pour mot, et son texte reste dans le code', async () => {
  const { abcScreen } = await M('modules/ex-abc.js'); const TITRE = '🛡️ Auto-agression ou mise en danger';
  const code = fs.readFileSync(path.join(ROOT, 'modules/ex-abc.js'), 'utf8'); assert.ok(code.includes(TITRE) && code.includes('Protéger physiquement sans parler ni gronder'), 'texte gardé dans le code');
  const AUTRES = ['🔀 Crise lors d’un changement / transition', '🔊 Surcharge sensorielle (bruit, foule, lumière)', '💅 Refus des soins (ongles, douche, dents)', '⏳ Impatience / crise d’attente'];
  const cachees = [TITRE, 'Protéger physiquement sans parler ni gronder (coussin, écarter les objets durs), rester calme et présent.'].flatMap((t) => [t, E.arabicText(t, 'ar'), E.arabicText(t, 'dr')]).map(nu).filter(Boolean);
  const textes = new Set();
  for (const [l, ecriture] of LANGUES) for (const enLigne of [false, true]) {
    await langue(l, ecriture); navigator.onLine = enLigne; const ecran = abcScreen({ back() {} }); vue.replaceChildren(ecran); await attendre(1);
    const boite = vue.querySelector('.tsara-box'); assert.ok(boite, l); const cartes = boite.querySelectorAll('.tsara-card'); assert.deepEqual(cartes.map((c) => c.querySelector('strong').textContent), AUTRES, l);
    const page = nu(vue.textContent); for (const t of cachees) assert.ok(!page.includes(t), `${l} : ${t}`); textes.add(boite.textContent);
    assert.ok(cartes.every((c) => c.querySelectorAll('p').length === 3), 'à chaud, à éviter, prévention');
  }
  assert.equal(textes.size, 1); assert.match([...textes][0], /Repères rapides relus pour les parents et l’AVS/, 'la phrase du haut ne change pas');
});

nav.leave();
assert.deepEqual(rejets.map(String), [], 'aucune erreur cachée');
console.log(`BONS ${bons} RATES ${rates.length}`);
process.exit(rates.length ? 1 : 0);
