// capteurs.js — Lot AL : un seul micro et une seule caméra par écran, toujours refermés.
// Défaut corrigé partout (A03-25, A08-04, A13-13, A15-08, A15-16, A15-43, A18-04, A21-04…) : le téléphone met du temps
// à donner le micro ou la caméra. Si l'écran était quitté, ou le bouton touché deux fois pendant ce temps, le
// deuxième flux restait allumé sans que rien ne puisse l'éteindre.
// Dépendances : ../media.js.
// API exportée : creerMicro, creerCamera, sonGarde.
// État partagé : aucun (chaque écran crée le sien).
// Journal erreurs : aucun (l'erreur du téléphone remonte à l'écran, qui l'explique à l'adulte).
// Tests : tools/test-lot-al-capteurs.mjs.
import { startRecording, startListening } from '../media.js';

// Un enregistrement vide ne remplace jamais une bonne voix (A08-06, A13-14, A15-44).
export const sonGarde = (blob) => (blob && blob.size > 0 ? blob : null);

// const micro = creerMicro(); ctx.onCleanup(() => micro.fermer());
//   await micro.enregistrer()        → true si l'enregistrement a commencé, false s'il était déjà ouvert ou si l'écran est fermé
//   await micro.ecouter({ onLevel }) → même chose, avec le niveau sonore
//   await micro.arreter()            → ce que rend l'arrêt (son enregistré, ou { blob, peak, voiced }) ; null si rien n'était ouvert
//   micro.fermer()                   → coupe tout, même une demande en attente ; rend le dernier son
export function creerMicro({ enregistreur = startRecording, ecouteur = startListening } = {}) {
  let tour = 0;
  let ouverture = false;
  let stop = null;
  const ouvrir = async (demander) => {
    if (ouverture || stop) return false;
    ouverture = true;
    tour += 1;
    const moi = tour;
    const alive = () => moi === tour;
    try {
      const obtenu = await demander(alive);
      if (!obtenu) return false;
      if (!alive()) { await obtenu(); return false; }
      stop = obtenu;
      return true;
    } finally {
      if (moi === tour) ouverture = false;
    }
  };
  const arreter = async () => {
    const fin = stop;
    stop = null;
    return fin ? fin() : null;
  };
  return {
    get ouvert() { return Boolean(stop); },
    get occupe() { return ouverture || Boolean(stop); },
    enregistrer: () => ouvrir((alive) => enregistreur({ alive })),
    ecouter: (options = {}) => ouvrir((alive) => ecouteur({ ...options, alive })),
    arreter,
    fermer: () => { tour += 1; ouverture = false; return arreter(); },
  };
}

// const camera = creerCamera(); ctx.onCleanup(() => camera.fermer());
//   const flux = await camera.ouvrir({ video: … }) → le flux, ou null s'il était déjà ouvert ou si l'écran est fermé
export function creerCamera({ demander = (constraints) => navigator.mediaDevices.getUserMedia(constraints) } = {}) {
  let tour = 0;
  let ouverture = false;
  let flux = null;
  const couper = (stream) => stream?.getTracks().forEach((track) => track.stop());
  return {
    get ouverte() { return Boolean(flux); },
    get occupee() { return ouverture || Boolean(flux); },
    async ouvrir(constraints) {
      if (ouverture || flux) return null;
      ouverture = true;
      tour += 1;
      const moi = tour;
      try {
        const obtenu = await demander(constraints);
        if (moi !== tour) { couper(obtenu); return null; }
        flux = obtenu;
        return flux;
      } finally {
        if (moi === tour) ouverture = false;
      }
    },
    fermer() { tour += 1; ouverture = false; couper(flux); flux = null; },
  };
}
