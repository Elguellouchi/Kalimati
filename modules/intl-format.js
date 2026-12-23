// intl-format.js — Dates, heures, nombres et ordre alphabétique dans la langue choisie.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : languages.js.
// API exportée : localeFor, formatNumber, formatDate, sortByLocale, formatTime, formatDay, getLocalNumbers, setLocalNumbers.
// État partagé : aucun ici (le choix « Chiffres locaux » est gardé par languages.js).
// Journal erreurs : aucun.
// Tests : tools/test-i18n-numbers.mjs, tools/test-i18n-sort.mjs, tools/test-lot-al-a18.mjs.
// v10.61 (Lot 12, LI18n-05/06/11) : dates, heures et nombres dans la langue choisie.
// Par défaut les chiffres restent occidentaux 0-9, même en arabe, pour rester lisibles par
// tous les parents. L'option « Chiffres locaux » du panneau parent active les chiffres arabes (٠١٢٣), en arabe et en darija.
import { getLocalNumbers, isDarijaArabicScript, langInfo } from './languages.js';

export { getLocalNumbers, setLocalNumbers } from './languages.js';

const LOCAL_DIGITS_LANGS = new Set(['ar', 'dr']);

export function localeFor(code) {
  return langInfo(code).tts || 'fr-FR';
}

// Lot AL (A18-37) : une langue inconnue du téléphone (tarifit) suit le Maroc, puis la France : avant, la date sortait en anglais.
// La darija en lettres latines aussi : « 23/12/2026 » arrivait avec des marques arabes invisibles qui mélangeaient le jour et l'année.
const enLatin = (code) => code === 'dr' && !isDarijaArabicScript();
const localesFor = (code) => [...(enLatin(code) ? [] : [localeFor(code)]), 'fr-MA', 'fr-FR'];
// Jours et mois en darija, lettres latines : les mots du lexique (dossier « Temps et dates »), jamais le français.
const JOURS_LATIN = ['7edd', 'Tneen', 'Tlata', 'Larba3', 'Khmis', 'Jem3a', 'Sed'];
const MOIS_LATIN = ['Yanayer', 'Febrayer', 'Mars', 'Abril', 'Mai', 'Younya', 'Youlyouz', 'Ghucht', 'Choutanbir', 'Oktobir', 'Nowanbir', 'Doujanbir'];

// Lot AL (A18-22) : le système est toujours demandé. « ar-MA » écrit 0-9 si on ne dit rien : la case ne changeait rien en darija.
function optionsFor(code, options) {
  if (!LOCAL_DIGITS_LANGS.has(code)) return { ...options };
  return { ...options, numberingSystem: getLocalNumbers() ? 'arab' : 'latn' };
}

export function formatNumber(value, code, options = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value ?? '');
  return new Intl.NumberFormat(localesFor(code), optionsFor(code, options)).format(number);
}

function toDate(value) {
  return value instanceof Date ? value : new Date(value);
}

export function formatDate(value, code, options = { dateStyle: 'short' }) {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  // Lot AL (A18-21) : calendrier grégorien demandé. Sans cela, « ar-SA » donne l'année de l'hégire sur beaucoup de téléphones.
  const format = new Intl.DateTimeFormat(localesFor(code), { calendar: 'gregory', ...optionsFor(code, options) });
  if (!enLatin(code)) return format.format(date);
  return format.formatToParts(date).map(({ type, value: mot }) => {
    if (!/\p{L}/u.test(mot)) return mot;
    return { weekday: JOURS_LATIN[date.getDay()], month: MOIS_LATIN[date.getMonth()] }[type] || mot;
  }).join('');
}

export const formatTime = (value, code, options = {}) =>
  formatDate(value, code, { hour: '2-digit', minute: '2-digit', ...options });

export const formatDay = (value, code, options = {}) =>
  formatDate(value, code, { weekday: 'long', day: 'numeric', month: 'long', ...options });

export function sortByLocale(items, code, selector = (item) => item) {
  const collator = new Intl.Collator(localesFor(code), { sensitivity: 'base', numeric: true });
  return [...items].sort((a, b) => collator.compare(String(selector(a) ?? ''), String(selector(b) ?? '')));
}
