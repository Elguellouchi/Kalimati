// lexique-search.js — recherche du lexique chargée à la demande.
// v10.80 : la liste complète n'est plus construite au chargement de Progrès (Lot K, K3).
// Dépendances : ./util.js, ./lexicon-badge.js.
// API exportée : lexiqueSearch, normalizeSearch, SEARCH_PAGE.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/e2e/lexique.spec.mjs, tools/e2e/safari-reel.spec.mjs.
import { h, btn } from './util.js';
import { lexiconBadge } from './lexicon-badge.js';

// Nombre de résultats affichés à chaque « Voir plus ».
export const SEARCH_PAGE = 50;

// Sans accent, sans majuscule, et avec les lettres arabes ramenées à leur forme simple :
// « école » trouve « ecole », « أكل » trouve « اكل ».
// Lot AL (A06-22) : « oeuf » trouve « œuf », l'apostrophe courbe de l'iPhone vaut l'apostrophe droite, un tiret vaut un espace.
export function normalizeSearch(value = '') {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’‘ʼ`]/g, "'")
    .replace(/[-\s]+/g, ' ')
    .trim();
}

function wordRow(word, categoryLabel, lang) {
  return h('div', { class: 'lexique-word' },
    h('strong', {}, word.fr), h('span', {}, word.drLat), h('span', { dir: 'rtl' }, word.drAr),
    // Lot AL (A23-10) : le palier d'un mot pas encore relu suit seulement sa place dans la liste : il ne veut rien dire, il n'est pas montré.
    word.status === 'brouillon' ? null : h('span', {}, `Palier ${word.palier}`), h('span', {}, categoryLabel(word.categorie, lang)),
    lexiconBadge({ lexicon: { status: word.status } }));
}

// Construit le panneau de recherche. Rien ne s'affiche tant qu'il n'y a ni lettre ni catégorie.
export function lexiqueSearch({ words, categories, categoryLabel, lang = 'fr' }) {
  const input = h('input', {
    id: 'lexique-search-input',
    type: 'search',
    class: 'lexique-search-input',
    'aria-label': 'Chercher un mot',
    placeholder: 'Français, darija ou arabe',
    autocomplete: 'off',
    spellcheck: 'false',
    enterkeyhint: 'search',
  });
  const select = h('select', { id: 'lexique-search-cat', class: 'lexique-search-cat', 'aria-label': 'Catégorie du mot' },
    h('option', { value: '' }, 'Toutes les catégories'),
    ...categories.map((category) => h('option', { value: category.id }, categoryLabel(category.id, lang))));
  const count = h('p', { class: 'note lexique-search-count', role: 'status' }, 'Tape une lettre ou choisis une catégorie.');
  const list = h('div', { class: 'lexique-words' });
  const more = btn('Voir plus', () => render(), 'ghost');
  more.id = 'lexique-search-more';
  more.hidden = true;

  let matches = [];
  let shown = 0;

  const reset = () => {
    matches = [];
    shown = 0;
    list.replaceChildren();
    more.hidden = true;
    count.textContent = 'Tape une lettre ou choisis une catégorie.';
  };

  const render = () => {
    if (shown === 0) list.replaceChildren();
    const next = matches.slice(shown, shown + SEARCH_PAGE);
    for (const word of next) list.append(wordRow(word, categoryLabel, lang));
    shown += next.length;
    more.hidden = shown >= matches.length;
    count.textContent = matches.length
      ? `${matches.length} mot${matches.length > 1 ? 's' : ''} trouvé${matches.length > 1 ? 's' : ''} · ${shown} affiché${shown > 1 ? 's' : ''}`
      : 'Aucun mot ne correspond.';
  };

  const update = () => {
    const query = normalizeSearch(input.value);
    const category = select.value;
    if (!query && !category) { reset(); return; }
    matches = words.filter((word) => {
      if (category && word.categorie !== category) return false;
      if (!query) return true;
      return [word.fr, word.drLat, word.drAr, word.arStandard]
        .some((value) => value && normalizeSearch(value).includes(query));
    });
    shown = 0;
    list.replaceChildren();
    if (matches.length) render();
    else {
      more.hidden = true;
      count.textContent = 'Aucun mot ne correspond.';
    }
  };

  input.addEventListener('input', update);
  select.addEventListener('change', update);

  const section = h('section', { class: 'lexique-search', id: 'lexique-search', hidden: true },
    h('h4', {}, 'Chercher un mot'),
    h('div', { class: 'lexique-search-fields' }, input, select),
    count, list, more);

  return { section, focus: () => input.focus() };
}
