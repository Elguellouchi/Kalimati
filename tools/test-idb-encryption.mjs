#!/usr/bin/env node
/**
 * Lot 11 (LSec-05 à LSec-08) : chiffrement au repos dans IndexedDB.
 * Vérifie :
 *  1. une carte écrite (photo + vidéo + voix par langue) est chiffrée dans la base : aucun octet en clair ;
 *  2. les champs non sensibles (texte, place, wordId) restent en clair pour les requêtes ;
 *  3. la relecture rend des Blobs identiques (octet pour octet) ;
 *  4. les voix (recordings), photos personnalisées (visual_overrides) et le cahier de vie le sont aussi ;
 *  5. les anciennes données en clair sont chiffrées une seule fois, sans rien perdre ;
 *  6. le renouvellement de clé garde toutes les données lisibles ;
 *  7. une clé qui ne correspond plus : la photo illisible est vide, jamais abîmée ; les autres cartes s'ouvrent, et son
 *     paquet chiffré n'est jamais détruit (Lot AL, A02-03 : avant, une seule photo illisible cachait toutes les cartes).
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Node n'a pas de page : modules/util.js attend quelques classes.
for (const name of ['Element', 'DocumentFragment', 'Document']) if (!globalThis[name]) globalThis[name] = class {};
globalThis.window = globalThis.window || { dispatchEvent() {}, addEventListener() {} };
const mem = new Map();
globalThis.localStorage = {
  getItem: (key) => (mem.has(key) ? mem.get(key) : null),
  setItem: (key, value) => mem.set(key, String(value)),
  removeItem: (key) => mem.delete(key),
};

// ---- Faux IndexedDB minimal mais fidèle : magasins, clés, index, transactions de montée de version ----
class FakeRequest {
  constructor() {
    this.result = undefined;
    this.error = null;
    this.onsuccess = null;
    this.onerror = null;
  }
}
globalThis.IDBRequest = FakeRequest;

const state = new Map(); // nom du magasin -> { keyPath, records: Map, indexes: Map }
const storeState = (name) => {
  if (!state.has(name)) state.set(name, { keyPath: null, records: new Map(), indexes: new Map() });
  return state.get(name);
};

function makeStoreApi(store, transaction) {
  const later = (fn) => {
    transaction.pending += 1;
    setTimeout(() => {
      try { fn(); } finally {
        transaction.pending -= 1;
        if (transaction.pending === 0) setTimeout(() => { if (transaction.pending === 0) transaction.finish(); }, 0);
      }
    }, 0);
  };
  const indexNames = { contains: (name) => store.indexes.has(name) };
  return {
    get indexNames() { return indexNames; },
    get(key) {
      const request = new FakeRequest();
      later(() => { request.result = store.records.get(key); if (request.onsuccess) request.onsuccess(); });
      return request;
    },
    getAll() {
      const request = new FakeRequest();
      later(() => { request.result = Array.from(store.records.values()); if (request.onsuccess) request.onsuccess(); });
      return request;
    },
    getAllKeys() {
      const request = new FakeRequest();
      later(() => { request.result = Array.from(store.records.keys()); if (request.onsuccess) request.onsuccess(); });
      return request;
    },
    put(value, key) {
      const request = new FakeRequest();
      const realKey = store.keyPath ? value[store.keyPath] : key;
      later(() => { store.records.set(realKey, value); request.result = realKey; if (request.onsuccess) request.onsuccess(); });
      return request;
    },
    delete(key) {
      const request = new FakeRequest();
      later(() => { store.records.delete(key); request.result = undefined; if (request.onsuccess) request.onsuccess(); });
      return request;
    },
    clear() {
      const request = new FakeRequest();
      later(() => { store.records.clear(); if (request.onsuccess) request.onsuccess(); });
      return request;
    },
    count() {
      const request = new FakeRequest();
      later(() => { request.result = store.records.size; if (request.onsuccess) request.onsuccess(); });
      return request;
    },
    index(name) {
      const field = store.indexes.get(name);
      return {
        getAll(value) {
          const request = new FakeRequest();
          later(() => {
            request.result = Array.from(store.records.values()).filter((record) => record[field] === value);
            if (request.onsuccess) request.onsuccess();
          });
          return request;
        },
      };
    },
    createIndex(name, field) {
      store.indexes.set(name, field);
      return this;
    },
  };
}

function makeTransaction() {
  const transaction = {
    oncomplete: null, onerror: null, onabort: null, error: null, pending: 0, done: false,
    finish() {
      if (transaction.done) return;
      transaction.done = true;
      setTimeout(() => { if (transaction.oncomplete) transaction.oncomplete(); }, 0);
    },
    objectStore(name) { return makeStoreApi(storeState(name), transaction); },
  };
  return transaction;
}

const database = {
  get objectStoreNames() {
    return {
      contains: (name) => state.has(name),
      get length() { return state.size; },
      [Symbol.iterator]: function* iterate() { yield* state.keys(); },
    };
  },
  createObjectStore(name, options = {}) {
    const store = storeState(name);
    store.keyPath = options.keyPath || null;
    return makeStoreApi(store, database._txn);
  },
  transaction() { return makeTransaction(); },
  close() {},
  onclose: null,
  onversionchange: null,
};

const ouvertures = []; // version demandée à chaque ouverture de la base
globalThis.indexedDB = {
  databases: async () => Array.from(state.keys()).map((name) => ({ name })),
  open(name, version) {
    ouvertures.push(version);
    const request = new FakeRequest();
    const txn = makeTransaction();
    database._txn = txn;
    request.transaction = txn;
    request.result = database;
    request.onupgradeneeded = null;
    request.onblocked = null;
    setTimeout(() => {
      if (request.onupgradeneeded) request.onupgradeneeded({ oldVersion: 0, transaction: txn });
      if (request.onsuccess) request.onsuccess();
    }, 0);
    return request;
  },
};

const db = await import(pathToFileURL(path.join(ROOT, 'db.js')).href);
const idbCrypto = await import(pathToFileURL(path.join(ROOT, 'modules/idb-crypto.js')).href);

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`✅ ${name}`);
}

const rawCards = () => storeState('cards').records;
const rawRecordings = () => storeState('recordings').records;
const rawVisuals = () => storeState('visual_overrides').records;
const rawLifeBook = () => storeState('life_book').records;

const blobOf = (bytes, type) => new Blob([new Uint8Array(bytes)], { type });
async function assertSameBlob(actual, expected, label) {
  assert.ok(actual && typeof actual.arrayBuffer === 'function', `${label} : un Blob est attendu`);
  const left = new Uint8Array(await actual.arrayBuffer());
  const right = new Uint8Array(await expected.arrayBuffer());
  assert.deepEqual(left, right, `${label} : octets identiques`);
  assert.equal(actual.type, expected.type, `${label} : type identique`);
}
const photo = blobOf([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4], 'image/png');
const frenchVoice = blobOf([9, 8, 7, 6, 5], 'audio/mpeg');
const darijaVoice = blobOf([4, 3, 2, 1], 'audio/mpeg');
const video = blobOf([0x1a, 0x45, 0xdf, 0xa3, 7, 7], 'video/webm');

await check('la base s\'ouvre en v13 et crée les magasins', async () => {
  await db.getSetting('cols');
  assert.deepEqual([...new Set(ouvertures)], [13], 'la base est ouverte en version 13');
  for (const name of ['cards', 'settings', 'recordings', 'visual_overrides', 'life_book']) {
    assert.ok(state.has(name), `magasin attendu : ${name}`);
  }
});

await check('carte : photo et voix chiffrées, texte et place en clair', async () => {
  await db.putCard({
    id: 'c1', fr: 'chat', cat: 'animaux', gridRow: 2, gridCol: 3, wordId: 'w-chat',
    photo, video, audios: { fr: frenchVoice, dr: darijaVoice },
  });
  const raw = rawCards().get('c1');
  assert.equal(raw.fr, 'chat', 'le texte reste en clair');
  assert.equal(raw.gridRow, 2, 'la place reste en clair');
  assert.equal(raw.wordId, 'w-chat', 'le wordId reste en clair');
  assert.ok(idbCrypto.isEnvelope(raw.photo), 'la photo est un paquet chiffré');
  assert.ok(idbCrypto.isEnvelope(raw.video), 'la vidéo est un paquet chiffré');
  for (const [nom, paquet, clair] of [['photo', raw.photo, photo], ['voix', raw.audios.fr, frenchVoice]]) {
    const octets = Buffer.from(await clair.arrayBuffer());
    assert.equal(Buffer.from(paquet.ciphertext, 'base64').includes(octets), false, `${nom} : aucun octet en clair dans la base`);
  }
  assert.ok(idbCrypto.isEnvelope(raw.audios.fr), 'la voix française est un paquet chiffré');
  assert.ok(idbCrypto.isEnvelope(raw.audios.dr), 'la voix darija est un paquet chiffré');
});

await check('relecture : les Blobs reviennent identiques, octet pour octet', async () => {
  const card = await db.getCard('c1');
  await assertSameBlob(card.photo, photo, 'photo');
  await assertSameBlob(card.audios.fr, frenchVoice, 'voix fr');
  await assertSameBlob(card.audios.dr, darijaVoice, 'voix dr');
  const all = await db.getAllCards();
  assert.equal(all.length, 1);
  await assertSameBlob(all[0].photo, photo, 'photo getAllCards');
});

await check('voix enregistrées (recordings) : chiffrées et relues', async () => {
  await db.putRecording({ id: 'r1', key: 'chat', blob: frenchVoice, ts: 1 });
  assert.ok(idbCrypto.isEnvelope(rawRecordings().get('r1').blob), 'blob chiffré');
  const ofKey = await db.getRecordingsOf('chat');
  assert.equal(ofKey.length, 1);
  await assertSameBlob(ofKey[0].blob, frenchVoice, 'getRecordingsOf');
  const one = await db.getRecording('r1');
  await assertSameBlob(one.blob, frenchVoice, 'getRecording');
  const all = await db.getAllRecordings();
  await assertSameBlob(all[0].blob, frenchVoice, 'getAllRecordings');
});

await check('photos personnalisées et cahier de vie : chiffrés et relus', async () => {
  await db.putVisualOverride('emotion-joie', photo, { label: 'joie' });
  assert.ok(idbCrypto.isEnvelope(rawVisuals().get('emotion-joie').blob), 'photo perso chiffrée');
  const visual = await db.getVisualOverride('emotion-joie');
  await assertSameBlob(visual.blob, photo, 'visualOverride');
  await db.putLifeBook({ slot: 'matin', day: '2026-12-03', text: 'école', photoBlob: photo, audioBlob: frenchVoice });
  const rawLife = rawLifeBook().get('matin');
  assert.ok(idbCrypto.isEnvelope(rawLife.photoBlob), 'photo du cahier de vie chiffrée');
  assert.ok(idbCrypto.isEnvelope(rawLife.audioBlob), 'voix du cahier de vie chiffrée');
  assert.equal(rawLife.text, 'école', 'le texte reste en clair');
  const life = await db.getLifeBook('matin');
  await assertSameBlob(life.photoBlob, photo, 'photo cahier de vie');
  await assertSameBlob(life.audioBlob, frenchVoice, 'voix cahier de vie');
});

await check('ancienne donnée en clair : chiffrée une seule fois, sans perte', async () => {
  rawCards().set('old-1', { id: 'old-1', fr: 'eau', photo, audios: { fr: frenchVoice } });
  await db.deleteSetting('idbEncryptionMigrated');
  const result = await db.encryptSensitiveAtRest();
  assert.equal(result.migrated, true);
  const raw = rawCards().get('old-1');
  assert.ok(idbCrypto.isEnvelope(raw.photo), 'photo ancienne désormais chiffrée');
  assert.ok(idbCrypto.isEnvelope(raw.audios.fr), 'voix ancienne désormais chiffrée');
  assert.equal(raw.fr, 'eau', 'le texte est conservé');
  const card = await db.getCard('old-1');
  await assertSameBlob(card.photo, photo, 'photo ancienne relue');
  assert.deepEqual(await db.encryptSensitiveAtRest(), { skipped: true }, 'la migration ne repasse pas');
});

// Lot AL (T05) : db.js reconnaissait un fichier à sa taille et à son type. Deux voix de la même taille devenaient la même voix.
await check('ancienne carte avec deux voix de la même taille : chacune garde la sienne', async () => {
  const voixFr = blobOf([1, 1, 1, 1, 1], 'audio/webm');
  const voixDr = blobOf([2, 2, 2, 2, 2], 'audio/webm');
  rawCards().set('old-2', { id: 'old-2', fr: 'pain', audios: { fr: voixFr, dr: voixDr } });
  await db.deleteSetting('idbEncryptionMigrated');
  await db.encryptSensitiveAtRest();
  const card = await db.getCard('old-2');
  await assertSameBlob(card.audios.fr, voixFr, 'voix française');
  await assertSameBlob(card.audios.dr, voixDr, 'voix darija');
  rawCards().delete('old-2');
});

await check('renouvellement de clé : la clé change, les données restent lisibles', async () => {
  const before = await db.getSetting(idbCrypto.LOCAL_KEY_SETTING);
  assert.ok(typeof before === 'string' && before.startsWith('KALI-SYNC-'), 'clé locale présente');
  await db.rotateLocalEncryptionKey();
  const after = await db.getSetting(idbCrypto.LOCAL_KEY_SETTING);
  assert.notEqual(after, before, 'la clé a bien changé');
  const card = await db.getCard('c1');
  await assertSameBlob(card.photo, photo, 'photo après rotation');
  await assertSameBlob(card.audios.dr, darijaVoice, 'voix après rotation');
  const life = await db.getLifeBook('matin');
  await assertSameBlob(life.audioBlob, frenchVoice, 'cahier de vie après rotation');
});

await check('mauvaise clé : la carte s’ouvre sans sa photo, les autres sont intactes, le paquet est gardé', async () => {
  const otherKey = idbCrypto.randomFamilyKey();
  const wrong = await idbCrypto.encryptRecord('cards', { id: 'bad', fr: 'x', photo, audios: { fr: frenchVoice } }, otherKey);
  await assert.rejects(() => idbCrypto.decryptBlob(wrong.photo, idbCrypto.randomFamilyKey(), 'cards'), /clé locale de ce téléphone ne correspond plus/);
  rawCards().set('bad', wrong);
  const all = await db.getAllCards();
  const bad = all.find((card) => card.id === 'bad');
  assert.equal(bad.fr, 'x');
  assert.equal(bad.photo, null, 'une photo illisible est vide, jamais abîmée');
  assert.deepEqual(Object.keys(bad.audios), [], 'une voix illisible n’est pas annoncée');
  await assertSameBlob(all.find((card) => card.id === 'c1').photo, photo, 'les autres cartes restent lisibles');
  assert.equal(JSON.stringify(bad).includes('ciphertext'), false, 'le paquet ne part jamais dans un fichier');
  // Un mot corrigé sur cette carte ne détruit pas le paquet, et le renouvellement de clé non plus.
  await db.putCard({ ...bad, fr: 'corrigé' });
  assert.equal(rawCards().get('bad').fr, 'corrigé');
  assert.deepEqual(rawCards().get('bad').photo, wrong.photo);
  assert.deepEqual(rawCards().get('bad').audios.fr, wrong.audios.fr);
  assert.deepEqual(await db.rotateLocalEncryptionKey(), { unreadable: 2 });
  assert.deepEqual(rawCards().get('bad').photo, wrong.photo, 'paquet illisible gardé tel quel');
  await assertSameBlob((await db.getCard('c1')).photo, photo, 'photo lisible après ce renouvellement');
  // Une nouvelle photo remplace le paquet illisible.
  await db.putCard({ ...(await db.getCard('bad')), photo });
  await assertSameBlob((await db.getCard('bad')).photo, photo, 'nouvelle photo');
  rawCards().delete('bad');
});

console.log(`\n${passed} vérifications — test-idb-encryption.mjs`);
