// sync-chiffre.js — Clé familiale et chiffrement du paquet de synchro (AES-256-GCM). Sorti de cloud-sync.js (Lot AL, A04) sans changer
// le format : un téléphone resté en version 11.06 lit les paquets d'ici, et l'inverse.
// Dépendances : error-log.js.
// API exportée : sha256Hex, PBKDF2_ITERATIONS, SYNC_KEY_MIN_LENGTH, encryptSyncBundle, decryptSyncBundle, generateSyncPassphrase,
//   normaliserCle, familyKeyProblem, cleFacile, nouvelleCleProblem, salonDe, jetonDe.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (essai de déchiffrement suivant).
// Tests : tools/test-sync-zero-knowledge.mjs, tools/test-lot-al-a04.mjs, tools/test-reponses-c.mjs.
import { LOG_TYPES, logDiagnostic } from './error-log.js';

function bufToB64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBuf(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text || '').trim());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// v10.11 : 310 000 tours (recommandation OWASP 2023 pour PBKDF2-SHA256).
// Les anciens paquets à 100 000 tours restent lisibles (champ « iterations » ou absence de champ).
export const PBKDF2_ITERATIONS = 310000;
export const SYNC_KEY_MIN_LENGTH = 16;

async function deriveAesKey(passphrase, saltBytes, iterations = PBKDF2_ITERATIONS) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase.trim()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptSyncBundle(payloadObj, familyKey) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(familyKey, salt);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);
  return {
    kalimatiEncryptedSync: true,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256-310K',
    iterations: PBKDF2_ITERATIONS,
    updatedAt: new Date().toISOString(),
    salt: bufToB64(salt.buffer),
    iv: bufToB64(iv.buffer),
    ciphertext: bufToB64(cipherBuf),
  };
}

export async function decryptSyncBundle(bundleObj, familyKey) {
  const parsed = typeof bundleObj === 'string' ? JSON.parse(bundleObj) : bundleObj;
  if (!parsed || !parsed.ciphertext || !parsed.salt || !parsed.iv) {
    throw new Error('Format de paquet chiffré invalide.');
  }
  const salt = new Uint8Array(b64ToBuf(parsed.salt));
  const iv = new Uint8Array(b64ToBuf(parsed.iv));
  // v10.5 : lit aussi les paquets d'une future version plus forte (champ « iterations »).
  // v10.11 : essaie le nombre annoncé, puis 310 000 et 100 000 (paquets d'avant).
  const declared = Number(parsed.iterations);
  const tries = [...new Set([
    Number.isInteger(declared) && declared >= 100000 && declared <= 2000000 ? declared : null,
    PBKDF2_ITERATIONS,
    100000,
  ].filter(Boolean))];
  for (const iterations of tries) {
    try {
      const key = await deriveAesKey(familyKey, salt, iterations);
      const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, b64ToBuf(parsed.ciphertext));
      return JSON.parse(new TextDecoder().decode(plainBuf));
    } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_essai_suivant', { module: 'modules/sync-chiffre.js', sev: 'warn' }); }
  }
  throw new Error('Clé familiale AES-256 incorrecte : déchiffrement refusé.');
}

export function generateSyncPassphrase() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = new Uint8Array(12);
  crypto.getRandomValues(rand);
  const seg = (s, l) => Array.from(rand.slice(s, s + l), (b) => chars[b % chars.length]).join('');
  return `KALI-SYNC-${seg(0, 4)}-${seg(4, 4)}-${seg(8, 4)}`;
}

// Lot AL (A04-22) : une clé créée par Kalimati est en majuscules et sans espace. Le clavier du téléphone écrit « kali-sync-… » : sans
// cela, l'autre parent se retrouvait dans un autre salon. Une clé choisie par le parent (« notre maison bleue ») n'est jamais touchée.
export function normaliserCle(key) {
  const clean = String(key ?? '').trim();
  return /^kali\s*-\s*(?:sync|pro)\s*-/i.test(clean) ? clean.toUpperCase().replace(/\s+/g, '') : clean;
}

// Clé trop courte, ou faite d'un seul motif répété. Sert pour une clé reçue par un lien : la famille qui l'envoie l'utilise déjà.
export function familyKeyProblem(key) {
  const clean = String(key || '').trim();
  if (!clean) return 'Clé familiale manquante.';
  if (clean.length < SYNC_KEY_MIN_LENGTH) {
    return `La clé familiale doit faire au moins ${SYNC_KEY_MIN_LENGTH} caractères. Utilisez « Copier la clé seule » sur un autre téléphone, ou une clé KALI-SYNC-XXXX-XXXX-XXXX.`;
  }
  if (/^(.{1,4})\1+$/.test(clean)) return 'Cette clé est trop simple : elle répète le même motif. Choisissez une clé plus variée.';
  return '';
}

// 11.07 (réponse 66) : une clé écrite à la main se devine vite (« notre maison bleue 2026 »). On compte à peu près ce qu'il faudrait essayer :
// un mot connu vaut peu, un nombre très peu, des lettres et des chiffres mélangés au hasard beaucoup. Il faut autant qu'une clé créée par
// Kalimati (60) : six mots différents, cinq mots et un nombre, ou des signes tirés au hasard. Une clé de Kalimati passe toujours.
const CLE_KALIMATI = /^KALI-(?:SYNC|PRO|AES)-/;
const FORME_KALIMATI = /^KALI-(?:SYNC|PRO|AES)((?:-[A-HJ-NP-Z2-9]{4}){3})$/;
const FORCE_VOULUE = 60;
function forceDe(key) {
  const mots = new Set(key.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  let force = 0;
  for (const mot of mots) {
    const bouts = mot.match(/\p{L}+|\p{N}+/gu);
    if (bouts.length > 3) force += new Set(mot).size * 5; // « x7k29q » : un vrai mélange
    else for (const bout of bouts) force += /\p{N}/u.test(bout) ? Math.min(10, bout.length * 3) : Math.min(11, bout.length * 4);
  }
  return force;
}
export function cleFacile(key) {
  const clean = normaliserCle(key);
  if (!CLE_KALIMATI.test(clean)) return forceDe(clean) < FORCE_VOULUE;
  const creee = FORME_KALIMATI.exec(clean);
  return !creee || new Set(creee[1].replace(/-/g, '')).size < 4; // KALI-SYNC-AAAA-AAAA-AAAA n'a pas été tirée au hasard
}

// La clé qu'un adulte CHOISIT : refusée si elle est courte ou facile. Une clé déjà gardée dans le téléphone n'est jamais jugée ici : la
// famille garde son salon et ses données, avec un simple conseil (cloud-cohort.js, sync-screen.js).
export function nouvelleCleProblem(key) {
  const clean = normaliserCle(key);
  const problem = familyKeyProblem(clean);
  if (problem || !cleFacile(clean)) return problem;
  if (CLE_KALIMATI.test(clean) && !FORME_KALIMATI.test(clean)) return 'Cette clé KALI-SYNC n’est pas complète, ou une lettre est fausse. Copiez-la de nouveau depuis l’autre téléphone.';
  return 'Cette clé est facile à deviner. Touchez « Créer une clé sûre » : Kalimati en prépare une.';
}

// Adresse du salon et droit d'y écrire : deux empreintes, jamais la clé. Même calcul que syncNowWithTeam (cloud-sync.js) et pro-backend.js.
export const salonDe = (key) => sha256Hex(`kalimati-room-v1:${String(key || '').trim()}`);
export const jetonDe = (key) => sha256Hex(`kalimati-relay-write-v1:${String(key || '').trim()}`);
