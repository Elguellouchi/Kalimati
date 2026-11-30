import { READING_FILTERS } from './reading-filter.js';

export const THEME_HISTORY_KEY = 'kalimati-themeHistory';
export const THEME_NOTICE_KEY = 'kalimati-theme-doux-notice';
export const MAX_THEME_HISTORY = 50;
const THEME_IDS = ['doux', 'scolaire', 'simple', 'contraste'];

function validValue(kind, value) {
  if (kind === 'theme') return THEME_IDS.includes(value) ? value : null;
  if (kind === 'filter') return READING_FILTERS.some((entry) => entry.id === value) ? value : null;
  return null;
}

function validEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const value = validValue(entry.kind, entry.value);
  const at = new Date(entry.at);
  if (!value || !Number.isFinite(at.getTime())) return null;
  return { at: at.toISOString(), kind: entry.kind, value };
}

export function readThemeHistory(storage = globalThis.KalimatiStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem(THEME_HISTORY_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.map(validEntry).filter(Boolean).slice(-MAX_THEME_HISTORY);
  } catch {
    return [];
  }
}

export function recordDisplayChange(kind, value, { storage = globalThis.KalimatiStorage, at = new Date().toISOString() } = {}) {
  const history = readThemeHistory(storage);
  const normalized = validValue(kind, value);
  if (!normalized) return history;
  if (history.at(-1)?.kind === kind && history.at(-1)?.value === normalized) return history;
  const entry = validEntry({ at, kind, value: normalized });
  if (!entry) return history;
  const next = [...history, entry].slice(-MAX_THEME_HISTORY);
  try { storage?.setItem(THEME_HISTORY_KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
  return next;
}

export function dismissDouxNotice(decision = 'later', { storage = globalThis.KalimatiStorage } = {}) {
  const value = decision === 'tried' ? 'tried' : 'later';
  try { storage?.setItem(THEME_NOTICE_KEY, value); } catch { /* stockage indisponible */ }
  return value;
}

export function shouldShowDouxNotice({ storage = globalThis.KalimatiStorage, theme } = {}) {
  if (theme === 'doux') return false;
  try {
    return !['tried', 'later'].includes(storage?.getItem(THEME_NOTICE_KEY));
  } catch {
    return false;
  }
}
