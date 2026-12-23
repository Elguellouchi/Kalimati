import assert from 'node:assert/strict';
import {
  PRINT_PAGE,
  PRINT_COLS,
  PRINT_GAP_MM,
  cellSizeMm,
  placeOf,
  planPrintSheets,
  footerText,
  buildPrintArea,
} from '../modules/print-grid.js';

let checks = 0;
const check = (name, fn) => { fn(); checks += 1; console.log(`OK ${checks} — ${name}`); };

check('chaque case imprimée fait au moins 3 cm × 3 cm (L6-04)', () => {
  // Lecture T08 : 30 mm est écrit ici. Avant, la case était comparée à la constante du module : la baisser suffisait à passer.
  assert.deepEqual(PRINT_COLS, [2, 3, 4, 5]);
  for (const cols of PRINT_COLS) {
    const size = cellSizeMm(cols);
    assert.ok(size.width >= 30, `largeur ${cols} colonnes`);
    assert.ok(size.height >= 30, `hauteur ${cols} colonnes`);
    assert.ok(size.width * cols + PRINT_GAP_MM * (cols - 1) <= PRINT_PAGE.widthMm + 1e-9, `${cols} colonnes tiennent dans la largeur de la feuille`);
    const { rowsPerPage } = planPrintSheets([], cols);
    assert.ok(size.height * rowsPerPage + PRINT_GAP_MM * (rowsPerPage - 1) <= PRINT_PAGE.heightMm + 1e-9, `${cols} colonnes : les rangées tiennent dans la hauteur de la feuille`);
  }
});

check('placeOf lit les positions de la taille active, puis gridRow/gridCol', () => {
  const card = { id: 'c', positions: { 2: { row: 1, col: 2 }, 4: { row: 3, col: 4 } }, gridRow: 9, gridCol: 1 };
  assert.deepEqual(placeOf(card, 2), { row: 1, col: 2 });
  assert.deepEqual(placeOf(card, 4), { row: 3, col: 4 });
  // Taille non calculée : on retombe sur l'ancienne place.
  assert.deepEqual(placeOf(card, 5), { row: 9, col: 1 });
  // Colonne hors de la taille : aucune place.
  assert.equal(placeOf({ id: 'x', positions: { 4: { row: 1, col: 6 } } }, 4), null);
});

const rowMajor = (count, cols) => Array.from({ length: count }, (_, index) => ({
  id: `c-${index + 1}`,
  positions: { [String(cols)]: { row: Math.floor(index / cols) + 1, col: (index % cols) + 1 } },
}));

check('le plan pagine selon les rangées et garde les cases vides (L6-02, L6-04)', () => {
  const cards = rowMajor(20, 2); // 10 rangées de 2
  const plan = planPrintSheets(cards, 2);
  assert.equal(plan.totalRows, 10);
  assert.equal(plan.rowsPerPage, 2);
  assert.equal(plan.pages, 5);
  assert.equal(plan.placed.length, 20);
  // La case (1,1) existe, la case (1,2) aussi ; une case non posée n'est jamais inventée.
  const byPlace = new Map(plan.placed.map((item) => [`${item.row}:${item.col}`, item.card.id]));
  assert.equal(byPlace.get('1:1'), 'c-1');
  assert.equal(byPlace.get('1:2'), 'c-2');
  assert.equal(byPlace.has('1:3'), false);
});

check('les trous de place comptent dans la pagination, pas dans le nombre de cartes', () => {
  const cards = [
    { id: 'a', positions: { 4: { row: 1, col: 1 } } },
    { id: 'b', positions: { 4: { row: 6, col: 4 } } },
  ];
  const plan = planPrintSheets(cards, 4);
  assert.equal(plan.placed.length, 2);
  assert.equal(plan.totalRows, 6);
  assert.equal(plan.pages, 2); // 6 rangées pour 5 par feuille
});

check('le pied de page nomme la catégorie et la date, avec « page x/y » si plusieurs feuilles', () => {
  assert.equal(footerText('Manger', '02/12/2026'), 'Kalimati – grille Manger – 02/12/2026');
  assert.equal(footerText('Manger', '02/12/2026', 0, 2), 'Kalimati – grille Manger – 02/12/2026 — page 1/2');
  assert.equal(footerText('Manger', '02/12/2026', 1, 2), 'Kalimati – grille Manger – 02/12/2026 — page 2/2');
});

// Un document minimal : assez pour lire ce que la feuille écrit.
const fauxDocument = {
  createElement(tag) {
    const node = {
      tag, className: '', textContent: '', dir: '', dataset: {}, children: [], attributes: {},
      style: { setProperty(name, value) { node.style[name] = value; } },
      setAttribute(name, value) { node.attributes[name] = value; },
      append(...items) { node.children.push(...items); },
    };
    return node;
  },
};
const tousLesTextes = (node) => [node.textContent, ...node.children.flatMap(tousLesTextes)].filter(Boolean);

check('l’en-tête et le pied de page n’écrivent aucun prénom : la catégorie, la date et rien d’autre', () => {
  // Lecture T08 : la vraie feuille est fabriquée avec une carte qui porte un prénom. Avant, on cherchait un prénom dans un texte où il n'y en avait pas.
  const cards = [
    { id: 'c-personnes-moi', fr: 'Zouzou (Moi)', childName: 'Zouzou', positions: { 4: { row: 1, col: 1 } } },
    { id: 'c-pain', fr: 'Pain', positions: { 4: { row: 6, col: 2 } } },
  ];
  const area = buildPrintArea({ document: fauxDocument, cards, cols: 4, categoryLabel: 'Manger', dateLabel: '02/12/2026', lang: 'fr' });
  assert.equal(area.children.length, 2, 'deux feuilles');
  area.children.forEach((sheet, index) => {
    const [head, grid, foot] = sheet.children;
    assert.deepEqual(tousLesTextes(head), ['Kalimati — Manger']);
    assert.deepEqual(tousLesTextes(foot), [`Kalimati – grille Manger – 02/12/2026 — page ${index + 1}/2`]);
    assert.deepEqual(tousLesTextes(grid), index ? ['Pain'] : ['Zouzou (Moi)'], 'les mots des cartes restent dans la grille, à leur page');
  });
});

console.log(`\n${checks} vérifications — test-print-grid.mjs`);
