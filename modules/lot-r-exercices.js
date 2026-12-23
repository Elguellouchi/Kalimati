// lot-r-exercices.js — Règles pures du Lot R pour les lettres (L R-25) et le modèle G.1 (L R-26).
// Sans DOM, sans base, sans réseau.
// API exportée : LETTER_ORDER, letterPoolForLevel, g1ModelDelayMs.

// Ordre fixe des lettres : d'abord celles qui se lisent et s'écrivent facilement, puis les confusables.
export const LETTER_ORDER = ['a', 'm', 's', 'i', 'r', 'o', 'l', 'u', 'f', 'n', 'v', 'b', 'p', 'd', 't', 'e', 'c', 'g', 'h', 'j', 'k', 'q', 'w', 'x', 'y', 'z'];

// Révision douce : chaque nouveau palier reprend toutes les lettres déjà vues dans l'ordre fixe.
export function letterPoolForLevel(level) {
  const l = Math.max(1, Math.round(Number(level) || 1));
  if (l <= 50) return LETTER_ORDER.slice(0, 5); // a, m, s, i, r
  if (l <= 150) return LETTER_ORDER.slice(0, 8); // + o, l, u
  if (l <= 300) return LETTER_ORDER.slice(0, 11); // + f, n, v
  if (l <= 500) return LETTER_ORDER.slice(0, 15); // + b, p, d, t
  return LETTER_ORDER.slice();
}

// Règle L R-26 : délai avant de DIRE le mot modèle de G.1 (jamais avant de montrer l'image), selon le nombre de
// présentations du mot : 1re et 2e : immédiat (0) ; 3e : 2 s ; 4e : 4 s ; 5e et plus : sablier de 5 s.
// Lot AL (A10-22) : aucun jeu ne s'en sert aujourd'hui. Dire le mot tout de suite donnerait la réponse avant que
// l'enfant nomme l'image : c'est à Aziz de décider si la voix modèle doit être branchée.
export function g1ModelDelayMs(presentations) {
  const p = Math.max(0, Math.round(Number(presentations) || 0));
  if (p < 2) return 0;
  if (p === 2) return 2000;
  if (p === 3) return 4000;
  return 5000;
}
