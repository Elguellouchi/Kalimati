// lexicon-badge.js — pastille de statut de relecture d'une carte, sans dépendre des mots du lexique.
// v10.70 : extrait de lexique-view.js pour que l'accueil n'importe pas les 482 Ko de données.
// Dépendances : ./util.js.
// API exportée : STATUS_LABELS, lexiconBadge.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/e2e/lot3-lexique.spec.mjs.

import { h } from './util.js';

export const STATUS_LABELS = {
  brouillon: '⚪ Brouillon',
  'relu-langue': '🟡 Relu en langue',
  'relu-clinique': '🟢 Relu cliniquement',
};

export function lexiconBadge(card) {
  const status = card?.lexicon?.status || 'brouillon';
  const label = STATUS_LABELS[status] || STATUS_LABELS.brouillon;
  return h('span', { class: 'lexicon-badge', dataset: { status }, 'aria-label': label.replace(/^\S+\s/, '') }, label);
}
