#!/usr/bin/env node
// Lot AL, groupe A15 — jeux de tri et paires, émotions, coin calme, imitation, histoires, ateliers et consignes.
// Node pur, sans dépendance. Chaque contrôle porte l'identifiant de l'erreur corrigée.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(`../${rel}`);
const source = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
let count = 0;
async function check(name, fn) { await fn(); count += 1; console.log(`✅ ${name}`); }

const langues = await load('modules/languages.js');
const section = await load('modules/section-i18n.js');
const enLangue = (lang, script = 'arabe') => { section.setActiveLang(lang); langues.setDarijaScript(script); };
const LATIN = /[A-Za-zÀ-ÿ]{2,}/;
const { CATALOG, GROUPS, FUNCTIONS } = await load('modules/catalog.js');
await (await load('modules/texte-arabe.js')).loadArabicTexts();

// ---------- Tri et paires ----------
await check('A15-01, A15-02 : aucun objet n’a deux bonnes boîtes, aucun dessin n’est dans deux boîtes', async () => {
  const { boitesSansCommun, boitesVoisines, boitesEloignees, objetsDesBoites } = await load('modules/tri-boites.js');
  let graine = 7;
  const rand = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
  let tirages = 0;
  for (const pool of [GROUPS, FUNCTIONS]) {
    assert.ok(pool.length >= 4, 'boîtes lues dans le catalogue');
    for (let i = 0; i < 400; i += 1) {
      for (const choisir of [boitesVoisines, boitesEloignees]) {
        const boites = choisir(pool, 2 + (i % 3), rand);
        assert.ok(boites.length >= 2 && boitesSansCommun(boites), 'deux boîtes au moins, sans objet commun');
        const objets = objetsDesBoites(boites, 3, rand);
        const parDessin = new Map();
        for (const o of objets) { if (parDessin.has(o.emoji)) assert.equal(parDessin.get(o.emoji), o.bin, `${o.fr} : même dessin dans deux boîtes`); parDessin.set(o.emoji, o.bin); }
        tirages += 1;
      }
    }
  }
  assert.equal(tirages, 1600);
});

await check('A15-03 : « Qu’est-ce qui va avec ? » ne propose jamais une deuxième bonne réponse', async () => {
  const { autresReponses } = await load('modules/ex-visual.js');
  const { PAIRS } = await load('modules/content.js');
  for (const pair of PAIRS) {
    const justes = PAIRS.filter((x) => x.a.fr === pair.a.fr).map((x) => x.b.fr);
    const pieges = autresReponses(pair);
    assert.ok(pieges.length >= 7, `${pair.a.fr} : assez de pièges pour huit images`);
    assert.deepEqual(pieges.filter((x) => justes.includes(x.b.fr)).map((x) => x.b.fr), [], pair.a.fr);
  }
});

// ---------- Émotions et coin calme ----------
const emo = await load('modules/section-i18n-emotions.js');
await check('A15-55, A15-58, A15-59 : coin calme, moyens de se calmer et « Je suis… » dans les 8 autres langues', () => {
  for (const [nom, table] of Object.entries({ TEXTES_CALME: emo.TEXTES_CALME, MOYENS_DE_CALME: emo.MOYENS_DE_CALME })) {
    for (const ligne of table) {
      assert.equal(ligne.length, 1 + emo.LANGUES_TRADUITES.length, `${nom} : ${ligne[0]}`);
      const trous = (t) => [...String(t).matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
      for (const t of ligne.slice(1).flat()) { assert.ok(t && t.trim(), `${nom} vide : ${ligne[0]}`); assert.equal(trous(t), trous(ligne[0]), `${nom} : ${t}`); }
    }
  }
  assert.equal(emo.texteCalme('😌 Je suis calme', 'en'), '😌 I am calm');
  assert.equal(emo.texteCalme('{n} secondes', 'fr', { n: 4 }), '4 secondes');
  for (const lang of [...emo.LANGUES_TRADUITES, 'ar']) for (const id of ['content', 'triste', 'colere', 'peur', 'fatigue']) for (const force of [null, 'peu', 'moyen', 'beaucoup']) {
    const dite = emo.phraseEmotion(id, force, lang);
    assert.ok(dite && !/\{|undefined/.test(dite), `${lang} ${id} ${force} : ${dite}`);
  }
  assert.equal(emo.phraseEmotion('peur', null, 'shi'), null, 'l’amazigh n’est pas inventé');
  // Tout texte du coin calme passé à T(…) est dans la table.
  const connus = new Set(emo.TEXTES_CALME.map((l) => l[0]));
  for (const [, t] of source('modules/calm.js').matchAll(/\b(?:T|texteCalme)\('([^']+)'/g)) assert.ok(connus.has(t.replace(/^[^\p{L}{]*/u, '').replace(/[^\p{L}\p{P}]*$/u, '')), `sans traduction : ${t}`);
});

// ---------- Caméra et micro ----------
await check('A15-08, 16, 19, 43 : caméra et micro seulement par les briques communes, fermés quand on quitte', () => {
  for (const f of ['ex-emotions', 'ex-imitation', 'atelier-miroir', 'stories']) {
    const s = source(`modules/${f}.js`);
    assert.ok(!/getUserMedia\(|startRecording|startListening/.test(s), `${f} : ouverture directe`);
    const crees = [...s.matchAll(/const (\w+) = creer(?:Micro|Camera)\(/g)].map((m) => m[1]);
    assert.ok(crees.length, `${f} : aucune brique`);
    assert.ok(/onCleanup/.test(s), `${f} : rien à la fermeture`);
    for (const nom of crees) assert.ok(new RegExp(`\\b${nom}\\.fermer\\(\\)|\\b${nom}\\.fermer\\b`).test(s), `${f} : ${nom} jamais fermé`);
  }
});

// ---------- Histoires ----------
const { DEFAULT_STORIES, histoiresRemises } = await load('modules/stories.js');
await check('A15-45 : remettre les histoires garde celles du parent et les voix dont la phrase existe encore', () => {
  const voix = (t) => new Blob([t], { type: 'audio/webm' });
  const enregistrees = DEFAULT_STORIES();
  const [docteur] = enregistrees;
  docteur.masquee = true;
  docteur.pages[1].audio = voix('maman');
  docteur.pages[2].text = 'Phrase changée par Papa.';
  docteur.pages[2].audio = voix('papa');
  docteur.pages.reverse();
  const perso = { id: 'story-1', title: 'La piscine', emoji: '🏊', pages: [{ text: 'Je nage.', audio: voix('moi') }] };
  const { stories, voixPerdues } = histoiresRemises([perso, ...enregistrees]);
  assert.equal(voixPerdues, 1, 'la voix de la phrase changée est annoncée');
  assert.equal(stories.find((s) => s.id === 'story-1'), perso, 'histoire du parent intacte');
  const remise = stories.find((s) => s.id === 'docteur');
  assert.equal(remise.masquee, false);
  assert.ok(Number.isFinite(remise.updatedAt), 'la date dit aux autres téléphones que l’histoire a changé');
  assert.deepEqual(remise.pages.map((p) => p.text), DEFAULT_STORIES()[0].pages.map((p) => p.text));
  assert.deepEqual(remise.pages.map((p) => Boolean(p.audio)), DEFAULT_STORIES()[0].pages.map((_, i) => i === 1));
  assert.deepEqual(remise.pages.map((p) => p.pid), DEFAULT_STORIES()[0].pages.map((_, i) => String(i)), 'la photo d’une page garde sa clé');
});

// ---------- Consignes ----------
const { exTx, missingExTranslations, clearMissingExTranslations } = await load('modules/ex-i18n.js');
const { displayWord } = await load('modules/word-lang.js');
const { getErrorLogSnapshot } = await load('modules/error-log.js');
await check('A15-27 : une consigne complétée en arabe n’est plus notée comme un manque', () => {
  enLangue('dr'); clearMissingExTranslations();
  for (const c of CATALOG) { const dit = exTx(`Touche « ${c.fr} », puis « chat »`, 'dr'); assert.ok(!LATIN.test(dit), dit); }
  assert.deepEqual(missingExTranslations(), []);
  assert.match(exTx('Écris le mot : eau', 'dr'), /eau$/, 'le mot à écrire garde sa langue');
  assert.deepEqual(missingExTranslations(), []);
});
await check('T01-41 : une consigne déjà écrite en arabe (jeux de lettres) n’est pas notée comme un manque ; une vraie phrase française l’est', () => {
  for (const code of ['dr', 'ar']) {
    enLangue(code); clearMissingExTranslations();
    assert.equal(exTx('فين حرف ح في أول الكلمة؟', code), 'فين حرف ح في أول الكلمة؟');
    assert.deepEqual(missingExTranslations(), [], code);
    exTx('zorglub parle à son voisin', code);
    assert.equal(missingExTranslations().length, 1, `${code} : le vrai manque est noté`);
  }
});
await check('A17-01 : le journal reçoit la tournure ou un code, jamais la phrase', () => {
  enLangue('dr'); clearMissingExTranslations();
  exTx('Fais comme moi : zorglub zorglub', 'dr'); exTx('zorglub parle à son voisin', 'dr');
  const snap = getErrorLogSnapshot(); const lignes = (Array.isArray(snap) ? snap : snap.entries).map((e) => e.detail).filter((d) => /ex_i18n_manquant/.test(d));
  assert.ok(lignes.some((d) => /Fais comme moi : …/.test(d)), lignes.join('\n'));
  assert.ok(!lignes.some((d) => /zorglub/i.test(d)), lignes.join('\n'));
});
await check('A15-31 : en lettres latines, un mot qui manque fait passer toute la consigne en lettres arabes', () => {
  enLangue('dr', 'latin');
  assert.equal(exTx('Touche « chat », puis « pomme »', 'dr'), 'N9isso « mch », mn ba3d « Teffah »');
  for (const t of ['Montre-moi ce qui sert à couper', 'Montre : le chat sur la boîte', 'Remets les étapes dans l’ordre']) assert.ok(!LATIN.test(exTx(t, 'dr')), `${t} → ${exTx(t, 'dr')}`);
  for (const g of [...GROUPS, ...FUNCTIONS]) { const mot = g.label.toLowerCase(); const dit = exTx(`Montre-moi ${mot}`, 'dr'); assert.ok(!dit.includes(mot) && !(LATIN.test(dit) && /[\u0600-\u06FF]/.test(dit)), dit); }
  assert.equal(langues.getDarijaScript(), 'latin', 'le choix de la famille est remis');
  // 11.21 : les lettres à poser sont arabes dans les deux écritures ; le mot demandé est donc en darija, plus en français.
  assert.equal(exTx('Écris le mot : eau', 'dr'), `Nketbou l-kelma : ${displayWord('eau', 'dr', 'latin')}`);
  assert.ok(!/ eau$/.test(exTx('Écris le mot : eau', 'dr')));
  enLangue('fr');
});
await check('A12-03 : « sur la boîte » n’est plus « d’une boîte » en arabe', () => {
  enLangue('ar');
  const dit = exTx('Montre : chat sur la boîte', 'ar');
  assert.ok(!LATIN.test(dit) && !/من علبة/.test(dit) && /على|فوق/.test(dit), dit);
  enLangue('fr');
});

// ---------- Fichiers servis hors ligne ----------
await check('Les deux nouveaux fichiers sont gardés pour le hors-ligne', () => {
  for (const f of ['tri-boites', 'section-i18n-emotions']) assert.ok(source('sw.js').includes(`./modules/${f}.js`), f);
});

console.log(`\ntest-lot-al-a15 : OK (${count} vérifications).`);
process.exit(0);
