// Fichier : modules/grammar-tabs.js
// Rôle : onglets de grammaire de la vue adulte « Parler » (maquette E04) : Tout, Verbes, Noms, Lieux.
// Les nombres affichés sont réels : ils comptent les cartes déjà présentes dans le téléphone.
// Dépendances : util.js, intl-format.js.
// API exportée : GRAMMAR_FILTERS, passesGrammar, grammarCounts, grammarTabs.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot4-qualite.mjs (taille et propreté), capture E04.
import { h } from './util.js';
import { formatNumber } from './intl-format.js';

// Quatre filtres, dans l'ordre de la maquette. « Tout » ne filtre rien.
export const GRAMMAR_FILTERS = Object.freeze([
  Object.freeze({ id: 'all', label: 'Tout' }),
  Object.freeze({ id: 'verb', label: 'Verbes' }),
  Object.freeze({ id: 'noun', label: 'Noms' }),
  Object.freeze({ id: 'place', label: 'Lieux' }),
]);

// Une carte passe le filtre si elle correspond à la famille de mots choisie.
// « Lieux » s'appuie sur la catégorie réelle « lieux » ; ces cartes ne comptent pas deux fois dans « Noms ».
export function passesGrammar(card, filter) {
  if (!filter || filter === 'all') return true;
  if (filter === 'verb') return card?.gram === 'verb';
  if (filter === 'noun') return card?.gram === 'noun' && card?.cat !== 'lieux';
  if (filter === 'place') return card?.cat === 'lieux';
  return true;
}

// Compte les cartes de chaque famille, sans estimer ni inventer.
export function grammarCounts(cards) {
  const list = Array.isArray(cards) ? cards : [];
  return {
    all: list.length,
    verb: list.filter((card) => passesGrammar(card, 'verb')).length,
    noun: list.filter((card) => passesGrammar(card, 'noun')).length,
    place: list.filter((card) => passesGrammar(card, 'place')).length,
  };
}

// Rangée de pilules, l'active en noir. Chaque appui prévient l'appelant pour redessiner la grille.
export function grammarTabs({ cards = [], active = 'all', lang = 'fr', onPick } = {}) {
  const counts = grammarCounts(cards);
  // Les quatre familles restent proposées comme sur la maquette E04. Le nombre est le vrai compte des cartes
  // reçues (toutes celles du téléphone, tous dossiers réunis) : « 0 » veut dire qu'il n'y en a aucune de cette famille.
  return h('nav', { class: 'talk-grams', 'aria-label': 'Familles de mots' },
    GRAMMAR_FILTERS.map((filter) => {
      const selected = filter.id === active;
      return h('button', {
        type: 'button',
        class: `talk-gram${selected ? ' active' : ''}`,
        'aria-pressed': selected ? 'true' : 'false',
        onclick: () => { if (typeof onPick === 'function') onPick(filter.id); },
      },
      filter.label,
      filter.id === 'all' ? null : h('span', { class: 'talk-gram-count' }, formatNumber(counts[filter.id], lang)));
    }));
}
