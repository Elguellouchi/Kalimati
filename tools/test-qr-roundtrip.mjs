// tools/test-qr-roundtrip.mjs — Lot 15 (L15-05) : une grille envoyée puis reçue par QR garde
// ses libellés, son ordre et sa taille, y compris quand elle est découpée en plusieurs QR.
// Le QR lui-même est relu par un décodeur écrit ici, indépendant du générateur (mode octets, niveau M).
import assert from 'node:assert/strict';
import { qrMatrix } from '../modules/qr-code.js';
import {
  QR_MAX_BYTES, QR_MAX_BUTTONS, QR_PREFIX, assembleParts, buildQrParts, cardsFromQr,
  decodeQrText, extractQrParts, mergeQrParts, safeVisualId, transferableStructure,
} from '../modules/qr-transfer.js';

const ok = (message) => console.log(`✓ ${message}`);

// ---------- Décodeur QR minimal (contrôle indépendant du générateur) ----------
const ECC_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26,
  26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const BLOCKS_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14,
  16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

function alignPositions(version) {
  if (version <= 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const result = [6];
  for (let pos = version * 4 + 10; result.length < count; pos -= step) result.splice(1, 0, pos);
  return result;
}

function functionMap(version, size) {
  const func = new Uint8Array(size * size);
  const mark = (x, y) => { if (x >= 0 && y >= 0 && x < size && y < size) func[y * size + x] = 1; };
  const block = (cx, cy, half) => {
    for (let dy = -half; dy <= half; dy += 1) for (let dx = -half; dx <= half; dx += 1) mark(cx + dx, cy + dy);
  };
  for (let i = 0; i < size; i += 1) { mark(6, i); mark(i, 6); }
  block(3, 3, 4); block(size - 4, 3, 4); block(3, size - 4, 4);
  const align = alignPositions(version);
  const last = align.length - 1;
  for (let i = 0; i <= last; i += 1) {
    for (let j = 0; j <= last; j += 1) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      block(align[i], align[j], 2);
    }
  }
  for (let i = 0; i <= 5; i += 1) mark(8, i);
  mark(8, 7); mark(8, 8); mark(7, 8);
  for (let i = 9; i < 15; i += 1) mark(14 - i, 8);
  for (let i = 0; i < 8; i += 1) mark(size - 1 - i, 8);
  for (let i = 8; i < 15; i += 1) mark(8, size - 15 + i);
  mark(8, size - 8);
  if (version >= 7) {
    for (let i = 0; i < 18; i += 1) { mark(size - 11 + (i % 3), Math.floor(i / 3)); mark(Math.floor(i / 3), size - 11 + (i % 3)); }
  }
  return func;
}

function maskBit(mask, x, y) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

function readFormat(modules, size) {
  let bits = 0;
  const add = (x, y, index) => { bits |= modules[y * size + x] << index; };
  for (let i = 0; i <= 5; i += 1) add(8, i, i);
  add(8, 7, 6); add(8, 8, 7); add(7, 8, 8);
  for (let i = 9; i < 15; i += 1) add(14 - i, 8, i);
  const data = (bits ^ 0x5412) >>> 10;
  let rem = data;
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const expected = ((data << 10) | rem) ^ 0x5412;
  assert.equal(bits >>> 0, expected >>> 0, 'BCH du format QR valide');
  assert.equal(data >>> 3, 0, 'niveau de correction M (bits 00)');
  let copie = 0;
  for (let i = 0; i < 8; i += 1) copie |= modules[8 * size + (size - 1 - i)] << i;
  for (let i = 8; i < 15; i += 1) copie |= modules[(size - 15 + i) * size + 8] << i;
  assert.equal(copie, bits, 'les deux copies du format sont identiques');
  return data & 7;
}

// ---------- Lecture T08 : ce qu'une vraie caméra exige, et que le décodeur ne regardait pas ----------
// Correction Reed-Solomon, sur GF(256) avec des tables de puissances (une autre méthode que celle du générateur).
const EXP = new Uint8Array(510);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i += 1) { EXP[i] = x; EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; }
function verifierCorrection(bloc, eccLen) {
  for (let racine = 0; racine < eccLen; racine += 1) {
    let somme = 0;
    for (const octet of bloc) somme = (somme ? EXP[LOG[somme] + racine] : 0) ^ octet;
    assert.equal(somme, 0, 'octets de correction justes : sinon aucun téléphone ne lit ce QR');
  }
}

// Les repères que la caméra cherche : trois grands carrés, lignes en pointillés, petits carrés, module noir, version (deux copies).
function verifierReperes(version, size, modules) {
  const noir = (x, y) => modules[y * size + x] === 1;
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        if (cx + dx < 0 || cy + dy < 0 || cx + dx >= size || cy + dy >= size) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        assert.equal(noir(cx + dx, cy + dy), dist !== 2 && dist !== 4, 'grand carré de repérage dessiné');
      }
    }
  }
  for (let i = 8; i < size - 8; i += 1) assert.ok(noir(6, i) === (i % 2 === 0) && noir(i, 6) === (i % 2 === 0), 'ligne en pointillés dessinée');
  const align = alignPositions(version);
  const last = align.length - 1;
  align.forEach((x, i) => align.forEach((y, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) assert.equal(noir(x + dx, y + dy), Math.max(Math.abs(dx), Math.abs(dy)) !== 1, 'petit carré d’alignement dessiné');
    }
  }));
  assert.ok(noir(8, size - 8), 'module noir présent');
  if (version >= 7) {
    let droite = 0; let bas = 0;
    for (let i = 0; i < 18; i += 1) {
      const a = size - 11 + (i % 3); const b = Math.floor(i / 3);
      droite |= Number(noir(a, b)) << i;
      bas |= Number(noir(b, a)) << i;
    }
    assert.equal(droite, bas, 'les deux copies de la version sont identiques');
    assert.equal(droite >>> 12, version, 'numéro de version écrit dans le QR');
    let reste = droite;
    for (let i = 17; i >= 12; i -= 1) if (reste & (1 << i)) reste ^= 0x1F25 << (i - 12);
    assert.equal(reste, 0, 'BCH de la version valide');
  }
}

function decodeQr({ size, modules }) {
  assert.equal((size - 17) % 4, 0, 'taille de QR cohérente');
  const version = (size - 17) / 4;
  verifierReperes(version, size, modules);
  const func = functionMap(version, size);
  const mask = readFormat(modules, size);
  const cells = modules.slice();
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) if (!func[y * size + x] && maskBit(mask, x, y)) cells[y * size + x] ^= 1;
  }
  const rawModules = (() => {
    let result = (16 * version + 128) * version + 64;
    const count = alignPositions(version).length;
    if (version >= 2) result -= (25 * count - 10) * count - 55;
    if (version >= 7) result -= 36;
    return result;
  })();
  const total = Math.floor(rawModules / 8);
  const bits = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!func[y * size + x]) bits.push(cells[y * size + x]);
      }
    }
  }
  const words = new Uint8Array(total);
  for (let i = 0; i < total * 8; i += 1) words[i >>> 3] |= bits[i] << (7 - (i & 7));

  // Dé-entrelacement des blocs.
  const numBlocks = BLOCKS_M[version];
  const eccLen = ECC_M[version];
  const numShort = numBlocks - (total % numBlocks);
  const shortLen = Math.floor(total / numBlocks);
  const longDataLen = shortLen - eccLen + 1;
  const blocks = Array.from({ length: numBlocks }, () => []);
  let pos = 0;
  for (let i = 0; i < longDataLen; i += 1) {
    for (let j = 0; j < numBlocks; j += 1) {
      if (i === longDataLen - 1 && j < numShort) continue;
      blocks[j].push(words[pos]); pos += 1;
    }
  }
  const data = [];
  for (const block of blocks) data.push(...block);
  // Lecture T08 : le reste, ce sont les octets de correction. Un téléphone les vérifie : une seule erreur de calcul et le QR est illisible.
  assert.equal(total - pos, numBlocks * eccLen, 'nombre d’octets de correction');
  const corrections = blocks.map(() => []);
  for (let i = 0; i < eccLen; i += 1) for (let j = 0; j < numBlocks; j += 1) { corrections[j].push(words[pos]); pos += 1; }
  blocks.forEach((block, j) => verifierCorrection([...block, ...corrections[j]], eccLen));

  let cursor = 0;
  const readBits = (count) => {
    let value = 0;
    for (let i = 0; i < count; i += 1) {
      const byte = data[(cursor + i) >>> 3];
      value = (value << 1) | ((byte >>> (7 - ((cursor + i) & 7))) & 1);
    }
    cursor += count;
    return value;
  };
  assert.equal(readBits(4), 0b0100, 'mode octets');
  const length = readBits(version <= 9 ? 8 : 16);
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) bytes[i] = readBits(8);
  return new TextDecoder().decode(bytes);
}

// ---------- 1. Le QR se relit exactement ----------
const samples = ['KLI15:1/1:bonjour', `${QR_PREFIX}:2/3:${'AbC_-9'.repeat(120)}`, 'Grille : Manger, Boire, Dormir ✓', 'مرحبا كليماتي'];
for (const sample of samples) {
  const matrix = qrMatrix(sample);
  assert.equal(decodeQr(matrix), sample, `QR relu : ${sample.slice(0, 24)}…`);
}
// Lecture T08 : toutes les tailles de QR qu'une partie peut demander (jusqu'à 1 000 caractères, plus l'en-tête et le numéro).
const taillesVues = new Set();
for (let longueur = 10; longueur <= 1020; longueur += 10) {
  const texte = `${QR_PREFIX}:`.padEnd(longueur, 'aB3_-x');
  const matrix = qrMatrix(texte);
  taillesVues.add((matrix.size - 17) / 4);
  assert.equal(decodeQr(matrix), texte, `QR relu : ${longueur} caractères`);
}
assert.ok(taillesVues.size >= 18, `tailles de QR essayées : ${[...taillesVues].join(', ')}`);
ok('QR : matrice relue à l’identique (latin, long, ponctuation, lettres arabes)');

// ---------- 2. Grille courte : une seule partie ----------
const SHORT = [
  { id: 'c1', fr: 'Manger', gridRow: 1, gridCol: 1, visualKey: 'emotion:content' },
  { id: 'c2', fr: 'Boire', gridRow: 1, gridCol: 2 },
  { id: 'c3', fr: 'Dormir', gridRow: 2, gridCol: 1 },
  { id: 'c4', fr: 'Jouer', gridRow: 2, gridCol: 3 },
];
const short = await buildQrParts({ cols: 4, cards: SHORT });
assert.equal(short.total, 1, 'petite grille : un seul QR');
assert.match(short.parts[0], new RegExp(`^${QR_PREFIX}:1/1:`));
assert.equal(decodeQr(qrMatrix(short.parts[0])), short.parts[0], 'le QR affiché se relit');
const shortStructure = await decodeQrText(short.parts.join('\n'));
assert.deepEqual(shortStructure.b.map((b) => [b.r, b.c, b.label]), [[1, 1, 'Manger'], [1, 2, 'Boire'], [2, 1, 'Dormir'], [2, 3, 'Jouer']], 'mêmes libellés, même ordre');
assert.equal(shortStructure.b[0].id, 'emotion:content', 'identifiant de pictogramme de la base transmis');
const shortCards = cardsFromQr(shortStructure, { cat: 'obf-test1', cols: 4, now: 1700000000000 }).cards;
assert.deepEqual(shortCards.map((card) => card.fr), ['Manger', 'Boire', 'Dormir', 'Jouer']);
assert.deepEqual(shortCards.map((card) => [card.gridRow, card.gridCol]), [[1, 1], [1, 2], [2, 1], [2, 3]]);
assert.equal(shortCards[0].visualKey, 'emotion:content');
assert.equal(shortCards[1].visualKey, null);
assert.equal(new Set(shortCards.map((card) => card.id)).size, shortCards.length, 'identifiants uniques');
ok('petite grille : envoi, réception, cartes identiques (libellés, ordre, places, pictogramme)');

// ---------- 3. Grille longue : plusieurs parties numérotées ----------
const LONG = Array.from({ length: 200 }, (_, index) => ({
  id: `c${index}`,
  fr: `Mot ${index + 1} ${((index + 1) * 2654435761 % 46656).toString(36)}-${((index + 7) * 40503 % 1296).toString(36)}`,
  gridRow: Math.floor(index / 5) + 1,
  gridCol: (index % 5) + 1,
  positions: { 5: { row: Math.floor(index / 5) + 1, col: (index % 5) + 1 } },
}));
const many = await buildQrParts({ cols: 5, cards: LONG });
assert.ok(many.total >= 2, `grille longue découpée (${many.total} parties)`);
assert.equal(new Set(many.parts).size, many.total, 'parties toutes différentes');
many.parts.forEach((part, index) => assert.match(part, new RegExp(`^${QR_PREFIX}:${index + 1}/${many.total}:`), 'numérotation des parties'));
for (const part of many.parts) assert.equal(decodeQr(qrMatrix(part)), part, 'chaque QR se relit');
// Les parties arrivent dans le désordre, avec un doublon identique : la grille se remonte quand même.
const shuffled = [...many.parts].reverse();
const withDuplicate = [...shuffled, shuffled[0]];
const longStructure = await decodeQrText(withDuplicate.join('  \n'));
assert.equal(longStructure.b.length, 200);
assert.deepEqual(longStructure.b.map((b) => b.label), LONG.map((card) => card.fr));
assert.deepEqual(longStructure.b.map((b) => [b.r, b.c]), LONG.map((card) => [card.gridRow, card.gridCol]));
ok(`grille longue : ${many.total} QR, remontés dans le désordre avec doublon`);

// ---------- 3 bis. Caméra : les QR lus un par un s'accumulent ----------
// Le téléphone ne voit qu'un QR à la fois ; chaque lecture ajoute sa partie à celles déjà vues.
let cameraParts = [];
const scanOrder = [...many.parts].reverse();
for (const part of scanOrder) {
  const incoming = extractQrParts(part);
  const merged = mergeQrParts(cameraParts, incoming);
  cameraParts = merged.parts;
  assert.equal(merged.total, many.total, 'le total reste celui de la même grille');
}
assert.equal(cameraParts.length, many.total, 'toutes les parties lues par la caméra sont gardées');
const cameraStructure = await decodeQrText(cameraParts);
assert.deepEqual(cameraStructure.b.map((b) => b.label), LONG.map((card) => card.fr), 'caméra : mêmes libellés, même ordre');
// Un QR d'une autre grille ne se mélange pas : la lecture repart de zéro avec elle (Lot AL, A18-28 : avant, elle était
// ignorée pour toujours et la bonne grille restait bloquée). Un doublon identique ne compte qu'une fois.
const before = cameraParts.length;
const foreign = mergeQrParts(cameraParts, extractQrParts(`${QR_PREFIX}:1/2:AAAA`));
assert.deepEqual([foreign.parts.length, foreign.total, foreign.parts[0].chunk, foreign.autre], [1, 2, 'AAAA', true], 'une partie d’une autre grille repart de zéro, sans mélange');
const twice = mergeQrParts(cameraParts, extractQrParts(many.parts[0]));
assert.equal(twice.parts.length, before, 'relire le même QR ne crée pas de doublon');
ok('caméra : QR lus un par un et assemblés (ordre inverse), grille étrangère jamais mélangée');

// ---------- 4. Erreurs calmes ----------
assert.equal(extractQrParts('bonjour').length, 0, 'texte sans partie reconnue');
await assert.rejects(
  () => decodeQrText(many.parts.slice(0, many.total - 1).join('\n')),
  (error) => error.qr === true && error.missing.length === 1,
  'il manque un morceau : message calme',
);
// Lecture T08 : même numéro de grille, morceau différent. Avant, le faux morceau n'avait pas de numéro : il était refusé pour une autre raison.
const contradictory = [...many.parts, many.parts[1].replace(/:[A-Za-z0-9_-]+\./, ':AAAA.')];
assert.throws(() => assembleParts(extractQrParts(contradictory.join('\n'))), (error) => error.qr === true && /se contredisent/.test(error.message), 'deux morceaux contradictoires refusés');
const etranger = [...many.parts, `${QR_PREFIX}:2/${many.total}:AAAA`];
assert.throws(() => assembleParts(extractQrParts(etranger.join('\n'))), (error) => error.qr === true && /même grille/.test(error.message), 'un morceau d’une autre grille est refusé');
const forged = `${QR_PREFIX}:1/1:${'A'.repeat(Math.ceil((QR_MAX_BYTES * 4) / 3) + 32)}`;
await assert.rejects(() => decodeQrText(forged), (error) => error.qr === true && /100 Ko/.test(error.message), 'au-delà de 100 Ko : refus calme');
ok('réception : parties manquantes, contradictoires ou trop grosses = message calme');

// ---------- 5. Validation stricte de la structure ----------
const bad = (data) => `${QR_PREFIX}:1/1:r${Buffer.from(`${JSON.stringify(data)}`, 'utf8').toString('base64url')}`;
// Lecture T08 : la même fabrique donne d'abord une grille correcte, acceptée ; ensuite chaque refus doit venir de la bonne règle.
const refus = (motif) => (error) => error.qr === true && motif.test(error.message);
assert.deepEqual((await decodeQrText(bad({ v: 1, c: 20, b: [[1, 20, 'X']] }))).b, [{ r: 1, c: 20, label: 'X', id: '' }], 'témoin : une grille correcte de 20 colonnes est acceptée');
await assert.rejects(() => decodeQrText(bad({ v: 9, c: 4, b: [[1, 1, 'X']] })), refus(/version de grille/), 'version inconnue refusée');
await assert.rejects(() => decodeQrText(bad({ v: 1, c: 21, b: [[1, 1, 'X']] })), refus(/taille de la grille/), 'grille trop large refusée');
await assert.rejects(() => decodeQrText(bad({ v: 1, c: 4, b: [] })), refus(/aucune carte/), 'grille vide refusée');
await assert.rejects(() => decodeQrText(bad({ v: 1, c: 4, b: [[1, 1, 42]] })), refus(/carte invalide/), 'libellé non texte refusé');
await assert.rejects(() => decodeQrText(bad({ v: 1, c: 4, b: [[1, 1, 'X']].concat(Array.from({ length: QR_MAX_BUTTONS }, () => [1, 1, 'Y'])) })), refus(/maximum 500/), 'plus de 500 boutons refusé');
await assert.rejects(() => decodeQrText('<html><script>alert(1)</script></html>'), (error) => error.qr === true, 'HTML refusé');
assert.equal(safeVisualId('emotion:content'), 'emotion:content');
assert.equal(safeVisualId('https://exemple.test/x.png'), '', 'une adresse n’est jamais un identifiant');
assert.equal(safeVisualId('../../secret'), '', 'un chemin n’est jamais un identifiant');
assert.equal(safeVisualId('javascript:alert(1)'), '', 'du code n’est jamais un identifiant');
const unsafe = transferableStructure({ cols: 4, cards: [{ fr: 'Manger', gridRow: 1, gridCol: 1, visualKey: 'javascript:alert(1)' }] });
assert.equal(unsafe.b[0].length, 3, 'pictogramme invalide : la carte part avec son libellé seul');
ok('structure : types vérifiés, 500 boutons, 20 colonnes, aucune adresse acceptée');

console.log('test-qr-roundtrip : OK');
