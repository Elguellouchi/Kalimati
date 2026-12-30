// word-lang.js — Lot AD : chaque mot est dit par la voix de sa langue, et montré dans la langue de l'enfant.
// Problème corrigé (iPhone, mode darija) : un mot français (« facteur ») était lu par la voix arabe,
// et une consigne darija en lettres arabes était lue par la voix française.
// Règles :
//   1) un texte en lettres arabes est toujours dit par une voix arabe ;
//   2) un texte en lettres latines n'est jamais dit par la voix arabe (en darija ou en arabe, il passe
//      à la voix française, comme l'arabizi ailleurs dans l'appli) ;
//   3) en darija, un mot de jeu tiré du catalogue français est remplacé par son mot darija du lexique
//      (modules/game-words-dr.js). S'il n'y en a pas, le mot français reste, dit par la voix française.
// Dépendances : word-key.js, game-words-dr.js.
// API exportée : LETTRES_LATINES, stepIn, hasArabicScript, voiceLangFor, scriptRuns, darijaOf, motDitDarija, numbersInDarija, displayWord, spokenWord, boardWords, missingDarijaWords.
// État partagé : liste des mots sans darija rencontrés (pour le journal, sans donnée personnelle).
// Journal erreurs : aucun ici (speech.js note les mots manquants).
// Tests : tools/test-lot-ad.mjs.
import { normWord } from './word-key.js';
import { GAME_WORDS_DR } from './game-words-dr.js';
import { getDarijaScript } from './languages.js';
import { stepWord } from './arabe-repli.js';
import { noter, noteDe } from './texte-dit.js'; // Lot AL (A03-30) : l'étape affichée en lettres latines est dite par la vraie voix

const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
// Lot AL (A19-40) : les lettres latines, sans « × » ni « ÷ » qui sont au milieu des accents. Une seule liste pour toute l'application.
export const LETTRES_LATINES = 'A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u024F';
const LATIN_RE = new RegExp(`[${LETTRES_LATINES}]`);
const MOT_LATIN = new RegExp(`[${LETTRES_LATINES}]{2,}`);
// Langues dont la voix du téléphone est une voix arabe.
const ARABIC_VOICE_LANGS = new Set(['dr', 'ar']);

// Lot AD : étape de séquence dans la langue de l'enfant (darija, sinon arabe classique ; jamais un mélange).
export const stepIn = (fr, extra, lang) => noter(stepWord(fr, extra, lang, getDarijaScript()), lang, { traduit: false, refaire: () => stepWord(fr, extra, lang, 'arabe') });
export const hasArabicScript = (text) => ARABIC_RE.test(String(text || ''));
const hasLatinLetters = (text) => LATIN_RE.test(String(text || ''));

// Voix à utiliser pour un texte : 'ar' pour les lettres arabes, 'fr' pour des lettres latines
// demandées en darija ou en arabe, sinon la langue demandée (anglais, espagnol, chinois…).
export function voiceLangFor(text, lang = 'fr') {
  const code = lang || 'fr';
  if (hasArabicScript(text)) return 'ar';
  if (ARABIC_VOICE_LANGS.has(code)) return hasLatinLetters(text) ? 'fr' : 'ar'; // Lot AE : un nombre seul suit la langue de l'enfant
  return code;
}

// Découpe un texte qui mélange lettres arabes et lettres latines en morceaux dits chacun par sa voix.
// « وري: facteur » → [{ text: 'وري:', lang: 'ar' }, { text: 'facteur', lang: 'fr' }].
// Les espaces, chiffres et signes restent collés au morceau en cours. Un texte d'une seule écriture
// donne un seul morceau.
export function scriptRuns(text, lang = 'fr') {
  const raw = String(text || '');
  if (!raw.trim()) return [];
  if (!hasArabicScript(raw) || !hasLatinLetters(raw)) return [{ text: raw.trim(), lang: voiceLangFor(raw, lang) }];
  const latinLang = ARABIC_VOICE_LANGS.has(lang) ? 'fr' : (lang || 'fr');
  const runs = [];
  let current = '';
  let currentLang = null;
  for (const ch of raw) {
    const chLang = ARABIC_RE.test(ch) ? 'ar' : (LATIN_RE.test(ch) ? latinLang : null);
    if (chLang && currentLang && chLang !== currentLang) {
      runs.push({ text: current, lang: currentLang });
      current = '';
    }
    if (chLang) currentLang = chLang;
    current += ch;
  }
  if (current) runs.push({ text: current, lang: currentLang || voiceLangFor(current, lang) });
  return runs.map((r) => ({ text: r.text.trim(), lang: r.lang })).filter((r) => r.text && /[\p{L}\p{N}]/u.test(r.text));
}

// Mot darija d'un mot français du lexique : { ar, lat } ou null. Jamais inventé.
// id : identifiant du mot dans le jeu (catalogue). Un même mot français peut avoir deux sens :
// « orange » le fruit (ليمون) et la couleur (#formes-orange → ليموني) ; l'entrée « #id » passe avant.
export function darijaOf(fr, id = '') {
  const key = normWord(fr);
  if (!key || hasArabicScript(key)) return null;
  const entry = (id && GAME_WORDS_DR[`#${normWord(id)}`]) || GAME_WORDS_DR[key];
  if (!entry || !entry[0]) return null;
  return { ar: entry[0], lat: entry[1] || '' };
}

// 11.07 (mot 13) : ce que l'enfant entend pour ce mot, sans tenir compte de l'écriture ni de l'alphabet affiché. « guer3a » (courgette) et
// « gar3a » (citrouille) s'écrivent autrement en lettres latines et se disent pareil : « ڭرعة ». Rend '' s'il n'y a pas de mot darija.
export const motDitDarija = (fr, id = '') => (darijaOf(fr, id)?.ar || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').trim();

// Lot AE : les nombres se disent en darija (« 2 » → جوج), jamais « deux » par la voix française.
const NUMBERS_DR = 'زيرو واحد جوج تلاتة ربعة خمسة ستة سبعة تمنية تسعود عشرة حداش طناش تلاتاش ربعتاش خمستاش ستاش سبعتاش تمنتاش تسعتاش عشرين'.split(' ');
export const numbersInDarija = (text) => String(text || '').replace(/(^|[^\d.,/%:])(\d{1,2})(?![\d%/]|[.,:]\d)/g, (all, before, n) => (NUMBERS_DR[Number(n)] ? before + NUMBERS_DR[Number(n)] : all));

const missing = new Set();
export const missingDarijaWords = () => [...missing];

// Mot à afficher sous l'image, dans la langue de l'enfant. script : 'arabe' ou 'latin' (darija).
export function displayWord(fr, lang = 'fr', script = 'arabe', id = '') {
  const text = fr === undefined || fr === null ? '' : String(fr);
  if (lang !== 'dr' || !text || hasArabicScript(text)) return text;
  const d = darijaOf(text, id);
  if (!d) return text;
  return script === 'latin' && d.lat ? noter(d.lat, 'dr', { refaire: () => d.ar }) : d.ar;
}

// Mot à dire : { text, lang, translated, missing }. En darija, le mot darija en lettres arabes
// (la voix arabe le lit bien, quelle que soit l'écriture affichée). Sinon, le mot tel quel, avec la
// voix de son écriture.
export function spokenWord(fr, lang = 'fr', id = '') {
  const text = fr === undefined || fr === null ? '' : String(fr).trim();
  if (!text) return { text: '', lang: lang || 'fr', translated: false, missing: false };
  if (lang === 'dr' && !hasArabicScript(text)) {
    const d = darijaOf(text, id);
    if (d) return { text: d.ar, lang: 'ar', translated: true, missing: false };
    const jumeau = noteDe(text)?.jumeau; // 11.19 : « kayseffe9 » est de la darija en lettres latines, pas un mot français
    if (jumeau) return { text: jumeau, lang: 'ar', translated: true, missing: false };
    // Lettres seules et nombres : pas un « mot manquant ».
    const isWord = MOT_LATIN.test(text);
    if (isWord && missing.size < 300) missing.add(normWord(text));
    return { text, lang: 'fr', translated: false, missing: isWord };
  }
  return { text, lang: voiceLangFor(text, lang), translated: false, missing: false };
}

// Mots d'un plateau de choix (widgets.js) dans la langue de l'enfant. localize = false pour un jeu dont
// le mot français EST l'exercice (paires minimales, lettres) : tout reste en français, voix française.
export function boardWords(lang = 'fr', localize = true) {
  const wordLang = localize ? (lang || 'fr') : 'fr';
  return {
    wordLang,
    // Étiquette sous l'image : « verre » → « كاس » en darija quand le lexique le connaît.
    label: (text, id = '') => (localize ? displayWord(text, wordLang, getDarijaScript(), id) : text),
    // Bravo qui est un mot du catalogue (« pomme ») : dit en darija s'il existe.
    praise: (text) => { const d = wordLang === 'dr' ? darijaOf(text) : null; return d ? d.ar : text; },
    // Mot dit après le bravo : le mot arabe du choix s'il le porte, sinon le mot cible.
    spoken: (choice, fallback) => (wordLang === 'dr' && choice && choice.ar ? choice.ar : fallback),
  };
}
