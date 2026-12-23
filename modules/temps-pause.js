// temps-pause.js — Lot AL (A11-13) : la pause de l'adulte arrête aussi le temps des jeux.
// Avant, « inert » bloquait le doigt, mais les minuteries continuaient : la question suivante arrivait, le sablier avançait
// et l'aide se montrait derrière l'écran « Pause ».
// Dépendances : aucune (importable sous Node).
// API exportée : enPause, poserPause, surPause, minuteurJeu.
// État partagé : la pause en cours et les minuteurs de jeu en attente.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a11.mjs.
let pause = false;
const ecouteurs = new Set();

export const enPause = () => pause;

// fn(enPause) est appelée à chaque début et à chaque fin de pause. Rend une fonction qui retire l'écouteur.
export function surPause(fn) {
  ecouteurs.add(fn);
  return () => ecouteurs.delete(fn);
}

export function poserPause(oui) {
  const suivant = Boolean(oui);
  if (suivant === pause) return;
  pause = suivant;
  [...ecouteurs].forEach((fn) => fn(pause));
}

// Comme setTimeout, mais le temps passé en pause ne compte pas : ce qui restait à attendre reprend après « Reprendre ».
// surArret() et surReprise(resteMs) : pour figer puis relancer un dessin animé. Rend une fonction d'annulation.
export function minuteurJeu(fn, ms, { surArret = null, surReprise = null } = {}) {
  let reste = Math.max(0, Number(ms) || 0);
  let depuis = 0;
  let minuteur = 0;
  let retirer = null;
  const arreter = () => {
    clearTimeout(minuteur);
    minuteur = 0;
    if (retirer) { retirer(); retirer = null; }
  };
  const lancer = () => {
    depuis = Date.now();
    minuteur = setTimeout(() => { arreter(); fn(); }, reste);
  };
  retirer = surPause((active) => {
    if (active) {
      clearTimeout(minuteur);
      reste = Math.max(0, reste - (Date.now() - depuis));
      if (surArret) surArret();
      return;
    }
    if (surReprise) surReprise(reste);
    lancer();
  });
  if (!pause) lancer();
  else if (surArret) surArret();
  return arreter;
}
