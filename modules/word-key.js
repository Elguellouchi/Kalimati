// word-key.js — Lot AD : clé de recherche d'un mot français (minuscules, sans accent, apostrophe droite).
// Dépendances : aucune.
// API exportée : normWord.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ad.mjs.
export const normWord = (text) => String(text === undefined || text === null ? '' : text)
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
