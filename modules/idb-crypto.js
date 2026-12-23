// idb-crypto.js — chiffre les photos, vidéos et voix des cartes, les enregistrements, les photos partagées et le cahier de vie.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : aucune.
// API exportée : hasSubtle, isEnvelope, envelopeId, encryptBlob, decryptBlob, encryptRecord, decryptRecord, needsWork, sensitiveValues, replaceSensitive,
//   randomFamilyKey, ILLISIBLE, ENVELOPE_TAG, LOCAL_KEY_SETTING, SENSITIVE_FIELDS, VIDEO_RANGEE, estRangee…
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-idb-encryption.mjs, tools/test-lot-al-a02.mjs, tools/test-lot-al-raccords.mjs.
// Lot 11 (LSec-05 à LSec-08) : chiffrement au repos des magasins sensibles d'IndexedDB (liste : SENSITIVE_FIELDS).
// Lot AL (A02-24) : les fichiers rangés dans les réglages ne sont PAS chiffrés ici : photos de scènes, vidéos modèles,
// vidéo du mot de la semaine, voix des histoires, voix des étapes de routine (magasin schedule_config).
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

// Lot AL (A02-03) : ce qui n'a pas pu être déchiffré voyage avec la fiche sous ce symbole ({ champs, audios }).
// Un symbole suit les copies « { ...carte } », mais ne part jamais dans un JSON ni dans la base : le paquet chiffré
// d'origine est remis à sa place à l'écriture suivante, il n'est jamais détruit.
export const ILLISIBLE = Symbol('kalimati-illisible');

export const isBlobLike = (value) => Boolean(value) && typeof value === 'object'
  && typeof value.arrayBuffer === 'function' && typeof value.size === 'number';

// Lot AL (A02-39) : à l'ouverture, la vidéo d'une carte n'est plus déchiffrée (long, et lourd en mémoire). La carte porte cette marque à la
// place : « il y a une vidéo, elle est rangée ». db.js remet le vrai fichier à chaque écriture ; carte-video.js le lit au toucher.
export const VIDEO_RANGEE = Object.freeze({ rangee: true });
export const estRangee = (value) => Boolean(value) && typeof value === 'object' && value.rangee === true;

export function isEnvelope(value) {
  return Boolean(value) && typeof value === 'object' && value.__k === ENVELOPE_TAG;
}

// Chaque paquet a son sel et son vecteur tirés au hasard : ensemble, ils le nomment.
export const envelopeId = (value) => `${value.salt}|${value.iv}`;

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
    type: blob.type || '', // Lot AL (A02-15) : un type vide reste vide ; « octet-stream » était refusé ensuite par la sauvegarde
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
  return new Blob([new Uint8Array(plain)], { type: value.type || '' });
}

const audiosOf = (storeName, record) => (storeName === 'cards' && record.audios && typeof record.audios === 'object'
  && !Array.isArray(record.audios) ? record.audios : null);

// Vrai si la fiche contient un fichier en clair à chiffrer, ou un paquet illisible à remettre en place.
export function needsWork(storeName, record) {
  if (!record || typeof record !== 'object') return false;
  if (record[ILLISIBLE]) return true;
  return (SENSITIVE_FIELDS[storeName] || []).some((field) => isBlobLike(record[field]))
    || Object.values(audiosOf(storeName, record) || {}).some(isBlobLike);
}

// Chiffre les champs sensibles d'un enregistrement. Renvoie le MÊME objet si rien n'est à faire
// (permet à l'appelant de ne pas réécrire une donnée déjà chiffrée).
export async function encryptRecord(storeName, record, familyKey) {
  if (!needsWork(storeName, record)) return record;
  const fields = SENSITIVE_FIELDS[storeName] || [];
  const kept = record[ILLISIBLE] || {};
  const out = { ...record };
  delete out[ILLISIBLE];
  for (const field of fields) {
    if (isBlobLike(record[field])) out[field] = await encryptBlob(record[field], familyKey, storeName);
    else if (!record[field] && kept.champs?.[field]) out[field] = kept.champs[field]; // A02-03 : paquet illisible remis à sa place
  }
  // Cartes : voix parentales par langue dans card.audios[code].
  const voices = audiosOf(storeName, record);
  if (voices || (storeName === 'cards' && kept.audios)) {
    const audios = {};
    for (const [code, blob] of Object.entries(voices || {})) audios[code] = isBlobLike(blob) ? await encryptBlob(blob, familyKey, storeName) : blob;
    for (const [code, envelope] of Object.entries(kept.audios || {})) if (!audios[code]) audios[code] = envelope;
    out.audios = audios;
  }
  return out;
}

// Déchiffre les champs sensibles d'un enregistrement. Lot AL (A02-03) : un champ illisible devient vide et son paquet est
// gardé à part (ILLISIBLE) ; il n'empêche plus de lire les autres champs, ni les autres cartes. Jamais de donnée abîmée.
// `oldKeys` : anciennes clés gardées par db.js quand un renouvellement a laissé des fichiers illisibles ; elles sont essayées ensuite.
export async function decryptRecord(storeName, record, familyKey, oldKeys = []) {
  if (!record || typeof record !== 'object') return record;
  const out = { ...record };
  const champs = {};
  const perdus = {};
  const open = async (value) => {
    for (const key of [familyKey, ...oldKeys]) {
      try { return await decryptBlob(value, key, storeName); } catch { continue; /* clé suivante */ }
    }
    return null;
  };
  for (const field of SENSITIVE_FIELDS[storeName] || []) {
    if (!isEnvelope(record[field])) continue;
    out[field] = await open(record[field]);
    if (!out[field]) champs[field] = record[field];
  }
  const voices = audiosOf(storeName, record);
  if (voices) {
    const audios = {};
    for (const [code, value] of Object.entries(voices)) {
      const voice = isEnvelope(value) ? await open(value) : value;
      if (voice || !isEnvelope(value)) audios[code] = voice; else perdus[code] = value;
    }
    out.audios = audios;
  }
  if (Object.keys(champs).length || Object.keys(perdus).length) out[ILLISIBLE] = { champs, audios: perdus };
  return out;
}

// Toutes les valeurs sensibles d'une fiche telle qu'elle est rangée dans la base.
export function sensitiveValues(storeName, record) {
  if (!record || typeof record !== 'object') return [];
  return [...(SENSITIVE_FIELDS[storeName] || []).map((field) => record[field]), ...Object.values(audiosOf(storeName, record) || {})];
}

// Copie de la fiche où chaque valeur sensible est passée à `change(valeur)`. Rend la MÊME fiche si rien ne change.
export function replaceSensitive(storeName, record, change) {
  let changed = false;
  const swap = (value) => { const next = change(value); if (next !== value) changed = true; return next; };
  const out = { ...record };
  for (const field of SENSITIVE_FIELDS[storeName] || []) if (record[field]) out[field] = swap(record[field]);
  const voices = audiosOf(storeName, record);
  if (voices) out.audios = Object.fromEntries(Object.entries(voices).map(([code, value]) => [code, swap(value)]));
  return changed ? out : record;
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
