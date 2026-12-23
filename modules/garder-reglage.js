// garder-reglage.js — Lot AL (A09-62) : écrire un réglage et savoir s'il est vraiment gardé.
// Avant, l'adulte voyait la case cochée même quand la mémoire du téléphone refusait : le réglage revenait en arrière
// au démarrage suivant, sans message.
// Dépendances : ../db.js, error-log.js.
// API exportée : garderReglage, PAS_ENREGISTRE.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (setting_save_failed, avec le nom du réglage seulement).
// Tests : tools/test-lot-al-a09.mjs.
import * as db from '../db.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export const PAS_ENREGISTRE = 'Pas enregistré. Réessayez.';

// changer : la valeur à écrire, ou une fonction (ancienne valeur) => nouvelle valeur (voir db.updateSetting).
// note : l'élément où prévenir l'adulte. Rend vrai si le réglage est gardé.
export async function garderReglage(cle, changer, { note = null, module = 'modules/garder-reglage.js' } = {}) {
  try {
    await db.updateSetting(cle, typeof changer === 'function' ? changer : () => changer);
    if (note && note.textContent === PAS_ENREGISTRE) note.textContent = '';
    return true;
  } catch (error) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `setting_save_failed:${cle}:${error?.name || 'error'}`, { module, sev: 'warn' });
    if (note) note.textContent = PAS_ENREGISTRE;
    return false;
  }
}
