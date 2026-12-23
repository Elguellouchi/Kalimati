// lexique-init.js — initialise au démarrage les réglages du lexique (relecture obligatoire, teinte des émojis, chiffres locaux).
// v10.62 : en-tête de documentation ajouté.
// v10.68 : réglages lus et écrits en une seule transaction IndexedDB (délai d'ouverture à froid).
// Dépendances : ./languages.js, ./error-log.js.
// API exportée : initLexiqueSettings.
// État partagé : aucun (réglages lus/écrits dans db : onlyReviewed, emojiSkinTone, lexiqueV1Initialized, localNumbers).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (lexique_settings_read_failed, lexique_settings_write_failed).
// Tests : tools/test-lexique.mjs, tools/test-lot-al-a06.mjs, tools/test-i18n-numbers.mjs, tools/e2e/lot3-lexique.spec.mjs.

import { setLocalNumbers } from './languages.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const LOCAL_MARKER = 'kalimati-lexique-v1-seen';
const INSTALLATION_SETTINGS = ['lang', 'cols', 'darijaScript', 'profile', 'layoutFingerprint', 'levels'];
const EMOJI_TONES = ['default', '1', '2', '3', '4', '5'];

function exists(value) {
  return value !== undefined && value !== null;
}

function hasRawChildren(rawChildren) {
  if (Array.isArray(rawChildren)) return rawChildren.length > 0;
  if (typeof rawChildren !== 'string' || !rawChildren.trim()) return false;
  try {
    const parsed = JSON.parse(rawChildren);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return true;
  }
}

// v10.68 : les réglages lus ensemble au démarrage. Une seule transaction remplace jusqu'à
// onze lectures séparées (mesuré comme un coût visible sur iPhone).
const READ_KEYS = ['onlyReviewed', 'emojiSkinTone', 'lexiqueV1Initialized', 'seeded', ...INSTALLATION_SETTINGS, 'localNumbers'];

async function readSettings(db) {
  if (typeof db.getSettings === 'function') {
    const values = await db.getSettings(READ_KEYS);
    return Object.fromEntries(READ_KEYS.map((key, i) => [key, values[i]]));
  }
  const values = {};
  for (const key of READ_KEYS) values[key] = await db.getSetting(key);
  return values;
}

async function writeSettings(db, values) {
  if (typeof db.setSettings === 'function') {
    await db.setSettings(values);
    return;
  }
  for (const [key, value] of Object.entries(values)) await db.setSetting(key, value);
}

export async function initLexiqueSettings({ db, localStorage: storage, rawChildren = null } = {}) {
  let onlyReviewed;
  let emojiSkinTone = 'default';
  let localNumbers = false;
  let stored = null;
  let lu = false; // toutes les lectures ont réussi
  try {
    stored = await readSettings(db);
    const storedOnlyReviewed = stored.onlyReviewed;
    const storedEmojiSkinTone = stored.emojiSkinTone;
    if (EMOJI_TONES.includes(storedEmojiSkinTone)) emojiSkinTone = storedEmojiSkinTone;
    localNumbers = stored.localNumbers === true;
    if (typeof storedOnlyReviewed === 'boolean') {
      onlyReviewed = storedOnlyReviewed;
    } else {
      let installed = exists(stored.lexiqueV1Initialized);
      if (!installed) {
        const cards = typeof db.getAllCards === 'function' ? await db.getAllCards() : [];
        installed = cards.length > 0;
      }
      if (!installed) installed = exists(stored.seeded);
      if (!installed) installed = INSTALLATION_SETTINGS.some((key) => exists(stored[key]));
      if (!installed) installed = hasRawChildren(rawChildren);
      if (!installed) installed = storage.getItem(LOCAL_MARKER) !== null;
      onlyReviewed = !installed;
    }
    lu = true;
  } catch {
    onlyReviewed = false;
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'lexique_settings_read_failed', { module: 'modules/lexique-init.js', sev: 'warn' });
  }

  try {
    // v10.69 : une ouverture ordinaire n'écrit plus ces trois clés si elles sont déjà justes.
    // Sur iPhone, cette écriture inutile ajoutait une transaction avant le premier écran.
    const unchanged = lu
      && stored.lexiqueV1Initialized === true
      && stored.emojiSkinTone === emojiSkinTone
      && stored.onlyReviewed === onlyReviewed;
    // Lot AL (A06-24) : sur iPhone, la base « endormie » peut refuser une lecture. Sans lecture sûre, rien n'est écrit : avant, la teinte des
    // emojis et le réglage de relecture choisis par la famille étaient remplacés pour toujours. Le prochain démarrage relira.
    if (lu && !unchanged) await writeSettings(db, { lexiqueV1Initialized: true, emojiSkinTone, onlyReviewed });
    if (lu) storage.setItem(LOCAL_MARKER, '1');
    // v10.61 (Lot 12, LI18n-11) : chiffres occidentaux sauf demande explicite du parent.
    setLocalNumbers(localNumbers);
  } catch {
    onlyReviewed = false;
    setLocalNumbers(false);
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'lexique_settings_write_failed', { module: 'modules/lexique-init.js', sev: 'warn' });
  }
  return { onlyReviewed, emojiSkinTone };
}
