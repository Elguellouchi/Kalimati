// enregistrer.js — Lot AL (A20-24) : dire la vérité quand le téléphone refuse d'enregistrer un réglage.
// Avant : la case changeait, rien ne s'affichait, et le réglage était revenu en arrière à l'ouverture suivante.
// Dépendances : error-log.js.
// API exportée : NON_ENREGISTRE, enregistrer.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, un code court, sans la valeur du réglage.
// Tests : tools/test-lot-al-a20.mjs.
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export const NON_ENREGISTRE = 'Non enregistré : la mémoire du téléphone a refusé. Réessayez.';

// Attend l'écriture, puis dit ce qui s'est vraiment passé. Rend true si c'est écrit.
//   ecrire  : fonction qui écrit ; une erreur ou false (KalimatiStorage.setItem) = refusé ;
//   note    : l'endroit où le parent lit le résultat ; ok : ce qui s'affiche quand c'est écrit ;
//   annuler : remet l'écran comme avant quand c'est refusé.
export async function enregistrer(ecrire, { note = null, ok = '', annuler = null, code = 'setting', module = 'modules/enregistrer.js' } = {}) {
  let ecrit;
  try { ecrit = (await ecrire()) !== false; } catch { ecrit = false; }
  if (ecrit) {
    if (note && ok) note.textContent = ok;
    return true;
  }
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}_save_failed`, { module, sev: 'warn' });
  if (annuler) annuler();
  if (note) note.textContent = NON_ENREGISTRE;
  return false;
}
