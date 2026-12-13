// Fichier : modules/relay-erase.js
// Rôle : quitter le relais serveur d’un seul geste de l’adulte (deux touchers), sans réseau,
//        et revenir au Socle clinique. La clé familiale, le salon et le dernier envoi sont
//        oubliés sur CE téléphone ; les cartes, les essais, les photos et les voix restent.
// Dépendances : ../db.js, ./network-policy.js, ./error-log.js.
// API exportée : RELAY_ARM_WINDOW_MS, RELAY_SETTING_KEYS, relayResetPatch, relayEraseConfirmation,
//        eraseServerRelay, relayStillConfigured.
// État partagé : aucun (l’écran garde seulement l’heure d’armement, en mémoire).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (échec d’effacement ou de retour au mode strict).
// Tests : tools/test-lot-n5.mjs, tools/e2e/lot-n5.spec.mjs.
//
// Règles tenues ici :
// - aucun appel réseau : effacer un réglage local ne demande rien à personne. La copie déjà
//   déposée sur le serveur se supprime depuis « Synchronisation », avant de quitter l’équipe.
// - aucune donnée de l’enfant n’est lue ni écrite : seuls des réglages de relais sont touchés.
// - la clé familiale est oubliée (mise à vide). Une clé neuve, sans rapport avec l’ancienne,
//   peut être créée plus tard par getCloudSyncConfig() : l’ancien salon devient illisible ici.

import * as db from '../db.js';
import { NETWORK_MODE_CLINIC, NETWORK_MODE_KEY } from './network-policy.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Deuxième toucher accepté pendant 8 secondes après le premier. Passé ce délai, il faut réarmer :
// un toucher isolé ne peut donc jamais effacer quoi que ce soit.
export const RELAY_ARM_WINDOW_MS = 8000;

// Clés de réglages concernées (mêmes noms que dans cloud-sync.js et team-mode.js).
// cloud-sync.js n’exporte pas SYNC_SETTINGS_KEY : un test compare ces noms au code réel.
export const RELAY_SETTING_KEYS = Object.freeze({
  config: 'cloudSyncConfig',
  lastState: 'cloudSyncLastState',
  familyKey: 'familyAesKey',
  relayServer: 'supabaseConfig',
  networkMode: NETWORK_MODE_KEY,
});

// Ce qui est écrit à la place : des valeurs vides, jamais une suppression de base.
// Écrire des valeurs neutres évite de dépendre d’un « delete » et laisse le schéma intact.
export function relayResetPatch() {
  return {
    [RELAY_SETTING_KEYS.config]: {
      supabaseUrl: '',
      supabaseAnonKey: '',
      familyKey: '',
      autoSyncWifi: false,
      includeMedia: false,
    },
    [RELAY_SETTING_KEYS.lastState]: null,
    [RELAY_SETTING_KEYS.familyKey]: '',
    [RELAY_SETTING_KEYS.relayServer]: null,
    [RELAY_SETTING_KEYS.networkMode]: NETWORK_MODE_CLINIC,
  };
}

// Machine à deux temps, pure et testable : le premier toucher arme, le second efface.
// - renvoie { confirm: false, armedAt } pour le premier toucher (ou un toucher trop tardif) ;
// - renvoie { confirm: true, armedAt: 0 } pour le second toucher, dans la fenêtre courte.
export function relayEraseConfirmation(state = {}, { now = Date.now(), windowMs = RELAY_ARM_WINDOW_MS } = {}) {
  const armedAt = Number(state && state.armedAt) || 0;
  const fenetre = Number(windowMs) > 0 ? Number(windowMs) : RELAY_ARM_WINDOW_MS;
  // Une horloge qui recule (téléphone remis à l’heure) ne vaut pas une confirmation.
  const encoreArme = armedAt > 0 && now >= armedAt && now - armedAt <= fenetre;
  return encoreArme
    ? { confirm: true, armedAt: 0 }
    : { confirm: false, armedAt: now };
}

// Vrai si une configuration de relais est encore gardée dans le téléphone.
// Lecture seule, sans générer de clé (contrairement à getCloudSyncConfig).
export async function relayStillConfigured(store = db) {
  try {
    const [config, lastState, key] = await Promise.all([
      store.getSetting(RELAY_SETTING_KEYS.config),
      store.getSetting(RELAY_SETTING_KEYS.lastState),
      store.getSetting(RELAY_SETTING_KEYS.familyKey),
    ]);
    const configKey = String(config && config.familyKey || '').trim();
    const room = lastState && typeof lastState === 'object' ? String(lastState.roomHash || '') : '';
    return Boolean(configKey || room || String(key || '').trim());
  } catch (error) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'relay_state_read_failed', {
      module: 'modules/relay-erase.js',
      detail: String(error && error.name || 'error'),
      sev: 'warn',
    });
    return false;
  }
}

// Efface le relais : retour au Socle clinique, puis réglages de relais remis à vide.
// L’ordre compte : applyStrictClinicalMode() peut réécrire la configuration (il repasse la
// synchro automatique à l’arrêt), donc l’effacement vient après lui.
export async function eraseServerRelay({ store = db, applyStrictClinicalMode = null, now = Date.now() } = {}) {
  let strictMode = 'skipped';
  if (typeof applyStrictClinicalMode === 'function') {
    try {
      await applyStrictClinicalMode();
      strictMode = 'applied';
    } catch (error) {
      strictMode = 'failed';
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'relay_strict_mode_failed', {
        module: 'modules/relay-erase.js',
        detail: String(error && error.name || 'error'),
        sev: 'error',
      });
    }
  }

  const patch = relayResetPatch();
  const cleared = [];
  const failed = [];
  // Un réglage qui échoue ne doit pas empêcher les autres : on continue, puis on le dit.
  for (const key of Object.keys(patch)) {
    try {
      await store.setSetting(key, patch[key]);
      cleared.push(key);
    } catch (error) {
      failed.push(key);
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'relay_erase_failed', {
        module: 'modules/relay-erase.js',
        detail: `${key}:${String(error && error.name || 'error')}`.slice(0, 80),
        sev: 'error',
      });
    }
  }

  return {
    ok: failed.length === 0,
    cleared,
    failed,
    networkMode: NETWORK_MODE_CLINIC,
    strictMode,
    at: now,
  };
}
