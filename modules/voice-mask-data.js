// voice-mask-data.js — Le masque ouvre la bouche et grandit quand l'enfant fait du bruit avec sa voix.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : aucune.
// API exportée : smoothMouth, compterParole, countBursts, MASKS, maskPose.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// v10.39 (pépite « Masques animés par la voix ») : logique sans écran, testable.
// Le masque ouvre la bouche et grandit quand l'enfant fait du bruit avec sa voix.

// feminin : « la grenouille t'écoute », « le lion t'écoute » (A03-26).
export const MASKS = [
  { id: 'lion', emoji: '🦁', name: 'Lion' },
  { id: 'chat', emoji: '🐱', name: 'Chat' },
  { id: 'panda', emoji: '🐼', name: 'Panda' },
  { id: 'grenouille', emoji: '🐸', name: 'Grenouille', feminin: true },
  { id: 'robot', emoji: '🤖', name: 'Robot' },
  { id: 'licorne', emoji: '🦄', name: 'Licorne', feminin: true },
];

// Lissage doux : la bouche s'ouvre vite et se ferme lentement (pas de clignotement).
export function smoothMouth(previous, level, { gate = 0.06 } = {}) {
  const target = level > gate ? Math.min(1, (level - gate) / 0.5) : 0;
  const speed = target > previous ? 0.35 : 0.08;
  const next = previous + (target - previous) * speed;
  return next < 0.01 ? 0 : Math.min(1, next);
}

// Taille et ouverture de bouche pour un niveau lissé (0 à 1).
export const maskPose = (mouth) => ({ scale: 1 + mouth * 0.25, mouthHeight: Math.round(6 + mouth * 46), tilt: mouth > 0 ? Math.round((mouth - 0.5) * 6) : 0 });

// Compte les « paroles » : une montée au-dessus du seuil après un silence. etat = { n, talking }, changé sur place ; rend vrai
// si une parole commence. Même règle pour l'atelier (image par image) et pour le test (countBursts).
export function compterParole(etat, level, { on = 0.25, off = 0.08 } = {}) {
  if (!etat.talking && level >= on) { etat.talking = true; etat.n += 1; return true; }
  if (etat.talking && level <= off) etat.talking = false;
  return false;
}
export function countBursts(levels, options = {}) {
  const etat = { n: 0, talking: false };
  for (const level of levels) compterParole(etat, level, options);
  return etat.n;
}
