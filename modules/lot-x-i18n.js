// Fichier : modules/lot-x-i18n.js
// Rôle : Lot X — choix de la variante de langue (fr, dr latine, dr arabe, ar) et remplacement des variables.
// Version : v10.93 (Lot X, L X-17).
// Dépendances : section-i18n.js (langue de l'écran) ; error-log.js, chargé seulement si une clé manque.
// API exportée : variantFor, formatVars, makeText.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, lot_x_i18n_missing (nom de la clé seulement) si une clé manque.
// Tests : tools/test-lot-x.mjs.
// Règle : une traduction manquante affiche le français (jamais de vide) ; tools/test-lot-ag-francais.mjs refuse une ligne sans arabe.

import { langueEcran } from './section-i18n.js';
import { bout } from './texte-dit.js';

export function variantFor(lang, script = 'arabe') {
  if (lang === 'dr-latin') return 'dr';
  if (lang === 'dr-ar') return 'dr-ar';
  if (lang === 'ar') return 'ar';
  if (lang === 'dr') return script === 'latin' ? 'dr' : 'dr-ar';
  return 'fr';
}

export function formatVars(text, vars = {}, lang = 'fr') {
  if (typeof text !== 'string') return '';
  if (!vars || typeof vars !== 'object') return text;
  return text.replace(/\{(\w+)\}/g, (whole, key, place) => (vars[key] === undefined || vars[key] === null ? whole : bout(vars[key], lang, key, !place)));
}

// Fabrique une fonction t(key, lang, script, vars) branchée sur une table à quatre langues.
export function makeText(table, moduleName = 'modules/lot-x-i18n.js') {
  return function t(key, lang = 'fr', script = 'arabe', vars = {}) {
    const row = table[key];
    if (!row) {
      // Clé absente : on note seulement le nom de la clé, sans donnée personnelle.
      if (typeof document !== 'undefined') {
        void import('./error-log.js').then(({ LOG_TYPES, logDiagnostic }) => {
          logDiagnostic(LOG_TYPES.JS_RUNTIME, `lot_x_i18n_missing:${String(key).slice(0, 60)}`, { module: moduleName, sev: 'warn' });
        }).catch(() => undefined);
      }
      return key;
    }
    const variant = variantFor(langueEcran(lang), script); // Lot AG : jamais de français par défaut en darija ou en arabe
    const value = row[variant] ?? row.fr ?? key;
    return formatVars(value, vars, variant);
  };
}
