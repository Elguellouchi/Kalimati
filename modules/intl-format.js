// intl-format.js — Par défaut les chiffres restent occidentaux 0-9, même en arabe, pour rester lisibles par.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : languages.js.
// API exportée : localeFor, formatNumber, formatDate, sortByLocale, formatTime, formatDay, getLocalNumbers, setLocalNumbers.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// v10.61 (Lot 12, LI18n-05/06/11) : dates, heures et nombres dans la langue choisie.
// Par défaut les chiffres restent occidentaux 0-9, même en arabe, pour rester lisibles par
// tous les parents. L'option « Chiffres locaux » du panneau parent active le système arabe.
import { getLocalNumbers, langInfo } from './languages.js';

export { getLocalNumbers, setLocalNumbers } from './languages.js';

const LOCAL_DIGITS_LANGS = new Set(['ar', 'dr']);

export function localeFor(code) {
  return langInfo(code).tts || 'fr-FR';
}

function optionsFor(code, options) {
  if (LOCAL_DIGITS_LANGS.has(code) && !getLocalNumbers()) return { ...options, numberingSystem: 'latn' };
  return { ...options };
}

export function formatNumber(value, code, options = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value ?? '');
  return new Intl.NumberFormat(localeFor(code), optionsFor(code, options)).format(number);
}

function toDate(value) {
  return value instanceof Date ? value : new Date(value);
}

export function formatDate(value, code, options = { dateStyle: 'short' }) {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(localeFor(code), optionsFor(code, options)).format(date);
}

export const formatTime = (value, code, options = {}) =>
  formatDate(value, code, { hour: '2-digit', minute: '2-digit', ...options });

export const formatDay = (value, code, options = {}) =>
  formatDate(value, code, { weekday: 'long', day: 'numeric', month: 'long', ...options });

export function sortByLocale(items, code, selector = (item) => item) {
  const collator = new Intl.Collator(localeFor(code), { sensitivity: 'base', numeric: true });
  return [...items].sort((a, b) => collator.compare(String(selector(a) ?? ''), String(selector(b) ?? '')));
}
