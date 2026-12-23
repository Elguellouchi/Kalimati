#!/usr/bin/env node
// Lot AE (v10.99) — en darija et en arabe, plus un mot de français : ni à l'écran, ni dans la voix.
// Tests sans navigateur : moteur de texte, contenus arabes des jeux de lettres et de mots, précache.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const ok = (msg) => console.log(`✅ ${msg}`);
const LATIN = /[A-Za-z\u00C0-\u024F]{2,}/;

const t = await load('modules/texte-arabe.js');
assert.equal(t.toArabic('Retour'), 'Retour', 'sans les tables chargées, rien ne change');
assert.equal(await t.loadArabicTexts(), true);

// L AE-01 : phrases entières, décor gardé, morceaux variables, pluriels français retirés.
const cases = [
  ['À toi !', 'دورك!'], ['← Retour', '← رجوع'], ['🖨️ Imprimer', '🖨️ طباعة'],
  ['2 bulles éclatées 🫧', 'الفقاعات التي فرقعتها: 2 🫧'], ['وري: facteur', 'وري: فاكتور'], ['Je veux', 'بغيت'], ['Bravo ! pomme', 'برافو! تفاح'], ['abeille', 'نحلة'],
];
for (const [fr, ar] of cases) assert.equal(t.toArabic(fr, 'dr'), ar, fr);
for (const fr of ['Papa · Maman', 'Bravo ! pomme', 'Précision 80 %. On recommence doucement, la forme reste la même.', 'Prochain passage dans 5 min', 'Aide-moi', 'Choisis une activité avec Lina']) {
  const said = t.toArabic(fr, 'dr').replace('Lina', '');
  assert.ok(!LATIN.test(said), `reste du français : ${fr} → ${said}`);
}
assert.equal(t.toArabic('PAPA', 'dr'), 'PAPA', 'un mot en capitales à épeler reste tel quel');
assert.equal(t.toArabic('Lina', 'dr'), 'Lina', 'un prénom reste tel quel');
ok('L AE-01 — textes français → arabe : phrases, émojis gardés, nombres, prénoms et lettres à lire respectés');

// L AE-02 : tables saines (aucun français dans la réponse, mêmes morceaux variables, aucune clé en double).
const ALLOWED = /\b(?:PDF|QR|PECS|WhatsApp|GitHub|Wi-Fi|WiFi|iPhone|iPad|Android|Chrome|Safari|ARASAAC|iOS|ATEC|ABC|CSV|Kalimati|OpenAI|PMID \d+|DOI [\w./-]+|KALI(?:-[\w-]+)?|CC BY(?:-[A-Z]+)* ?[\d.]*|Sergio Palao|Meta MMS|MIT|Piper|rhasspy|[A-Z]\.\d+)\b/g;
const seen = new Set();
let total = 0;
const parts = fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => /^textes-ar-\d+\.js$/.test(f));
for (const file of parts) {
  const { TEXTES } = await load(`modules/${file}`);
  for (const [fr, ar] of TEXTES) {
    total += 1;
    assert.ok(!seen.has(fr), `en double : ${fr}`); seen.add(fr);
    assert.ok(/[\u0600-\u06FF]/.test(ar) || !/[\p{L}]/u.test(ar.replace(/\{\d\}/g, '')), `pas d’arabe : ${fr} → ${ar}`);
    assert.ok(!LATIN.test(ar.replace(ALLOWED, '').replace(/\{\d\}/g, '')), `français dans la traduction : ${fr} → ${ar}`);
    const marks = (s) => new Set(s.match(/\{\d\}/g) || []);
    for (const m of marks(ar)) assert.ok(marks(fr).has(m), `morceau variable inventé : ${fr} → ${ar}`);
    // Seul un « s » de pluriel (« mot{1} ») peut disparaître en arabe.
    for (const m of marks(fr)) assert.ok(marks(ar).has(m) || new RegExp(`[\\p{L})]\\${m.replace('}', '\\}')}`, 'u').test(fr), `morceau variable perdu : ${fr} → ${ar}`);
  }
  assert.ok(read('sw.js').includes(`'./modules/${file}'`), `${file} précaché`);
}
assert.match(read('modules/texte-arabe.js'), new RegExp(`const PARTS = ${parts.length};`), 'nombre de parties à jour');
ok(`L AE-02 — ${total} textes arabes sains, dans ${parts.length} fichiers précachés`);

// L AE-03 : dans les langues sans arabe, rien ne bouge.
const { setActiveLang } = await load('modules/section-i18n.js');
const { setDarijaScript } = await load('modules/languages.js');
const screen = await load('modules/ecran-arabe.js');
assert.equal(screen.arabicText('Retour', 'fr'), 'Retour');
assert.equal(screen.arabicText('Retour', 'en'), 'Retour');
setDarijaScript('latin');
assert.equal(screen.wantsArabic('dr'), false, 'darija en lettres latines : écran inchangé');
setDarijaScript('arabe');
assert.equal(screen.arabicText('Retour', 'dr'), 'رجوع');
ok('L AE-03 — français, autres langues et darija en lettres latines : aucun changement');

// L AE-04 : jeux de langue avec un vrai contenu arabe.
const c = await load('modules/contenu-arabe.js');
setActiveLang('fr');
assert.equal(c.inArabic(), false);
assert.equal(c.pickContent('a', 'b'), 'a');
setActiveLang('dr');
assert.equal(c.inArabic(), true);
const strip = (s) => s.replace(/[\u064B-\u0652ـ]/g, '').replace(/أ|إ|آ/g, 'ا');
for (const w of c.ECHO_WORDS_AR) assert.ok(w.syllables.length >= 2 && w.syllables.every((s) => /^[\u0621-\u0652ـ]+$/.test(s)) && w.emoji, w.id);
for (const w of c.ECHO_WORDS_AR) {
  const joined = strip(w.syllables.join('')); const word = strip(w.fr);
  const dedupe = (s) => s.replace(/(.)\1/g, '$1');
  assert.equal(dedupe(joined), dedupe(word), `syllabes de ${w.fr}`);
}
assert.ok(c.LONG_WORDS_AR.length >= 12);
assert.equal(new Set(c.ALPHABET_AR).size, 28, '28 lettres');
assert.equal(c.shapeWords('rond', 'rouge', 'grand'), 'دائرة حمراء كبيرة', 'accord au féminin');
assert.equal(c.shapeWords('carré', 'rouge', 'petit', true), 'مربع أحمر صغير مقلوب');
const { ECHO_WORDS } = await load('modules/content.js');
const { wordsOfSyllables } = await load('modules/atelier-syllabes.js');
assert.ok(wordsOfSyllables(3).length > 0 && wordsOfSyllables(3).every((w) => c.ECHO_WORDS_AR.includes(w)), 'atelier syllabes : que des mots arabes');
assert.ok(ECHO_WORDS.length > 50);
setActiveLang('fr');
ok(`L AE-04 — lettres, syllabes, ${c.ECHO_WORDS_AR.length} mots, phrases et formes : contenu arabe accordé`);

// L AE-05 : pannes réparées pendant la vérification bouton par bouton.
const { pronounVerb } = await load('modules/contenu-niveaux.js');
assert.equal(pronounVerb('elles', 'tire'), 'elles tirent');
assert.equal(pronounVerb('ils', 'se lave'), 'ils se lavent');
assert.equal(pronounVerb('ils', 'court'), 'ils courent');
assert.equal(pronounVerb('il', 'mange'), 'il mange');
assert.ok(!/EMOTIONS\.find\(\(x\) => x\.id === rPick/.test(read('modules/ex-next.js')), 'D.5 : émotion tirée une seule fois');
assert.ok(!/setTimeout\(\(\) => e\.currentTarget/.test(read('modules/ex-online-mots.js')), 'T.3 : carte gardée avant le délai');
const voices = JSON.parse(read('voix/index.json'));
for (const l of ['fr', 'dr']) for (const id of Object.keys(voices[l])) assert.ok(fs.existsSync(path.join(ROOT, `voix/${l}/${id}.mp3`)), `son annoncé mais absent : ${l}/${id}`);
ok('L AE-05 — pluriels de C.10, D.5, T.3 et sons absents : réparés');

// L AE-06 : dans un jeu en darija, deux images n'ont jamais le même mot (balle et ballon : كورة).
const { sansHomonymes } = await load('modules/ecran-arabe.js');
const { darijaOf } = await load('modules/word-lang.js');
const { CATALOG } = await load('modules/catalog.js');
const uniques = sansHomonymes(CATALOG, 'dr').map((x) => (darijaOf(x.fr, x.id) || { ar: x.fr }).ar);
assert.equal(new Set(uniques).size, uniques.length);
assert.ok(uniques.length < CATALOG.length && uniques.length > CATALOG.length - 20);
assert.equal(sansHomonymes(CATALOG, 'fr'), CATALOG);
ok(`L AE-06 — ${uniques.length} mots darija tous différents dans les jeux`);

// L AE-07 : les nombres se disent en darija, jamais par la voix française.
const { numbersInDarija } = await load('modules/word-lang.js');
assert.equal(numbersInDarija('2'), 'جوج');
assert.equal(numbersInDarija('2 زايد 1، شحال بالكل؟'), 'جوج زايد واحد، شحال بالكل؟');
assert.equal(numbersInDarija('20'), 'عشرين');
assert.equal(numbersInDarija('v10.99 · 35 · 12:30 · 0,5 · 10%'), 'v10.99 · 35 · 12:30 · 0,5 · 10%');
ok('L AE-07 — nombres de 0 à 20 dits en darija');

// L AE-08 : en français, chaque mot du catalogue garde le bon petit mot, et rien ne suppose une fille.
const { unMot, leMot, dePersonne } = await load('modules/articles-fr.js');
const word = (fr) => CATALOG.find((c) => c.fr === fr);
assert.deepEqual(['jus', 'eau', 'tomate', 'petits pois', 'yaourt', 'soleil', 'rouge'].map((x) => unMot(word(x))), ['du jus', 'de l’eau', 'une tomate', 'des petits pois', 'un yaourt', 'le soleil', 'rouge']);
assert.deepEqual(['âne', 'hamster', 'horloge', 'lunettes', 'vache'].map((x) => leMot(word(x))), ['l’âne', 'le hamster', 'l’horloge', 'les lunettes', 'la vache']);
assert.deepEqual(['le thérapeute', 'Maman', 'Amira'].map(dePersonne), ['du thérapeute', 'de Maman', 'd’Amira']);
for (const file of ['modules/content.js', 'modules/goals.js', 'modules/ex-next.js', 'modules/ex-ortho.js', 'modules/atec.js', 'modules/section-i18n.js']) assert.doesNotMatch(read(file), /toute seule|est tombée sur le genou|sent-elle|Elle a dit/, file);
ok('L AE-08 — articles français justes, phrases neutres fille ou garçon');

// L AE-09 : un mot arabe s'épelle de droite à gauche ; les flèches entre deux images suivent la lecture.
const { wordDir } = await load('modules/util.js');
assert.deepEqual(['ماما', 'MAMAN', 'نحلة'].map(wordDir), ['rtl', 'ltr', 'rtl']);
assert.doesNotMatch(read('style.css'), /\.spell-row \{ direction: ltr/);
for (const file of ['modules/ex-online-mots.js', 'modules/ex-academic.js']) assert.match(read(file), /wordDir\(word\)/);
for (const file of ['modules/ex-next.js', 'modules/ex-coop.js', 'modules/ex-verbal.js']) assert.match(read(file), /fleche-sens/);
assert.match(read('style.css'), /\[dir="rtl"\] \.app-icon\.icone-retour \{ transform: scaleX\(-1\)/);
assert.match(read('modules/ui-icons.js'), /icone-retour/);
ok('L AE-09 — lettres et flèches dans le sens de lecture');

// L AE-10 : en arabe, « construire » et « épeler un mot » gardent l'image du mot (savon = un savon, pas des mains).
const { asPicture } = await load('modules/images-jeux.js');
assert.deepEqual(asPicture({ emoji: '🧼', mot: 'savon', fr: 'صابون' }), { emoji: '🧼', word: 'savon' });
assert.deepEqual(asPicture({ emoji: '🧼', fr: 'savon' }), { emoji: '🧼', word: 'savon' });
assert.match(read('modules/ex-online-mots.js'), /mot: c\.fr, fr: AR\.arabicOneWord/);
ok('L AE-10 — image du mot gardée en arabe');

// L AE-11, puis Lot AF : chaque son darija a son empreinte dans l'adresse ; un son refait n'est jamais remplacé par l'ancien.
const swText = read('sw.js');
const { empreintesDarija } = await load('tools/empreintes-voix.mjs');
assert.deepEqual(voices.h, empreintesDarija(voices), 'empreintes à refaire : node tools/empreintes-voix.mjs');
assert.match(swText, /\?h=\$\{index\.h\[id\]\}/);
assert.match(read('speech.js'), /\?h=\$\{mark\}/);
ok('L AE-11 — voix darija renouvelées sur les téléphones installés');

// L AE-12 : aucun mot arabe ne contient de lettre russe, latine ou autre (« plafond » s'écrivait « بلاфон »).
for (const file of ['modules/game-words-dr.js', 'voix/index.json', ...fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => /^lexique-words-\d+\.js$/.test(f)).map((f) => `modules/${f}`)]) assert.doesNotMatch(read(file), /[\u0400-\u04FF]/, file);
const { GAME_WORDS_DR } = await load('modules/game-words-dr.js');
const { LEXIQUE } = await load('modules/lexique-data.js');
const AUTRE_LETTRE = /(?![\u0600-\u06FF])\p{L}/u;
// Le code d'un exercice (« D.1 ») s'écrit pareil dans toutes les langues : c'est le seul texte latin admis, seul et entier.
const sansCode = (t) => t.replace(/(?<![\p{L}\p{N}])[A-Z]\.\d{1,2}(?![\p{L}\p{N}])/gu, '');
assert.ok(AUTRE_LETTRE.test('بلاфон') && AUTRE_LETTRE.test('بلاfون') && !AUTRE_LETTRE.test('بلافون'), 'le contrôle reconnaît une lettre étrangère');
assert.ok(!AUTRE_LETTRE.test(sansCode('محاولة D.1 مسجلة')) && AUTRE_LETTRE.test(sansCode('بلاD.1فون')) && AUTRE_LETTRE.test(sansCode('محاولة D مسجلة')), 'seul un code d’exercice entier est admis');
const motsArabes = [...Object.values(GAME_WORDS_DR).map((x) => x[0]), ...LEXIQUE.words.flatMap((w) => [w.drAr, w.arStandard]), ...Object.values(voices.dr)].filter(Boolean);
assert.ok(motsArabes.length > 4000, `${motsArabes.length} mots lus`);
for (const mot of motsArabes) assert.doesNotMatch(sansCode(mot), AUTRE_LETTRE, `lettre étrangère dans « ${mot} »`);
ok('L AE-12 — pas de lettre étrangère dans les mots darija');
