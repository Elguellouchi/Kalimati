// voice-early.js — Lot K (K4) : le son part dès le doigt posé, sans attendre le clic.
// Objectif clinique : l'enfant entend le mot au moment où son doigt touche l'image.
// Au pointerdown, la voix démarre ; au clic (relâchement), elle n'est pas relancée.
// Si le doigt glisse, la voix est coupée (le toucher est annulé par tap-engine.js).
// Dépendances : aucune (tout est passé par createEarlyVoice).
// API exportée : createEarlyVoice, EARLY_VOICE_MS.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/e2e/son-delai.spec.mjs.

// Lot AL (A08-51) : le clic appartient au toucher qui a fait partir la voix s'il arrive dans ce délai APRÈS le
// relâchement du doigt, quelle que soit la durée de l'appui (avant : 1,2 s depuis le début, donc un appui long
// disait le mot deux fois). Passé ce délai, c'est un autre choix (contacteur, clavier) : la voix part toujours.
export const EARLY_VOICE_MS = 1200;

// sayCard(card) : fait parler la carte ; stopSpeaking() : coupe le son en cours ;
// tapFeedback(el) : retour visuel ; passesFilter(card) : carte autorisée (relecture) ;
// isParent() : vrai en mode parent (le clic ouvre l'éditeur, pas le son).
export function createEarlyVoice({ sayCard, stopSpeaking, tapFeedback, passesFilter, isParent }) {
  let early = { element: null, relache: 0 };
  // Le doigt peut se lever hors de la carte : on écoute toute la page.
  const suivreRelachement = (press) => {
    if (typeof document === 'undefined') { press.relache = performance.now(); return; }
    const fin = () => {
      press.relache = performance.now();
      for (const type of ['pointerup', 'pointercancel']) document.removeEventListener(type, fin, true);
    };
    for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, fin, true);
  };

  return {
    // Le doigt vient de se poser : le son d'abord, le retour visuel ensuite.
    start(card, element) {
      if (isParent()) return;
      if (!passesFilter(card)) return;
      early = { element, relache: 0 };
      suivreRelachement(early);
      stopSpeaking();
      sayCard(card);
      tapFeedback(element);
    },
    // Le doigt a glissé ou le toucher est refusé : on rend le silence.
    cancel(element) {
      if (early.element !== element) return;
      early = { element: null, relache: 0 };
      stopSpeaking();
    },
    // Au clic : si la voix est déjà partie au pointerdown de ce même toucher, on ne la relance pas ;
    // sinon (clavier, contacteur, réglage « Appui ») on la lance maintenant.
    confirm(element, fallback) {
      const deja = early.element === element && (!early.relache || performance.now() - early.relache < EARLY_VOICE_MS);
      early = { element: null, relache: 0 };
      if (!deja) fallback();
    },
  };
}
