// arasaac.js — Connecteur optionnel de pictogrammes ARASAAC (banque libre, licence CC BY-NC-SA, auteur Sergio Palao).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : network-policy.js, net-fetch.js.
// API exportée : searchPictograms, downloadPictogram, ARASAAC_CREDIT.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (arasaac_unreachable), sans le mot cherché.
// Tests : couvert par les e2e généraux.
// Connecteur optionnel de pictogrammes ARASAAC (banque libre, licence CC BY-NC-SA, auteur Sergio Palao).
// Seul le mot cherché est envoyé ; l'image choisie est ensuite gardée dans le téléphone (fonctionne hors ligne).
import { requireTeamMode } from './network-policy.js';
import { fetchWithTimeout } from './net-fetch.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const API = 'https://api.arasaac.org/v1/pictograms/fr/search/';
const IMAGE = (id) => `https://static.arasaac.org/pictograms/${id}/${id}_500.png`;
const MAX_RESULTS = 12;

export const ARASAAC_CREDIT = 'Pictogrammes : Sergio Palao, ARASAAC (CC BY-NC-SA).';

// Lot AL (A06-40) : une panne du réseau donnait au parent un message technique en anglais (« Failed to fetch »).
const PANNE = 'ARASAAC ne répond pas. Réessayez plus tard.';
async function lire(action) {
  try { return await action(); } catch (error) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `arasaac_unreachable:${error?.name || 'error'}`, { module: 'modules/arasaac.js', sev: 'warn' });
    throw new Error(PANNE, { cause: error });
  }
}

export async function searchPictograms(word) {
  requireTeamMode('la recherche de pictogrammes ARASAAC');
  if (!navigator.onLine) throw new Error('Pas de connexion internet.');
  const query = encodeURIComponent(word.trim().toLowerCase());
  if (!query) return [];
  const response = await lire(() => fetchWithTimeout(`${API}${query}`));
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(PANNE);
  const results = await lire(() => response.json());
  return (Array.isArray(results) ? results : []).slice(0, MAX_RESULTS).map((p) => ({ id: p._id, url: IMAGE(p._id) }));
}

export async function downloadPictogram(id) {
  requireTeamMode('le téléchargement de pictogrammes ARASAAC');
  const response = await lire(() => fetchWithTimeout(IMAGE(id), {}, 15000));
  if (!response.ok) throw new Error('Image introuvable.');
  return lire(() => response.blob());
}
