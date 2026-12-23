// languages.js — Langues de l'application : mot affiché et mot dit d'une carte, noms des dossiers, menus, sens de lecture, écritures.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : amazigh-lexicon.js, locales.js, texte-dit.js.
// API exportée : formatAmazighText, formatDarijaText, htmlDirFor, cardWord, porteSonMot, cardSpeechText, lexiconApplies, germanNoun, zhClassifierAt, categoryName, spokenUi…
// État partagé : écriture de la darija (darijaScriptMode), chiffres locaux (localNumbers).
// Journal erreurs : aucun.
// Tests : tools/test-locales.mjs, tools/test-i18n*.mjs, tools/test-lot-al-a18.mjs, e2e généraux.
// v10.21 — Lot 1 : plus de tableau français « pivot ». Chaque langue a son fichier locales/<lang>.json
// (menus « ui », « categories », « lexicon »), chargé hors-ligne par modules/locales.js.
// Le lexique est repéré par l'identifiant technique de la carte (cardId) : « c-base-je-veux ».
// Le français et la darija restent portés par la carte (le parent les modifie) ; l'amazigh garde son
// lexique relu à la main dans modules/amazigh-lexicon.js (tifinagh + latin, 4 variétés séparées).
// Un mot amazigh sans voix sur le téléphone reste muet : jamais de lecture française approximative.

import { amazighEntry, hasAmazighWord } from './amazigh-lexicon.js';
import { localeCategories, localeCategoryById, localeHasWord, localeEntry, localeTtsText, localeUi, localeWord, sansTraductionArabe } from './locales.js';
import { noter } from './texte-dit.js';

export const AMAZIGH_LANGS = ['shi', 'tzm', 'rif', 'zgh'];
export const isAmazighLang = (code) => AMAZIGH_LANGS.includes(code);
export const AMAZIGH_SCRIPTS = [
  { id: 'both', label: 'Tifinagh + Latin (ⵜⴰⵎⴰⵣⵉⵖⵜ · Tamazight)' },
  { id: 'latin', label: 'Latin seul (Tamazight)' },
  { id: 'tifinagh', label: 'Tifinagh seul (ⵜⴰⵎⴰⵣⵉⵖⵜ)' },
];
export const isAmazighScript = (mode) => AMAZIGH_SCRIPTS.some((opt) => opt.id === mode);

// Affiche un mot amazigh selon l'écriture choisie : « Aɣrum · ⴰⵖⵔⵓⵎ », « Aɣrum » ou « ⴰⵖⵔⵓⵎ ».
export function formatAmazighText({ tif = '', lat = '' } = {}, scriptMode = 'both') {
  const t = String(tif || '').trim();
  const l = String(lat || '').trim();
  if (scriptMode === 'tifinagh') return t || l;
  if (scriptMode === 'latin') return l || t;
  if (t && l && t !== l) return `${l} · ${t}`;
  return l || t;
}

// v10.24 : la darija s'affiche en lettres arabes, comme elle se dit. Les lettres latines (« Twalit »)
// restent un choix du réglage parent pour les familles qui les préfèrent. Même mécanique que le double
// écrit amazigh, mais le réglage est global : il touche aussi les titres des espaces (section-i18n.js),
// qui ne reçoivent pas d'option à chaque appel.
export const DARIJA_SCRIPTS = [
  { id: 'arabe', label: 'Lettres arabes (دارجة)' },
  { id: 'latin', label: 'Lettres latines (Arabizi)' },
];
export const isDarijaScript = (mode) => DARIJA_SCRIPTS.some((opt) => opt.id === mode);
let darijaScriptMode = 'arabe';
export const setDarijaScript = (mode) => { darijaScriptMode = isDarijaScript(mode) ? mode : 'arabe'; return darijaScriptMode; };
export const getDarijaScript = () => darijaScriptMode;
export const isDarijaArabicScript = () => darijaScriptMode !== 'latin';

// v10.21 : « ar » = darija en lettres arabes, « dr » = la même darija en lettres latines.
export function formatDarijaText({ ar = '', dr = '' } = {}, mode = darijaScriptMode) {
  const a = String(ar || '').trim();
  const l = String(dr || '').trim();
  // Lot AL (A03-30) : le même mot en lettres arabes est noté : c'est lui qui sera dit, par la vraie voix.
  return mode === 'latin' ? (l && a ? noter(l, 'dr', { refaire: () => a }) : (l || a)) : (a || l);
}

// Liste d'affichage : drapeaux et sous-titres (les noms et codes TTS viennent des locales, vérifiés par les tests).
export const LANGS = [
  { code: 'fr', short: 'FR', name: 'Français', flag: '🇫🇷', tts: 'fr-FR' },
  { code: 'dr', short: 'DR', name: 'Darija', flag: '🇲🇦', tts: 'ar-MA' },
  { code: 'ar', short: 'ع', name: 'العربية', flag: '🌙', tts: 'ar-SA', rtl: true },
  { code: 'en', short: 'EN', name: 'English', flag: '🇬🇧', tts: 'en-GB' },
  { code: 'es', short: 'ES', name: 'Español', flag: '🇪🇸', tts: 'es-ES' },
  { code: 'de', short: 'DE', name: 'Deutsch', flag: '🇩🇪', tts: 'de-DE' },
  { code: 'it', short: 'IT', name: 'Italiano', flag: '🇮🇹', tts: 'it-IT' },
  { code: 'pt', short: 'PT', name: 'Português', flag: '🇵🇹', tts: 'pt-PT' },
  { code: 'nl', short: 'NL', name: 'Nederlands', flag: '🇳🇱', tts: 'nl-NL' },
  { code: 'tr', short: 'TR', name: 'Türkçe', flag: '🇹🇷', tts: 'tr-TR' },
  { code: 'zh', short: '中', name: '中文', flag: '🇨🇳', tts: 'zh-CN' },
  { code: 'shi', short: 'SHI', name: 'Tachelhit', sub: 'Souss & Anti-Atlas · ⵜⴰⵛⵍⵃⵉⵜ', flag: 'ⵣ', tts: 'shi', amazigh: true },
  { code: 'tzm', short: 'TZM', name: 'Tamazight', sub: 'Moyen & Haut Atlas · ⵜⴰⵎⴰⵣⵉⵖⵜ', flag: 'ⵣ', tts: 'tzm', amazigh: true },
  { code: 'rif', short: 'RIF', name: 'Tarifit', sub: 'Rif & Oriental · ⵜⴰⵔⵉⴼⵉⵜ', flag: 'ⵣ', tts: 'rif', amazigh: true },
  { code: 'zgh', short: 'ZGH', name: 'Tamazight IRCAM', sub: 'Standard scolaire · ⵜⴰⵎⴰⵣⵉⵖⵜ', flag: 'ⵣ', tts: 'zgh', amazigh: true },
];

export const langInfo = (code) => LANGS.find((l) => l.code === code) || LANGS[0];

// v10.61 (Lot 12, LI18n-11) : chiffres occidentaux par défaut, chiffres locaux sur demande du parent.
let localNumbers = false;
export const setLocalNumbers = (value) => {
  localNumbers = value === true;
  return localNumbers;
};
export const getLocalNumbers = () => localNumbers;

// v10.61 (Lot 12, LI18n-02) : la darija en lettres arabes se lit de droite à gauche, même si
// langInfo('dr').rtl reste faux (la même langue peut aussi s'écrire en arabizi).
export function htmlDirFor(code, scriptMode = getDarijaScript()) {
  if (code === 'dr') return scriptMode === 'latin' ? 'ltr' : 'rtl';
  return langInfo(code).rtl ? 'rtl' : 'ltr';
}

// v10.70 (lot design A) : le code de langue suit l'écriture réellement affichée.
// La darija en arabizi est de l'arabe écrit en lettres latines : « ar-Latn », jamais « ar-MA ».
export function htmlLangFor(code, scriptMode = getDarijaScript()) {
  if (code === 'dr') return scriptMode === 'latin' ? 'ar-Latn' : 'ar-MA';
  return langInfo(code).tts || 'fr';
}
// Langues traduites par un fichier locales/<lang>.json dédié (le français et la darija utilisent les champs des cartes).
const COLUMNS = ['ar', 'en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh'];
export const isExtraLang = (code) => COLUMNS.includes(code);
// Ordre des catégories, identique à celui des tableaux « categories » de locales/<lang>.json.
const CATEGORY_ORDER = ['base', 'manger', 'boire', 'jouer', 'actions', 'personnes', 'besoins', 'emotions', 'decrire', 'lieux'];

// Lot AL (A20-08, A20-01) : une carte qui porte encore son mot d'origine. « c-actions-manger » = catégorie « actions », mot « manger ».
// Une carte copiée (première grille) a un nouvel identifiant et garde wordId : elle retrouve ainsi sa traduction. Si le parent
// a changé le mot, il n'y a plus de traduction à reprendre.
const enIdentifiant = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Lot AL (A18-05) : « Œuf » a l'identifiant « c-manger--uf » (data.js) mais « …-oeuf » dans le lexique : les deux formes comptent. Deux
// cartes du profil ont un identifiant sans rapport avec leur mot.
// 11.07 (réponse 10) : « Donner » renommé « Donne-moi » garde son identifiant.
const MOTS_PROFIL = { 'c-personnes-sibling': 'Sœur / Frère', 'c-personnes-therapist': 'Thérapeute', 'c-actions-donner': 'Donne-moi', 'w-actions-donner': 'Donne-moi' };
export const porteSonMot = (card, id) => Boolean(card?.fr && id) && (MOTS_PROFIL[id] === card.fr
  || [card.fr, String(card.fr).replace(/œ/gi, '')].map(enIdentifiant).includes(enIdentifiant(String(id).replace(/^[a-z]-[a-z0-9]+-/, ''))));
const lexId = (card, code) => (!card?.wordId || card.wordId === card.id || localeEntry(code, card.id) || !localeEntry(code, card.wordId) || !porteSonMot(card, card.wordId) ? card?.id : card.wordId);

// Lot AL (A18-25) : mot venu d'une grille écrite dans cette langue, et pas changé depuis.
const motRecu = (card, code) => Boolean(card.fr) && card.i18n?.[code] === card.fr;

// Lot AL (A18-23) : en arabe, une carte écrite par la famille montre son mot arabe, celui que la voix dit déjà (sayCard, speech.js). Un mot connu de la
// table reste en français ici : l'écran le met en arabe classique.
const motArabeFamille = (card) => (card.ar && sansTraductionArabe(card.fr) ? card.ar : '');

// Mot d'une carte dans une langue. Carte « Moi » du profil : le prénom reste, « Moi » est traduit.
export function cardWord(card, code, { scriptMode = 'both' } = {}) {
  if (code === 'dr') return formatDarijaText(card) || card.fr;
  if (isAmazighLang(code)) {
    const own = card[code];
    if (own && typeof own === 'object') return formatAmazighText(own, scriptMode) || card.fr;
    const lex = amazighEntry(card.fr, code);
    return (lex && formatAmazighText(lex, scriptMode)) || card.fr;
  }
  if (code === 'fr') return card.fr;
  const found = lexiconApplies(card, code) ? localeWord(code, lexId(card, code)) : undefined;
  if (found) return code === 'de' ? germanNoun(card, found) : found;
  const self = /^(.*)\(Moi\)\s*$/.exec(card.fr || '');
  if (self) {
    const moi = localeWord(code, 'c-personnes-moi');
    if (moi) return `${self[1].trim()} (${moi})`;
  }
  return (code === 'ar' && motArabeFamille(card)) || card.fr;
}
// Vrai si la carte a une traduction (sinon elle est dite en français).
export const hasWord = (card, code) => {
  if (motRecu(card, code)) return true;
  if (isAmazighLang(code)) return Boolean((card[code] && typeof card[code] === 'object') || hasAmazighWord(card.fr, code));
  return !isExtraLang(code) || ((lexiconApplies(card, code) && localeHasWord(code, lexId(card, code))) || /\(Moi\)\s*$/.test(card.fr || ''));
};

// v10.22 (Lot 2) : forme prononcée par la voix du téléphone. Le mot affiché peut différer de la forme
// dite : l'arabe s'affiche sans les harakat (« خبز ») mais se dit vocalisé (« خُبْز »), ce que la voix du
// téléphone lit sans se tromper. Repli sur le mot affiché si la locale ne donne pas de forme vocale.
export function cardSpeechText(card, code) {
  if (isExtraLang(code)) return (lexiconApplies(card, code) && localeTtsText(code, lexId(card, code))) || cardWord(card, code);
  return cardWord(card, code);
}

// v10.40+ (Lot 3) : « whenFr » = le mot ne vaut que si la carte porte encore ce mot français.
// La carte « Thérapeute » se traduit ; si le parent y a écrit un prénom, le prénom reste.
export function lexiconApplies(card, code) {
  if (card?.lexicon?.legacy && card.fr !== card.lexicon.legacyFr && !porteSonMot(card, card.id)) return false; // 11.07 (réponse 10) : « Donner » ou « Donne-moi »
  const entry = localeEntry(code, lexId(card, code));
  return !(entry && typeof entry === 'object' && entry.whenFr && entry.whenFr !== card.fr);
}

// v10.40 (Lot 2.3) : en allemand, un nom commence toujours par une majuscule (« Apfel », « Wasser »),
// même si le parent l'a écrit en minuscule.
export function germanNoun(card, word) {
  if (!word || card.gram !== 'noun') return word;
  return word.charAt(0).toLocaleUpperCase('de') + word.slice(1);
}

// v10.40 (Lot 2.3) : en chinois, un nombre ou « ce / ça » devant un nom appelle un classificateur
// (一 + 苹果 = 一个苹果 ; 这 + 水 = 这杯水). Rend le classificateur à glisser devant le mot n° i, ou ''.
const ZH_COUNTER = /^(?:[0-9]+|[一二两三四五六七八九十几每]+|这|那|哪)$/;
export function zhClassifierAt(items, i) {
  if (i < 1 || !items[i] || items[i].lang !== 'zh' || !items[i - 1] || items[i - 1].lang !== 'zh') return '';
  const before = String(cardWord(items[i - 1].card, 'zh') || '').trim();
  if (!ZH_COUNTER.test(before)) return '';
  const entry = localeEntry('zh', lexId(items[i].card, 'zh'));
  return (entry && typeof entry === 'object' && entry.classifier) || (items[i].card.gram === 'noun' ? '个' : '');
}

// ---------- Catégories et menus ----------
export function categoryName(category, code) {
  if (code === 'dr') return formatDarijaText(category) || category.fr;
  const i = CATEGORY_ORDER.indexOf(category.id);
  const names = localeCategories(code);
  // Lot AL (A18-24) : les douze dossiers du lexique (Animaux, Corps…) ont leur nom dans chaque langue.
  return (i >= 0 && names[i]) || localeCategoryById(code, category.id) || category.fr;
}

// Menu d'une langue. La darija suit le réglage « Écriture darija » (lettres arabes par défaut).
export const ui = (key, code) => localeUi(key, code, code === 'dr' ? darijaScriptMode : undefined);
// Texte à dire avec la voix du téléphone pour un menu. Pas de voix amazighe sur les téléphones :
// l'amazigh garde « Azul » (lu correctement en français) et dit le reste en français plutôt que de
// prononcer du tifinagh avec un accent faux.
export function spokenUi(key, code) {
  if (isAmazighLang(code)) return { text: key === 'hello' ? 'Azul' : localeUi(key, 'fr'), lang: 'fr' };
  // Lot AL (A03-30) : l'écriture choisie change ce qui s'affiche, pas la voix. Le menu en lettres latines est dit en lettres arabes.
  if (code === 'dr') return { text: localeUi(key, code, 'arabe'), lang: 'ar' };
  return { text: ui(key, code), lang: isExtraLang(code) ? code : 'fr' };
}
