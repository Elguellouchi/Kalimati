// local-encryption.js — Re-chiffre en arrière-plan les photos et voix gardées dans le téléphone, sans rien perdre.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, db.js, error-log.js.
// API exportée : localEncryptionBox, encryptOldMedia.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : couvert par les e2e généraux.
// Lot 11 (L11-07) : bouton parent « Renouveler la clé de chiffrement local ».
// Re-chiffre en arrière-plan les photos et voix gardées dans le téléphone, sans rien perdre.
// Deux touchers pour confirmer : aucun risque de fausse manœuvre de l'enfant.
import { h, btn } from './util.js';
import { encryptSensitiveAtRest, rotateLocalEncryptionKey, unreadableCount } from '../db.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Lot 11 (LSec-05) : chiffre une seule fois les photos et voix déjà gardées en clair par une ancienne version.
// Lot AL (A02-23) : appelée par backup-ui.js, 4 s après l'ouverture. Avant, elle partait seulement si un adulte ouvrait « Progrès ».
let started = false;
export function encryptOldMedia() {
  if (started) return Promise.resolve(null);
  started = true;
  return encryptSensitiveAtRest().catch(() => {
    started = false;
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'idb_encryption_migration_failed', { module: 'local-encryption.js' });
    return null;
  });
}

const lostNote = (n) => (n ? ` Fichiers illisibles, gardés tels quels : ${n}.` : '');

export function localEncryptionBox() {
  // Lot AL (A02-24) : la phrase dit exactement ce qui est chiffré. Avant, elle disait « les photos et les voix », sans exception.
  const status = h('p', { class: 'note', role: 'status', 'aria-live': 'polite' },
    'Chiffrés dans ce téléphone avec une clé locale : photos, voix et vidéos des cartes, photos partagées, enregistrements et cahier de vie.');
  const plain = h('p', { class: 'note' },
    'Pas chiffrés : photos des scènes, vidéos modèles, vidéo du mot de la semaine, voix des histoires et des routines, voix amazighes. Un code sur le téléphone les protège.');
  let armed = null;

  let armedAt = 0;
  const button = btn('🔑 Renouveler la clé de chiffrement local', async () => {
    if (armed && Date.now() - armedAt < 600) return; // un double toucher involontaire ne confirme pas
    if (!armed) {
      armedAt = Date.now();
      button.textContent = 'Toucher encore pour confirmer';
      armed = setTimeout(() => { armed = null; button.textContent = '🔑 Renouveler la clé de chiffrement local'; }, 4000);
      return;
    }
    clearTimeout(armed);
    armed = null;
    button.disabled = true;
    status.textContent = 'Renouvellement de la clé en cours… Les photos et les voix sont re-chiffrées.';
    try {
      const { unreadable } = await rotateLocalEncryptionKey();
      status.textContent = 'Clé locale renouvelée. Toutes les photos et voix restent sur ce téléphone, sans perte.';
      lost.textContent = lostNote(unreadable);
    } catch (err) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'idb_key_rotation_failed', { module: 'local-encryption.js' });
      status.textContent = `Le renouvellement n’a pas abouti : ${String(err?.message || err).slice(0, 100)}. La clé actuelle est conservée.`;
    } finally {
      button.disabled = false;
      button.textContent = '🔑 Renouveler la clé de chiffrement local';
    }
  }, 'ghost tiny');

  const lost = h('p', { class: 'note' }, lostNote(unreadableCount()));
  return h('details', { class: 'card-box' },
    h('summary', {}, '🔒 Chiffrement local (photos et voix)'),
    h('div', { class: 'stack' },
      status, plain, lost,
      h('p', { class: 'note' }, 'Renouveler la clé protège les nouvelles données si l’ancienne est connue.'),
      h('p', { class: 'note' }, 'Faites-le seulement si vous pensez que la clé a pu être vue. Toutes les données restent lisibles sur ce téléphone après l’opération.'),
      h('div', { class: 'row' }, button)));
}
