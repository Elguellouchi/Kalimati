// Stockage local sur le téléphone (IndexedDB). Rien ne quitte l'appareil.
// v2 : objectifs du PEI, essais ABA notés, enregistrements. v3 : photos personnalisées (visual_overrides).
// Les montées de version gardent toutes les cartes et tous les essais existants.
import { GOALS } from './modules/goals.js';
import { activeDbName } from './modules/child-profiles.js';
import { GRID_SIZES } from './modules/grid-layout.js';
import * as idbCrypto from './modules/idb-crypto.js';

// v10.36 : un enfant = une base. Le premier enfant garde « kalimati » (données d'origine intactes).
const DB_NAME = activeDbName();
// v11 (Lot 2) : chaque carte garde une place par taille de grille (2, 3, 4, 5 colonnes).
// v12 (Lot 4) : journal local des mots dits, sans texte ni média.
// v13 (Lot 5) : séances de mesure (comptages locaux), index « session » sur le journal.
const DB_VERSION = 13;
// Lot I (X08) : l'écran Socle clinique affiche la version réelle de la base locale.
export { DB_VERSION };

let dbPromise = null;

function upgrade(db, transaction, oldVersion) {
  if (!db.objectStoreNames.contains('cards')) db.createObjectStore('cards', { keyPath: 'id' });
  if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
  if (oldVersion < 2) {
    if (!db.objectStoreNames.contains('pei_goals')) db.createObjectStore('pei_goals', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('trials')) {
      const trials = db.createObjectStore('trials', { keyPath: 'id' });
      trials.createIndex('goalId', 'goalId');
      trials.createIndex('day', 'day');
    }
    if (!db.objectStoreNames.contains('recordings')) {
      const recordings = db.createObjectStore('recordings', { keyPath: 'id' });
      recordings.createIndex('key', 'key');
    }
  }
  if (oldVersion < 3 && !db.objectStoreNames.contains('visual_overrides')) {
    db.createObjectStore('visual_overrides', { keyPath: 'key' });
  }
  // v4 : images téléchargées en ligne (pictogrammes ARASAAC, photos Wikipédia), gardées pour le mode hors ligne.
  if (oldVersion < 4 && !db.objectStoreNames.contains('online_cache')) {
    db.createObjectStore('online_cache', { keyPath: 'key' });
  }
  // v5 : ajoute les prochains niveaux ABLLS-R aux objectifs, sans toucher aux objectifs ni aux essais déjà là.
  if (oldVersion >= 2 && oldVersion < 5) {
    const goals = transaction.objectStore('pei_goals');
    GOALS.forEach((goal) => {
      const existing = goals.get(goal.id);
      existing.onsuccess = () => { if (!existing.result) goals.put({ ...goal, status: 'todo', updatedAt: null }); };
    });
  }
  // v6 : planning visuel « Ma routine quotidienne » (coches du jour et routines réglées par le parent). Rien d'autre n'est touché.
  if (oldVersion < 6) {
    if (!db.objectStoreNames.contains('schedule_logs')) {
      const logs = db.createObjectStore('schedule_logs', { keyPath: 'id' });
      ['day', 'routineId', 'stepId', 'autonomy'].forEach((index) => logs.createIndex(index, index));
    }
    if (!db.objectStoreNames.contains('schedule_config')) db.createObjectStore('schedule_config', { keyPath: 'id' });
  }
  // v7 : journal scientifique des comportements à problème (méthode ABA / FBA : ABC + SEAT + Scatterplot).
  if (oldVersion < 7 && !db.objectStoreNames.contains('abc_logs')) {
    const abc = db.createObjectStore('abc_logs', { keyPath: 'id' });
    ['day', 'behavior', 'fn', 'place'].forEach((index) => abc.createIndex(index, index));
  }
  // v8 : journal orthophonique (DTTC, MLU, pragmatique, phonologie, longueur des phrases en CAA). Rien d'autre n'est touché.
  if (oldVersion < 8 && !db.objectStoreNames.contains('ortho_logs')) {
    const ortho = db.createObjectStore('ortho_logs', { keyPath: 'id' });
    ['day', 'protocol', 'fn', 'phoneme'].forEach((index) => ortho.createIndex(index, index));
  }
  // v9 : cahier de vie du parent (photo + voix + phrase par moment). Reste uniquement dans le téléphone,
  // jamais exporté ni synchronisé : ce sont des photos et des voix d'enfant.
  if (oldVersion < 9 && !db.objectStoreNames.contains('life_book')) {
    db.createObjectStore('life_book', { keyPath: 'slot' });
  }
  // v10 : cabinet du thérapeute — fiches de suivi pseudonymisées reçues (jamais de nom, photo ni voix).
  if (oldVersion < 10 && !db.objectStoreNames.contains('followups')) {
    const followups = db.createObjectStore('followups', { keyPath: 'code' });
    followups.createIndex('updatedDay', 'updatedDay');
  }
  // v11 : plan moteur inviolable. Chaque carte reçoit sa place pour la taille de grille actuelle ;
  // les autres tailles seront calculées une seule fois à leur première utilisation (modules/grid-layout.js).
  // (transaction absente uniquement dans le faux IndexedDB de test-storage-persist.mjs : rien à migrer.)
  if (oldVersion < 11 && transaction) upgradeToV11(transaction);
  if (!db.objectStoreNames.contains('utterance_log')) {
    const logs = db.createObjectStore('utterance_log', { keyPath: 'id' });
    logs.createIndex('day', 'day');
    logs.createIndex('ts', 'ts');
    logs.createIndex('session', 'session');
  } else if (oldVersion < 13 && transaction) {
    const logs = transaction.objectStore('utterance_log');
    if (!logs.indexNames.contains('session')) logs.createIndex('session', 'session');
  }
  // v13 : séances de mesure (Lot 5). Comptages locaux uniquement ; les anciennes entrées du journal restent
  // sans séance et measure_sessions commence vide.
  if (oldVersion < 13 && !db.objectStoreNames.contains('measure_sessions')) {
    const sessions = db.createObjectStore('measure_sessions', { keyPath: 'id' });
    sessions.createIndex('startTs', 'startTs');
    sessions.createIndex('activity', 'activity');
    sessions.createIndex('type', 'type');
  }
}

// Place d'une carte pour la taille `cols` au moment de la migration v10 → v11 : la place actuelle
// (gridRow / gridCol) devient sa place dans cette taille. null = rien à changer.
export function upgradeCardToV11(card, cols) {
  if (!card || !card.id) return null;
  const key = String(cols);
  const positions = card.positions && typeof card.positions === 'object' ? { ...card.positions } : {};
  const wordId = typeof card.wordId === 'string' && card.wordId ? card.wordId : card.id;
  if (positions[key] && wordId === card.wordId) return null;
  const row = Number(card.gridRow);
  const col = Number(card.gridCol);
  const writePlace = !positions[key] && Number.isInteger(row) && Number.isInteger(col) && row >= 1 && col >= 1 && col <= cols;
  const next = { ...card, wordId };
  if (writePlace) next.positions = { ...positions, [key]: { row, col } };
  return next;
}

// Migration v11 lue dans la base : réglage « cols » puis toutes les cartes, dans la même transaction
// de montée de version (rien n'est perdu, gridRow / gridCol ne sont jamais réécrits).
export function upgradeToV11(transaction) {
  const settings = transaction.objectStore('settings');
  const cards = transaction.objectStore('cards');
  const colsRequest = settings.get('cols');
  colsRequest.onsuccess = () => {
    const cols = GRID_SIZES.includes(Number(colsRequest.result)) ? Number(colsRequest.result) : 4;
    const all = cards.getAll();
    all.onsuccess = () => {
      for (const card of all.result) {
        const next = upgradeCardToV11(card, cols);
        if (next) cards.put(next);
      }
    };
  };
}

// v10.5.3 : sur iPhone, Safari laisse parfois la base « endormie » après un rechargement :
// l'ouverture ne répond jamais et l'écran reste vide. Parade connue : réveiller la base
// (indexedDB.databases) avant d'ouvrir, et ne jamais attendre plus de 4 s une ouverture.
function wakeIndexedDb() {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; clearInterval(timer); resolve(); } };
    const poke = () => { try { indexedDB.databases().then(finish, finish); } catch { finish(); } };
    const timer = setInterval(poke, 100);
    poke();
    setTimeout(finish, 3000);
  });
}

function openOnce(timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => { if (!settled) { settled = true; reject(new Error('open-timeout')); } }, timeoutMs);
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => upgrade(request.result, request.transaction, event.oldVersion);
    request.onsuccess = () => {
      const db = request.result;
      if (settled) { try { db.close(); } catch { /* rien */ } return; }
      settled = true; clearTimeout(timer);
      // v10.5.2 : sur iPhone, la connexion peut se couper quand l'appli passe en arrière-plan.
      // On l'oublie alors, et la prochaine lecture ou écriture la rouvre.
      db.onclose = () => { dbPromise = null; };
      db.onversionchange = () => { try { db.close(); } catch { /* rien */ } dbPromise = null; };
      resolve(db);
    };
    request.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); reject(request.error); } };
    request.onblocked = () => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error('Fermez les autres onglets de Kalimati puis rouvrez l\'application.')); } };
  });
}

function openDb() {
  if (!dbPromise) {
    dbPromise = wakeIndexedDb()
      .then(() => openOnce(4000))
      .catch((err) => (err && err.message === 'open-timeout' ? wakeIndexedDb().then(() => openOnce(6000)) : Promise.reject(err)))
      .catch((err) => {
        dbPromise = null;
        if (err && err.message === 'open-timeout') throw new Error('La mémoire du téléphone ne répond pas. Fermez Safari complètement (balayer vers le haut), puis rouvrez Kalimati.');
        throw err;
      });
  }
  return dbPromise;
}

// v10.7 : mémoire pleine = message clair en français (le nom de l'erreur reste QuotaExceededError).
// v10.8 : la mémoire pleine est aussi notée dans le journal d'erreurs (événement, sans lien circulaire entre fichiers).
function readableError(err, storeName = '') {
  if (err && err.name === 'QuotaExceededError') {
    try {
      window.dispatchEvent(new CustomEvent('kalimati-diagnostic', { detail: { type: 'STORAGE_QUOTA', detail: `idb_quota_${storeName}`, sev: 'error' } }));
    } catch { /* hors navigateur */ }
    return Object.assign(new Error('Mémoire du téléphone pleine. Supprimez des vidéos ou un pack vocal (Progrès), puis réessayez.'), { name: 'QuotaExceededError' });
  }
  return err;
}

function runOnce(storeName, mode, action) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    transaction.oncomplete = () => resolve(request instanceof IDBRequest ? request.result : undefined);
    transaction.onerror = () => reject(readableError(transaction.error, storeName));
    transaction.onabort = () => reject(readableError(transaction.error, storeName));
  }));
}

// v10.5.2 : si la connexion est perdue (bug connu de Safari sur iPhone), on la rouvre et on réessaie une fois.
const lostConnection = (err) => /InvalidStateError|closing|closed|lost|UnknownError/i.test(`${err?.name || ''} ${err?.message || ''}`);
function run(storeName, mode, action) {
  return runOnce(storeName, mode, action).catch((err) => {
    if (!lostConnection(err)) throw err;
    dbPromise = null;
    return runOnce(storeName, mode, action);
  });
}

// Lot 11 : une seule transaction sur plusieurs magasins. Tout est écrit, ou rien :
// indispensable pour changer la clé de chiffrement sans jamais laisser de données illisibles.
function runStoresOnce(storeNames, mode, action) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const names = Array.from(new Set(storeNames));
    const transaction = db.transaction(names, mode);
    transaction.oncomplete = () => resolve(undefined);
    transaction.onerror = () => reject(readableError(transaction.error, names.join(',')));
    transaction.onabort = () => reject(readableError(transaction.error, names.join(',')));
    try {
      action(transaction);
    } catch (err) {
      try { transaction.abort(); } catch { /* rien */ }
      reject(readableError(err, names.join(',')));
    }
  }));
}

// Cartes
// Lot 11 (LSec-05 à LSec-08) : photo, vidéo et voix parentales sont chiffrées au repos.
let localKeyPromise = null;
function resetLocalKeyCache() { localKeyPromise = null; }

// Clé locale de chiffrement, gardée dans IndexedDB settings (jamais en localStorage).
// Si la famille a déjà une clé de synchro, elle sert de base ; sinon une clé tirée au hasard est créée.
async function localFamilyKey() {
  if (!localKeyPromise) {
    localKeyPromise = (async () => {
      const stored = await run('settings', 'readonly', (s) => s.get(idbCrypto.LOCAL_KEY_SETTING));
      if (typeof stored === 'string' && stored.trim()) return stored.trim();
      const shared = await run('settings', 'readonly', (s) => s.get('familyAesKey'));
      const key = typeof shared === 'string' && shared.trim() ? shared.trim() : idbCrypto.randomFamilyKey();
      await run('settings', 'readwrite', (s) => s.put(key, idbCrypto.LOCAL_KEY_SETTING));
      return key;
    })().catch((err) => { localKeyPromise = null; throw err; });
  }
  return localKeyPromise;
}

async function encryptFor(store, record) {
  return idbCrypto.encryptRecord(store, record, await localFamilyKey());
}
async function decryptFor(store, record) {
  if (!record) return record;
  return idbCrypto.decryptRecord(store, record, await localFamilyKey());
}
// Écrit un enregistrement après chiffrement de ses champs sensibles.
async function putEncrypted(store, record) {
  const encrypted = await encryptFor(store, record);
  return run(store, 'readwrite', (s) => s.put(encrypted));
}

export const getAllCards = async () => {
  const cards = await run('cards', 'readonly', (s) => s.getAll());
  const key = await localFamilyKey();
  return Promise.all((cards || []).map((card) => idbCrypto.decryptRecord('cards', card, key)));
};
export const getCard = async (id) => decryptFor('cards', await run('cards', 'readonly', (s) => s.get(id)));
export const putCard = (card) => putEncrypted('cards', card);
export const deleteCard = (id) => run('cards', 'readwrite', (s) => s.delete(id));
export const clearCards = () => run('cards', 'readwrite', (s) => s.clear());
export const clearAllCards = clearCards;
export async function putCards(cards) {
  const key = await localFamilyKey();
  const records = await Promise.all(cards.map((card) => idbCrypto.encryptRecord('cards', card, key)));
  return run('cards', 'readwrite', (s) => { records.forEach((c) => s.put(c)); return null; });
}

// Réglages
export const getSetting = (key) => run('settings', 'readonly', (s) => s.get(key));
export const setSetting = (key, value) => run('settings', 'readwrite', (s) => s.put(value, key));
// Lot AL : lire PUIS écrire un réglage dans une seule transaction. `change(ancien)` reçoit la valeur gardée
// (undefined si absente) et rend la nouvelle ; rendre undefined = ne rien écrire. Si la lecture échoue, rien n'est
// écrit et l'erreur remonte : une lecture ratée n'est jamais prise pour « liste vide » (A21-01, A10-03, A20-03).
export function updateSetting(key, change) {
  const once = () => openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction('settings', 'readwrite');
    const store = transaction.objectStore('settings');
    let next;
    let thrown = null;
    const read = store.get(key);
    read.onsuccess = () => {
      try {
        next = change(read.result);
        if (next !== undefined) store.put(next, key);
      } catch (err) { thrown = err; transaction.abort(); }
    };
    transaction.oncomplete = () => resolve(next);
    transaction.onerror = () => reject(thrown || readableError(transaction.error, 'settings'));
    transaction.onabort = () => reject(thrown || readableError(transaction.error, 'settings'));
  }));
  return once().catch((err) => {
    if (!lostConnection(err)) throw err;
    dbPromise = null;
    return once();
  });
}

// v10.68 : lecture et écriture groupées. Au démarrage, une seule transaction remplace
// une dizaine d'ouvertures/fermetures de transaction : c'est le coût dominant sur iPhone.
const settingsResults = (requests) => requests.map((request) => (request ? request.result : undefined));
function runSettingsBatchOnce(mode, action) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction('settings', mode);
    let requests = null;
    let settled = false;
    const done = (value) => { if (!settled) { settled = true; resolve(value); } };
    const fail = () => { if (!settled) { settled = true; reject(readableError(transaction.error, 'settings')); } };
    transaction.oncomplete = () => done(mode === 'readonly' ? settingsResults(requests) : undefined);
    transaction.onerror = fail;
    transaction.onabort = fail;
    try {
      requests = action(transaction.objectStore('settings'));
    } catch (err) {
      try { transaction.abort(); } catch { /* rien */ }
      settled = true;
      reject(readableError(err, 'settings'));
    }
  }));
}
function runSettingsBatch(mode, action) {
  return runSettingsBatchOnce(mode, action).catch((err) => {
    if (!lostConnection(err)) throw err;
    dbPromise = null;
    return runSettingsBatchOnce(mode, action);
  });
}
// getSettings(['lang', 'cols']) → [valeurLang, valeurCols], dans le même ordre.
export const getSettings = (keys) => runSettingsBatch('readonly', (s) => keys.map((key) => s.get(key)));
// setSettings({ lang: 'ar', cols: 3 }) → tout est écrit dans une seule transaction.
export const setSettings = (entries) => runSettingsBatch('readwrite', (s) => {
  for (const [key, value] of Object.entries(entries || {})) s.put(value, key);
  return null;
});

export async function hasStoredData() {
  const connection = await openDb();
  const stores = Array.from(connection.objectStoreNames);
  if (!stores.length) return false;
  // v10.68 : un seul passage sur tous les magasins. Avant, chaque magasin ouvrait sa propre
  // transaction : sur un téléphone neuf, la détection du thème payait treize allers-retours.
  const counts = await new Promise((resolve, reject) => {
    const transaction = connection.transaction(stores, 'readonly');
    const requests = stores.map((name) => transaction.objectStore(name).count());
    transaction.oncomplete = () => resolve(requests.map((request) => request.result));
    transaction.onerror = () => reject(readableError(transaction.error, stores.join(',')));
    transaction.onabort = () => reject(readableError(transaction.error, stores.join(',')));
  });
  return counts.some(Boolean);
}

// Journal local des mots dits (Lot 4). Le texte des mots et les médias ne sont jamais stockés ici.
export function putUtteranceLogs(entries) {
  return run('utterance_log', 'readwrite', (s) => { entries.forEach((entry) => s.put(entry)); return null; });
}
export const getAllUtteranceLogs = () => run('utterance_log', 'readonly', (s) => s.getAll());
export const clearUtteranceLogs = () => run('utterance_log', 'readwrite', (s) => s.clear());
export function purgeUtteranceLogsBefore(day) {
  return run('utterance_log', 'readwrite', (s) => {
    const request = s.index('day').openCursor(IDBKeyRange.upperBound(day, true));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    return null;
  });
}
export const getUtteranceLogsBySession = (session) => run('utterance_log', 'readonly', (s) => s.index('session').getAll(session));

// Séances de mesure (Lot 5) : comptages locaux, jamais synchronisés ni sauvegardés.
export const putMeasureSession = (session) => run('measure_sessions', 'readwrite', (s) => s.put(session));
export const getMeasureSession = (id) => run('measure_sessions', 'readonly', (s) => s.get(id));
export const getAllMeasureSessions = () => run('measure_sessions', 'readonly', (s) => s.getAll());

// Objectifs du PEI : amorcés à la première utilisation, sans ralentir l'ouverture des cartes.
let goalsReady = null;
function ensureGoals() {
  if (!goalsReady) {
    goalsReady = run('pei_goals', 'readonly', (s) => s.getAll()).then((goals) => {
      if (goals.length) return;
      return run('pei_goals', 'readwrite', (s) => { GOALS.forEach((goal) => s.put({ ...goal, status: 'todo', updatedAt: null })); return null; });
    }).catch((err) => { goalsReady = null; throw err; });
  }
  return goalsReady;
}

export const getGoals = async () => { await ensureGoals(); return run('pei_goals', 'readonly', (s) => s.getAll()); };
export const putGoal = async (goal) => { await ensureGoals(); return run('pei_goals', 'readwrite', (s) => s.put(goal)); };

// Essais ABA
export const addTrial = (trial) => run('trials', 'readwrite', (s) => s.put(trial));
export const deleteTrial = (id) => run('trials', 'readwrite', (s) => s.delete(id));
export const getAllTrials = () => run('trials', 'readonly', (s) => s.getAll());
export const getTrialsOf = (goalId) => run('trials', 'readonly', (s) => s.index('goalId').getAll(goalId));
export const getTrialsOfDay = (day) => run('trials', 'readonly', (s) => s.index('day').getAll(day));
export const clearTrials = () => run('trials', 'readwrite', (s) => s.clear());
export function putTrials(trials) {
  return run('trials', 'readwrite', (s) => { trials.forEach((t) => s.put(t)); return null; });
}

// Enregistrements : voix de l'enfant (jamais exportées) et vidéos modèles filmées par le parent.
// Lot 11 : le fichier (blob) est chiffré au repos.
export const putRecording = (rec) => putEncrypted('recordings', rec);
export const addRecording = putRecording;
export const deleteRecording = (id) => run('recordings', 'readwrite', (s) => s.delete(id));
export const getRecordingsOf = async (key) => {
  const list = await run('recordings', 'readonly', (s) => s.index('key').getAll(key));
  return Promise.all((list || []).map((rec) => decryptFor('recordings', rec)));
};
export const getAllRecordings = async () => {
  const list = await run('recordings', 'readonly', (s) => s.getAll());
  return Promise.all((list || []).map((rec) => decryptFor('recordings', rec)));
};

// Photos personnalisées : une vraie photo par « visualKey » (émotion, personne, objet, étape de routine)
export const getVisualOverride = async (key) => decryptFor('visual_overrides', await run('visual_overrides', 'readonly', (s) => s.get(key)));
export const getAllVisualOverrides = async () => {
  const list = await run('visual_overrides', 'readonly', (s) => s.getAll());
  return Promise.all((list || []).map((rec) => decryptFor('visual_overrides', rec)));
};
export const putVisualOverride = (key, blob, meta = {}) => putEncrypted('visual_overrides', { key, blob, meta, ts: Date.now() });
export const deleteVisualOverride = (key) => run('visual_overrides', 'readwrite', (s) => s.delete(key));
export async function putVisualOverrides(items) {
  const key = await localFamilyKey();
  const records = await Promise.all(items.map((i) => idbCrypto.encryptRecord('visual_overrides', i, key)));
  return run('visual_overrides', 'readwrite', (s) => { records.forEach((i) => s.put(i)); return null; });
}

// Images en ligne mises en cache : { key: <id du mot>, pictos: [Blob], photo: Blob | null, ts }
export const getOnlineCache = (key) => run('online_cache', 'readonly', (s) => s.get(key));
export const putOnlineCache = (rec) => run('online_cache', 'readwrite', (s) => s.put(rec));
export const getAllOnlineKeys = () => run('online_cache', 'readonly', (s) => s.getAllKeys());
export const getAllOnlineCache = () => run('online_cache', 'readonly', (s) => s.getAll());

// Planning visuel : une coche = { id, day, ts, routineId, stepId, autonomy: 'seule' | 'rappel' } ; réglages = { id, ... }
export const addScheduleLog = (log) => run('schedule_logs', 'readwrite', (s) => s.put(log));
export const deleteScheduleLog = (id) => run('schedule_logs', 'readwrite', (s) => s.delete(id));
export const getScheduleLogsOfDay = (day) => run('schedule_logs', 'readonly', (s) => s.index('day').getAll(day));
export const getAllScheduleLogs = () => run('schedule_logs', 'readonly', (s) => s.getAll());
export const getScheduleConfig = (id) => run('schedule_config', 'readonly', (s) => s.get(id));
export const putScheduleConfig = (record) => run('schedule_config', 'readwrite', (s) => s.put(record));
export const deleteScheduleConfig = (id) => run('schedule_config', 'readwrite', (s) => s.delete(id));

// Journal scientifique ABC / FBA : { id, ts, day, place, intervenant, setting, antecedents, behavior, intensity, durationSec, consequences, fn, replacement, note }
export const addAbcLog = (log) => run('abc_logs', 'readwrite', (s) => s.put(log));
export const deleteAbcLog = (id) => run('abc_logs', 'readwrite', (s) => s.delete(id));
export const getAllAbcLogs = () => run('abc_logs', 'readonly', (s) => s.getAll());
export const getAbcLogsOfDay = (day) => run('abc_logs', 'readonly', (s) => s.index('day').getAll(day));
export function putAbcLogs(logs) {
  return run('abc_logs', 'readwrite', (s) => { logs.forEach((l) => s.put(l)); return null; });
}

// Journal orthophonique : { id, ts, day, protocol ('dttc'|'mlu'|'pragmatic'|'phono'|'aac_mlu'), target, phoneme, step (1..4),
// result ('exact'|'approx'|'prompt'|'fail'), latencyMs, mlu, fn ('mand'|'tact'|'refusal'|'question'|'repair'), spontaneous, recordingId, intervenant, place }
export const addOrthoLog = (log) => run('ortho_logs', 'readwrite', (s) => s.put(log));
export const deleteOrthoLog = (id) => run('ortho_logs', 'readwrite', (s) => s.delete(id));
export const getAllOrthoLogs = () => run('ortho_logs', 'readonly', (s) => s.getAll());
export const getOrthoLogsOfDay = (day) => run('ortho_logs', 'readonly', (s) => s.index('day').getAll(day));
export function putOrthoLogs(logs) {
  return run('ortho_logs', 'readwrite', (s) => { logs.forEach((l) => s.put(l)); return null; });
}
export const getRecording = async (id) => decryptFor('recordings', await run('recordings', 'readonly', (s) => s.get(id)));

// Cahier de vie : { slot, day, updatedAt, text, photoBlob, audioBlob }. Jamais exporté, jamais synchronisé.
// Cabinet du thérapeute : { code, label(local), emoji, createdDay, updatedDay, snapshots: [fiche] }
export const getAllFollowups = () => run('followups', 'readonly', (s) => s.getAll());
export const getFollowup = (code) => run('followups', 'readonly', (s) => s.get(code));
export const putFollowup = (record) => run('followups', 'readwrite', (s) => s.put(record));
export const deleteFollowup = (code) => run('followups', 'readwrite', (s) => s.delete(code));

export const getLifeBook = (slot) => run('life_book', 'readonly', (s) => s.get(slot)).then((rec) => decryptFor('life_book', rec));
export const getAllLifeBook = () => run('life_book', 'readonly', (s) => s.getAll()).then((list) => Promise.all((list || []).map((rec) => decryptFor('life_book', rec))));
export const putLifeBook = (rec) => putEncrypted('life_book', rec);
export const deleteLifeBook = (slot) => run('life_book', 'readwrite', (s) => s.delete(slot));

// === [DEBUT MODIF v10.5 : S9 / S12 — Suppression d'un réglage et stockage de clé WebCrypto non-exportable] ===
export const deleteSetting = (key) => run('settings', 'readwrite', (s) => s.delete(key));

// v10.7 : place utilisée par Kalimati dans le téléphone (en Mo), ou null si le navigateur ne le dit pas.
export async function storageEstimate() {
  try {
    if (!navigator.storage?.estimate) return null;
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    return { usage, quota, usageMb: Math.round((usage / 1048576) * 10) / 10, quotaMb: Math.round((quota / 1048576) * 10) / 10 };
  } catch {
    return null;
  }
}
// === [FIN MODIF v10.5 : S9 / S12] ===

// Lot 11 (LSec-06, LSec-08) : chiffre une fois les médias déjà présents en clair (ancienne version).
// Ne réécrit rien de non sensible. Marque la migration dans les réglages.
export async function encryptSensitiveAtRest({ onProgress } = {}) {
  if (!idbCrypto.hasSubtle()) return { skipped: true };
  const done = await run('settings', 'readonly', (s) => s.get('idbEncryptionMigrated'));
  if (done === true) return { skipped: true };
  const key = await localFamilyKey();
  for (const store of idbCrypto.SENSITIVE_STORES) {
    const records = await run(store, 'readonly', (s) => s.getAll());
    const updates = [];
    for (const record of records || []) {
      const next = await idbCrypto.encryptRecord(store, record, key);
      if (next !== record) updates.push(next);
      if (typeof onProgress === 'function') onProgress();
    }
    if (updates.length) await run(store, 'readwrite', (s) => { updates.forEach((r) => s.put(r)); return null; });
  }
  await run('settings', 'readwrite', (s) => s.put(true, 'idbEncryptionMigrated'));
  return { migrated: true };
}

// Lot 11 (LSec-06, LSec-34) : renouvelle la clé locale et re-chiffre tous les magasins sensibles.
// Tout est déchiffré d'abord : si une donnée est illisible, rien n'est écrit et la clé ne change pas.
// Les nouveaux enregistrements et la nouvelle clé sont ensuite écrits dans UNE seule transaction :
// une coupure au milieu ne peut donc jamais rendre des données illisibles.
export async function rotateLocalEncryptionKey({ onProgress } = {}) {
  const oldKey = await localFamilyKey();
  const decrypted = [];
  for (const store of idbCrypto.SENSITIVE_STORES) {
    const records = await run(store, 'readonly', (s) => s.getAll());
    for (const record of records || []) {
      decrypted.push({ store, plain: await idbCrypto.decryptRecord(store, record, oldKey) });
      if (typeof onProgress === 'function') onProgress();
    }
  }
  const newKey = idbCrypto.randomFamilyKey();
  const updates = [];
  for (const { store, plain: record } of decrypted) {
    const next = await idbCrypto.encryptRecord(store, record, newKey);
    if (next !== record) updates.push({ store, record: next });
  }
  const stores = [...idbCrypto.SENSITIVE_STORES, 'settings'];
  await runStoresOnce(stores, 'readwrite', (transaction) => {
    for (const { store, record } of updates) transaction.objectStore(store).put(record);
    const settings = transaction.objectStore('settings');
    settings.put(newKey, idbCrypto.LOCAL_KEY_SETTING);
    settings.put(true, 'idbEncryptionMigrated');
  });
  resetLocalKeyCache();
  return true;
}
