#!/usr/bin/env node
// test-darija-des-jeux.mjs — 11.19 (retour d'une orthophoniste, 30/12/2026) : les verbes et les phrases des jeux en vraie darija.
// Plusieurs passages, dans la fausse page : avec les vrais sons rangés, sans les nouveaux sons (rien ne doit changer pour l'enfant là où le son manque), avec tous les sons en
// lettres arabes, puis avec tous les sons en lettres latines. Les jeux sont vraiment ouverts ; le journal dit ce qui est entendu, et par quelle voix.
// Node seul, sans dépendance. RACINE=/autre/copie essaie une autre version de l'application.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = fileURLToPath(import.meta.url);
const F = await import('./fausse-page-j.mjs');
const { ROOT, journal, attendre, jusque, index, rejets } = F;
const M = (f) => import(path.join(ROOT, f));
const speech = await M('speech.js'); const S = await M('modules/section-i18n.js'); const E = await M('modules/ecran-arabe.js');
const { setDarijaScript } = await M('modules/languages.js'); const W = await M('modules/widgets.js'); const L = await M('modules/levels.js');
const { defaultCards } = await M('data.js'); const { VERBS } = await M('modules/content.js'); const D = await M('modules/darija-des-jeux.js');
const { ONLINE_EXERCISES } = await M('modules/ex-online.js'); const JEUX = { ...(await M('modules/spaces.js')).REGISTRY, ...(await M('modules/ex-next.js')).NEXT_EXERCISES };
const { exTx } = await M('modules/ex-i18n.js');
const { morceauxDarija } = await M('modules/morceaux-darija.js'); const AR = await M('modules/contenu-arabe.js');

const nu = (t) => String(t ?? '').replace(/[\u064B-\u0652\u0640.!?؟،؛:«»"'’,]/g, '').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').replace(/\s+/g, ' ').trim();
const ARABE = /[\u0600-\u06FF]/; const LATIN = /[A-Za-zÀ-ÿ]/;
// Tout ce que l'enfant doit pouvoir entendre en darija (tableau « Darija des jeux »). Les morceaux déjà enregistrés servent : « شكون », « هو »…
const PLURIEL = { كيجري: 'كيجريو', كياكل: 'كياكلو', كيشرب: 'كيشربو', كينعس: 'كينعسو', كيعوم: 'كيعومو', كيلعب: 'كيلعبو', كيرسم: 'كيرسمو' };
const DEJA_DITS = ['court', 'mange', 'boit', 'dort', 'saute', 'dessine', 'se lave', 'joue', 'lit', 'écrit', 'marche', 'coupe', 'se balance', 'ouvre', 'donne', 'regarde', 'écoute']; // les 17 verbes enregistrés avant la 11.19
const TEXTES = [
  ...Object.entries(D.VERBES_DR).filter(([id]) => !DEJA_DITS.includes(id)).map(([, [ar]]) => ar),
  ...Object.entries(PLURIEL).flatMap(([il, ils]) => [`هيا ${D.auFeminin([il, ''])[0]}`, `هوما ${ils}`]),
  ...Object.values(D.SITUATIONS_DR).map(([ar]) => ar), D.SENTIMENT_DR[0], ...D.DEMANDES_DR.map(([ar]) => ar),
  'ندورو بحال الطاحونة', 'نعومو بحال الحوتة', 'نطيرو بحال الطويير', 'ليمونية',
];
const idDe = (t) => `dit-${createHash('sha256').update(t).digest('hex').slice(0, 8)}`;
const NOUVEAUX = Object.fromEntries(TEXTES.map((t) => [idDe(t), t])); // le nom du futur fichier son

const cards = defaultCards(); speech.setCardCatalog(cards); await L.loadLevels();
const langue = async (l, ecriture = 'arabe') => { setDarijaScript(ecriture); S.setActiveLang(l); await E.syncArabicScreen(l); await speech.loadDefaultVoices(); };
let nettoyer = [];
const quitter = () => { W.stopAllChoiceTimers(); nettoyer.forEach((f) => f()); nettoyer = []; speech.stopSpeaking(); document.body.replaceChildren(); journal.length = 0; };
const niveauxPoses = new Map(); // changer de niveau remet le tirage au début : le niveau est posé une seule fois
const ouvrir = (id, lang, { niveau = 1, enLigne = false } = {}) => {
  quitter(); navigator.onLine = enLigne; if (niveauxPoses.get(id) !== niveau) { L.setLevel(id, niveau); niveauxPoses.set(id, niveau); } W.setActiveGameId(id); W.markGameDemoSeen(id, { persist: false });
  const el = ((enLigne && ONLINE_EXERCISES[id]) || JEUX[id])({ lang, parent: true, cards, goalId: id, onCleanup: (f) => nettoyer.push(f), back() {}, state: {} });
  document.body.replaceChildren(el); return el;
};
const question = (el) => (el.querySelector('.ask')?.textContent || '').replace(/🔊|🎙️/gu, '').trim();
const texteDe = (el) => el.textContent;
// Ouvre un jeu beaucoup de fois et garde les phrases différentes.
const toutes = async (id, lang, fois, lire = question, options = {}) => { const vues = new Set(); for (let i = 0; i < fois; i += 1) { vues.add(lire(ouvrir(id, lang, options))); if (i % 25 === 0) await attendre(0); } quitter(); return [...vues]; };
// Ce que l'enfant entend quand le jeu dit sa question : seulement la vraie voix de darija.
const entendre = async (id, lang, options) => {
  const el = ouvrir(id, lang, options); speech.stopSpeaking(); await attendre(2); journal.length = 0;
  const b = el.querySelectorAll('.ask button').find((x) => x.textContent.includes('🔊')) || el.querySelectorAll('button').find((x) => x.textContent.includes('🔊')); assert.ok(b, `${id} : le 🔊 existe`); F.avancerHeure(2000); b.click();
  await jusque(() => journal.length > 0, 600); let n = -1; while (n !== journal.length) { n = journal.length; await attendre(24); }
  const r = { question: question(el), dits: journal.map((x) => ({ voix: x.voix, texte: x.texte })) }; quitter(); return r;
};
const memeTexte = (dits, texte) => nu(dits.map((x) => x.texte).join(' ')) === nu(texte);

let bons = 0; const rates = [];
const essai = async (nom, fn) => { try { await fn(); bons += 1; console.log(`✅ ${nom}`); } catch (e) { rates.push(nom); console.log(`❌ ${nom}\n   ${String(e?.stack || e).split('\n').slice(0, 6).join('\n   ')}`); } };
const finir = () => { quitter(); assert.deepEqual(rejets.map(String), [], 'aucune erreur cachée'); console.log(`BONS ${bons} RATES ${rates.length}`); process.exit(rates.length ? 1 : 0); };
const passage = process.env.PASSAGE;

// ---------- Passages 2 et 3 : tous les sons sont arrivés ----------
if (passage === 'avec') {
  const ecriture = process.env.ECRITURE; const latin = ecriture === 'latin'; await langue('dr', ecriture); const k = latin ? 1 : 0;
  const ecrit = (paire) => nu(paire[k]);
  await essai(`${ecriture} : C.9 demande les 45 verbes en darija, et chacun est dit par la vraie voix`, async () => {
    const attendues = Object.fromEntries(Object.entries(D.VERBES_DR).map(([id, p]) => [id, nu(`${latin ? 'chkoun' : 'شكون'} ${p[k]}`).toLowerCase()]));
    for (const v of VERBS) { const q = exTx(`Qui ${AR.verbLabel(v)} ?`, 'dr'); assert.equal(nu(q).toLowerCase(), attendues[v.id]); assert.ok(speech.aSaVoix(q), `« ${q} » a sa voix`); assert.ok(speech.aSaVoix(AR.verbLabel(v)) || ['colle', 'téléphone'].includes(v.id), `« ${AR.verbLabel(v)} », dit après le bravo`); }
    const vues = await toutes('C.9', 'dr', 300); assert.ok(vues.length >= 4, 'le jeu change de verbe'); // le jeu présente les verbes peu à peu, au rythme de l'enfant
    assert.deepEqual(vues.filter((v) => !Object.values(attendues).includes(nu(v).toLowerCase())), []);
    for (let i = 0; i < 6; i += 1) { const r = await entendre('C.9', 'dr'); assert.ok(r.dits.length && r.dits.every((x) => x.voix === 'dr'), JSON.stringify(r)); assert.ok(nu(r.dits[0].texte).startsWith('شكون'), JSON.stringify(r)); }
  });
  await essai(`${ecriture} : C.10 a trois pronoms, il, elle, ils ; les images ne se ressemblent pas ; la phrase est dite en darija`, async () => {
    const phrases = Object.values(D.pronomsVerbes()).flat().map((x) => x.paire); assert.equal(phrases.length, 21, 'sept verbes pour chaque pronom');
    const vues = await toutes('C.10', 'dr', 400, (el) => `${question(el)}|${el.querySelectorAll('.pronoun-tile').length}`, { niveau: 900 });
    assert.ok(vues.every((v) => Number(v.split('|')[1]) === 3), `trois images : ${vues[0]}`);
    for (const p of phrases) assert.ok(vues.some((v) => nu(v).includes(ecrit(p))), `« ${p[k]} » est demandée`);
    const r = await entendre('C.10', 'dr'); assert.ok(r.dits.every((x) => x.voix === 'dr'), JSON.stringify(r)); assert.ok(phrases.some(([ar]) => nu(r.dits.map((x) => x.texte).join(' ')).includes(nu(ar))), JSON.stringify(r));
  });
  await essai(`${ecriture} : L.4 raconte les 8 situations, L.6 pose les 6 questions, tout en darija`, async () => {
    const l4 = await toutes('L.4', 'dr', 160); const sentiment = D.SENTIMENT_DR[k];
    for (const [id, p] of Object.entries(D.SITUATIONS_DR)) assert.ok(l4.some((v) => nu(v) === nu(`${p[k]}. ${sentiment}`)), `L.4 ${id} : « ${p[k]} »`);
    assert.equal(l4.length, 8, `rien d'autre : ${l4}`);
    const l6 = await toutes('L.6', 'dr', 160); assert.deepEqual(l6.map(nu).sort(), D.DEMANDES_DR.map(ecrit).sort());
    const paires = [...Object.values(D.SITUATIONS_DR).map((p) => `${p[0]} ${D.SENTIMENT_DR[0]}`), ...D.DEMANDES_DR.map((p) => p[0])].map(nu);
    for (const id of ['L.4', 'L.6']) { const r = await entendre(id, 'dr'); assert.ok(r.dits.length && r.dits.every((x) => x.voix === 'dr'), JSON.stringify(r)); assert.ok(paires.includes(nu(r.dits.map((x) => x.texte).join(' '))), JSON.stringify(r)); }
  });
  await essai(`${ecriture} : D.3 chante deux chansons en darija, chaque ligne a son son`, async () => {
    const page = texteDe(ouvrir('D.3', 'dr')); const chansons = D.chansonsDarija([{ id: 'ar-corps', fr: '', lines: [] }, { id: 'ar-mains', fr: '', lines: [] }]); assert.equal(chansons.length, 2);
    for (const c of chansons) { assert.ok(nu(page).includes(nu(c.fr)), c.fr); for (const [, l] of c.lines) { assert.ok(speech.aUnSonDarija(l), l); assert.ok(latin ? !ARABE.test(l) : !LATIN.test(l), l); } }
  });
  await essai(`${ecriture} : B.12 et B.15 nomment la forme, sa couleur et sa taille en darija, accordées`, async () => {
    const orange = D.formeDarija('étoile', 'orange', '', false, 'avant'); assert.equal(orange, latin ? 'nejma limouniya' : 'نجمة ليمونية');
    assert.equal(D.formeDarija('rond', 'rouge', 'grand', true, 'avant'), latin ? 'dewwara 7mra kbira me9louba' : 'دوّارة حمرا كبيرة مقلوبة');
    assert.equal(D.formeDarija('triangle', 'bleu', 'petit', true, 'avant'), latin ? 'motllat zre9 sghir me9loub' : 'موتلّات زرق صغير مقلوب');
    const vues = await toutes('B.15', 'dr', 150, question, { niveau: 900 }); assert.ok(vues.length > 5); assert.ok(vues.every((v) => (latin ? !ARABE.test(v) : !LATIN.test(v))), String(vues.find((v) => (latin ? ARABE : LATIN).test(v))));
    const r = await entendre('B.15', 'dr'); assert.ok(r.dits.length && r.dits.every((x) => x.voix === 'dr'), JSON.stringify(r));
  });
  await essai(`${ecriture} : les réponses attendues par l'adulte sont en darija (C.9 en vidéo, G.1, G.7)`, async () => {
    const g7 = await toutes('G.7', 'dr', 200, texteDe); for (const x of D.G7_DR) for (const p of [x.papa, x.maman]) assert.ok(g7.some((v) => nu(v).includes(ecrit(p))), p[k]);
    for (const v of VERBS) assert.equal(AR.verbForAdult(v), D.VERBES_DR[v.id][k]);
  });
  finir();
}

// ---------- Les vrais sons, sans rien d'ajouté : chaque nouvelle phrase joue le son qu'Aziz a accepté (30/12/2026, 17e et 18e passages) ----------
if (passage === 'vrais') {
  const ecriture = process.env.ECRITURE; await langue('dr', ecriture); const { askLine } = await M('modules/jeux-outils.js'); const { createViews } = await M('modules/views.js');
  const VALIDES = JSON.parse(readFileSync(path.join(ROOT, 'tools/sons-valides.json'), 'utf8'));
  const LETTRE = /\p{L}/u; // au premier toucher, l'application réveille le téléphone avec un texte vide : ce n'est pas une parole
  const ecoute = async (geste) => { speech.stopSpeaking(); await attendre(2); journal.length = 0; F.avancerHeure(2000); geste(); await jusque(() => journal.some((x) => LETTRE.test(x.texte)), 600); let n = -1; while (n !== journal.length) { n = journal.length; await attendre(40); } return journal.filter((x) => LETTRE.test(x.texte)); };
  const touche = (bouton) => ecoute(() => bouton.click());
  const acceptes = (dits, quoi) => { assert.ok(dits.length, `${quoi} : muet`); for (const x of dits) assert.ok(x.voix === 'dr' && VALIDES[x.id], `${quoi} : ${JSON.stringify(x)}`); };
  await essai(`${ecriture} : C.9 (45 questions), L.6 (6 demandes) et « triangle » jouent les sons acceptés`, async () => {
    const pool = D.verbesPrets(VERBS); assert.equal(pool.length, 45);
    for (const v of pool) { const q = askLine(exTx(`Qui ${AR.verbLabel(v)} ?`, 'dr')); document.body.replaceChildren(q); const dits = await touche(q.querySelector('button')); acceptes(dits, v.id); assert.ok(memeTexte(dits, `شكون ${D.VERBES_DR[v.id][0]}`), v.id); }
    for (const p of D.DEMANDES_DR) { const q = askLine(D.ecritEnDarija(p)); document.body.replaceChildren(q); const dits = await touche(q.querySelector('button')); acceptes(dits, p[0]); assert.deepEqual(dits.map((x) => x.id), [idDe(p[0])], 'la phrase entière, en un seul son'); }
    for (const mot of ['triangle', D.formeDarija('triangle', 'bleu', 'petit', false, 'avant')]) { const dits = await ecoute(() => speech.sayWordIn(mot, 'dr')); assert.equal(dits[0]?.id, 'jeu-triangle', mot); assert.ok(VALIDES['jeu-triangle'] && dits.every((x) => x.voix === 'dr'), JSON.stringify(dits)); }
  });
  await essai(`${ecriture} : Parler, les phrases rapides touchées une par une, jamais la voix du téléphone`, async () => {
    const etat = { parent: false, modeling: false, cards, cat: 'base', lang: 'dr', twin: null, cols: 4, strip: [], model: [], placeBoards: [], scenes: [] }; const vue = document.createElement('div'); document.body.replaceChildren(vue);
    const app = new Proxy({ state: etat, nav: { state: etat }, photoUrls: new Map(), CORE_CAT: 'base', $: (s) => (/view/.test(s) ? vue : null), tappableCard: () => document.createElement('button'), label: (c) => c.ar || c.fr }, { get: (c, k) => (k in c ? c[k] : () => null), set: (c, k, v) => { c[k] = v; return true; } });
    const rendu = createViews(app).renderTalk() || vue; const boutons = [...rendu.querySelectorAll('button')].filter((x) => /rail-chip|ask-pill/.test(x.className)); const entendus = new Map();
    for (const b of boutons) { const dits = await touche(b); assert.ok(dits.length && dits.every((x) => x.voix === 'dr'), `${b.textContent} : ${JSON.stringify(dits)}`); entendus.set(dits.map((x) => x.texte).join(' '), dits); }
    for (const t of ['تسنى، كنوجد جملتي', 'غير كنضحك', 'شنو الإحساس ديالك؟', 'شنو بغيتي؟', 'شنو كاين']) { assert.ok(entendus.has(t), `« ${t} » : ${[...entendus.keys()]}`); acceptes(entendus.get(t), t); assert.equal(entendus.get(t).length, 1, 'en un seul son'); }
  });
  finir();
}

// ---------- Un seul son manque : « Maman demande : On sort ? » ----------
if (passage === 'un-manque') {
  const ecriture = process.env.ECRITURE; await langue('dr', ecriture);
  await essai(`${ecriture} : L.6, la demande sans son n'est pas posée ; les cinq autres restent en darija`, async () => {
    assert.ok(!speech.aUnSonDarija(D.DEMANDES_DR[3][0]), 'le son manque'); const k = ecriture === 'latin' ? 1 : 0;
    assert.deepEqual((await toutes('L.6', 'dr', 160)).map(nu).sort(), D.DEMANDES_DR.filter((_, i) => i !== 3).map((p) => nu(p[k])).sort());
  });
  finir();
}

// ---------- Passage 1 bis : les nouveaux sons retirés ----------
if (passage === 'sans') {
  await langue('dr');
  await essai('sans son : une question reste entière, comme avant ; le verbe déjà enregistré passe en darija', async () => {
    const vues = (await toutes('C.9', 'dr', 300)).map(nu); assert.ok(vues.length >= 4); let darija = 0; let avant = 0;
    for (const v of VERBS) {
      const a = speech.aUnSonDarija(`شكون ${D.VERBES_DR[v.id][0]}؟`); const q = nu(exTx(`Qui ${AR.verbLabel(v)} ?`, 'dr')); if (a) darija += 1; else avant += 1;
      assert.equal(q, nu(`شكون ${a ? D.VERBES_DR[v.id][0] : AR.verbAvant(v)}`), v.id);
      if (!a) assert.ok(!vues.includes(nu(`شكون ${D.VERBES_DR[v.id][0]}`)), `« ${D.VERBES_DR[v.id][0]} » n'a pas de son : il ne doit pas être demandé`);
    }
    assert.ok(darija >= 17 && avant >= 20, `${darija} en darija, ${avant} comme avant`);
  });
  await essai('sans son, en lettres latines : « Qui fait quoi ? » s’ouvre, seulement avec les verbes prêts ; jamais « Chkoun bab ? », ni une question en lettres arabes', async () => {
    await (await M('modules/texte-arabe.js')).loadArabicTexts(); await langue('dr', 'latin'); const prets = Object.values(D.VERBES_DR).filter(([ar]) => speech.aUnSonDarija(`شكون ${ar}؟`)).map(([, lat]) => nu(`Chkoun ${lat}`));
    try { const vues = await toutes('C.9', 'dr', 300); assert.ok(vues.length >= 4, vues.join()); assert.deepEqual(vues.filter((v) => !prets.includes(nu(v))), []); assert.equal(D.verbesPrets(VERBS).length, prets.length); } finally { await langue('dr'); }
    assert.equal(D.verbesPrets(VERBS).length, VERBS.length, 'en lettres arabes, tous les verbes restent');
  });
  await essai('sans son : C.10 garde ses quatre pronoms, L.4, L.6 et D.3 leurs phrases d’avant, jamais un mélange', async () => {
    assert.equal(D.pronomsVerbes(), null);
    const c10 = await toutes('C.10', 'dr', 200, (el) => String(el.querySelectorAll('.pronoun-tile').length), { niveau: 900 }); assert.deepEqual(c10, ['4']);
    for (const v of (await toutes('L.4', 'dr', 120)).map(nu)) assert.ok(v.endsWith(nu('ما هو الشعور؟')), v);
    const l6 = (await toutes('L.6', 'dr', 120)).map(nu); assert.deepEqual([...l6].sort(), AR.ASKS_AR.map(nu).sort());
    const chansons = D.chansonsDarija(AR.SONGS_AR); assert.deepEqual(chansons.map((c) => c.id), AR.SONGS_AR.map((c) => c.id)); assert.deepEqual(chansons.find((c) => c.id === 'ar-mains'), AR.SONGS_AR.find((c) => c.id === 'ar-mains'), 'il manque trois sons : la chanson entière reste comme avant');
  });
  await essai('sans son : l’adulte lit quand même la réponse attendue en darija', async () => { for (const v of VERBS) assert.equal(AR.verbForAdult(v), D.VERBES_DR[v.id][0]); });
  await essai('sans la liste des sons, rien ne passe en darija au hasard', async () => { S.setActiveLang('fr'); assert.equal(D.ouClassique(['كيجري', 'kayjri'], 'court'), 'court'); });
  finir();
}

// ---------- Passage 1 : les textes eux-mêmes, et les autres langues ----------
await essai('Les 45 verbes des jeux ont leur darija, dans les deux écritures, sans mélange', () => {
  assert.equal(VERBS.length, 45); assert.deepEqual(Object.keys(D.VERBES_DR).sort(), VERBS.map((v) => v.id).sort());
  const paires = [...Object.values(D.VERBES_DR), ...Object.values(D.SITUATIONS_DR), D.SENTIMENT_DR, ...D.DEMANDES_DR, ...D.G7_DR.flatMap((x) => [x.papa, x.maman])];
  for (const [ar, lat] of paires) { assert.ok(ar && lat); assert.ok(!LATIN.test(ar), ar); assert.ok(!ARABE.test(lat), lat); }
  assert.ok(!Object.values(D.VERBES_DR).some(([ar]) => /^ي/.test(ar)), 'plus aucun verbe d’arabe classique');
  assert.equal(new Set(Object.values(D.VERBES_DR).map(([ar]) => ar)).size, 45, 'deux images ne disent jamais le même verbe');
});
await essai('Le féminin s’accorde : le verbe, les dents, les cheveux, les habits', () => {
  const attendu = { mange: 'كتاكل', nage: 'كتعوم', 'se brosse les dents': 'كتغسل سنانها', 'se coiffe': 'كتمشط شعرها', 's’habille': 'كتلبس حوايجها', 'fait du vélo': 'راكبة فالبيكالا' };
  for (const [id, f] of Object.entries(attendu)) assert.equal(D.auFeminin(D.VERBES_DR[id])[0], f);
  assert.equal(D.auFeminin(D.VERBES_DR['se brosse les dents'])[1], 'katghssel snanha'); assert.deepEqual(D.G7_DR.find((x) => x.image === '🧼').maman, ['ماما كتغسل يديها', 'mama katghssel yeddiha']);
});
await essai('Les autres langues ne changent pas : français, arabe de l’école, anglais', async () => {
  for (const [l, verbe] of [['fr', 'applaudit'], ['ar', 'يصفق'], ['en', 'applaudit']]) {
    await langue(l); assert.equal(D.enDarija(), false); assert.equal(D.pronomsVerbes(), null); assert.equal(D.ouClassique(['كيجري', 'kayjri'], 'avant'), 'avant');
    assert.equal(AR.verbForAdult(VERBS.find((v) => v.id === 'applaudit')), verbe); assert.equal(D.formeDarija('rond', 'rouge', '', false, 'avant'), 'avant');
  }
  await langue('ar'); for (const v of (await toutes('L.4', 'ar', 60)).map(nu)) assert.ok(v.endsWith(nu('ما هو الشعور؟')), v);
  await langue('fr'); for (const v of await toutes('C.9', 'fr', 120)) assert.ok(/^Qui .+ \?$/.test(v) && !ARABE.test(v), v);
});
await essai('Chaque phrase du tableau se dit en entier quand ses sons sont là', () => {
  const sons = new Set([...Object.values(index.dr), ...TEXTES].map(nu));
  for (const t of TEXTES) assert.ok(morceauxDarija(t, (x) => (sons.has(nu(x)) ? x : null), []).every((x) => x.file), t);
});
await essai('Chaque nouveau texte a son vrai son, accepté par Aziz', () => {
  const VALIDES = JSON.parse(readFileSync(path.join(ROOT, 'tools/sons-valides.json'), 'utf8')); const parTexte = new Set(Object.values(VALIDES).map(([t]) => nu(t)));
  const reels = new Set(Object.values(index.dr).map(nu)); // une phrase entière, ou ses morceaux (« هيا » + « كتاكل »)
  assert.deepEqual([...TEXTES, 'موتلّات'].filter((t) => !morceauxDarija(t, (x) => (reels.has(nu(x)) && parTexte.has(nu(x)) ? x : null), []).every((x) => x.file)), []);
});
const lancer = (env) => new Promise((ok) => {
  const p = spawn(process.execPath, [ICI], { env: { ...process.env, ...env } }); let s = ''; p.stdout.on('data', (x) => { s += x; }); p.stderr.on('data', (x) => { s += x; });
  p.on('close', (code) => { console.log(s.trim().replace(/\nBONS .*$/, '')); const m = /BONS (\d+) RATES (\d+)/.exec(s); bons += Number(m?.[1] || 0); if (!m || code) rates.push(`passage ${env.PASSAGE} ${env.ECRITURE || ''}`); ok(); });
});
const avec = JSON.stringify({ dr: NOUVEAUX }); const sans = JSON.stringify({ dr: Object.fromEntries(Object.keys(NOUVEAUX).map((id) => [id, null])) });
await Promise.all([lancer({ PASSAGE: 'sans', SONS_EN_PLUS: sans }), lancer({ PASSAGE: 'avec', ECRITURE: 'arabe', SONS_EN_PLUS: avec }), lancer({ PASSAGE: 'avec', ECRITURE: 'latin', SONS_EN_PLUS: avec }),
  ...['arabe', 'latin'].map((ECRITURE) => lancer({ PASSAGE: 'vrais', ECRITURE })),
  ...['arabe', 'latin'].map((ECRITURE) => lancer({ PASSAGE: 'un-manque', ECRITURE, SONS_EN_PLUS: JSON.stringify({ dr: { ...NOUVEAUX, [idDe(D.DEMANDES_DR[3][0])]: null } }) }))]);
quitter(); assert.deepEqual(rejets.map(String), []);
console.log(`\nDarija des jeux : ${bons} essais bons, ${rates.length} ratés.`);
process.exit(rates.length ? 1 : 0);
