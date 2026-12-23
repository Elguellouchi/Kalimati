// temps-acces.js — Lot AL (A10-06) : temps qu'il faut à l'enfant pour atteindre une image quand il ne la touche pas du doigt.
// Contacteurs (switch-scan.js) : l'anneau doit arriver jusqu'à l'image. Regard (eye-and-packs.js) : il faut la fixer.
// Les jeux ajoutent ce temps avant de montrer l'aide, sinon l'aide arrive avant l'enfant et sa réussite est « avec aide ».
// Dépendances : aucune (importable sous Node).
// API exportée : setDefilement, setRegard, attenteAcces.
// État partagé : les deux réglages en cours (écrits par les modules qui les appliquent, jamais ici dans la base).
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a10.mjs.
let defilementMs = 0; // 0 = pas de contacteur
let regardMs = 0; // 0 = pas de mode Regard

const duree = (ms) => Math.max(0, Math.round(Number(ms) || 0));

export function setDefilement(settings) {
  defilementMs = settings && settings.enabled ? duree(settings.delayMs) : 0;
}

export function setRegard(ms) {
  regardMs = duree(ms);
}

// Attente en plus, en millisecondes : un tour complet de défilement (une image de plus, le temps de démarrer),
// ou une fixation du regard. 0 quand l'enfant touche l'écran.
export function attenteAcces(nbImages = 0) {
  const tour = defilementMs ? defilementMs * (Math.max(0, Math.round(Number(nbImages) || 0)) + 1) : 0;
  return Math.max(tour, regardMs);
}
