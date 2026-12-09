// voice-early.js — Lot K (K4) : le son part dès le doigt posé, sans attendre le clic.
// Objectif clinique : l'enfant entend le mot au moment où son doigt touche l'image.
// Au pointerdown, la voix démarre ; au clic (relâchement), elle n'est pas relancée.
// Si le doigt glisse, la voix est coupée (le toucher est annulé par tap-engine.js).
// Dépendances : aucune (tout est passé par createEarlyVoice).
// API exportée : createEarlyVoice, EARLY_VOICE_MS.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/e2e/son-delai.spec.mjs.

// Une carte touchée est considérée « déjà dite » pendant ce délai : le clic qui suit
// ne relance pas la voix depuis le début.
export const EARLY_VOICE_MS = 1200;

// sayCard(card) : fait parler la carte ; stopSpeaking() : coupe le son en cours ;
// tapFeedback(el) : retour visuel ; passesFilter(card) : carte autorisée (relecture) ;
// isParent() : vrai en mode parent (le clic ouvre l'éditeur, pas le son).
export function createEarlyVoice({ sayCard, stopSpeaking, tapFeedback, passesFilter, isParent }) {
  let early = { element: null, at: 0 };

  return {
    // Le doigt vient de se poser : le son d'abord, le retour visuel ensuite.
    start(card, element) {
      if (isParent()) return;
      if (!passesFilter(card)) return;
      early = { element, at: performance.now() };
      stopSpeaking();
      sayCard(card);
      tapFeedback(element);
    },
    // Le doigt a glissé ou le toucher est refusé : on rend le silence.
    cancel(element) {
      if (early.element !== element) return;
      early = { element: null, at: 0 };
      stopSpeaking();
    },
    // Au clic : si la voix est déjà partie au pointerdown, on ne la relance pas ; sinon
    // (appui hors délai) on la lance maintenant.
    confirm(element, fallback) {
      if (early.element === element && performance.now() - early.at < EARLY_VOICE_MS) {
        early = { element: null, at: 0 };
        return;
      }
      fallback();
    },
  };
}
