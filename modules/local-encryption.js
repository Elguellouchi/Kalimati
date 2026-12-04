// local-encryption.js — Re-chiffre en arrière-plan les photos et voix gardées dans le téléphone, sans rien perdre.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, db.js, error-log.js.
// API exportée : localEncryptionBox.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : couvert par les e2e généraux.
// Lot 11 (L11-07) : bouton parent « Renouveler la clé de chiffrement local ».
// Re-chiffre en arrière-plan les photos et voix gardées dans le téléphone, sans rien perdre.
// Deux touchers pour confirmer : aucun risque de fausse manœuvre de l'enfant.
import { h, btn } from './util.js';
import { encryptSensitiveAtRest, rotateLocalEncryptionKey } from '../db.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Lot 11 (LSec-05) : chiffre une seule fois les photos et voix déjà gardées en clair par une
// ancienne version. Ce module est chargé au démarrage : la migration part 4 s plus tard,
// hors du chemin critique de l'écran de l'enfant.
setTimeout(() => {
  encryptSensitiveAtRest().catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'idb_encryption_migration_failed', { module: 'local-encryption.js' }));
}, 4000);

export function localEncryptionBox() {
  const status = h('p', { class: 'note', role: 'status', 'aria-live': 'polite' },
    'Les photos et les voix sont chiffrées dans ce téléphone avec une clé locale. Renouveler la clé protège les nouvelles données si l’ancienne est connue.');
  let armed = null;

  const button = btn('🔑 Renouveler la clé de chiffrement local', async () => {
    if (!armed) {
      button.textContent = 'Toucher encore pour confirmer';
      armed = setTimeout(() => { armed = null; button.textContent = '🔑 Renouveler la clé de chiffrement local'; }, 4000);
      return;
    }
    clearTimeout(armed);
    armed = null;
    button.disabled = true;
    status.textContent = 'Renouvellement de la clé en cours… Les photos et les voix sont re-chiffrées.';
    try {
      await rotateLocalEncryptionKey();
      status.textContent = 'Clé locale renouvelée. Toutes les photos et voix restent sur ce téléphone, sans perte.';
    } catch (err) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'idb_key_rotation_failed', { module: 'local-encryption.js' });
      status.textContent = `Le renouvellement n’a pas abouti : ${String(err?.message || err).slice(0, 100)}. La clé actuelle est conservée.`;
    } finally {
      button.disabled = false;
      button.textContent = '🔑 Renouveler la clé de chiffrement local';
    }
  }, 'ghost tiny');

  return h('details', { class: 'card-box' },
    h('summary', {}, '🔒 Chiffrement local (photos et voix)'),
    h('div', { class: 'stack' },
      status,
      h('p', { class: 'note' }, 'Faites-le seulement si vous pensez que la clé a pu être vue. Toutes les données restent lisibles sur ce téléphone après l’opération.'),
      h('div', { class: 'row' }, button)));
}
