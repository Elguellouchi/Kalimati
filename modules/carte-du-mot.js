// carte-du-mot.js — Lot AL : retrouve la carte d'un mot (sorti de speech.js, plafond de 800 lignes ; aucun changement de règle).
// Dépendances : word-key.js.
// API exportée : cardCatalog, setCardCatalog, findCardForTarget.
// État partagé : le catalogue des cartes, donné par app.js et strip-controller.js.
// Journal erreurs : aucun.
// Tests : tools/test-lot-s.mjs, tools/test-lot-ad.mjs (par speech.js).
import { normWord } from './word-key.js';

// v9.16 : catalogue des cartes (donné par app.js) pour retrouver la carte d'un verbe sous-entendu (« Je veux » + Pain -> Manger).
let catalogue = [];
export const cardCatalog = () => catalogue;
export function setCardCatalog(cards) { catalogue = Array.isArray(cards) ? cards : []; }

// Lot S (L S-09) : retrouve la carte CAA d'un mot cible pour utiliser sa voix enregistrée (sayCard),
// sinon la synthèse du téléphone. Aucune voix disponible : le mot reste affiché, rien ne casse.
export function findCardForTarget(targetId, word, cards = []) {
  const keys = [targetId, word].filter((v) => v !== undefined && v !== null && String(v).trim()).map(String);
  if (!keys.length) return null;
  // Lot AD : « facteur » (catalogue des jeux) retrouve aussi la carte « Facteur » (majuscule, accents).
  const wordKey = word !== undefined && word !== null ? normWord(word) : '';
  const pools = [Array.isArray(cards) ? cards : [], catalogue];
  for (const pool of pools) {
    const found = pool.find((c) => c && (keys.includes(String(c.id || '')) || keys.includes(String(c.vkey || '')) || keys.includes(String(c.fr || ''))));
    if (found) return found;
  }
  if (wordKey.length >= 2) {
    for (const pool of pools) {
      const found = pool.find((c) => c && c.fr && normWord(c.fr) === wordKey);
      if (found) return found;
    }
  }
  return null;
}
