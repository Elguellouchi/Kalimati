// Fichier : modules/share-link.js
// Rôle : lien de partage d'une grille (`https://app.kalimati.ma/#grille=…`) qui transporte UNIQUEMENT
//        la structure (mots, places, taille, et pour chaque mot sa darija, son arabe, son dessin et son rôle).
//        Jamais une photo, une voix, un prénom, un journal, une séance ni un profil. Le nom de la grille
//        lui-même ne voyage pas, car l'adulte peut y avoir écrit un prénom. Création et lecture 100 % locales.
// Version : v10.64 (Lot 14) — fonctions pures, testables dans Node.
// Dépendances : app-address.js (adresse publique), carte-partagee.js (mêmes règles que le QR et le fichier OBF).
// API exportée : SHARE_HASH_KEY, SHARE_BASE, SHARE_NAME, limites, shareableStructure, encodeShare, decodeShare,
//        buildShareLink, shareCodeFromHash, shareCodeFromText, parseShareHash, cardsFromShare.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-share-link-privacy.mjs, tools/test-lot-al-a18.mjs, tools/e2e/premier-reglage.spec.mjs.
//
// Un bouton : { l: mot, r: ligne, c: colonne } et, facultatifs (ignorés par les téléphones pas encore à jour) :
//   i: pictogramme de la base, m: mot connu de l'application, e: dessin, g: rôle, d: darija en lettres latines, a: en lettres arabes.
//
// Règles de vie privée tenues ici :
// - une carte ne donne que ce que rend ficheDuMot (carte-partagee.js) : rien d'autre n'entre dans la
//   structure, même si la carte porte une photo, une voix ou un prénom ;
// - le lien ne contient que `#grille=<code>` : aucun identifiant de famille, aucune télémétrie ;
// - la lecture ne fait que JSON.parse puis vérifier des types : rien n'est exécuté, rien n'est envoyé.

import { PUBLIC_APP_BASE } from './app-address.js';
import {
  GRILLE, cardPlace, carteRecue, cleanTextValue, ficheDuMot, lireFiche, placesRecues, safeVisualId,
} from './carte-partagee.js';

export const SHARE_HASH_KEY = 'grille';
export const SHARE_BASE = PUBLIC_APP_BASE; // Lot AL (A18-01) : l'adresse de l'application, pas une adresse qui n'est pas à Kalimati
export const SHARE_MAX_BYTES = 200 * 1024; // 200 Ko : bien plus qu'une grille de 500 mots
export const SHARE_MAX_BUTTONS = GRILLE.boutons;
export const SHARE_MAX_ROWS = GRILLE.lignes;
export const SHARE_MAX_COLUMNS = GRILLE.colonnes;
export const SHARE_LABEL_MAX = GRILLE.mot;
export const SHARE_FORMAT = 1;
export const SHARE_NAME = 'Grille partagée';

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

function shareError(message) {
  const error = new Error(message);
  error.share = true;
  return error;
}

// ---------- 1. Création : cartes → structure minimale ----------
// prenoms : prénoms à ne jamais écrire (carte-partagee.js, nomsPrives). catalogue : mots connus de l'application.
export function shareableStructure({ cols, cards, prenoms = [], catalogue } = {}) {
  const columns = Number.isInteger(cols) && cols >= 1 && cols <= SHARE_MAX_COLUMNS ? cols : 4;
  const source = Array.isArray(cards) ? cards : [];
  const entries = [];
  for (const card of source) {
    const fiche = ficheDuMot(card, { prenoms, catalogue });
    const place = cardPlace(card, columns);
    if (!fiche || !place) continue;
    const image = safeVisualId(card.visualKey || card.vkey);
    entries.push({ l: fiche.mot, r: place.row, c: place.col, ...(image ? { i: image } : {}), ...fiche.plus });
  }
  entries.sort((a, b) => a.r - b.r || a.c - b.c);
  return {
    v: SHARE_FORMAT,
    cols: columns,
    buttons: entries.slice(0, SHARE_MAX_BUTTONS),
  };
}

// ---------- 2. Encodage / décodage sans dépendance (base64url) ----------
export function encodeShare(structure) {
  const json = JSON.stringify(structure);
  const bytes = utf8Encoder.encode(json);
  if (bytes.byteLength > SHARE_MAX_BYTES) throw shareError('Ce lien est trop volumineux.');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64ToBytes(code) {
  if (typeof code !== 'string' || !code.length || !/^[A-Za-z0-9_-]+$/.test(code)) {
    throw shareError('Ce lien de grille est incomplet ou abîmé.');
  }
  if (code.length > Math.ceil((SHARE_MAX_BYTES * 4) / 3) + 4) throw shareError('Ce lien est trop volumineux.');
  let base64 = code.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) base64 += '=';
  let binary;
  try {
    binary = atob(base64);
  } catch {
    throw shareError('Ce lien de grille est incomplet ou abîmé.');
  }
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
    const label = cleanTextValue(raw.l, SHARE_LABEL_MAX);
    if (!label) throw shareError('Cette grille contient une carte sans mot.');
    if (!Number.isInteger(raw.r) || raw.r < 1 || raw.r > SHARE_MAX_ROWS) {
      throw shareError('Cette grille contient une place invalide.');
    }
    if (!Number.isInteger(raw.c) || raw.c < 1 || raw.c > data.cols) {
      throw shareError('Cette grille contient une place invalide.');
    }
    const image = safeVisualId(raw.i);
    buttons.push({ l: label, r: raw.r, c: raw.c, ...(image ? { i: image } : {}), ...lireFiche(raw) });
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

// ---------- 3. Lien ----------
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

// Lien collé en entier, ou au milieu d'un message : la grille est lue quelle que soit l'adresse écrite devant (A18-36, et les liens
// envoyés avec l'ancienne adresse, A18-01).
export function shareCodeFromText(text) {
  return new RegExp(`#${SHARE_HASH_KEY}=([A-Za-z0-9_-]+)`).exec(String(text ?? ''))?.[1] || '';
}

export function parseShareHash(hash) {
  const code = shareCodeFromHash(hash);
  if (!code) return null;
  return decodeShare(code);
}

// ---------- 4. Import : structure → nouvelles cartes (jamais un écrasement) ----------
// cols : taille de la grille sur CE téléphone. locales : ses cartes, pour garder les mots de la famille.
export function cardsFromShare(structure, { cat, cols = structure.cols, now = Date.now(), catalogue, locales = [] } = {}) {
  const safe = assertStructure(structure);
  const width = Number.isInteger(cols) && cols >= 1 && cols <= SHARE_MAX_COLUMNS ? cols : safe.cols;
  const stamp = Number(now) || Date.now();
  const category = /^obf-[a-z0-9]+$/.test(String(cat || '')) ? cat : `obf-${stamp.toString(36)}`;
  const places = placesRecues(safe.buttons.map((button) => ({ row: button.r, col: button.c })), { cols: width, origine: safe.cols });
  const cards = safe.buttons.map((button, index) => carteRecue({
    id: `share-${stamp.toString(36)}-${index + 1}`, cat: category, order: index, mot: button.l,
    fiche: lireFiche(button), image: button.i, place: places[index], catalogue, locales,
  }));
  return { cards };
}
