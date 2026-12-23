// reading-filter.js — filtre de lecture : un voile de couleur très léger au-dessus de l'écran (thème Doux seulement, voir style.css).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : aucune.
// API exportée : normalizeReadingFilter, currentReadingFilter, applyReadingFilter, readingFilterVisible, initReadingFilter, READING_FILTERS, READING_FILTER_KEY, READING_FILTER_OPACITY.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-display-settings.mjs, tools/test-theme.mjs, tools/test-lot-al-a19.mjs.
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

// Lot AL (A19-41) : dans les autres thèmes, le choix est gardé mais rien ne change à l'écran. L'écran « Affichage » doit le dire.
export const readingFilterVisible = () => typeof document === 'undefined' || document.documentElement.dataset.theme === 'doux';

export function applyReadingFilter(value, { storage = globalThis.KalimatiStorage } = {}) {
  const filter = normalizeReadingFilter(value);
  const changed = currentReadingFilter(storage) !== filter;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.readingFilter = filter;
    const overlay = document.getElementById('reading-filter');
    if (overlay) overlay.hidden = filter === 'none';
  }
  if (changed) {
    // KalimatiStorage ne lève pas d'erreur : il rend false quand le téléphone refuse (A20-28).
    try { if (storage?.setItem(READING_FILTER_KEY, filter) === false) journal('reading_filter_save_refused'); } catch { journal('caught_stockage_indisponible'); }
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
  return applyReadingFilter(currentReadingFilter(options.storage), options);
}
