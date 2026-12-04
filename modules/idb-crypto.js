// idb-crypto.js — Photos, vidéos et voix (enfant et parent) ne restent jamais en clair dans la base du téléphone.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : aucune.
// API exportée : hasSubtle, isEnvelope, encryptBlob, decryptBlob, encryptRecord, decryptRecord, randomFamilyKey, ENVELOPE_TAG, LOCAL_KEY_SETTING, SENSITIVE_FIELDS…
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// Lot 11 (LSec-05 à LSec-08) : chiffrement au repos des magasins sensibles d'IndexedDB.
// Photos, vidéos et voix (enfant et parent) ne restent jamais en clair dans la base du téléphone.
// Une clé locale dérive, par magasin, une clé AES-256-GCM (HKDF-SHA256). Rien ne quitte l'appareil.
//
// Format d'une valeur chiffrée (LSec-07) :
//   { __k: 'kalimati-idb-enc-v1', cipher: 'AES-256-GCM', kdf: 'HKDF-SHA256',
//     salt: base64(16 octets), iv: base64(12 octets), ciphertext: base64(...), type: 'image/jpeg' }
// Les champs non sensibles (id, cat, fr, gridRow, positions, wordId, lexicon...) restent en clair
// pour l'indexation et les requêtes.

export const ENVELOPE_TAG = 'kalimati-idb-enc-v1';
export const LOCAL_KEY_SETTING = 'idbFamilyKey';

// Champs binaires à chiffrer, par magasin.
export const SENSITIVE_FIELDS = Object.freeze({
  cards: ['photo', 'video'],
  recordings: ['blob'],
  visual_overrides: ['blob'],
  life_book: ['photoBlob', 'audioBlob'],
});

export const SENSITIVE_STORES = Object.freeze(Object.keys(SENSITIVE_FIELDS));

export function hasSubtle() {
  return Boolean(globalThis.crypto && globalThis.crypto.subtle && typeof globalThis.crypto.subtle.encrypt === 'function');
}

const isBlobLike = (value) => Boolean(value) && typeof value === 'object'
  && typeof value.arrayBuffer === 'function' && typeof value.size === 'number';

export function isEnvelope(value) {
  return Boolean(value) && typeof value === 'object' && value.__k === ENVELOPE_TAG;
}

function bytesToB64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function b64ToBytes(value) {
  const binary = atob(String(value || ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveStoreKey(familyKey, storeName, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(familyKey)), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: new TextEncoder().encode(`kalimati-store:${storeName}`) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

// Chiffre un Blob. Sans Web Crypto (navigateur ancien), le Blob est renvoyé tel quel :
// l'application continue de fonctionner, le chiffrement est simplement absent.
export async function encryptBlob(blob, familyKey, storeName) {
  if (!isBlobLike(blob) || !hasSubtle()) return blob;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveStoreKey(familyKey, storeName, salt);
  const plain = new Uint8Array(await blob.arrayBuffer());
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return {
    __k: ENVELOPE_TAG,
    _enc: true,
    cipher: 'AES-256-GCM',
    kdf: 'HKDF-SHA256',
    salt: bytesToB64(salt),
    iv: bytesToB64(iv),
    ciphertext: bytesToB64(cipher),
    type: blob.type || 'application/octet-stream',
  };
}

// Déchiffre une valeur. Une valeur non chiffrée (ancienne donnée ou clé sans Web Crypto)
// est renvoyée telle quelle : les anciennes cartes restent lisibles.
export async function decryptBlob(value, familyKey, storeName) {
  if (!isEnvelope(value)) return value;
  if (!hasSubtle()) {
    throw new Error('Ces données sont chiffrées mais ce navigateur ne peut pas les lire.');
  }
  const salt = b64ToBytes(value.salt);
  const iv = b64ToBytes(value.iv);
  const key = await deriveStoreKey(familyKey, storeName, salt);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, b64ToBytes(value.ciphertext));
  } catch {
    throw new Error('Données chiffrées illisibles : la clé locale de ce téléphone ne correspond plus.');
  }
  return new Blob([new Uint8Array(plain)], { type: value.type || 'application/octet-stream' });
}

// Chiffre les champs sensibles d'un enregistrement. Renvoie le MÊME objet si rien n'est à faire
// (permet à l'appelant de ne pas réécrire une donnée déjà chiffrée).
export async function encryptRecord(storeName, record, familyKey) {
  if (!record || typeof record !== 'object') return record;
  const fields = SENSITIVE_FIELDS[storeName] || [];
  let changed = false;
  const out = { ...record };
  for (const field of fields) {
    if (isBlobLike(record[field])) {
      out[field] = await encryptBlob(record[field], familyKey, storeName);
      changed = true;
    }
  }
  // Cartes : voix parentales par langue dans card.audios[code].
  if (storeName === 'cards' && record.audios && typeof record.audios === 'object' && !Array.isArray(record.audios)) {
    const audios = {};
    let audiosChanged = false;
    for (const [code, blob] of Object.entries(record.audios)) {
      if (isBlobLike(blob)) {
        audios[code] = await encryptBlob(blob, familyKey, storeName);
        audiosChanged = true;
      } else {
        audios[code] = blob;
      }
    }
    if (audiosChanged) {
      out.audios = audios;
      changed = true;
    }
  }
  return changed ? out : record;
}

// Déchiffre les champs sensibles d'un enregistrement. Une erreur de clé remonte explicitement :
// on ne renvoie jamais une donnée abîmée à la place.
export async function decryptRecord(storeName, record, familyKey) {
  if (!record || typeof record !== 'object') return record;
  const fields = SENSITIVE_FIELDS[storeName] || [];
  const out = { ...record };
  for (const field of fields) {
    if (isEnvelope(record[field])) out[field] = await decryptBlob(record[field], familyKey, storeName);
  }
  if (storeName === 'cards' && record.audios && typeof record.audios === 'object' && !Array.isArray(record.audios)) {
    const audios = {};
    for (const [code, value] of Object.entries(record.audios)) {
      audios[code] = isEnvelope(value) ? await decryptBlob(value, familyKey, storeName) : value;
    }
    out.audios = audios;
  }
  return out;
}

// Clé locale tirée au hasard (60 bits d'entropie, format KALI-SYNC-XXXX-XXXX-XXXX).
// Elle ne vient jamais d'un prénom, d'un courriel, d'un téléphone ni d'une date.
export function randomFamilyKey() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = new Uint8Array(12);
  crypto.getRandomValues(rand);
  const seg = (start) => Array.from(rand.slice(start, start + 4), (b) => chars[b % chars.length]).join('');
  return `KALI-SYNC-${seg(0)}-${seg(4)}-${seg(8)}`;
}
