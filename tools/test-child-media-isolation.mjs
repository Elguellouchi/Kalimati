#!/usr/bin/env node
/**
 * Lot 11 (L11-01, annexe A1 LSec-31) : isolation des médias de l'enfant.
 * - la voix de l'enfant (recordings), le cahier de vie (life_book) et le journal des mots
 *   ne sont JAMAIS lus par la sauvegarde ni par la synchronisation ;
 * - sans case « médias », aucune photo ni voix parentale ne sort ;
 * - avec la case « médias », seules les photos et les voix ajoutées par le parent sortent ;
 *   la voix de l'enfant et le cahier de vie restent toujours dans le téléphone.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chargerSynchro } from './sync-contexte.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---- 1. Audit statique : les bons fichiers ne touchent pas aux stores interdits ----
const backupSource = fs.readFileSync(path.join(ROOT, 'backup.js'), 'utf8');
const cloudSource = fs.readFileSync(path.join(ROOT, 'modules/cloud-sync.js'), 'utf8');
const backupUiSource = fs.readFileSync(path.join(ROOT, 'modules/backup-ui.js'), 'utf8');
for (const name of ['recordings', 'life_book', 'lifeBook', 'measure_sessions', 'measureSessions']) {
  assert.equal(backupSource.includes(name), false, `backup.js ne doit jamais citer ${name}`);
}
// Lot AL : la synchro et la sauvegarde sont découpées en plusieurs fichiers ; tous sont lus. Les fonctions interdites viennent de db.js,
// pas d'une liste écrite à la main : une nouvelle porte vers la voix de l'enfant est surveillée d'office.
const dbSource = fs.readFileSync(path.join(ROOT, 'db.js'), 'utf8');
const childDoors = [...dbSource.matchAll(/^export (?:const|(?:async )?function) (\w*(?:Recording|LifeBook|MeasureSession)\w*)/gm)].map((m) => m[1]);
const journalDoors = [...dbSource.matchAll(/^export (?:const|(?:async )?function) (get\w*UtteranceLog\w*)/gm)].map((m) => m[1]);
for (const name of ['getAllRecordings', 'getRecordingsOf', 'getRecording', 'getAllLifeBook', 'getLifeBook', 'getAllMeasureSessions', 'putMeasureSession']) {
  assert.ok(childDoors.includes(name), `db.js : ${name} introuvable, la liste des portes interdites est à revoir`);
}
assert.ok(journalDoors.includes('getAllUtteranceLogs'), 'db.js : getAllUtteranceLogs introuvable');
const syncFiles = fs.readdirSync(path.join(ROOT, 'modules')).filter((name) => /^(?:sync-|cloud-).*\.js$/.test(name)).map((name) => `modules/${name}`);
const outFiles = ['backup.js', 'modules/backup-ui.js', 'modules/restauration.js', 'modules/donnees-famille.js', ...syncFiles];
assert.ok(syncFiles.length >= 6 && syncFiles.includes('modules/cloud-sync.js') && syncFiles.includes('modules/cloud-cohort.js'), `fichiers de synchro trouvés : ${syncFiles.join(', ')}`);
for (const file of outFiles) {
  const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
  for (const name of [...childDoors, ...(syncFiles.includes(file) ? journalDoors : [])]) {
    assert.doesNotMatch(source, new RegExp(`\\b${name}\\b`), `${file} ne doit jamais appeler ${name}`);
  }
}
assert.match(backupUiSource, /visuals: includeMedia \? await db\.getAllVisualOverrides\(\) : \[\]/,
  'la sauvegarde ne joint les photos personnalisées que si le parent coche la case');

// ---- 2. Sauvegarde sans la case médias : aucune photo locale ne sort ----
for (const name of ['Element', 'DocumentFragment', 'Document']) if (!globalThis[name]) globalThis[name] = class {};
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(new Uint8Array(buffer)).toString('base64')}`;
        if (this.onload) this.onload();
      }).catch((error) => { this.error = error; if (this.onerror) this.onerror(); });
    }
  };
}
const { buildBackupFile } = await import(pathToFileURL(path.join(ROOT, 'backup.js')).href);

const photo = new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 1, 2, 3])], { type: 'image/jpeg' });
const parentVoice = new Blob([new Uint8Array([0x49, 0x44, 0x33, 9, 8, 7])], { type: 'audio/mpeg' });
const cards = [{ id: 'c-chat-1', wordId: 'w-chat', cat: 'base', fr: 'Bonjour', photo, audios: { fr: parentVoice } }];
const plainBackup = await buildBackupFile({ cards, includeMedia: false });
const plainJson = JSON.parse(await plainBackup.text());
assert.equal(plainJson.cards[0].photo, null, 'sans case médias : aucune photo dans la sauvegarde');
assert.deepEqual(plainJson.cards[0].audios, {}, 'sans case médias : aucune voix parentale dans la sauvegarde');
assert.equal(plainJson.includesMedia, false);

const withMedia = await buildBackupFile({ cards, includeMedia: true });
const withMediaJson = JSON.parse(await withMedia.text());
assert.match(withMediaJson.cards[0].audios.fr, /^data:audio\/mpeg;base64,/, 'avec la case médias : la voix du parent part aussi');
assert.match(withMediaJson.cards[0].photo, /^data:image\/jpeg;base64,/, 'avec la case médias : la photo parentale part en data URL (chiffrée ensuite par le paquet)');

// ---- 3. Synchronisation : les stores de l'enfant ne sont jamais lus ----
const forbiddenReads = [];
const fakeDb = {
  getAllCards: async () => [{ id: 'c-chat-1', wordId: 'w-chat', cat: 'base', fr: 'Bonjour', photo, audios: { fr: parentVoice } }],
  getAllTrials: async () => [],
  getAllAbcLogs: async () => [],
  getAllOrthoLogs: async () => [],
  getAllScheduleLogs: async () => [],
  getAllVisualOverrides: async () => [{ key: 'emotion:joie', blob: photo, meta: {}, ts: 1 }],
  ...Object.fromEntries([...childDoors, ...journalDoors].map((name) => [name, async () => { forbiddenReads.push(name); return []; }])),
  getSetting: async (key) => (key === 'familyAesKey' ? 'KALI-SYNC-TEST-KEY-2026' : null),
  getScheduleConfig: async () => null,
};
let context;
context = {
  db: fakeDb,
  KalimatiStorage: { isTrial: () => false },
  isTeamMode: () => true,
  requireTeamMode: () => {},
  logDiagnostic: () => {},
  profile: {},
  clinic: {},
  navigator: { onLine: true },
  location: { pathname: '/', search: '', hash: '', origin: 'http://127.0.0.1' },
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

const payload = await context.buildLocalSyncPayload({ includeMedia: false });
assert.deepEqual(forbiddenReads, [], 'la synchro sans médias ne lit aucun store de l’enfant');
for (const banned of ['recordings', 'lifeBook', 'life_book', 'utteranceLogs', 'measureSessions']) {
  assert.equal(Object.hasOwn(payload, banned), false, `le paquet de synchro ne contient pas ${banned}`);
}
assert.equal(payload.visuals.length, 0, 'sans case médias : aucune photo personnalisée dans la synchro');
assert.equal(JSON.stringify(payload).includes('KALI-SYNC-TEST-KEY-2026'), false, 'la clé de la famille n’est jamais dans le paquet');
const outgoing = payload.cards[0];
assert.equal(outgoing.id, 'c-chat-1', 'la carte elle-même part bien');
for (const field of ['photo', 'video', 'audios']) {
  assert.equal(Object.hasOwn(outgoing, field), false, `carte synchronisée sans média : ${field} absent`);
}

const mediaPayload = await context.buildLocalSyncPayload({ includeMedia: true });
assert.deepEqual(forbiddenReads, [], 'la synchro avec médias ne lit toujours aucun store de l’enfant');
assert.equal(mediaPayload.visuals.length, 1, 'avec la case médias : les photos parentales sont jointes');
assert.match(mediaPayload.visuals[0].data, /^data:image\/jpeg;base64,/, 'la photo parentale jointe reste un data URL (chiffré dans le paquet)');
for (const banned of ['recordings', 'lifeBook', 'life_book', 'utteranceLogs', 'measureSessions']) {
  assert.equal(Object.hasOwn(mediaPayload, banned), false, `même avec la case médias, le paquet ne contient pas ${banned}`);
}
assert.match(mediaPayload.cards[0].photo, /^data:image\/jpeg;base64,/, 'avec la case médias, la photo de carte du parent peut sortir (chiffrée)');

console.log('✅ Isolation des médias de l’enfant : voix, cahier de vie et journal jamais sauvegardés ni synchronisés.');
