// word-key.js — Lot AD : clé de recherche d'un mot français (minuscules, sans accent, apostrophe droite).
// Dépendances : aucune.
// API exportée : normWord.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ad.mjs, tools/test-lot-al-a01.mjs.
// Lot AL (A06-22, A09-58) : « oeuf », « coeur », « oeil » tapés sans la lettre œ donnent la même clé que « œuf », « cœur », « œil » (les clés de
// game-words-dr.js gardent œ), et toutes les apostrophes des claviers valent l'apostrophe droite.
export const normWord = (text) => String(text === undefined || text === null ? '' : text)
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/oeu/g, 'œu').replace(/oeil/g, 'œil').replace(/[’‘ʼ`']/g, "'").replace(/\s+/g, ' ').trim();
