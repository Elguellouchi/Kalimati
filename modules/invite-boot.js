// invite-boot.js — aiguillage léger des liens d'invitation au démarrage.
// v10.68 (vague 6) : admin-files.js (~60 Ko avec admin-beta.js) n'est plus chargé sur le chemin
// critique. Il n'arrive que si l'adresse porte ?invite= / ?team=, ou si un code est déjà actif
// sur l'appareil (mise à jour anonyme de la météo d'usage bêta).
// Dépendances : db.js, error-log.js (chargé seulement en cas d'erreur).
// API exportée : checkInviteEntry.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (invite_boot_failed). Aucune erreur ne sort d'ici : ce fichier tourne
// pendant l'ouverture, une mémoire pleine ne doit jamais empêcher l'enfant de retrouver ses cartes (A05-06).
// Tests : tools/test-lot-al-a05.mjs.
import * as db from '../db.js';

export async function checkInviteEntry(options = {}) {
  try {
    return await openInviteEntry(options);
  } catch (error) {
    void import('./error-log.js')
      .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `invite_boot_failed:${error?.name || 'Error'}`, { module: 'modules/invite-boot.js', sev: 'warn' }))
      .catch(() => {});
    return null;
  }
}

async function openInviteEntry({ onConfigured }) {
  // Active le stockage persistant pour éviter toute purge par iOS/Android.
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }
  const params = new URLSearchParams(window.location.search);
  const hasInviteLink = Boolean(params.get('invite') || params.get('team'));
  if (!hasInviteLink) {
    const existingCode = await db.getSetting('activeInviteCode').catch(() => '');
    if (!existingCode) return null;
  }
  const { checkUrlInvite } = await import('./admin-files.js');
  return await checkUrlInvite({ onConfigured });
}
