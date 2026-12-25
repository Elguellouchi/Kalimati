// utterance-stats.js — comptes du journal « Mots dits » : totaux, mots fréquents, non-dits, semaines et CSV.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ./intl-format.js, ./utterance-log.js, ./compte-messages.js, ./languages.js, ./lot-l-i18n.js, ./phrase-enfant.js, ./error-log.js.
// API exportée : periodBounds, resolveWordCards, functionsReadable, weeklyUtteranceBars, calculateUtteranceStats, utteranceExportRows, buildUtteranceCsv.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (journal_phrase_failed, sans aucun mot).
// Tests : tools/test-i18n-csv.mjs, tools/test-utterance-log.mjs, tools/test-relecture-11.11.mjs.
import { localeFor } from './intl-format.js';
import { validateUtteranceLogEntry } from './utterance-log.js';
import { trierMessages } from './compte-messages.js';
import { cardWord, formatDarijaText, getDarijaScript } from './languages.js';
import { LOT_L_TEXT, lotLText } from './lot-l-i18n.js';
import { phraseDesCartes } from './phrase-enfant.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const FUNCTION_ORDER = ['demande', 'commentaire', 'refus', 'social', 'question', 'non classé'];
const KNOWN_FUNCTIONS = new Set(FUNCTION_ORDER.slice(0, 5));
const TOP_WORD_LIMIT = 20;
const UNUSED_DAYS = 30;
// Lot AL (A17-29) : mots notés sans carte. key : le mot montré à l'enfant (lot-l-i18n.js) ; ar : la darija dite
// (kid-requests.js, feelings.js). Une émotion inconnue ici resterait « carte indisponible ».
const OWN_WORDS = {
  'req-pause': { key: 'pause', ar: 'نرتاح', fonction: 'demande' },
  'req-aide': { key: 'help', ar: 'عاوني', fonction: 'demande' },
  'req-mal': { key: 'pain', ar: 'كيضرني', fonction: 'commentaire' }, // comme « J’ai mal » dans le lexique
  'req-boire': { key: 'drink', ar: 'نشرب', fonction: 'demande' },
  'emotion-content': { key: 'joy', ar: 'فرحان', fonction: 'commentaire' },
  'emotion-triste': { key: 'sad', ar: 'حزين', fonction: 'commentaire' },
  'emotion-colere': { key: 'angry', ar: 'مقلق', fonction: 'commentaire' },
  'emotion-peur': { key: 'scared', ar: 'خايف', fonction: 'commentaire' },
  'emotion-fatigue': { key: 'tired', ar: 'عيان', fonction: 'commentaire' },
};
// Lot AL (A17-30) : fonctions déjà décidées dans lexique/lexique-v1.csv (colonne « fonction »), pour les cartes
// « Essentiel » de départ, qui ne portent pas ce champ tant que le lexique n'est pas appliqué.
const BASE_FUNCTIONS = {
  demande: ['je-veux', 'encore', 'aide-moi'],
  commentaire: ['j-ai-mal'],
  refus: ['non', 'assez', 'je-ne-veux-pas'],
  social: ['bonjour', 'au-revoir', 'merci', 'pardon', 'bravo', 'je-t-aime'],
  question: ['c-est-quoi', 'pourquoi', 'qui', 'quand', 'comment', 'combien', 'lequel'],
};
const baseFunction = (card) => {
  if (card.cat !== 'base') return undefined;
  const slug = String(card.fr || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return Object.keys(BASE_FUNCTIONS).find((name) => BASE_FUNCTIONS[name].includes(slug));
};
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

// Lot AL (A17-31) : le mot affiché est celui de la grille de l'enfant : darija selon l'écriture choisie, arabe…
// Une carte sans mot arabe traduit montre son mot en lettres arabes plutôt que le français.
const shownWord = (card, lang, dr) => {
  if (lang === 'dr') return dr;
  const word = cardWord(card, lang);
  return lang === 'ar' && word === card.fr ? (card.ar || word) : word;
};

export function resolveWordCards(cards, { lang = 'fr', script = getDarijaScript() } = {}) {
  const resolved = new Map();
  const add = (key, card) => {
    if (typeof key !== 'string' || !key || resolved.has(key) || !card || typeof card !== 'object') return;
    const fr = card.fr || '';
    const dr = formatDarijaText(card, script);
    const rawFunction = card.lexicon?.fonction || card.fonction || baseFunction(card);
    resolved.set(key, {
      wordId: key,
      label: shownWord(card, lang, dr) || fr || dr || 'carte indisponible',
      fr,
      dr,
      fonction: KNOWN_FUNCTIONS.has(rawFunction) ? rawFunction : 'non classé',
      available: true,
      card,
    });
  };
  for (const card of Array.isArray(cards) ? cards : []) add(card?.lexicon?.wordId, card);
  for (const card of Array.isArray(cards) ? cards : []) add(card?.wordId || card?.id, card);
  for (const [key, word] of Object.entries(OWN_WORDS)) {
    if (resolved.has(key)) continue;
    resolved.set(key, {
      wordId: key,
      label: lang === 'dr' ? word.ar : lotLText(word.key, lang),
      fr: LOT_L_TEXT.fr[word.key],
      dr: word.ar,
      fonction: word.fonction,
      available: true,
    });
  }
  return resolved;
}

// Le tableau « Fonctions lexicales » ne dit quelque chose que si au moins 1 mot sur 5 est classé.
export function functionsReadable(stats) {
  const all = [stats?.enfant, stats?.modele].filter(Boolean);
  const total = all.reduce((sum, source) => sum + (source.occurrences || 0), 0);
  const unknown = all.reduce((sum, source) => sum + (source.functions?.['non classé'] || 0), 0);
  return total === 0 || unknown / total <= 0.8;
}

function wordDetails(wordId, resolved) {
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
    wordDetails(aWord, resolved).label,
    wordDetails(bWord, resolved).label,
  ) || (aWord < bWord ? -1 : aWord > bWord ? 1 : 0);
}

function tallyPeriod(periodEntries, resolved) {
  const counts = new Map();
  const functions = Object.fromEntries(FUNCTION_ORDER.map((name) => [name, 0]));
  let cards = 0;
  let occurrences = 0;
  for (const entry of periodEntries) {
    if (entry.mode === 'carte') cards += 1;
    for (const wordId of entry.wordIds) {
      counts.set(wordId, (counts.get(wordId) || 0) + 1);
      const { fonction } = wordDetails(wordId, resolved);
      functions[fonction] += 1;
      occurrences += 1;
    }
  }
  return { counts, functions, cards, occurrences };
}

function topWordsOf(counts, resolved, byLabel) {
  return [...counts.entries()]
    .sort(([aWord, aCount], [bWord, bCount]) => bCount - aCount || byLabel(aWord, bWord))
    .slice(0, TOP_WORD_LIMIT)
    .map(([wordId, count]) => ({ ...wordDetails(wordId, resolved), count }));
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
    .map(([wordId]) => ({ ...wordDetails(wordId, resolved), count: 0 }));
}

function summarizeSource(entries, source, startDay, endDay, cutoffDay, resolved, lang = 'fr') {
  // 11.11 : les messages d'abord. Une phrase relue avec ▶ n'ajoute ni message ni mot ; la ligne « Phrases » dit combien ont été faites.
  const inPeriod = (entry) => (startDay === null || entry.day >= startDay) && entry.day <= endDay;
  const sourceEntries = entries.filter((entry) => entry.source === source);
  const sorted = trierMessages(sourceEntries);
  const periodEntries = sorted.messages.filter(inPeriod);
  const phrases = sorted.phrases.filter(inPeriod).length;
  const previousIds = new Set();
  if (startDay) {
    for (const entry of sourceEntries) {
      if (entry.day < startDay) for (const wordId of entry.wordIds) previousIds.add(wordId);
    }
  }
  const { counts, functions, cards, occurrences } = tallyPeriod(periodEntries, resolved);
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
  const childEntries = trierMessages(entries.filter((entry) => entry.source === 'enfant')).messages;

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
  const resolved = resolveWordCards(options.cards, options);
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

// 11.07 (réponse 52) : la phrase écrite comme dans la bande (« Je veux manger du pain »). Seulement pour les phrases notées avec leur moment :
// les lignes d'avant restent des mots, telles qu'elles ont été enregistrées. Une carte supprimée depuis : pas de phrase, les mots restent.
function phraseDuJournal(entry, resolved, lang) {
  if (entry.mode !== 'phrase' || !entry.temps) return '';
  try { return phraseDesCartes(entry.wordIds.map((wordId) => resolved.get(wordId)?.card), lang, entry.temps); } catch (error) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `journal_phrase_failed:${error?.name || 'error'}`, { module: 'modules/utterance-stats.js', sev: 'warn' });
    return '';
  }
}

export function utteranceExportRows(entries, options = {}) {
  const { startDay, endDay } = periodBounds(options.period ?? '30', options.date ?? new Date());
  const resolved = resolveWordCards(options.cards, options);
  return (Array.isArray(entries) ? entries : [])
    .map((entry) => validateUtteranceLogEntry(entry))
    .filter((entry) => entry && (startDay === null || entry.day >= startDay) && entry.day <= endDay)
    .sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((entry) => ({
      entry,
      phrases: { fr: phraseDuJournal(entry, resolved, 'fr'), dr: phraseDuJournal(entry, resolved, 'dr') },
      words: entry.wordIds.map((wordId) => {
        const details = wordDetails(wordId, resolved);
        return {
          wordId,
          label: details.available ? details.label : '',
          fr: details.available ? details.fr : '',
          dr: details.available ? details.dr : '',
        };
      }),
    }));
}

const CSV_COLUMNS = ['id', 'ts', 'day', 'wordIds', 'source', 'mode', 'lang', 'page', 'session', 'mots_fr', 'mots_dr', 'phrase_fr', 'phrase_dr'];

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r\n]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function buildUtteranceCsv(entries, options = {}) {
  const rows = utteranceExportRows(entries, options);
  const lines = [CSV_COLUMNS.join(';')];
  for (const { entry, words, phrases } of rows) {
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
      phrases.fr,
      phrases.dr,
    ].map(csvCell).join(';'));
  }
  return {
    filename: `kalimati-mots-${periodBounds(options.period ?? '30', options.date ?? new Date()).endDay}.csv`,
    content: `\uFEFF${lines.join('\r\n')}\r\n`,
  };
}
