// Fichier : modules/qr-transfer.js
// Rôle : transfert d'une grille entre deux téléphones par QR Code, sans serveur. Le contenu est la
//        structure de la grille au format ouvert du Lot 13 (libellés, ordre, taille, identifiants de
//        pictogrammes de la base), compressé puis découpé en parties numérotées.
// Version : v10.65 (Lot 15) — fonctions pures, testables dans Node.
// Dépendances : obf.js (mêmes règles de place et de texte propre que le format ouvert).
// API exportée : QR_PREFIX, QR_FORMAT, limites, transferableStructure, buildQrParts, extractQrParts,
//        mergeQrParts, assembleParts, decodeQrText, cardsFromQr, cleanQrText, safeVisualId.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-qr-privacy.mjs, tools/test-qr-roundtrip.mjs, tools/e2e/qr.spec.mjs.
//
// Règles de vie privée tenues ici :
// - transferableStructure ne lit que card.fr, card.gridRow/gridCol, card.positions et card.visualKey/vkey :
//   jamais card.photo, card.video, card.audios ni les journaux et séances, même si la carte les porte ;
// - l'identifiant d'image est un simple nom de pictogramme de la base, jamais une URL ni des octets ;
// - la lecture ne fait que de la décompression locale et du JSON vérifié type par type : rien n'est exécuté,
//   rien n'est envoyé.

import {
  OBF_MAX_BUTTONS, OBF_MAX_COLUMNS, OBF_MAX_ROWS, cardPlace, cleanTextValue,
} from './obf.js';

export const QR_PREFIX = 'KLI15';
export const QR_FORMAT = 1;
export const QR_MAX_BYTES = 100 * 1024; // 100 Ko de contenu reçu au maximum
export const QR_MAX_BUTTONS = OBF_MAX_BUTTONS; // 500 boutons
export const QR_MAX_PARTS = 99;
export const QR_PART_CHARS = 1000; // taille d'une partie, en caractères du texte encodé
export const QR_LABEL_MAX = 40;
export const QR_NAME = 'Grille reçue (QR)';

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;
const PART_PATTERN = new RegExp(`${QR_PREFIX}:(\\d{1,2})/(\\d{1,2}):([A-Za-z0-9_-]*)`, 'g');

function qrError(message) {
  const error = new Error(message);
  error.qr = true;
  return error;
}

export function cleanQrText(value, max = QR_LABEL_MAX) {
  return String(value ?? '').replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

// Identifiant de pictogramme de la base : nom simple, jamais une adresse ni un chemin.
export function safeVisualId(value) {
  const id = String(value ?? '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9:._-]{0,79}$/.test(id)) return '';
  if (id.includes('..') || id.includes('//')) return '';
  return id;
}

function visualIdOf(card) {
  return safeVisualId(card && (card.visualKey || card.vkey));
}

// ---------- 1. Cartes du téléphone → structure transférable ----------
export function transferableStructure({ cols, cards } = {}) {
  const columns = Number.isInteger(cols) && cols >= 1 && cols <= OBF_MAX_COLUMNS ? cols : 4;
  const entries = [];
  for (const card of Array.isArray(cards) ? cards : []) {
    const label = cleanTextValue(card && card.fr, QR_LABEL_MAX);
    const place = cardPlace(card, columns);
    if (!label || !place) continue;
    const item = [place.row, place.col, label];
    const id = visualIdOf(card);
    if (id) item.push(id);
    entries.push(item);
  }
  entries.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (entries.length > QR_MAX_BUTTONS) throw qrError('Cette grille contient trop de boutons (maximum 500).');
  return { v: QR_FORMAT, c: columns, b: entries };
}

// ---------- 2. Encodage sans dépendance (base64url) ----------
function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(text) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]+$/.test(text)) {
    throw qrError('Ce texte de grille est incomplet ou abîmé.');
  }
  let base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) base64 += '=';
  let binary;
  try {
    binary = atob(base64);
  } catch {
    throw qrError('Ce texte de grille est incomplet ou abîmé.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// ---------- 3. Compression locale (deflate-raw), avec repli non compressé ----------
async function compressBytes(bytes) {
  if (typeof CompressionStream === 'undefined') return { flag: 'r', data: bytes };
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const packed = new Uint8Array(await new Response(stream).arrayBuffer());
    return packed.length < bytes.length ? { flag: 'z', data: packed } : { flag: 'r', data: bytes };
  } catch {
    return { flag: 'r', data: bytes };
  }
}

async function decompressBytes(flag, bytes) {
  if (flag === 'r') return bytes;
  if (flag !== 'z') throw qrError('Ce texte de grille n’est pas reconnu.');
  if (typeof DecompressionStream === 'undefined') {
    throw qrError('Ce téléphone ne sait pas ouvrir cette grille compressée.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ---------- 4. Parts numérotées ----------
export async function buildQrParts({ cols, cards, chunkChars = QR_PART_CHARS } = {}) {
  const structure = transferableStructure({ cols, cards });
  if (!structure.b.length) throw qrError('Cette grille ne contient aucune carte à envoyer.');
  const json = utf8Encoder.encode(JSON.stringify(structure));
  if (json.length > QR_MAX_BYTES) throw qrError('Cette grille est trop grande pour un transfert par QR.');
  const packed = await compressBytes(json);
  const payload = packed.flag + bytesToBase64Url(packed.data);
  const size = Number.isInteger(chunkChars) && chunkChars >= 100 ? chunkChars : QR_PART_CHARS;
  const chunks = [];
  for (let i = 0; i < payload.length; i += size) chunks.push(payload.slice(i, i + size));
  if (chunks.length > QR_MAX_PARTS) throw qrError('Cette grille demande trop de QR Codes (maximum 99).');
  const total = chunks.length;
  return {
    total,
    structure,
    payload,
    parts: chunks.map((chunk, index) => `${QR_PREFIX}:${index + 1}/${total}:${chunk}`),
  };
}

export function extractQrParts(text) {
  const parts = [];
  const source = String(text ?? '');
  PART_PATTERN.lastIndex = 0;
  let match = PART_PATTERN.exec(source);
  while (match) {
    const index = Number(match[1]);
    const total = Number(match[2]);
    if (index >= 1 && total >= 1 && total <= QR_MAX_PARTS && index <= total) {
      parts.push({ index, total, chunk: match[3] });
    }
    match = PART_PATTERN.exec(source);
  }
  return parts;
}

// Ajoute les parties qui viennent d'être lues à celles déjà vues par la caméra.
// Une partie d'une autre grille (total différent) est ignorée ; un doublon identique ne compte qu'une fois.
export function mergeQrParts(existing, incoming) {
  const kept = new Map();
  let total = 0;
  const list = [
    ...(Array.isArray(existing) ? existing : []),
    ...(Array.isArray(incoming) ? incoming : []),
  ];
  for (const part of list) {
    if (!part || !Number.isInteger(part.index) || !Number.isInteger(part.total)) continue;
    if (part.index < 1 || part.index > part.total || part.total > QR_MAX_PARTS) continue;
    if (total && part.total !== total) continue;
    total = part.total;
    const previous = kept.get(part.index);
    if (previous && previous.chunk !== part.chunk) continue;
    kept.set(part.index, { index: part.index, total, chunk: String(part.chunk ?? '') });
  }
  const parts = [...kept.values()].sort((a, b) => a.index - b.index);
  return { parts, have: parts.length, total };
}

export function assembleParts(parts) {
  const list = Array.isArray(parts) ? parts : [];
  if (!list.length) throw qrError('Ce texte ne contient pas de grille Kalimati.');
  const total = list[0].total;
  if (!Number.isInteger(total) || total < 1 || total > QR_MAX_PARTS) {
    throw qrError('Ce texte de grille est incomplet ou abîmé.');
  }
  const byIndex = new Map();
  for (const part of list) {
    if (!part || part.total !== total) throw qrError('Les morceaux du QR ne viennent pas de la même grille.');
    if (byIndex.has(part.index) && byIndex.get(part.index) !== part.chunk) {
      throw qrError('Deux morceaux du QR se contredisent.');
    }
    byIndex.set(part.index, String(part.chunk ?? ''));
  }
  const missing = [];
  let payload = '';
  for (let index = 1; index <= total; index += 1) {
    if (!byIndex.has(index)) { missing.push(index); continue; }
    payload += byIndex.get(index);
  }
  if (missing.length) {
    const error = qrError(`Il manque ${missing.length} morceau${missing.length > 1 ? 'x' : ''} sur ${total}.`);
    error.missing = missing;
    error.total = total;
    throw error;
  }
  if (!payload.length) throw qrError('Ce texte de grille est vide.');
  if (payload.length > Math.ceil((QR_MAX_BYTES * 4) / 3) + 4) {
    throw qrError('Cette grille est trop volumineuse (maximum 100 Ko).');
  }
  return { payload, total };
}

// ---------- 5. Lecture et validation stricte ----------
function validateStructure(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw qrError('Ce texte n’est pas une grille Kalimati.');
  }
  if (data.v !== QR_FORMAT) throw qrError('Cette version de grille n’est pas prise en charge.');
  if (!Number.isInteger(data.c) || data.c < 1 || data.c > OBF_MAX_COLUMNS) {
    throw qrError('La taille de la grille est invalide.');
  }
  if (!Array.isArray(data.b) || !data.b.length) throw qrError('Cette grille ne contient aucune carte.');
  if (data.b.length > QR_MAX_BUTTONS) throw qrError('Cette grille contient trop de boutons (maximum 500).');
  const buttons = [];
  for (const item of data.b) {
    let row;
    let col;
    let rawLabel;
    let rawId;
    if (Array.isArray(item)) {
      if (item.length < 3 || item.length > 4) throw qrError('Cette grille contient une carte invalide.');
      [row, col, rawLabel, rawId] = item;
    } else if (item && typeof item === 'object') {
      ({ r: row, c: col, label: rawLabel, id: rawId } = item);
    } else {
      throw qrError('Cette grille contient une carte invalide.');
    }
    if (!Number.isInteger(row) || row < 1 || row > OBF_MAX_ROWS) {
      throw qrError('Cette grille contient une place invalide.');
    }
    if (!Number.isInteger(col) || col < 1 || col > data.c) {
      throw qrError('Cette grille contient une place invalide.');
    }
    if (typeof rawLabel !== 'string') throw qrError('Cette grille contient une carte invalide.');
    const label = cleanTextValue(rawLabel, QR_LABEL_MAX);
    if (!label) throw qrError('Cette grille contient une carte sans mot.');
    if (rawId !== undefined && typeof rawId !== 'string') {
      throw qrError('Cette grille contient un pictogramme invalide.');
    }
    buttons.push({ r: row, c: col, label, id: safeVisualId(rawId) });
  }
  return { v: QR_FORMAT, c: data.c, b: buttons };
}

export async function decodeQrText(input) {
  const parts = typeof input === 'string' ? extractQrParts(input) : input;
  const { payload } = assembleParts(parts);
  const flag = payload[0];
  const bytes = base64UrlToBytes(payload.slice(1));
  if (bytes.length > QR_MAX_BYTES) throw qrError('Cette grille est trop volumineuse (maximum 100 Ko).');
  const raw = await decompressBytes(flag, bytes);
  if (raw.length > QR_MAX_BYTES) throw qrError('Cette grille est trop volumineuse (maximum 100 Ko).');
  let data;
  try {
    data = JSON.parse(utf8Decoder.decode(raw));
  } catch {
    throw qrError('Ce texte de grille est incomplet ou abîmé.');
  }
  return validateStructure(data);
}

// ---------- 6. Structure → nouvelles cartes (jamais un écrasement) ----------
function nextFree(cols, occupied) {
  const limit = OBF_MAX_ROWS * cols;
  for (let index = 0; index < limit; index += 1) {
    const row = Math.floor(index / cols) + 1;
    const col = (index % cols) + 1;
    if (!occupied.has(`${row}:${col}`)) return { row, col };
  }
  return { row: OBF_MAX_ROWS, col: cols };
}

export function cardsFromQr(structure, { cat, cols = structure.c, now = Date.now() } = {}) {
  const safe = validateStructure(structure);
  const width = Number.isInteger(cols) && cols >= 1 && cols <= OBF_MAX_COLUMNS ? cols : safe.c;
  const stamp = Number(now) || Date.now();
  const category = /^obf-[a-z0-9]+$/.test(String(cat || '')) ? cat : `obf-${stamp.toString(36)}`;
  const occupied = new Set();
  const cards = [];
  for (const button of safe.b) {
    let row = button.r;
    let col = button.c;
    if (col > width || occupied.has(`${row}:${col}`)) {
      const slot = nextFree(width, occupied);
      row = slot.row;
      col = slot.col;
    }
    occupied.add(`${row}:${col}`);
    const id = `qr-${stamp.toString(36)}-${cards.length + 1}`;
    cards.push({
      id,
      wordId: id,
      cat: category,
      fr: button.label,
      sub: '',
      dr: '',
      ar: '',
      emoji: '',
      gram: 'noun',
      visualKey: button.id || null,
      sayFr: '',
      sayAr: '',
      photo: null,
      video: null,
      audios: {},
      order: cards.length,
      gridRow: row,
      gridCol: col,
      positions: { [String(width)]: { row, col } },
      hidden: false,
    });
  }
  return { cards, cols: width };
}
