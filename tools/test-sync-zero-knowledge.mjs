#!/usr/bin/env node
/**
 * Lot 11 (L11-01, annexe A1 LSec-22) : synchronisation « zéro connaissance ».
 * - le corps envoyé à Supabase ne contient aucun média, journal, séance ni cahier de vie ;
 * - le paquet cipher_bundle est déchiffrable avec la clé familiale ;
 * - room_hash = SHA-256("kalimati-room-v1:" + clé familiale) ;
 * - la clé familiale n'apparaît jamais dans la requête.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chargerSynchro } from './sync-contexte.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cloudSource = fs.readFileSync(path.join(ROOT, 'modules/cloud-sync.js'), 'utf8');
for (const name of ['Element', 'DocumentFragment', 'Document']) if (!globalThis[name]) globalThis[name] = class {};

const FAMILY_KEY = 'KALI-SYNC-TEST-ABCD-2345';
const photo = new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 7, 7, 7])], { type: 'image/jpeg' });
const parentVoice = new Blob([new Uint8Array([0x49, 0x44, 0x33, 5, 5, 5])], { type: 'audio/mpeg' });

const partagee = new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 9, 9, 9])], { type: 'image/jpeg' });

const reads = [];
// Lecture T08 : pièges. Ces magasins ne doivent jamais être lus par la synchro ; avant, leur lecture n'aurait laissé aucune trace.
const interdits = [];
const piege = (nom) => async () => { interdits.push(nom); return []; };
const settings = new Map([['familyAesKey', FAMILY_KEY]]);
const fakeDb = {
  getSetting: async (key) => { reads.push(key); return settings.has(key) ? settings.get(key) : undefined; },
  setSetting: async (key, value) => { settings.set(key, value); },
  getAllCards: async () => [{ id: 'c-chat-1', wordId: 'w-chat', cat: 'base', fr: 'Bonjour', positions: { 2: { row: 1, col: 1 } }, photo, audios: { fr: parentVoice } }],
  getAllTrials: async () => [],
  getAllAbcLogs: async () => [],
  getAllOrthoLogs: async () => [],
  getAllScheduleLogs: async () => [],
  // Lecture T08 : une vraie photo partagée. Avant, la liste était vide : « aucune photo dans le paquet » ne pouvait pas échouer.
  getAllVisualOverrides: async () => [{ key: 'mot:chat', meta: { source: 'camera' }, ts: 1, blob: partagee }],
  ...Object.fromEntries(['getAllRecordings', 'getRecordingsOf', 'getAllLifeBook', 'getAllUtteranceLogs', 'getAllMeasureSessions', 'getAllOnlineCache'].map((nom) => [nom, piege(nom)])),
  getScheduleConfig: async () => null,
};

const requests = [];
const jsonResponse = (data, status = 200) => ({ ok: status < 400, status, json: async () => data, text: async () => JSON.stringify(data) });
async function fakeFetch(url, options = {}) {
  requests.push({ url: String(url), options });
  if (String(url).includes('kalimati_relay_put')) return jsonResponse(null);
  return jsonResponse([]);
}

const context = {
  db: fakeDb,
  KalimatiStorage: { isTrial: () => false },
  isTeamMode: () => true,
  requireTeamMode: () => {},
  logDiagnostic: () => {},
  profile: {},
  clinic: { intervenant: 'Parent' },
  navigator: { onLine: true },
  location: { pathname: '/', search: '', hash: '', origin: 'http://127.0.0.1' },
  fetch: fakeFetch,
  AbortController: globalThis.AbortController,
  crypto: globalThis.crypto,
  TextEncoder,
  TextDecoder,
  Uint8Array,
  Blob,
  URL,
  btoa,
  atob,
  setTimeout,
  clearTimeout,
  h: () => null,
  btn: () => null,
  dayKey: () => '2026-12-03',
  percent: () => 0,
  isNewer: () => false,
  mergeCardLayout: (local) => local,
  mergeLexicalCard: () => null,
  sanitizeLexiconMetadata: () => null,
  blobToDataUrl: async (blob) => `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`,
  dataUrlToBlob: async () => photo,
};
context.window = context;
await chargerSynchro(context, cloudSource); // Lot AL (A04) : le code est découpé, sync-contexte.mjs donne les vraies briques

await context.saveCloudSyncConfig({ familyKey: FAMILY_KEY, supabaseUrl: 'https://family.supabase.co', supabaseAnonKey: 'sb_publishable_test' });

// Le serveur renvoie un paquet vide : on teste seulement ce qui part du téléphone.
await context.syncNowWithTeam({ includeMedia: false });

const put = requests.find((request) => request.url.includes('kalimati_relay_put'));
assert.ok(put, 'le paquet chiffré est bien envoyé à Supabase');
const body = JSON.parse(put.options.body);
assert.ok(body.p_bundle && body.p_bundle.ciphertext, 'le corps contient cipher_bundle');
assert.equal(body.p_bundle.kalimatiEncryptedSync, true);
assert.equal(body.p_room_hash, await context.sha256Hex(`kalimati-room-v1:${FAMILY_KEY}`), 'room_hash dérivé de la clé familiale');
assert.equal(body.p_write_token, await context.sha256Hex(`kalimati-relay-write-v1:${FAMILY_KEY}`), 'jeton d’écriture dérivé de la clé familiale');
assert.equal(put.options.body.includes(FAMILY_KEY), false, 'la clé familiale ne part jamais au serveur');
for (const banned of ['photo', 'audios', 'utterance', 'measure', 'life_book', 'lifeBook', 'recording']) {
  assert.equal(put.options.body.includes(banned), false, `le corps envoyé ne contient pas « ${banned} »`);
}

const decrypted = await context.decryptSyncBundle(body.p_bundle, FAMILY_KEY);
for (const banned of ['recordings', 'lifeBook', 'life_book', 'utteranceLogs', 'measureSessions']) {
  assert.equal(Object.hasOwn(decrypted, banned), false, `paquet déchiffré sans ${banned}`);
}
const card = decrypted.cards.find((item) => item.id === 'c-chat-1');
for (const field of ['photo', 'video', 'audios', 'audioFr', 'audioDr']) {
  assert.equal(Object.hasOwn(card, field), false, `carte envoyée sans champ média : ${field}`);
}
assert.equal(decrypted.visuals.length, 0, 'sans case médias : aucune photo personnalisée dans le paquet');
// Lecture T08 : la liste exacte de ce qui part. Un champ nouveau fait échouer ce test, il faut alors décider s'il a le droit de partir.
assert.deepEqual(Object.keys(decrypted).sort(), ['abcLogs', 'authorRole', 'cards', 'exportedAt', 'includeMedia', 'orthoLogs', 'scheduleConfig', 'scheduleLogs', 'schema', 'settings', 'suite', 'trials', 'visuals'], 'champs exacts du paquet');
assert.deepEqual(Object.keys(decrypted.suite).sort(), ['ancetres', 'dates', 'deleted', 'id', 'v', 'voix'], 'champs exacts de la suite du paquet');
assert.deepEqual(Object.keys(card).sort(), ['cat', 'fr', 'id', 'positions', 'wordId'], 'champs exacts de la carte envoyée');
const enBase64 = async (blob) => Buffer.from(await blob.arrayBuffer()).toString('base64');
const contenus = [await enBase64(photo), await enBase64(parentVoice), await enBase64(partagee)];
for (const contenu of contenus) assert.equal(JSON.stringify(decrypted).includes(contenu), false, 'sans case médias : aucun octet de photo ni de voix, nulle part dans le paquet');
// Réglages lus pour composer le paquet : ceux de la synchro elle-même, puis ceux que l'équipe partage.
assert.deepEqual([...new Set(reads)].sort(), ['aacHistory', 'atecHistory', 'atec_history', 'carnetJour', 'childGender', 'clinicalCohortConsent', 'clinicalCohortOptIn', 'cloudSyncBase', 'cloudSyncConfig',
  'cloudSyncLastState', 'emojiSkinTone', 'familyAesKey', 'focusGoals', 'friendsAlbum', 'goalsReached', 'hideFriends', 'kidShortcuts', 'levels', 'obfGrids', 'onlyReviewed', 'pinnedTips', 'profile', 'stories', 'supabaseConfig',
  'syncDeleted', 'toiletRappels', 'toiletReminder', 'visualStyle'], 'liste exacte des réglages lus par la synchro');

// Avec la case « médias », les photos parentales sortent, chiffrées dans le même paquet.
requests.length = 0;
await context.syncNowWithTeam({ includeMedia: true });
const putMedia = requests.find((request) => request.url.includes('kalimati_relay_put'));
const mediaDecrypted = await context.decryptSyncBundle(JSON.parse(putMedia.options.body).p_bundle, FAMILY_KEY);
assert.match(mediaDecrypted.cards[0].photo, /^data:image\/jpeg;base64,/, 'avec la case médias : la photo parentale est dans le paquet chiffré');
for (const contenu of contenus) assert.equal(JSON.stringify(mediaDecrypted).includes(contenu), true, 'avec la case médias : photo, voix et photo partagée sont dans le paquet chiffré');
assert.equal(putMedia.options.body.includes(contenus[0]), false, 'même avec la case médias, rien n’est lisible hors du chiffrement');
for (const banned of ['recordings', 'lifeBook', 'utteranceLogs', 'measureSessions']) {
  assert.equal(Object.hasOwn(mediaDecrypted, banned), false, `paquet avec médias sans ${banned}`);
}
assert.deepEqual(interdits, [], 'ni les voix du journal, ni le cahier de vie, ni le journal des mots, ni les séances ne sont lus');

console.log('✅ Synchro zéro connaissance : paquet chiffré, room_hash et write_token dérivés, aucun média enfant.');
