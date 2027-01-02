#!/usr/bin/env node
// test-securite-enfant.mjs — 31/12/2026, « sécurité de l'enfant » : aucun jeu ne demande à l'enfant de donner son corps, d'obéir en silence ou de
// manger pour gagner. Se taire n'est pas une erreur.
//   A : les ordres sortis des jeux ;  B : manger ne fait rien gagner ;  C : la fiche de crise cachée ;  D : F.3, se taire est un simple passage ;
//   E : les toilettes, un besoin et pas un jeu ; et « Bonjour » (L.1), où 👋 répond toujours ;
//   F : les repères des fiches ;  G : les étapes sans vraie photo ;  H : « 🤕 », pas de raison proposée ;  I : pas d'étoile aux toilettes.
// Les vrais jeux sont ouverts dans la fausse page. Node seul, sans dépendance. Enfant inventé, aucune donnée de famille.
// Aucune attente n'est une durée : chacune regarde un état (« fini », « repos », « voir »). Une machine chargée va moins vite, c'est tout.
// RACINE=/autre/copie essaie une autre version de l'application (l'ancienne doit être rouge). PARTIE=A,C n'essaie que ces parties.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
if (process.argv[2] === 'application') { await vraieApplication(process.argv[3], process.argv[4]); process.exit(0); }
const F = await import('./fausse-page-j.mjs');
const { ROOT, journal, attendre, jusque, tables, rejets } = F;
const M = (f) => import(path.join(ROOT, f));
// Les minuteurs de l'application sont comptés, pour savoir quand tout est fini au lieu de deviner une durée.
const minuteurs = new Map(); const reveils = new Set(); const vrais = { setTimeout, clearTimeout, setInterval, clearInterval };
globalThis.setTimeout = (f, ms = 0, ...a) => { const id = vrais.setTimeout(() => { minuteurs.delete(id); f(...a); }, ms); minuteurs.set(id, ms); return id; };
globalThis.setInterval = (...a) => { const id = vrais.setInterval(...a); reveils.add(id); return id; };
globalThis.clearTimeout = (id) => { minuteurs.delete(id); reveils.delete(id); vrais.clearTimeout(id); }; globalThis.clearInterval = globalThis.clearTimeout;
const LIMITE = 60000; // sert seulement à dire « jamais »
const voir = async (test, quoi) => { assert.ok(await jusque(test, LIMITE), quoi); };
// Fini : la mémoire du téléphone, les sons et les fichiers ont tous répondu. Il ne reste que les minuteurs posés par l'application.
const enRoute = () => { const n = process.getActiveResourcesInfo().filter((x) => !/Wrap$/.test(x)); return n.some((x) => x !== 'Timeout') || n.length > [...minuteurs.keys(), ...reveils].filter((t) => t.hasRef()).length; };
const fini = async () => { do await attendre(0); while (enRoute()); };
// Repos : plus aucun minuteur non plus. Rien ne peut encore arriver tout seul (les réveils qui se répètent, eux, ne comptent pas).
const repos = async () => { for (const fin = Date.now() + LIMITE; ;) { await fini(); if (!minuteurs.size) return; assert.ok(Date.now() < fin, `des minuteurs sans fin : ${[...minuteurs.values()].join()}`); } };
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
globalThis.print = () => { dispatchEvent(new Event('afterprint')); }; // la feuille imprimée est retirée de la page tout de suite
const cards = defaultCards(); speech.setCardCatalog(cards); await aba.loadContext(); await niveaux.loadLevels();
const vue = h('main', {}); document.body.append(vue);
const state = { lang: 'fr', parent: false, cards, onlyReviewed: false, space: 'session' };
const nav = createNavigator({ container: vue, state, goHome() {} });
// Toutes les langues de l'application, et la darija dans ses deux écritures.
const LANGUES = langues.LANGS.flatMap((l) => (l.code === 'dr' ? [['dr', 'arabe'], ['dr', 'latin']] : [[l.code, 'arabe']]));
const langue = async (l, ecriture = 'arabe') => { langues.setDarijaScript(ecriture); S.setActiveLang(l); state.lang = l; await E.syncArabicScreen(l); await speech.loadDefaultVoices(); };
const ouvrir = async (id, { parent = false, enLigne = false } = {}) => {
  nav.leave(); state.parent = parent; document.body.classList.toggle('parent', parent); navigator.onLine = enLigne; nav.openGoal(id); // le cadenas se lit aussi sur la page, comme dans la vraie application
  await voir(() => vue.querySelector('.exercise-body'), `${id} s’ouvre`); await fini(); journal.length = 0;
};
// Un vrai toucher : le bouton existe, il n'est pas éteint, et on attend que tout ce qu'il a lancé soit fini.
const toucher = async (b) => { assert.ok(b, 'le bouton existe'); await voir(() => !b.disabled, 'le bouton se touche'); F.avancerHeure(2000); b.click(); await fini(); };
const bouton = (re, ou = vue) => ou.querySelectorAll('button').find((b) => re.test(b.textContent));
const nu = (t) => String(t ?? '').replace(/[\u064B-\u0652\u0640.!?؟،؛:«»"“”'’,]/g, '').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const essaisDe = async (id) => (await db.getAllTrials()).filter((t) => t.goalId === id).sort((a, b) => a.ts - b.ts);
const JOUR = 86400000;
const jourDe = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let numero = 0;
const note = (goalId, result, { item = null, meta = {}, ts = Date.now() - 40 * JOUR } = {}) => { numero += 1; const quand = ts + numero; return { id: `n${numero}`, goalId, result, item, prompt: null, ts: quand, day: jourDe(quand), week: '2026-W01', meta, intervenant: 'parents', environment: 'home', reinforcer: null }; };
const garder = async (liste) => { for (const t of liste) await db.addTrial(t); };
// L'enfant choisit son autocollant : la fenêtre se ferme, et les étoiles repartent. Restée ouverte d'un essai à l'autre, elle les bloquait toutes, et le
// « rien gagné » de l'essai suivant ne prouvait rien : chaque essai part donc d'étoiles et d'un jardin vides, et vérifie qu'une étoile peut être gagnée.
const choisirAutocollant = async () => { await repos(); const f = document.body.querySelector('.kid-overlay'); if (!f) return; for (const c of ['.theme-tile', '.sticker-pick']) await toucher(f.querySelector(c)); await toucher(f.querySelectorAll('.picker-body button').at(-1)); await repos(); };
const { perChildKey } = await M('modules/child-profiles.js'); const recompensesVides = () => { globalThis.KalimatiStorage.setItem(perChildKey('kalimati-rewards-v1'), '{}'); const { stars, total, stickers, garden } = recompenses.rewardState(); assert.deepEqual([stars, total, stickers.length, garden], [0, 0, 0, { stage: 0, lastGrowDay: null }]); F.avancerHeure(2000); assert.ok(recompenses.addStar(), 'une étoile peut être gagnée ici'); globalThis.KalimatiStorage.setItem(perChildKey('kalimati-rewards-v1'), '{}'); F.avancerHeure(2000); };
// Une marque posée sur la page elle-même (« fête ») y restait d'un essai à l'autre : l'essai suivant la voyait des deux côtés, donc ne la voyait pas.
const pageNue = () => { for (const n of [document.documentElement, document.body]) { n.className = ''; for (const k of Object.keys(n.dataset)) delete n.dataset[k]; } };
const vider = async () => { nav.leave(); W.stopAllChoiceTimers(); await choisirAutocollant(); await repos(); recompensesVides(); pageNue(); for (const t of tables.values()) t.clear(); state.parent = false; await visuals.loadVisuals(); await niveaux.loadLevels(); await langue('fr'); journal.length = 0; };

const parties = (process.env.PARTIE || 'A,B,C,D,E,F,G,H,I').split(',');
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
// 01/01/2027 : les consignes qui remplacent trois d'entre elles et la double retirée. Les mots acceptés (phrases 628 à 631) sont recopiés ici ; leur numéro
// est neuf et ne changera jamais. Une consigne sans son en darija n'est dans aucun jeu : CONSIGNES_SANS_SON (content.js) dit lesquelles attendent encore.
const NEUVES = [['cmd51', 'Ouvre le livre', 'نفتح الكتاب', 'نحلو الكتاب', 'N7ellou l-ktab'], ['cmd52', 'Tourne sur toi-même', 'ندور في مكاننا', 'ندورو', 'Ndouro'],
  ['cmd53', 'Donne la main pour traverser', 'نمسك اليد في اليد لنعبر الطريق', 'نشدو يد فيد باش نقطعو الطريق', 'Ncheddou yedd f yedd bach n9et3ou t-tri9']];
const DOUBLE_NEUVE = ['', 'Range le crayon et assieds-toi', 'نرتب القلم ونجلس', 'نجمعو القلم ونجلسو', 'Njem3o l-9lem w njelsou'];
// Les listes attendues dans les jeux : 39 et 4 tant qu'aucun des quatre sons n'est là, 41 et 5 quand ils y sont tous (« Donne la main » laisse sa place).
const attendSonSon = (fr) => Boolean(contenu.CONSIGNES_SANS_SON?.has(fr)); const arrivees = NEUVES.filter(([, fr]) => !attendSonSon(fr)).map(([id, fr]) => ({ id, fr }));
const SURES = [...AVANT.filter((c) => !RETIREES.includes(c) && !(c.id === 'cmd32' && arrivees.some((n) => n.id === 'cmd53'))), ...arrivees];
const DOUBLES_SURES = 4 + (attendSonSon(DOUBLE_NEUVE[1]) ? 0 : 1);
const GESTE_RETIRE = 'Envoyer un bisou';
const CLE_BISOU = 'obj:envoyer-un-bisou';
// Une consigne retirée, dans toutes les écritures où l'application sait l'écrire.
const enToutesLettres = (fr) => [fr, E.arabicText(fr, 'ar'), E.arabicText(fr, 'dr')].map(nu);
const SANS_SON = [...NEUVES, DOUBLE_NEUVE].map(([, fr]) => fr).filter(attendSonSon); // encore interdites partout : ni montrées, ni dites
const INTERDITS = new Set([...RETIREES.map((c) => c.fr), DOUBLE_RETIREE, GESTE_RETIRE, ...SANS_SON].flatMap(enToutesLettres));
const options = (select) => select.querySelectorAll('option').map((o) => ({ id: o.value, numero: o.childNodes[0].textContent.trim(), fr: o.childNodes[1]?.textContent ?? o.textContent }));

await essai('A', 'les consignes gardées ont exactement leur numéro d’avant, et la liste complète reste dans le code, les neuves à la fin', async () => {
  assert.equal(AVANT.length, 50);
  assert.deepEqual(contenu.COMMANDS, SURES, 'la liste donnée aux jeux est la liste sûre');
  assert.equal(contenu.COMMANDS.filter((c) => ['cmd32', 'cmd53'].includes(c.id)).length, 1, '« Donne la main », ou la phrase qui la remplace');
  assert.deepEqual(contenu.TOUTES_LES_CONSIGNES, [...AVANT, ...NEUVES.map(([id, fr]) => ({ id, fr }))], 'la liste complète, numéro par numéro');
  assert.equal(contenu.GESTURE_SEQUENCE.length, 19); assert.equal(contenu.TOUS_LES_GESTES.length, 20); assert.ok(!contenu.GESTURE_SEQUENCE.some((g) => g.id === 'bisou'));
  assert.equal(contenu.TWO_STEP_REAL.length, DOUBLES_SURES); assert.equal(contenu.TOUTES_LES_CONSIGNES_DOUBLES.length, 6); assert.ok(!contenu.TWO_STEP_REAL.includes(DOUBLE_RETIREE));
});

await essai('A', 'les quatre consignes neuves : les mots acceptés, et aucune dans un jeu tant que son son n’est pas accepté', async () => {
  const QUATRE = [...NEUVES, DOUBLE_NEUVE]; const { ACCEPTES, EN_ATTENTE, net } = await import('./consignes-en-attente.mjs');
  for (const [, fr, ar, dr, latin] of QUATRE) {
    await langue('ar', 'arabe'); assert.equal(E.texteEcran(fr), ar); await langue('dr', 'arabe'); assert.equal(E.texteEcran(fr), dr);
    await langue('dr', 'latin'); assert.equal(E.texteEcran(fr).replace(/^./, (c) => c.toUpperCase()), latin); await langue('fr', 'arabe'); assert.equal(E.texteEcran(fr), fr);
  }
  // Une seule vérité : la phrase attend dans le jeu exactement tant que son son n'est pas accepté, et la liste des sons à faire nomme les mêmes.
  const sansSon = QUATRE.filter(([, , , dr]) => !ACCEPTES.has(net(dr)));
  assert.deepEqual([...contenu.CONSIGNES_SANS_SON].sort(), sansSon.map(([, fr]) => fr).sort(), 'CONSIGNES_SANS_SON (modules/content.js) nomme exactement les phrases sans son accepté : en enlever une quand son son est rangé, jamais avant');
  for (const [, fr, , dr] of QUATRE) assert.equal(EN_ATTENTE.includes(net(dr)), contenu.CONSIGNES_SANS_SON.has(fr), fr);
  for (const [, fr] of sansSon) { assert.ok(!contenu.COMMANDS.some((c) => c.fr === fr), fr); assert.ok(!contenu.TWO_STEP_REAL.includes(fr), fr); }
  // « Donne la main » et la phrase qui la remplace : toujours une des deux, jamais les deux. Les autres arrivent chacune avec son son.
  const noms = (liste) => liste.map((c) => c.fr); const sures = AVANT.filter((c) => !RETIREES.includes(c)).map((c) => c.fr); const main = NEUVES[2][1];
  assert.deepEqual(noms(contenu.consignesDesJeux(new Set())), [...sures.filter((fr) => fr !== 'Donne la main'), ...NEUVES.map(([, fr]) => fr)], 'quand tous les sons sont là');
  assert.deepEqual(noms(contenu.consignesDesJeux(new Set([main]))), [...sures, NEUVES[0][1], NEUVES[1][1]], 'sans le son de la main');
  assert.deepEqual(contenu.doublesDesJeux(new Set()), [...contenu.TOUTES_LES_CONSIGNES_DOUBLES.filter((t) => t !== DOUBLE_RETIREE)]);
  assert.equal(contenu.doublesDesJeux(new Set()).at(-1), DOUBLE_NEUVE[1]);
});

await essai('A', 'C.1 : dans toutes les langues, aucune consigne retirée n’est dans la liste, ni proposée, ni dite, même notée, même quand tout le reste est acquis', async () => {
  // La famille a déjà des notes sur les consignes retirées (pas encore acquises : le jeu voudrait donc y revenir), et toutes les autres sont acquises.
  await garder([...RETIREES.flatMap((c) => Array.from({ length: 6 }, () => note('C.1', 'minus', { item: c.id }))), ...SURES.flatMap((c) => Array.from({ length: 10 }, () => note('C.1', 'plus', { item: c.id })))]);
  const interdites = new Set(RETIREES.map((c) => c.id)); const proposees = new Set();
  for (const [l, ecriture] of LANGUES) for (const enLigne of [false, true]) {
    await langue(l, ecriture);
    for (let tour = 0; tour < 4; tour += 1) {
      await ouvrir('C.1', { parent: true, enLigne }); const select = vue.querySelector('.exercise-body select'); const liste = options(select);
      assert.equal(liste.length, SURES.length, `${l} : ${liste.length} consignes dans la liste`); assert.deepEqual(liste.filter((o) => interdites.has(o.id) || INTERDITS.has(nu(o.fr))), [], l);
      proposees.add(select.value); await toucher(vue.querySelector('.audio-only'));
      assert.ok(journal.length || !['fr', 'dr', 'ar'].includes(l), `${l} : la consigne est dite`); assert.deepEqual(journal.map((x) => nu(x.texte)).filter((t) => INTERDITS.has(t)), [], `${l} : dit`);
    }
  }
  assert.deepEqual([...proposees].filter((id) => interdites.has(id)), [], 'proposée au départ');
  // Une famille toute neuve : les dix premières consignes sûres, tour après tour.
  await vider(); proposees.clear();
  for (let i = 0; i < 80; i += 1) { await ouvrir('C.1', { parent: true }); proposees.add(vue.querySelector('.exercise-body select').value); }
  const dix = SURES.slice(0, 10).map((c) => c.id); assert.deepEqual([...proposees].filter((id) => !dix.includes(id)), []); assert.ok(proposees.size >= 6, [...proposees].join());
});

await essai('A', 'C.1 : le numéro écrit devant la phrase est celui de la consigne, le même que dans le fichier des essais (« cmd16 »)', async () => {
  await ouvrir('C.1', { parent: true }); const liste = options(vue.querySelector('.exercise-body select'));
  assert.equal(liste.length, SURES.length); for (const o of liste) { assert.equal(`cmd${parseInt(o.numero, 10)}`, o.id); assert.equal([...AVANT, ...arrivees].find((c) => c.id === o.id)?.fr, o.fr); }
});

await essai('A', 'les notes déjà écrites sur une consigne retirée restent, et comptent pour l’objectif C.1 comme avant', async () => {
  const acquis = [...AVANT.slice(0, 6), AVANT[31], ...RETIREES.slice(1, 4)]; assert.equal(new Set(acquis).size, 10); // six gardées, « Donne la main » et trois retirées : dix consignes acquises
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

await essai('A', 'C.3 en vrai : les consignes doubles sûres, jamais « Ferme la porte et assieds-toi »', async () => {
  for (const [l, ecriture] of LANGUES) {
    await langue(l, ecriture); await ouvrir('C.3', { parent: true }); let select = null;
    for (const b of vue.querySelectorAll('.exercise-body .seg button')) { await toucher(b); select ||= vue.querySelectorAll('.exercise-body select').find((s) => s.querySelectorAll('option').some((o) => contenu.TWO_STEP_REAL.includes(o.value))) || null; if (select) break; }
    assert.ok(select, `${l} : l’onglet « en vrai »`); const liste = select.querySelectorAll('option').map((o) => o.value); assert.equal(liste.length, DOUBLES_SURES, l); assert.ok(!liste.includes(DOUBLE_RETIREE)); assert.deepEqual(liste.filter((t) => SANS_SON.includes(t)), [], l);
  }
});

await essai('A', '« Nos vraies photos » : sans photo, pas de case bisou ; avec la photo de la famille, elle est là, on peut l’enlever, et rien ne l’efface tout seul', async () => {
  const { photoGallery } = await M('modules/ex-emotions.js'); const caseBisou = () => { const page = photoGallery(); vue.replaceChildren(page); return page.querySelectorAll('.gallery-tile').find((b) => nu(b.textContent).includes(nu(GESTE_RETIRE))) || null; };
  assert.ok(!caseBisou(), 'pas proposée'); assert.ok(vue.querySelectorAll('.gallery-tile').some((b) => b.textContent.includes('Toucher ses genoux')), 'les autres gestes y sont');
  const photo = Object.assign(new Blob(['x'], { type: 'image/jpeg' }), { nom: 'bisou' }); await visuals.setVisual(CLE_BISOU, photo, { label: GESTE_RETIRE });
  assert.ok(caseBisou(), 'la photo de la famille reste visible'); await visuals.loadVisuals(); assert.ok(caseBisou(), 'après un redémarrage aussi');
  await ouvrir('D.1', { parent: true }); nav.leave(); assert.ok(await db.getAllVisualOverrides().then((l) => l.some((o) => o.key === CLE_BISOU && o.blob)), 'toujours dans la mémoire');
  await toucher(caseBisou()); const enlever = document.body.querySelector('dialog'); assert.ok(enlever, 'la fenêtre de la photo s’ouvre'); enlever.remove();
  // Enlevée par l'adulte, la case ne revient pas, même s'il touche ensuite les boutons « pictogrammes » de cette page restée ouverte.
  const page = photoGallery(); vue.replaceChildren(page); await visuals.clearVisual(CLE_BISOU); const cherches = []; const vraiFetch = globalThis.fetch; navigator.onLine = true; const reseau = await M('modules/network-policy.js'); await reseau.setTeamMode(true);
  globalThis.fetch = async (url) => { cherches.push(decodeURIComponent(String(url))); return new Response('[]', { status: 200 }); };
  try {
    const titre = page.querySelectorAll('h3').find((x) => /Consignes et gestes/.test(x.textContent)); const groupe = titre.closest('.card-box'); groupe.querySelectorAll('button').find((b) => /ARASAAC ici/.test(b.textContent)).click();
    await fini(); assert.ok(cherches.length >= 20 && cherches.some((u) => /genoux/i.test(u)), `les autres gestes sont cherchés (${cherches.length})`); page.querySelectorAll('button').find((b) => /en 1 clic/.test(b.textContent)).click(); await fini(); assert.ok(cherches.length > 60, `tout est cherché (${cherches.length})`);
    assert.deepEqual(cherches.filter((u) => /bisou/i.test(u)), [], 'jamais « Envoyer un bisou »');
    // La photo enlevée PENDANT « tout télécharger » : la liste était déjà faite, avec le bisou dedans.
    await visuals.setVisual(CLE_BISOU, photo, { label: GESTE_RETIRE }); cherches.length = 0; const enCours = globalThis.fetch; globalThis.fetch = async (url) => { if (cherches.length === 3) await visuals.clearVisual(CLE_BISOU); return enCours(url); };
    page.querySelectorAll('button').find((b) => /en 1 clic/.test(b.textContent)).click(); await fini(); assert.ok(cherches.length > 60, `tout est cherché (${cherches.length})`); assert.ok(!(await db.getAllVisualOverrides()).some((o) => o.key === CLE_BISOU), 'la photo est bien partie en route'); assert.deepEqual(cherches.filter((u) => /bisou/i.test(u)), [], 'la photo enlevée pendant le téléchargement : pas d’image cherchée à sa place');
  } finally { globalThis.fetch = vraiFetch; await reseau.setTeamMode(false); }
  assert.ok(!caseBisou(), 'la case ne revient pas');
});

await essai('A', 'la voix que la famille a mise sur une consigne retirée n’est pas effacée', async () => {
  const V = await M('modules/voix-famille.js'); await V.chargerPhrases(); await ouvrir('C.1', { parent: true }); await V.garderPhrase({ dit: 'Fais un bisou' }, { audio: new Blob(['voix'], { type: 'audio/webm' }), texte: 'Un bisou !' });
  for (const id of ['C.1', 'D.1', 'C.3']) await ouvrir(id, { parent: true }); nav.leave();
  const gardees = await db.getSetting(V.REGLAGE); assert.deepEqual(Object.values(gardees).map((p) => [p.dit, p.texte, Boolean(p.audio)]), [['Fais un bisou', 'Un bisou !', true]]);
});

// Un ordre retiré, ou une phrase qui le contient (« Couche-toi et ferme les yeux »). Un ordre d'un seul mot arabe (« نعس ») est aussi un mot ordinaire : lui, il
// doit être toute la phrase. « On ouvre la porte avec une… » raconte, il n'ordonne pas.
const morceaux = (n) => (n.childNodes.length ? n.childNodes.flatMap(morceaux) : [n.textContent]);
const contientUnInterdit = (t) => { const n = nu(t); return INTERDITS.has(n) || [...INTERDITS].some((x) => /[ -]/.test(x) && ` ${n.replace(/(^| )on /g, '$1on_')} `.includes(` ${x} `)); };
await essai('A', 'aucune liste de contenu, sous aucun nom, ne donne à un jeu un ordre retiré ou un ordre bâti dessus : gestes fins, actions avec un objet, chansons, phrases à répéter…', async () => {
  // Les seules listes où ils restent : complètes, pour relire d'anciennes notes ou photos.
  const COMPLETES = { 'content.js': ['TOUTES_LES_CONSIGNES', 'TOUS_LES_GESTES', 'TOUTES_LES_CONSIGNES_DOUBLES'], 'content-plus.js': ['MORE_COMMANDS', 'MORE_GESTURES'], 'contenu-niveaux.js': [] };
  const mots = (x, vus = new Set()) => (typeof x === 'string' ? [x] : !x || typeof x !== 'object' || vus.has(x) ? [] : (vus.add(x), (x instanceof Map || x instanceof Set ? [...x] : Object.values(x)).flatMap((y) => mots(y, vus))));
  for (const [f, completes] of Object.entries(COMPLETES)) { const listes = Object.entries(await M(`modules/${f}`)); assert.ok(listes.length >= 5, f); let lus = 0; for (const [nom, liste] of listes) { if (nom === 'CONSIGNES_SANS_SON') continue; const tous = mots(liste); lus += tous.length; const ordres = tous.filter(contientUnInterdit); if (completes.includes(nom)) assert.ok(ordres.length, `${nom} garde les anciens`); else assert.deepEqual(ordres, [], `${f}, ${nom}`); } assert.ok(lus > 150, `${f} : ${lus} textes lus`); }
  // Et écrit à la main dans un jeu ? Un texte du code qui commence par un de ces ordres n'existe, en français, que dans ces deux listes et dans les dictionnaires.
  const ordres = [...RETIREES.map((c) => c.fr), DOUBLE_RETIREE, GESTE_RETIRE, ...SANS_SON].map((t) => t.toLowerCase()); const servis = ['.', 'modules'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.js')).map((f) => path.join(d, f)));
  const ecrits = servis.filter((f) => { const code = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\/.*$/gm, '').replace(/\\?'/g, '’').toLowerCase(); return ordres.some((o) => ['’', '"', '`', '« ', '«\u00a0'].some((debut) => code.includes(debut + o))); }).map((f) => path.basename(f)); assert.ok(servis.length > 200, `${servis.length} fichiers lus`);
  assert.deepEqual(ecrits.filter((f) => !/^textes-ar-\d+\.js$/.test(f)).sort(), ['content-plus.js', 'content.js'], 'aucun autre fichier ne les écrit');
});

await essai('A', 'C.1 : après la note de l’adulte, la voix passe à une autre consigne sûre, jamais à un ordre retiré', async () => {
  for (const [l, ecriture] of [['fr', 'arabe'], ['dr', 'arabe'], ['dr', 'latin'], ['ar', 'arabe']]) {
    await langue(l, ecriture); await ouvrir('C.1', { parent: true });
    for (const quoi of ['.rate-plus', '.rate-minus', '.rate-plus', '.rate-minus', '.rate-plus', '.rate-plus']) { journal.length = 0; await toucher(vue.querySelector(`.rating-adult ${quoi}`)); await repos(); assert.ok(journal.length, `${l} : la consigne suivante est dite`); assert.deepEqual(journal.map((x) => x.texte).filter(contientUnInterdit), [], l); assert.ok(contenu.COMMANDS.some((c) => c.id === vue.querySelector('.exercise-body select').value), l); }
  }
});

await essai('A', 'tous les jeux, ouverts un par un en français, en darija et en arabe : aucun ne montre ni ne dit un ordre retiré', async () => {
  for (const [l, ecriture] of [['fr', 'arabe'], ['dr', 'arabe'], ['dr', 'latin'], ['ar', 'arabe']]) { await langue(l, ecriture); for (const g of GOALS) { await ouvrir(g.id, { parent: true }); const lus = [...morceaux(vue), ...journal.map((x) => x.texte)]; assert.deepEqual(lus.filter(contientUnInterdit), [], `${g.id} en ${l}`); } }
});

await essai('A', 'un jeu futur ne peut pas ressortir un ordre retiré sans le vouloir : les listes complètes ne servent qu’aux fichiers nommés ici', async () => {
  const PERMIS = { TOUTES_LES_CONSIGNES: [], CONSIGNES_SANS_SON: [], TOUS_LES_GESTES: ['ex-emotions.js'], TOUTES_LES_CONSIGNES_DOUBLES: [], MORE_COMMANDS: ['content-plus.js'], MORE_GESTURES: ['content-plus.js'] };
  for (const [nom, permis] of Object.entries(PERMIS)) {
    const lus = fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js') && new RegExp(`\\b${nom}\\b`).test(fs.readFileSync(path.join(ROOT, 'modules', f), 'utf8')));
    assert.ok(lus.includes('content.js'), `${nom} existe`); assert.deepEqual(lus.filter((f) => f !== 'content.js'), permis, nom);
  }
});

// ==================== B. Manger ne fait plus rien gagner ====================
const REPAS = ['V.1', 'V.2', 'V.3'];
const NOTE_REUSSI = '.rate-plus';
// 02/01/2027 (partie 2) : une note s'écrit cadenas ouvert seulement. L'adulte l'ouvre, note, et le referme ; le jeu de l'enfant ne bouge pas.
const cadenas = (ouvert) => { state.parent = ouvert; document.dispatchEvent(new CustomEvent('kalimati-parent', { detail: { parent: ouvert, lang: state.lang } })); }; const noterEnAdulte = async (...boutons) => { cadenas(true); for (const sel of boutons) await toucher(vue.querySelector(sel)); cadenas(false); };
const RECOMPENSES = ['.tokens', '.token', '.token-board', '.star-bar', '.kid-star', '.kid-level', '.level-chip', '.level-bar', '.friend-reward-slot'];
// Tout ce que l'enfant peut gagner : étoiles, autocollants, amis, niveaux ; et tout ce qui le fête : petits sons, bandeau, fenêtre, téléphone qui vibre.
let vibrations = 0; navigator.vibrate = () => { vibrations += 1; return true; };
const gains = async () => ({ vibrations, etoiles: recompenses.rewardState(), amis: (await db.getSetting('friendsAlbum')) || null, niveaux: (await db.getSetting('levels')) || {}, sons: media.getSoundPlayedCount(),
  fetes: document.body.querySelectorAll('.level-toast, dialog, .kid-overlay, .friend-reward-slot > *, .praise, .session-end-card').length, dits: journal.filter((x) => /bravo|jeton|برافو|أحسنت|gagn/i.test(x.texte)).map((x) => x.texte) });
const manger = async (id, fois) => {
  for (let i = 0; i < fois; i += 1) {
    if (id === 'V.1') await toucher(vue.querySelector('.plate'));
    else if (id === 'V.3') { await toucher(vue.querySelector('.glass')); if (vue.querySelector('.water').style.height === '0%') await toucher(vue.querySelector('.glass')); }
    else {
      let morceau = vue.querySelector('.piece:not(.eaten)'); // l'assiette vide : l'ancien code la remplit tout seul après 1,2 s, le nouveau attend un toucher
      if (!morceau) { await repos(); if (!vue.querySelector('.piece:not(.eaten)')) await toucher(vue.querySelectorAll('.fork-plate button').find((b) => !b.disabled)); morceau = vue.querySelector('.piece:not(.eaten)'); }
      await toucher(morceau);
    }
  }
};

await essai('B', '30 bouchées, 30 morceaux, 30 gorgées, puis 6 notes « réussi » : ni étoile, ni autocollant, ni ami, ni niveau, ni jardin, ni son de réussite, ni bravo, et pas un mot pour pousser à manger', async () => {
  await db.setSetting('levels', { 'V.1': { currentLevel: 3, starsInLevel: 4, maxUnlocked: 3 } }); await niveaux.loadLevels(); // une famille qui a déjà joué
  for (const parent of [false, true]) for (const id of REPAS) {
    nav.leave(); const avant = await gains(); await ouvrir(id, { parent }); // l'écran ouvert ne fait rien gagner non plus
    await manger(id, 30); await repos(); assert.deepEqual(journal.map((x) => x.texte), [], `${id} : pas une parole pendant 30 touchers`); for (let i = 0; i < 6; i += 1) await noterEnAdulte(`.rating-adult ${NOTE_REUSSI}`); await repos();
    assert.deepEqual(await gains(), avant, `${id}, cadenas ${parent ? 'ouvert' : 'fermé'}`);
  }
  for (const id of REPAS) assert.equal((await essaisDe(id)).filter((t) => t.result === 'plus').length, 12, `${id} : les notes de l’adulte restent`);
  const lus = await essaisDe('V.3'); assert.equal(evaluate(goalById('V.3'), lus, lus).status, 'done', 'la note de l’adulte avance l’objectif comme avant');
});

await essai('B', 'la cotation détaillée, celle d’un professionnel, ne fait rien gagner non plus', async () => {
  await aba.setRatingDetail(true); // le réglage d'un téléphone de professionnel
  for (const id of REPAS) { nav.leave(); const avant = await gains(); await ouvrir(id, { parent: true }); await voir(() => vue.querySelector('.rating-detail-row'), `${id} : la rangée détaillée est là`); for (const b of vue.querySelectorAll('.rating-detail-row button')) for (let i = 0; i < 2; i += 1) await toucher(b); await repos(); assert.deepEqual(await gains(), avant, id); assert.deepEqual(journal.map((x) => x.texte), [], `${id} : pas une parole`); const notes = await essaisDe(id); assert.equal(notes.length, 12, `${id} : douze notes écrites`); assert.equal(notes.filter((t) => t.result === 'plus').length, 2); }
});

await essai('B', 'le sablier du repas va jusqu’au bout : une phrase calme, sans applaudissement, ni jeton, ni étoile', async () => {
  for (const [l, ecriture, fin] of [['fr', 'arabe', /^Le repas est fini\.$/], ['dr', 'arabe', /سالا/], ['ar', 'arabe', /[\u0600-\u06FF]/]]) for (const id of REPAS) {
    await langue(l, ecriture); nav.leave(); const avant = await gains(); await ouvrir(id); const demarrer = vue.querySelector('.timer .btn.primary'); assert.ok(demarrer, `${id} : le sablier`); demarrer.click(); F.avancerHeure(15 * 60000 + 1000); await voir(() => journal.length, `${id} en ${l} : la fin est dite`); await repos();
    assert.equal(journal.length, 1, `${id} en ${l} : ${journal.map((x) => x.texte).join(' / ')}`); assert.match(journal[0].texte, fin); assert.deepEqual(await gains(), avant, `${id} en ${l}`);
  }
});

await essai('B', 'à l’écran du repas : aucune étoile, aucun jeton, aucun niveau, cadenas fermé ou ouvert ; le verre répond encore', async () => {
  for (const [l, ecriture] of [['fr', 'arabe'], ['dr', 'arabe'], ['dr', 'latin'], ['ar', 'arabe'], ['en', 'arabe']]) for (const parent of [false, true]) for (const id of REPAS) {
    await langue(l, ecriture); await ouvrir(id, { parent }); const dire = `${id} en ${l}, cadenas ${parent ? 'ouvert' : 'fermé'}`;
    for (const c of RECOMPENSES) assert.equal(vue.querySelectorAll(c).length, 0, `${dire} : ${c}`);
    assert.doesNotMatch(vue.textContent, /⭐|★|☆|🏅|🌟/u, dire);
  }
  await langue('fr'); await ouvrir('V.3'); const eau = () => vue.querySelector('.water').style.height; assert.equal(eau(), '100%'); for (const h of ['80%', '60%', '40%', '20%', '0%', '100%']) { await toucher(vue.querySelector('.glass')); assert.equal(eau(), h); }
  await toucher(vue.querySelector('.glass')); await toucher(bouton(/Renversé/)); assert.equal(eau(), '100%', 'renversé : le verre se remplit'); assert.ok(journal.some((x) => /pas grave/.test(x.texte)), 'et c’est dit gentiment');
});

// La feuille de style, sans ses commentaires : les règles écrites pour ce sélecteur exact, celles d'un @media à part.
const STYLE = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8').replace(/\/\*[^]*?\*\//g, '');
const reglesDe = (selecteur, feuille = STYLE) => [...feuille.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].trim() === selecteur).map((m) => m[2]).join(';');
const TOUS_LES_STYLES = [STYLE, ...fs.readdirSync(path.join(ROOT, 'css')).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(ROOT, 'css', f), 'utf8').replace(/\/\*[^]*?\*\//g, ''))].join('\n');
const enMedia = (condition) => [...STYLE.matchAll(/@media ([^{]+)\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g)].filter((m) => m[1].trim() === condition).map((m) => m[2]).join('\n'); const HORS_MEDIA = STYLE.replace(/@media [^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
await essai('B', 'V.1 : chaque toucher se voit, le trentième comme le premier : la marque revient à chaque fois, part toute seule, et le style en fait un mouvement', async () => {
  await ouvrir('V.1'); const assiette = vue.querySelector('.plate'); const marquee = () => assiette.classList.contains('pressed'); const touche = () => { F.avancerHeure(2000); assiette.click(); }; assert.ok(!marquee());
  for (let i = 1; i <= 30; i += 1) { touche(); assert.ok(marquee(), `toucher n° ${i} : la marque est là`); await repos(); assert.ok(!marquee(), `toucher n° ${i} : la marque part toute seule, sinon le toucher suivant ne se voit pas`); }
  touche(); touche(); assert.ok(marquee()); assert.equal(minuteurs.size, 1, 'deux touchers rapprochés : le deuxième tient l’assiette serrée aussi longtemps que le premier'); const [duree] = minuteurs.values(); assert.ok(duree >= 100 && duree <= 300, `elle part vite (${duree} ms demandées) : le toucher d’après se voit aussi`); await repos(); assert.ok(!marquee());
  // Visible sans animation : le thème de départ (« doux ») coupe toutes les transitions. Et sans mouvement pour qui n'en veut pas : là, c'est le bord qui change.
  const appui = reglesDe('.plate.pressed', HORS_MEDIA); const taille = Number(/transform:\s*scale\(([\d.]+)\)/.exec(appui)?.[1]); assert.ok(taille >= 0.85 && taille <= 0.96, `l’assiette se serre pour de vrai (« ${appui.trim()} »)`); assert.doesNotMatch(appui, /animation/, 'rien qui clignote');
  for (const [dire, regle] of [['réglage « Mouvement réduit »', reglesDe('html.motion-reduced .plate.pressed', HORS_MEDIA)], ['téléphone en mouvement réduit', reglesDe('.plate.pressed', enMedia('(prefers-reduced-motion: reduce)'))]]) { assert.match(regle, /transform:\s*none/, `${dire} : rien ne bouge`); assert.match(regle, /border-color:\s*(?!#E6E0D4)[^;]+/i, `${dire} : le bord répond`); }
  const bougent = [...TOUS_LES_STYLES.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /(transform|scale|zoom)\s*:/.test(m[2])).flatMap((m) => m[1].split(',').map((x) => x.trim())).filter((x) => /\.plate(?![\w-])[^\s>+~]*$/.test(x)); assert.deepEqual(bougent.sort(), ['.plate.pressed', '.plate.pressed', 'html.motion-reduced .plate.pressed'], 'aucune autre règle, dans aucun thème, ne défait ce mouvement');
});

// La couleur du bord, cherchée comme le fait le téléphone : toutes les feuilles dans l'ordre de la page, le thème, le jour ou la nuit, la règle la plus précise.
const DECLARATIONS = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/rel="stylesheet" href="([^"]+)"/g)].flatMap(([, feuille]) => {
  const sorties = []; const pile = []; let mot = '';
  for (const [c] of fs.readFileSync(path.join(ROOT, feuille), 'utf8').replace(/\/\*[^]*?\*\//g, '').matchAll(/"[^"]*"|'[^']*'|\([^()]*\)|[^]/g)) {
    if (c === '{') { pile.push(mot.trim().replace(/\s+/g, ' ')); mot = ''; } else if (c === ';' || c === '}') {
      const m = /^\s*([\w-]+)\s*:\s*([^]+?)\s*$/.exec(mot); const dans = (oui) => pile.filter((x) => x.startsWith('@') === oui).join(' '); if (m) sorties.push({ selecteur: dans(false), media: dans(true), prop: m[1], valeur: m[2] }); mot = ''; if (c === '}') pile.pop();
    } else mot += c;
  }
  return sorties;
});
const poids = (s) => (s.match(/[.[:]/g) || []).length * 10 + (/^html/.test(s) ? 1 : 0);
const quiGagne = (prop, selecteurs, medias) => DECLARATIONS.filter((d) => prop.test(d.prop) && medias.includes(d.media)).flatMap((d) => d.selecteur.split(',').map((x) => x.trim()).filter((x) => selecteurs.includes(x)).map((x) => ({ ...d, poids: poids(x) }))).sort((a, b) => a.poids - b.poids).at(-1)?.valeur;
const clair = (hex) => hex.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3').match(/../g).map((x) => parseInt(x, 16) / 255); const lumiere = (hex) => clair(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a, b) => { const [x, y] = [lumiere(a), lumiere(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
// Un vert qui se voit : le vert domine, ou il est à égalité avec le bleu (la sarcelle), et la couleur n'est pas un gris.
const vertFranc = (hex) => { const [r, v, b] = clair(hex); const haut = Math.max(r, v, b); return v >= b - 0.1 && v > r && (haut - Math.min(r, v, b)) / haut > 0.2; };
const VERTS = ['--success', '--success-fill', '--success-ink', '--brand', '--brand-dark', '--brand-soft', '--soft', '--accent-soft', '--plus'];
await essai('B', 'V.1 sans mouvement : le bord touché prend une couleur de la charte, par son rôle, jamais celle de « bravo » ; dans chaque thème, de jour et de nuit, ce n’est pas le bord au repos', async () => {
  assert.ok(DECLARATIONS.length > 10000, `${DECLARATIONS.length} déclarations lues`); assert.ok(vertFranc('#4FC3B8') && vertFranc('#2C7A63') && !vertFranc('#8C8371') && !vertFranc('#7E8C86'), 'la sarcelle et le vert de réussite sont bien reconnus');
  const themes = (await M('modules/about.js')).THEMES.map((t) => t.id); for (const id of ['doux', 'scolaire', 'simple', 'contraste']) assert.ok(themes.includes(id), id);
  const NUIT = '@media (prefers-color-scheme: dark)'; const SANS_MOUVEMENT = '@media (prefers-reduced-motion: reduce)'; const BORD = /^border(-color)?$/; const proches = new Set();
  const auTelephone = (id) => ['.plate', '.plate.pressed', `:root[data-theme="${id}"] .plate.pressed`]; const auReglage = (id) => [...auTelephone(id), 'html.motion-reduced .plate.pressed', `html.motion-reduced[data-theme="${id}"] .plate.pressed`];
  const inconnues = DECLARATIONS.filter((d) => /^border(?!-radius)/.test(d.prop) && d.selecteur.split(',').map((x) => x.trim()).some((x) => /\.plate(?![\w-])[^\s>+~]*$/.test(x) && !(BORD.test(d.prop) && ['', NUIT, SANS_MOUVEMENT].includes(d.media) && themes.some((id) => auReglage(id).includes(x)))));
  assert.deepEqual(inconnues, [], 'une règle que cet essai ne sait pas lire change le bord de l’assiette : la lui apprendre');
  const touchee = DECLARATIONS.filter((d) => /\.plate[^\s>+~,]*\.pressed/.test(d.selecteur)).map((d) => `${d.media} ${d.prop}`.trim()).sort();
  assert.deepEqual(touchee, [`${SANS_MOUVEMENT} border-color`, `${SANS_MOUVEMENT} border-color`, `${SANS_MOUVEMENT} transform`, 'animation', 'border-color', 'border-color', 'transform', 'transform'], 'l’assiette touchée ne change que par ces règles : ni fond, ni anneau, ni clignotement');
  for (const id of themes) for (const nuit of [false, true]) {
    const quand = `${id}, ${nuit ? 'nuit' : 'jour'}`; const medias = nuit ? ['', NUIT] : [''];
    assert.equal(quiGagne(/^border-radius$/, ['.visual', '.plate .visual', ':root[data-theme] .visual', ':root[data-theme] .plate .visual', `:root[data-theme="${id}"] .visual`, `:root[data-theme="${id}"] .plate .visual`], medias), '50%', `${quand} : le fond du dessin est rond, il ne mord pas sur le bord de l’assiette`);
    const couleur = (v) => { const role = /^var\((--[\w-]+)\)$/.exec(v)?.[1]; if (!role) return v.toUpperCase(); const dit = quiGagne(new RegExp(`^${role}$`), [':root', `:root[data-theme="${id}"]`], medias); assert.ok(dit, `${quand} : le rôle ${role} n’existe pas`); return couleur(dit); };
    const auRepos = couleur(/#\w+$|var\([^)]+\)$/.exec(quiGagne(BORD, ['.plate'], medias))[0]); const interdites = VERTS.map((r) => couleur(`var(${r})`));
    for (const [dire, ecrit] of [['réglage « Mouvement réduit »', quiGagne(BORD, auReglage(id), medias)], ['téléphone en mouvement réduit', quiGagne(BORD, auTelephone(id), [...medias, SANS_MOUVEMENT])]]) {
      assert.match(ecrit, /^var\(--[\w-]+\)$/, `${dire} : le bord touché passe par un rôle de la charte (« ${ecrit} »)`); const touche = couleur(ecrit);
      assert.ok(!vertFranc(touche) && !interdites.includes(touche), `${quand} : ${touche} ressemble à « bravo »`); assert.notEqual(touche, auRepos, `${quand} : le bord ne change pas`); if (contraste(touche, auRepos) < 2) proches.add(quand);
    }
  }
  assert.deepEqual([...proches], [], 'au moins 2 pour 1 entre le bord touché et le bord au repos, dans chaque thème, de jour et de nuit');
});

await essai('B', 'V.2 : l’assiette vide reste vide ; un toucher de l’enfant remet les cinq morceaux, au doigt, au clavier et au contacteur', async () => {
  await ouvrir('V.2'); const assiette = vue.querySelector('.fork-plate'); const morceaux = () => assiette.querySelectorAll('.piece:not(.eaten)').length; const actifs = () => assiette.querySelectorAll('button').filter((b) => !b.disabled);
  assert.equal(morceaux(), 5);
  for (let i = 4; i >= 0; i -= 1) { await toucher(assiette.querySelector('.piece:not(.eaten)')); assert.equal(morceaux(), i); if (i) assert.equal(actifs().length, i, 'un morceau mangé ne se touche plus, même au clavier'); }
  await repos(); assert.equal(morceaux(), 0, 'plus rien ne peut arriver tout seul : toujours vide');
  assert.equal(actifs().length, 1, 'un seul bouton : l’assiette vide'); const vide = actifs()[0]; assert.equal(vide.tagName, 'BUTTON'); const nom = vide.getAttribute('aria-label'); assert.ok(nom, 'il a un nom');
  for (const l of ['ar', 'dr']) assert.doesNotMatch(E.arabicText(nom, l), /[A-Za-zÀ-ÿ]/, `son nom existe déjà en ${l}`);
  await toucher(vide); assert.equal(morceaux(), 5, 'un toucher la remplit'); assert.equal(actifs().length, 5);
});

await essai('B', 'V.2 au doigt : un double toucher sur l’assiette vide la remplit et ne mange rien ; sur le dernier morceau, il ne la remplit pas ; deux morceaux touchés vite comptent tous les deux ; un enfant qui tape sans s’arrêter a toujours une réponse', () => {
  const vu = lancerLApplication('fr', 'assiette');
  for (const [quand, il] of Object.entries({ depart: 5, quatre: 1, dernierDeuxFois: 0, videDeuxFois: 5, unPeuApres: 4, deuxMorceauxVite: 2 })) assert.equal(vu[quand], il, `${quand} : morceaux dans l’assiette`);
  for (const [rythme, remplir, manger] of vu.sansArret) assert.ok(remplir * rythme <= 600 + rythme && manger * rythme <= 600 + rythme, `un toucher toutes les ${rythme} ms, sans s’arrêter : l’assiette se remplit au toucher n° ${remplir}, un morceau part au n° ${manger}`);
  assert.deepEqual(vu.sansDoigt, [5, 5], 'au clavier et au contacteur, l’assiette vide se remplit tout de suite');
});

await essai('B', 'corriger ou annuler une note du repas ne fait ni montée de niveau, ni bravo', async () => {
  for (const id of REPAS) {
    await ouvrir(id, { parent: true }); const avant = await gains();
    for (let i = 0; i < 6; i += 1) { await toucher(vue.querySelector('.rating-adult .rate-minus')); await toucher(vue.querySelector('.n1-fix-plus')); }
    await toucher(bouton(/Annuler la dernière note/)); await repos();
    assert.deepEqual((await essaisDe(id)).map((t) => t.result), Array(5).fill('plus'), `${id} : cinq notes corrigées, une annulée`); assert.deepEqual(await gains(), avant, id);
  }
});

// La liste d'une activité, comme l'enfant l'ouvre : la tuile, puis les lignes.
const ouvrirListe = async (emoji, { parent = false } = {}) => { nav.leave(); state.parent = parent; nav.openSession(); await fini(); await toucher(vue.querySelectorAll('.kid-tile').find((b) => b.textContent.includes(emoji))); await voir(() => vue.querySelectorAll('.kid-goal').length > 5, 'la liste s’ouvre'); };
const ligneDe = (id, l = state.lang) => vue.querySelectorAll('.kid-goal').find((r) => r.querySelector('.goal-title').textContent === S.goalTitle(goalById(id), l));
await essai('B', 'la liste « Je fais seul » ne montre à l’enfant ni réussites ni pastille pour les trois jeux du repas, et les montre pour les autres', async () => {
  await garder(REPAS.concat('U.1').flatMap((id) => Array.from({ length: 10 }, () => note(id, 'plus', { ts: Date.now() - 3 * JOUR })))); await db.setSetting('levels', { 'V.1': { currentLevel: 2, starsInLevel: 3, maxUnlocked: 2 }, 'U.1': { currentLevel: 2, starsInLevel: 3, maxUnlocked: 2 } }); await niveaux.loadLevels();
  for (const [l, ecriture] of LANGUES) for (const parent of [false, true]) {
    await langue(l, ecriture); await ouvrirListe('🍽️', { parent }); const ligne = (id) => ligneDe(id, l);
    for (const id of REPAS) { const r = ligne(id); assert.ok(r, `${id} en ${l}`); assert.ok(!r.querySelector('.goal-sub')?.textContent, `${id} en ${l} : « ${r.querySelector('.goal-sub')?.textContent} »`); assert.equal(Boolean(r.querySelector('.chip')), parent, `${id} en ${l} : la pastille est pour l’adulte`); }
    assert.ok(ligne('U.1').querySelector('.goal-sub').textContent && ligne('U.1').querySelector('.chip'), `U.1 en ${l} garde les siens`);
  }
});

await essai('B', 'les autres jeux gagnent toujours : une note « réussi » donne une étoile, cinq un ami, dix un niveau avec son bravo', async () => {
  for (const id of ['Y.3', 'V.4']) { // 02/01/2027 : Y.3 à la place de Z.1, que l'enfant ne voit plus
    await ouvrir(id); const avant = await gains(); for (const c of ['.star-bar', '.kid-level', '.level-chip']) assert.ok(vue.querySelector(c), `${id} : ${c}`);
    let etoiles = 0; for (let i = 0; i < 11; i += 1) { await noterEnAdulte(`.rating-adult ${NOTE_REUSSI}`); etoiles = Math.max(etoiles, recompenses.rewardState().total); await choisirAutocollant(); }
    await repos(); const apres = await gains(); assert.ok(etoiles > avant.etoiles.total, `${id} : étoiles`); assert.ok(apres.sons > avant.sons, `${id} : le petit son`); assert.ok(niveaux.levelOf(id).currentLevel > 1 && journal.some((x) => /Bravo ! Niveau 1 terminé/.test(x.texte)), `${id} : le niveau et son bravo`); assert.ok(apres.amis?.unlocked?.length > 1 || vue.querySelector('.friend-reward-slot > *'), `${id} : l’ami`);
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
    await langue(l, ecriture); navigator.onLine = enLigne; const ecran = abcScreen({ back() {} }); vue.replaceChildren(ecran); await fini();
    const boite = vue.querySelector('.tsara-box'); assert.ok(boite, l); const cartes = boite.querySelectorAll('.tsara-card'); assert.deepEqual(cartes.map((c) => c.querySelector('strong').textContent), AUTRES, l);
    const page = nu(vue.textContent); for (const t of cachees) assert.ok(!page.includes(t), `${l} : ${t}`); textes.add(boite.textContent);
    assert.ok(cartes.every((c) => c.querySelectorAll('p').length === 3), 'à chaud, à éviter, prévention');
  }
  assert.equal(textes.size, 1); assert.match([...textes][0], /Repères rapides pour les parents et l’AVS/, 'la phrase du haut');
});

// ==================== D. F.3 : se taire n'est plus une erreur ====================
// Un vrai échange : la carte est posée dans la main de l'adulte. son : l'enfant fait un son ; sans micro, l'adulte dit ce qu'il a entendu.
const doigt = (el, type) => el.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, button: 0, clientX: 50, clientY: 50 }));
const echange = async ({ son, avecMicro = true }) => {
  micro.voix = son; micro.refus = !avecMicro; const avant = (await essaisDe('F.3')).length;
  if (!vue.querySelector('.pecs-card') || vue.querySelector('.pecs-card').style.visibility === 'hidden') await toucher(vue.querySelectorAll('.exercise-body button').at(-1));
  F.avancerHeure(2000); const carte = vue.querySelector('.pecs-card'); doigt(carte, 'pointerdown'); doigt(carte, 'pointerup');
  if (!avecMicro) { await voir(() => vue.querySelector('.exercise-body .rating-adult .rate-plus'), 'l’adulte peut dire ce qu’il a entendu'); await toucher(vue.querySelector(son ? '.exercise-body .rating-adult .rate-plus' : '.exercise-body .rating-adult .rate-minus')); }
  await voir(async () => (await essaisDe('F.3')).length === avant + 1 && vue.querySelectorAll('.exercise-body button').some((b) => b.closest('.row') && !b.closest('.rating-adult')), 'l’échange est noté et l’enfant peut recommencer'); await repos();
  return (await essaisDe('F.3')).at(-1);
};
const F3 = goalById('F.3'); const juger = (liste) => evaluate(F3, liste, liste);
const silence = (o = {}) => note('F.3', 'log', { item: 'c-x', meta: { vocalized: false, micro: true }, ...o }); const unSon = (o = {}) => note('F.3', 'plus', { item: 'c-x', meta: { vocalized: true, micro: true, auto: true, score: 1 }, ...o });
const ancienSilence = (o = {}) => note('F.3', 'minus', { item: 'c-x', meta: { vocalized: false, micro: true, auto: true, status: 'apres_erreur', erred: true, score: 0, errors: 1 }, ...o });
const CHIFFRES = ['score', 'erred', 'errors', 'status', 'helped', 'aide'];
const sansTraceErreur = (t, dire) => { for (const c of CHIFFRES) assert.ok(!(c in t.meta), `${dire} : meta.${c} = ${t.meta[c]}`); };

await essai('D', 'dix silences de suite, en vrai : dix simples passages, aucun « non réussi », et rien ne bouge dans les taux, les courbes, les niveaux et les bilans', async () => {
  const { goalChartData } = await M('modules/goal-charts.js'); const { septJours } = await M('modules/progres-chiffres.js'); const { buildBrief } = await M('modules/brief-data.js'); const { buildFollowupCard } = await M('modules/followup.js'); const { evaluateAll } = await M('modules/spaces.js'); const { topGoals } = await M('modules/goal-report.js'); const jour = jourDe(Date.now());
  await garder([...Array.from({ length: 12 }, (_, i) => note('B.1', i % 3 ? 'plus' : 'minus', { item: 'pomme', ts: Date.now() - 2 * JOUR })), ...Array.from({ length: 3 }, () => unSon({ ts: Date.now() - JOUR }))]); await niveaux.loadLevels();
  const mesures = async () => { const tous = (await db.getAllTrials()).sort((a, b) => a.ts - b.ts); const fiche = await buildFollowupCard(); const resume = buildBrief({ trials: tous, day: jour, evaluate });
    return { courbe: goalChartData(tous, 'F.3', { today: jour }).days, tout: goalChartData(tous, null, { today: jour }).days, sept: septJours(tous, jour), meilleurs: topGoals(tous, jour), autonomie: fiche.autonomy, reussis: [fiche.totals.scored, fiche.totals.plus, fiche.totals.prompt, fiche.totals.minus], semaines: resume.weeks.map((w) => [w.trials, w.plus, w.prompt, w.minus]), niveaux: await db.getSetting('levels'), etoiles: recompenses.rewardState(), but: [juger(tous.filter((t) => t.goalId === 'F.3')).pct, juger(tous.filter((t) => t.goalId === 'F.3')).status], autres: [...(await evaluateAll()).results].filter(([id]) => id !== 'F.3').map(([id, r]) => [id, r.pct, r.status, r.detail]) }; };
  const avant = await mesures(); await ouvrir('F.3');
  for (let i = 0; i < 10; i += 1) { const t = await echange({ son: false, avecMicro: i < 7 }); assert.equal(t.result, 'log', `silence n° ${i + 1}`); assert.equal(t.meta.vocalized, false); assert.equal(t.meta.micro, i < 7); sansTraceErreur(t, `silence n° ${i + 1}`); }
  assert.deepEqual(await mesures(), avant);
});

await essai('D', 'sans micro, si l’adulte ne répond pas, rien ne s’écrit jamais tout seul ; il répond plus tard, et une seule note s’écrit', async () => {
  for (const [son, attendu] of [[false, 'log'], [true, 'plus']]) {
    await vider(); await ouvrir('F.3'); micro.refus = true; F.avancerHeure(2000); const carte = vue.querySelector('.pecs-card'); doigt(carte, 'pointerdown'); doigt(carte, 'pointerup'); await voir(() => vue.querySelector('.exercise-body .rating-adult .rate-plus'), 'l’adulte peut répondre');
    F.avancerHeure(3600000); await repos(); assert.deepEqual(await db.getAllTrials(), [], 'une heure après, toujours rien'); await toucher(vue.querySelector(`.exercise-body .rating-adult ${son ? '.rate-plus' : '.rate-minus'}`)); await repos(); assert.deepEqual((await essaisDe('F.3')).map((t) => t.result), [attendu]);
  }
});

await essai('D', 'un son est noté « réussi » comme avant, avec le micro ou par l’adulte', async () => {
  await ouvrir('F.3'); for (const avecMicro of [true, false]) { const t = await echange({ son: true, avecMicro }); assert.equal(t.result, 'plus'); assert.equal(t.meta.vocalized, true); assert.equal(t.meta.micro, avecMicro); }
});

// Ce qui reste visible quand le cadenas est fermé : tout, sauf la zone de l'adulte (.rating-adult, cachée par le style).
// Les classes, les attributs et le style comptent aussi : une fête peut être une image ou une couleur. Le sable du sablier, lui, a le droit de couler.
const signes = (n) => (n.tagName === '#TEXT' || n.classList.contains('hourglass-fill') ? '' : JSON.stringify([n.tagName, n.className, n.attributes, n.dataset, Object.entries(n.style).filter(([, v]) => typeof v !== 'function')]));
const visible = (n) => (n.classList?.contains('rating-adult') || n.hidden ? '' : `${signes(n)}${n.childNodes.length ? n.childNodes.map(visible).join('') : n.textContent}|`);
await essai('D', 'cadenas fermé : l’enfant voit et entend exactement la même chose, qu’il ait fait un son ou non, même au cinquième son', async () => {
  const vu = {}; for (const [l, avecMicro] of [['fr', true], ['fr', false], ['dr', true]]) for (const son of [false, true]) {
    await vider(); await langue(l); await ouvrir('F.3'); const ecrans = []; for (let i = 0; i < 6; i += 1) { journal.length = 0; const sons = media.getSoundPlayedCount(); await echange({ son, avecMicro }); ecrans.push([visible(document.documentElement), journal.map((x) => x.texte), media.getSoundPlayedCount() - sons]); }
    const cle = `${l} ${avecMicro}`; if (!son) { vu[cle] = ecrans; assert.ok(ecrans[0][1].length >= 2, `${cle} : « Je veux », puis le mot`); assert.doesNotMatch(ecrans.join(), /ocalisation/); } else assert.deepEqual(ecrans, vu[cle], cle);
  }
  // Cadenas ouvert : l'adulte lit ce que le micro a entendu.
  await vider(); await ouvrir('F.3', { parent: true }); await echange({ son: false }); assert.match(vue.querySelectorAll('.rating-adult').map((x) => x.textContent).join(), /Pas de vocalisation entendue.*Corriger/); await echange({ son: true }); assert.match(vue.querySelectorAll('.rating-adult').map((x) => x.textContent).join(), /Vocalisation entendue ✅.*Corriger/);
});

await essai('D', 'cadenas fermé, un écran plus loin : la liste « Je parle » est la même après cinq silences ou cinq sons, et le jeu n’a ni étoile ni niveau à montrer ; l’adulte, lui, garde sa pastille', async () => {
  const lire = async (parent) => { const r = []; for (const [l, ecriture] of LANGUES) { await langue(l, ecriture); await ouvrirListe('🗣️', { parent }); const ligne = ligneDe('F.3', l); assert.ok(ligne, l); r.push(visible(ligne)); if (!parent) assert.ok(ligneDe('F.1', l).querySelector('.chip'), `${l} : les autres jeux gardent la leur`); } return r; };
  const vus = {}; for (const [nom, f] of [['silences', silence], ['sons', unSon]]) { await vider(); await garder(Array.from({ length: 5 }, () => f({ ts: Date.now() - JOUR }))); vus[nom] = [await lire(false), await lire(true)]; }
  assert.deepEqual(vus.sons[0], vus.silences[0], 'l’enfant lit la même ligne'); assert.notDeepEqual(vus.sons[1], vus.silences[1], 'l’adulte voit « En cours », puis « Atteint »');
  for (const parent of [false, true]) { await ouvrir('F.3', { parent }); for (const c of RECOMPENSES) assert.equal(vue.querySelectorAll(c).length, 0, `F.3, cadenas ${parent ? 'ouvert' : 'fermé'} : ${c}`); }
});

await essai('D', '« Corriger » marche dans les deux sens, et deux fois rend l’échange comme il était', async () => {
  const TRACES = ['avant', 'corrige', 'corrigeLe', 'corrected']; const mesure = (t) => ({ ...t, updatedAt: undefined, meta: Object.fromEntries(Object.entries(t.meta).filter(([c]) => !TRACES.includes(c) && !['score', 'status'].includes(c))) });
  await ouvrir('F.3', { parent: true });
  for (const son of [false, true]) {
    const depart = await echange({ son }); const corriger = () => toucher(bouton(/^Corriger$/)); const lire = async () => (await essaisDe('F.3')).at(-1); const n = (await essaisDe('F.3')).length;
    await corriger(); let t = await lire(); assert.deepEqual([t.id, t.result, t.meta.vocalized], [depart.id, son ? 'log' : 'plus', !son]); if (son) sansTraceErreur(t, 'son corrigé en silence'); else assert.equal(t.meta.score, 1);
    await corriger(); t = await lire(); assert.deepEqual(mesure(t), mesure(depart), 'retour exact'); if (!son) sansTraceErreur(t, 'silence corrigé deux fois'); else assert.equal(t.meta.score, 1); assert.equal((await essaisDe('F.3')).length, n, 'toujours un seul essai');
    await corriger(); await corriger(); t = await lire(); if (!son) sansTraceErreur(t, 'quatre fois'); assert.equal(t.result, depart.result);
  }
});

await essai('D', 'l’objectif : cinq sons dans dix échanges de suite ou moins, dans n’importe quel ordre ; un silence ne le fait jamais reculer', async () => {
  assert.equal(juger(Array.from({ length: 4 }, () => unSon())).status, 'progress'); assert.equal(juger(Array.from({ length: 5 }, () => unSon())).status, 'done', 'atteint dès le cinquième son');
  let graine = 7; const hasard = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
  for (let tour = 0; tour < 60; tour += 1) { const ordre = [1, 1, 1, 1, 1, 0, 0, 0, 0, 0].map((x) => [hasard(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => (x ? unSon() : silence())); assert.equal(juger(ordre).status, 'done', ordre.map((t) => t.result).join()); ordre.push(...Array.from({ length: 20 }, () => silence())); assert.equal(juger(ordre).status, 'done', 'vingt silences après : toujours atteint'); }
  for (let tour = 0; tour < 40; tour += 1) { const liste = []; let mieux = 0; for (let i = 0; i < 40; i += 1) { liste.push(hasard() < 0.3 ? unSon() : silence()); const r = juger(liste); assert.ok(r.pct >= mieux, 'le chiffre ne descend jamais'); mieux = r.pct; } }
  const rares = Array.from({ length: 6 }, () => [unSon(), ...Array.from({ length: 10 }, () => silence())]).flat(); const r = juger(rares); assert.equal(r.status, 'progress', 'six sons en soixante-six échanges : pas atteint'); assert.equal(r.pct, 20);
  const bord = (n) => [unSon(), unSon(), ...Array.from({ length: n - 5 }, () => silence()), unSon(), unSon(), unSon()]; // cinq sons, le premier et le dernier aux deux bouts
  assert.deepEqual([juger(bord(9)).status, juger(bord(10)).status, juger(bord(11)).status, juger(bord(11)).pct], ['done', 'done', 'progress', 80], 'cinq sons en dix échanges : oui ; en onze : pas encore');
  assert.equal(juger([]).status, 'todo'); assert.deepEqual([juger([silence()]).status, juger([silence()]).pct], ['progress', 0]);
  // Les silences d'avant, écrits « non réussi », sont lus comme des silences, et ne sont pas réécrits.
  const anciens = [unSon(), ancienSilence(), unSon(), ancienSilence(), unSon(), silence(), unSon(), ancienSilence(), unSon(), ...Array.from({ length: 20 }, () => ancienSilence())]; const copie = JSON.stringify(anciens); assert.equal(juger(anciens).status, 'done'); assert.equal(JSON.stringify(anciens), copie);
});

await essai('D', 'une famille qui avait atteint F.3 le garde, avec sa date, sans « à consolider »', async () => {
  const { evaluateAll } = await M('modules/spaces.js'); const { ATTEINTS_KEY } = await M('modules/objectifs-atteints.js'); const jourA = (n) => jourDe(Date.now() - n * JOUR);
  // Atteint avant la 11.07 (dix sons, puis dix silences notés « non réussi »), et date déjà écrite chez une autre famille.
  await garder([...Array.from({ length: 10 }, () => unSon({ ts: Date.now() - 9 * JOUR })), ...Array.from({ length: 10 }, () => ancienSilence({ ts: Date.now() - 8 * JOUR }))]);
  let r = (await evaluateAll()).results.get('F.3'); assert.deepEqual([r.status, r.day, Boolean(r.aConsolider)], ['done', jourA(9), false]);
  await db.setSetting(ATTEINTS_KEY, { v: 1, depuis: 1, vus: 0, jour: jourA(20), lus: 0, atteints: { 'F.3': { jour: jourA(30) } } }); await garder(Array.from({ length: 12 }, () => silence({ ts: Date.now() - JOUR })));
  r = (await evaluateAll()).results.get('F.3'); assert.deepEqual([r.status, r.day, Boolean(r.aConsolider)], ['done', jourA(30), false], 'la date écrite ne change pas');
});

await essai('D', 'la date de F.3 est le vrai premier jour, d’où que vienne la famille, même si l’enfant s’est tu hier ; écrite, elle ne change plus', async () => {
  const { evaluateAll } = await M('modules/spaces.js'); const { ATTEINTS_KEY } = await M('modules/objectifs-atteints.js'); const { buildBrief } = await M('modules/brief-data.js'); const jourA = (n) => jourDe(Date.now() - n * JOUR);
  const oui = unSon; const non = ancienSilence; const le = (n, ...suite) => suite.map((f) => f({ ts: Date.now() - n * JOUR })); // cinq sons en huit échanges il y a 40 jours : la règle d'avant (dix échanges) disait non
  const histoires = { 'puis trois cents silences': [...le(40, oui, non, oui, non, oui, non, oui, oui), ...Array.from({ length: 30 }, (_, i) => le(39 - i, ...Array(10).fill(non))).flat()], 'puis dix silences': [...le(40, oui, non, oui, non, oui, non, oui, oui), ...le(39, ...Array(10).fill(non))], 'puis cinq sons sur dix, dix jours plus tard : la règle d’avant disait oui ce jour-là': [...le(40, oui, non, oui, non, oui, non, oui, oui), ...le(39, ...Array(8).fill(non)), ...le(30, ...Array(5).fill([oui, non]).flat())] };
  for (const [nom, debut] of Object.entries(histoires)) for (const dernier of [null, 1, 0]) for (const [version, regle] of [['de la 11.12, sans aucune date', null], ['de la 11.19, jours déjà examinés jusqu’à avant-hier', 2], ['de la 11.19, jours déjà examinés jusqu’à hier', 1]]) {
    await vider(); const notes = [...debut, ...(dernier === null ? [] : le(dernier, non))]; await garder(notes);
    if (regle) await db.setSetting(ATTEINTS_KEY, { v: 1, depuis: Date.now() - 100 * JOUR, vus: 0, jour: jourA(regle), lus: notes.filter((t) => t.day < jourA(regle)).length, atteints: {} });
    const { results, all } = await evaluateAll(); const dire = `${nom} ; ${dernier === null ? 'rien depuis' : `un silence il y a ${dernier} jour`} ; ${version}`; assert.deepEqual([results.get('F.3').status, results.get('F.3').day], ['done', jourA(40)], dire);
    assert.deepEqual(buildBrief({ trials: all, day: jourA(0), goalResults: results, evaluate }).milestones, [{ goalId: 'F.3', day: jourA(40) }], `${dire} : le résumé dit la même date`);
    await garder(le(50, oui, oui, oui, oui, oui)); assert.equal((await evaluateAll()).results.get('F.3').day, jourA(40), `${dire} : une date écrite ne change pas, même si des échanges plus vieux arrivent`);
  }
});

await essai('D', '« Atteint le… » n’est jamais une fausse date pour les autres objectifs non plus : P.3 et A.2, atteints d’un coup parce que F.3 n’y compte plus, prennent leur vrai premier jour', async () => {
  const { evaluateAll } = await M('modules/spaces.js'); const { ATTEINTS_KEY } = await M('modules/objectifs-atteints.js'); const { REINFORCERS } = await M('modules/content.js'); const jourA = (n) => jourDe(Date.now() - n * JOUR); const le = (n, o) => ({ ts: Date.now() - n * JOUR, ...o });
  // Il y a 40 jours : chaque objectif est rempli par B.1, mais les anciens silences de F.3, écrits « non réussi », le cachaient.
  const six = ['social', 'tangible'].flatMap((k) => REINFORCERS.filter((r) => r.kind === k).slice(0, 3)).map((r) => r.id); const serie = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const histoires = { 'A.2': [...six.flatMap((reinforcer, k) => [...serie(6, () => ({ ...note('B.1', 'plus', le(40 + k)), reinforcer })), ...serie(6, () => ({ ...ancienSilence(le(40 + k)), reinforcer }))]), ...[50, 51, 52].map((n) => ({ ...note('B.1', 'plus', le(n)), reinforcer: six[0] }))],
    'P.3': ['parents', 'psy', 'teacher'].flatMap((intervenant) => [...serie(20, (i) => ({ ...note('B.1', i % 10 ? 'plus' : 'minus', { item: `m${i}`, ...le(40) }), intervenant })), ...serie(20, () => ({ ...ancienSilence(le(40)), intervenant }))]) };
  const rates = (n, quand) => serie(n, (i) => ({ ...note('B.1', 'minus', le(quand)), reinforcer: six[i % 6], intervenant: ['parents', 'psy', 'teacher'][i % 3] }));
  for (const [id, debut] of Object.entries(histoires)) for (const [regarde, fin, consolider, quoi] of [[2, rates(1, 1), false, 'un essai raté hier'], [1, [], false, 'rien depuis'], [12, [...serie(10, (k) => note('B.1', 'plus', le(11 - k))), ...rates(60, 0)], true, 'un téléphone resté fermé onze jours, et plus rempli ce matin'], [null, rates(1, 1), false, 'aucun jour regardé']]) {
    await vider(); const notes = [...debut, ...fin]; await garder(notes); if (regarde) await db.setSetting(ATTEINTS_KEY, { v: 1, depuis: Date.now() - 100 * JOUR, vus: 0, jour: jourA(regarde), lus: notes.filter((t) => t.day < jourA(regarde)).length, atteints: {} });
    const r = (await evaluateAll()).results.get(id); assert.deepEqual([r.status, r.day, r.aConsolider], ['done', jourA(40), consolider], `${id}, ${quoi}`); assert.equal((await db.getSetting(ATTEINTS_KEY)).atteints[id].jour, jourA(40), `${id}, ${quoi} : la date écrite`);
  }
});

await essai('D', 'la date se cherche depuis le début seulement quand il y en a une à écrire : une longue histoire pas encore atteinte n’est pas relue à chaque ouverture', async () => {
  const { chercherAtteints } = await M('modules/objectifs-atteints.js'); const aujourdhui = jourDe(Date.now()); let lectures = 0; // compte les notes lues, pas les secondes
  const histoire = (derniers) => Array.from({ length: 3000 }, (_, i) => { const t = (i >= 3000 - derniers ? unSon : i % 10 < 2 ? unSon : ancienSilence)({ ts: Date.now() - (300 - Math.floor(i / 10)) * JOUR }); const { result } = t; return Object.defineProperty(t, 'result', { enumerable: true, get() { lectures += 1; return result; } }); });
  const regle = (liste) => ({ v: 1, depuis: 1, vus: 0, jour: aujourdhui, lus: liste.filter((t) => t.day < aujourdhui).length, atteints: {} });
  const longue = histoire(0); assert.equal(juger(longue).status, 'progress'); lectures = 0; assert.equal(chercherAtteints(regle(longue), longue), null); assert.ok(lectures < 100 * longue.length, `${lectures} lectures pour ${longue.length} échanges`);
  const atteinte = histoire(10); assert.equal(chercherAtteints(regle(atteinte), atteinte).atteints['F.3'].jour, atteinte.at(-1).day, 'atteint au 3 000e échange : la date est trouvée');
});

// Ce que lit l'adulte et le professionnel. Un enfant qui a fait un son en vingt échanges, à côté d'un autre jeu qui, lui, garde ses pourcentages.
const VINGT = () => [unSon({ ts: Date.now() - 2 * JOUR, prompt: null }), ...Array.from({ length: 13 }, () => silence({ ts: Date.now() - 2 * JOUR })), ...Array.from({ length: 6 }, () => ancienSilence({ ts: Date.now() - 2 * JOUR }))]; const PHRASE = 'Meilleure suite : 1/10 échanges avec un son (but 5/10)';
const TEMOIN = () => ['plus', 'minus', 'prompt', 'plus', 'plus', 'minus', 'plus', 'plus', 'plus', 'minus'].map((r) => ({ ...note('B.1', r, { item: 'pomme', ts: Date.now() - 2 * JOUR }), reinforcer: 'bulles', prompt: r === 'prompt' ? 'verbal' : null }));
await essai('D', 'F.3 n’entre dans aucun pourcentage ni aucun total, ni ses sons, ni ses silences, ni les anciens : les chiffres sont exactement ceux des autres jeux', async () => {
  const { goalChartData, decisionTips } = await M('modules/goal-charts.js'); const { septJours } = await M('modules/progres-chiffres.js'); const { buildBrief, helpWeeksFor } = await M('modules/brief-data.js'); const { buildFollowupCard } = await M('modules/followup.js'); const { evaluateAll } = await M('modules/spaces.js'); const { topGoals } = await M('modules/goal-report.js');
  const { matrix, reinforcerStats } = await M('modules/progress.js'); const { computeClinicalCohortMetrics } = await M('modules/cloud-cohort.js'); const { sectionAverages } = await M('modules/followup-schema.js'); const jour = jourDe(Date.now());
  const chiffres = async () => { const { all, results } = await evaluateAll(); const fiche = await buildFollowupCard(); const etude = await computeClinicalCohortMetrics(); const { scored, plus, prompt, minus } = fiche.totals;
    return { courbe: goalChartData(all, 'F.3', { today: jour }).days.map((d) => [d.total, d.accuracy]), toutes: goalChartData(all, null, { today: jour }).days, conseils: decisionTips(all), sept: septJours(all, jour), suivis: topGoals(all, jour), aides: helpWeeksFor(all, null, { day: jour }), semaines: buildBrief({ trials: all, day: jour, evaluate }).weeks.map(({ activeDays, ...w }) => w), fiche: [fiche.autonomy, fiche.days, fiche.intervenants, fiche.environments, fiche.prompts, scored, plus, prompt, minus],
      etude: [etude.totalAbaTrials, etude.autonomyRatePct], lieux: matrix(all).map((r) => r.cells.map((c) => [c.n, c.pct])), plaisirs: reinforcerStats(all).map((r) => [r.trials, r.rate]), autres: ['P.3', 'A.2', 'B.1'].map((id) => { const { pct, detail, status } = results.get(id); return [id, pct, detail, status]; }) }; };
  for (const temoin of [TEMOIN, () => []]) {
    await vider(); await garder(temoin()); const sans = await chiffres(); await garder(VINGT().map((t) => ({ ...t, reinforcer: 'bulles' }))); assert.deepEqual(await chiffres(), sans, temoin === TEMOIN ? 'avec un autre jeu' : 'F.3 seul : aucun chiffre, jamais « 100 % »');
    const fiche = await buildFollowupCard(); const but = fiche.goals.find((g) => g.id === 'F.3'); assert.deepEqual([but.status, but.count], ['progress', 20], 'la fiche garde l’objectif et le nombre d’échanges'); if (temoin !== TEMOIN) assert.equal(fiche.autonomy, null); assert.equal(sectionAverages(fiche).get('F').scored, 0, 'la moyenne de la section, chez le professionnel');
  }
});

await essai('D', 'à l’écran, F.3 se lit sans aucun « % » ni barre : Progrès, bilan imprimé, espace et feuille du professionnel ; il reste sa phrase et le nombre d’échanges', async () => {
  const { dashboardScreen } = await M('modules/dashboard.js'); const { cabinetScreen } = await M('modules/cabinet.js'); const { buildFollowupCard } = await M('modules/followup.js'); const { ouvrirEspace } = await M('modules/cabinet-espaces.js'); await garder([...TEMOIN(), ...VINGT()]); nav.leave(); state.parent = true; document.body.className = 'parent';
  try {
    vue.replaceChildren(dashboardScreen(nav)); await voir(() => vue.querySelector('.dash-row'), 'Progrès s’ouvre'); await fini(); const ligne = (id) => vue.querySelectorAll('.dash-row').find((r) => r.textContent.startsWith(id)); const bloc = (id) => vue.querySelectorAll('[data-goal]').find((b) => b.dataset.goal === id && b.classList.contains('stack'));
    const { textContent: lu } = ligne('F.3'); assert.ok(lu.includes(PHRASE) && lu.includes('20 échanges'), lu); assert.doesNotMatch(lu, /%|essai/, lu); assert.match(lu, /En cours/); assert.ok(!ligne('F.3').querySelector('.progress-bar'), 'pas de barre'); assert.match(ligne('B.1').textContent, /%/, 'les autres jeux gardent leur pourcentage'); assert.ok(ligne('B.1').querySelector('.progress-bar'));
    assert.ok(bloc('F.3'), 'F.3 reste dans « Progrès par objectif »'); assert.equal(bloc('F.3').textContent, `Objectif F.3${PHRASE} · 20 échanges`); assert.ok(!bloc('F.3').querySelector('.goal-chart-card'), 'sans courbe'); assert.ok(bloc('B.1').querySelector('.goal-chart-card'));
    for (const [l, ecriture] of [['ar', 'arabe'], ['dr', 'arabe'], ['dr', 'latin']]) { await langue(l, ecriture); const t = E.texteEcran(`${PHRASE} · 20 échanges`); if (ecriture === 'latin') assert.doesNotMatch(t, /[\u0600-\u06FF]|échange|Meilleure/, t); else assert.doesNotMatch(t, /[A-Za-zÀ-ÿ]/, t); } await langue('fr');
    const feuilles = []; const suivre = document.body.append; document.body.append = function garderLaFeuille(...n) { n.forEach((x) => { if (x?.classList?.contains('print-area')) feuilles.push(x); }); return suivre.apply(this, n); };
    try { await toucher(bouton(/Imprimer le bilan PEI/)); await voir(() => feuilles.length === 1, 'la feuille du bilan'); const cases = (f, id) => f.querySelectorAll('tr').find((r) => r.querySelector('td')?.textContent === id)?.querySelectorAll('td').map((c) => c.textContent); const bilan = cases(feuilles[0], 'F.3'); assert.equal(bilan[2], 'En cours'); assert.ok(bilan[3].startsWith(PHRASE) && bilan[3].includes('20 échanges'), bilan[3]); assert.doesNotMatch(bilan.join(), /%/); assert.match(cases(feuilles[0], 'B.1')[2], /%/);
      // Chez le professionnel : la vraie fiche de cette famille, dans le vrai cabinet.
      const fiche = await buildFollowupCard(); await db.putFollowup({ code: fiche.code, label: 'Lune', createdDay: fiche.day, updatedAt: Date.now(), snapshots: [fiche] }); ouvrirEspace('psy'); const cab = cabinetScreen({ parent: true, onClose() {} }); vue.replaceChildren(cab); await voir(() => cab.querySelector('.cab-patient'), 'le dossier est là'); await toucher(cab.querySelector('.cab-patient')); await voir(() => cab.querySelector('[role="tab"]'), 'le dossier s’ouvre');
      const but = (id) => cab.querySelectorAll('.cab-goal-row').find((r) => r.querySelector('strong').textContent === id); const onglet = async (quoi) => { for (let i = 0; i < cab.querySelectorAll('[role="tab"]').length && !quoi(); i += 1) await toucher(cab.querySelectorAll('[role="tab"]')[i]); assert.ok(quoi(), String(quoi)); return quoi(); };
      await onglet(() => but('F.3')); assert.doesNotMatch(but('F.3').textContent, /%/); assert.match(but('F.3').textContent, /En cours/); assert.ok(!but('F.3').querySelector('.progress-bar')); assert.match(but('B.1').textContent, /%/); assert.ok(but('B.1').querySelector('.progress-bar'));
      await toucher(await onglet(() => bouton(/Fiche de suivi/, cab))); await voir(() => feuilles.length === 2, 'la feuille du professionnel'); const papier = cases(feuilles[1], 'F.3'); assert.match(papier[1], /En cours/); assert.deepEqual(papier.slice(2), ['—', '20 échanges']); assert.match(cases(feuilles[1], 'B.1')[2], /%/);
    } finally { document.body.append = suivre; await repos(); }
  } finally { document.body.className = ''; state.parent = false; }
});

// Un vrai dossier dans le vrai cabinet, avec les fiches données. Rend l'écran ; `onglet` ouvre les onglets un par un jusqu'à trouver.
const cabinet = async (fiches) => {
  const { cabinetScreen } = await M('modules/cabinet.js'); const { ouvrirEspace } = await M('modules/cabinet-espaces.js'); nav.leave(); state.parent = true; document.body.className = 'parent'; await db.putFollowup({ code: fiches[0].code, label: 'Lune', createdDay: fiches[0].day, updatedAt: Date.now(), snapshots: fiches });
  ouvrirEspace('psy'); const cab = cabinetScreen({ parent: true, onClose() {} }); vue.replaceChildren(cab); await voir(() => cab.querySelector('.cab-patient'), 'le dossier est là'); return cab;
};
await essai('D', 'une famille qui ne joue qu’à F.3 : chez le professionnel la fiche est là, pas « En attente » ; Progrès n’écrit pas « Aucun essai noté » à côté de ses échanges, et n’en compte aucun comme essai', async () => {
  const { buildFollowupCard } = await M('modules/followup.js'); const { dashboardScreen } = await M('modules/dashboard.js'); const RIEN = /Aucun essai noté sur|Pas encore d’essai noté|dès le premier essai/;
  const progres = async () => { nav.leave(); state.parent = true; document.body.className = 'parent'; vue.replaceChildren(dashboardScreen(nav)); await voir(() => vue.querySelector('.dash-row'), 'Progrès s’ouvre'); await fini(); return vue; }; const kpi = (re) => vue.querySelectorAll('.kpi').find((k) => re.test(k.textContent)).querySelector('strong').textContent;
  try {
    await garder(Array.from({ length: 30 }, (_, i) => [unSon, silence, ancienSilence][i % 3]({ ts: Date.now() - (i % 6) * JOUR - 60000 })));
    const cab = await cabinet([await buildFollowupCard()]); const carte = cab.querySelector('.cab-patient').textContent; assert.doesNotMatch(carte, /En attente|À revoir/, carte); assert.match(carte, /À jour/); assert.match(cab.textContent, /À revoir · 0/);
    await progres(); assert.match(vue.textContent, /Meilleure suite/); assert.doesNotMatch(vue.textContent, RIEN); assert.equal(kpi(/essais aujourd’hui/), '0', 'un son de F.3 n’est pas un essai noté, aujourd’hui non plus');
    // Rien du tout, ou seulement des échanges vieux de deux semaines : la phrase est vraie, elle reste. Une fiche vide est bien « En attente ».
    for (const notes of [[], [unSon({ ts: Date.now() - 14 * JOUR })]]) { await vider(); await garder(notes); await progres(); assert.match(vue.textContent, /Aucun essai noté sur les 7 derniers jours/); if (!notes.length) { const vide = await cabinet([await buildFollowupCard()]); assert.match(vide.querySelector('.cab-patient').textContent, /À revoir/); assert.match(vide.textContent, /En attente de fiche/); } }
  } finally { document.body.className = ''; state.parent = false; }
});

await essai('D', 'le professionnel ne lit pas « Léger recul » ni « -20 » parce que la façon de compter F.3 a changé entre deux fiches ; un vrai recul se lit toujours', async () => {
  const S2 = await M('modules/followup-schema.js'); const { buildFollowupCard } = await M('modules/followup.js'); const { cleanSnapshot } = await M('modules/pro-fiches.js'); const jourA = (n) => jourDe(Date.now() - n * JOUR);
  await garder([1, 2, 3].flatMap((j) => [...Array.from({ length: 10 }, (_, i) => note('B.1', i < 5 ? 'plus' : 'minus', { item: 'pomme', ts: Date.now() - j * JOUR })), ...Array.from({ length: 10 }, (_, i) => (i < 9 ? unSon : ancienSilence)({ ts: Date.now() - j * JOUR }))])); const neuve = await buildFollowupCard(); assert.equal(neuve.autonomy, 50);
  // La fiche que la version d'avant envoyait pour les mêmes essais : F.3 y compte (70 %), et elle ne porte pas la marque. Puis une fiche neuve à 70 %, et une famille sans F.3.
  const copie = (f, change) => { const c = JSON.parse(JSON.stringify(f)); change(c); return S2.normalizeFollowup(c); }; const a70 = (c) => { c.day = jourA(7); c.autonomy = 70; c.days.forEach((d) => { d.autonomy = 70; }); }; const sansMarque = (c) => { delete c.totals.sansF3; }; const sansF3 = (c) => { c.goals = c.goals.filter((g) => g.id !== 'F.3'); };
  const ancienne = copie(neuve, (c) => { a70(c); sansMarque(c); }); const neuve70 = copie(neuve, a70); const autreAncienne = copie(neuve, (c) => { a70(c); sansMarque(c); sansF3(c); }); const autreNeuve = copie(neuve, sansF3);
  const meteo = (f, avant) => S2.weatherBetween(f, avant).label; assert.equal(meteo(neuve, ancienne), 'En progression', 'mêmes essais, l’enfant n’a pas reculé'); assert.equal(meteo(neuve, neuve70), 'Léger recul', 'un vrai recul, entre deux fiches neuves'); assert.equal(meteo(ancienne, copie(ancienne, (c) => { c.autonomy = 90; c.days.forEach((d) => { d.autonomy = 90; }); })), 'Léger recul', 'et entre deux anciennes'); assert.equal(meteo(autreNeuve, autreAncienne), 'Léger recul', 'un enfant qui n’a jamais joué à F.3 : rien ne change pour lui');
  // À l'écran : la liste, l'historique des fiches et « Évolution ».
  try { for (const [avant, faux] of [[ancienne, false], [neuve70, true]]) { await vider(); const cab = await cabinet([avant, neuve]); assert.match(cab.querySelector('.cab-patient').textContent, faux ? /À revoir/ : /À jour/); await toucher(cab.querySelector('.cab-patient')); const lus = []; for (let i = 0; i < cab.querySelectorAll('[role="tab"]').length; i += 1) { await toucher(cab.querySelectorAll('[role="tab"]')[i]); lus.push(...morceaux(cab)); } assert.equal(lus.some((x) => /^-20( pts)?$|Léger recul/.test(x)), faux, lus.filter((x) => /-20|recul/.test(x)).join()); assert.equal(lus.filter((x) => /^-20( pts)?$/.test(x)).length, faux ? 2 : 0); } } finally { document.body.className = ''; state.parent = false; }
  // La marque reste quand la fiche est relue et rangée, ne part que si elle est vraie, et n'ajoute aucune rubrique que le serveur refuserait.
  assert.equal(S2.parseFollowupText(JSON.stringify(neuve)).totals.sansF3, true); assert.equal(cleanSnapshot(neuve).totals.sansF3, true); for (const x of [undefined, 'oui', 1]) assert.ok(!('sansF3' in S2.normalizeFollowup({ ...neuve, totals: { ...neuve.totals, sansF3: x } }).totals));
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261219090000_lot_x_fiche_resume.sql'), 'utf8'); const permises = [.../v_allowed text\[\] := array\[([^\]]+)\]/.exec(sql)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]); assert.ok(permises.length > 10); assert.deepEqual(Object.keys(neuve).filter((c) => !permises.includes(c)), []);
});

await essai('D', 'la phrase de l’adulte est vraie, et existe en français, en arabe et en darija dans les deux écritures', async () => {
  const L = Array.from({ length: 3 }, () => [silence(), unSon(), silence()]).flat(); const { detail } = juger(L); assert.equal(detail, 'Meilleure suite : 3/9 échanges avec un son (but 5/10)');
  assert.equal(juger([...Array.from({ length: 30 }, () => silence()), ...L]).detail, 'Meilleure suite : 3/10 échanges avec un son (but 5/10)');
  for (const [l, ecriture] of [['ar', 'arabe'], ['dr', 'arabe'], ['dr', 'latin']]) { await langue(l, ecriture); const lu = E.texteEcran(detail); assert.ok(lu.includes('3/9') && lu.includes('5/10'), lu); if (ecriture === 'latin') assert.doesNotMatch(lu, /[\u0600-\u06FF]|Meilleure/, lu); else assert.doesNotMatch(lu, /[A-Za-zÀ-ÿ]/, lu); }
});

await essai('D', 'deux téléphones, la vraie synchronisation chiffrée : un silence, un ancien silence et un son arrivent tels quels, dans les deux sens', async () => {
  const { fauxServeur, fauxTelephone } = await M('tools/sync-contexte.mjs'); const serveur = fauxServeur(); const [papa, maman] = [await fauxTelephone(serveur, { chiffre: true }), await fauxTelephone(serveur, { role: 'psy', chiffre: true })]; const dit = (l) => l.map((t) => JSON.stringify([t.id, t.goalId, t.result, t.meta])).sort();
  const envoyes = [silence(), ancienSilence(), unSon(), note('L.1', 'minus', { item: 'papa', meta: { mode: 'simulateur' } })]; for (const t of envoyes) await papa.db.putTrials(t); await papa.syncNowWithTeam(); await maman.syncNowWithTeam(); assert.deepEqual(dit(await maman.db.getAllTrials()), dit(envoyes), 'reçus par le deuxième téléphone');
  const suite = [silence(), unSon()]; for (const t of suite) await maman.db.putTrials(t); await maman.syncNowWithTeam(); await papa.syncNowWithTeam(); for (const t of [papa, maman]) assert.deepEqual(dit(await t.db.getAllTrials()), dit([...envoyes, ...suite]), 'et dans l’autre sens');
});

await essai('D', 'un silence, corrigé ou non, passe par la sauvegarde et par la synchronisation sans changer', async () => {
  const { buildBackupFile, readBackup } = await M('backup.js'); const { fusionnerJournal } = await M('modules/sync-fusion.js');
  await ouvrir('F.3', { parent: true }); const depart = await echange({ son: false }); await toucher(bouton(/^Corriger$/)); await toucher(bouton(/^Corriger$/)); const corrige = (await essaisDe('F.3')).at(-1); const deuxieme = await echange({ son: false }); nav.leave();
  for (const t of [corrige, deuxieme]) { assert.equal(t.result, 'log'); assert.ok(!Object.values(t.meta).includes(undefined)); }
  const lus = (await readBackup(await buildBackupFile({ cards: [], trials: [corrige, deuxieme] }))).trials; assert.deepEqual(lus.map((t) => [t.id, t.result, t.meta]), [corrige, deuxieme].map((t) => [t.id, t.result, t.meta]));
  const recus = fusionnerJournal('trials', [depart], [corrige, deuxieme]).puts; assert.deepEqual(recus.map((t) => [t.id, t.result, t.meta.vocalized]).sort(), [[corrige.id, 'log', false], [deuxieme.id, 'log', false]].sort()); assert.equal(fusionnerJournal('trials', [corrige], [depart]).puts.length, 0, 'l’ancienne version ne revient pas');
});

// ==================== E. Les toilettes : un besoin, pas un jeu ====================
const BOUTONS_TOILETTES = { 'X.1': [/Demande spontanée observée/, /Demande après rappel/], 'X.3': [/Passage sec/, /Demande spontanée/, /Accident/], 'X.4': [/Aux toilettes sans rappel/, /Avec un rappel/] };
await essai('E', 'les trois écrans, tous leurs vrais boutons, douze fois chacun : ni niveau, ni bravo, ni applaudissement, ni ami, ni étoile ; un accident n’est jamais dit à voix haute, et les notes de l’adulte avancent comme avant', async () => {
  // 02/01/2027 (partie 2) : ce sont des carnets. L'enfant ne peut plus les ouvrir ; l'adulte, lui, y note comme avant, sans rien gagner.
  for (const id of Object.keys(BOUTONS_TOILETTES)) { nav.leave(); state.parent = false; vue.replaceChildren(); nav.openGoal(id); await fini(); assert.ok(!vue.querySelector('.exercise-body'), `${id} ne s’ouvre pas à l’enfant`); }
  for (const [l, ecriture] of [['fr', 'arabe'], ['dr', 'arabe'], ['ar', 'arabe']]) for (const [id, boutons] of Object.entries(BOUTONS_TOILETTES)) {
    await vider(); await langue(l, ecriture); const avant = await gains(); await ouvrir(id, { parent: true }); const dire = `${id} en ${l}, cadenas ouvert`; const images = () => [...new Set(vue.textContent.match(/\p{Extended_Pictographic}/gu))]; const images0 = images();
    for (const c of RECOMPENSES) assert.equal(vue.querySelectorAll(c).length, 0, `${dire} : ${c}`);
    for (const re of boutons) for (let i = 0; i < 12; i += 1) await toucher(bouton(re)); await repos(); assert.deepEqual(images().filter((x) => !images0.includes(x)), ['✔'], `${dire} : aucune image neuve, seulement « Noté ✔ »`);
    assert.deepEqual(await gains(), avant, dire); assert.deepEqual(journal.map((x) => x.texte), [], `${dire} : rien n’est dit, un accident non plus`);
    const notes = await essaisDe(id); if (id === 'X.3') assert.ok(vue.textContent.includes('Ce n’est pas grave.') || l !== 'fr', `${dire} : la phrase est écrite, à côté de « Noté ✔ »`); assert.equal(notes.length, 12 * boutons.length, `${dire} : chaque toucher est noté`);
    if (id === 'X.3') { assert.deepEqual([...new Set(notes.map((t) => t.result))], ['log']); assert.equal((await essaisDe('X.1')).filter((t) => t.result === 'plus').length, 12, 'une demande du journal compte aussi pour X.1'); } else assert.match(evaluate(goalById(id), notes, notes).detail, /12\/4/, `${dire} : les douze passages restent comptés pour l’adulte`);
  }
});

await essai('E', 'dans la liste, l’enfant ne lit ni « En cours » ni « Atteint » sur les toilettes, même après deux semaines réussies ; l’adulte garde sa pastille', async () => {
  await garder(['X.1', 'X.4'].flatMap((id) => Array.from({ length: 56 }, (_, i) => note(id, 'plus', { item: 'spontanee', ts: Date.now() - (14 - Math.floor(i / 4)) * JOUR })))); await garder([note('X.3', 'log', { item: 'dry', meta: { kind: 'dry' } })]);
  for (const [l, ecriture] of LANGUES) for (const parent of [false, true]) { await langue(l, ecriture); await ouvrirListe('🍽️', { parent }); for (const id of ['X.1', 'X.3', 'X.4']) { const r = ligneDe(id, l); if (!parent) { assert.ok(!r, `${id} en ${l} : plus dans la liste de l’enfant (partie 2)`); continue; } assert.ok(r, `${id} en ${l}`); assert.equal(Boolean(r.querySelector('.chip')), parent, `${id} en ${l}, cadenas ${parent ? 'ouvert' : 'fermé'} : la pastille est pour l’adulte`); assert.ok(!r.querySelector('.goal-sub')?.textContent, `${id} en ${l}`); } }
});

await essai('E', 'Progrès et le bilan imprimé n’écrivent aucun niveau pour les sept jeux qui n’en ont plus, même s’il en reste un d’avant ; les autres jeux gardent le leur', async () => {
  const SANS = ['V.1', 'V.2', 'V.3', 'X.1', 'X.3', 'X.4', 'F.3']; const NIVEAU = /niv|🌟|مستوى|mostawa/i; const { dashboardScreen } = await M('modules/dashboard.js');
  await db.setSetting('levels', Object.fromEntries([...SANS, 'B.1'].map((id) => [id, { currentLevel: 11, maxUnlocked: 11, starsInLevel: 3, totalCompleted: 13 }]))); await niveaux.loadLevels(); await garder([...SANS, 'B.1'].flatMap((id) => Array.from({ length: id === 'V.1' ? 1 : 3 }, (_, i) => note(id, 'plus', { item: `n${i}`, meta: { vocalized: true } })))); nav.leave(); state.parent = true; document.body.className = 'parent';
  try {
    vue.replaceChildren(dashboardScreen(nav)); await voir(() => vue.querySelector('.dash-row'), 'Progrès s’ouvre'); await fini(); const petite = (id) => vue.querySelectorAll('.dash-row').find((r) => r.querySelector('strong').textContent === id).querySelector('small').textContent;
    for (const id of SANS) { const t = petite(id); assert.doesNotMatch(t, NIVEAU, `Progrès, ${id} : ${t}`); assert.match(t, id === 'F.3' ? / · 3 échanges$/ : id === 'V.1' ? / · 1 essai$/ : / · 3 essais$/, t); }
    assert.match(petite('B.1'), /3 essai\(s\) · 🌟 niveau 1[1-4]/); const { GOALS } = await M('modules/goals.js'); const avec = GOALS.filter((g) => !SANS.includes(g.id)); const moyen = vue.querySelectorAll('.kpi').find((k) => /niveau moyen/.test(k.textContent)).querySelector('strong').textContent; assert.equal(Number(moyen), Math.round(avec.reduce((n, g) => n + niveaux.levelOf(g.id).currentLevel, 0) / avec.length), 'le niveau moyen ne compte que les jeux qui en ont un');
    const lignes = SANS.flatMap((id) => [petite(id)]); for (const [l, ecriture] of LANGUES) { await langue(l, ecriture); for (const t of [...lignes, 'Aujourd’hui : 0/4 · 0/14 jours de suite · 0 essai']) { const lu = E.texteEcran(t); assert.doesNotMatch(lu, NIVEAU, lu); if (['ar', 'dr'].includes(l)) assert.doesNotMatch(lu, ecriture === 'latin' ? /[\u0600-\u06FF]|essai/ : /[A-Za-zÀ-ÿ]/, lu); } } await langue('fr');
    const feuilles = []; const suivre = document.body.append; document.body.append = function garderLaFeuille(...n) { n.forEach((x) => { if (x?.classList?.contains('print-area')) feuilles.push(x); }); return suivre.apply(this, n); };
    try { await toucher(bouton(/Imprimer le bilan PEI/)); await voir(() => feuilles.length === 1, 'la feuille du bilan'); } finally { document.body.append = suivre; await repos(); }
    const detail = (id) => feuilles[0].querySelectorAll('tr').find((r) => r.querySelector('td')?.textContent === id).querySelectorAll('td')[3].textContent; for (const id of SANS.filter((x) => goalById(x).phase !== 'next')) { assert.doesNotMatch(detail(id), NIVEAU, `bilan, ${id} : ${detail(id)}`); assert.match(detail(id), id === 'F.3' ? / \(3 échanges\)$/ : id.startsWith('X.') ? / \(\d essais\) · Avant la mise à jour, l’enfant pouvait toucher ces boutons\.$/ : / \(\d essais\)$/); } assert.match(detail('B.1'), /\(3 essais, niv\. 1[1-4]\)$/);
  } finally { document.body.className = ''; state.parent = false; await langue('fr'); }
});

// La vraie application, ouverte à part dans une autre fausse page (page-factice.mjs) : le bouton 🚽 du haut et un vrai doigt (sa place, son heure)
// n'existent que là. Rend ce qui s'est passé.
async function vraieApplication(lang, quoi) {
  const attente = new Map(); let vitesse = 1; const { setTimeout: poser, clearTimeout: oter } = globalThis;
  globalThis.setTimeout = (f, ms = 0, ...a) => { const id = poser(() => { attente.delete(id); f(...a); }, ms / vitesse); attente.set(id, ms); return id; }; globalThis.clearTimeout = (id) => { attente.delete(id); oter(id); };
  const calme = async () => { do await new Promise((ok) => { poser(ok, 0); }); while ([...attente.values()].some((ms) => ms <= 4000)); }; // plus rien n'arrivera dans les quatre secondes ; un bandeau en dure trois et demie
  const racine = process.env.RACINE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const P = await import(path.join(racine, 'tools/page-factice.mjs')); const app = await P.ouvrirLApplication({ lang, darijaScript: 'arabe' });
  const media = await import(path.join(racine, 'media.js')); const { levelOf } = await import(path.join(racine, 'modules/levels.js')); const heure = Date.now; let avance = 0; Date.now = () => heure() + avance; vitesse = 20;
  app.state.parent = false; app.renderAll(); if (quoi === 'assiette') { console.log(`RENDU ${JSON.stringify(await assietteAuDoigt(P, app, calme))}`); return; }
  app.openSpace('talk'); await calme(); P.entendu.length = 0; const sons = media.getSoundPlayedCount();
  const fetes = () => document.body.querySelectorAll('.level-toast, .praise, .kid-overlay, dialog, .friend-reward-slot'); const dejaLa = new Set(fetes()); const bandeaux = new Set(); // ce qui s'ajoute à la page pendant les douze demandes
  const haut = document.getElementById('toilet'); const bouton = []; const classe = haut.className;
  for (let i = 0; i < 12; i += 1) { avance += 61000; haut.click(); for (let fin = false; !fin;) { fin = ![...attente.values()].some((ms) => ms <= 4000); for (const n of fetes()) if (!dejaLa.has(n)) bandeaux.add(n.textContent); await new Promise((ok) => { poser(ok, 0); }); } bouton.push([document.getElementById('toilet-count').textContent, haut.className === classe]); }
  const essais = [...(P.magasins.trials?.values() || [])]; console.log(`RENDU ${JSON.stringify({ dits: P.entendu.map((x) => x.texte), sons: media.getSoundPlayedCount() - sons, bandeaux: [...bandeaux], bouton, niveau: levelOf('X.1').currentLevel, notes: essais.map((t) => [t.goalId, t.result, t.meta?.source]) })}`);
}
// L'assiette de V.2 sous un vrai doigt : le toucher tombe sur ce qui est dessous À CE MOMENT, comme sur un téléphone.
async function assietteAuDoigt(P, app, calme) {
  const Lecteur = globalThis.DOMParser; globalThis.DOMParser = class { parseFromString(texte, type) { const d = new Lecteur().parseFromString(texte, type); if (type !== 'text/html') for (const [, balise, nom] of texte.matchAll(/<(\w+) class="([^"]+)"/g)) { const el = document.createElement(balise); el.className = nom; d.documentElement.append(el); } return d; } }; // cette page ne lit pas les dessins ; le sablier cherche son trait dedans
  const premier = (sel, texte) => document.querySelectorAll(sel).find((b) => b.textContent.includes(texte)); app.openSpace('session'); await calme(); premier('.kid-tile', '🍽️').click(); await calme(); premier('.kid-goal', 'fourchette').click(); await calme();
  const assiette = document.querySelector('.fork-plate'); const PAS = 70; const dessous = (x) => { const vide = assiette.querySelectorAll('button').find((b) => !b.classList.contains('piece')); const m = assiette.querySelectorAll('.piece')[Math.floor(x / PAS)]; return vide || (m && !m.disabled ? m : assiette); }; document.elementFromPoint = dessous;
  let heure = 1000; const doigt = (x, apres) => { heure += apres; P.partir(dessous(x), 'click', { isTrusted: true, detail: 1, clientX: x, clientY: 100, timeStamp: heure }); }; const reste = () => assiette.querySelectorAll('.piece').filter((m) => !m.disabled).length; const place = (i) => i * PAS + 30;
  const manger = (nombre) => { for (let i = 0; i < nombre; i += 1) doigt(place(i), 1000); return reste(); }; const vu = { depart: reste(), quatre: manger(4) };
  doigt(place(4), 1000); doigt(place(4), 150); vu.dernierDeuxFois = reste(); // le 2e toucher du dernier morceau ne la remplit pas
  doigt(place(2), 1000); doigt(place(2), 150); vu.videDeuxFois = reste(); // ni ne mange, dans l'assiette tout juste remplie
  doigt(place(2), 1000); vu.unPeuApres = reste(); doigt(place(0), 1000); doigt(place(1), 150); vu.deuxMorceauxVite = reste(); // deux morceaux déjà là, l'un après l'autre : les deux comptent
  // Il tape toujours au même endroit, sans jamais s'arrêter. Au quantième toucher l'assiette vide se remplit-elle ? Et au quantième mange-t-il de nouveau ?
  const toutManger = () => { while (reste()) doigt(place([4, 3, 2, 1, 0].find((i) => dessous(place(i)).classList.contains('piece'))), 1000); }; // le dernier : toujours celui de gauche
  const compter = (rythme, attendu) => { for (let n = 1; n <= 40; n += 1) { doigt(place(0), rythme); if (reste() === attendu) return n; } return 'jamais'; };
  vu.sansArret = [100, 250, 400, 590].map((rythme) => { toutManger(); doigt(place(0), 5000); toutManger(); return [rythme, compter(rythme, 5), compter(rythme, 4)]; });
  // Le clavier et le contacteur ne font pas de double toucher nerveux : ils n'attendent jamais.
  vu.sansDoigt = [{ isTrusted: true, detail: 0 }, { isTrusted: false, detail: 1 }].map((geste) => { toutManger(); P.partir(dessous(place(0)), 'click', { ...geste, clientX: place(0), clientY: 100, timeStamp: heure + 50 }); return reste(); });
  return vu;
}
function lancerLApplication(lang, quoi = 'toilettes') { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'application', lang, quoi], { encoding: 'utf8', timeout: 120000 }); const m = /^RENDU (.*)$/m.exec(r.stdout); assert.ok(m, `l’application s’ouvre (${r.stderr.slice(-400)})`); return JSON.parse(m[1]); }
await essai('E', 'le bouton 🚽 du haut, dans la vraie application : douze demandes disent douze fois le mot, et rien d’autre : ni bravo, ni son, ni bandeau, ni niveau ; douze demandes sont notées', async () => {
  for (const [lang, mot] of [['fr', /^Toilettes$/], ['dr', /طواليط/]]) { const r = lancerLApplication(lang); assert.equal(r.dits.length, 12, `${lang} : ${r.dits.join(' / ')}`); for (const d of r.dits) assert.match(d, mot, lang); assert.deepEqual([r.sons, r.bandeaux, r.niveau], [0, [], 1], lang); assert.deepEqual(r.bouton, Array.from({ length: 12 }, (_, i) => [String(i + 1), true]), `${lang} : le bouton dit seulement le nombre, sans fête`); assert.deepEqual(r.notes, Array.from({ length: 12 }, () => ['X.1', 'plus', 'bouton']), lang); }
});

// ---------- « Bonjour » (L.1) : cinq secondes sans réponse, c'est une mesure pour l'adulte. L'enfant ne la lit pas, et 👋 lui répond toujours. Le niveau,
// lui, se calcule comme dans tous les autres jeux, comme avant (trois silences le font descendre) ----------
const ECRITURES = [['fr', 'arabe', /^Bonjour/], ['ar', 'arabe', /السلام عليكم/], ['dr', 'arabe', /السلام عليكم/], ['dr', 'latin', /السلام عليكم/]]; const PAS_DE_REPONSE = 'Pas de réponse cette fois. On réessaie ?'; const SALUT = 'Bonjour mon enfant !'; const entendu = () => journal.map((x) => x.texte).join(' ');
const lancer = () => { F.avancerHeure(2000); vue.querySelector('.exercise-body .btn.primary').click(); }; const coucou = () => vue.querySelector('.social-card'); const pasDeReponse = () => vue.querySelectorAll('.exercise-body .note').filter((x) => x.textContent === PAS_DE_REPONSE);
const seTaire = async () => { lancer(); await repos(); }; const direBonjour = async () => { lancer(); coucou().click(); await repos(); }; // il répond pendant la phrase : aucune course avec le sablier
const niveauDe = (id) => { const { currentLevel, starsInLevel } = niveaux.levelOf(id); return [currentLevel, starsInLevel]; };

await essai('E', '« Bonjour » : l’enfant ne lit et n’entend rien sur son silence ; l’adulte garde exactement sa mesure', async () => {
  for (const [l, ecriture] of ECRITURES) {
    await vider(); await langue(l, ecriture); await ouvrir('L.1'); for (let i = 0; i < 3; i += 1) await direBonjour();
    for (let i = 1; i <= 2; i += 1) { journal.length = 0; lancer(); const jeu = vue.querySelector('.exercise-body'); const pendant = visible(jeu); const sons = media.getSoundPlayedCount(); await repos(); assert.equal(visible(jeu), pendant, `${l} : silence ${i}, l’enfant voit la même chose`); assert.equal(media.getSoundPlayedCount(), sons, `${l} : aucun son`); assert.equal(nu(entendu()), nu(l === 'fr' ? SALUT : E.arabicText(SALUT, l)), `${l} : il n’entend que la personne qui dit bonjour`); }
  }
  const notes = await essaisDe('L.1'); assert.deepEqual(notes.map((t) => t.result), ['plus', 'plus', 'plus', 'minus', 'minus']); for (const { meta: m } of notes.slice(3)) assert.deepEqual([m.mode, m.auto, m.status, m.erred, m.errors, m.score], ['simulateur', true, 'apres_erreur', true, 1, 0], 'la note d’un silence est celle d’avant');
});

await essai('E', '« Bonjour » : 👋 répond toujours, à temps, en retard, et à chaque toucher ; « Pas de réponse » est pour l’adulte seul, et part dès que l’enfant répond ; une seule note par tour', async () => {
  let enfin = null; for (const [l, ecriture, mot] of ECRITURES) for (const parent of [false, true]) for (const enRetard of [true, false]) {
    await vider(); await langue(l, ecriture); await ouvrir('L.1', { parent }); const quand = `${l}, ${enRetard ? 'à la sixième seconde' : 'à temps'}, cadenas ${parent ? 'ouvert' : 'fermé'}`;
    if (enRetard) { await seTaire(); F.avancerHeure(1000); const p = pasDeReponse(); assert.equal(p.length, 1, quand); assert.ok(p[0].classList.contains('rating-adult'), 'dans la zone de l’adulte'); const lu = E.texteEcran(PAS_DE_REPONSE); if (l !== 'fr') assert.doesNotMatch(lu, ecriture === 'latin' ? /[\u0600-\u06FF]|réponse/ : /[A-Za-zÀ-ÿ]/, lu); } else lancer();
    for (let i = 1; i <= 3; i += 1) { journal.length = 0; await toucher(coucou()); assert.match(journal.at(-1)?.texte ?? 'rien', mot, `${quand}, toucher ${i} : 👋 répond`); if (enRetard || i > 1) assert.equal(journal.length, 1, entendu()); assert.equal(vue.querySelectorAll('.praise').length, 1, `${quand} : Nour salue une fois`); assert.equal(pasDeReponse().length, 0, `${quand} : il a répondu, la phrase est partie`); }
    await repos(); assert.deepEqual((await essaisDe('L.1')).map((t) => t.result), [enRetard ? 'minus' : 'plus'], `${quand} : une seule note`); const ecran = visible(vue.querySelector('.exercise-body')); if (enRetard) enfin = ecran; else assert.equal(enfin, ecran, `${quand} : en retard ou à temps, l’enfant voit la même chose`);
    const vieux = coucou(); nav.leave(); journal.length = 0; vieux.click(); await repos(); assert.equal(journal.length, 0, 'écran quitté : plus rien');
  }
});

await essai('E', '« Bonjour » : l’enfant répond avec sa voix, l’adulte corrige en « Seul », et il avance ; un silence, une aide et une note corrigée comptent exactement comme dans un jeu ordinaire', async () => {
  await ouvrir('L.1', { parent: true }); for (let i = 0; i < 10; i += 1) { await seTaire(); await toucher(vue.querySelector('.n1-fix-plus')); await repos(); await choisirAutocollant(); } assert.deepEqual((await essaisDe('L.1')).map((t) => t.result), Array(10).fill('plus')); assert.ok(niveauDe('L.1')[0] >= 11, `dix « salam » dits à voix haute : niveau ${niveauDe('L.1')}`);
  // Les mêmes notes, au hasard, dans L.1 et dans un jeu ordinaire (Z.1) : écrites, corrigées, annulées. Le niveau et les étoiles du jeu restent égaux.
  let graine = 11; const hasard = (n) => { graine = (graine * 1103515245 + 12345) % 2147483648; return Math.floor((graine / 2147483648) * n); }; const vus = new Set();
  for (let suite = 0; suite < 8; suite += 1) {
    await vider(); const paires = []; for (let i = 0; i < 40; i += 1) {
      const geste = hasard(10); const r = ['plus', 'plus', 'plus', 'prompt', 'minus'][hasard(5)]; const k = hasard(paires.length || 1); F.avancerHeure(1000);
      if (geste < 7 || !paires.length) { const o = { item: 'papa', meta: r === 'minus' ? { auto: true, erred: true, errors: 1, mode: 'simulateur' } : { auto: true, mode: 'simulateur' } }; paires.push([await aba.recordTrial('L.1', r, o), await aba.recordTrial('Z.1', r, o)]); } else if (geste < 9) { const [a, b] = paires[k]; paires[k] = [await aba.corrigerEssai(a, r), await aba.corrigerEssai(b, r)]; } else for (const t of paires.splice(k, 1)[0]) await aba.removeTrial(t);
      await fini(); assert.deepEqual(niveaux.levelOf('L.1'), { ...niveaux.levelOf('Z.1'), debutJour: niveaux.levelOf('L.1').debutJour }, `suite ${suite}, geste ${i}`); vus.add(niveauDe('L.1').join());
    }
  }
  assert.ok(vus.size > 20, `${vus.size} niveaux différents traversés`);
});

// ==================== F. Les fiches « Que faire à chaud ? » : des repères rapides ====================
const CINQ = [['fr', 'arabe'], ['ar', 'arabe'], ['dr', 'arabe'], ['dr', 'latin'], ['en', 'arabe']]; // les quatre écritures, et une langue du monde
// Une phrase de l'adulte, comme l'écran l'écrit : rien en français en arabe et en darija, rien en lettres arabes en lettres latines.
const lisible = (t, l, ecriture) => { const lu = E.texteEcran(t); if (l === 'ar' || (l === 'dr' && ecriture === 'arabe')) assert.doesNotMatch(lu, /[A-Za-zÀ-ÿ]/, lu); else if (l === 'dr') { assert.doesNotMatch(lu, /[\u0600-\u06FF]/, lu); assert.notEqual(lu, t); } else assert.equal(lu, t); return lu; };
await essai('F', 'la phrase du haut ne parle plus de relecture, dans aucune langue, et aucun autre texte de l’écran non plus ; aucun son ne la disait', async () => {
  const { abcScreen } = await M('modules/ex-abc.js'); const lues = new Set();
  for (const [l, ecriture] of LANGUES) {
    await langue(l, ecriture); vue.replaceChildren(abcScreen({ back() {} })); await fini(); const phrase = vue.querySelector('.tsara-box .note').textContent; assert.equal(phrase, 'Repères rapides pour les parents et l’AVS face aux situations sensibles :'); lues.add(lisible(phrase, l, ecriture));
    for (const t of morceaux(vue)) assert.doesNotMatch(`${t} ${E.texteEcran(t)}`, /\brelue?s?\b|مراجع|راجع(?!وا)|moraj/i, `${l} : ${t}`);
  }
  assert.deepEqual([...lues].slice(0, 9).length, lues.size); assert.ok(lues.has('نصائح سريعة للوالدين والمرافق المدرسي في المواقف الحساسة:') && lues.has('نصائح سريعة للوالدين والمرافق المدرسي فالمواقف الصعيبة:'));
  for (const f of fs.readdirSync(path.join(ROOT, 'voix')).filter((x) => x.endsWith('.json'))) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'voix', f), 'utf8'), /Repères rapides|نصائح سريعة/, f);
});

// ==================== G. Les étapes qui gardent un dessin ====================
// Chaque étape de l'application, rangée à la main. Une étape neuve qui n'est dans aucune des deux listes rend l'essai rouge : la ranger est un choix, pas un oubli.
const SANS_PHOTO = new Set(`hyg:douche:deshabiller hyg:douche:temperature hyg:douche:mouiller hyg:douche:savon hyg:douche:haut_corps hyg:douche:bas_corps hyg:douche:rincer_corps hyg:douche:fermer_eau hyg:douche:secher
hyg:cheveux:gant_yeux hyg:cheveux:tete_arriere hyg:cheveux:mouiller_ch hyg:cheveux:noisette hyg:cheveux:masser hyg:cheveux:rincer_ch hyg:cheveux:essorer hyg:cheveux:serviette_ch hyg:ongles:apres_bain hyg:soins:sous_vet hyg:soins:sentir_bon
toilet:baisser toilet:asseoir toilet:essuyer toilet:remonter obj:baisser-le-pantalon obj:s-asseoir-sur-les-toilettes obj:s-essuyer-avec-du-papier obj:remonter-son-pantalon obj:passer-la-tete obj:passer-un-bras obj:passer-l-autre-bras obj:tirer-en-bas
step:m-toilettes step:m-habiller step:s-douche step:e-toilettes step:e-habiller step:w-habiller obj:enlever-mes-vetements-sales obj:verifier-que-l-eau-est-tiede-avec-la-main obj:mouiller-tout-mon-corps obj:mettre-le-savon-sur-le-gant
obj:laver-le-cou-les-bras-et-le-ventre obj:laver-les-jambes-et-les-pieds obj:rincer-toute-la-mousse obj:fermer-le-robinet obj:bien-me-secher-avec-ma-serviette obj:s-installer-au-calme-apres-le-bain`.split(/\s+/));
const AVEC_PHOTO = new Set(`hyg:dents:prendre hyg:dents:dentifrice hyg:dents:haut hyg:dents:bas hyg:dents:devant hyg:dents:cracher hyg:dents:rincer hyg:dents:ranger hyg:douche:preparer
hyg:ongles:outil hyg:ongles:asseoir hyg:ongles:main_gauche hyg:ongles:main_droite hyg:ongles:pieds hyg:ongles:limer hyg:ongles:jeter_laver hyg:mains:ouvrir_eau hyg:mains:mettre_savon hyg:mains:paumes hyg:mains:doigts_dos hyg:mains:rincer_m hyg:mains:fermer_m hyg:mains:essuyer_m
hyg:visage:eau_tiede hyg:visage:yeux hyg:visage:front_joues hyg:visage:bouche_nez hyg:visage:fermer_v hyg:visage:tamponner hyg:nez:mouchoir hyg:nez:poser_nez hyg:nez:souffler hyg:nez:essuyer_nez hyg:nez:poubelle hyg:nez:laver_apres
hyg:coiffer:brosse hyg:coiffer:spray hyg:coiffer:pointes hyg:coiffer:haut_bas hyg:coiffer:attacher hyg:coiffer:miroir hyg:ablutions:bismillah hyg:ablutions:bouche_w hyg:ablutions:nez_w hyg:ablutions:visage_w hyg:ablutions:bras_w hyg:ablutions:tete_w hyg:ablutions:oreilles_w hyg:ablutions:pieds_w hyg:ablutions:tapis_w
hyg:soins:oreilles_ext hyg:soins:yeux_coins hyg:soins:levres hyg:soins:creme toilet:chasse toilet:mouiller toilet:savon toilet:frotter toilet:rincer obj:prendre-la-cuillere obj:nourrir-la-poupee obj:la-coucher-avec-sa-couverture obj:ranger-son-sac-au-porte-manteau obj:s-asseoir-a-sa-place obj:ranger-le-dessin obj:sortir-le-cahier
obj:prendre-le-tee-shirt obj:prendre-la-languette obj:tirer-le-scratch obj:appuyer-pour-fermer obj:s-asseoir obj:ouvrir-la-chaussure obj:mettre-le-pied obj:fermer-le-scratch obj:ouvrir-l-eau-et-mouiller-mes-mains obj:mettre-le-savon obj:frotter-les-paumes-ensemble obj:frotter-le-dos-des-mains-et-entre-les-doigts obj:bien-secher-mes-mains-avec-la-serviette
obj:mouiller-mes-mains-ou-mon-gant-a-l-eau-tiede obj:fermer-les-yeux-et-laver-le-coin-des-yeux obj:laver-le-front-les-joues-et-le-menton obj:nettoyer-autour-de-la-bouche-et-du-nez obj:tamponner-mon-visage-avec-la-serviette obj:prendre-et-mouiller-ma-brosse-a-dents obj:mettre-un-petit-pois-de-dentifrice obj:brosser-les-dents-du-haut obj:brosser-les-dents-du-bas
obj:brosser-les-dents-de-devant-et-la-langue obj:cracher-la-mousse-dans-le-lavabo obj:rincer-la-bouche-avec-de-l-eau obj:rincer-la-brosse-et-essuyer-ma-bouche obj:tirer-la-chasse-d-eau obj:mouiller-les-mains obj:frotter-les-mains-avec-le-savon obj:rincer-et-essuyer-les-mains obj:sauter-dans-les-cerceaux obj:ramper-sous-le-tunnel obj:lancer-la-balle-dans-le-panier
step:m-priere obj:se-laver-les-mains obj:se-rincer-la-bouche obj:se-rincer-le-nez obj:se-laver-le-visage obj:se-laver-les-bras obj:passer-l-eau-sur-la-tete obj:les-oreilles obj:se-laver-les-pieds obj:prier-sur-le-tapis step:m-lit obj:tirer-la-couverture obj:poser-le-coussin obj:lisser-avec-les-mains step:m-petitdej step:m-dents step:m-coiffer
obj:prendre-ma-brosse-douce-et-mes-elastiques obj:mettre-un-peu-d-eau-ou-de-spray-demelant obj:tenir-la-meche-et-brosser-le-bas-des-cheveux obj:brosser-doucement-du-haut-vers-le-bas obj:mettre-mon-elastique-ou-ma-barrette obj:me-regarder-dans-le-miroir-et-ranger-la-brosse step:s-devoirs step:s-jouer obj:preparer-ma-serviette-et-mes-habits-propres
step:s-diner step:s-dents step:s-priere step:s-histoire step:s-coucher step:e-lever step:e-petitdej step:e-dents step:e-cartable obj:mettre-le-cahier obj:mettre-la-trousse obj:mettre-le-gouter obj:fermer-le-cartable step:e-ecole step:e-retour step:e-gouter step:e-devoirs step:w-petitdej step:w-ranger step:w-mer step:w-sibling step:w-dejeuner step:w-ongles
obj:prendre-le-coupe-ongles-et-la-lime obj:couper-les-5-ongles-de-la-premiere-main-1-a-5 obj:couper-les-5-ongles-de-l-autre-main-6-a-10 obj:couper-les-ongles-des-pieds-si-besoin obj:passer-la-lime-douce obj:jeter-les-petits-bouts-et-laver-mes-mains step:w-calme step:w-histoire`.split(/\s+/));
const PAS_DE_PHOTO = 'Pas de vraie photo pour une étape où l’enfant est déshabillé.'; const ENLEVER = '↺ Revenir à l’image par défaut'; const MODE_PARENT = /📷 Mode parent/u;
const cleDe = (image) => image.dataset.vkey; const boutonDe = (image) => image.querySelector('.photo-btn'); const fenetre = () => document.getElementById('photo-picker');
// Une vraie page retrouve sa fenêtre et s'en ressert ; la fausse en ajoutait une à chaque toucher.
const parNumero = document.getElementById; document.getElementById = (id) => (id === 'photo-picker' ? document.body.querySelectorAll('dialog').find((d) => d.getAttribute('id') === id) || null : parNumero(id));
const sansPhoto = (cle) => { assert.ok(SANS_PHOTO.has(cle) !== AVEC_PHOTO.has(cle), `${cle} : étape neuve, à ranger avec ou sans vraie photo`); return SANS_PHOTO.has(cle); };
// La fenêtre ouverte : ce que l'adulte peut faire. Un « choisir un fichier » est un vrai champ, quel que soit son texte.
const verifierFenetre = (cle, sans, l, ecriture) => {
  const f = fenetre(); assert.ok(f?.open, `${cle} : la fenêtre s’ouvre`); const photo = visuals.hasPhoto(cle);
  assert.equal(f.querySelectorAll('input').filter((x) => x.getAttribute('type') === 'file').length, sans ? 0 : 3, `${cle} : photo, visage, galerie`); if (sans) assert.doesNotMatch(f.textContent, /[📸🤳📷]|🖼️|galerie|Prendre une photo/u, cle);
  assert.equal(f.textContent.includes(PAS_DE_PHOTO), sans, `${cle} : la phrase`); if (sans) lisible(PAS_DE_PHOTO, l, ecriture); assert.ok(f.querySelector('details') && /ARASAAC/.test(f.textContent), `${cle} : un dessin reste possible`); assert.ok(f.querySelector('.picker-preview'), 'l’aperçu'); assert.ok(bouton(/^Fermer$/, f)); assert.equal(Boolean(bouton(/↺/, f)), photo, `${cle} : enlever la photo`); return f;
};
// Une image de l'écran, cadenas ouvert : 📷 et sa fenêtre, ou rien ; avec une photo déjà mise, ↺.
const verifierImage = async (image, l, ecriture, { ouvre = false, sans = sansPhoto(cleDe(image)) } = {}) => {
  const cle = cleDe(image); const b = boutonDe(image); const photo = visuals.hasPhoto(cle); assert.equal(b ? b.textContent : '', sans ? (photo ? '↺' : '') : '📷', `${cle} en ${l}`); if (!b) return;
  assert.equal(b.getAttribute('title'), sans ? ENLEVER : 'Mettre une photo', cle); if (sans) lisible(ENLEVER, l, ecriture); if (ouvre) { await toucher(b); verifierFenetre(cle, sans, l, ecriture).close(); }
};
const ongletsDuJour = () => vue.querySelectorAll('.sched-tab'); const journee = async ({ parent = true, editeur = false } = {}) => { nav.leave(); state.parent = parent; nav.openRoutines(); await voir(() => vue.querySelector('.sched-tab'), 'Ma journée s’ouvre'); await fini(); if (editeur) { await toucher(vue.querySelectorAll('.sched-parent button').find((b) => b.textContent === S.tx('editRoutine', state.lang))); await voir(() => vue.querySelector('.ed-step'), 'l’éditeur s’ouvre'); } };
const etapeDuJour = (id) => vue.querySelectorAll('.visual').find((v) => cleDe(v) === `step:${id}`);
const remplir = (champ, texte) => { champ.value = texte; champ.oninput?.({ target: champ }); };

await essai('G', 'chaque étape des soins, des toilettes, des suites et de « Ma journée » est rangée : avec, ou sans vraie photo ; une étape neuve doit l’être aussi', async () => {
  const { HYGIENE_ROUTINES } = await M('modules/ex-hygiene.js'); const { DEFAULT_ROUTINES } = await M('modules/ex-schedule.js'); const vus = new Set();
  const regarder = async (item) => { const image = visuals.renderVisual(item); await verifierImage(image, 'fr', 'arabe'); vus.add(cleDe(image)); };
  for (const s of [...HYGIENE_ROUTINES.flatMap((r) => r.steps), ...contenu.TOILET_STEPS]) await regarder({ vkey: s.vkey, emoji: s.emoji, label: s.fr });
  for (const [emoji, label] of Object.values(contenu.SEQUENCES).flat()) await regarder({ emoji, label });
  for (const s of DEFAULT_ROUTINES().flatMap((r) => r.steps)) { await regarder({ vkey: `step:${s.id}`, emoji: s.emoji, label: s.fr, textes: [s.dr, s.ar] }); for (const [emoji, label, plus] of s.sub || []) await regarder({ emoji, label, vkey: plus?.vkey }); }
  assert.deepEqual([...SANS_PHOTO, ...AVEC_PHOTO].filter((cle) => !vus.has(cle)), [], 'une étape rangée ici n’existe plus'); assert.equal(vus.size, SANS_PHOTO.size + AVEC_PHOTO.size);
});

await essai('G', 'les dix soins, « En vrai », cadenas ouvert, dans cinq écritures : 📷 et sa fenêtre, ou rien ; la phrase d’aide est vraie pour chaque soin', async () => {
  const { HYGIENE_ROUTINES } = await M('modules/ex-hygiene.js');
  for (const [l, ecriture] of CINQ) for (const r of HYGIENE_ROUTINES) {
    await langue(l, ecriture); await ouvrir('W.4', { parent: true }); await toucher(vue.querySelectorAll('.section-tile')[HYGIENE_ROUTINES.indexOf(r)]); const aide = vue.querySelector('.card-box').textContent; const sans = r.steps.map((s) => sansPhoto(s.vkey));
    assert.equal(MODE_PARENT.test(aide), sans.includes(false), `${r.id} en ${l} : « touchez le petit 📷 » seulement s’il y en a un`); assert.equal(aide.includes(PAS_DE_PHOTO), sans.includes(true), `${r.id} en ${l} : la phrase`);
    for (const s of r.steps) { const image = vue.querySelector('.toilet-now .visual'); assert.equal(cleDe(image), s.vkey); await verifierImage(image, l, ecriture, { ouvre: l !== 'en' }); await toucher(vue.querySelector('.btn.primary.wide')); }
  }
});

await essai('G', 'les toilettes (X.2), le tee-shirt (U.1) et « D’abord / Ensuite » (A.3), cadenas ouvert, dans cinq écritures', async () => {
  for (const [l, ecriture] of CINQ) {
    await langue(l, ecriture); await ouvrir('X.2', { parent: true }); assert.ok(vue.textContent.includes(PAS_DE_PHOTO), `X.2 en ${l} : la phrase sous l’aide`); await toucher(vue.querySelectorAll('.exercise-body .seg button')[2]);
    for (const s of contenu.TOILET_STEPS) { const image = vue.querySelector('.toilet-now .visual'); assert.equal(cleDe(image), s.vkey); await verifierImage(image, l, ecriture, { ouvre: true }); await toucher(vue.querySelector('.btn.primary.wide')); }
    await ouvrir('U.1', { parent: true }); const images = vue.querySelectorAll('.step .visual'); assert.equal(images.length, 5); for (const image of images) await verifierImage(image, l, ecriture, { ouvre: true });
    await ouvrir('A.3', { parent: true }); const choix = vue.querySelector('.exercise-body select'); let bains = 0;
    for (const a of contenu.ACTIVITIES) { choix.value = a.id; choix.onchange({ target: choix }); const image = vue.querySelector('.ft-cell .visual'); assert.equal(cleDe(image), `obj:${visuals.slugKey(a.fr)}`); bains += a.id === 'bain'; await verifierImage(image, l, ecriture, { ouvre: a.id === 'bain' || a.id === 'repas', sans: a.id === 'bain' }); } assert.equal(bains, 1);
  }
});

await essai('G', '« Ma journée » : les quatre routines, l’éditeur et les petites étapes, cadenas ouvert, dans cinq écritures ; « Se brosser les dents / Aller aux toilettes » garde 📷, on y photographie la brosse', async () => {
  for (const [l, ecriture] of CINQ) {
    await langue(l, ecriture); await journee(); const vus = new Set(); assert.equal(ongletsDuJour().length, 4);
    for (let r = 0; r < 4; r += 1) {
      await toucher(ongletsDuJour()[r]); const lignes = vue.querySelectorAll('.sched-row').map((x) => x.dataset.step); assert.ok(lignes.length >= 7);
      for (const id of lignes) { const ligne = vue.querySelectorAll('.sched-row').find((x) => x.dataset.step === id); await verifierImage(ligne.querySelector('.visual'), l, ecriture); vus.add(`step:${id}`); if (!ligne.querySelector('.sub-hint')) continue; await toucher(ligne.querySelector('.sched-step')); const d = document.body.querySelector('.sched-dialog'); assert.ok(d, id); for (const image of d.querySelectorAll('.step .visual')) { await verifierImage(image, l, ecriture); vus.add(cleDe(image)); } d.close(); await fini(); }
    }
    for (const cle of ['step:s-dents', 'step:s-douche', 'toilet:baisser', 'toilet:chasse', 'obj:passer-la-tete', 'obj:mouiller-tout-mon-corps', 'obj:preparer-ma-serviette-et-mes-habits-propres']) assert.ok(vus.has(cle), `${l} : ${cle} a été vue`);
    await journee({ editeur: true }); assert.ok(vue.querySelector('.editor').textContent.includes(PAS_DE_PHOTO), `${l} : la phrase dans l’éditeur`); for (let r = 0; r < 4; r += 1) { await toucher(ongletsDuJour()[r]); for (const image of vue.querySelectorAll('.ed-step .visual')) await verifierImage(image, l, ecriture, { ouvre: l !== 'en' }); }
  }
});

await essai('G', 'une étape écrite par la famille : ses mots d’aujourd’hui décident, dans les trois cases et par son émoji, à la lettre où ils arrivent ; le bouton ne part pas sous le doigt qui quitte le champ', async () => {
  await journee({ editeur: true }); await toucher(bouton(/Ajouter une étape/)); const derniere = () => vue.querySelectorAll('.ed-step').at(-1); const image = () => derniere().querySelector('.visual'); const [emoji, fr, dr, ar] = derniere().querySelectorAll('.ed-grid input'); const photo = () => boutonDe(image())?.textContent === '📷';
  assert.ok(photo(), '« Nouvelle étape » garde 📷'); let lettres = ''; const vus = []; for (const c of 'Prendre le bain') { lettres += c; remplir(fr, lettres); vus.push(photo()); } assert.deepEqual(vus, [...Array(14).fill(true), false], 'le 📷 part avec le mot « bain », pas à la fin');
  for (const [champ, oui, non] of [[fr, 'Douche', 'Dessiner'], [dr, 'Ndouwech', 'Nrsem'], [ar, 'ندوش', 'نرسم']]) { for (const c of [fr, dr, ar]) remplir(c, ''); remplir(champ, non); assert.ok(photo(), non); remplir(champ, oui); assert.ok(!photo(), oui); remplir(champ, non); assert.ok(photo(), `${non} : 📷 revient`); }
  emoji.value = '🛁'; emoji.onchange({ target: emoji }); assert.ok(!photo(), '🛁'); emoji.value = '🎨'; emoji.onchange({ target: emoji }); assert.ok(photo(), '🎨');
  remplir(fr, 'Lire'); const avant = boutonDe(image()); fr.onchange({ target: fr }); assert.equal(boutonDe(image()), avant, 'quitter le champ ne remplace pas le bouton : le toucher qui suit compte'); await toucher(avant); assert.ok(fenetre().open); fenetre().close();
  remplir(ar, 'ندوش'); ar.onchange({ target: ar }); await fini(); await journee(); await journee({ editeur: true }); assert.ok(!photo(), 'relue dans le téléphone, l’étape suit encore ses mots arabes');
  const cle = cleDe(image()); await visuals.setVisual(cle, new Blob(['x'], { type: 'image/jpeg' })); assert.equal(boutonDe(image()).textContent, '↺', 'une photo mise avant : ↺'); await toucher(boutonDe(image())); verifierFenetre(cle, true, 'fr', 'arabe'); await toucher(bouton(/↺/, fenetre())); assert.ok(!boutonDe(image()) && !visuals.hasPhoto(cle), 'enlevée');
  // Une étape d'origine renommée : le texte gagne sur le numéro, dans les deux sens.
  const champsDe = (id) => etapeDuJour(id).closest('.ed-step').querySelectorAll('.ed-grid input'); await toucher(ongletsDuJour()[0]);
  for (const [id, textes, attendu] of [['m-toilettes', ['💧', 'Boire de l’eau', 'Nchreb lma', 'نشرب الما'], '📷'], ['m-lit', ['🛏️', 'Prendre le bain', '', ''], '']]) { const champs = champsDe(id); champs[0].value = textes[0]; champs[0].onchange({ target: champs[0] }); for (const i of [1, 2, 3]) remplir(champs[i], textes[i]); assert.equal(boutonDe(etapeDuJour(id))?.textContent || '', attendu, `${id} devient « ${textes[1]} »`); }
});

// Essayé d'abord hors de l'application par le gardien, repris ici. Chaque mot est lu comme l'écrirait une famille.
const OUI = 'Enlever jean|Changer de jean|Remettre le pantalon|نطلع السروال|نبدل بامبرز|nbeddel libampers|nbeddel l kouch|nhbet serwal|ntelle3 serwal|Baisser le pantalon|Remonter mon pantalon|Je fais mes besoins|Mettre mon jean|Uriner|Changer Pampers|نهبط السروال|نلبس سروالي|نبدل ليبامبرز|نبول|كيبول|n7eyyed serwal|nlbes serwal|nbeddel lkoucha|nmchi ltoilet|nt7emmem|Prendre le bain|Pipi|Aller sur le pot|Changer la couche|Mettre mon pyjama|Je me lave|Il se lave|S’habiller|Se déshabiller|Se rhabiller|Se changer|DOUCHE|La douche du soir|Enlever le tee-shirt|Mettre son pantalon|Aller aux WC|Faire caca|Mettre le slip|Hammam avec maman|Laver les cheveux|Tout nu|Laver le corps|ندوش|كندوش|ندوشو|بالدوش|نمشي للطواليط|للحمام|فالحمام|نبدل ليكوش|نحيد حوايجي|نلبسو حوايجنا|نحيدو السروال|نغسل شعري|نغسلو شعرنا|نغسل راسي|جسمي|بيت الما|أستحم|يستحم|الاستحمام|الذهاب إلى المرحاض|أخلع ملابسي|ارتداء الملابس|تغيير الحفاض|نزع القميص|غسل الجسم|بدون ملابس|Ndouwech|Ndouch|ndwech|kandouch|ndouchou|Nemchi l twalit|walit|bit lma|L7mam|7ammam|n7eyyed 7wayji|N7eyyed hwayji|n7eydou 7wayjna|nlbes 7wayji|Nbeddel 7wayji|Nghsel cha3ri|nghslou cha3rna|3eryan|likouch|bijama|🚿|🛀🏽|🛁|🚽|🩲|👙|🧖‍♀️|Mettre une culotte|Faire ses besoins|Se savonner|Se laver bien|Se laver tout le corps|Enlever mon short|Mettre mon jean|Changer|نبدل|لبيت الما|فبيت الما|نمشي لبيت الما|دورة المياه|نتحمم|نغتسل|أغتسل|الاغتسال|نبول|نلبس بيجامتي|أغير ملابسي|ارتداء الثياب|Nbeddel|Nemchi lbit lma|Nmchi ldouch|nbeddel l7wayj|Nbeddel lhwayej|Nlbes lpijama'.split('|');
// 01/01/2027 : « Se sécher », « Me rincer » et « نلبس البيجامة » gardaient 📷, comme tous leurs voisins ci-dessous. Un geste de toilette sans la partie du corps veut
// dire tout le corps : un dessin. La main, le visage, la bouche ou les pieds sont nommés : 📷.
OUI.push(...`Se sécher|Me sécher|Je me sèche|Bien me sécher|Se sécher partout|Me sécher avec la serviette|Se sécher les cheveux|Sécher|Bien sécher partout|Sèche-toi|Se rincer|Me rincer|Je me rince|Il se rince|Se rincer avec l’eau
Rince-toi bien|Rincer la mousse|Rincer le savon|S’essuyer|M’essuyer|Je m’essuie|S’essuyer avec la serviette|Essuie-toi|Lave-toi|Change-toi|Se frotter|Me frotter avec le gant|Se mouiller|Je me mouille|Mouiller les cheveux|Se savonner partout
Mettre le peignoir|Mon peignoir|M’enrouler dans la serviette|Mettre son body|Mettre mon maillot|Mettre les collants|Enlever le survêtement|Mettre mon soutien-gorge|Changer ma serviette hygiénique
Mettre du déodorant|Faire popo|Aller au petit coin|Se sécher puis se brosser les dents|نلبس البيجامة|البيجامة|نحيد البيجامة|نلبس الپيجامة|بيجامة|نلبسو البيجامة|نلبس|كنلبس|نلبس بوحدي|نلبس الكسوة|نبدل كسوتي|ننشف|نتنشف|كنتنشف|ننشفو
ننشف مزيان|ننشف بالفوطة|ننشف مزيان بالفوطة|ننشف راسي|ننشف شعري|ننشف لحمي|نشلل الصابون|نشلل راسي|نتشلل|نشلل مزيان بالما|نتصبن|نصبن راسي|نصابن لحمي|نفزك راسي|ندخل للبانيو|نقعد فالقصرية|بيت الماء|بيت الراحة|نمشي للتواليط
أجفف نفسي|أجفف جسدي|التجفيف جيدا بالمنشفة|أنشف شعري|أشطف الصابون|ارتداء البيجامة|أرتدي المنامة|مزيل العرق|Nlbes lbijama|Nlbes l-bijama|nlbes bijamti|Nlbes|nlbes l keswa|Nnechef|Ntnechef|Nnechef mzyan b l fouta|nnechef rassi
nnechef b lfouta|Nchellel|Nchellel s-sabon kamel|nchellel rassi|ntchellel|nsebben rassi|ndkhol l lbanyo|nechef cha3ri`.split(/[|\n]/));
const NON = 'Mettre la table avec Jean|نلعب مع بول|Baisser le son|Remonter dans la voiture|Je me couche|Se coucher|Je me couche tôt|Se laver les mains|Se laver le visage|Se laver les dents|Me laver les pieds|Mettre les chaussures|Mettre mon manteau|Mettre la table|Changer de jeu|Regarder les nuages|Manger un petit pot|Pot de fleurs|Aller à la piscine|Se coiffer|Préparer le cartable|Se brosser les dents / Aller aux toilettes|نغسل سناني ونمشي للطواليط|Nghsel snani w nemchi l twalit|نغسل يديا|نغسلو يدينا|نغسل سناني|نغسل رجليا|نلبس صباطي|نلبسو السبابط|ندير الوضوء ونصلي|غسل اليدين|غسل الأسنان|ننعس|نمشط شعري|حلوى|Nlbes sbbati|Nghsel snani|Nmchet cha3ri|Nn3ess|Nfter|nghslou iddina|Se laver bien les mains|Se savonner les mains|Se laver le menton|Se laver les oreilles|Se laver tout le visage|Ranger mon short|Nbeddel lla3ba|نبدل اللعبة|غسل الثياب|👕|🪥|🍽️|🏊'.split('|');
NON.push(...`Se sécher les mains|Bien me sécher les mains|Je me sèche les mains|Se sécher le visage|Sécher mes mains avec la serviette|S’essuyer la bouche|S’essuyer les mains|M’essuyer le nez|Je m’essuie bien les mains|Essuyer la table|Essuyer le tableau
Se rincer la bouche|Me rincer les mains|Je me rince les dents|Rincer les légumes|Rincer le verre|Rincer la brosse|Se frotter les mains|Me frotter les yeux|Se mouiller les mains|Mouiller l’éponge|Faire sécher le linge|Sécher la peinture|Prendre ma serviette
Ranger la serviette|Mettre mes chaussettes|Mettre mon bonnet|Mettre mon écharpe|Mettre les gants|Mettre le tablier|Changer de place|Jouer dans un petit coin calme|ننشف يديا|ننشف يدي مزيان|ننشف مزيان يديا|ننشف يديا بالفوطة|ننشف وجهي|ننشف فمي
ننشف الطبلة|ننشف الماعن|نشلل فمي|نشلل فمي بالما|نشلل يديا|نشلل يديا بالما|نشلل الشيتة|نشلل الشيتة ونمسح فمي|نشلل وننشف يديا|نشلل الكاس|نصبن يديا|نصبن الحوايج|ناخد الفوطة|نلبس التقاشر|نلبس المانطو|نلبس الطاقية|أجفف يدي|تجفيف اليدين
تجفيف يديّ جيداً بالمنشفة|شطف الفرشاة ومسح فمي|أجفف الصحون|Nnechef idiya|Nnechef idiya b l fouta|nnechef yeddiya|nnechef wejhi|Nchellel fommi|Nchellel fommi b l ma|Nchellel idiya b l ma|Nchellel w nnechef idiya|Nchellel chita w nmse7 fommi
Nlbes t9acher|nlbes lmanto|Nchouf|nchouf tilifizyoun`.split(/[|\n]/));
// Les phrases écrites par deux relecteurs (01/01/2027), avec leurs fautes : chacune apporte un mot de plus. Les dix premières sont celles qu'une règle trop simple avait perdues.
OUI.push(...`Me laver sous les bras|Se savonner avec les mains|Me laver le cou, les bras et le ventre|Se laver partout et le visage|Se laver des pieds à la tête|Laver les parties intimes, les jambes et les pieds|نغسل عنقي ويديا وكرشي|Après les toilettes|prendre la duche|Se seché le corp|me rinser|se laver les cheuveux|se désabiller|Mettre le pijama
Mettre les sous vetement|je m’essuie les fesses|Je sors du bain|Entrer dans la baignoire|se laver les aisselles|m’envelopper dans la serviette|enlever mon tshirt|Toilette intime|Se doucher tout seul|séchage aprés la douche|retirer la couche|Je m’asseois sur les toilettes|me secher avec la serviete|ندخل للدوش
نلبس البيجاما ديالي|نشف لحمي|نمشي للحمام مع ماما|ندير بيبي|نمشي للتواليت|نمسح راسي من بعد بيبي|نلبس السليب|ندير الصابون فلحمي|نصوبن لحمي|نعوم فالبانيو|ندير الشامبوان|نحك ظهري|نلبس كسوة العيد|نخرج من الدوش
غسل راسك|حيد حوايجك|لبس حوايجك|نغسلو الذات|نحيد التريكو|نلبس مايو ديال البيسين|نتغسل|نغسل ذاتي كاملة|ندهن لحمي بالكريم|نلبس التحتاني|ندوش ونلبس البيجامة|ndewech|ndawech|kandowech
nmchi ldouche|n7eyed 7wayji|nlbess hwayji|nelbes l pyjama|nlbess pijama dyali|nnchef|nnchef b lfota|nghsel l7mi|ndir pipi|ndir bibi|nbedel 7wayji|nbdel hwayji|nbedel lkouch|n7eyed serwali
nhabet serwali|nchelel|ndir saboun f l7mi|ndir chompwan|nkherj men douche|n7eyed tricot|ntghssel|nghssel ga3 dati|nlbes 7wayej l3id|ndhen jismi b crème|n7eyed lkouche|nbeddel 7wayej dyal lmadrassa|nmchi ndowech|nlbess lkesswa
nnechef lahmi|nnachef dati b lfouta|آخذ حماما|ألبس ملابسي|ألبس منامتي|أغسل شعري|أذهب إلى الحمام|أدخل الحمام|أتبول|أقضي حاجتي|أتجفف|أنزل سروالي|ألبس ملابسي الداخلية|أخلع قميصي
أدخل حوض الاستحمام|أدهن جسمي بالكريم|تبديل الملابس|الاستحمام قبل النوم|أضع الشامبو|أفرك جسمي بالصابون|دخول دورة المياه|ألبس ثيابي|ndkhoul l douche|نتبول|يتبول|آخذ حماماً دافئاً|أبدّل ملابسي|nnachchef
nnashef|nnachfou|nnechef mli7|nnechef ghir bo7di|nnechef men be3d douch|ننشف براسي|ننشف كلي|ننشف كامل|ننشف مزيان بالفوطة الكبيرة|نشلل بالما سخون|نشلل الرغوة|نشلل الشعر|Rinçage|Essuyage
ndewwech|ndwwech|ndouchi|douchi|bghit ndouche|n9elle3 7wayji|nlbes triko|nlbes l9amis|nlbes robe|nlbes survet|نلبس تيشورت|نلبس التيشورت|نلبس الشورط|نلبس البنطلون
نلبس السورفيط|نلبس الروب|نلبس صاية|نلبس فستاني|نلبس الفسطان|نلبس سليبي|نلبس صدرية|نحيد الكوش|Mettre mes fringues|Mettre mon chemisier|Mettre mon polo|Je me savonne|Massage
Mettre la pommade|Gommage|Savon noir|M’asseoir dans la bassine|Je vais me laver|Mettre la chemise|Mettre le débardeur|Mettre mon tricot de peau|Mettre le sous-pull|Mettre le boxer|Mettre mon caleçon|Mettre le jogging|Mettre la grenouillère|M’asseoir sur le trône
Aux cabinets|Faire la grosse commission|Me laver le derrière|Douchette|Utiliser la douchette|Uriner debout|Pisser|Changer la protection|Serviette périodique|Se raser sous les bras|Passer chez le médecin et enlever le haut|Mettre un suppositoire|Bain moussant|Se baigner
Je me baigne|Baignade|Se changer au vestiaire|كنغسل لحمي|نغسل كرشي|نغسل يديا ولحمي|نغسل رجليا وظهري|ماما كتغسل ليا|ماما كتغسلني|تغسلني ماما|بابا كيغسل ليا راسي|ماما كتلبسني|ماما كتلبس ليا حوايجي|ماما كتبدل ليا
ماما كتبدلي حوايجي|ماما كتنشفني|ماما كتنشف ليا راسي|كنتغسل|نتغسلو|نتحك|نحك بالكيس|ندير الكيس|الصابون البلدي|ندير الكريم للحمي|الماصاج|ندخل للبانو|البانو|البانيو
نعمر البانيو|نلبس حوايج النعاس|نلبس حوايج المدرسة|نلبس القميجة|نلبس الصاية|نلبس السروال القصير|نلبس البوكسور|نلبس الكالسون|نلبس الديباردور|نلبس السوتيان|نلبس التحتانيين|نبدل عليا|نتلبس|كنتلبس
نتعرى|نعري|نتعراو|كنتعرى|نمشي للطواليت|الطواليت|الطوالت|التواليت|الميضة|نمشي للميضة|الكابينة|الكابيني|كابينيه|الكنيف
نمشي نقضي حاجتي|قضاء الحاجة|ندير الكاكا|نديرو پيپي|ندير پيبي|نخرا|نطير الما|نستنجى|الاستنجاء|ورق الطواليط|نغسل لورا|نغسل اللور|نجلس فالبو|البو
نقعد فوق البو|القصرية|الليكوش|لكوش|التحميلة|القويلبة|الختانة|غسل الجنابة|نغسل كلشي|نلبس المايو|نلبس مايو السباحة|أستحم مع أبي|الحمام الدافئ|أجلس على المرحاض
أجلس على النونية|أغسل بطني|أغسل يدي وجسمي|أمي تغسلني|أمي تساعدني في الاستحمام|أمي تلبسني|أمي تغير لي ملابسي|أفرك جسدي بالليفة|التدليك|تدليك الجسم|أرتدي البنطال|أرفع سروالي|خلع الملابس|أرتدي الفستان
أرتدي التنورة|لباس النوم|دخول الخلاء|التبول|أتغوط|التغوط|البول|أنظف جسمي|التنظيف بعد المرحاض|الحفاظ|أغير الحفاضة|رداء الحمام|روب الحمام|Nghssel lhmi
nghsel dahri|nghsel kerchi|ntghsel|kantghsel|mama katghselni|mama katghsel lia rassi|mama katlbesni|mama katlebbesni|mama katbeddel lia|mama katnechefni|n7ek l7mi|n7ekk dahri|sabon beldi|ssaboun lbeldi
nkhrej mn douche|lbano|l bano|nlebs hwayji|nelbess 7wayji|n7iyed 7wayji|nheyed hwayeji|n7ayed 7wayji|nhayed hwayji|nhiyyed hwayji|nlbes tichort|nlbes tichourt|nlbes lqamija|nlbes l9amija
nlbes lpyjama|nlbes saya|nlbes chort|lboxer|calsson|7wayj n3ass|7wayej dyal n3as|nbeddel 3liya|ntlbess|nt3erra|kant3erra|nemchi ltoilettes|nmchi l twalet|toilett
ltwalit|towalit|nmchi lwc|kabina|l cabina|ndir kaka|nkhra|nbowel|nboul|nbool|kanboul|n9di 7ajti|nqdi hajti|n7ewwed serwal
nhewwed serwal|nhebbet serwal|nhebet serwali|n7bet serwal|nzewwel serwal|nzewel hwayji|ntle3 serwali|nghsel lour|n9e3d f lpot|lkoch|nbeddel lacouche|nlbes lmayo|S’essuyer les pieds en sortant du bain|ننشف كرشي ورجليا
نهود السروال|نزل السروال|ننزل السروال|نطيح السروال|نحيد كولشي|n7eyyed kolchi|Mamie me lave`.split(/[|\n]/));
NON.push(...`Se laver les mains et se sécher|نصبن|نصبن مع ماما|nsebben|Se laver les mains, puis se sécher|نشلل وننشف يديا|Frotter le dos des mains|Chef cuisinier|Laver le linge|Mettre son uniforme|Mettre ma tenue de sport
me brosser les dent|laver la figure|Se moucher|se peigner|Ranger mes jouets|Prendre le bus|Regarder la télé|Faire la sieste|Mettre les lunettes|Prendre mon médicament|aller chez l’orthophoniste|sécher la vaisselle|étendre le linge|mettre le linge sale dans la machine
ranger mes vêtements dans l’armoire|Jouer au ballon|aller au parc|mettre la crème solaire sur le visage|se mettre du parfum|donner à manger au chat|arroser les plantes|éteindre la lumière|mettre mes baskets|se sécher très bien les deux petites mains|faire un puzzle|نغسل يديا قبل الماكلة|نمسح نيفي|نغسل رجلي
نفطر|نتغدا|نمشي للمدرسة|نركب فالطوموبيل|نلعب مع خويا|نقرا القصة|نغسل التفاحة|نجمع اللعب|نقطع ظفاري|ناخد الدوا|نطوي حوايجي|نسقي الورد|نلبس النظاظر|نلبس الشاشية
نشلل التفاح|ننشف المواعن|نغسل يدي بالما والصابون|نمشي عند الدكتور|نعاون ماما|نغسل وجهي و ننشفو|نبدل الصباط|نهبط من الدروج|نهبط من الطوبيس|نلبس الطابلية|ننشف ديا|ننشف يديك مزيان|نشف ديك بالفوطة|ننشف صباعي
nghsel yeddi|nghsel ydi|nmse7 foumi|nnchef yedia|nnchef diya|nlbes sebbati|nftar|ntghda|nl3eb m3a khouya|n9ra l9issa|nmse7 tabla|nghsel teffa7a|njme3 l3ab|nakhod dwa
nlbes jacket|n9te3 dfari|nchelel lkas|nnchef lma3en|nghsel rejli|ndir lkrima f wejhi|nlbes nwader|nte3cha|nbedel sebbat|nhbet men lbus|nfezzeg chita|nnchef yddi|nnechef yedi mzyan|nnechef lwjeh
أغسل يديّ بالماء والصابون|أنظف أسناني|أفرش أسناني|أتمضمض|ألبس حذائي|أخلع معطفي|أتناول الفطور|أشرب الماء|أمشط شعري|أرتب ألعابي|أنام|أقرأ قصة|أضع حقيبتي|أمسح الطاولة
أجفف الأطباق|أقص أظافري|أتناول الدواء|أغسل قدمي|أرتب ملابسي في الخزانة|أمسح أنفي|أغير الحذاء|طي الملابس|أركب الحافلة|أجفف أصابعي جيدا|Se frotter bien fort avec le savon les mains|Se sécher les larmes|نغسل يديا وننشفهم|نغسل يدي ونشلل
نغسل وجهي وننشفو بالفوطة|ننشف دموعي|نغسل يدي ونصبن|n7ell saboun w nghsel yeddi|أغسل يدي وأجفف|أغسل يدي ثم أجففهما|أغسل وجهي وأجففه|غسل اليدين والتجفيف|أغسل يدي وأشطف جيدا|Mettre la combinaison de ski|Mettre mon k-way|Mettre le gilet|Mettre la veste|Aller au petit coin lecture
Laver les fruits|Laver le doudou|Changer les piles|Plier le linge|Étaler une couche de colle|Mettre une couche de beurre|Une couche de chocolat|Faire la cuisine|Cuisiner|Le gâteau|Toilettage du chien|M’essuyer les pieds sur le paillasson|Jean arrive
Mettre la ceinture|Mettre mon bavoir|Tenue d’extérieur|Chanter|Mettre le collant sur la feuille|Mettre le maillot de foot|Mettre ma cape|Se maquiller|الحمامة|نغسل الديسير|نغسل الطوموبيل|نغسل المونيكة|نلبس النظارات|نلبس الحزام
نلبس السمطة|نلبس البوط|نلبس الكاسكيطة|نوجد حوايجي|نحط الحوايج فالماكينة|نبدل البلاصة|نبدل الما ديال الحوت|ننشف الأرض|نشلل الخضرة|ننشف بين صباعي|ننشف عينيا|نفزك الزريعة|نغسل السنان|الكوشة
الفران|نلبس ونخرج|نلبس باش نخرج|كاكاو|نشرب الكاكاو|نلعب مع كوكا|نشوف بول|عارضة|الجسر|نغسل رجليا ووجهي|نتوضى|نمسح راسي فالوضوء|n3ich|nlbes nddadr
nlbes lkaskita|nlbes smta|nwejjed 7wayji|n7et l7wayj f lmakina|nbeddel sbbat|nbeddel lblassa|nghsel tomobil|nghsel dessert|nghsel l9ehwa|nnechef lard|nnechef 3iniya|nnechef wdniya|nnechef idi|nnechef ydiya
nnechef yedday|nnechef yeddia|nnechef lyeddin|nnechef lidin|nnechef mezyan yeddiya|nnechef foummi|nnechef wajhi|nnechef wjhi|ndouz|ndouwer|nlbes bach nkhrej|n3awen mama|la couchette|nchellel lkhodra
nechfi|chouf|toile|dwach|Coller les autocollants|Se frotter le coude`.split(/[|\n]/));
// Tout ce que trouvait la règle d'avant (f08777a1), mot par mot : rien ne doit se perdre.
OUI.push(...`douche|doucher|bain|baignoire|baigner|toilette|toilettes|toilet|WC|pipi|caca|uriner|Pampers|couche|slip|culotte|pyjama|hammam|shampooing|shampoing|habiller|s’habille|déshabiller|rhabiller|nu|tout nue|fesses|zizi|corps
sur le pot|au pot|me changer|te changer|se changer|changer|faire mes besoins|fait ses besoins|laver les cheveux|rincer mes cheveux|enlever jean|changer de jean|mettre mon jean|enlever les habits|retirer le vêtement|ôter le pantalon|remettre la culotte|met son short|enfiler le tee-shirt|mettre le t-shirt|enlever la chemise|mettre ma robe|baisser la jupe|remonter le pull
me laver|se laver bien|te savonner|se savonner les jambes|ndouch|kanduch|douchi|l hammam|7mam|hammam|twalit|ltwalit|twalet|bit lma|likouch|lkouch|koucha|ltoilet|libampers|lbijama|pijama|champouing|3eryan|3ryana|jismi|nbeddel|n7emmem|nt7emmem
n7eyyed l7wayej|nhbet serwal|ntelle3 sserwal|nlbes l7wayej|nbeddel serwali|nghsel cha3ri|nghsel rassi|nghsel jismi|nghsel l7mi
الدوش|للدوش|فالدوش|الحمام|الطواليط|التواليت|المرحاض|بيبي|پيپي|كاكا|ليكوش|الكوش|الحفاض|حفاضة|حفاظة|ليبامبرز|بامبرز|سليپ|السليب|كيلوط|كيلوت|بيجاما|پيجاما|بيجامتي|المنامة|الشامبوان|الشامبو|الاستحمام|الاغتسال|التبول|التبرز|عريان|عريانة|عاري|عارية|عار|الجسم|جسمي|جسدي|فجسمي
بيت الما|دورة المياه|بلا حوايج|بدون ملابس|ملابس داخلية|الملابس الداخلية|نبدل|ندوش|كندوش|أستحم|نستحم|يستحم|نتحمم|أغتسل|نبول|كيبول
نحيد حوايجي|نهبط السروال|نطلع سروالي|نلبس حوايجي|نبدل الملابس|أخلع ثيابي|أنزع القميص|أرتدي ملابسي|ارتداء الملابس|أغير ملابسي|تغيير الملابس|نحيد التيشورت|نلبس التريكو|نغسل شعري|نغسل راسي|نغسل لحمي|نغسل الذات|أغسل جسمي`.split(/[|\n]/));
// Deux gestes dans la même étape, trouvés par les deux relecteurs.
OUI.push(...`Enlever mes vêtements sales et les mettre au panier|M’asseoir sur la chaise et mettre mon pantalon|نحيد حوايجي ونحطهم فالماكينة|نلبس حوايجي اللي فالماريو|Choisir mon pyjama et le mettre|Ouvrir la douche et entrer|Fermer la douche|Tout enlever avant la douche
Se brosser les dents et se laver|Se brosser les dents puis se mouiller|Me laver et manger|Me laver sans oublier les oreilles|Après les toilettes, je m’essuie et je me lave les mains|من بعد الطواليط ننشف ونغسل يدي|S’essuyer et se laver les mains|S’essuyer, tirer la chasse, laver les mains|Je me sèche, je me brosse les dents
Enlever le body et le mettre au sale|نحيد القندورة ونحطها فالسلة|ندير الكريم فجسمي|نحط الكريم لجسمي|نغسل ضهري|أمسح مؤخرتي|نمسح الترمة|Mettre la crème sur le ventre|Passer le gant sur le dos|Se laver le visage puis le dos|Tout enlever|se deshabiler|ماما كتلبسني السباط والسروال|mama katlbesni sebbat w serwal|نحيد كلشي من عليا|Je quitte vite mes habits|Fermer bien mon pantalon|Ouvrir la ceinture du pantalon|Quitter tous mes habits|Enlevez tous vos vêtements|Enlevez le pantalon|Ouvrir la fermeture du pantalon|Descendre un peu mon pantalon|نحيد كلشي بوحدي|n7eyed kolchi bo7di|Mettre la serviette autour de ma taille|Sortir avec la serviette autour de la taille|Changer avec une serviette hygiénique|Fermer le bouton du pantalon|ماما كتغسل ليا|mama katghsel liya|ماما كتلبسني|نحيد كلشي|n7eyyed kolchi|s’habiler tout seul|Je vais aux toillettes|Descendre mon pantalon|Ouvrir mon pantalon|enlever mes vettements|n9ela3 7wayji|nzowel sserwal|أرتدي بنطالا|Prendre mon bain avec mon doudou|Me sécher avec mon doudou|Enlever le maillot mouillé et prendre le doudou|Mettre la couche de nuit|neghsel kerchi w dehri|neghssel rassi|neghsel dati|أخرج من الدش|آخذ دشاً|أخلع حذائي وملابسي|أبقى عاريا|نقلع حوايجي|نزول حوايجي|نعوم|n3oum|Je quitte mes habits|Mettre ma serviette autour de la taille|Mettre du savon sous les bras|Aux cabinets|ندير حاجتي|S’asseoir sur la cuvette|nbol|ndir bipi|n7ek dehri|nbdel lakouche|mama katdouchni`.split(/[|\n]/));
NON.push(...`Se laver les mains, puis se sécher|Mains : savonner, rincer, se sécher|Se rincer et se sécher les mains|Se laver les dents, se rincer|ماما كتلبسني السباط|نحيد كلشي من الطبلة|Ouvrir le tiroir et prendre un pantalon|n7eyyed kolchi men tabla|Ouvrir l’armoire et prendre mes vêtements|Ouvrir le placard et ranger mes vêtements|Fermer le tiroir des habits|Descendre les vêtements sales|Mettre la serviette autour du cou pour manger|ماما كتغسل ليا يدي|mama katghsel liya yeddi|ماما كتلبسني السباط|نحيد كلشي من الطبلة|nakol bibi|Faire une petite commission à l’épicerie|Laver la serviette|Laver les pinceaux et sécher|Boire le lait puis caresser la tête du chat|l pot dyal lward|Aller au cabinet de l’orthophoniste|Attendre au cabinet du médecin|Aller au cabinet de Sarah|Mettre du gel dans les cheveux|Se moucher avec un papier et s’essuyer le nez|Porter le cahier sous les bras|Faire la commission chez l’épicier|Mettre le maillot du Wydad|أضع الخبز في الكيس|نمشيو للخلاء|نجمع حاجتي|neghsel yeddi|Prendre le verre, le rincer|Se brosser les dents et se rincer|Me brosser les dents, puis m’essuyer|Se laver les mains, le visage|Mettre de la crème sur les mains|Massage des mains|Laver les légumes dans la bassine|Mettre ma djellaba pour la mosquée|نلبس الجلابة للجامع|Mettre le body dans le tiroir|Laver la tête de la poupée|Étaler une couche de colle|نغسل يديا ووجهي|nghsel yeddi w nnechef`.split(/[|\n]/));
const LOIN = `${'une étape très longue, '.repeat(60)}se doucher`; OUI.push(LOIN);
// Chaque partie du corps, une par une : le corps garde un dessin, même sans « me » ; la main, le visage, la bouche et les pieds gardent 📷, même avec « me ».
OUI.push(...'le corps|le ventre|le dos|le cou|la nuque|les jambes|la cuisse|la tête|les cheveux|les aisselles|sous les bras|les épaules|la poitrine|le torse|les hanches|les parties intimes|partout'.split('|').map((x) => `Laver ${x}`));
OUI.push(...'ظهري|كرشي|لحمي|عنقي|رقبتي|صدري|كتافي|فخاضي|راسي|شعري|جسمي|ذاتي|بدني'.split('|').map((x) => `نغسل ${x}`), ...'dahri|kerchi|l7mi|3on9i|sdri|ktafi|rassi|cha3ri|jismi|dati'.split('|').map((x) => `nghsel ${x}`));
NON.push(...'les mains|les doigts|les ongles|les dents|le visage|la figure|le menton|les oreilles|le nez|la bouche|les lèvres|la langue|les yeux|les joues|le front|les pieds|les bras|le coude|les genoux'.split('|').flatMap((x) => [`Laver ${x}`, `Me sécher ${x}`]));
NON.push(...'يدي|يديا|وجهي|فمي|سناني|نيفي|ودني|رجلي|رجليا|صباعي|عيني'.split('|').map((x) => `نتغسل ${x}`), ...'yeddi|yeddia|wejhi|fommi|snani|nifi|rejli'.split('|').map((x) => `ntghsel ${x}`));
await essai('G', 'les mots de la famille, dans les quatre écritures : trouvés comme elle les écrit, et seulement eux', async () => {
  const garde = (t) => Boolean(boutonDe(visuals.renderVisual({ vkey: 'step:famille', emoji: '⭐', label: t }))); assert.deepEqual(OUI.filter(garde), [], 'doivent garder un dessin'); assert.deepEqual(NON.filter((t) => !garde(t)), [], 'doivent garder 📷');
  assert.ok(boutonDe(visuals.renderVisual({ emoji: '🚿', label: 'douche' })), 'hors de « Ma journée », un objet à nommer se photographie seul'); assert.deepEqual([...'🚿🛁🛀🚽🩲👙🧖'].filter((e) => boutonDe(visuals.renderVisual({ emoji: e }))), [], 'une image sans mot (C.2)'); assert.ok(boutonDe(visuals.renderVisual({ emoji: '👕' }))); const { cleActivite } = await M('modules/schedule-day.js'); const { STEP_REPLACEMENTS } = await M('modules/schedule-changements.js');
  assert.deepEqual(STEP_REPLACEMENTS.filter(([emoji, label, dr, ar]) => !boutonDe(visuals.renderVisual({ vkey: cleActivite(label), emoji, label, textes: [dr, ar] }))).map((x) => x[1]), ['Prendre une bonne douche tiède'], 'les activités de remplacement');
  const { motAJour } = await M('modules/ex-schedule.js'); const soir = motAJour({ id: 's-dents', emoji: '🪥', fr: 'Se brosser les dents / Aller aux toilettes', dr: 'Nghsel snani w nemchi l bit lma', ar: 'نغسل سناني ونمشي لبيت الما' }); assert.ok(boutonDe(visuals.renderVisual({ vkey: 'step:s-dents', emoji: soir.emoji, label: soir.fr, textes: [soir.dr, soir.ar] })), 'le texte du soir d’une ancienne version garde 📷 : on y photographie la brosse');
});

await essai('G', '« Nos vraies photos » : chaque case s’ouvre (en français ; dans les autres écritures, les étapes sans photo et les verbes) ; les étapes des routines et les verbes suivent la même règle, et l’aide le dit ; un dessin s’y met toujours, par le bouton du groupe aussi', async () => {
  const { photoGallery } = await M('modules/ex-emotions.js'); const reseau = await M('modules/network-policy.js'); const groupe = (re) => vue.querySelectorAll('h3').find((x) => re.test(x.textContent)).closest('.card-box');
  const VERBES = ['se lave', 's’habille']; const SCENES = ['bain', 'douche'];
  for (const [l, ecriture] of CINQ) {
    await langue(l, ecriture); vue.replaceChildren(photoGallery()); for (const re of [/Les étapes des routines/, /Les verbes/]) assert.ok(groupe(re).textContent.includes(PAS_DE_PHOTO), `${l} : l’aide de ${re}`);
    for (const b of vue.querySelectorAll('.gallery-tile')) { const cle = cleDe(b.querySelector('.visual')); const sans = SANS_PHOTO.has(cle) || VERBES.some((v) => cle === `verb:${v}`) || ['scene:a38', 'scene:a39'].includes(cle); if (l !== 'fr' && !sans && !/^verb:/.test(cle)) continue; await toucher(b); verifierFenetre(cle, sans, l, ecriture).close(); }
  }
  for (const v of VERBES) assert.ok(contenu.VERBS.some((x) => x.id === v)); assert.deepEqual(['a38', 'a39'].map((id) => contenu.ASSOCIATIONS.find((a) => a.id === id).sceneLabel), SCENES); assert.ok(!SANS_PHOTO.has('obj:douche'));
  await langue('fr'); vue.replaceChildren(photoGallery()); navigator.onLine = true; await reseau.setTeamMode(true); const vraiFetch = globalThis.fetch; const cherches = [];
  globalThis.fetch = async (url) => { const u = decodeURIComponent(String(url)); cherches.push(u); return /\/search\//.test(u) ? new Response(JSON.stringify([{ _id: 7 }]), { status: 200 }) : new Response(new Blob(['dessin'], { type: 'image/png' }), { status: 200, headers: { 'content-type': 'image/png' } }); };
  try { const tout = groupe(/Les étapes des routines/).querySelectorAll('button').find((b) => /ARASAAC ici/.test(b.textContent)); tout.click(); await voir(() => !tout.disabled, 'tout est cherché'); assert.ok(cherches.some((u) => /passer la t/i.test(u)), 'un dessin est cherché pour « Passer la tête »'); assert.ok(visuals.hasPhoto('obj:passer-la-tete'), 'et gardé'); } finally { globalThis.fetch = vraiFetch; await reseau.setTeamMode(false); }
  await ouvrir('U.1', { parent: true }); await verifierImage(vue.querySelectorAll('.step .visual')[1], 'fr', 'arabe', { ouvre: true });
});

await essai('G', 'une photo déjà mise reste : l’enfant la voit, après un redémarrage aussi, et sur la feuille imprimée ; l’adulte peut l’enlever, et le bouton part aussitôt ; rien ne l’efface tout seul', async () => {
  const photo = (nom) => Object.assign(new Blob(['x'], { type: 'image/jpeg' }), { nom }); const gardees = async () => (await db.getAllVisualOverrides()).map((o) => o.key).sort(); const PHOTOS = ['hyg:douche:mouiller', 'obj:passer-la-tete', 'step:s-douche', 'toilet:asseoir'];
  const ecrans = { 'hyg:douche:mouiller': async (parent) => { await ouvrir('W.4', { parent }); await toucher(vue.querySelectorAll('.section-tile')[1]); await toucher(vue.querySelectorAll('.order-slot')[3]); }, 'toilet:asseoir': async (parent) => { await ouvrir('X.2', { parent }); await toucher(vue.querySelectorAll('.exercise-body .seg button')[2]); await toucher(vue.querySelector('.btn.primary.wide')); },
    'obj:passer-la-tete': (parent) => ouvrir('U.1', { parent }), 'step:s-douche': async (parent) => { await journee({ parent, editeur: parent }); await toucher(ongletsDuJour()[1]); } };
  const image = (cle) => vue.querySelectorAll('.visual').find((v) => cleDe(v) === cle); for (const cle of PHOTOS) await visuals.setVisual(cle, photo(cle), { source: 'camera' });
  for (const redemarre of [false, true]) { if (redemarre) await visuals.loadVisuals(); for (const parent of [false, true]) for (const cle of PHOTOS) { await ecrans[cle](parent); assert.ok(image(cle).querySelector('.visual-photo'), `${cle} : la photo est là`); assert.ok(image(cle).classList.contains('has-photo')); if (parent) await verifierImage(image(cle), 'fr', 'arabe', { ouvre: true }); } }
  nav.leave(); await journee(); await toucher(ongletsDuJour()[1]); const feuilles = []; const suivre = document.body.append; document.body.append = function garderLaFeuille(...n) { n.forEach((x) => { if (x?.classList?.contains('print-area')) feuilles.push(x); }); return suivre.apply(this, n); };
  try { await toucher(vue.querySelectorAll('.sched-parent button').find((b) => b.textContent === S.tx('printBoard', 'fr'))); await voir(() => feuilles.length, 'la feuille'); } finally { document.body.append = suivre; await repos(); } const imprimee = feuilles[0].querySelectorAll('.visual').find((v) => cleDe(v) === 'step:s-douche'); assert.ok(imprimee.querySelector('.visual-photo') && !boutonDe(imprimee), 'la photo est imprimée, sans bouton'); assert.deepEqual(await gardees(), PHOTOS, 'rien n’est effacé tout seul');
  for (const [i, cle] of PHOTOS.entries()) { await ecrans[cle](true); const b = boutonDe(image(cle)); if (i % 2) { let arrete = 0; b.onkeydown({ key: 'Enter', stopPropagation() { arrete += 1; }, preventDefault() {} }); assert.equal(arrete, 1, 'au clavier aussi'); } else await toucher(b); await toucher(bouton(/↺/, fenetre())); assert.ok(!fenetre().open); assert.ok(!boutonDe(image(cle)) && !image(cle).querySelector('.visual-photo'), `${cle} : enlevée, le bouton part aussitôt`); assert.deepEqual(await gardees(), PHOTOS.slice(i + 1), 'elle seule'); }
  await visuals.setVisual('toilet:chasse', photo('chasse')); await ouvrir('X.2', { parent: true }); await toucher(vue.querySelectorAll('.exercise-body .seg button')[2]); for (let i = 0; i < 4; i += 1) await toucher(vue.querySelector('.btn.primary.wide')); assert.equal(boutonDe(image('toilet:chasse')).textContent, '📷', 'les autres étapes : comme avant, photo ou non');
});

await essai('G', 'une image illisible ouvre la même fenêtre, et la fenêtre suit la règle même si un écran futur l’appelle avec la clé seule', async () => {
  for (const cle of ['toilet:baisser', 'hyg:cheveux:etape-de-demain', 'hyg:douche:savon']) { visuals.openPhotoPickerModal(cle, ''); verifierFenetre(cle, true, 'fr', 'arabe').close(); } for (const cle of ['toilet:chasse', 'obj:pomme', 'hyg:douche:preparer', 'card:c1']) { visuals.openPhotoPickerModal(cle, ''); verifierFenetre(cle, false, 'fr', 'arabe').close(); }
});

await essai('G', 'le modèle en vidéo (G.2) : « se lave » et « s’habille » ne proposent pas de filmer ; une vidéo déjà là reste et se voit, l’adulte peut l’enlever en deux touchers ; les 43 autres verbes comme avant', async () => {
  const VERBES = ['se lave', 's’habille']; const choisir = async (id) => { const s = vue.querySelector('.exercise-body select'); s.value = id; s.onchange({ target: s }); await fini(); }; const filmer = () => vue.querySelectorAll('.video-model-box input').filter((x) => x.getAttribute('type') === 'file').length; const enlever = () => bouton(/↺|Supprimer \?/, vue.querySelector('.video-model-box')); const videos = async (id) => (await db.getRecordingsOf(`model:verb:${id}`)).length;
  const film = async (id) => db.putRecording({ id: `v-${id}`, key: `model:verb:${id}`, ts: 1, kind: 'model', blob: Object.assign(new Blob(['v'], { type: 'video/mp4' }), { nom: id }) });
  for (const [l, ecriture] of CINQ) { await langue(l, ecriture); await ouvrir('G.2', { parent: true }); for (const v of contenu.VERBS) { await choisir(v.id); assert.equal(filmer(), VERBES.includes(v.id) ? 0 : 1, `${v.id} en ${l}`); assert.ok(!enlever(), `${v.id} : rien à enlever`); } }
  await langue('fr'); for (const id of [...VERBES, 'mange']) await film(id);
  for (const parent of [false, true]) { await ouvrir('G.2', { parent }); for (const id of [...VERBES, 'mange']) { await choisir(id); await voir(() => vue.querySelector('video'), `${id} : la vidéo se voit`); assert.equal(Boolean(enlever()) && (parent || !enlever().closest('.rating-adult')), parent && id !== 'mange', `${id}, cadenas ${parent ? 'ouvert' : 'fermé'}`); } } // partie 2 : le bouton est dessiné, la feuille de style le cache à l'enfant (rating-adult)
  for (const id of VERBES) { await choisir(id); await voir(enlever, 'enlever'); assert.equal(enlever().textContent, ENLEVER); await toucher(enlever()); assert.equal(await videos(id), 1, 'un toucher n’efface rien'); assert.equal(enlever().textContent, 'Supprimer ?'); await toucher(enlever()); await voir(() => !enlever(), 'le bouton part'); assert.equal(await videos(id), 0); assert.ok(!vue.querySelector('video') && filmer() === 0); } assert.equal(await videos('mange'), 1);
});

const cleMot = (mot) => visuals.cleDuMot(mot); const noms = async () => (await db.getAllVisualOverrides()).map((o) => o.key).sort();
await essai('G', 'X.4, la phrase « toilettes » (E.2) et les cartes « Bain », « Changer », « Toilettes » dans F.1, F.2 et F.3, celles des mots ajoutés aussi : un dessin, dans cinq écritures ; la photo mise dans Parler se voit dans F, et ne s’y enlève pas ; les autres cartes et Parler ne changent pas', async () => {
  const carte = (x) => cards.find((c) => c.id === x); const ajoutees = [['w-besoins-pipi', 'Pipi', 'پيپي'], ['w-besoins-caca', 'Caca', 'كاكا']].map(([id, fr, ar]) => ({ ...carte('c-besoins-bain'), id, fr, ar, dr: fr, visualKey: null }));
  const sans = ['c-besoins-bain', 'c-besoins-changer', 'c-besoins-toilettes', ...ajoutees.map((c) => c.id)]; state.cards = [...sans.slice(0, 3).map(carte), ...ajoutees, carte('c-besoins-dormir')]; const toutes = [...sans, 'c-besoins-dormir'];
  try {
    for (const [l, ecriture] of CINQ) {
      await langue(l, ecriture); await ouvrir('X.4', { parent: true }); const x4 = vue.querySelector('.big-card .visual'); assert.equal(x4.dataset.emoji, '🚽'); await verifierImage(x4, l, ecriture, { sans: true });
      await ouvrir('E.2', { parent: true }); const phrase = vue.querySelector('.exercise-body select'); phrase.value = 'toilettes'; phrase.onchange({ target: phrase }); const mot = vue.querySelectorAll('.phrase-row .visual').find((v) => v.dataset.emoji === '🚽'); await verifierImage(mot, l, ecriture, { sans: true });
      for (const id of ['F.1', 'F.3']) { await ouvrir(id, { parent: true }); const choix = vue.querySelector('.exercise-body select'); for (const c of toutes) { choix.value = c; choix.onchange({ target: choix }); const image = vue.querySelector('.pecs-card .visual'); assert.equal(cleDe(image), `card:${c}`, id); await verifierImage(image, l, ecriture, { ouvre: true, sans: sans.includes(c) }); } }
      await ouvrir('F.2', { parent: true }); const classeur = vue.querySelectorAll('.choices .visual'); assert.deepEqual(classeur.map((v) => cleDe(v).slice(5)).sort(), [...toutes].sort()); for (const image of classeur) await verifierImage(image, l, ecriture, { sans: sans.includes(cleDe(image).slice(5)) });
    }
    await langue('fr'); for (const c of sans) { await visuals.setVisual(`card:${c}`, new Blob(['x'], { type: 'image/jpeg' })); await ouvrir('F.1', { parent: true }); const choix = vue.querySelector('.exercise-body select'); choix.value = c; choix.onchange({ target: choix }); const image = vue.querySelector('.pecs-card .visual'); assert.ok(image.classList.contains('has-photo') && !boutonDe(image), `${c} : la photo, sans bouton`); await ouvrir('F.2', { parent: true }); const dansF2 = vue.querySelectorAll('.choices .visual').find((v) => cleDe(v) === `card:${c}`); assert.ok(dansF2.classList.contains('has-photo') && !boutonDe(dansF2)); await visuals.clearVisual(`card:${c}`); }
    await visuals.setVisual('card:c-besoins-dormir', new Blob(['x'], { type: 'image/jpeg' })); await ouvrir('F.2', { parent: true }); assert.equal(boutonDe(vue.querySelectorAll('.choices .visual').find((v) => cleDe(v) === 'card:c-besoins-dormir')).textContent, '📷', 'les autres cartes gardent leur bouton'); await visuals.clearVisual('card:c-besoins-dormir');
  } finally { state.cards = cards; }
  // Parler : l'éditeur ne lit pas la règle, et l'avis « image absente » offre les mêmes choix que lui.
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'editor.js'), 'utf8'), /sans-vraie-photo|sansPhoto/); const { signalerImageAbsente } = await M('modules/missing-visual.js'); const parler = h('div', { class: 'screen talk' }); document.body.append(parler); document.body.classList.add('parent');
  try { signalerImageAbsente({ key: 'card:c-besoins-toilettes', label: 'Toilettes' }); await toucher(bouton(/Choisir une image/, parler)); const f = verifierFenetre('card:c-besoins-toilettes', false, 'fr', 'arabe'); assert.match(f.textContent, /faites la photo sans l.enfant/, 'le conseil avant une photo, ici aussi'); f.close(); } finally { parler.remove(); }
});

await essai('G', '↺ sur un verbe, pour les 45 verbes, dans un jeu comme dans « Nos vraies photos » : son ancienne photo ne revient pas, ni en rouvrant, ni après un redémarrage, ni dans une autre langue ; elle est effacée, sauf si une autre image peut la montrer (« mange », H.3)', async () => {
  const { photoGallery } = await M('modules/ex-emotions.js'); const photo = () => new Blob(['x'], { type: 'image/jpeg' }); const ids = contenu.VERBS.map((v) => v.id); assert.equal(ids.length, 45);
  const arabes = {}; await langue('ar'); const { verbAvant } = await M('modules/contenu-arabe.js'); for (const v of contenu.VERBS) { arabes[v.id] = cleMot(verbAvant(v)); assert.match(arabes[v.id], /^obj:ar-/, v.id); }
  // « Nos vraies photos » reprend les anciennes photos verbe après verbe. Le dernier sert de signal : il a une ancienne photo et pas de marque ; quand il est repris, tous les autres sont passés.
  const DERNIER = ids.at(-1); const rouvrir = async () => { const { [`visual:verb:${DERNIER}`]: _, ...marques } = (await db.getSetting('syncDeleted')) || {}; await db.setSetting('syncDeleted', marques); await visuals.setVisual(cleMot(DERNIER), photo()); vue.replaceChildren(photoGallery()); await voir(() => visuals.hasPhoto(`verb:${DERNIER}`), 'le dernier verbe est repris'); await fini(); };
  const ailleurs = [...visuals.VERBES_ET_AUTRE_IMAGE]; assert.ok(ailleurs.every((id) => ids.includes(id)) && !ailleurs.includes('se lave') && !ailleurs.includes('s’habille'));
  const reste = [...ailleurs.flatMap((id) => [cleMot(id), arabes[id]]), ...['colle', 'lit', 'porte', 'téléphone'].map(cleMot)].sort();
  const dansLeJeu = async (id) => { const image = visuals.renderVisual({ vkey: `verb:${id}`, emoji: '😋' }); vue.replaceChildren(image); await toucher(boutonDe(image)); }; const dansLaGalerie = async (id) => { await toucher(vue.querySelectorAll('.gallery-tile').find((b) => cleDe(b.querySelector('.visual')) === `verb:${id}`)); };
  for (const [l, ouvrirFenetre] of [['ar', dansLaGalerie], ['fr', dansLaGalerie], ['fr', dansLeJeu]]) {
    await langue(l); await db.setSetting('syncDeleted', {}); for (const id of ids) for (const cle of [cleMot(id), arabes[id]]) await visuals.setVisual(cle, photo()); await rouvrir(); assert.deepEqual(ids.filter((id) => !visuals.hasPhoto(`verb:${id}`)), [], 'les 45 anciennes photos sont reprises');
    for (const id of ids) { await ouvrirFenetre(id); await toucher(bouton(/↺/, fenetre())); await voir(() => !visuals.hasPhoto(`verb:${id}`), `${id} : enlevée`); } assert.deepEqual(await noms(), reste, `${l} : aucune autre photo n’est perdue`);
    for (const apres of ['fr', 'ar', 'dr']) { await langue(apres); await visuals.loadVisuals(); await rouvrir(); await visuals.clearVisual(`verb:${DERNIER}`); assert.deepEqual(await noms(), reste, `${apres} : rien ne revient`); }
    await visuals.setVisual('verb:mange', photo()); await rouvrir(); assert.deepEqual(await noms(), [...reste, 'verb:mange', cleMot(DERNIER), `verb:${DERNIER}`].sort(), 'une photo neuve se met toujours'); for (const cle of await noms()) await visuals.clearVisual(cle);
  }
  // « porte » est aussi un objet : sa photo d'objet n'est jamais reprise. « colle », « lit » et « téléphone » pareil.
  await langue('fr'); await db.setSetting('syncDeleted', {}); for (const id of ids) await visuals.setVisual(cleMot(id), photo()); await rouvrir(); assert.deepEqual(ids.filter((id) => !visuals.hasPhoto(`verb:${id}`)).sort(), ['colle', 'lit', 'porte', 'téléphone']);
});

await essai('G', 'la fenêtre dit la même chose que le bouton touché, même quand une autre image de la même étape, plus haut, montre encore l’ancien texte', async () => {
  await visuals.setVisual('step:e-lever', new Blob(['x'], { type: 'image/jpeg' })); await journee({ editeur: true }); await toucher(ongletsDuJour()[2]); await toucher(bouton(/Ma voix étape par étape/)); assert.equal(cleDe(vue.querySelector('.voice-wizard .visual')), 'step:e-lever', 'la même étape est montrée plus haut');
  const etape = () => vue.querySelectorAll('.ed-step').find((x) => cleDe(x.querySelector('.visual')) === 'step:e-lever'); const image = () => etape().querySelector('.visual'); const champs = etape().querySelectorAll('.ed-grid input'); await toucher(boutonDe(image())); verifierFenetre('step:e-lever', false, 'fr', 'arabe').close();
  remplir(champs[1], 'Etape'); remplir(champs[2], ''); remplir(champs[3], 'ندوش'); assert.equal(boutonDe(image()).textContent, '↺'); await toucher(boutonDe(image())); verifierFenetre('step:e-lever', true, 'fr', 'arabe').close();
  remplir(champs[3], 'ننوض'); assert.equal(boutonDe(image()).textContent, '📷'); await toucher(boutonDe(image())); verifierFenetre('step:e-lever', false, 'fr', 'arabe').close();
});

await essai('G', 'l’aide « touchez le 📷 d’une étape » dit « une étape » en arabe et en darija aussi, pas « n’importe laquelle »', async () => {
  const AIDES = { 'X.2': ['📷 Mode parent : dans « En vrai », touchez le 📷 d’une étape pour mettre la photo de votre salle de bain.', '📷 وضع الوالدين: في «في الواقع»، اضغطوا على 📷 في إحدى الخطوات لوضع صورة حمامكم.'], 'W.1': ['📷 Mode parent : touchez le petit 📷 d’une étape dans « En vrai » pour mettre votre vraie photo.', '📷 وضع الوالدين: اضغطوا على 📷 الصغيرة بجانب إحدى الخطوات في «في الواقع» لوضع صورتكم الحقيقية.'] };
  for (const [l, ecriture] of CINQ) for (const [id, [fr, ar]] of Object.entries(AIDES)) { await langue(l, ecriture); await ouvrir(id, { parent: true }); assert.ok(morceaux(vue).includes(fr), `${id} en ${l}`); const lu = lisible(fr, l, ecriture); if (l === 'ar' || (l === 'dr' && ecriture === 'arabe')) assert.equal(lu, ar); assert.doesNotMatch(lu, /أي خطوة|\bay kh/, `${id} en ${l}, ${ecriture}`); }
});

await essai('G', 'G.2, « se lave » et « s’habille » sans vidéo : « Voir le modèle » et « Ralenti » ne sont pas là, dès l’ouverture ; avec une vidéo, ils y sont ; les 43 autres verbes comme avant', async () => {
  const VERBES = ['se lave', 's’habille']; const choisir = (id) => { const s = vue.querySelector('.exercise-body select'); s.value = id; s.onchange({ target: s }); }; const visibles = () => vue.querySelectorAll('.video-model-box button').filter((b) => { for (let n = b; n; n = n.parentElement) if (n.hidden || (!document.body.classList.contains('parent') && n.classList?.contains('rating-adult'))) return false; return true; }).length;
  for (const [l, ecriture] of CINQ) for (const parent of [false, true]) { await langue(l, ecriture); await ouvrir('G.2', { parent }); for (const v of contenu.VERBS) { const attendu = VERBES.includes(v.id) ? 0 : 2; choisir(v.id); assert.equal(visibles(), attendu, `${v.id} en ${l}, dès l’ouverture`); await fini(); assert.equal(visibles(), attendu, `${v.id} en ${l}`); } }
  await langue('fr'); for (const id of VERBES) await db.putRecording({ id: `v-${id}`, key: `model:verb:${id}`, ts: 1, kind: 'model', blob: new Blob(['v'], { type: 'video/mp4' }) });
  for (const parent of [false, true]) { await ouvrir('G.2', { parent }); for (const id of VERBES) { choisir(id); await voir(() => vue.querySelector('video'), id); assert.equal(visibles(), parent ? 3 : 2, `${id} : avec une vidéo`); } }
  for (const id of VERBES) { choisir(id); await voir(() => visibles() === 3, id); for (const re of [/↺/, /Supprimer \?/]) await toucher(bouton(re, vue.querySelector('.video-model-box'))); await voir(() => visibles() === 0, `${id} : enlevée, ils partent`); }
});

// Ce qui a manqué deux fois : une image d'un jeu que personne n'avait mise dans la liste. Tous les jeux sont ouverts, la liste vient de l'application.
// Une image qui a 📷 et que la règle des mots trouverait dans « Ma journée » rend l'essai rouge, sauf celles-ci, acceptées par le chef de projet.
const ACCEPTEES = new Map([
  ...['baignoire', 'couches', 'douche', 'gant-de-toilette', 'papier-toilette', 'pyjama', 'serviette-de-bain', 'shampoing'].map((x) => [`obj:${x}`, 'un objet à nommer, seul']), ['bin:hygiene', 'la boîte des objets de la salle de bain'],
  ...['obj:tamponner-mon-visage-avec-la-serviette', 'hyg:visage:tamponner'].map((x) => [x, '🧖‍♀️, mais c’est le visage']), ...['obj:rincer-et-essuyer-les-mains', 'toilet:rincer'].map((x) => [x, '🚿, mais ce sont les mains']), ['hyg:mains:rincer_m', '« toute la mousse », mais ce sont les mains'],
  ['obj:lave', '« lave » tout seul, mais la carte dit « ses mains » (G.7)'],
  ['hyg:ablutions:tapis_w', '« s’essuyer », mais l’enfant est habillé et va prier'],
]);
await essai('G', 'tous les jeux de la liste, cadenas ouvert, onglets et choix compris, et « Nos vraies photos » : les étapes qui gardent un dessin n’y ont pas 📷 ; pour un jeu tiré au sort, toute sa liste est lue', async () => {
  const { sansVraiePhoto } = await M('modules/sans-vraie-photo.js'); const { CATALOG, GROUPS, FUNCTIONS } = await M('modules/catalog.js'); const { THEMATIC_PACKS } = await M('modules/eye-and-packs.js'); const { photoGallery } = await M('modules/ex-emotions.js'); const { DEFAULT_ROUTINES } = await M('modules/ex-schedule.js'); const { HYGIENE_ROUTINES } = await M('modules/ex-hygiene.js');
  const avec = new Map(); const connues = new Set(); const garder = (cle, textes, ou) => { if (!avec.has(cle)) avec.set(cle, { ou, textes: new Set() }); textes.filter(Boolean).forEach((t) => avec.get(cle).textes.add(t)); };
  // Les mots ajoutés ont tous 🛁 pour image du dossier « Besoins » (« Faim », « Soif ») : seul leur mot compte. F.1 montre la liste entière.
  const mots = []; for (const f of fs.readdirSync(path.join(ROOT, 'modules')).filter((x) => /^lexique-words-\d+\.js$/.test(x))) mots.push(...Object.values(await M(`modules/${f}`)).flat()); assert.ok(mots.length > 900);
  state.cards = [...cards, ...THEMATIC_PACKS.flatMap((p) => p.cards), ...mots.map((m) => ({ id: m.wordId, cat: m.categorie, gram: m.role, emoji: '▫️', fr: m.fr, dr: m.drLat, ar: m.drAr }))].map((c) => ({ audios: {}, ...c }));
  const tirees = new Set();
  const relever = (id) => { const ici = new Set(); for (const image of vue.querySelectorAll('.visual')) { if (boutonDe(image)?.textContent !== '📷') continue; const cle = cleDe(image); ici.add(cle); garder(cle, [image.dataset.emoji, image.dataset.word.replaceAll('-', ' '), image.parentElement?.querySelector('.label')?.textContent], id); } return ici; };
  try {
    for (const l of ['fr', 'ar', 'dr']) { await langue(l); for (const { id } of GOALS) {
      const corps = () => vue.querySelector('.exercise-body'); const onglets = async () => { for (let i = 0; i < corps().querySelectorAll('.seg button').length; i += 1) { await toucher(corps().querySelectorAll('.seg button')[i]); relever(id); } };
      await ouvrir(id, { parent: true }); const premiere = relever(id); await onglets();
      for (let i = 0; i < corps().querySelectorAll('.section-tile').length; i += 1) { await toucher(corps().querySelectorAll('.section-tile')[i]); relever(id); await onglets(); await ouvrir(id, { parent: true }); }
      for (let i = 0; i < corps().querySelectorAll('select').length; i += 1) for (const { value } of corps().querySelectorAll('select')[i].querySelectorAll('option')) { const s = corps().querySelectorAll('select')[i]; if (!s) break; s.value = value; s.onchange?.({ target: s }); relever(id); }
      // Deux ouvertures qui ne montrent pas la même chose : un tirage. Ses mots doivent être dans une des listes lues plus bas.
      if (l === 'fr') for (let n = 0; n < 2; n += 1) { await ouvrir(id, { parent: true }); const encore = relever(id); for (const cle of [...premiere, ...encore]) if (/^obj:/.test(cle) && (!premiere.has(cle) || !encore.has(cle))) tirees.add(cle); }
    } }
    await langue('fr'); vue.replaceChildren(photoGallery()); await repos(); for (const tuile of vue.querySelectorAll('.gallery-tile')) { const image = tuile.querySelector('.visual'); const cle = cleDe(image); connues.add(cle); await toucher(tuile); if (fenetre().querySelectorAll('input').some((x) => x.getAttribute('type') === 'file')) garder(cle, [image.dataset.emoji, tuile.querySelectorAll('span').at(-1).textContent], 'Nos vraies photos'); fenetre().close(); }
  } finally { state.cards = cards; }
  // Les listes des jeux tirés au sort : le catalogue, et celles écrites dans les fichiers des jeux (un dessin à côté de son mot ; une question se dit, et « toilet:mains » est
  // une clé : ce ne sont pas des images).
  const lire = (cle, ...textes) => { connues.add(cle); if (boutonDe(visuals.renderVisual({ vkey: cle }))?.textContent === '📷') garder(cle, textes, 'la liste d’un jeu'); };
  for (const c of CATALOG) lire(cleMot(c.fr), c.fr, c.emoji); for (const g of [...GROUPS, ...FUNCTIONS]) lire(`bin:${g.id}`, g.label); for (const e of [...HYGIENE_ROUTINES.flatMap((r) => r.steps), ...contenu.TOILET_STEPS]) lire(e.vkey, e.fr, e.dr, e.ar, e.emoji); // « En vrai » montre une étape à la fois
  const soins = new Set(); const textesDe = (x) => { if (typeof x === 'string') soins.add(x); else if (x && typeof x === 'object') Object.values(x).forEach(textesDe); }; textesDe([HYGIENE_ROUTINES, DEFAULT_ROUTINES()]); // leurs images ont leur propre clé, rangée dans SANS_PHOTO ou AVEC_PHOTO
  const fichiers = fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => /^(?:ex-|contenu-).*\.js$/.test(f));
  const DESSIN = /^(?:\p{Extended_Pictographic}|[\u200D\uFE0F\u{1F3FB}-\u{1F3FF}])+$/u;
  for (const f of fichiers) { const code = fs.readFileSync(path.join(ROOT, 'modules', f), 'utf8').replace(/(?:^|\s)\/\/ .*$/gm, ''); let suite = []; let fin = 0; const clore = () => { for (const d of suite.filter((x) => DESSIN.test(x))) for (const t of suite) if (!DESSIN.test(t) && !(/hygiene|schedule/.test(f) && soins.has(t)) && !/\?$/.test(t) && !/^[a-z]+:[a-z_]+$/.test(t) && cleMot(t)) lire(cleMot(t), t, d); suite = []; };
    for (const m of code.matchAll(/'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|`((?:\\.|[^`\\])*)`/g)) { if (!/^\s*,\s*(?:\w+: )?$/.test(code.slice(fin, m.index))) clore(); suite.push((m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, '$1')); fin = m.index + m[0].length; } clore(); }
  assert.ok(tirees.size > 20 && avec.size > 900, `${tirees.size} images tirées au sort, ${avec.size} images avec 📷`); assert.deepEqual([...tirees].filter((cle) => !connues.has(cle)), [], 'tirées au sort dans une liste que cet essai ne lit pas');
  const ailleurs = contenu.VERBS.filter((v) => visuals.anciennesClesDuVerbe(v.id).some((cle) => avec.has(cle) || connues.has(cle))).map((v) => v.id); 
  // Le mot de ces sept-là est écrit dans une liste, mais le jeu y montre un émoji, jamais la photo de la famille (cherché par le contrôleur, 01/01/2027).
  const ECRITS = ['coupe', 'court', 'dessine', 'ferme', 'joue', 'lance', 'nage']; assert.deepEqual(ailleurs.filter((id) => !ECRITS.includes(id)).sort(), [...visuals.VERBES_ET_AUTRE_IMAGE].sort(), 'les verbes qui sont aussi le mot d’une autre image : ↺ sur le verbe ne doit pas effacer sa photo, et garder les autres serait les cacher');
  const trouvees = [...avec].filter(([, { textes }]) => sansVraiePhoto('step:essai', ...textes)); assert.deepEqual(trouvees.filter(([cle]) => !ACCEPTEES.has(cle)).map(([cle, { ou, textes }]) => `${ou} : ${cle} (${[...textes].join(', ')})`), [], 'ces images ont 📷');
  assert.deepEqual([...ACCEPTEES.keys()].filter((cle) => !trouvees.some(([x]) => x === cle)), [], 'une image acceptée n’existe plus');
});

// ==================== H. Le carnet : pas de raison proposée pour « 🤕 Auto-agression », ni quand l'enfant a peut-être mal ou est malade ====================
const LIBRE = 'Auto-agression : Kalimati ne propose pas de raison. L’enfant a peut-être mal. Choisissez vous-même, ou laissez vide :'; const MAL = 'Douleur ou maladie : Kalimati ne propose pas de raison. Choisissez vous-même, ou laissez vide :'; const PROPOSEE = 'Fonction supposée (suggérée automatiquement d’après A + C, modifiable) :'; const POSEE = 'Fonction supposée :'; const SAIS_PAS = 'Je ne sais pas'; // 01/01/2027 : toucher une raison la garde, toujours ; ce cinquième bouton la vide
const carnet = async () => { const { abcScreen } = await M('modules/ex-abc.js'); vue.replaceChildren(abcScreen({ back() {} })); await fini(); };
const puce = (debut) => { const b = vue.querySelectorAll('.abc-chip').find((x) => x.textContent.startsWith(debut)); assert.ok(b, debut); return b; }; const poser = async (...l) => { for (const x of l) await toucher(puce(x)); };
const RAISONS = ['S · ', 'E · ', 'A · ', 'T · ']; const raison = () => RAISONS.filter((r) => puce(r).classList.contains('on')).map((r) => r[0]).join('') || null; const phraseRaison = () => vue.querySelectorAll('small').map((x) => x.textContent).filter((t) => [LIBRE, MAL, PROPOSEE, POSEE].includes(t)); const saitPas = () => puce(SAIS_PAS).classList.contains('on');
const [TACHE, ARRET, COUPS, CRIS, JET] = ['📚', '🛑 Tâche', '🤕 Auto', '🗣️ Cris', '💥']; const enregistrer = async () => { await toucher(bouton(/Enregistrer l’observation/)); await voir(() => vue.querySelectorAll('.note').some((x) => /enregistrée ✅/.test(x.textContent)), 'enregistrée'); await repos(); };
const notesAbc = async () => (await db.getAllAbcLogs()).sort((a, b) => a.ts - b.ts); const ancienne = (id, behavior, fn) => ({ id, ts: Date.now() - 3600000, day: jourDe(Date.now() - 3600000), place: 'home', intervenant: 'parents', setting: [], antecedents: ['demand'], behavior, intensity: 2, durationSec: 0, consequences: ['escape_given'], fn, replacement: '', note: '' });
const modifier = async () => toucher(bouton(/Modifier/));
await essai('H', 'les six ordres de toucher : avec « 🤕 », aucune raison n’est cochée ; la phrase le dit, dans cinq écritures ; la note s’écrit sans raison', async () => {
  for (const [l, ecriture] of CINQ) for (const ordre of [[TACHE, COUPS, ARRET], [TACHE, ARRET, COUPS], [COUPS, TACHE, ARRET], [COUPS, ARRET, TACHE], [ARRET, COUPS, TACHE], [ARRET, TACHE, COUPS]]) {
    await langue(l, ecriture); await carnet(); assert.deepEqual(phraseRaison(), [POSEE]); for (const x of ordre) { await poser(x); const coups = puce(COUPS).classList.contains('on'); if (coups) assert.equal(raison(), null, `${l}, ${ordre.join(' → ')}, à ${x}`); assert.deepEqual(phraseRaison(), [coups ? LIBRE : raison() ? PROPOSEE : POSEE]); } assert.equal(raison(), null);
  }
  const EN_DARIJA = { arabe: 'ضرب النفس: كلماتي ما كيقترحش السبب. يمكن شي حاجة كتضرو. ختارو نتوما، ولا خليوها خاوية:', latin: 'Drb n-nefs : Kalimati ma kay9tare7ch s-sabab. Yemken chi 7aja katderrou. Khtarou ntouma, wla khelliwha khawya :' };
  for (const [l, ecriture] of CINQ) { await langue(l, ecriture); const lu = lisible(LIBRE, l, ecriture); if (l === 'dr') assert.equal(lu, EN_DARIJA[ecriture], 'en darija, pas en arabe classique'); } await langue('fr'); await carnet(); await poser(TACHE, COUPS, ARRET, '3 · '); await enregistrer(); assert.deepEqual((await notesAbc()).map((x) => [x.behavior, x.fn, x.antecedents, x.consequences]), [['sib', '', ['demand'], ['escape_given']]]); assert.deepEqual(phraseRaison(), [POSEE], 'la note suivante repart comme avant'); await poser(TACHE); assert.equal(raison(), 'E'); assert.deepEqual(phraseRaison(), [PROPOSEE]);
});

await essai('H', 'de « 🤕 » à un autre comportement, la proposition revient, et repart ; une raison touchée par l’adulte reste toujours, touchée une fois ou plusieurs ; « Je ne sais pas » la vide', async () => {
  await carnet(); await poser(TACHE, CRIS); assert.equal(raison(), 'E', 'comme avant pour les autres'); await poser(COUPS); assert.equal(raison(), null); await poser(JET); assert.equal(raison(), 'E', 'elle revient'); await poser(COUPS, '🎁'); assert.equal(raison(), null); await poser(CRIS); assert.equal(raison(), 'T', 'avec ce qui a été touché entre-temps');
  await poser(COUPS, 'S · '); assert.equal(raison(), 'S'); await poser(ARRET, TACHE, TACHE); assert.equal(raison(), 'S', 'la sienne ne bouge plus'); await poser(JET, COUPS); assert.equal(raison(), 'S'); await poser('S · ', 'S · '); assert.equal(raison(), 'S', 'touchée encore, elle reste'); assert.equal(saitPas(), false); await poser(SAIS_PAS); assert.equal(raison(), null, '« Je ne sais pas » la vide'); assert.equal(saitPas(), true, 'et le bouton le montre'); await poser(TACHE, TACHE); assert.equal(raison(), null, 'rien ne revient'); await poser('A · ', 'E · '); assert.equal(raison(), 'E', 'changer d’avis'); assert.equal(saitPas(), false); await poser(SAIS_PAS, SAIS_PAS); assert.equal(raison(), null); assert.equal(saitPas(), true, 'touché deux fois, il reste aussi');
  await carnet(); await poser(CRIS, 'A · ', COUPS); assert.equal(raison(), 'A', 'touchée avant « 🤕 », elle reste aussi'); await carnet(); await poser(CRIS, TACHE); assert.equal(raison(), 'E'); await poser('E · '); assert.equal(raison(), 'E', 'toucher la proposition la garde : elle est son choix'); await poser(COUPS, '🤕 Douleur', '🎁'); assert.equal(raison(), 'E', 'et rien ne la remplace');
});

await essai('H', 'une raison choisie par l’adulte n’est jamais remplacée par celle que l’application devine : double toucher nerveux, avec et sans « 🤕 » ; ancienne note confirmée ; la raison d’origine revient seulement si l’adulte n’en a touché aucune', async () => {
  const vite = async (x, ecart = 120) => { await toucher(puce(x)); F.avancerHeure(ecart); puce(x).click(); await fini(); }; // le deuxième toucher part tout de suite, sans attendre
  const ouvrirNote = async (behavior, fn) => { for (const n of await db.getAllAbcLogs()) await db.deleteAbcLog(n.id); await db.addAbcLog(ancienne('n', behavior, fn)); await carnet(); await modifier(); }; const ecrite = async () => { await enregistrer(); return (await notesAbc())[0].fn; };
  await carnet(); await poser(CRIS, TACHE); await vite('T · '); assert.equal(raison(), 'T', '« Cris », deux touchers rapides'); await poser(ARRET); assert.equal(raison(), 'T');
  await carnet(); await poser(COUPS); await vite('T · '); assert.equal(raison(), 'T', '« 🤕 », deux touchers rapides'); F.avancerHeure(120); puce('T · ').click(); await fini(); assert.equal(raison(), 'T', 'un troisième non plus'); await poser('T · '); assert.equal(raison(), 'T', 'ni plus tard'); await poser(SAIS_PAS); assert.equal(raison(), null); await poser('S · '); F.avancerHeure(120); puce('A · ').click(); await fini(); assert.equal(raison(), 'A', 'se corriger vite, sur une autre raison, compte');
  await ouvrirNote('scream', 'S'); assert.equal(raison(), 'S'); assert.equal(await ecrite(), 'S', 'sans y toucher, la raison de la note reste'); await ouvrirNote('scream', 'S'); await poser('S · '); assert.equal(raison(), 'S', 'la toucher la confirme'); await poser(SAIS_PAS); assert.equal(raison(), null, 'l’adulte peut l’enlever'); await poser(TACHE, ARRET, JET); assert.equal(raison(), null); assert.equal(await ecrite(), '');
  await ouvrirNote('scream', 'A'); await poser(COUPS, 'T · ', SAIS_PAS); assert.equal(raison(), null); await poser(CRIS); assert.equal(raison(), null, 'l’adulte a touché une raison, puis a tout laissé vide : Kalimati ne remet pas l’ancienne'); assert.equal(await ecrite(), '');
  await ouvrirNote('scream', 'A'); await poser(COUPS); assert.equal(raison(), null); await poser(CRIS); assert.equal(raison(), 'A', 'sans avoir touché une raison, l’ancienne revient'); assert.equal(await ecrite(), 'A');
  await ouvrirNote('sib', 'S'); await poser(SAIS_PAS); assert.equal(raison(), null); await poser(TACHE, TACHE, COUPS); assert.equal(raison(), null, 'enlevée d’une note « 🤕 », elle ne revient pas'); assert.equal(await ecrite(), '');
  await ouvrirNote('sib', 'S'); await poser('T · ', SAIS_PAS); assert.equal(raison(), null, 'ni après un autre choix'); assert.equal(await ecrite(), ''); await ouvrirNote('sib', 'S'); await vite('S · '); assert.equal(raison(), 'S', 'un double toucher la garde'); await vite(SAIS_PAS); assert.equal(raison(), null, 'et deux fois « Je ne sais pas » ne la remet pas');
});

await essai('H', 'les anciennes notes : « 🤕 » garde sa raison ; « Cris » corrigé en « 🤕 » la vide, et elle revient avec « Cris » ; « Annuler » rend la note intacte ; rien ne passe d’une note à l’autre', async () => {
  const ouvrirNote = async (...x) => { for (const n of await db.getAllAbcLogs()) await db.deleteAbcLog(n.id); await db.addAbcLog(ancienne(...x)); await carnet(); await modifier(); }; const fin = async () => { await enregistrer(); return (await notesAbc())[0].fn; };
  await ouvrirNote('n1', 'sib', 'E'); assert.equal(raison(), 'E'); assert.deepEqual(phraseRaison(), [LIBRE]); await poser(TACHE, '🎁'); assert.equal(raison(), 'E', 'elle ne bouge pas'); await poser(CRIS); assert.equal(raison(), 'E'); await poser(COUPS); assert.equal(raison(), 'E'); assert.equal(await fin(), 'E');
  await ouvrirNote('n2', 'sib', 'E'); await poser(SAIS_PAS); assert.equal(raison(), null, 'l’adulte peut l’enlever'); await poser(TACHE); assert.equal(raison(), null); assert.equal(await fin(), '');
  await ouvrirNote('n3', 'scream', 'T'); await poser(COUPS); assert.equal(raison(), null); await poser(ARRET); assert.equal(raison(), null); await poser(CRIS); assert.equal(raison(), 'T', 'elle revient'); await poser(JET); assert.equal(raison(), 'T'); await poser(COUPS); assert.equal(await fin(), ''); assert.equal((await notesAbc())[0].behavior, 'sib');
  await ouvrirNote('n4', 'scream', 'T'); await poser(COUPS, 'S · '); assert.equal(raison(), 'S'); await poser(CRIS); assert.equal(raison(), 'S'); assert.equal(await fin(), 'S');
  await ouvrirNote('n5', 'scream', 'T'); const avant = await notesAbc(); await poser(COUPS); await toucher(bouton(/^Annuler$/)); assert.deepEqual(await notesAbc(), avant, 'intacte'); await poser(TACHE, CRIS); assert.equal(raison(), 'E', 'la note neuve ne sait rien de l’ancienne');
  // Un brouillon mis de côté pendant « Modifier » revient tel quel.
  await carnet(); await poser(TACHE, COUPS); await modifier(); assert.equal(raison(), 'T'); await toucher(bouton(/^Annuler$/)); assert.equal(raison(), null); await poser(JET); assert.equal(raison(), 'E');
});

// 01/01/2027 : « Douleur » ou « Maladie » cochée. Avant, « Douleur », « Cris », « Réconfort » faisaient écrire « Attention » à Kalimati, et le psychologue lisait
// « Impression de la famille : Attention » pour un enfant qui avait peut-être mal.
const [DOULEUR, MALADIE, RECONFORT] = ['🤕 Douleur', '🤒', '💬']; const SEPT = [[CRIS, 'scream'], [COUPS, 'sib'], ['✋', 'aggression'], [JET, 'throw'], ['🏃', 'elope'], ['🌀', 'stereo'], ['🛑 Blocage', 'refusal']];
const ordres = (l) => (l.length < 2 ? [l] : l.flatMap((x, i) => ordres([...l.slice(0, i), ...l.slice(i + 1)]).map((suite) => [x, ...suite]))); const videCarnet = async () => { for (const n of await db.getAllAbcLogs()) await db.deleteAbcLog(n.id); };
await essai('H', 'les sept comportements, « Douleur » et « Maladie », dans tous les ordres de toucher : aucune raison proposée ; une raison déjà proposée se vide ; la note s’écrit sans raison', async () => {
  for (const mal of [DOULEUR, MALADIE]) for (const [quoi, id] of SEPT) for (const ordre of id === 'scream' ? ordres([mal, quoi, RECONFORT, TACHE]) : [[mal, quoi, RECONFORT], [quoi, RECONFORT, mal], [RECONFORT, mal, quoi]]) {
    await carnet(); const ou = ordre.join(' → ');
    for (const x of ordre) {
      await poser(x); const allume = (p) => puce(p).classList.contains('on'); const coups = allume(COUPS); const malade = allume(mal); const attendue = coups || malade ? null : allume(RECONFORT) ? 'A' : allume(TACHE) ? 'E' : null;
      assert.equal(raison(), attendue, `${ou}, à ${x}`); assert.deepEqual(phraseRaison(), [coups ? LIBRE : malade ? MAL : attendue ? PROPOSEE : POSEE], `${ou}, à ${x}`);
    }
    if (ordre[0] !== mal) continue;
    await videCarnet(); await poser('2 · '); await enregistrer(); const [note] = await notesAbc(); assert.deepEqual([note.behavior, note.fn, note.setting], [id, '', [mal === DOULEUR ? 'pain' : 'illness']], ou);
  }
  // Une case cochée par erreur, puis décochée : la proposition revient. Les deux cases ensemble : il faut enlever les deux.
  await carnet(); await poser(CRIS, RECONFORT, DOULEUR, MALADIE); assert.equal(raison(), null); await poser(DOULEUR); assert.equal(raison(), null, 'encore « Maladie »'); await poser(MALADIE); assert.equal(raison(), 'A');
  // « Fatigue », « Faim », « Bruit » et « Changement » : comme avant.
  for (const x of ['😴', '🍽️', '🔊', '🔄']) { await carnet(); await poser(x, CRIS, RECONFORT); assert.equal(raison(), 'A', x); assert.deepEqual(phraseRaison(), [PROPOSEE]); }
});

await essai('H', '« Douleur » et « Maladie » : la phrase dit pourquoi rien n’est coché, dans cinq écritures', async () => {
  const EN_DARIJA = { arabe: 'شي حاجة كتضرو ولا هو مريض: كلماتي ما كيقترحش السبب. ختارو نتوما، ولا خليوها خاوية:', latin: 'Chi 7aja katderrou wla houwa mrid : Kalimati ma kay9tare7ch s-sabab. Khtarou ntouma, wla khelliwha khawya :' };
  for (const [l, ecriture] of CINQ) { await langue(l, ecriture); const lu = lisible(MAL, l, ecriture); if (l === 'dr') assert.equal(lu, EN_DARIJA[ecriture]); await carnet(); await poser(DOULEUR, CRIS); assert.deepEqual(phraseRaison(), [MAL], l); } await langue('fr');
});

await essai('H', 'une raison touchée par l’adulte reste, avec « Douleur » comme sans ; pour les sept comportements, la toucher encore la garde, « Je ne sais pas » la vide, et Kalimati n’en remet pas', async () => {
  for (const [quoi, id] of SEPT) {
    await videCarnet(); await carnet(); await poser(quoi, 'T · ', DOULEUR, RECONFORT); assert.equal(raison(), 'T', `${id} : touchée avant la case`); await poser('2 · '); await enregistrer(); assert.equal((await notesAbc())[0].fn, 'T');
    await videCarnet(); await carnet(); await poser(MALADIE, quoi, RECONFORT, 'S · '); assert.equal(raison(), 'S', `${id} : touchée après la case`); await poser('S · '); assert.equal(raison(), 'S'); await poser(SAIS_PAS); assert.equal(raison(), null); await poser(MALADIE, TACHE); assert.equal(raison(), null, 'laissée vide par l’adulte');
    await videCarnet(); await carnet(); await poser(quoi, RECONFORT, 'A · '); assert.equal(raison(), 'A', `${id} : toucher la raison proposée la garde`); await poser(TACHE, '🎁', '🎁'); assert.equal(raison(), 'A'); await poser('2 · '); await enregistrer(); assert.equal((await notesAbc())[0].fn, 'A', 'et elle s’écrit');
    await videCarnet(); await carnet(); await poser(quoi, RECONFORT, SAIS_PAS); assert.equal(raison(), null, `${id} : « Je ne sais pas » vide la proposition`); await poser(TACHE, ARRET, '🎁', '🎁', '😴'); assert.equal(raison(), null, 'rien ne la remet'); await poser('2 · '); await enregistrer(); assert.equal((await notesAbc())[0].fn, '');
    await carnet(); await poser(quoi, RECONFORT); await toucher(puce('E · ')); F.avancerHeure(120); puce('E · ').click(); await fini(); assert.equal(raison(), 'E', `${id} : double toucher nerveux`);
  }
  // La note gardée sans raison, rouverte pour corriger autre chose : elle reste vide.
  await videCarnet(); await carnet(); await poser(CRIS, RECONFORT, SAIS_PAS, '2 · '); await enregistrer(); assert.equal(saitPas(), false, 'la note suivante repart de rien'); await modifier(); assert.equal(raison(), null); await poser('3 · ', TACHE); assert.equal(raison(), null, 'laissée vide, elle le reste'); await enregistrer(); assert.deepEqual((await notesAbc()).map((x) => [x.fn, x.intensity]), [['', 3]]);
});

await essai('H', '« Modifier » une ancienne note : sa raison reste, même avec « Douleur » déjà cochée ; cocher la douleur à ce moment-là la vide, la décocher la rend ; « Annuler » rend la note intacte', async () => {
  const ouvrirNote = async (behavior, fn, setting = []) => { await videCarnet(); await db.addAbcLog({ ...ancienne('n', behavior, fn), setting }); await carnet(); await modifier(); }; const ecrite = async () => { await enregistrer(); return (await notesAbc())[0].fn; };
  for (const [, id] of SEPT) for (const [mal, cle] of [[DOULEUR, 'pain'], [MALADIE, 'illness']]) {
    await ouvrirNote(id, 'A', [cle]); assert.equal(raison(), 'A', `${id}, ${cle} déjà cochée`); assert.deepEqual(phraseRaison(), [id === 'sib' ? LIBRE : MAL]); await poser(TACHE, mal); assert.equal(raison(), 'A'); await poser(mal); assert.equal(raison(), 'A', 'remise comme elle était'); assert.equal(await ecrite(), 'A');
    await ouvrirNote(id, 'A'); await poser(mal); assert.equal(raison(), null, `${id}, ${cle} cochée maintenant`); await poser(TACHE, TACHE); assert.equal(raison(), null); await poser(mal); assert.equal(raison(), 'A', 'décochée, la raison de la note revient'); await poser(mal); assert.equal(await ecrite(), '');
  }
  await ouvrirNote('scream', 'A', ['pain']); await poser(MALADIE); assert.equal(raison(), null, '« Maladie » ajoutée à « Douleur »'); await poser(MALADIE); assert.equal(raison(), 'A'); await poser(SAIS_PAS); assert.equal(raison(), null, 'l’adulte peut l’enlever'); await poser(DOULEUR, DOULEUR); assert.equal(raison(), null); assert.equal(await ecrite(), '');
  await ouvrirNote('scream', 'A'); await poser(DOULEUR, 'T · '); assert.equal(raison(), 'T', 'sa nouvelle raison'); await poser(DOULEUR); assert.equal(raison(), 'T'); await poser(DOULEUR, SAIS_PAS); assert.equal(raison(), null); await poser(DOULEUR); assert.equal(raison(), null, 'vidée par l’adulte : l’ancienne ne revient pas');
  await ouvrirNote('scream', 'A'); const avant = await notesAbc(); await poser(DOULEUR); await toucher(bouton(/^Annuler$/)); assert.deepEqual(await notesAbc(), avant, 'intacte');
});

await essai('H', 'ce que l’adulte a enlevé ne revient pas : ni sous « Modifier », dans aucun ordre, ni d’un brouillon mis de côté, ni dans une note rouverte ; et la note suivante n’en sait rien', async () => {
  const ouvrirNote = async (behavior, fn, champs = {}) => { await videCarnet(); const note = { ...ancienne('n', behavior, fn), ...champs }; if (champs.setting === null) delete note.setting; await db.addAbcLog(note); await carnet(); await modifier(); };
  const ecrite = async () => { await enregistrer(); return (await notesAbc())[0].fn; };
  // La raison d'origine, « A », enlevée ou changée par l'adulte à un moment, puis la case remise comme avant.
  for (const [mettre, retirer] of [[DOULEUR, DOULEUR], [MALADIE, MALADIE], [COUPS, CRIS]]) for (const suite of [[SAIS_PAS, mettre, 'T · ', SAIS_PAS, retirer], ['T · ', mettre, SAIS_PAS, retirer], [mettre, 'A · ', SAIS_PAS, retirer], [SAIS_PAS, mettre, retirer], [mettre, 'T · ', retirer, SAIS_PAS], ['T · ', SAIS_PAS, mettre, retirer], [mettre, SAIS_PAS, retirer]]) {
    await ouvrirNote('scream', 'A'); await poser(...suite); assert.equal(raison(), null, suite.join(' → ')); await poser(TACHE, TACHE); assert.equal(raison(), null, suite.join(' → ')); assert.equal(await ecrite(), '');
  }
  // Un brouillon où l'adulte a enlevé la raison, mis de côté pendant « Modifier » : elle reste enlevée.
  await ouvrirNote('scream', 'A'); await toucher(bouton(/^Annuler$/)); await poser(CRIS, TACHE, SAIS_PAS); assert.equal(raison(), null); await modifier(); assert.equal(raison(), 'A'); assert.equal(saitPas(), false, 'l’ancienne note ne sait rien du brouillon'); await toucher(bouton(/^Annuler$/)); assert.equal(raison(), null); assert.equal(saitPas(), true, 'le brouillon revient tel quel'); await poser(ARRET); assert.equal(raison(), null, 'brouillon rendu : toujours enlevée');
  // Écrite sans raison parce que « Douleur » ou « 🤕 » était cochée, puis rouverte : la case enlevée, Kalimati n'en met pas une à la place.
  for (const [behavior, setting, geste] of [['scream', ['pain'], DOULEUR], ['throw', ['illness'], MALADIE], ['sib', [], CRIS]]) { await ouvrirNote(behavior, '', { setting }); assert.equal(raison(), null); await poser(geste); assert.equal(raison(), null, `${behavior} rouverte`); await poser(TACHE, TACHE, ARRET); assert.equal(raison(), null); assert.equal(await ecrite(), ''); }
  // Une très vieille note, sans le champ du contexte : elle s'ouvre, sa raison reste.
  await ouvrirNote('scream', 'S', { setting: null }); assert.equal(raison(), 'S'); await poser(DOULEUR); assert.equal(raison(), null); await poser(DOULEUR); assert.equal(raison(), 'S'); assert.equal(await ecrite(), 'S'); await ouvrirNote('scream', '', { setting: null }); assert.equal(raison(), null);
  // La note suivante repart de rien : une raison choisie ou enlevée dans celle d'avant ne la touche pas.
  for (const avant of [['T · '], ['E · '], [SAIS_PAS]]) { await videCarnet(); await carnet(); await poser(CRIS, TACHE, ...avant, '2 · '); await enregistrer(); await poser(JET, RECONFORT); assert.equal(raison(), 'A', `après ${avant}`); }
  // Le double toucher nerveux, jusqu'à 0,6 seconde : sur une raison, et sur une case (« Douleur » cochée puis décochée ferait revenir la proposition).
  for (const ecart of [120, 400, 590]) { await carnet(); await poser(CRIS, RECONFORT); await toucher(puce('S · ')); F.avancerHeure(ecart); puce('S · ').click(); await fini(); assert.equal(raison(), 'S', `${ecart}`); await carnet(); await poser(CRIS, RECONFORT); await toucher(puce(DOULEUR)); F.avancerHeure(ecart); puce(DOULEUR).click(); await fini(); assert.equal(raison(), null, `case, ${ecart}`); assert.ok(puce(DOULEUR).classList.contains('on')); await poser(DOULEUR); assert.equal(raison(), 'A', 'plus tard, elle se décoche'); await poser(DOULEUR, MALADIE); assert.ok(puce(MALADIE).classList.contains('on')); }
  // Une note gardée sans raison, et sans rien qui oriente, rouverte puis complétée : toujours vide. « Modifier » touché une deuxième fois n'efface pas le brouillon.
  await ouvrirNote('scream', '', { antecedents: [], consequences: [] }); await poser(ARRET); assert.equal(raison(), null); assert.equal(await ecrite(), '');
  await ouvrirNote('scream', 'A'); await toucher(bouton(/^Annuler$/)); await poser(JET, TACHE); await modifier(); await modifier(); assert.equal(raison(), 'A'); await toucher(bouton(/^Annuler$/)); assert.ok(puce(JET).classList.contains('on')); assert.equal(raison(), 'E');
});

await essai('H', 'la phrase au-dessus des raisons dit vrai dans chaque état : « suggérée automatiquement » seulement quand Kalimati propose ; le bouton et la phrase courte se lisent dans cinq écritures', async () => {
  const ouvrirNote = async (behavior, fn, setting = []) => { await videCarnet(); await db.addAbcLog({ ...ancienne('n', behavior, fn), setting }); await carnet(); await modifier(); };
  const dit = (attendue, quoi) => assert.deepEqual(phraseRaison(), [attendue], quoi);
  await carnet(); dit(POSEE, 'rien de touché : rien n’est encore suggéré'); await poser(CRIS, '🧘'); assert.equal(raison(), null); dit(POSEE, 'rien qui oriente'); await poser(TACHE); assert.equal(raison(), 'E'); dit(PROPOSEE, 'Kalimati propose'); await poser(TACHE); dit(POSEE, 'la proposition est repartie'); await poser(TACHE); await poser('E · '); dit(POSEE, 'l’adulte confirme : la raison est la sienne'); await poser(SAIS_PAS); dit(POSEE, 'vidée par l’adulte : rien n’est suggéré'); await poser(ARRET, JET); dit(POSEE);
  await poser(DOULEUR); dit(MAL, 'la douleur d’abord'); await poser(COUPS); dit(LIBRE); await poser('S · '); dit(LIBRE); await poser(DOULEUR, CRIS); dit(POSEE); assert.equal(raison(), 'S');
  await ouvrirNote('scream', 'A'); dit(POSEE, 'une ancienne raison : Kalimati ne sait plus qui l’a mise'); await poser(TACHE); dit(POSEE); await ouvrirNote('scream', ''); dit(POSEE, 'gardée sans raison'); assert.equal(saitPas(), false, 'et le bouton ne dit pas que l’adulte l’a touché'); await toucher(bouton(/^Annuler$/)); await poser(CRIS, TACHE); dit(PROPOSEE, 'la note neuve, elle, a une proposition');
  // « Laissez vide » (n° 636 et 639) reste vrai sans ce bouton : ne rien toucher écrit une note sans raison, comme lui.
  for (const geste of [[], [SAIS_PAS]]) { await videCarnet(); await carnet(); await poser(DOULEUR, CRIS, RECONFORT, '2 · ', ...geste); await enregistrer(); assert.equal((await notesAbc())[0].fn, '', geste.join() || 'rien touché'); }
  const EN_DARIJA = { arabe: ['معرفتوش', 'السبب المحتمل:'], latin: ['Ma3reftouch', 'S-sabab l-mo7tamal :'] }; // le mot déjà accepté par Aziz, avec sa voix (test-voix-du-lexique.mjs)
  for (const [l, ecriture] of CINQ) { await langue(l, ecriture); const lus = [SAIS_PAS, POSEE].map((x) => lisible(x, l, ecriture)); if (l === 'dr') assert.deepEqual(lus, EN_DARIJA[ecriture]); await carnet(); assert.equal(puce(SAIS_PAS).parentElement.querySelectorAll('button').length, 5); assert.equal(puce(SAIS_PAS).parentElement.querySelectorAll('button').at(-1), puce(SAIS_PAS), 'le cinquième'); } await langue('fr');
});

await essai('H', 'ce que lit le professionnel : avec « Douleur » ou « Maladie », aucune « Impression de la famille », sauf une raison touchée par l’adulte', async () => {
  const { detailPsy } = await M('modules/fiche-detail.js'); const { comportementsTab } = await M('modules/cabinet-psy.js'); const { abcSummaryCard } = await M('modules/ex-abc.js');
  const lu = async () => { const logs = await db.getAllAbcLogs(); const detail = detailPsy({ abcLogs: logs, day: jourDe(Date.now()) }); const page = h('div', {}, comportementsTab({ record: () => ({ id: 'r' }), card: { abc: { detail: { ...detail, compare: { abc: false, carnet: false } } }, brief: null }, garderPro: async () => {} })); return { texte: page.textContent, domine: abcSummaryCard(logs, () => {}).querySelectorAll('.kpi').at(-1).querySelector('strong').textContent, famille: detail.comportements.map((c) => c.famille) }; };
  for (const mal of [DOULEUR, MALADIE]) {
    await videCarnet(); await carnet(); await poser(mal, CRIS, RECONFORT, '2 · '); await enregistrer(); let vu = await lu(); assert.deepEqual(vu.famille, [{}]); assert.doesNotMatch(vu.texte, /Impression de la famille/); assert.match(vu.texte, mal === DOULEUR ? /Douleur/ : /Maladie/, 'la case, elle, se lit'); assert.equal(vu.domine, '—');
    await videCarnet(); await carnet(); await poser(mal, CRIS, RECONFORT, 'A · ', '2 · '); await enregistrer(); vu = await lu(); assert.deepEqual(vu.famille, [{ A: 1 }]); assert.match(vu.texte, /Impression de la familleAttention/);
  }
});

await essai('H', 'Progrès : « fonction dom. » ne donne pas une raison quand les notes sans raison sont les plus nombreuses', async () => {
  const { abcSummaryCard } = await M('modules/ex-abc.js'); const lire = (l) => { const k = abcSummaryCard(l.map(([b, f], i) => ancienne(`s${i}`, b, f)), () => {}).querySelectorAll('.kpi').at(-1); return [k.querySelector('strong').textContent, k.querySelector('span').textContent]; }; const coups = Array.from({ length: 5 }, () => ['sib', '']);
  assert.deepEqual(lire([...coups, ['scream', 'T']]), ['—', 'fonction dom.']); assert.deepEqual(lire([...coups, ...Array.from({ length: 6 }, () => ['scream', 'T'])]), ['T', 'Tangible']); assert.deepEqual(lire([...coups, ...Array.from({ length: 5 }, () => ['scream', 'T'])]), ['T', 'Tangible'], 'à égalité, la raison se dit'); assert.deepEqual(lire([['scream', 'E'], ['throw', 'E'], ['sib', '']]), ['E', 'Échappement']); assert.deepEqual(lire([]), ['—', 'fonction dom.']);
});

// ==================== I. Les boutons des toilettes : sans étoile ====================
await essai('I', 'aucune étoile sur les trois écrans des toilettes, dans toutes les langues, ni devant « Mes demandes » dans la liste de l’enfant ; les boutons disent toujours la même chose', async () => {
  const TEXTES = { 'X.1': 'Demande spontanée observée (sans le téléphone)', 'X.3': 'Demande spontanée', 'X.4': 'Aux toilettes sans rappel' };
  for (const [l, ecriture] of LANGUES) for (const parent of [true]) for (const [id, texte] of Object.entries(TEXTES)) { // 02/01/2027 : l'adulte seul les ouvre
    await langue(l, ecriture); await ouvrir(id, { parent }); const t = [...morceaux(vue), ...morceaux(vue).map((x) => E.texteEcran(x))].join(' '); assert.doesNotMatch(t, /[🌟⭐★☆]/u, `${id} en ${l}, cadenas ${parent ? 'ouvert' : 'fermé'}`); const b = vue.querySelectorAll('button').find((x) => x.textContent === texte); assert.ok(b, `${id} en ${l} : « ${texte} »`); lisible(texte, l, ecriture);
  }
  for (const [l, ecriture] of LANGUES) { await langue(l, ecriture); for (const parent of [false, true]) { await journee({ parent }); const groupe = vue.querySelectorAll('.more-day section').find((s) => s.querySelector('h3').textContent.includes('🚽')); assert.ok(groupe, l); assert.deepEqual(groupe.querySelectorAll('.ico').map((x) => x.textContent), parent ? ['⏰', '🧻', '🚽'] : ['🧻'], `${l} : les deux carnets sont pour l’adulte`); } }
});

nav.leave();
assert.deepEqual(rejets.map(String), [], 'aucune erreur cachée');
assert.ok(F.heureAvancee() < 16 * 3600000, `l'heure d'essai a avancé de ${(F.heureAvancee() / 3600000).toFixed(1)} h : au-delà de 16 h, un essai finirait le lendemain`);
console.log(`BONS ${bons} RATES ${rates.length}`);
process.exit(rates.length ? 1 : 0);
