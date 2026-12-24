// test-lot-aj.mjs — Lot AJ : règle des lettres (Aziz, 22/12/2026). Nom quand l'enfant épelle, syllabe d'un coup, son tenu dans les jeux de sons.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { defaut } from './mesurer-voix.mjs';

const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const mod = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
const ok = (t) => console.log(`✅ ${t}`);

const { nomLettre, NOMS_LETTRES, SONS_TENUS } = await mod('modules/lettres-arabe.js');
const AR = await mod('modules/contenu-arabe.js');

// L AJ-01 : chaque lettre que l'enfant peut rencontrer dans un mot ou un jeu a un nom.
const { CATALOG } = await mod('modules/catalog.js');
const { arabicText } = await mod('modules/ecran-arabe.js');
const { loadArabicTexts } = await mod('modules/texte-arabe.js');
await loadArabicTexts();
const { setActiveLang } = await mod('modules/section-i18n.js');
const vues = new Set([...AR.LETTERS_AR, ...AR.ALPHABET_AR, ...AR.LETTER_FORMS_AR, ...AR.ECHO_WORDS_AR.flatMap((w) => [...w.fr])]);
for (const code of ['dr', 'ar']) { setActiveLang(code); for (const c of CATALOG) for (const l of String(arabicText(c.fr))) vues.add(l); }
setActiveLang('fr');
const arabes = [...vues].filter((l) => /^[\u0621-\u064A\u0671]$/.test(l) && l !== 'ـ');
assert.ok(arabes.length >= 30, `${arabes.length} lettres rencontrées`);
for (const l of arabes) assert.match(nomLettre(l), /^(حرف ال\S+|تاء مربوطة|ألف مقصورة)$/, `lettre sans nom : ${l}`);
assert.equal(nomLettre('م'), 'حرف الميم'); assert.equal(nomLettre('زَ'), 'حرف الزاي'); assert.equal(nomLettre('شـ'), 'حرف الشين');
for (const autre of ['M', 'a', 'ما', '7', '']) assert.equal(nomLettre(autre), autre, `« ${autre} » ne change pas`);
ok(`L AJ-01 — ${arabes.length} lettres arabes rencontrées dans les mots et les jeux : toutes ont leur nom ; le reste ne change pas`);

// L AJ-02 : Q.2 fait entendre un son tenu, jamais une syllabe ni un nom ; la syllabe reste la syllabe.
assert.ok(AR.SOUNDS_AR.length >= 10 && AR.SYLLABLES_AR.length >= 10, 'sons et syllabes présents');
for (const s of AR.SOUNDS_AR) {
  assert.equal(s.say, SONS_TENUS[s.letter], `son de ${s.letter}`);
  const lettres = s.say.replace(/[\u064B-\u0652]/g, '').split(' ');
  assert.ok((lettres.length === 1 && lettres[0].length >= 4) || (lettres.length === 3 && new Set(lettres).size === 1), `« ${s.say} » n'est pas tenu`);
}
assert.ok(AR.SYLLABLES_AR.every((s) => s.length === 2 && !NOMS_LETTRES[s]), 'une syllabe se lit d’un coup');
ok(`L AJ-02 — ${AR.SOUNDS_AR.length} sons tenus (« مممممم »), ${AR.SYLLABLES_AR.length} syllabes lues d’un coup (« ما »)`);

// L AJ-03 : aucun jeu ne donne une lettre nue à la voix.
for (const f of ['ex-academic.js', 'ex-online.js', 'ex-online-mots.js', 'ex-next.js', 'ex-next-ecole.js', 'jeux-outils.js', 'ex-writing.js']) {
  const code = read(`modules/${f}`).replace(/\/\/.*$/gm, '');
  assert.ok(!/\b(?:speak|direBientot)\((?:letter|lettre|l)\s*[,)]/.test(code), `${f} dit une lettre nue`);
  assert.ok(!/targetWord: applyCase\(/.test(code), `${f} : lettre nue après le bravo`);
}
assert.match(read('modules/ex-next-ecole.js'), /word: nomLettre\(letter\)/);
ok('L AJ-03 — épeler, montrer une lettre, chercher une lettre : la voix reçoit toujours le nom');

// L AJ-04 : « ز » ne prend plus le son de « زَ », ni « كِـ » celui de « كُـ » ; un mot garde son son.
const index = { 'dit-1': 'زَ', 'dit-2': 'كُـ', 'dit-3': 'حرف الزاي', 'w-gp': 'جدّ', 'w-serieux': 'جد', 'c-dans': 'ف', 'jeu-main': 'يدّ', 'dit-4': 'دَة' };
globalThis.fetch = async () => new Response(JSON.stringify({ fr: {}, dr: index }), { status: 200 });
const speech = await mod('speech.js');
await speech.loadDefaultVoices();
const son = (ar) => (speech.defaultVoiceUrl({ fr: 'x', ar }, 'dr') || '').replace(/.*\/|\.mp3/g, '');
for (const [ar, id] of [['زَ', 'dit-1'], ['ز', ''], ['زِ', ''], ['كُـ', 'dit-2'], ['كُ', 'dit-2'], ['كِـ', ''], ['ك', ''], ['حرف الزاي', 'dit-3'], ['جد', 'w-serieux'], ['جدّ', 'w-gp'], ['ف', 'c-dans'], ['يد', 'jeu-main'], ['دة', 'dit-4']]) {
  assert.equal(son(ar), id, `« ${ar} »`);
}
ok('L AJ-04 — une syllabe courte ne prend jamais le son d’une autre voyelle, une lettre seule jamais celui d’une syllabe');

// L AJ-06 : aucun son coupé ou trop court n'entre dans l'application. La mesure suit l'empreinte : un son changé doit être remesuré.
const livre = JSON.parse(read('voix/index.json')); const mesures = JSON.parse(read('tools/mesures-voix.json'));
const A_REFAIRE = new Set(Object.keys(JSON.parse(read('tools/voix-a-refaire.json')))); // un son abîmé attend ici son remplaçant (sixième passage)
const coupes = [];
for (const [id, texte] of Object.entries(livre.dr)) {
  assert.equal(mesures[id]?.[0], livre.h[id], `${id} : son non mesuré (node tools/mesurer-voix.mjs)`);
  const mal = defaut(texte, mesures[id].slice(1)); if (mal) coupes.push(id);
  assert.ok(!mal || A_REFAIRE.has(id), `${id} « ${texte} » : ${mal}`);
}
for (const id of A_REFAIRE) assert.ok(coupes.includes(id), `${id} est réparé : le retirer de la liste`);
assert.equal(defaut('حرف الحاء', [0.31, 0]), 'trop court pour son texte'); assert.equal(defaut('عالي', [0.42, 0.68]), 'coupé net à la fin'); assert.equal(defaut('حرف الباء', [1.4, 0]), '');
assert.equal(defaut('موتو', [0.6, 0, 1.13]), 'mot coupé en deux'); assert.equal(defaut('طلب المساعدة', [1.5, 0, 0.79]), '', 'un silence entre deux mots est normal');
// 24/12 (Aziz : « travaille sur les 600 anciennes phrases [qui] ont encore un silence au milieu ») : une phrase sans virgule ni point au milieu ne s'arrête
// pas plus d'une demi-seconde. Un son qu'il a accepté reste comme il l'a entendu. Pour raccourcir : tools/raccourcir-silences.py, sans recompresser la voix.
const acceptes = JSON.parse(read('tools/sons-valides.json'));
const longs = Object.entries(livre.dr).filter(([id, texte]) => !acceptes[id] && /\S\s+\S/.test(texte) && !/[،,.:؛؟?!…]\s*\S/.test(texte) && mesures[id][3] > 0.5).map(([id]) => id);
assert.deepEqual(longs, [], 'silence trop long au milieu : python3 tools/raccourcir-silences.py');
// 24/12 11:47 (Aziz : « Vitesse 2 ») : les anciennes phrases se disent au même débit que celles qu'il a acceptées. Réglage : tools/regler-debit.py.
const debits = (gardes) => Object.entries(livre.dr).filter(([id, texte]) => /\S\s+\S/.test(texte) && Boolean(acceptes[id]) === gardes).map(([id, texte]) => texte.replace(/[^\u0621-\u064A\u0686\u06A4\u06AD]/g, '').length / mesures[id][1]).sort((a, b) => a - b);
const milieu = (liste) => liste[Math.floor(liste.length / 2)];
const [dAcceptees, dAnciennes] = [milieu(debits(true)), milieu(debits(false))];
assert.ok(dAnciennes >= dAcceptees * 0.9, `anciennes phrases trop lentes : ${dAnciennes.toFixed(1)} lettres par seconde contre ${dAcceptees.toFixed(1)} (python3 tools/regler-debit.py)`);
ok(`L AJ-06 — ${Object.keys(livre.dr).length} sons darija mesurés, ${coupes.length} défauts connus en attente d’un nouveau son, aucun autre`);

assert.match(read('sw.js'), /\.\/modules\/lettres-arabe\.js/);
ok('L AJ-05 — le nouveau fichier est gardé dans le téléphone pour le mode hors ligne');

// L AJ-07 : les images d'étapes choisies par Aziz. Chaque image du sommaire existe et est gardée hors ligne.
const mulberry = JSON.parse(read('assets/mulberry/index.json')); const garde = new Set(Object.values(JSON.parse(read('assets/manifest.json'))).flat());
const CHOISIES = { 'mettre-un-petit-pois-de-dentifrice': 'toothpaste.svg', 'rincer-et-essuyer-les-mains': 'wash_hands___to.svg', 'fermer-le-robinet': 'tap_closed.svg', 'fermer-le-robinet-et-sortir-doucement': 'tap_closed.svg', 'fermer-le-robinet-sans-gaspiller-l-eau': 'tap_closed.svg', 'se-laver-les-mains|🙌': 'wash_hands___to.svg' };
for (const [mot, image] of Object.entries(CHOISIES)) assert.equal(mulberry.words[mot], image, `${mot} : image attendue ${image}`);
for (const image of new Set([...Object.values(mulberry.words), ...Object.values(mulberry.emoji)])) { assert.ok(read(`assets/mulberry/${image}`).includes('<svg'), image); assert.ok(garde.has(`mulberry/${image}`.replace('mulberry/../', '')), `${image} n’est pas gardée hors ligne`); }
assert.match(read('assets/mulberry/LICENSE.txt'), /tap_closed\.svg/); assert.match(read('modules/about.js'), /robinet fermé/);
ok('L AJ-07 — dentifrice, mains sous l’eau et robinet fermé : images en place, sources citées, gardées hors ligne');

// L AK-01 : partout où une étape ferme l'eau, l'image est le robinet fermé (jamais l'eau qui coule, jamais un panneau).
const cle = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fermer = new Set(['content', 'ex-schedule', 'ex-hygiene'].flatMap((f) => [...read(`modules/${f}.js`).matchAll(/'(Fermer (?:le robinet|l’eau)[^']*)'/g)].map((m) => m[1])));
assert.ok(fermer.size >= 3);
for (const etape of fermer) assert.equal(mulberry.words[cle(etape)], 'tap_closed.svg', `« ${etape} » doit montrer le robinet fermé`);
ok(`L AK-01 — robinet fermé pour ${fermer.size} étapes : ${[...fermer].join(', ')}`);
