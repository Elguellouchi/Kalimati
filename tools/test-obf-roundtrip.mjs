// tools/test-obf-roundtrip.mjs — Lot 13 (L13-06) : une grille exportée puis réimportée
// garde ses libellés, son ordre et sa taille de grille, en .obf comme en .obz.
import assert from 'node:assert/strict';
import {
  buildObfBoard, buildObzBytes, cardsFromBoard, parseObfBoard, readObfFile, serializeObf,
  OBF_FORMAT, ARASAAC_LICENSE,
} from '../modules/obf.js';

const ok = (message) => console.log(`✓ ${message}`);

const CARDS = [
  { id: 'c-manger', fr: 'Manger', sayFr: 'je veux manger', gridRow: 1, gridCol: 1 },
  { id: 'c-boire', fr: 'Boire', sayFr: 'je veux boire', gridRow: 1, gridCol: 2 },
  { id: 'c-dormir', fr: 'Dormir', gridRow: 2, gridCol: 1 },
  { id: 'c-jouer', fr: 'Jouer', gridRow: 2, gridCol: 3 },
];

const imageBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');
const imageFor = async (card) => ({
  key: `mulberry:${card.id}`, mime: 'image/svg+xml', bytes: imageBytes, license: ARASAAC_LICENSE,
});

const built = await buildObfBoard({ id: 'kalimati-manger', name: 'Manger', locale: 'fr', cols: 4, cards: CARDS, imageFor });
assert.equal(built.board.format, OBF_FORMAT, 'format open-board-0.1');
assert.equal(built.board.grid.rows, 2);
assert.equal(built.board.grid.columns, 4);
assert.equal(built.board.grid.order[0][0], 'c-manger');
assert.equal(built.board.grid.order[1][2], 'c-jouer');
assert.equal(built.images.length, 4, 'une image par carte');
ok('export : grille 2 × 4, ordre des cartes conservé, 4 images libres');

// ---------- .obf seul : export → lecture → cartes ----------
const obfText = serializeObf(built.board, built.images, { embedImages: true });
const plain = JSON.parse(obfText);
assert.equal(plain.format, OBF_FORMAT);
assert.ok(plain.images.every((image) => image.data.startsWith('data:image/') && image.content_type === 'image/svg+xml'), 'images embarquées dans le champ « data » (Lot AL, A18-07)');
// Lecture T08 : aucun champ « url » (image en ligne) ni « path » : tout est dans le fichier. Avant, seule l'adresse d'ARASAAC était cherchée.
assert.equal(plain.images.length, 4);
assert.ok(plain.images.every((image) => !('url' in image) && !('path' in image)), 'aucune image chargée depuis une URL distante');
const parsed = parseObfBoard(obfText);
const { cards } = cardsFromBoard(parsed, { cat: 'obf-test1', cols: 4, now: 1700000000000 });
assert.deepEqual(cards.map((card) => card.fr), ['Manger', 'Boire', 'Dormir', 'Jouer'], 'mêmes libellés, même ordre');
assert.deepEqual(cards.map((card) => [card.gridRow, card.gridCol]), [[1, 1], [1, 2], [2, 1], [2, 3]], 'mêmes places');
assert.deepEqual(cards.map((card) => card.positions['4']), [
  { row: 1, col: 1 }, { row: 1, col: 2 }, { row: 2, col: 1 }, { row: 2, col: 3 },
], 'positions enregistrées pour la taille 4');
assert.equal(new Set(cards.map((card) => card.id)).size, cards.length, 'identifiants uniques');
ok('.obf : export puis import = mêmes libellés, même ordre, même taille (4 colonnes)');

// ---------- .obz : export → lecture du zip → mêmes cartes ----------
const obz = buildObzBytes(built.board, built.images);
const zipRead = await readObfFile({ bytes: obz, fileName: 'manger.obz' });
assert.equal(zipRead.board.name, 'Manger');
assert.equal(zipRead.images.length, 4, 'les 4 images sont dans le zip');
assert.ok(zipRead.manifest && zipRead.manifest.root === 'boards/kalimati-manger.obf', 'manifest root vers la grille');
assert.ok(zipRead.manifest.license.includes('non commercial'), 'manifest rappelle l’usage non commercial');
assert.equal(zipRead.manifest.format, OBF_FORMAT);
const fromZip = cardsFromBoard(zipRead.board, { cat: 'obf-test2', cols: 4, now: 1700000000000 }).cards;
assert.deepEqual(fromZip.map((card) => card.fr), ['Manger', 'Boire', 'Dormir', 'Jouer']);
assert.deepEqual(fromZip.map((card) => [card.gridRow, card.gridCol]), [[1, 1], [1, 2], [2, 1], [2, 3]]);
ok(`.obz : zip lu sans dépendance (${obz.length} octets), manifest + grille + images, mêmes cartes`);

// ---------- Une grille sur 3 colonnes garde ses 3 colonnes ----------
const narrow = await buildObfBoard({ id: 'kalimati-narrow', name: 'Trois', cols: 3, cards: CARDS.slice(0, 3) });
const narrowCards = cardsFromBoard(parseObfBoard(serializeObf(narrow.board, [])), { cat: 'obf-test3', cols: 3 }).cards;
assert.deepEqual(narrowCards.map((card) => [card.gridRow, card.gridCol]), [[1, 1], [1, 2], [2, 1]]);
assert.equal(narrowCards[0].positions['3'].col, 1);
ok('taille de grille 3 : les places restent justes au retour');

// ---------- Une carte sans place est ignorée, jamais inventée ----------
const placed = await buildObfBoard({ id: 'kalimati-drop', name: 'Drop', cards: [{ id: 'x', fr: 'Sans place' }] });
assert.equal(placed.board.buttons.length, 0, 'une carte sans place ni ligne/colonne ne sort pas');
ok('carte sans place : ignorée à l’export (aucune place inventée)');

console.log('test-obf-roundtrip : OK');
