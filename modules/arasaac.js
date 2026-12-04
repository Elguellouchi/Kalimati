// arasaac.js — Connecteur optionnel de pictogrammes ARASAAC (banque libre, licence CC BY-NC-SA, auteur Sergio Palao).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : network-policy.js, net-fetch.js.
// API exportée : searchPictograms, downloadPictogram, ARASAAC_CREDIT.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// Connecteur optionnel de pictogrammes ARASAAC (banque libre, licence CC BY-NC-SA, auteur Sergio Palao).
// Seul le mot cherché est envoyé ; l'image choisie est ensuite gardée dans le téléphone (fonctionne hors ligne).
import { requireTeamMode } from './network-policy.js';
import { fetchWithTimeout } from './net-fetch.js';

const API = 'https://api.arasaac.org/v1/pictograms/fr/search/';
const IMAGE = (id) => `https://static.arasaac.org/pictograms/${id}/${id}_500.png`;
const MAX_RESULTS = 12;

export const ARASAAC_CREDIT = 'Pictogrammes : Sergio Palao, ARASAAC (CC BY-NC-SA).';

export async function searchPictograms(word) {
  requireTeamMode('la recherche de pictogrammes ARASAAC');
  if (!navigator.onLine) throw new Error('Pas de connexion internet.');
  const query = encodeURIComponent(word.trim().toLowerCase());
  if (!query) return [];
  const response = await fetchWithTimeout(`${API}${query}`);
  if (response.status === 404) return [];
  if (!response.ok) throw new Error('ARASAAC ne répond pas. Réessayez plus tard.');
  const results = await response.json();
  return (Array.isArray(results) ? results : []).slice(0, MAX_RESULTS).map((p) => ({ id: p._id, url: IMAGE(p._id) }));
}

export async function downloadPictogram(id) {
  requireTeamMode('le téléchargement de pictogrammes ARASAAC');
  const response = await fetchWithTimeout(IMAGE(id), {}, 15000);
  if (!response.ok) throw new Error('Image introuvable.');
  return response.blob();
}
