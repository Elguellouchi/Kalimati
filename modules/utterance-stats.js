// utterance-stats.js — comptes du journal « Mots dits » : totaux, mots fréquents, non-dits, semaines et CSV.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ./intl-format.js, ./utterance-log.js.
// API exportée : periodBounds, resolveWordCards, weeklyUtteranceBars, calculateUtteranceStats, utteranceExportRows, buildUtteranceCsv.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-i18n-csv.mjs, tools/test-utterance-log.mjs.
import { localeFor } from './intl-format.js';
import { validateUtteranceLogEntry } from './utterance-log.js';

const FUNCTION_ORDER = ['demande', 'commentaire', 'refus', 'social', 'question', 'non classé'];
const KNOWN_FUNCTIONS = new Set(FUNCTION_ORDER.slice(0, 5));
const TOP_WORD_LIMIT = 20;
const UNUSED_DAYS = 30;
const pad = (value) => String(value).padStart(2, '0');

const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

function shiftDay(day, amount) {
  const [year, month, date] = day.split('-').map(Number);
  const shifted = new Date(year, month - 1, date);
  shifted.setDate(shifted.getDate() + amount);
  return dayKey(shifted);
}

export function periodBounds(period, date = new Date()) {
  if (!['7', '30', 'all'].includes(period)) throw new TypeError('Période inconnue');
  const endDay = dayKey(date);
  if (period === 'all') return { startDay: null, endDay };
  return { startDay: shiftDay(endDay, -(Number(period) - 1)), endDay };
}

export function resolveWordCards(cards) {
  const resolved = new Map();
  const add = (key, card) => {
    if (typeof key !== 'string' || !key || resolved.has(key) || !card || typeof card !== 'object') return;
    const lexicon = card.lexicon && typeof card.lexicon === 'object' ? card.lexicon : {};
    const fr = lexicon.fr || card.fr || '';
    const dr = lexicon.dr || card.dr || '';
    const label = fr || dr || 'carte indisponible';
    const rawFunction = lexicon.fonction ?? card.fonction;
    resolved.set(key, {
      wordId: key,
      label,
      fr,
      dr,
      fonction: KNOWN_FUNCTIONS.has(rawFunction) ? rawFunction : 'non classé',
      available: true,
    });
  };
  for (const card of Array.isArray(cards) ? cards : []) add(card?.lexicon?.wordId, card);
  for (const card of Array.isArray(cards) ? cards : []) add(card?.wordId || card?.id, card);
  return resolved;
}

function wordDetails(wordId, count, resolved) {
  return resolved.get(wordId) || {
    wordId,
    label: 'carte indisponible',
    fonction: 'non classé',
    available: false,
  };
}

function labelSorter(resolved, lang) {
  // v10.61 (Lot 12, LI18n-06) : à nombre égal, l'ordre suit l'alphabet de la langue choisie.
  const collator = new Intl.Collator(localeFor(lang), { sensitivity: 'base', numeric: true });
  return (aWord, bWord) => collator.compare(
    wordDetails(aWord, 0, resolved).label,
    wordDetails(bWord, 0, resolved).label,
  ) || (aWord < bWord ? -1 : aWord > bWord ? 1 : 0);
}

function tallyPeriod(periodEntries, resolved) {
  const counts = new Map();
  const functions = Object.fromEntries(FUNCTION_ORDER.map((name) => [name, 0]));
  let cards = 0;
  let phrases = 0;
  let occurrences = 0;
  for (const entry of periodEntries) {
    if (entry.mode === 'carte') cards += 1;
    else phrases += 1;
    for (const wordId of entry.wordIds) {
      counts.set(wordId, (counts.get(wordId) || 0) + 1);
      const { fonction } = wordDetails(wordId, 0, resolved);
      functions[fonction] += 1;
      occurrences += 1;
    }
  }
  return { counts, functions, cards, phrases, occurrences };
}

function topWordsOf(counts, resolved, byLabel) {
  return [...counts.entries()]
    .sort(([aWord, aCount], [bWord, bCount]) => bCount - aCount || byLabel(aWord, bWord))
    .slice(0, TOP_WORD_LIMIT)
    .map(([wordId, count]) => ({ ...wordDetails(wordId, count, resolved), count }));
}

function unusedWordsOf(sourceEntries, endDay, cutoffDay, resolved, byLabel) {
  const lastUse = new Map();
  for (const entry of sourceEntries) {
    if (entry.day > endDay) continue;
    for (const wordId of entry.wordIds) {
      if (!lastUse.has(wordId) || entry.day > lastUse.get(wordId)) lastUse.set(wordId, entry.day);
    }
  }
  return [...lastUse.entries()]
    .filter(([, day]) => day < cutoffDay)
    .sort(([a], [b]) => byLabel(a, b))
    .map(([wordId]) => ({ ...wordDetails(wordId, 0, resolved), count: 0 }));
}

function summarizeSource(entries, source, startDay, endDay, cutoffDay, resolved, lang = 'fr') {
  const sourceEntries = entries.filter((entry) => entry.source === source);
  const periodEntries = sourceEntries.filter((entry) => (
    (startDay === null || entry.day >= startDay) && entry.day <= endDay
  ));
  const previousIds = new Set();
  if (startDay) {
    for (const entry of sourceEntries) {
      if (entry.day < startDay) for (const wordId of entry.wordIds) previousIds.add(wordId);
    }
  }
  const { counts, functions, cards, phrases, occurrences } = tallyPeriod(periodEntries, resolved);
  const newWords = [...counts.keys()].filter((wordId) => !previousIds.has(wordId)).length;
  const byLabel = labelSorter(resolved, lang);
  return {
    messages: periodEntries.length,
    cards,
    phrases,
    distinct: counts.size,
    newWords,
    occurrences,
    topWords: topWordsOf(counts, resolved, byLabel),
    unusedWords: unusedWordsOf(sourceEntries, endDay, cutoffDay, resolved, byLabel),
    functions,
  };
}

export function weeklyUtteranceBars(entries, date = new Date()) {
  const today = dayKey(date);
  const currentMonday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const weekday = currentMonday.getDay();
  currentMonday.setDate(currentMonday.getDate() + (weekday === 0 ? -6 : 1 - weekday));
  const monday = dayKey(currentMonday);
  const childEntries = entries.filter((entry) => entry.source === 'enfant');

  return Array.from({ length: 8 }, (_, index) => {
    const startDay = shiftDay(monday, -7 * (7 - index));
    const endDay = index === 7 ? today : shiftDay(startDay, 6);
    return {
      startDay,
      count: childEntries.filter((entry) => entry.day >= startDay && entry.day <= endDay).length,
    };
  });
}

export function calculateUtteranceStats(entries, options = {}) {
  const period = options.period ?? '30';
  const date = options.date ?? new Date();
  const { startDay, endDay } = periodBounds(period, date);
  const validEntries = (Array.isArray(entries) ? entries : [])
    .map((entry) => validateUtteranceLogEntry(entry))
    .filter(Boolean);
  const resolved = resolveWordCards(options.cards);
  const cutoffDay = shiftDay(endDay, -(UNUSED_DAYS - 1));

  return {
    period,
    startDay,
    endDay,
    enfant: summarizeSource(validEntries, 'enfant', startDay, endDay, cutoffDay, resolved, options.lang || 'fr'),
    modele: summarizeSource(validEntries, 'modele', startDay, endDay, cutoffDay, resolved, options.lang || 'fr'),
    weeks: weeklyUtteranceBars(validEntries, date),
  };
}

export function utteranceExportRows(entries, options = {}) {
  const { startDay, endDay } = periodBounds(options.period ?? '30', options.date ?? new Date());
  const resolved = resolveWordCards(options.cards);
  return (Array.isArray(entries) ? entries : [])
    .map((entry) => validateUtteranceLogEntry(entry))
    .filter((entry) => entry && (startDay === null || entry.day >= startDay) && entry.day <= endDay)
    .sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((entry) => ({
      entry,
      words: entry.wordIds.map((wordId) => {
        const details = wordDetails(wordId, 0, resolved);
        return {
          wordId,
          label: details.available ? details.label : '',
          fr: details.available ? details.fr : '',
          dr: details.available ? details.dr : '',
        };
      }),
    }));
}

const CSV_COLUMNS = ['id', 'ts', 'day', 'wordIds', 'source', 'mode', 'lang', 'page', 'session', 'mots_fr', 'mots_dr'];

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r\n]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function buildUtteranceCsv(entries, options = {}) {
  const rows = utteranceExportRows(entries, options);
  const lines = [CSV_COLUMNS.join(';')];
  for (const { entry, words } of rows) {
    lines.push([
      entry.id,
      entry.ts,
      entry.day,
      entry.wordIds.join('|'),
      entry.source,
      entry.mode,
      entry.lang,
      entry.page,
      entry.session ?? '',
      words.map((word) => word.fr).join(' | '),
      words.map((word) => word.dr).join(' | '),
    ].map(csvCell).join(';'));
  }
  return {
    filename: `kalimati-mots-${periodBounds(options.period ?? '30', options.date ?? new Date()).endDay}.csv`,
    content: `\uFEFF${lines.join('\r\n')}\r\n`,
  };
}
