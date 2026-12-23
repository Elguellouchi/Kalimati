// Fichier : modules/relay-erase.js
// Rôle : quitter le relais serveur d’un seul geste de l’adulte (deux touchers) et revenir au
//        Socle clinique. Quand le Mode équipe est actif et qu’Internet répond, la copie
//        chiffrée du serveur est effacée AVANT d’oublier la clé familiale sur ce téléphone.
//        Sans Internet (ou hors Mode équipe), seule la copie locale est oubliée, et l’écran
//        le dit exactement. Les cartes, les essais, les photos et les voix restent toujours.
// Dépendances : ../db.js, ./network-policy.js, ./error-log.js.
// API exportée : RELAY_ARM_WINDOW_MS, RELAY_OFFLINE_REMINDER, RELAY_SETTING_KEYS, relayResetPatch,
//        relayEraseConfirmation, eraseOutcomeMessage, eraseServerRelay.
// État partagé : aucun (l’écran garde seulement l’heure d’armement, en mémoire).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (échec serveur, échec d’effacement ou de retour au mode strict).
// Tests : tools/test-lot-n5.mjs, tools/test-lot-al-a04.mjs, tools/e2e/lot-n5.spec.mjs.
//
// Règles tenues ici :
// - aucune requête réseau dans ce fichier : la suppression serveur est reçue en fonction
//   (deleteServerCopy), injectée par l’écran Réseau. Un test vérifie l’ordre réel.
// - si la suppression serveur échoue, rien n’est oublié localement : la clé familiale reste
//   sur le téléphone, pour pouvoir réessayer. On ne prétend jamais que tout est effacé.
// - sans Internet, l’oubli local se fait et l’écran affiche la phrase exacte RELAY_OFFLINE_REMINDER.
// - aucune donnée de l’enfant n’est lue ni écrite : seuls des réglages de relais sont touchés.
// - la clé familiale est oubliée (mise à vide). Une clé neuve, sans rapport avec l’ancienne,
//   peut être créée plus tard par getCloudSyncConfig() : l’ancien salon devient illisible ici.
// - Lot AL (A04-05) : avant cet oubli, avantOubli (sync-oubli.js) garde le numéro du salon et son jeton, jamais la clé. Ainsi
//   « Effacez-la depuis Synchronisation » est possible plus tard. Si cette note ne peut pas être écrite, rien n’est oublié.
// - Lot AL (A04-32) : « la copie sur le serveur reste » n’est dit que si un envoi a vraiment eu lieu.

import * as db from '../db.js';
import { NETWORK_MODE_CLINIC, NETWORK_MODE_KEY, NETWORK_MODE_TEAM } from './network-policy.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Deuxième toucher accepté pendant 8 secondes après le premier. Passé ce délai, il faut réarmer :
// un toucher isolé ne peut donc jamais effacer quoi que ce soit.
export const RELAY_ARM_WINDOW_MS = 8000;

// Phrase exacte demandée par Aziz quand la copie serveur ne peut pas être effacée (pas d’Internet).
export const RELAY_OFFLINE_REMINDER = 'La copie sur le serveur reste. Effacez-la depuis Synchronisation dès que vous avez internet.';

// Clés de réglages concernées (mêmes noms que dans cloud-sync.js et team-mode.js).
// cloud-sync.js n’exporte pas SYNC_SETTINGS_KEY : un test compare ces noms au code réel.
export const RELAY_SETTING_KEYS = Object.freeze({
  config: 'cloudSyncConfig',
  lastState: 'cloudSyncLastState',
  familyKey: 'familyAesKey',
  relayServer: 'supabaseConfig',
  networkMode: NETWORK_MODE_KEY,
});
const TRIED_KEY = 'cloudSyncTried'; // écrit juste avant chaque envoi (sync-oubli.js)
const PENDING_KEY = 'relayPendingErase'; // anciens salons encore à effacer (sync-oubli.js)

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

// Ce que l’écran dit après l’effacement, selon le vrai résultat (aucun mensonge possible).
export function eraseOutcomeMessage(report) {
  if (!report || report.server === 'not-noted') return 'Le relais n’a pas pu être effacé : réessayez dans un instant.';
  // Lot AL (A22-23) : le serveur a la copie, mais refuse ce jeton. Réessayer avec la même clé ne servirait à rien.
  if (report.server === 'failed' && /clé d’origine/.test(report.serverError || '')) {
    return 'La copie existe encore sur le serveur : utilisez la clé d’origine. Rien n’a changé sur ce téléphone.';
  }
  if (report.server === 'failed') {
    return 'La copie sur le serveur n’a pas pu être effacée. La clé familiale reste sur ce téléphone : vérifiez Internet, puis réessayez. Rien n’a changé.';
  }
  if (!report.ok) {
    return 'Relais coupé sur ce téléphone. Un réglage n’a pas pu être oublié : réessayez dans un instant.';
  }
  if (report.server === 'deleted') {
    return 'Relais effacé du serveur et de ce téléphone. Socle clinique actif : seul le compteur anonyme d’installations peut encore partir.';
  }
  if (report.server === 'empty') {
    return 'Aucune copie n’était sur le serveur. Relais oublié de ce téléphone. Socle clinique actif.';
  }
  if (report.server === 'offline' || report.server === 'not-team') {
    return RELAY_OFFLINE_REMINDER;
  }
  if (report.server === 'none') {
    return 'Aucun relais n’était gardé sur ce téléphone. Rien n’a été envoyé pour le relais.';
  }
  return 'Relais effacé de ce téléphone. Socle clinique actif : seul le compteur anonyme d’installations peut encore partir.';
}

// Efface le relais, dans cet ordre :
//   1. lit l’état réel (lecture seule) ;
//   2. si Mode équipe + Internet + clé présente : efface la copie serveur d’abord ;
//   3. si le serveur échoue : s’arrête là, clé locale conservée, rien de caché ;
//   4. sinon : retour au Socle clinique, puis réglages de relais remis à vide.
// L’ordre 4 compte : applyStrictClinicalMode() peut réécrire la configuration (il repasse la
// synchro automatique à l’arrêt), donc l’effacement des réglages vient après lui.
export async function eraseServerRelay({
  store = db,
  applyStrictClinicalMode = null,
  deleteServerCopy = null,
  avantOubli = null,
  teamMode = null,
  online = null,
  trial = false,
  now = Date.now(),
} = {}) {
  const [config, lastState, savedKey, storedMode, tried, pending] = await Promise.all([
    store.getSetting(RELAY_SETTING_KEYS.config),
    store.getSetting(RELAY_SETTING_KEYS.lastState),
    store.getSetting(RELAY_SETTING_KEYS.familyKey),
    store.getSetting(RELAY_SETTING_KEYS.networkMode),
    store.getSetting(TRIED_KEY),
    store.getSetting(PENDING_KEY),
  ]);
  const familyKey = String((config && config.familyKey) || savedKey || '').trim();
  const room = lastState && typeof lastState === 'object' ? String(lastState.roomHash || '') : '';
  const enAttente = Array.isArray(pending) && pending.length > 0;
  const dejaEnvoye = Boolean(enAttente || (tried && tried.salon) || (lastState && !lastState.copieEffacee && (room || lastState.lastSyncAt)));
  const team = teamMode === null ? storedMode === NETWORK_MODE_TEAM : Boolean(teamMode);
  const connected = online === null
    ? (typeof navigator === 'undefined' || navigator.onLine !== false)
    : Boolean(online);

  // ---------- 1. La copie serveur d’abord, quand elle est joignable ----------
  let server;
  let serverError = '';
  if (!dejaEnvoye) {
    server = 'none';
  } else if (trial) {
    // Version d’essai : aucune synchro n’a jamais eu lieu depuis ce téléphone.
    server = 'trial';
  } else if (!team) {
    server = 'not-team';
  } else if (!connected) {
    server = 'offline';
  } else if (typeof deleteServerCopy !== 'function') {
    // Aucun moyen de joindre le serveur ici : on ne prétend rien.
    server = 'unavailable';
  } else if (!familyKey && !enAttente) {
    // Pas de clé : ne jamais en générer une pour « effacer » un salon qui n’existe pas.
    server = 'none';
  } else {
    try {
      const removed = await deleteServerCopy({ familyKey });
      server = removed === false ? 'empty' : 'deleted';
    } catch (error) {
      server = 'failed';
      serverError = String((error && error.message) || error).slice(0, 120);
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `relay_server_delete_failed:${String(error && error.name || 'error')}`, { module: 'modules/relay-erase.js', sev: 'error' });
      // Rien n’est oublié localement : la clé reste pour réessayer, et l’écran le dira.
      return {
        ok: false,
        localErased: false,
        server,
        serverError,
        cleared: [],
        failed: [],
        networkMode: storedMode === NETWORK_MODE_TEAM ? NETWORK_MODE_TEAM : NETWORK_MODE_CLINIC,
        strictMode: 'skipped',
        at: now,
      };
    }
  }

  // ---------- 2. Ce qu’il faut pour effacer plus tard est noté avant d’oublier la clé ----------
  if (typeof avantOubli === 'function' && familyKey) {
    try { await avantOubli(); } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `relay_forget_note_failed:${String(error && error.name || 'error')}`, { module: 'modules/relay-erase.js', sev: 'error' });
      return { ok: false, localErased: false, server: 'not-noted', serverError, cleared: [], failed: [], networkMode: storedMode === NETWORK_MODE_TEAM ? NETWORK_MODE_TEAM : NETWORK_MODE_CLINIC, strictMode: 'skipped', at: now };
    }
  }

  // ---------- 3. Puis seulement l’oubli local ----------
  let strictMode = 'skipped';
  if (typeof applyStrictClinicalMode === 'function') {
    try {
      strictMode = (await applyStrictClinicalMode()) === false ? 'failed' : 'applied'; // faux : un choix n’a pas pu être gardé
    } catch (error) {
      strictMode = 'failed';
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `relay_strict_mode_failed:${String(error && error.name || 'error')}`, { module: 'modules/relay-erase.js', sev: 'error' });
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
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `relay_erase_failed:${key}:${String(error && error.name || 'error')}`, { module: 'modules/relay-erase.js', sev: 'error' });
    }
  }

  return {
    ok: failed.length === 0,
    localErased: true,
    server,
    serverError,
    cleared,
    failed,
    networkMode: NETWORK_MODE_CLINIC,
    strictMode,
    at: now,
  };
}
