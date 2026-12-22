// test-lot-aj.mjs — Lot AJ : règle des lettres (Aziz, 22/12/2026). Nom quand l'enfant épelle, syllabe d'un coup, son tenu dans les jeux de sons.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
for (const s of AR.SOUNDS_AR) {
  assert.equal(s.say, SONS_TENUS[s.letter], `son de ${s.letter}`);
  const lettres = s.say.replace(/[\u064B-\u0652]/g, '').split(' ');
  assert.ok((lettres.length === 1 && lettres[0].length >= 5) || (lettres.length === 3 && new Set(lettres).size === 1), `« ${s.say} » n'est pas tenu`);
}
assert.ok(AR.SYLLABLES_AR.every((s) => s.length === 2 && !NOMS_LETTRES[s]), 'une syllabe se lit d’un coup');
ok(`L AJ-02 — ${AR.SOUNDS_AR.length} sons tenus (« مممممم »), ${AR.SYLLABLES_AR.length} syllabes lues d’un coup (« ما »)`);

// L AJ-03 : aucun jeu ne donne une lettre nue à la voix.
for (const f of ['ex-academic.js', 'ex-online.js', 'ex-next.js', 'ex-writing.js']) {
  const code = read(`modules/${f}`).replace(/\/\/.*$/gm, '');
  assert.ok(!/\bspeak\((?:letter|l)\)/.test(code), `${f} dit une lettre nue`);
  assert.ok(!/targetWord: applyCase\(/.test(code), `${f} : lettre nue après le bravo`);
}
assert.match(read('modules/ex-next.js'), /word: nomLettre\(letter\)/);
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

assert.match(read('sw.js'), /\.\/modules\/lettres-arabe\.js/);
ok('L AJ-05 — le nouveau fichier est gardé dans le téléphone pour le mode hors ligne');
