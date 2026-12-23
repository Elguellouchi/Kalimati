// Lot 1 (L1-01) : demander au téléphone de ne pas effacer tout seul les cartes de l'enfant.
// Certains systèmes (iPhone, Android) vident la mémoire d'un site peu utilisé quand le téléphone manque de place.
// La fonction persist() du navigateur demande à garder ce stockage. Rien ne part sur internet.
// storage-persist.js — demande au téléphone de garder le stockage de l'appli et retient la réponse du parent.
// v10.62 : l'échec d'écriture du drapeau est journalisé (STORAGE_QUOTA).
// Dépendances : ../db.js, ./error-log.js, ./util.js.
// API exportée : STORAGE_PERSISTED_KEY, requestPersistentStorage, getStoragePersistedStatus.
// État partagé : aucun.
// Journal erreurs : STORAGE_QUOTA.
// Tests : tools/test-storage-persist.mjs.
import * as db from '../db.js';
import { logDiagnostic, LOG_TYPES } from './error-log.js';
import { dayKey } from './util.js';

export const STORAGE_PERSISTED_KEY = 'storagePersisted';
const ASKED_DAY_KEY = 'storageAskedDay';

// Les 3 états possibles du réglage : true (protégé), false (refusé ou non accordé), 'unsupported' (API absente).
const storageApi = () => (typeof navigator !== 'undefined' && navigator.storage ? navigator.storage : null);

async function remember(value) {
  try {
    await db.setSetting(STORAGE_PERSISTED_KEY, value);
  } catch {
    // Le réglage n'a pas pu être écrit (mémoire bloquée) : l'affichage reste possible avec la valeur en main.
    logDiagnostic(LOG_TYPES.STORAGE_QUOTA, 'storage_flag_save_failed', { module: 'storage-persist.js', sev: 'warn' });
  }
}

// `auto` : demande faite toute seule au déverrouillage. Lot AL (A02-22) : un premier refus n'est plus définitif, car Android accepte souvent
// plus tard, une fois l'application installée. On redemande donc, au plus une fois par jour, tant que la réponse n'est pas oui.
export async function requestPersistentStorage({ auto = false } = {}) {
  if (auto) {
    const [saved, askedDay] = await db.getSettings([STORAGE_PERSISTED_KEY, ASKED_DAY_KEY]);
    if (saved === true || askedDay === dayKey()) return saved;
    await db.setSetting(ASKED_DAY_KEY, dayKey());
  }
  const storage = storageApi();
  if (!storage || typeof storage.persist !== 'function') {
    await remember('unsupported');
    return 'unsupported';
  }
  try {
    const granted = await storage.persist();
    const status = granted === true;
    await remember(status);
    return status;
  } catch {
    logDiagnostic(LOG_TYPES.STORAGE_QUOTA, 'persist_request_failed', { module: 'storage-persist.js', sev: 'warn' });
    await remember(false);
    return false;
  }
}

export async function getStoragePersistedStatus() {
  let saved;
  try {
    saved = await db.getSetting(STORAGE_PERSISTED_KEY);
  } catch {
    saved = undefined;
  }
  if (saved === true) return true;
  const storage = storageApi();
  if (storage && typeof storage.persisted === 'function') {
    try {
      // Lot AL (A02-22) : un ancien « non » est vérifié à nouveau, il est peut-être devenu « oui ».
      const status = (await storage.persisted()) === true;
      if (status !== saved) await remember(status);
      return status;
    } catch {
      logDiagnostic(LOG_TYPES.STORAGE_QUOTA, 'persisted_check_failed', { module: 'storage-persist.js', sev: 'warn' });
    }
  }
  return saved ?? null; // null : pas encore déterminé : l'écran Progrès proposera de vérifier.
}
