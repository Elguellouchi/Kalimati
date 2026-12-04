// reading-filter.js — Journal chargé à la demande : ce module est importé par les tests Node (sans DOM).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : aucune.
// API exportée : normalizeReadingFilter, currentReadingFilter, applyReadingFilter, initReadingFilter, READING_FILTERS, READING_FILTER_KEY, READING_FILTER_OPACITY.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : couvert par les e2e généraux.
// Journal chargé à la demande : ce module est importé par les tests Node (sans DOM).
const journal = (detail) => import('./error-log.js')
  .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'modules/reading-filter.js', sev: 'warn' }))
  .catch(() => {});
export const READING_FILTERS = Object.freeze([
  { id: 'none', label: 'Aucun', color: null },
  { id: 'blue', label: 'Bleu pâle', color: '#E1ECF3' },
  { id: 'green', label: 'Vert doux', color: '#E2EBE3' },
  { id: 'grey', label: 'Gris', color: '#E1E1E1' },
  { id: 'beige', label: 'Beige', color: '#EDE2D2' },
]);
export const READING_FILTER_KEY = 'kalimati-reading-filter';
export const READING_FILTER_OPACITY = 0.12;

export function normalizeReadingFilter(value) {
  return READING_FILTERS.some((entry) => entry.id === value) ? value : 'none';
}

export function currentReadingFilter(storage = globalThis.KalimatiStorage) {
  try {
    return normalizeReadingFilter(storage?.getItem(READING_FILTER_KEY));
  } catch {
    return 'none';
  }
}

export function applyReadingFilter(value, { storage = globalThis.KalimatiStorage, record = true } = {}) {
  const filter = normalizeReadingFilter(value);
  const changed = currentReadingFilter(storage) !== filter;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.readingFilter = filter;
    const overlay = document.getElementById('reading-filter');
    if (overlay) overlay.hidden = filter === 'none';
  }
  if (changed) {
    try { storage?.setItem(READING_FILTER_KEY, filter); } catch { journal('caught_stockage_indisponible'); }
  }
  return { filter, changed };
}

export function initReadingFilter(options = {}) {
  if (typeof document !== 'undefined' && document.body && !document.getElementById('reading-filter')) {
    const overlay = document.createElement('div');
    overlay.id = 'reading-filter';
    overlay.className = 'reading-filter';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.hidden = true;
    document.body.append(overlay);
  }
  return applyReadingFilter(currentReadingFilter(options.storage), { ...options, record: false });
}
