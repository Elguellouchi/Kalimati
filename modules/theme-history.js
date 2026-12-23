// theme-history.js — historique local des thèmes et filtres de lecture, plus l'avis « thème Doux ».
// v10.62 : les catchs de stockage sont journalisés à la demande (JS_RUNTIME).
// Dépendances : ./reading-filter.js.
// API exportée : THEME_HISTORY_KEY, THEME_NOTICE_KEY, MAX_THEME_HISTORY, readThemeHistory, recordDisplayChange, dismissDouxNotice, shouldShowDouxNotice.
// État partagé : aucun.
// Journal erreurs : JS_RUNTIME (chargé à la demande, ce module sert aussi dans Node).
// Tests : tools/test-display-settings.mjs, tools/test-theme.mjs, tools/test-storage.mjs, tools/e2e/accessibility-autism.spec.mjs.
import { READING_FILTERS } from './reading-filter.js';
// Journal chargé à la demande : ce module est importé par les tests Node (sans DOM).
const journal = (detail) => import('./error-log.js')
  .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'modules/theme-history.js', sev: 'warn' }))
  .catch(() => {});

// Lot AL (A20-28) : KalimatiStorage ne lève pas d'erreur, il rend false quand la mémoire est pleine ou refusée.
function garder(storage, key, value) {
  let ok = !storage;
  try { ok = ok || storage.setItem(key, value) !== false; } catch { ok = false; }
  if (!ok) void journal('caught_stockage_indisponible');
}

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
  garder(storage, THEME_HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function dismissDouxNotice(decision = 'later', { storage = globalThis.KalimatiStorage } = {}) {
  const value = decision === 'tried' ? 'tried' : 'later';
  garder(storage, THEME_NOTICE_KEY, value);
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
