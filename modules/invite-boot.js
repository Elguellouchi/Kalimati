// invite-boot.js — aiguillage léger des liens d'invitation au démarrage.
// v10.68 (vague 6) : admin-files.js (~60 Ko avec admin-beta.js) n'est plus chargé sur le chemin
// critique. Il n'arrive que si l'adresse porte ?invite= / ?team=, ou si un code est déjà actif
// sur l'appareil (mise à jour anonyme de la météo d'usage bêta).
// Dépendances : db.js.
// API exportée : checkInviteEntry.
// État partagé : aucun.
// Journal erreurs : aucun (les erreurs de stockage sont ignorées comme avant).
import * as db from '../db.js';

export async function checkInviteEntry({ onConfigured } = {}) {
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
  return checkUrlInvite({ onConfigured });
}
