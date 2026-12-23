// parler-grille.js — Lot AL : trois outils de la grille de Parler, sortis de views.js (800 lignes au plus par fichier).
// Flèches du clavier, balayage visuel (l'enfant touche n'importe où), tableau CAA à imprimer.
// Dépendances : ../data.js, aba.js, impression.js, languages.js, lexique-rules.js, util.js.
// API exportée : arrowTarget, bindScanTouch, printAacBoard.
// État partagé : aucun (tout est reçu en paramètre).
// Journal erreurs : aucun ici (impression.js note ses pannes).
// Tests : tools/test-lot-al-a08.mjs.
import { GRAMMAR } from '../data.js';
import { firstName } from './aba.js';
import { arabicText } from './ecran-arabe.js';
import { imprimerFeuille } from './impression.js';
import { categoryName, formatDarijaText } from './languages.js';
import { allCategories } from './lexique-rules.js';
import { h } from './util.js';

// Lot 10 (LAcc-45) : les flèches du clavier suivent la position réelle des cartes à l'écran.
function focusableGridCards(grid) {
  return [...grid.querySelectorAll('button.card')]
    .filter((card) => card.tabIndex !== -1 && card.style.visibility !== 'hidden' && card.getClientRects().length > 0);
}

export function arrowTarget(grid, current, key, rtl) {
  const cards = focusableGridCards(grid);
  if (cards.length < 2) return null;
  // Lot AL (A08-57) : dans une famille de mots ou un lieu, les cartes n'ont pas de place écrite : elles se suivent.
  const cols = Number.parseInt(getComputedStyle(grid).getPropertyValue('--cols'), 10) || 4;
  const cell = (card) => {
    const row = Number.parseInt(card.style.gridRow, 10);
    if (row) return { row, col: Number.parseInt(card.style.gridColumn, 10) || 0 };
    const i = cards.indexOf(card);
    return { row: Math.floor(i / cols) + 1, col: (i % cols) + 1 };
  };
  const from = cell(current);
  let [dr, dc] = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[key] || [0, 0];
  if (rtl) dc = -dc;
  let best = null;
  let bestScore = Infinity;
  for (const card of cards) {
    if (card === current) continue;
    const to = cell(card);
    const rowDelta = to.row - from.row;
    const colDelta = to.col - from.col;
    const forward = dr ? Math.sign(rowDelta) === dr : Math.sign(colDelta) === dc;
    if (!forward) continue;
    const primary = Math.abs(dr ? rowDelta : colDelta);
    const secondary = Math.abs(dr ? colDelta : rowDelta);
    const score = primary * 10 + secondary;
    if (score < bestScore) { best = card; bestScore = score; }
  }
  return best;
}

// Balayage visuel : l'enfant touche l'écran n'importe où, la carte entourée est choisie.
// Lot AL (A08-21) : tout vrai bouton hors de la grille (sortir d'un lieu, dire la phrase, onglets…) garde son rôle.
// Lot AL (A08-22) : la voix part au doigt posé ; la carte sous le doigt ne parle donc plus à la place de celle entourée.
// La carte choisie est celle qui était entourée quand le doigt s'est posé, même si l'anneau avance pendant l'appui.
export function bindScanTouch(view, ringed) {
  let aimed = null;
  let relaying = false;
  const ownButton = (target) => {
    const control = target.closest('button, a, input, select, textarea, summary, label, video');
    return (control && !control.matches('.grid .card')) || Boolean(target.closest('.talk-adult'));
  };
  view.addEventListener('pointerdown', (e) => {
    aimed = null;
    if (ownButton(e.target)) return;
    aimed = ringed();
    if (e.target.closest('.card') !== aimed) e.stopPropagation();
  }, { capture: true });
  view.addEventListener('pointercancel', () => { aimed = null; }, { capture: true });
  view.addEventListener('pointerup', () => { const mine = aimed; setTimeout(() => { if (aimed === mine) aimed = null; }, 700); }, { capture: true });
  view.addEventListener('click', (e) => {
    if (relaying || ownButton(e.target)) return;
    const card = aimed || ringed();
    aimed = null;
    if (!card || e.target.closest('.card') === card) return;
    e.preventDefault();
    e.stopPropagation();
    relaying = true;
    try { card.click(); } finally { relaying = false; }
  }, { capture: true });
}

// Apport PictoTEA : impression / export PDF du tableau CAA personnalisé (avec vraies photos / pictos)
// cards : les cartes que l'enfant voit ; cardVisual et label viennent d'app.js.
export function printAacBoard({ cards, cardVisual, label }) {
  const cols = allCategories.map((cat) => {
    const items = cards.filter((c) => c.cat === cat.id);
    if (!items.length) return null;
    return h('div', { class: 'aac-print-cat' },
      h('h3', { style: { '--cat': cat.color, '--cat-soft': cat.colorSoft || '#8A8175' } }, `${cat.emoji || ''} ${categoryName(cat, 'fr')}`.trim()),
      h('div', { class: 'aac-print-grid' }, items.map((c) => {
        const gram = GRAMMAR[c.gram] || GRAMMAR.noun;
        return h('div', { class: 'aac-print-card', style: { '--gram': gram.color, '--gram-soft': gram.colorSoft || '#8A8175' } },
          cardVisual(c),
          // Lot AL (A09-45, A08-60) : les deux langues restent sur la feuille ; la darija suit l'écriture choisie.
          h('strong', { translate: 'no' }, label(c, 'fr')),
          c.dr || c.ar ? h('small', { dir: 'auto', translate: 'no' }, formatDarijaText({ dr: c.dr, ar: c.ar })) : null);
      })));
  }).filter(Boolean);
  const area = h('div', { class: 'print-area' },
    h('div', { class: 'print-sheet aac-print-sheet' },
      h('h1', {}, `Tableau de communication CAA · ${firstName()}`),
      h('p', { class: 'note' }, 'Support papier / plastifié pour la maison, le cartable et la classe.'),
      ...cols));
  void imprimerFeuille(area, { titre: arabicText('Tableau de communication CAA') });
}
