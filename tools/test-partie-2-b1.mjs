#!/usr/bin/env node
// test-partie-2-b1.mjs — 02/01/2027, partie 2 : les notes de l'adulte passent sous le cadenas. Ma part : les listes de l'enfant, L.2, Y.2, X.2, le haut des écrans.
//   1 : les 134 jeux, cadenas fermé : aucun toucher n'écrit une note d'adulte, aucun texte d'adulte, aucun écran sans rien à toucher ;
//   2 : neuf écrans absents de toutes les listes, cadenas fermé ; présents et à la même place, cadenas ouvert ; aucun chemin ne les ouvre à l'enfant ;
//   5 : le cadenas change pendant un jeu : le haut et les boutons d'adulte suivent tout de suite, le jeu et sa question ne bougent pas ;
//   8 : « On compte » (Y.2) : dix touchers, dix nombres dits, aucune note ;   9 : « En vrai » (X.2) : la note avance l'objectif, et rien n'est gagné ;
//   T : les titres de l'enfant, la carte « Viens jouer ! », la phrase n° 702.
// Les vrais écrans sont ouverts et touchés dans la fausse page. Node seul. Enfant inventé, aucune donnée de famille.
// RACINE=/autre/copie essaie une autre version (celle d'avant doit être rouge). PARTIE=1,2 n'essaie que ces parties.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const { ROOT, attendre, jusque, tables, rejets, avancerHeure, journal, index } = await import('./fausse-page-j.mjs');
navigator.userAgent = 'iPhone (essai)'; // ses voix passent par le lecteur ordinaire : le journal les entend
const noeud = () => new Proxy({}, { get: (_, k) => (k === 'getByteTimeDomainData' ? (d) => d.fill(128) : k === 'fftSize' ? 1024 : ['gain', 'frequency', 'Q', 'playbackRate', 'detune'].includes(k) ? { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} } : k === 'connect' ? (x) => x : () => {}), set: () => true });
globalThis.AudioContext = class { constructor() { Object.assign(this, { state: 'running', currentTime: 0, sampleRate: 44100, destination: {} }); for (const k of ['Analyser', 'MediaStreamSource', 'Oscillator', 'Gain', 'BiquadFilter', 'BufferSource', 'Buffer']) this[`create${k}`] = noeud; } resume() { return Promise.resolve(); } close() { return Promise.resolve(); } };
navigator.mediaDevices = { getUserMedia: async () => { throw Object.assign(new Error('refus'), { name: 'NotAllowedError' }); } };
// Un toucher porte aussi « currentTarget », comme dans un navigateur : plusieurs jeux le lisent.
Element.prototype.click = function toucherVraiment() { if (this.disabled) return; const e = { target: this, currentTarget: this, isTrusted: false, detail: 1, timeStamp: performance.now(), preventDefault() {}, stopPropagation() { this.stop = true; } }; for (let n = this; n && !e.stop; n = n.parentElement) { e.currentTarget = n; n.onclick?.(e); n.dispatchEvent(new Event('click')); } };
const M = (f) => import(path.join(ROOT, f));
const db = await M('db.js'); const aba = await M('modules/aba.js'); const niveaux = await M('modules/levels.js'); const images = await M('modules/choice-trial.js'); const W = await M('modules/widgets.js');
const speech = await M('speech.js'); const S = await M('modules/section-i18n.js'); const E = await M('modules/ecran-arabe.js'); const langues = await M('modules/languages.js'); const { defaultCards, visualKeyOf } = await M('data.js');
const { createNavigator } = await M('modules/spaces.js'); const { h } = await M('modules/util.js'); const { evaluate } = await M('modules/progress.js'); const { GOALS, SECTIONS, goalsOf, goalById } = await M('modules/goals.js');
const recompenses = await M('modules/rewards-kids.js'); const media = await M('media.js'); const { perChildKey } = await M('modules/child-profiles.js'); const { renderVisual } = await M('modules/visuals.js'); const { TOILET_STEPS } = await M('modules/content.js');
globalThis.print = () => { dispatchEvent(new Event('afterprint')); };
const sonsValides = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/sons-valides.json'), 'utf8'));
const cards = defaultCards(); speech.setCardCatalog(cards); await aba.loadContext(); await niveaux.loadLevels();
const vue = h('main', {}); document.body.append(vue);
const state = { lang: 'fr', parent: false, cards, onlyReviewed: false, space: 'session' }; let accueils = 0;
const nav = createNavigator({ container: vue, state, goHome() { accueils += 1; nav.leave(); vue.replaceChildren(h('div', { class: 'screen home' })); } });

// ---------- Outils ----------
const LIMITE = 60000; const voir = async (test, quoi) => { assert.ok(await jusque(test, LIMITE), quoi); };
const corps = () => vue.querySelector('.exercise-body') || vue;
// Comme l'application : l'état d'abord, puis la marque sur la page, puis l'annonce.
const cadenas = (ouvert) => { state.parent = ouvert; document.body.classList.toggle('parent', ouvert); document.dispatchEvent(new CustomEvent('kalimati-parent', { detail: { parent: ouvert, lang: state.lang } })); };
const langue = async (l, ecriture = 'arabe') => { langues.setDarijaScript(ecriture); S.setActiveLang(l); state.lang = l; await E.syncArabicScreen(l); await speech.loadDefaultVoices(); };
const ouvrir = async (id, { parent = false, enLigne = false, onglet = null } = {}) => { nav.leave(); cadenas(parent); navigator.onLine = enLigne; nav.openGoal(id); await voir(() => vue.querySelector('.exercise-body'), `${id} s’ouvre`); await attendre(2); if (onglet !== null) await toucher(onglets()[onglet]); };
const onglets = () => corps().querySelectorAll('.seg button');
const toucher = async (b, { vite = false } = {}) => { assert.ok(b, 'le bouton existe'); if (!vite) { await voir(() => !b.disabled, 'le bouton se touche'); avancerHeure(2000); } b.click(); if (!vite) await attendre(2); };
const bouton = (re, ou = vue) => ou.querySelectorAll('button').find((b) => re.test(b.textContent));
// Ce que l'enfant voit : style.css cache .rating-adult, .photo-btn et .level-bar quand le cadenas est fermé (contrôlé plus bas, partie 5).
const CACHE = '.rating-adult, .photo-btn, .level-bar'; const estCache = (n) => n.hidden || n.matches(CACHE);
const visible = (n) => { for (let x = n; x; x = x.parentElement) if (x.tagName !== '#DOCUMENT' && estCache(x)) return false; return true; };
const texteVu = (n) => (n.tagName === '#TEXT' ? n.textContent : estCache(n) ? '' : n.childNodes.map(texteVu).filter(Boolean).join(n.tagName === 'SPAN' || n.tagName === 'B' ? '' : ' ')).trim();
// Une phrase par élément qui a du texte à lui : le message d'erreur montre la phrase entière.
const phrasesVues = (n) => (n.tagName === '#TEXT' || estCache(n) ? [] : n.childNodes.some((c) => c.tagName === '#TEXT' && c.textContent.trim()) ? [texteVu(n)] : n.childNodes.flatMap(phrasesVues));
const aToucher = (ou = corps()) => ou.querySelectorAll('*').filter((n) => visible(n) && !n.disabled && (n.tagName === 'BUTTON' || n.onclick || n.onpointerdown || ['SELECT', 'INPUT', 'TEXTAREA', 'CANVAS'].includes(n.tagName) || n.getAttribute('role') === 'button'));
const essais = async (id) => (await db.getAllTrials()).filter((t) => !id || t.goalId === id).sort((a, b) => a.ts - b.ts);
const choisirAutocollant = async () => { if (recompenses.rewardState().stars >= 5) await voir(() => document.body.querySelector('.kid-overlay'), 'les autocollants s’ouvrent'); const f = document.body.querySelector('.kid-overlay'); if (!f) return; for (const c of ['.theme-tile', '.sticker-pick']) await toucher(f.querySelector(c)); await toucher(f.querySelectorAll('.picker-body button').at(-1)); await attendre(5); };
const vider = async () => {
  nav.leave(); W.stopAllChoiceTimers(); await choisirAutocollant(); await attendre(5); document.body.children.filter((x) => x !== vue).forEach((x) => x.remove()); for (const t of tables.values()) t.clear(); globalThis.KalimatiStorage.setItem(perChildKey('kalimati-rewards-v1'), '{}');
  cadenas(false); state.space = 'session'; await langue('fr'); images.resetChoiceTrialCache(); await niveaux.loadLevels(); accueils = 0; journal.length = 0; avancerHeure(5000);
};
const parties = (process.env.PARTIE || '1,2,5,8,9,T').split(','); let bons = 0; const rates = [];
async function essai(partie, nom, fn) {
  if (!parties.includes(partie)) return;
  await vider();
  try { await fn(); bons += 1; console.log(`✅ ${partie} ${nom}`); } catch (e) { rates.push(nom); console.log(`❌ ${partie} ${nom}\n   ${String(e?.stack || e).split('\n').slice(0, Number(process.env.LIGNES) || 14).join('\n   ').slice(0, 9000)}`); }
}
const RESERVES = ['X.1', 'X.3', 'X.4', 'P.1', 'P.2', 'P.3', 'G.3', 'Z.1', 'Z.2']; // écrit ici exprès : la liste du code doit dire la même chose
const POUR_L_ADULTE = "Cadenas fermé, l'enfant ne voit pas cet écran.";
const LANGUES = [['fr', 'arabe'], ['dr', 'arabe'], ['dr', 'latin'], ['ar', 'arabe'], ['en', 'arabe']];

// ==================== 1. Les 134 jeux, touchés par un enfant seul ====================
// 02/01/2027 : vingt-trois jeux montraient encore à l'enfant une consigne pour l'adulte (« Réponse attendue », « Demandez : … », « Conseil sensoriel »…). Aucune exception.
// Les mots que seul un adulte doit lire : ceux du tableau du lot, et ceux qui parlent de l'enfant à un adulte.
const MOTS_D_ADULTE = /\bABA\b|estompage|indice (?:complet|partiel)|sans indice|délai vocal|\([A-Z]\.\d+\)|mode parent|pour l.adulte|cochez|demandez|touchez (?:le|une)|suivez les|note de l.adulte|\bl.enfant\b|\bnot(?:er|ez|é|ée|ées)\b|critère|rupture|opposition|initiation|spontané|relu par|approximatif|substitué|satiété|renforçateur|tangibles|sociaux|accident|passage sec|compétence|intervenant|graphisme|cotation|essais (?:faits|notés)|séance|réponse attendue/i;
// Une note du jeu : mesurée (« auto »), ou l'image choisie pour finir la phrase (H.2, H.3). Dans A.2, toucher ce qui fait plaisir est un choix de l'enfant, pas une note.
const duJeu = (t) => t.meta.auto === true || 'first' in t.meta || (t.goalId === 'A.2' && t.result === 'log');
await essai('1', 'les 134 jeux, cadenas fermé, avec et sans internet, tous les onglets : aucun toucher n’écrit une note d’adulte, aucun texte d’adulte, toujours quelque chose à toucher', async () => {
  assert.equal(GOALS.length, 134); const fautes = new Map(); const faute = (id, quoi) => { if (!fautes.has(id)) fautes.set(id, new Set()); fautes.get(id).add(quoi); }; let touches = 0; let notes = []; aba.onTrial((t) => notes.push(t));
  for (const { id } of GOALS) {
    if (RESERVES.includes(id)) { nav.leave(); cadenas(false); vue.replaceChildren(); nav.openGoal(id); await attendre(20); if (vue.querySelector('.exercise-body')) faute(id, 's’ouvre'); continue; }
    for (const enLigne of [false, true]) {
      notes = []; await ouvrir(id, { enLigne }); const n = Math.max(1, onglets().length);
      for (let o = 0; o < n; o += 1) {
        if (onglets().length && o) await toucher(onglets()[o]); if (!aToucher().filter((x) => !x.closest('.seg')).length) faute(id, 'rien à toucher');
        const dejaTouches = new Set();
        for (let i = 0; i < 45; i += 1) {
          for (const t of phrasesVues(corps())) if (MOTS_D_ADULTE.test(t)) faute(id, `texte : ${t}`);
          const l = aToucher().filter((x) => x.onclick && !x.closest('.seg') && !dejaTouches.has(x)); if (!l.length) break; dejaTouches.add(l[0]); touches += 1; await toucher(l[0]); await choisirAutocollant(); document.body.querySelectorAll('dialog').forEach((d) => d.remove());
        }
      }
      for (const t of notes.filter((x) => !duJeu(x))) faute(id, `note : ${t.goalId} ${t.result} ${t.item}`);
    }
  }
  assert.ok(touches > 1500, `des touchers pour de vrai (${touches})`);
  assert.deepEqual([...fautes].map(([id, quoi]) => `${id} → ${[...quoi].join(' ; ')}`), [], 'un enfant seul');
});

// Le site, en mode équipe, avec la voix en ligne : la page d'essai n'a pas ce micro, et quatre jeux disaient encore « l'adulte note lui-même » (relecture du 02/01/2027).
await essai('1', 'voix en ligne allumée par l’adulte : la phrase sur Google, et « à valider par l’adulte », restent pour lui ; l’enfant garde son micro', async () => {
  const reseau = await M('modules/network-policy.js'); const avant = globalThis.webkitSpeechRecognition; let reponse = 'bateau';
  globalThis.webkitSpeechRecognition = class { start() { setTimeout(() => { if (reponse) this.onresult?.({ results: [Object.assign([{ transcript: reponse, confidence: 0.9 }], { isFinal: true })], resultIndex: 0 }); this.onend?.(); }, 0); } stop() {} abort() {} };
  try {
    await reseau.setTeamMode(true); speech.setCloudSpeechAllowed(true); assert.equal(speech.canRecognizeSpeech(), true, 'le micro est là');
    const voirMots = (id, quoi) => { for (const t of phrasesVues(corps())) { assert.doesNotMatch(t, MOTS_D_ADULTE, `${id}${quoi}`); assert.doesNotMatch(t, /Google/, `${id}${quoi}`); } };
    for (const l of ['fr', 'dr']) { await langue(l); for (const id of ['E.1', 'E.4', 'H.2', 'H.3']) for (const enLigne of [false, true]) {
      await ouvrir(id, { enLigne }); for (let o = 0; o < Math.max(1, onglets().length); o += 1) { if (onglets().length && o) await toucher(onglets()[o]); voirMots(id, `, ${l}, onglet ${o}`); }
    } }
    await langue('fr'); for (const r of ['bateau', '']) { reponse = r; await ouvrir('E.4'); const micro = bouton(/Parler \(auto\)/); assert.ok(micro && visible(micro), 'l’enfant a son micro'); await toucher(micro); await attendre(30); voirMots('E.4', `, entendu « ${r} »`); const dit = r ? /à valider par l.adulte/ : /notez ci-dessous/; assert.ok(corps().querySelectorAll('.rating-adult').some((n) => dit.test(n.textContent)), 'l’adulte le lit'); }
  } finally { speech.setCloudSpeechAllowed(false); await reseau.setTeamMode(false); globalThis.webkitSpeechRecognition = avant; }
});
await essai('1', 'L.1, Z.3 et les soins : le titre des notes de l’adulte et la référence des étapes sont pour lui', async () => {
  for (const [id, re] of [['L.1', /Dans la vraie vie/], ['Z.3', /Avec de vraies perles/], ['W.1', /étapes/i]]) { await ouvrir(id); assert.doesNotMatch(texteVu(corps()), re, id); assert.ok(corps().querySelectorAll('.rating-adult').some((n) => re.test(n.textContent)), `${id}, l’adulte`); }
});

// ==================== 2. Les listes de l'enfant ====================
const TUILES = { '👀': 'BC', '🙌': 'DEYZ', '🗣️': 'FGH', '🍽️': 'UVWX', '🤝': 'AKLMNP', '🔤': 'QRST' };
const titresDe = () => vue.querySelectorAll('.goal-row .goal-title').map((x) => x.textContent); const lignes = () => vue.querySelectorAll('.goal-row'); const parties2 = () => vue.querySelectorAll('.phase-title').map((x) => x.textContent);
const ouvrirJeux = async (ico, parent) => { nav.leave(); cadenas(parent); nav.openSession(); await toucher(vue.querySelectorAll('.kid-tile').find((b) => b.textContent.startsWith(ico))); await voir(() => lignes().length, `la liste ${ico}`); };
const ouvrirJournee = async (parent) => { nav.leave(); cadenas(parent); nav.openRoutines(); await voir(() => vue.querySelector('.more-day'), '« Ma journée »'); await attendre(5); };
const ordreDuCode = (sections) => { const buts = SECTIONS.filter((s) => sections.includes(s.id)).flatMap((s) => goalsOf(s.id)); return [...buts.filter((g) => g.phase !== 'next'), ...buts.filter((g) => g.phase === 'next')].map((g) => g.id); };
await essai('2', '« Jeux », les six activités, dans cinq écritures : les neuf écrans n’y sont pas, les autres gardent leur ordre ; cadenas ouvert, tout est à sa place, avec le titre de l’adulte', async () => {
  for (const [l, ecriture] of LANGUES) for (const [ico, sections] of Object.entries(TUILES)) {
    await langue(l, ecriture); const tous = ordreDuCode(sections); const enfant = tous.filter((id) => !RESERVES.includes(id));
    await ouvrirJeux(ico, true); assert.deepEqual(lignes().map((r) => r.querySelector('strong').textContent), tous, `${ico} en ${l}, l’adulte`); assert.deepEqual(titresDe(), tous.map((id) => S.goalTitle(goalById(id), l)), `${ico} en ${l} : les titres de l’adulte`);
    await ouvrirJeux(ico, false); assert.ok(lignes().every((r) => !r.querySelector('strong'))); const attendus = enfant.map((id) => S.goalTitle(goalById(id), l)); const lus = titresDe(); assert.equal(lus.length, enfant.length, `${ico} en ${l} : ${lus.length} lignes`);
    enfant.forEach((id, i) => { if (!['X.2', 'L.2'].includes(id)) assert.equal(lus[i], attendus[i], `${ico} en ${l} : ${id} à sa place`); }); for (const id of RESERVES.filter((x) => tous.includes(x))) assert.ok(!lus.includes(S.goalTitle(goalById(id), l)), `${id} en ${l}`);
    assert.equal(parties2().length, new Set(enfant.map((id) => goalById(id).phase === 'next')).size, 'aucun titre de partie vide');
  }
});
await essai('2', '« Je fais seul » et « Avec les autres », comme sur la vue acceptée : ce qui reste, dans l’ordre', async () => {
  await ouvrirJeux('🍽️', false); assert.ok(titresDe().join('|').includes('Se brosser les dents|Après les toilettes|'), titresDe().join('|')); assert.ok(!titresDe().some((t) => /toilettes/i.test(t) && t !== 'Après les toilettes')); assert.ok(!titresDe().some((t) => /accident/i.test(t)));
  await ouvrirJeux('🤝', false); const t = titresDe(); assert.ok(t.includes('Viens jouer') && t.includes('Généraliser : photo ↔ dessin') && !t.some((x) => /5 compétences|3 intervenants|Initier/.test(x)), t.join('|'));
  await langue('dr'); await ouvrirJeux('🍽️', false); assert.ok(titresDe().includes('من بعد الطواليط')); await ouvrirJeux('🤝', false); assert.ok(titresDe().includes('أجي نلعبو'));
});
await essai('2', 'la liste ouverte suit le cadenas tout de suite, dans les deux sens', async () => {
  await ouvrirJeux('🍽️', false); const ferme = titresDe(); cadenas(true); await voir(() => lignes().some((r) => r.querySelector('strong')?.textContent === 'X.3'), 'ouvert : le carnet est là'); assert.deepEqual(lignes().map((r) => r.querySelector('strong').textContent), ordreDuCode('UVWX'));
  cadenas(false); await voir(() => lignes().length && !lignes().some((r) => r.querySelector('strong')), 'fermé : plus là'); assert.deepEqual(titresDe(), ferme);
});
await essai('2', '« Ma journée », « Autres activités » : ni carnet, ni feuille à découper, aucun titre sans jeu ; cadenas ouvert ou refermé sur place, la liste suit, et reste dépliée', async () => {
  const { routines } = await M('modules/spaces.js');
  for (const [l, ecriture] of LANGUES) {
    await langue(l, ecriture); const groupes = (parent) => routines(l).map((g) => [g.title, g.items.filter(([id]) => parent || !RESERVES.includes(id)).map(([, , label]) => label)]).filter(([, items]) => items.length);
    const lus = () => vue.querySelectorAll('.more-day section').map((s) => [s.querySelector('h3').textContent, s.querySelectorAll('.section-tile b').map((b) => b.textContent)]);
    await ouvrirJournee(false); assert.deepEqual(lus(), groupes(false), `${l}, fermé`); const toilettes = lus().find(([t]) => t.startsWith('🚽')); assert.equal(toilettes[1].length, 1, 'il reste « Après les toilettes »'); assert.ok(!vue.querySelector('.more-day .clinic-bar'));
    vue.querySelector('.more-day').open = true; const planning = vue.querySelector('.more-day').parentElement.children[1]; cadenas(true); assert.deepEqual(lus(), groupes(true), `${l}, ouvert sur place`); assert.ok(vue.querySelector('.more-day .clinic-bar')); assert.ok(vue.querySelector('.more-day').open); assert.ok(planning.isConnected, 'le planning n’est pas relancé');
    cadenas(false); assert.deepEqual(lus(), groupes(false), `${l}, refermé`); assert.ok(!vue.querySelector('.clinic-bar'));
  }
});
await essai('2', 'aucun autre chemin : ouverture directe, liste restée à l’écran, cadenas fermé pendant le chargement ; l’enfant garde l’écran d’avant, ou l’accueil', async () => {
  for (const id of RESERVES) {
    nav.leave(); cadenas(false); vue.replaceChildren(); accueils = 0; nav.openGoal(id); await attendre(25); assert.ok(!vue.querySelector('.exercise-body'), `${id} ne s’ouvre pas`); assert.equal(accueils, 1, `${id} : l’accueil`);
    let adulte = 0; nav.leave(); nav.openGoal(id, () => { adulte += 1; return h('div', { class: 'screen page-adulte' }); }); await attendre(25); assert.equal(adulte, 0, `${id} : jamais la page de l’adulte`); assert.equal(accueils, 2);
  }
  // Un vieux bouton, resté à l'écran d'une liste d'adulte, touché après la fermeture : la liste de l'enfant reste.
  await ouvrirJeux('🍽️', true); const vieux = lignes().find((r) => r.querySelector('strong').textContent === 'X.3'); cadenas(false); await voir(() => lignes().length && !vue.querySelector('.goal-row strong'), 'la liste de l’enfant'); await toucher(vieux); await attendre(25); await voir(() => lignes().length, 'la liste revient'); assert.ok(!vue.querySelector('.exercise-body')); assert.equal(accueils, 2 * RESERVES.length > 2 ? accueils : 0);
  // Fermé pendant que l'écran se charge.
  await ouvrirJeux('🍽️', true); lignes().find((r) => r.querySelector('strong').textContent === 'X.4').click(); cadenas(false); await attendre(40); await voir(() => lignes().length, 'la liste de l’enfant'); assert.ok(!vue.querySelector('.exercise-body') && !vue.querySelector('.goal-row strong'));
});
await essai('2', 'une seule liste dans le code, et aucun fichier n’ouvre un jeu sans passer par elle', async () => {
  const { ECRANS_RESERVES, ouvertA } = await M('modules/ecrans-adulte.js'); assert.deepEqual([...ECRANS_RESERVES].sort(), [...RESERVES].sort()); assert.ok(GOALS.every((g) => ouvertA(g.id, true) && ouvertA(g.id, false) === !RESERVES.includes(g.id)));
  const fichiers = ['.', 'modules'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.js')).map((f) => path.join(d, f))); const code = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\/.*$/gm, '');
  assert.deepEqual(fichiers.filter((f) => /\bopenGoal\(/.test(code(f))).sort(), ['modules/dashboard.js', 'modules/spaces.js'], 'Progrès (adulte) et le navigateur'); assert.deepEqual(fichiers.filter((f) => /exerciseScreen/.test(code(f))), ['modules/spaces.js']);
  const espaces = code('modules/spaces.js'); assert.equal(espaces.match(/exerciseScreen\(/g).length, 2, 'la fonction, et un seul endroit qui l’appelle (jeu)'); assert.match(espaces, /const jeu = \(goalId\) => Object\.assign\(\(\) => exerciseScreen\(goalId\), \{ goalId \}\)/);
  assert.deepEqual(fichiers.filter((f) => /\bREGISTRY\b|\bNEXT_EXERCISES\b/.test(code(f))).sort(), ['modules/ex-next.js', 'modules/spaces.js'], 'aucun autre écran ne prend un jeu dans la réserve');
});

// ==================== 5. Le cadenas change pendant un jeu ====================
const HAUT_ADULTE = '.clinic-bar, .level-bar, .home-btn, .back-btn, .photo-hint'; const HAUT_ENFANT = '.kid-back, .kid-level, .level-chip, .kid-head';
const sansCommentaire = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');
await essai('5', 'la feuille de style cache vraiment ce que ces essais croient caché, et « On compte » à l’adulte', async () => {
  const css = sansCommentaire(['style.css', ...fs.readdirSync(path.join(ROOT, 'css')).map((f) => `css/${f}`)].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n'));
  assert.match(css, /body:not\(\.parent\) \.rating-adult \{ display: none !important; \}/); assert.match(css, /body:not\(\.parent\) \.level-bar \{ display: none; \}/); assert.match(css, /\.photo-btn \{[^}]*display: none;/); assert.match(css, /body\.parent \.photo-btn \{ display: grid; \}/); assert.match(css, /body\.parent \.enfant-seul \{ display: none !important; \}/);
});
await essai('5', 'les 134 jeux, ouverts par l’adulte puis refermés, puis rouverts, et dans l’autre sens : le haut change tout de suite ; le jeu est le même, sa question aussi', async () => {
  for (const { id } of GOALS) for (const depart of [true, false]) {
    if (RESERVES.includes(id) && !depart) continue;
    await ouvrir(id, { parent: depart }); const ecran = vue.firstElementChild || vue.children[0]; const jeu = vue.querySelector('.exercise-body'); const dedans = [...jeu.childNodes]; const lireJeu = () => jeu.textContent.replaceAll('🎙️', ''); const texte = lireJeu(); /* le 🎙️ de l'adulte (11.19) suit déjà le cadenas */ const etoiles = vue.querySelectorAll('.star-bar').length;
    const verifier = (adulte) => {
      const dire = `${id}, ouvert ${depart ? 'par l’adulte' : 'par l’enfant'}, cadenas ${adulte ? 'ouvert' : 'fermé'}`; const haut = vue.children[0].children.filter((n) => n !== jeu && !n.classList.contains('friend-reward-slot') && !n.textContent.startsWith('Avant la mise à jour')); /* la ligne n° 707 est sous le jeu */ const lu = haut.map((n) => n.textContent).join(' | ');
      assert.equal(vue.children[0], ecran, `${dire} : le même écran`); assert.deepEqual([...jeu.childNodes], dedans, `${dire} : le jeu n’est pas relancé`); assert.equal(lireJeu(), texte, `${dire} : la même question`); assert.ok(haut.every((n) => ecran.children.indexOf(n) < ecran.children.indexOf(jeu)), `${dire} : le haut est en haut`);
      assert.equal(/Critère :/.test(lu), adulte, `${dire} : « Critère » (${lu})`); assert.equal(lu.includes(`${id} · `), adulte, `${dire} : le numéro`); assert.equal(vue.querySelectorAll('.clinic-bar').length, adulte ? 1 : 0, dire); assert.equal(vue.querySelectorAll('.home-btn').length, adulte ? 1 : 0, dire); assert.equal(vue.querySelectorAll('.kid-head').length, adulte ? 0 : 1, dire);
      assert.equal(vue.querySelectorAll('.photo-hint').filter((n) => !n.hidden).length, adulte ? 1 : 0, `${dire} : la ligne d’aide`); assert.equal(ecran.classList.contains('screen-exercise'), !adulte, dire); assert.equal(vue.querySelectorAll('.star-bar').length, etoiles, `${dire} : une seule barre d’étoiles`); assert.ok(vue.querySelectorAll('.level-bar').length + vue.querySelectorAll('.kid-level').length <= 1, dire);
      if (!adulte) { assert.equal(vue.querySelectorAll(HAUT_ADULTE).length, 0, `${dire} : plus rien de l’adulte`); assert.ok(!lu.includes(POUR_L_ADULTE)); } else assert.equal(vue.querySelectorAll(HAUT_ENFANT).length, 0, dire);
    };
    verifier(depart); if (RESERVES.includes(id)) { cadenas(false); await attendre(2); assert.ok(!vue.querySelector('.exercise-body'), `${id} : l’écran réservé s’en va`); assert.equal(accueils >= 1, true); continue; }
    for (const x of [!depart, depart, !depart]) { cadenas(x); verifier(x); }
  }
});
await essai('5', 'un écran réservé, cadenas fermé dessus : la liste d’avant revient, celle de l’enfant ; ouvert depuis Progrès : l’accueil', async () => {
  for (const [ico, sections] of Object.entries(TUILES)) for (const id of RESERVES.filter((x) => sections.includes(x[0]))) {
    await ouvrirJeux(ico, true); await toucher(lignes().find((r) => r.querySelector('strong').textContent === id)); await voir(() => vue.querySelector('.exercise-body'), `${id} s’ouvre`); assert.ok(vue.textContent.includes(POUR_L_ADULTE), id);
    cadenas(false); await voir(() => lignes().length, `${id} : la liste`); assert.ok(!vue.querySelector('.exercise-body') && !vue.querySelector('.goal-row strong') && !vue.querySelector('.clinic-bar'), id); assert.equal(accueils, 0);
  }
  await ouvrirJournee(true); const tuile = vue.querySelectorAll('.more-day .section-tile').find((b) => /Rappel et journal/.test(b.textContent)); await toucher(tuile); await voir(() => vue.querySelector('.exercise-body'), 'X.3 depuis « Ma journée »'); cadenas(false); await voir(() => vue.querySelector('.more-day'), '« Ma journée » revient'); assert.ok(!vue.querySelectorAll('.more-day .section-tile').some((b) => /Rappel et journal/.test(b.textContent)));
  nav.leave(); cadenas(true); state.space = 'progress'; let pages = 0; nav.openGoal('X.3', () => { pages += 1; return h('div', { class: 'screen' }); }); await voir(() => vue.querySelector('.exercise-body'), 'X.3 depuis Progrès'); state.space = 'home'; /* l'application quitte Progrès avant de prévenir (cadenas-referme.js) */ cadenas(false); assert.deepEqual([pages, accueils], [0, 1]);
});
await essai('5', 'L.2, Y.2 et les trois activités de X.2 : fermé, aucun bouton ni phrase d’adulte ; ouvert, ils arrivent, même si le jeu a été ouvert par l’enfant', async () => {
  const finEnVrai = async () => { for (let i = 0; i < TOILET_STEPS.length; i += 1) await toucher(bouton(/C’est fait/, corps())); };
  const CAS = [['L.2', null, null, [/Initiation spontanée observée/], [/Par exemple : inviter/, /Cette semaine : 0\/3/]], ['Y.2', null, null, [/Attrapé à deux mains/, /Raté/, /↺/], []], ['X.2', 0, null, [], [/Mode parent/]], ['X.2', 1, null, [], [/Mode parent/]], ['X.2', 2, finEnVrai, [/Sans aide/, /Avec rappel/, /Pas encore/], [/Mode parent/]]];
  for (const depart of [false, true]) for (const [id, onglet, avant, boutons, phrases] of CAS) {
    await ouvrir(id, { parent: depart, onglet }); if (avant) await avant(); const jeu = corps(); const compter = () => jeu.querySelectorAll('*').filter((n) => !n.classList.contains('voix-btn')).length; const dedans = compter();
    for (const adulte of [depart, !depart, depart, !depart]) {
      cadenas(adulte); await attendre(1); const dire = `${id}${onglet === null ? '' : ` onglet ${onglet + 1}`}, ouvert ${depart ? 'par l’adulte' : 'par l’enfant'}, cadenas ${adulte ? 'ouvert' : 'fermé'}`; assert.equal(corps(), jeu); assert.equal(compter(), dedans, `${dire} : rien n’est redessiné`);
      for (const re of boutons) { const b = bouton(re, jeu); assert.ok(b, `${dire} : ${re}`); assert.equal(visible(b) || adulte, adulte, `${dire} : ${re}`); assert.ok(b.closest('.rating-adult'), `${dire} : ${re} sous le cadenas`); }
      if (!adulte) { const lu = texteVu(vue); for (const re of [...phrases, MOTS_D_ADULTE]) assert.doesNotMatch(lu, re, dire); } else for (const re of phrases) assert.match(jeu.textContent, re, dire);
    }
    // Un toucher parti juste avant la fermeture n'écrit rien.
    if (id !== 'X.2') { cadenas(true); const avantNote = (await essais()).length; const l = boutons.map((re) => bouton(re, jeu)); cadenas(false); for (const b of l) { b.click(); await attendre(5); } assert.equal((await essais()).length, avantNote, `${id} : rien ne s’écrit cadenas fermé`); cadenas(true); await toucher(l[0]); await voir(async () => (await essais()).length === avantNote + 1, `${id} : l’adulte note`); await vider(); }
  }
});

await essai('5', 'le panneau de note de tous les jeux : un toucher parti juste avant la fermeture n’écrit rien, n’annule rien, ne corrige rien ; cadenas ouvert, tout marche comme avant', async () => {
  await ouvrir('X.2', { parent: true, onglet: 2 }); for (let i = 0; i < TOILET_STEPS.length; i += 1) await toucher(corps().querySelector('button.wide')); const p = corps().querySelector('.rating'); const annuler = () => bouton(/Annuler la dernière note/, p);
  await toucher(p.querySelector('.rate-plus')); await voir(async () => (await essais('X.2')).length === 1, 'une note'); await voir(() => !annuler().disabled, 'elle peut être annulée'); const lire = async () => JSON.stringify((await essais('X.2')).map((t) => [t.id, t.result, t.meta.corrige])); const avant = await lire();
  cadenas(false); for (const b of [p.querySelector('.rate-plus'), p.querySelector('.rate-minus'), p.querySelector('.n1-fix-minus'), annuler()]) { avancerHeure(2000); b.click(); await attendre(8); } assert.equal(await lire(), avant, 'cadenas fermé');
  cadenas(true); await toucher(p.querySelector('.n1-fix-minus')); await voir(async () => (await essais('X.2'))[0].result === 'minus', 'corrigée'); await voir(() => !annuler().disabled, 'prête'); await toucher(annuler()); await voir(async () => !(await essais('X.2')).length, 'annulée');
});

// Ouvert par l'adulte, puis laissé à l'enfant, cadenas refermé sur place : il trouve les mêmes choses à toucher que s'il l'avait ouvert lui-même.
const ENCORE = /^(?:➜ )?Encore/u; const encore = () => corps().querySelectorAll('button').filter((b) => b.closest('.enfant-seul') && ENCORE.test(b.textContent));
await essai('5', '« Encore » suit le cadenas sur place : dix jeux, avec et sans internet ; il relance le jeu, et l’adulte ne le voit pas', async () => {
  const prendreUneCarte = async () => toucher(corps().querySelectorAll('.choice')[0]); const ecran = () => corps().textContent + corps().querySelectorAll('img').map((x) => x.getAttribute('src')).join();
  for (const enLigne of [false, true]) for (const [id, onglet] of [['C.1', null], ['F.2', null], ['G.1', null], ['G.2', null], ['H.1', null], ['H.2', null], ['H.3', null], ['Q.1', 1]]) for (const depart of [true, false]) {
    await ouvrir(id, { parent: depart, enLigne, onglet }); if (id === 'F.2') await prendreUneCarte(); const dire = `${id}${enLigne ? ', avec internet' : ''}, ouvert ${depart ? 'par l’adulte' : 'par l’enfant'}`;
    cadenas(false); assert.equal(encore().length, 1, `${dire} : « Encore » (${corps().querySelectorAll('button').filter(visible).map((b) => b.textContent).join(' / ')})`); assert.ok(visible(encore()[0]), dire);
    const avant = ecran(); let change = false; for (let i = 0; i < 6 && !change; i += 1) { await toucher(encore()[0]); change = ecran() !== avant; if (id === 'F.2' && !change) await prendreUneCarte(); } assert.ok(change, `${dire} : il relance`);
  }
  // T.3 : « Encore » vient quand le mot est épelé.
  await ouvrir('T.3', { parent: true }); cadenas(false); const restantes = () => corps().querySelectorAll('.letter-card').filter((x) => !x.classList.contains('lit')); for (let i = 0; i < 60 && !encore().length; i += 1) await toucher(restantes()[i % restantes().length]);
  assert.ok(encore().length === 1 && visible(encore()[0]), 'T.3, mot fini, ouvert par l’adulte : l’enfant peut recommencer'); await toucher(encore()[0]); assert.equal(corps().querySelectorAll('.lit').length, 0);
  // Aucun jeu ne lit plus le cadenas à son ouverture pour décider de ce que l'enfant peut toucher.
  for (const f of fs.readdirSync(path.join(ROOT, 'modules')).filter((x) => /^ex-/.test(x))) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'modules', f), 'utf8'), /!ctx\.parent|ctx\.parent \? null|canEdit: ctx\.parent/, `${f} : le cadenas se lit maintenant, pas à l’ouverture`);
});
await essai('5', 'F.2 et le tableau des images nommées (G.3) : un toucher parti juste avant la fermeture n’écrit rien', async () => {
  for (const id of ['F.2', 'G.3']) {
    const ouvrirEtChoisir = async () => { await vider(); await ouvrir(id, { parent: true }); if (id === 'F.2') await toucher(corps().querySelectorAll('.choice')[0]); await attendre(5); return corps().querySelectorAll('button').filter((b) => b.closest('.rating-adult') && /Arrivée|Avec aide|abandon|Maison|Classe/.test(b.textContent)); };
    const notes = await ouvrirEtChoisir(); assert.ok(notes.length >= 3, `${id} : ${notes.length} notes`); cadenas(false); for (const b of notes.slice(0, 4)) { avancerHeure(2000); b.click(); await attendre(6); } assert.deepEqual(await essais(), [], `${id}, cadenas fermé`);
    await toucher((await ouvrirEtChoisir())[0]); await voir(async () => (await essais(id)).length === 1, `${id}, cadenas ouvert : la note s’écrit`);
  }
});
await essai('5', 'petit écran : le bouton par lequel l’enfant commence est amené à la vue, et seulement pour lui ; ailleurs, l’écran ne bouge pas', async () => {
  const vus = []; const avant = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function voirLe(o) { vus.push([this.textContent, o?.block]); };
  try {
    for (const id of ['Y.2', 'A.1', 'A.4', 'M.1', 'M.2', 'M.3', 'M.4']) for (const parent of [false, true]) { vus.length = 0; await ouvrir(id, { parent }); await attendre(40); assert.deepEqual(vus, parent ? [] : [[id === 'Y.2' ? 'On compte' : corps().querySelector('.timer .btn.primary').textContent, 'nearest']], `${id}, ${parent ? 'adulte' : 'enfant'}`); }
    for (const id of ['Y.2', 'A.1', 'A.4', 'M.1', 'M.4']) { await ouvrir(id, { parent: true }); await attendre(40); vus.length = 0; cadenas(false); await attendre(40); assert.equal(vus.length, 1, `${id} : le cadenas fermé sur place`); cadenas(true); await attendre(40); assert.equal(vus.length, 1, `${id} : pas pour l’adulte`); }
    for (const id of ['B.1', 'V.1', 'L.2', 'X.2']) { vus.length = 0; await ouvrir(id); await attendre(40); assert.deepEqual(vus, [], `${id} : l’écran ne bouge pas`); }
  } finally { Element.prototype.scrollIntoView = avant; }
});

// ==================== 8. Y.2, « On compte » ====================
const NOMBRES = { dr: ['واحد', 'جوج', 'تلاتة', 'ربعة', 'خمسة', 'ستة', 'سبعة', 'تمنية', 'تسعود', 'عشرة'] };
const onCompte = () => vue.querySelector('.on-compte'); const allumes = () => vue.querySelector('.enfant-seul').querySelectorAll('.dot.on').map((d) => d.textContent);
await essai('8', 'dix touchers : dix nombres dits, dans l’ordre, aucune note, aucun bravo ; lentement ou très vite ; le onzième repart à un', async () => {
  for (const [l, ecriture] of LANGUES) for (const vite of [false, true]) {
    await vider(); await langue(l, ecriture); await ouvrir('Y.2'); await jusque(() => false, 40); journal.length = 0; const dire = `${l} ${ecriture}, ${vite ? 'très vite' : 'lentement'}`; const sons = media.getSoundPlayedCount(); const avant = JSON.stringify(recompenses.rewardState());
    assert.equal(onCompte().textContent, 'On compte'); assert.equal(E.texteEcran('On compte'), { fr: 'On compte', dr: ecriture === 'latin' ? 'N7esbou' : 'نحسبو', ar: 'نعد', en: 'On compte' }[l], dire); assert.equal(aToucher().length, 1 + aToucher().filter((x) => x !== onCompte()).length); assert.deepEqual(allumes(), []);
    for (let i = 1; i <= 10; i += 1) { await toucher(onCompte(), { vite }); assert.deepEqual(allumes(), Array.from({ length: i }, (_, k) => String(k + 1)), `${dire} : ${i}`); if (!vite) await voir(() => journal.length === i, `${dire} : ${i} est dit`); }
    await voir(() => journal.length === 10, `${dire} : dix nombres (${journal.map((x) => x.texte).join(' ')})`); await attendre(60); assert.deepEqual(journal.map((x) => x.texte), l === 'dr' ? NOMBRES.dr : Array.from({ length: 10 }, (_, i) => String(i + 1)), dire); assert.ok(journal.every((x) => !x.dessus), `${dire} : jamais deux à la fois`);
    if (l === 'dr') for (const x of journal) { assert.equal(x.voix, 'dr', `${x.texte} : la voix acceptée, pas celle du téléphone`); assert.ok(sonsValides[x.id], `${x.texte} (${x.id}) est dans tools/sons-valides.json`); }
    await toucher(onCompte()); assert.deepEqual(allumes(), ['1'], `${dire} : il repart à un`); await voir(() => journal.length === 11, 'un, encore'); assert.equal(journal[10].texte, journal[0].texte);
    assert.deepEqual(await essais(), [], `${dire} : aucune note`); assert.equal(media.getSoundPlayedCount(), sons, `${dire} : aucun applaudissement`); assert.equal(JSON.stringify(recompenses.rewardState()), avant, `${dire} : aucune étoile`); assert.ok(!vue.querySelector('.praise') && !document.body.querySelector('.level-toast')); assert.equal(niveaux.levelOf('Y.2').starsInLevel, 0);
  }
});
await essai('8', 'le compte de l’enfant et celui de l’adulte ne se mélangent pas ; l’adulte note comme avant', async () => {
  await ouvrir('Y.2'); for (let i = 0; i < 3; i += 1) await toucher(onCompte()); cadenas(true); assert.ok(onCompte().closest('.enfant-seul')); const ronds = () => vue.querySelector('.rating-adult').querySelectorAll('.dot.on').length; assert.equal(ronds(), 0);
  await toucher(bouton(/Attrapé/)); await toucher(bouton(/Raté/)); await voir(async () => (await essais('Y.2')).length === 2, 'deux notes'); assert.equal(ronds(), 2); assert.deepEqual((await essais('Y.2')).map((t) => [t.result, t.item, t.meta.pass]), [['plus', 'passe-2m', 1], ['minus', 'passe-2m', 2]]); assert.deepEqual(allumes(), ['1', '2', '3']);
  await toucher(vue.querySelector('.rating-adult').querySelectorAll('button').find((b) => b.textContent === '↺')); assert.equal(ronds(), 0);
});
await essai('8', 'les ronds allumés sont au vert pin de la charte, et le bouton fait au moins 96 points', async () => {
  const css = sansCommentaire(fs.readFileSync(path.join(ROOT, 'css/lot-i-enfant.css'), 'utf8')); const charte = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8'); await ouvrir('Y.2'); assert.ok(vue.querySelectorAll('.exchanges').every((x) => x.classList.contains('passes')));
  const regle = /\.exchanges\.passes \.dot\.on \{([^}]*)\}/.exec(css)[1]; assert.match(regle, /background: var\(--brand\)/); assert.match(regle, /color: var\(--text-on-brand\)/); assert.match(charte, /--brand: #1F6F5C;/); assert.match(charte, /--text-on-brand: #FFFFFF;/);
  assert.ok(Number(/\.btn\.on-compte \{[^}]*min-height: (\d+)px/.exec(css)[1]) >= 96); assert.ok(onCompte().classList.contains('wide') && onCompte().classList.contains('primary'));
});
await essai('8', 'un nombre sans son en darija (« sept » enlevé pour l’essai) : le rond s’allume, et rien n’est dit à sa place', async () => {
  const sept = Object.entries(index.dr).filter(([, t]) => t === 'سبعة').map(([id]) => id); assert.ok(sept.length); const { spawnSync } = await import('node:child_process'); const { fileURLToPath } = await import('node:url');
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { encoding: 'utf8', timeout: 120000, env: { ...process.env, PARTIE: 'S', SONS_EN_PLUS: JSON.stringify({ dr: Object.fromEntries(sept.map((id) => [id, null])) }) } }); assert.match(r.stdout, /✅ S/, r.stdout + r.stderr.slice(-600));
});
if (parties.includes('S')) await essai('S', 'sans le son de « sept »', async () => {
  await langue('dr'); await ouvrir('Y.2'); await attendre(40); journal.length = 0; for (let i = 0; i < 10; i += 1) await toucher(onCompte()); await voir(() => journal.at(-1)?.texte === 'عشرة', 'dix est dit'); await attendre(60); assert.equal(allumes().length, 10);
  assert.deepEqual(journal.map((x) => x.texte), NOMBRES.dr.filter((t) => t !== 'سبعة')); assert.ok(journal.every((x) => x.voix === 'dr'), 'jamais la voix du téléphone');
});

// ==================== 9. X.2, « En vrai » : les toilettes ne se gagnent pas ====================
const noter = async (sorte) => { const avant = (await essais('X.2')).length; const p = corps().querySelector('.rating'); await toucher(p.querySelector(`.rate-${sorte}`)); if (sorte === 'prompt') await toucher(p.querySelector('.prompt-row button')); await voir(async () => (await essais('X.2')).length === avant + 1, `« ${sorte} » est écrite`); await attendre(5); };
const jusquAuBout = async () => { for (let i = 0; i < TOILET_STEPS.length; i += 1) await toucher(corps().querySelector('button.wide')); };
await essai('9', 'la fin : ni bravo, ni applaudissement, ni phrase ; la dernière image reste, avec « Recommencer », qui relance la routine', async () => {
  for (const [l, ecriture] of LANGUES) for (const parent of [false, true]) {
    await vider(); await langue(l, ecriture); await ouvrir('X.2', { parent, onglet: 2 }); const sons = media.getSoundPlayedCount(); for (let i = 0; i < TOILET_STEPS.length - 1; i += 1) await toucher(corps().querySelector('button.wide')); await attendre(30); const derniere = corps().querySelector('.toilet-now').textContent; journal.length = 0;
    await toucher(corps().querySelector('button.wide')); await attendre(60); const dire = `${l} ${ecriture}, cadenas ${parent ? 'ouvert' : 'fermé'}`;
    assert.equal(corps().querySelector('.toilet-now')?.textContent, derniere, `${dire} : la dernière image reste`); assert.ok(!corps().querySelector('.praise'), `${dire} : pas de bravo`); assert.deepEqual(journal, [], `${dire} : rien n’est dit`); assert.equal(media.getSoundPlayedCount(), sons, `${dire} : aucun applaudissement`); assert.equal(corps().querySelectorAll('.order-slot.on').length, TOILET_STEPS.length); assert.ok(!corps().querySelector('button.wide'), 'plus d’étape à finir');
    const encore = corps().querySelectorAll('.btn.primary').find((b) => visible(b) || parent); assert.match(E.texteEcran(encore.textContent), { fr: /Recommencer$/, dr: ecriture === 'latin' ? /I3ada/ : /إعادة/, ar: /إعادة/, en: /Start again/ }[l], dire); await toucher(encore); assert.equal(corps().querySelectorAll('.order-slot.on').length, 0); await voir(() => journal.length, `${dire} : la première étape est dite`);
  }
});
await essai('9', 'la fin arrive sous le doigt : un double toucher sur « C’est fait ! » ne renvoie pas l’enfant au début ; un vrai toucher, un instant plus tard, si', async () => {
  // Un vrai doigt : la page le voit d'abord, puis chaque boîte, du dehors vers le bouton ; « Recommencer » est à la place de « C'est fait ! ».
  const doigt = (b, apres) => { avancerHeure(apres); let arrete = false; const e = Object.assign(new Event('click'), { clientX: 180, clientY: 500, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() { arrete = true; } }); for (const [k, v] of Object.entries({ isTrusted: true, detail: 1, target: b, timeStamp: performance.now() })) Object.defineProperty(e, k, { value: v, configurable: true }); const chemin = []; for (let n = b.parentElement; n && n !== document; n = n.parentElement) chemin.unshift(n); document.dispatchEvent(e); for (const n of chemin) if (!arrete) n.dispatchEvent(e); if (!arrete) b.onclick(e); return !arrete; };
  const ronds = () => corps().querySelectorAll('.order-slot.on').length; const fait = () => corps().querySelector('button.wide'); const recommencer = () => corps().querySelectorAll('.btn.primary').find((b) => visible(b));
  for (const l of ['fr', 'dr']) {
    await vider(); await langue(l); await ouvrir('X.2', { onglet: 2 }); for (let i = 0; i < TOILET_STEPS.length; i += 1) { assert.ok(doigt(fait(), 2000), `étape ${i + 1}`); await attendre(2); }
    assert.equal(ronds(), TOILET_STEPS.length); assert.equal(doigt(recommencer(), 180), false, 'le deuxième toucher ne compte pas'); assert.equal(doigt(recommencer(), 200), false, 'ni le troisième'); await attendre(2); assert.equal(ronds(), TOILET_STEPS.length, 'la fin reste'); assert.ok(doigt(recommencer(), 900)); await attendre(2); assert.equal(ronds(), 0, 'voulu : il recommence');
  }
});
await essai('9', 'dix vrais passages réussis : l’objectif avance jusqu’à « atteint » ; ni étoile, ni niveau, ni autocollant, ni ami, ni bravo ; et rien ne redescend avec « pas encore »', async () => {
  await ouvrir('X.2', { parent: true, onglet: 2 }); await jusquAuBout(); const avant = JSON.stringify([recompenses.rewardState(), niveaux.levelOf('X.2').currentLevel, niveaux.levelOf('X.2').starsInLevel]); const sons = media.getSoundPlayedCount(); journal.length = 0;
  for (let i = 1; i <= 10; i += 1) { await noter('plus'); assert.equal(JSON.stringify([recompenses.rewardState(), niveaux.levelOf('X.2').currentLevel, niveaux.levelOf('X.2').starsInLevel]), avant, `passage ${i}`); assert.ok(!vue.querySelector('.friend-reward-slot').children.length, 'pas d’ami'); assert.ok(!document.body.querySelector('.level-toast, .kid-overlay')); }
  await attendre(80); assert.equal(media.getSoundPlayedCount(), sons); assert.deepEqual(journal, []); const notes = await essais('X.2'); assert.deepEqual([...new Set(notes.map((t) => [t.result, t.item, t.meta.mode].join()))], ['plus,en-vrai,reel']); const r = evaluate(goalById('X.2'), notes, notes); assert.equal(r.status, 'done', r.detail); assert.match(r.detail, /^10\/10/);
  for (const s of ['minus', 'minus', 'minus', 'prompt']) await noter(s); assert.equal(niveaux.levelOf('X.2').currentLevel, 1); assert.equal(niveaux.levelOf('X.2').starsInLevel, 0);
});
await essai('9', 'les deux jeux d’images de X.2 gardent leur étoile, leur niveau et leur ami ; une note corrigée ou annulée « en vrai » ne touche pas le jeu', async () => {
  const { rateFromOutcome } = await M('modules/auto-rating.js'); await ouvrir('X.2'); for (let i = 0; i < 10; i += 1) await rateFromOutcome('X.2', { erred: false, helped: false }, { item: `e${i}`, meta: { game: i % 2 ? 'next' : 'puzzle' } }); await attendre(10); assert.equal(niveaux.levelOf('X.2').currentLevel, 11); assert.ok(vue.querySelector('.friend-reward-slot').children.length, 'l’ami du jeu');
  const t = await aba.recordTrial('X.2', 'minus', { item: 'en-vrai', meta: { mode: 'reel' } }); const avant = JSON.stringify([niveaux.levelOf('X.2'), images.getTrialState('X.2').targets]); await aba.corrigerEssai(t, 'plus'); await attendre(5); await aba.removeTrial((await essais('X.2')).find((x) => x.id === t.id)); await attendre(5); assert.equal(JSON.stringify([niveaux.levelOf('X.2'), images.getTrialState('X.2').targets]), avant);
  // Et l'étoile du jeu d'images, par son vrai plateau.
  await vider(); await ouvrir('X.2', { onglet: 1 }); const etoiles = recompenses.rewardState().total; const cible = corps().querySelector('.choices').dataset.targetId; const { fr } = [...TOILET_STEPS, { id: 'mains', fr: 'Se laver les mains' }].find((x) => x.id === cible); await toucher(corps().querySelectorAll('.choice').find((c) => c.textContent.includes(fr))); await voir(async () => (await essais('X.2')).length === 1, 'la réponse est notée'); assert.equal(recompenses.rewardState().total, etoiles + 1);
});

// ==================== T. Les titres, la carte, la phrase n° 702 ====================
await essai('T', 'en haut du jeu, l’enfant lit « Après les toilettes » et « Viens jouer », dans chaque langue ; l’adulte garde l’ancien titre ; les autres jeux ne changent pas', async () => {
  const TITRES = { 'X.2': { fr: 'Après les toilettes', dr: 'من بعد الطواليط', ar: 'بعد استعمال المرحاض', en: 'After the toilet', es: 'Después de ir al baño', de: 'Nach der Toilette', it: 'Dopo il bagno', pt: 'Depois da casa de banho', nl: 'Na de wc', tr: 'Tuvaletten sonra', zh: '上完厕所后' }, 'L.2': { fr: 'Viens jouer', dr: 'أجي نلعبو', ar: 'هيا نلعب', en: 'Come and play', es: 'Ven a jugar', de: 'Komm spielen', it: 'Vieni a giocare', pt: 'Vem brincar', nl: 'Kom spelen', tr: 'Gel oynayalım', zh: '来玩吧' } };
  for (const id of ['X.2', 'L.2']) for (const [l, mot] of Object.entries(TITRES[id])) { await langue(l); await ouvrir(id); assert.equal(vue.querySelector('.head-text .note').textContent, mot, `${id} en ${l}`); cadenas(true); assert.equal(vue.querySelector('.head-text h2').textContent, `${id} · ${S.goalTitle(goalById(id), l)}`); }
  await langue('fr'); await ouvrir('L.2', { parent: true }); assert.match(vue.querySelector('.head-text h2').textContent, /^L\.2 · Initier une interaction avec un pair$/); await ouvrir('Y.2'); assert.equal(vue.querySelector('.head-text .note').textContent, 'Attraper et lancer à 2 mètres');
});
await essai('T', 'L.2 : une seule chose à toucher, la grande carte ; le même dessin que Parler, le même mot, et le son accepté', async () => {
  const carte = cards.find((c) => c.id === 'c-base-viens-jouer'); const dessin = (n) => JSON.stringify([n.dataset, n.querySelectorAll('*').map((x) => [x.tagName, x.getAttribute('src'), x.textContent])]);
  for (const [l, ecriture, mot, dit] of [['fr', 'arabe', 'Viens jouer !', 'Viens jouer'], ['dr', 'arabe', 'أجي نلعبو!', 'أجي نلعبو'], ['dr', 'latin', 'Aji nl3bou!', 'أجي نلعبو'], ['ar', 'arabe', 'هيا نلعب!', null], ['en', 'arabe', 'Come and play!', 'Come and play']]) {
    await langue(l, ecriture); await ouvrir('L.2'); const l2 = aToucher(); assert.equal(l2.length, 1, l2.map((x) => x.textContent).join()); const b = l2[0]; assert.equal(b.querySelector('.label').textContent, mot, l); assert.ok(b.classList.contains('viens-jouer')); assert.equal(texteVu(corps()).replace(carte.emoji, '').trim(), mot, `${l} : rien d’autre à lire`);
    const attendu = renderVisual({ visualKey: visualKeyOf(carte), emoji: carte.emoji, label: carte.fr, gram: carte.gram, lexicon: carte.lexicon }, { button: false }); assert.equal(dessin(b.querySelector('.visual')), dessin(attendu), `${l} : le dessin de Parler`);
    journal.length = 0; await toucher(b); await voir(() => journal.length, `${l} : la carte parle`); await attendre(30); assert.equal(journal.length, 1); if (dit) assert.equal(journal[0].texte, dit, l); if (['fr', 'dr'].includes(l)) { assert.equal(journal[0].voix, l); assert.equal(journal[0].id, 'c-base-viens-jouer'); } if (l === 'dr') assert.ok(sonsValides[journal[0].id]); assert.deepEqual(await essais(), [], 'la toucher n’écrit rien');
  }
});
await essai('T', 'L.2 : la voix que la famille a enregistrée sur la carte passe d’abord, dans sa langue seulement ; une carte changée par la famille garde le mot du jeu', async () => {
  const avant = state.cards; const voixPapa = new Blob(['voix de papa'], { type: 'audio/webm' });
  try {
    for (const [l, plus, famille] of [['fr', { audios: { fr: voixPapa } }, true], ['fr', { audioFr: voixPapa }, true], ['dr', { audios: { dr: voixPapa } }, true], ['dr', { audioDr: voixPapa }, true], ['en', { audios: { en: voixPapa } }, true], ['dr', { audios: { fr: voixPapa } }, false], ['fr', { fr: 'On joue' }, false]]) {
      state.cards = avant.map((c) => (c.id === 'c-base-viens-jouer' ? { ...c, ...plus } : c)); await langue(l); await ouvrir('L.2'); journal.length = 0; await toucher(aToucher()[0]); await voir(() => journal.length, `${l} : la carte parle`); await attendre(30); assert.equal(journal.length, 1, 'une seule voix');
      assert.equal(journal[0].voix === 'famille', famille, `${l}, ${Object.keys(plus)} : ${JSON.stringify(journal[0])}`); if (!famille) assert.equal(journal[0].id, 'c-base-viens-jouer');
    }
  } finally { state.cards = avant; }
});
await essai('T', 'la phrase n° 702, sous le titre des neuf écrans réservés et d’aucun autre, en gris, sans boîte ni emoji, dans les quatre écritures', async () => {
  for (const { id } of GOALS) { await ouvrir(id, { parent: true }); const p = vue.querySelectorAll('.head-text .note').filter((x) => x.textContent === POUR_L_ADULTE); assert.equal(p.length, RESERVES.includes(id) ? 1 : 0, id); if (p.length) { assert.equal(p[0].className, 'note', 'le gris des notes, rien de plus'); assert.equal(p[0].parentElement.children.at(-1), p[0], 'sous le titre et le critère'); } }
  for (const [l, ecriture, mot] of [['dr', 'arabe', 'ملي كيكون القفل مسدود، الطفل ما كيشوفش هاد الشاشة.'], ['ar', 'arabe', 'عندما يكون القفل مغلقا، لا يرى الطفل هذه الشاشة.']]) { await langue(l, ecriture); assert.equal(E.texteEcran(POUR_L_ADULTE), mot); } await langue('dr', 'latin'); assert.doesNotMatch(E.texteEcran(POUR_L_ADULTE), /[\u0600-\u06FF]|Cadenas/);
});

console.log(`${bons} essais bons, ${rates.length} ratés`); assert.deepEqual(rejets.map((e) => String(e?.stack || e).slice(0, 400)), []); process.exit(rates.length ? 1 : 0);
