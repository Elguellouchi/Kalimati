// Fichier : modules/cabinet-hub-actions.js
// Rôle : Lot AA — rangée d'actions du cabinet : importer une fiche, AVS, bilan collectif.
// Version : v10.95 (Lot AA, L AA-01, L AA-10, L AA-11).
// Dépendances : util.js (h), brief-i18n.js (textes), languages.js (écriture darija).
// API exportée : hubActionsRow.
// État partagé : aucun. Journal erreurs : aucun. Tests : tools/test-lot-aa.mjs.

import { h } from './util.js';
import { getDarijaScript } from './languages.js';
import { briefT } from './brief-i18n.js';

// Rangée visible quand le cabinet contient déjà des dossiers : trois actions, sans réseau.
export function hubActionsRow({ lang = 'fr', onImport = null, onAvs = null, onBilan = null } = {}) {
  const script = getDarijaScript();
  const t = (key) => briefT(key, lang, script);
  const action = (key, name, handler) => h('button', {
    type: 'button',
    class: 'pro-btn pro-btn--ghost cab-hub-action',
    'data-lotaa': name,
    onclick: () => { if (typeof handler === 'function') handler(); },
  }, t(key));
  return h('div', { class: 'row wrap cab-hub-actions', 'data-lotaa': 'hub-actions' },
    action('hubImport', 'hub-import', onImport),
    action('hubAvs', 'hub-avs', onAvs),
    action('hubBilan', 'hub-bilan', onBilan));
}
