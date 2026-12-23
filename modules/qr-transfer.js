// Fichier : modules/qr-transfer.js
// Rôle : transfert d'une grille entre deux téléphones par QR Code, sans serveur. Le contenu est la
//        structure de la grille (libellés, ordre, taille, identifiants de pictogrammes de la base, et pour chaque mot sa
//        darija, son arabe, son dessin et son rôle), compressée puis découpée en parties numérotées.
// Version : v10.65 (Lot 15) — fonctions pures, testables dans Node.
// Dépendances : carte-partagee.js (mêmes règles que le lien et le fichier OBF), archive-zip.js (décompression limitée).
// API exportée : QR_PREFIX, QR_FORMAT, limites, transferableStructure, buildQrParts, extractQrParts,
//        mergeQrParts, assembleParts, decodeQrText, cardsFromQr, safeVisualId.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-qr-privacy.mjs, tools/test-qr-roundtrip.mjs, tools/test-lot-al-a18.mjs, tools/e2e/qr.spec.mjs.
//
// Format, lisible dans les deux sens avec les téléphones pas encore à jour (Lot AL) :
//   { v: 1, c: colonnes, b: [[ligne, colonne, mot, pictogramme]], x: [fiche ou 0, dans le même ordre] }  « x » est ignoré par les anciens ;
//   une partie : KLI15:<rang>/<total>:<morceau>.<numéro de grille>   « .numéro » est ignoré par les anciens, et peut manquer.
//
// Règles de vie privée tenues ici :
// - une carte ne donne que ce que rend ficheDuMot (carte-partagee.js) : jamais une photo, une vidéo, une voix, un journal,
//   une séance ni le prénom de l'enfant, même si la carte les porte ;
// - l'identifiant d'image est un simple nom de pictogramme de la base, jamais une URL ni des octets ;
// - la lecture ne fait que de la décompression locale et du JSON vérifié type par type : rien n'est exécuté,
//   rien n'est envoyé.

import { crc32, inflateLimited } from './archive-zip.js';
import {
  GRILLE, cardPlace, carteRecue, cleanTextValue, ficheDuMot, lireFiche, placesRecues, safeVisualId,
} from './carte-partagee.js';

export { safeVisualId };

export const QR_PREFIX = 'KLI15';
export const QR_FORMAT = 1;
export const QR_MAX_BYTES = 100 * 1024; // 100 Ko de contenu reçu au maximum
export const QR_MAX_BUTTONS = GRILLE.boutons; // 500 boutons
export const QR_MAX_PARTS = 99;
// Taille d'une partie, en caractères du texte encodé. Lot AL (A18-11) : 400 au lieu de 1000, soit un QR de 81 cases au lieu de
// 129 : assez gros à l'écran pour la caméra d'un autre téléphone. Une très grande grille garde 99 parties, plus longues.
export const QR_PART_CHARS = 400;
const QR_PART_MAX = 1000;
export const QR_LABEL_MAX = GRILLE.mot;
export const QR_NAME = 'Grille reçue (QR)';

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();
// Le morceau s'arrête au morceau suivant, même collé sans espace ni retour à la ligne (A18-28).
const PART_PATTERN = new RegExp(`${QR_PREFIX}:(\\d{1,2})/(\\d{1,2}):([A-Za-z0-9_-]*?)(?:\\.([0-9a-z]{4}))?(?=${QR_PREFIX}:|[^A-Za-z0-9_-]|$)`, 'g');

function qrError(message) {
  const error = new Error(message);
  error.qr = true;
  return error;
}

// Numéro court d'une grille, tiré de son contenu : deux grilles ne se mélangent plus pendant la lecture (A18-28).
const numeroDe = (payload) => crc32(utf8Encoder.encode(payload)).toString(36).padStart(4, '0').slice(-4);

// ---------- 1. Cartes du téléphone → structure transférable ----------
export function transferableStructure({ cols, cards, prenoms = [], catalogue } = {}) {
  const columns = Number.isInteger(cols) && cols >= 1 && cols <= GRILLE.colonnes ? cols : 4;
  const entries = [];
  for (const card of Array.isArray(cards) ? cards : []) {
    const fiche = ficheDuMot(card, { prenoms, catalogue });
    const place = cardPlace(card, columns);
    if (!fiche || !place) continue;
    const item = [place.row, place.col, fiche.mot];
    const id = safeVisualId(card.visualKey || card.vkey);
    if (id) item.push(id);
    entries.push({ item, plus: Object.keys(fiche.plus).length ? fiche.plus : 0 });
  }
  entries.sort((a, b) => a.item[0] - b.item[0] || a.item[1] - b.item[1]);
  if (entries.length > QR_MAX_BUTTONS) throw qrError('Cette grille contient trop de boutons (maximum 500).');
  const structure = { v: QR_FORMAT, c: columns, b: entries.map((entry) => entry.item) };
  if (entries.some((entry) => entry.plus)) structure.x = entries.map((entry) => entry.plus);
  return structure;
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
    return { flag: 'r', data: bytes, echec: true }; // rendu à l'écran d'envoi, qui l'écrit au journal
  }
}

async function decompressBytes(flag, bytes) {
  if (flag === 'r') return bytes;
  if (flag !== 'z') throw qrError('Ce texte de grille n’est pas reconnu.');
  if (typeof DecompressionStream === 'undefined') {
    throw qrError('Ce téléphone ne sait pas ouvrir cette grille compressée.');
  }
  const out = await inflateLimited(bytes, QR_MAX_BYTES); // Lot AL (A18-09) : s'arrête à 100 Ko, au lieu de tout ouvrir d'abord
  if (!out) throw qrError('Cette grille est trop volumineuse (maximum 100 Ko).');
  return out;
}

// ---------- 4. Parts numérotées ----------
export async function buildQrParts({ cols, cards, chunkChars = QR_PART_CHARS, prenoms = [], catalogue } = {}) {
  const structure = transferableStructure({ cols, cards, prenoms, catalogue });
  if (!structure.b.length) throw qrError('Cette grille ne contient aucune carte à envoyer.');
  const json = utf8Encoder.encode(JSON.stringify(structure));
  if (json.length > QR_MAX_BYTES) throw qrError('Cette grille est trop grande pour un transfert par QR.');
  const packed = await compressBytes(json);
  const payload = packed.flag + bytesToBase64Url(packed.data);
  const voulu = Number.isInteger(chunkChars) && chunkChars >= 100 ? chunkChars : QR_PART_CHARS;
  const size = Math.max(voulu, Math.ceil(payload.length / QR_MAX_PARTS));
  if (size > QR_PART_MAX) throw qrError('Cette grille demande trop de QR Codes (maximum 99).');
  const chunks = [];
  for (let i = 0; i < payload.length; i += size) chunks.push(payload.slice(i, i + size));
  const total = chunks.length;
  const numero = numeroDe(payload);
  return {
    total,
    structure,
    payload,
    sansCompression: packed.echec === true,
    parts: chunks.map((chunk, index) => `${QR_PREFIX}:${index + 1}/${total}:${chunk}.${numero}`),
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
      parts.push({ index, total, chunk: match[3], numero: match[4] || '' });
    }
    match = PART_PATTERN.exec(source);
  }
  return parts;
}

// Ajoute les parties qui viennent d'être lues à celles déjà vues par la caméra ; un doublon identique ne compte qu'une fois.
// Lot AL (A18-28) : une partie d'une AUTRE grille (numéro, total ou contenu différent) repart de zéro avec cette grille-là. Avant,
// elle était mélangée ou ignorée pour toujours, et la bonne grille restait bloquée. `autre` le dit à l'écran.
export function mergeQrParts(existing, incoming) {
  const kept = new Map();
  let total = 0;
  let numero = '';
  let autre = false;
  const list = [
    ...(Array.isArray(existing) ? existing : []),
    ...(Array.isArray(incoming) ? incoming : []),
  ];
  for (const part of list) {
    if (!part || !Number.isInteger(part.index) || !Number.isInteger(part.total)) continue;
    if (part.index < 1 || part.index > part.total || part.total > QR_MAX_PARTS) continue;
    const chunk = String(part.chunk ?? '');
    const sien = String(part.numero ?? '');
    const previous = kept.get(part.index);
    if (kept.size && (part.total !== total || sien !== numero || (previous && previous.chunk !== chunk))) {
      kept.clear();
      autre = true;
    }
    total = part.total;
    numero = sien;
    kept.set(part.index, { index: part.index, total, chunk, numero });
  }
  const parts = [...kept.values()].sort((a, b) => a.index - b.index);
  return { parts, have: parts.length, total, autre };
}

export function assembleParts(parts) {
  const list = Array.isArray(parts) ? parts : [];
  if (!list.length) throw qrError('Ce texte ne contient pas de grille Kalimati.');
  const total = list[0].total;
  if (!Number.isInteger(total) || total < 1 || total > QR_MAX_PARTS) {
    throw qrError('Ce texte de grille est incomplet ou abîmé.');
  }
  const byIndex = new Map();
  const numero = String(list[0].numero ?? '');
  for (const part of list) {
    if (!part || part.total !== total || String(part.numero ?? '') !== numero) throw qrError('Les morceaux du QR ne viennent pas de la même grille.');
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
  if (numero && numeroDe(payload) !== numero) throw qrError('Ce texte de grille est incomplet ou abîmé.');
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
  if (!Number.isInteger(data.c) || data.c < 1 || data.c > GRILLE.colonnes) {
    throw qrError('La taille de la grille est invalide.');
  }
  if (!Array.isArray(data.b) || !data.b.length) throw qrError('Cette grille ne contient aucune carte.');
  if (data.b.length > QR_MAX_BUTTONS) throw qrError('Cette grille contient trop de boutons (maximum 500).');
  const fiches = Array.isArray(data.x) ? data.x : [];
  const buttons = [];
  data.b.forEach((item, index) => {
    let row;
    let col;
    let rawLabel;
    let rawId;
    let rawFiche = fiches[index];
    if (Array.isArray(item)) {
      if (item.length < 3 || item.length > 4) throw qrError('Cette grille contient une carte invalide.');
      [row, col, rawLabel, rawId] = item;
    } else if (item && typeof item === 'object') {
      ({ r: row, c: col, label: rawLabel, id: rawId, fiche: rawFiche } = item);
    } else {
      throw qrError('Cette grille contient une carte invalide.');
    }
    if (!Number.isInteger(row) || row < 1 || row > GRILLE.lignes) {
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
    const fiche = lireFiche(rawFiche);
    buttons.push({ r: row, c: col, label, id: safeVisualId(rawId), ...(Object.keys(fiche).length ? { fiche } : {}) });
  });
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
// cols : taille de la grille sur CE téléphone. locales : ses cartes, pour garder les mots de la famille.
export function cardsFromQr(structure, { cat, cols = structure.c, now = Date.now(), catalogue, locales = [] } = {}) {
  const safe = validateStructure(structure);
  const width = Number.isInteger(cols) && cols >= 1 && cols <= GRILLE.colonnes ? cols : safe.c;
  const stamp = Number(now) || Date.now();
  const category = /^obf-[a-z0-9]+$/.test(String(cat || '')) ? cat : `obf-${stamp.toString(36)}`;
  const places = placesRecues(safe.b.map((button) => ({ row: button.r, col: button.c })), { cols: width, origine: safe.c });
  const cards = safe.b.map((button, index) => carteRecue({
    id: `qr-${stamp.toString(36)}-${index + 1}`, cat: category, order: index, mot: button.label,
    fiche: button.fiche, image: button.id, place: places[index], catalogue, locales,
  }));
  return { cards, cols: width };
}
