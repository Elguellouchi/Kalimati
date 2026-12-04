// Fichier : modules/share-link.js
// Rôle : lien de partage d'une grille (`https://kalimati.app/#grille=…`) qui transporte UNIQUEMENT
//        la structure (libellés français, ordre, taille). Jamais une photo, une voix, un prénom,
//        un journal, une séance ni un profil. Le nom de la grille lui-même ne voyage pas,
//        car l'adulte peut y avoir écrit un prénom. Création et lecture 100 % locales, sans réseau.
// Version : v10.64 (Lot 14) — fonctions pures, testables dans Node.
// Dépendances : aucune (aucun DOM, aucun fetch).
// API exportée : SHARE_HASH_KEY, SHARE_BASE, limites, shareableStructure, encodeShare, decodeShare,
//        buildShareLink, shareCodeFromHash, parseShareHash, cardsFromShare, cleanShareText.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-share-link-privacy.mjs, tools/e2e/premier-reglage.spec.mjs.
//
// Règles de vie privée tenues ici :
// - shareableStructure ne lit que card.fr, card.gridRow/gridCol et card.positions : rien d'autre
//   n'entre dans la structure, même si la carte porte une photo, une voix ou un prénom ;
// - le lien ne contient que `#grille=<code>` : aucun identifiant de famille, aucune télémétrie ;
// - la lecture ne fait que JSON.parse puis vérifier des types : rien n'est exécuté, rien n'est envoyé.

export const SHARE_HASH_KEY = 'grille';
export const SHARE_BASE = 'https://kalimati.app/';
export const SHARE_MAX_FILE_BYTES = 20 * 1024 * 1024;
export const SHARE_MAX_BUTTONS = 500;
export const SHARE_MAX_ROWS = 100;
export const SHARE_MAX_COLUMNS = 20;
export const SHARE_LABEL_MAX = 40;
export const SHARE_FORMAT = 1;

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;
const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

export function cleanShareText(value, max = SHARE_LABEL_MAX) {
  return String(value ?? '').replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function shareError(message) {
  const error = new Error(message);
  error.share = true;
  return error;
}

// ---------- 1. Place d'une carte dans la grille ----------
function validPlace(place, cols) {
  return Boolean(place) && Number.isInteger(place.row) && Number.isInteger(place.col)
    && place.row >= 1 && place.row <= SHARE_MAX_ROWS && place.col >= 1 && place.col <= cols;
}

function cardPlace(card, cols) {
  const saved = card && card.positions && typeof card.positions === 'object' ? card.positions[String(cols)] : null;
  if (validPlace(saved, cols)) return { row: saved.row, col: saved.col };
  if (validPlace({ row: card?.gridRow, col: card?.gridCol }, cols)) return { row: card.gridRow, col: card.gridCol };
  return null;
}

// ---------- 2. Création : cartes → structure minimale ----------
export function shareableStructure({ cols, cards } = {}) {
  const columns = Number.isInteger(cols) && cols >= 1 && cols <= SHARE_MAX_COLUMNS ? cols : 4;
  const source = Array.isArray(cards) ? cards : [];
  const entries = [];
  for (const card of source) {
    const label = cleanShareText(card && card.fr, SHARE_LABEL_MAX);
    const place = cardPlace(card, columns);
    if (!label || !place) continue;
    entries.push({ label, row: place.row, col: place.col });
  }
  entries.sort((a, b) => a.row - b.row || a.col - b.col);
  return {
    v: SHARE_FORMAT,
    cols: columns,
    buttons: entries.slice(0, SHARE_MAX_BUTTONS).map((entry) => ({ l: entry.label, r: entry.row, c: entry.col })),
  };
}

// ---------- 3. Encodage / décodage sans dépendance (base64url) ----------
export function encodeShare(structure) {
  const json = JSON.stringify(structure);
  const bytes = utf8Encoder.encode(json);
  if (bytes.byteLength > SHARE_MAX_FILE_BYTES) throw shareError('Ce lien est trop volumineux.');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64ToBytes(code) {
  if (typeof code !== 'string' || !code.length || !/^[A-Za-z0-9_-]+$/.test(code)) {
    throw shareError('Ce lien de grille est incomplet ou abîmé.');
  }
  let base64 = code.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) base64 += '=';
  let binary;
  try {
    binary = atob(base64);
  } catch {
    throw shareError('Ce lien de grille est incomplet ou abîmé.');
  }
  if (binary.length > SHARE_MAX_FILE_BYTES) throw shareError('Ce lien est trop volumineux.');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function assertStructure(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw shareError('Ce lien de grille est incomplet ou abîmé.');
  }
  if (data.v !== SHARE_FORMAT) throw shareError('Cette version de lien n’est pas prise en charge.');
  if (!Number.isInteger(data.cols) || data.cols < 1 || data.cols > SHARE_MAX_COLUMNS) {
    throw shareError('Cette grille est trop large pour Kalimati.');
  }
  if (!Array.isArray(data.buttons) || data.buttons.length < 1) {
    throw shareError('Cette grille ne contient aucune carte lisible.');
  }
  if (data.buttons.length > SHARE_MAX_BUTTONS) {
    throw shareError('Cette grille contient trop de boutons (maximum 500).');
  }
  const buttons = [];
  for (const raw of data.buttons) {
    if (!raw || typeof raw !== 'object') throw shareError('Cette grille contient une carte invalide.');
    if (typeof raw.l !== 'string') throw shareError('Cette grille contient une carte invalide.');
    const label = cleanShareText(raw.l, SHARE_LABEL_MAX);
    if (!label) throw shareError('Cette grille contient une carte sans mot.');
    if (!Number.isInteger(raw.r) || raw.r < 1 || raw.r > SHARE_MAX_ROWS) {
      throw shareError('Cette grille contient une place invalide.');
    }
    if (!Number.isInteger(raw.c) || raw.c < 1 || raw.c > data.cols) {
      throw shareError('Cette grille contient une place invalide.');
    }
    buttons.push({ l: label, r: raw.r, c: raw.c });
  }
  return {
    v: SHARE_FORMAT,
    cols: data.cols,
    buttons,
  };
}

export function decodeShare(code) {
  const bytes = base64ToBytes(code);
  let data;
  try {
    data = JSON.parse(utf8Decoder.decode(bytes));
  } catch {
    throw shareError('Ce lien de grille est incomplet ou abîmé.');
  }
  return assertStructure(data);
}

// ---------- 4. Lien ----------
export function buildShareLink(structure, base = SHARE_BASE) {
  let root = String(base || SHARE_BASE);
  if (!root.endsWith('/')) root += '/';
  return `${root}#${SHARE_HASH_KEY}=${encodeShare(structure)}`;
}

export function shareCodeFromHash(hash) {
  const text = String(hash ?? '').replace(/^#/, '');
  const prefix = `${SHARE_HASH_KEY}=`;
  if (!text.startsWith(prefix)) return '';
  return text.slice(prefix.length).split('&')[0];
}

export function parseShareHash(hash) {
  const code = shareCodeFromHash(hash);
  if (!code) return null;
  return decodeShare(code);
}

// ---------- 5. Import : structure → nouvelles cartes (jamais un écrasement) ----------
function nextFree(cols, occupied) {
  const limit = SHARE_MAX_ROWS * cols;
  for (let index = 0; index < limit; index += 1) {
    const row = Math.floor(index / cols) + 1;
    const col = (index % cols) + 1;
    if (!occupied.has(`${row}:${col}`)) return { row, col };
  }
  return { row: SHARE_MAX_ROWS, col: cols };
}

export function cardsFromShare(structure, { cat, cols = structure.cols, now = Date.now() } = {}) {
  const safe = assertStructure(structure);
  const width = Number.isInteger(cols) && cols >= 1 && cols <= SHARE_MAX_COLUMNS ? cols : safe.cols;
  const stamp = Number(now) || Date.now();
  const category = /^obf-[a-z0-9]+$/.test(String(cat || '')) ? cat : `obf-${stamp.toString(36)}`;
  const occupied = new Set();
  const cards = [];
  for (const button of safe.buttons) {
    let row = button.r;
    let col = button.c;
    if (col > width || occupied.has(`${row}:${col}`)) {
      const slot = nextFree(width, occupied);
      row = slot.row;
      col = slot.col;
    }
    occupied.add(`${row}:${col}`);
    const id = `share-${stamp.toString(36)}-${cards.length + 1}`;
    cards.push({
      id,
      wordId: id,
      cat: category,
      fr: button.l,
      sub: '',
      dr: '',
      ar: '',
      emoji: '',
      gram: 'noun',
      visualKey: null,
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
  return { cards };
}
