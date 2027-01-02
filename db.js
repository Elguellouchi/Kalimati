// Stockage local sur le téléphone (IndexedDB). Rien ne quitte l'appareil.
// v2 : objectifs du PEI, essais ABA notés, enregistrements. v3 : photos personnalisées (visual_overrides).
// Les montées de version gardent toutes les cartes et tous les essais existants.
import { GOALS } from './modules/goals.js';
import { activeDbName, keepOpenChild } from './modules/child-profiles.js';
import { creerDossiers } from './modules/dossiers-cabinet.js';
import { GRID_SIZES } from './modules/grid-layout.js';
import * as idbCrypto from './modules/idb-crypto.js';

// v10.36 : un enfant = une base. Le premier enfant garde « kalimati » (données d'origine intactes).
const DB_NAME = activeDbName();
keepOpenChild(); // Lot AL (A02-27) : cette fenêtre garde cet enfant jusqu'au rechargement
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
// (indexedDB.databases) avant d'ouvrir, et ne jamais attendre sans fin une ouverture.
// Lot AL (A02-38) : réveil 1 s + ouverture 2 s + second réveil 0,3 s + ouverture 2,2 s = 5,5 s. Les deux essais tiennent donc avant
// le mode secours (6 s, app.js) ; avant, le second arrivait toujours trop tard.
function wakeIndexedDb(maxMs = 1000) {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; clearInterval(timer); resolve(); } };
    const poke = () => { try { indexedDB.databases().then(finish, finish); } catch { finish(); } };
    const timer = setInterval(poke, 100);
    poke();
    setTimeout(finish, maxMs);
  });
}

const UPGRADE_TIMEOUT_MS = 30000;
function openOnce(timeoutMs, name = DB_NAME) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const tooLate = () => { if (!settled) { settled = true; reject(new Error('open-timeout')); } };
    let timer = setTimeout(tooLate, timeoutMs);
    const request = indexedDB.open(name, DB_VERSION);
    request.onupgradeneeded = (event) => {
      // Lot AL (A02-38) : le téléphone répond, il range une ancienne base. On ne coupe pas ce travail au bout de 2 s.
      clearTimeout(timer);
      if (!settled) timer = setTimeout(tooLate, UPGRADE_TIMEOUT_MS);
      upgrade(request.result, request.transaction, event.oldVersion);
    };
    request.onsuccess = () => {
      const db = request.result;
      if (settled) { try { db.close(); } catch { /* rien */ } return; }
      settled = true; clearTimeout(timer);
      // v10.5.2 : sur iPhone, la connexion peut se couper quand l'appli passe en arrière-plan.
      // On l'oublie alors, et la prochaine lecture ou écriture la rouvre.
      const forget = () => { if (name === DB_NAME) dbPromise = null; };
      db.onclose = forget;
      db.onversionchange = () => { try { db.close(); } catch { /* rien */ } forget(); };
      resolve(db);
    };
    request.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); reject(request.error); } };
    request.onblocked = () => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error('Fermez les autres onglets de Kalimati puis rouvrez l\'application.')); } };
  });
}

function openDb() {
  if (!dbPromise) {
    dbPromise = wakeIndexedDb()
      .then(() => openOnce(2000))
      .catch((err) => (err && err.message === 'open-timeout' ? wakeIndexedDb(300).then(() => openOnce(2200)) : Promise.reject(err)))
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
  return err || new Error('Écriture interrompue.'); // Lot AL (A02-44) : une transaction annulée peut n'avoir aucune erreur
}

function runOnce(storeName, mode, action) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    let request;
    // Lot AL (A02-37) : une fiche refusée annule tout le groupe ; avant, les premières fiches restaient écrites.
    try { request = action(transaction.objectStore(storeName)); } catch (err) {
      try { transaction.abort(); } catch { /* déjà fermée */ }
      reject(readableError(err, storeName));
      return;
    }
    transaction.oncomplete = () => resolve(request instanceof IDBRequest ? request.result : undefined);
    transaction.onerror = () => reject(readableError(transaction.error, storeName));
    transaction.onabort = () => reject(readableError(transaction.error, storeName));
  }));
}

// v10.5.2 : si la connexion est perdue (bug connu de Safari sur iPhone), on la rouvre et on réessaie une fois.
const lostConnection = (err) => /InvalidStateError|closing|closed|lost|UnknownError/i.test(`${err?.name || ''} ${err?.message || ''}`);
// 01/01/2027 : combien de fois quelque chose a été écrit depuis l'ouverture de la page. Une sauvegarde fabriquée avant un ajout ne l'a pas : au lieu
// de la redonner, backup-ui.js en fait une autre. Les réglages de la sauvegarde elle-même ne comptent pas.
let ecritures = 0;
export const nombreEcritures = () => ecritures;
// Ce que l'application note pour elle-même ne compte pas non plus : elle en écrit toute seule quatre secondes après l'ouverture, et « Sauvegarder »
// retouché refaisait alors un fichier pour rien. Une clé inconnue compte : mieux vaut un fichier de trop qu'un ajout oublié.
const SANS_AJOUT = new Set(['backupPending', 'lastBackupAt', 'lastBackupContent', 'lastBackupInside', 'backupMediaLaterAt',
  'diagnosticLog', 'layoutFingerprint', 'idbEncryptionMigrated', 'lexiqueV1Initialized', 'seeded', 'v2migrated', 'v3migrated', 'v7migrated', 'v92migrated', 'v10.20migrated']);
const RANGEMENTS_A_PART = new Set(['utterance_log', 'online_cache']); // le journal des mots se coche à part ; les images en ligne se retrouvent
export const compterEcriture = () => { ecritures += 1; }; // rangé ailleurs que dans cette base, mais dans la sauvegarde : étoiles, dossiers du cabinet
const compter = (mode, cles = null) => { if (mode === 'readwrite' && !(cles && cles.every((cle) => SANS_AJOUT.has(cle)))) ecritures += 1; };

function run(storeName, mode, action, cles = null) {
  if (!RANGEMENTS_A_PART.has(storeName)) compter(mode, cles);
  return runOnce(storeName, mode, action).catch((err) => {
    if (!lostConnection(err)) throw err;
    dbPromise = null;
    return runOnce(storeName, mode, action);
  });
}

// Lot 11, Lot AL : une seule transaction sur plusieurs magasins. Tout est écrit, ou rien.
// `action(magasin, essayer)` lance les lectures et écritures ; elle peut rendre une fonction, appelée à la fin pour donner le
// résultat. `essayer(fn)` protège le code d'un onsuccess : s'il échoue, tout est annulé et l'erreur remonte.
function inStoresOnce(storeNames, mode, action) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const names = Array.from(new Set(storeNames));
    const transaction = db.transaction(names, mode);
    let result = null;
    let thrown = null;
    const fail = (err) => { thrown = thrown || err; try { transaction.abort(); } catch { /* déjà fermée */ } };
    const guard = (fn) => (...args) => { try { fn(...args); } catch (err) { fail(err); } };
    const refuse = () => reject(readableError(thrown || transaction.error, names.join(',')));
    transaction.oncomplete = () => resolve(typeof result === 'function' ? result() : undefined);
    transaction.onerror = refuse;
    transaction.onabort = refuse;
    try {
      result = action((name) => transaction.objectStore(name), guard);
    } catch (err) {
      fail(err);
      reject(readableError(err, names.join(',')));
    }
  }));
}
function inStores(storeNames, mode, action) {
  compter(mode);
  return inStoresOnce(storeNames, mode, action).catch((err) => {
    if (!lostConnection(err)) throw err;
    dbPromise = null;
    return inStoresOnce(storeNames, mode, action);
  });
}

// ---------- Clé locale et fichiers chiffrés ----------
// Lot 11 (LSec-05 à LSec-08) : photo, vidéo et voix parentales sont chiffrées au repos.
// Lot AL (A02-04, A02-05, A02-06) : la clé rangée dans la base est la seule vraie. Elle est créée dans une seule transaction, relue à
// chaque écriture, et vérifiée une dernière fois dans la transaction qui écrit. Avant, chaque fenêtre gardait la sienne en mémoire :
// deux fenêtres ouvertes, ou une clé renouvelée, donnaient des photos que plus rien n'ouvrait.
// Si un renouvellement laisse des fichiers illisibles, l'ancienne clé est gardée à part (OLD_KEYS) : rien n'est perdu pour de bon.
const KEY = idbCrypto.LOCAL_KEY_SETTING;
const OLD_KEYS = 'idbOldFamilyKeys';
const cleanKey = (value) => (typeof value === 'string' ? value.trim() : '');
const cleanKeys = (value) => (Array.isArray(value) ? value.map(cleanKey).filter(Boolean) : []);
const KEY_TRIES = 6;

// Si la famille a déjà une clé de synchro, elle sert de base ; sinon une clé tirée au hasard est créée.
async function localFamilyKey() {
  const stored = cleanKey(await run('settings', 'readonly', (s) => s.get(KEY)));
  if (stored) return stored;
  return inStores(['settings'], 'readwrite', (store, guard) => {
    const settings = store('settings');
    let key = '';
    const current = settings.get(KEY);
    current.onsuccess = guard(() => {
      key = cleanKey(current.result); // une autre fenêtre a pu la créer entre-temps
      if (key) return;
      const shared = settings.get('familyAesKey');
      shared.onsuccess = guard(() => {
        key = cleanKey(shared.result) || idbCrypto.randomFamilyKey();
        settings.put(key, KEY);
      });
    });
    return () => key;
  });
}

// Lot AL (A02-03) : une photo ou une voix illisible est comptée et notée une fois au journal (sans dire laquelle).
const unreadable = new Set();
export const unreadableCount = () => unreadable.size;
function noteUnreadable(store, record, id) {
  const lost = record && record[idbCrypto.ILLISIBLE];
  const name = `${store}:${id}`;
  if (!lost) { unreadable.delete(name); return record; }
  if (!unreadable.size) {
    try {
      window.dispatchEvent(new CustomEvent('kalimati-diagnostic', { detail: { type: 'JS_RUNTIME', detail: 'idb_record_unreadable', module: 'db.js', sev: 'error' } }));
    } catch { /* hors navigateur */ }
  }
  unreadable.add(name);
  return record;
}
const idOf = (store, record) => record && (record.id ?? record.key ?? record.slot); // clé d'une fiche des magasins chiffrés

// Lit des fiches ET la clé dans la même transaction : une clé renouvelée ailleurs au même moment ne les rend pas illisibles.
// `alleger` (facultatif) : change la fiche avant le déchiffrement (vidéos laissées de côté, voir getCardsLegeres).
async function readDecrypted(store, action, alleger = (record) => record) {
  const [value, key, oldKeys] = await inStores([store, 'settings'], 'readonly', (open) => {
    const records = action(open(store));
    const current = open('settings').get(KEY);
    const older = open('settings').get(OLD_KEYS);
    return () => [records.result, cleanKey(current.result), cleanKeys(older.result)];
  });
  const decrypt = async (record) => noteUnreadable(store, await idbCrypto.decryptRecord(store, alleger(record), key, oldKeys), idOf(store, record));
  return Array.isArray(value) ? Promise.all(value.map(decrypt)) : decrypt(value);
}

// Lot AL (A02-04) : les écritures d'un magasin se suivent dans l'ordre des touchers. Chiffrer une grosse photo prend du temps : avant,
// une suppression demandée juste après passait devant, puis la carte revenait. Jamais plus de 15 s d'attente si le téléphone est bloqué.
const lastWrite = new Map();
function inOrder(store, write) {
  let timer = 0;
  const limit = new Promise((resolve) => { timer = setTimeout(resolve, 15000); });
  const mine = Promise.race([lastWrite.get(store) || Promise.resolve(), limit]).then(() => { clearTimeout(timer); return write(); });
  lastWrite.set(store, mine.catch(() => null)); // l'échec est rendu à celui qui a demandé l'écriture ; la suivante passe quand même
  return mine;
}
// Attend que les écritures déjà demandées soient finies (avant de lire tout le téléphone pour une sauvegarde ou une restauration).
export const writesDone = () => Promise.all([...lastWrite.keys()].map((store) => inOrder(store, () => null)));

// Lot AL (A02-39) : une carte lue sans sa vidéo porte la marque VIDEO_RANGEE. À l'écriture, la vidéo rangée sous cette carte est reprise telle
// quelle, dans la même transaction. Carte supprimée puis remise par « Annuler » : la vidéo attend ici, dix minutes au plus.
const videosRetirees = new Map(); // identifiant → { video telle qu'elle était rangée, clés du moment }
const CORBEILLE_MS = 10 * 60000;
const signaler = (detail) => {
  try { window.dispatchEvent(new CustomEvent('kalimati-diagnostic', { detail: { type: 'JS_RUNTIME', detail, module: 'db.js', sev: 'error' } })); } catch { /* hors navigateur */ }
};
async function videosARendre(ids, key) {
  const rendues = new Map();
  for (const id of ids) {
    const { video, cles } = videosRetirees.get(id) || {};
    if (!video) continue;
    rendues.set(id, video);
    if (idbCrypto.isEnvelope(video) && cles[0] === key) continue;
    // La clé du téléphone a changé depuis la suppression : la vidéo est ouverte avec l'ancienne, puis refermée avec la nouvelle.
    for (const cle of cles) {
      try { rendues.set(id, await idbCrypto.encryptBlob(await idbCrypto.decryptBlob(video, cle, 'cards'), key, 'cards')); break; } catch { continue; /* clé suivante */ }
    }
  }
  return rendues;
}
function poser(magasin, record, rendues, guard) {
  if (!idbCrypto.estRangee(record.video)) { magasin.put(record); return; }
  const gardee = magasin.get(record.id);
  gardee.onsuccess = guard(() => {
    const video = (gardee.result ? gardee.result.video : rendues.get(record.id)) || null;
    if (!video) signaler('card_video_missing');
    magasin.put({ ...record, video });
  });
}
async function retirerCartes(ids) {
  const { videos, cles } = await inStores(['cards', 'settings'], 'readwrite', (open, guard) => {
    const trouvees = new Map();
    const key = open('settings').get(KEY);
    const anciennes = open('settings').get(OLD_KEYS);
    ids.forEach((id) => {
      const gardee = open('cards').get(id); // lue avant l'effacement demandé juste après : les demandes passent dans l'ordre
      gardee.onsuccess = guard(() => { if (gardee.result?.video) trouvees.set(id, gardee.result.video); });
      open('cards').delete(id);
    });
    return () => ({ videos: trouvees, cles: [cleanKey(key.result), ...cleanKeys(anciennes.result)] });
  });
  videos.forEach((video, id) => {
    const garde = { video, cles };
    videosRetirees.set(id, garde);
    const minuteur = setTimeout(() => { if (videosRetirees.get(id) === garde) videosRetirees.delete(id); }, CORBEILLE_MS);
    minuteur?.unref?.(); // node : les essais n'attendent pas ce délai
  });
}

// Écrit des fiches après chiffrement. `put(magasin, fiches, guard)` fait l'écriture dans la transaction.
async function encryptAndPut(store, records) {
  const legeres = records.filter((record) => idbCrypto.estRangee(record?.video)).map((record) => record.id);
  if (!legeres.length && !records.some((record) => idbCrypto.needsWork(store, record))) {
    return run(store, 'readwrite', (s) => { records.forEach((record) => s.put(record)); return null; });
  }
  for (let i = 0; i < KEY_TRIES; i += 1) {
    const key = await localFamilyKey();
    const ready = await Promise.all(records.map((record) => idbCrypto.encryptRecord(store, record, key)));
    const rendues = await videosARendre(legeres, key);
    const written = await inStores([store, 'settings'], 'readwrite', (open, guard) => {
      let same = false;
      const current = open('settings').get(KEY);
      current.onsuccess = guard(() => {
        same = cleanKey(current.result) === key;
        if (same) ready.forEach((record) => poser(open(store), record, rendues, guard));
      });
      return () => same;
    });
    if (written) { legeres.forEach((id) => videosRetirees.delete(id)); return undefined; }
  }
  throw new Error('Le téléphone change la clé de protection. Réessayez dans un instant.');
}
const putEncrypted = (store, record) => inOrder(store, () => encryptAndPut(store, [record]));
const putAllEncrypted = (store, records) => (records.length ? inOrder(store, () => encryptAndPut(store, records)) : Promise.resolve(null));
const removeInOrder = (store, id) => inOrder(store, () => run(store, 'readwrite', (s) => s.delete(id)));

// ---------- Cartes ----------
// Lot AL (A02-01) : en mode secours, l'écran montre les cartes de départ. Les écrire effacerait les vraies cartes de la famille
// (mots, photos, voix) : toute écriture de carte est alors refusée, quel que soit l'écran qui la demande.
let cardsLocked = false;
export const lockCards = (locked) => { cardsLocked = Boolean(locked); };
const ifCardsOpen = (write) => (cardsLocked
  ? Promise.reject(Object.assign(new Error('Mode secours : les cartes ne peuvent pas être changées. Rouvrez Kalimati, puis réessayez.'), { name: 'ModeSecoursError' }))
  : write());

// Lot AL (A04-11) : la synchro n'écrit que ce qui change. Chaque fiche est relue dans la transaction qui l'écrit : `ok(gardée, nouvelle)`
// rend faux si l'adulte l'a changée, ajoutée ou supprimée pendant le calcul ; elle reste alors comme il l'a laissée. `removed` : clés à
// retirer (nouvelle = null). Rend le nombre de fiches vraiment écrites ou retirées.
export function syncWrite(store, { puts = [], removed = [] }, ok) {
  if (!puts.length && !removed.length) return Promise.resolve(0);
  const write = () => inOrder(store, async () => {
    const secret = puts.some((record) => idbCrypto.needsWork(store, record));
    for (let i = 0; i < KEY_TRIES; i += 1) {
      const key = secret ? await localFamilyKey() : '';
      const ready = secret ? await Promise.all(puts.map((record) => idbCrypto.encryptRecord(store, record, key))) : puts;
      const count = await inStores([store, 'settings'], 'readwrite', (open, guard) => {
        let done = null;
        const current = open('settings').get(KEY);
        const each = (id, change) => { const kept = open(store).get(id); kept.onsuccess = guard(() => { if (change(kept.result)) done += 1; }); };
        current.onsuccess = guard(() => {
          if (secret && cleanKey(current.result) !== key) return;
          done = 0;
          ready.forEach((record, at) => each(idOf(store, record), (kept) => ok(kept, puts[at]) && open(store).put(idbCrypto.estRangee(record.video) ? { ...record, video: kept?.video || null } : record)));
          removed.forEach((id) => each(id, (kept) => kept && ok(kept, null) && open(store).delete(id)));
        });
        return () => done;
      });
      if (count !== null) return count;
    }
    throw new Error('Le téléphone change la clé de protection. Réessayez dans un instant.');
  });
  return store === 'cards' ? ifCardsOpen(write) : write();
}
// Lot AL (A04-07) : la date de chaque suppression est gardée dans « syncDeleted », dans la même transaction. Sans elle, la synchro ramène de
// l'autre téléphone ce que l'adulte vient de supprimer. Une carte est datée par views.js, au geste de l'adulte (pas les anciennes migrations).
// La suppression date toujours d'après la fiche, même si l'heure de ce téléphone est en retard (A04-19).
const deleteAndMark = (store, name, id) => inOrder(store, () => inStores([store, 'settings'], 'readwrite', (open, guard) => {
  const kept = open(store).get(id); // lue avant l'effacement demandé juste après : les demandes passent dans l'ordre
  open(store).delete(id);
  const marks = open('settings').get('syncDeleted');
  marks.onsuccess = guard(() => {
    const last = Math.max(Number(kept.result?.updatedAt) || 0, Number(kept.result?.meta?.corrigeLe) || 0, name === 'visual' ? Number(kept.result?.ts) || 0 : 0);
    open('settings').put({ ...(marks.result || {}), [`${name}:${id}`]: Math.max(Date.now(), last + 1) }, 'syncDeleted');
  });
}));

// Lot 1 (1.h) : y a-t-il au moins une fiche qui répond à `test` ? Lue telle qu'elle est rangée, sans rien déchiffrer, et on s'arrête à la première.
export const auMoinsUne = (store, test) => inStores([store], 'readonly', (open, guard) => {
  let trouvee = false;
  const curseur = open(store).openCursor();
  curseur.onsuccess = guard(() => { trouvee = Boolean(curseur.result && test(curseur.result.value)); if (curseur.result && !trouvee) curseur.result.continue(); });
  return () => trouvee;
});
export const getAllCards = () => readDecrypted('cards', (s) => s.getAll());
// Lot AL (A02-39) : pour l'écran seulement. Tout y est, sauf les vidéos (marque VIDEO_RANGEE) : getCard(id) rend la vraie. La sauvegarde, la
// synchro, la restauration et le rangement de la mémoire lisent toujours getAllCards().
export const getCardsLegeres = () => readDecrypted('cards', (s) => s.getAll(), (card) => (card?.video ? { ...card, video: idbCrypto.VIDEO_RANGEE } : card));
export const getCard = (id) => readDecrypted('cards', (s) => s.get(id));
export const putCard = (card) => ifCardsOpen(() => putEncrypted('cards', card));
export const putCards = (cards) => ifCardsOpen(() => putAllEncrypted('cards', cards));
export const deleteCard = (id) => ifCardsOpen(() => inOrder('cards', () => retirerCartes([id])));
// Lot AL (A06-18) : plusieurs cartes d'un coup, toutes ou aucune.
export const deleteCards = (ids) => ifCardsOpen(() => inOrder('cards', () => retirerCartes(ids)));
export const clearCards = () => ifCardsOpen(() => inOrder('cards', () => run('cards', 'readwrite', (s) => s.clear())));

// ---------- Réglages ----------
// Les fichiers rangés ici (photo de scène, vidéo modèle, voix d'une histoire) ne sont pas chiffrés : voir idb-crypto.js (A02-24).
export const getSetting = (key) => run('settings', 'readonly', (s) => s.get(key));
export const setSetting = (key, value) => run('settings', 'readwrite', (s) => s.put(value, key), [key]);
// Lot AL : lire PUIS écrire un réglage dans une seule transaction. `change(ancien)` reçoit la valeur gardée
// (undefined si absente) et rend la nouvelle ; rendre undefined = ne rien écrire. Si la lecture échoue, rien n'est
// écrit et l'erreur remonte : une lecture ratée n'est jamais prise pour « liste vide » (A21-01, A10-03, A20-03).
export function updateSetting(key, change) {
  compter('readwrite', [key]);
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
export const setSettings = (entries) => {
  compter('readwrite', Object.keys(entries || {}));
  return runSettingsBatch('readwrite', (s) => {
    for (const [key, value] of Object.entries(entries || {})) s.put(value, key);
    return null;
  });
};
// Lot AL (A02-08) : toutes les clés de réglage, pour sauvegarder les familles de clés comme « trialState:… ».
export const getSettingKeys = () => run('settings', 'readonly', (s) => s.getAllKeys());

// Appelé seulement par theme-boot.js, si la détection du thème redevient utile (tools/test-theme.mjs).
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
// Utilisé seulement par les tests (tools/e2e/lot5-migration.spec.mjs).
export const getUtteranceLogsBySession = (session) => run('utterance_log', 'readonly', (s) => s.index('session').getAll(session));

// Séances de mesure (Lot 5) : comptages locaux, jamais synchronisés ni sauvegardés.
export const putMeasureSession = (session) => run('measure_sessions', 'readwrite', (s) => s.put(session));
export const getAllMeasureSessions = () => run('measure_sessions', 'readonly', (s) => s.getAll());

// La table pei_goals n'est écrite qu'à une mise à jour de la base (upgrade) : gardée telle quelle, jamais effacée (A16-48).

// Essais ABA
export const addTrial = (trial) => run('trials', 'readwrite', (s) => s.put(trial));
export const deleteTrial = (id) => deleteAndMark('trials', 'trials', id);
export const getAllTrials = () => run('trials', 'readonly', (s) => s.getAll());
export const getTrialsOf = (goalId) => run('trials', 'readonly', (s) => s.index('goalId').getAll(goalId));
// Lot AL (A02-19) : retire plusieurs essais d'un coup. Tous partent, ou aucun. C'est un rangement de CE téléphone (storage-screen.js) :
// pas de date de suppression, les autres téléphones gardent les leurs (A04-07).
export const deleteTrials = (ids) => (ids.length ? run('trials', 'readwrite', (s) => { ids.forEach((id) => s.delete(id)); return null; }) : Promise.resolve(null));
export function putTrials(trials) {
  return run('trials', 'readwrite', (s) => { trials.forEach((t) => s.put(t)); return null; });
}

// Enregistrements : voix de l'enfant (jamais exportées) et vidéos modèles filmées par le parent.
// Lot 11 : le fichier (blob) est chiffré au repos.
export const putRecording = (rec) => putEncrypted('recordings', rec);
export const deleteRecording = (id) => removeInOrder('recordings', id);
// Un enregistrement illisible n'est pas rendu (rien à écouter), mais il reste dans la base.
const readable = (list) => list.filter((record) => !record[idbCrypto.ILLISIBLE]);
export const getRecordingsOf = async (key) => readable(await readDecrypted('recordings', (s) => s.index('key').getAll(key)));
export const getAllRecordings = async () => readable(await readDecrypted('recordings', (s) => s.getAll()));
export const getRecording = (id) => readDecrypted('recordings', (s) => s.get(id));

// Photos personnalisées : une vraie photo par « visualKey » (émotion, personne, objet, étape de routine)
export const getVisualOverride = (key) => readDecrypted('visual_overrides', (s) => s.get(key));
export const getAllVisualOverrides = async () => readable(await readDecrypted('visual_overrides', (s) => s.getAll()));
// Une photo changée date toujours d'après celle qu'elle remplace, même si l'heure de ce téléphone est en retard : sinon la synchro remet l'ancienne (A04-06, A04-19).
export const putVisualOverride = (key, blob, meta = {}) => inOrder('visual_overrides', async () => {
  const kept = await run('visual_overrides', 'readonly', (s) => s.get(key));
  return encryptAndPut('visual_overrides', [{ key, blob, meta, ts: Math.max(Date.now(), (Number(kept?.ts) || 0) + 1) }]);
});
export const putVisualOverrides = (items) => putAllEncrypted('visual_overrides', items);
export const deleteVisualOverride = (key) => deleteAndMark('visual_overrides', 'visual', key);

// Images en ligne mises en cache : { key: <id du mot>, pictos: [Blob], photo: Blob | null, ts }
export const getOnlineCache = (key) => run('online_cache', 'readonly', (s) => s.get(key));
export const putOnlineCache = (rec) => run('online_cache', 'readwrite', (s) => s.put(rec));
export const getAllOnlineCache = () => run('online_cache', 'readonly', (s) => s.getAll());

// Planning visuel : une coche = { id, day, ts, routineId, stepId, autonomy: 'seule' | 'rappel' } ; réglages = { id, ... }
export const addScheduleLog = (log) => run('schedule_logs', 'readwrite', (s) => s.put(log));
export const deleteScheduleLog = (id) => deleteAndMark('schedule_logs', 'schedule', id);
export const getScheduleLogsOfDay = (day) => run('schedule_logs', 'readonly', (s) => s.index('day').getAll(day));
export function putScheduleLogs(logs) {
  return run('schedule_logs', 'readwrite', (s) => { logs.forEach((l) => s.put(l)); return null; });
}
export const getAllScheduleLogs = () => run('schedule_logs', 'readonly', (s) => s.getAll());
export const getScheduleConfig = (id) => run('schedule_config', 'readonly', (s) => s.get(id));
export const getAllScheduleConfigs = () => run('schedule_config', 'readonly', (s) => s.getAll());
export const putScheduleConfig = (record) => run('schedule_config', 'readwrite', (s) => s.put(record));
export const deleteScheduleConfig = (id) => run('schedule_config', 'readwrite', (s) => s.delete(id));

// Journal scientifique ABC / FBA : { id, ts, day, place, intervenant, setting, antecedents, behavior, intensity, durationSec, consequences, fn, replacement, note }
export const addAbcLog = (log) => run('abc_logs', 'readwrite', (s) => s.put(log));
export const deleteAbcLog = (id) => deleteAndMark('abc_logs', 'abc', id);
export const getAllAbcLogs = () => run('abc_logs', 'readonly', (s) => s.getAll());
export function putAbcLogs(logs) {
  return run('abc_logs', 'readwrite', (s) => { logs.forEach((l) => s.put(l)); return null; });
}

// Journal orthophonique : { id, ts, day, protocol ('dttc'|'mlu'|'pragmatic'|'phono'|'aac_mlu'), target, phoneme, step (1..4),
// result ('exact'|'approx'|'prompt'|'fail'), latencyMs, mlu, fn ('mand'|'tact'|'refusal'|'question'|'repair'), spontaneous, recordingId, intervenant, place }
// 11.07 (réponse 34) : en darija, + position ('debut'|'milieu'|'fin') = la place de la lettre dans le mot. Absente des essais d'avant.
export const addOrthoLog = (log) => run('ortho_logs', 'readwrite', (s) => s.put(log));
export const getAllOrthoLogs = () => run('ortho_logs', 'readonly', (s) => s.getAll());
export function putOrthoLogs(logs) {
  return run('ortho_logs', 'readwrite', (s) => { logs.forEach((l) => s.put(l)); return null; });
}

// Cabinet du thérapeute : { code, label(local), emoji, createdDay, updatedDay, snapshots: [fiche] }
// Lot AL (A07-22) : un seul cabinet par téléphone, quel que soit l'enfant ouvert (voir modules/dossiers-cabinet.js).
const dossiers = creerDossiers({ run, ouvrir: (name) => openOnce(5000, name), baseOuverte: DB_NAME, ecrit: compterEcriture });
export const getAllFollowups = () => dossiers.lire();
export const getFollowup = (code) => dossiers.lireUn(code);
export const putFollowup = (record) => dossiers.ecrire(record);
export const deleteFollowup = (code) => dossiers.retirer(code);

// Cahier de vie : { slot, day, updatedAt, text, photoBlob, audioBlob }. Jamais exporté, jamais synchronisé.
// 11.07 (réponse 51) : une ligne par jour et par moment, « repas:2026-12-23 ». Les anciennes lignes, « repas », restent telles quelles.
export const getLifeBook = (slot) => readDecrypted('life_book', (s) => s.get(slot));
export const getAllLifeBook = () => readDecrypted('life_book', (s) => s.getAll());
// Les noms des lignes suffisent pour savoir quels jours ont une page : aucune photo n'est lue ni déchiffrée.
export const getLifeBookKeys = () => run('life_book', 'readonly', (s) => s.getAllKeys());
export const putLifeBook = (rec) => putEncrypted('life_book', rec);
export const deleteLifeBook = (slot) => removeInOrder('life_book', slot);
// Poids des photos et des voix du cahier, sans rien déchiffrer et une ligne à la fois : après un an, il y en a des centaines.
export function getLifeBookSizes() {
  return inStores(['life_book'], 'readonly', (open, guard) => {
    const sizes = { photo: [], voice: [] };
    const weigh = (value) => (idbCrypto.isEnvelope(value) ? Math.max(0, Math.floor((String(value.ciphertext || '').length * 3) / 4) - 16) : Number(value?.size) || 0);
    const names = open('life_book').getAllKeys();
    const step = (at) => {
      if (at >= names.result.length) return;
      const row = open('life_book').get(names.result[at]);
      row.onsuccess = guard(() => {
        if (row.result?.photoBlob) sizes.photo.push(weigh(row.result.photoBlob));
        if (row.result?.audioBlob) sizes.voice.push(weigh(row.result.audioBlob));
        step(at + 1);
      });
    };
    names.onsuccess = guard(() => step(0));
    return () => sizes;
  });
}

// === [DEBUT MODIF v10.5 : S9 / S12 — Suppression d'un réglage, place utilisée] ===
export const deleteSetting = (key) => run('settings', 'readwrite', (s) => s.delete(key), [key]);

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
// Lot AL (A02-06) : une fiche à la fois. Le chiffrement est lent : au moment d'écrire, la fiche est relue et seuls les fichiers encore
// en clair, et inchangés, sont remplacés. Un mot corrigé entre-temps est gardé, une carte supprimée ne revient pas.
export async function encryptSensitiveAtRest({ onProgress } = {}) {
  if (!idbCrypto.hasSubtle()) return { skipped: true };
  const done = await run('settings', 'readonly', (s) => s.get('idbEncryptionMigrated'));
  if (done === true) return { skipped: true };
  let left = 0;
  let firstError = null;
  for (const store of idbCrypto.SENSITIVE_STORES) {
    const records = await run(store, 'readonly', (s) => s.getAll());
    for (const record of records || []) {
      if (idbCrypto.needsWork(store, record)) {
        try { await encryptStoredRecord(store, record); } catch (err) {
          if (err && err.name === 'QuotaExceededError') throw err; // mémoire pleine : inutile d'insister sur les autres
          left += 1;
          firstError = firstError || err;
        }
      }
      if (typeof onProgress === 'function') onProgress();
    }
  }
  // Une fiche a refusé : les autres sont faites, et celle-ci sera reprise au prochain démarrage (le drapeau n'est pas posé).
  if (left) throw firstError;
  await run('settings', 'readwrite', (s) => s.put(true, 'idbEncryptionMigrated'), ['idbEncryptionMigrated']);
  return { migrated: true };
}

const sameFile = (a, b) => idbCrypto.isBlobLike(a) && idbCrypto.isBlobLike(b) && a.size === b.size && a.type === b.type;
async function encryptStoredRecord(store, first) {
  const id = idOf(store, first);
  let seen = first;
  for (let i = 0; i < KEY_TRIES && seen && idbCrypto.needsWork(store, seen); i += 1) {
    const key = await localFamilyKey();
    const plain = idbCrypto.sensitiveValues(store, seen).filter(idbCrypto.isBlobLike);
    const ready = [];
    for (const blob of plain) ready.push([blob, await idbCrypto.encryptBlob(blob, key, store)]);
    seen = await inStores([store, 'settings'], 'readwrite', (open, guard) => {
      let now = null;
      const current = open('settings').get(KEY);
      const stored = open(store).get(id);
      stored.onsuccess = guard(() => {
        now = stored.result || null;
        if (!now || cleanKey(current.result) !== key) return;
        // Lot AL (T05-38) : deux voix de même taille se ressemblent ; chaque fichier préparé ne sert donc qu'une fois, dans l'ordre de la fiche.
        const restants = [...ready];
        const next = idbCrypto.replaceSensitive(store, now, (value) => {
          const i = restants.findIndex(([blob]) => sameFile(blob, value));
          return i < 0 ? value : restants.splice(i, 1)[0][1];
        });
        if (next !== now) { open(store).put(next); now = next; }
      });
      return () => now;
    });
  }
}

// Lot 11 (LSec-06, LSec-34) : renouvelle la clé locale et re-chiffre tous les magasins sensibles.
// Lot AL (A02-03, A02-04) : on prépare d'abord, pour chaque fichier chiffré, le même fichier chiffré avec la nouvelle clé. Ensuite, dans
// UNE seule transaction, les fiches sont relues telles qu'elles sont à cet instant et seuls leurs fichiers sont remplacés : une carte
// corrigée, ajoutée ou supprimée pendant le travail reste comme l'adulte l'a laissée. Un fichier inconnu (ajouté entre-temps) annule tout
// et on recommence avec lui. Un fichier illisible est gardé tel quel. Rend le nombre de fichiers illisibles.
export async function rotateLocalEncryptionKey({ onProgress } = {}) {
  if (!idbCrypto.hasSubtle()) throw new Error('Ces données sont chiffrées mais ce navigateur ne peut pas les lire.');
  // Un ancien fichier qui refuse d'être chiffré ne bloque pas le renouvellement : il reste en clair et sera repris au prochain démarrage.
  await encryptSensitiveAtRest().catch((err) => { if (err && err.name === 'QuotaExceededError') throw err; });
  const newKey = idbCrypto.randomFamilyKey();
  const renewed = new Map(); // nom du paquet d'origine → paquet re-chiffré (le même s'il est illisible)
  const isLost = (name) => idbCrypto.envelopeId(renewed.get(name)) === name;
  const renew = async (store, value, keys) => {
    for (const key of keys) {
      try { return await idbCrypto.encryptBlob(await idbCrypto.decryptBlob(value, key, store), newKey, store); } catch { /* clé suivante */ }
    }
    return value;
  };
  for (let i = 0; i < KEY_TRIES; i += 1) {
    const oldKey = await localFamilyKey();
    const olderKeys = cleanKeys(await getSetting(OLD_KEYS));
    const names = new Set();
    for (const store of idbCrypto.SENSITIVE_STORES) {
      const records = await run(store, 'readonly', (s) => s.getAll());
      for (const record of records || []) {
        for (const value of idbCrypto.sensitiveValues(store, record).filter(idbCrypto.isEnvelope)) {
          const name = idbCrypto.envelopeId(value);
          names.add(name);
          if (!renewed.has(name) || isLost(name)) renewed.set(name, await renew(store, value, [oldKey, ...olderKeys]));
        }
        if (typeof onProgress === 'function') onProgress();
      }
    }
    const lost = [...names].filter(isLost).length;
    const keep = lost ? [oldKey, ...olderKeys].slice(0, 5) : null;
    if (await writeRenewedKey(oldKey, newKey, renewed, keep)) return { unreadable: lost };
  }
  throw new Error('des photos ou des voix changent en ce moment');
}

const RETRY = 'cle-a-reprendre';
function writeRenewedKey(oldKey, newKey, renewed, keep) {
  const swap = (value) => {
    if (!idbCrypto.isEnvelope(value)) return value;
    const next = renewed.get(idbCrypto.envelopeId(value));
    if (!next) throw new Error(RETRY);
    return idbCrypto.envelopeId(next) === idbCrypto.envelopeId(value) ? value : next;
  };
  return inStoresOnce([...idbCrypto.SENSITIVE_STORES, 'settings'], 'readwrite', (open, guard) => {
    const settings = open('settings');
    const current = settings.get(KEY);
    current.onsuccess = guard(() => {
      if (cleanKey(current.result) !== oldKey) throw new Error(RETRY);
      settings.put(newKey, KEY);
      if (keep) settings.put(keep, OLD_KEYS); else settings.delete(OLD_KEYS);
      for (const store of idbCrypto.SENSITIVE_STORES) {
        const ids = open(store).getAllKeys();
        // Une fiche à la fois : les gros fichiers ne sont pas tous en mémoire ensemble.
        const step = (index) => {
          if (index >= ids.result.length) return;
          const stored = open(store).get(ids.result[index]);
          stored.onsuccess = guard(() => {
            const next = idbCrypto.replaceSensitive(store, stored.result, swap);
            if (next !== stored.result) open(store).put(next);
            step(index + 1);
          });
        };
        ids.onsuccess = guard(() => step(0));
      }
    });
    return () => true;
  }).catch((err) => { if (err && err.message === RETRY) return false; throw err; });
}

// Lot AL (A02-36) : la restauration d'une sauvegarde. Tout est écrit dans une seule transaction, ou rien n'est changé.
// `lots` : { cards, visual_overrides, trials, abc_logs, ortho_logs, utterance_log, schedule_logs… : [fiches] }.
// `merges` : { settings: { clé: reçu }, schedule_config: [fiches], followups: [fiches] } ; `merge(magasin, clé, gardé, reçu)` est appelée
// dans la transaction, avec la valeur gardée à cet instant ; undefined = ne rien écrire.
export async function restoreAll(lots, merges, merge) {
  if (cardsLocked) return ifCardsOpen();
  await writesDone();
  const keyPaths = { schedule_config: 'id', followups: 'code' };
  const secret = idbCrypto.SENSITIVE_STORES.filter((store) => lots[store]?.length);
  const names = [...Object.keys(lots).filter((store) => lots[store]?.length), ...Object.keys(merges), 'settings'];
  for (let i = 0; i < KEY_TRIES; i += 1) {
    const key = secret.length ? await localFamilyKey() : '';
    const ready = { ...lots };
    for (const store of secret) {
      ready[store] = [];
      for (const record of lots[store]) ready[store].push(await idbCrypto.encryptRecord(store, record, key));
    }
    const written = await inStores(names, 'readwrite', (open, guard) => {
      let same = !secret.length;
      const current = open('settings').get(KEY);
      current.onsuccess = guard(() => {
        same = same || cleanKey(current.result) === key;
        if (!same) return;
        for (const [store, records] of Object.entries(ready)) (records || []).forEach((record) => open(store).put(record));
        const put = (store, id, incoming) => {
          const kept = open(store).get(id);
          kept.onsuccess = guard(() => {
            const next = merge(store, id, kept.result, incoming);
            if (next === undefined) return;
            if (store === 'settings') open(store).put(next, id); else open(store).put(next);
          });
        };
        for (const [id, incoming] of Object.entries(merges.settings || {})) put('settings', id, incoming);
        for (const store of Object.keys(keyPaths)) (merges[store] || []).forEach((record) => put(store, record[keyPaths[store]], record));
      });
      return () => same;
    });
    if (written) return true;
  }
  throw new Error('Le téléphone change la clé de protection. Réessayez dans un instant.');
}
