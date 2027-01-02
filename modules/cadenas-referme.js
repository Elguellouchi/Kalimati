// cadenas-referme.js — Lot 1 (v11.18, 1.e) : quand le cadenas se referme, l'enfant retrouve toujours son accueil.
// Rôle : quitter les deux espaces réservés à l'adulte (Progrès et le cabinet), et fermer les fenêtres d'adulte restées ouvertes.
//   Avant, l'enfant restait devant une phrase pour adulte (« Le suivi du PEI… réservés aux adultes »), sans savoir où toucher.
// Dépendances : aucune.
// API exportée : ESPACES_ADULTE, versLEnfant, fermerAvecLeCadenas, adulteOuvert.
// État partagé : state.space (écrit seulement au moment où le cadenas se referme). Journal erreurs : aucun.
// Tests : tools/test-lot-1-reparations.mjs, tools/test-partie-2-b2.mjs (adulteOuvert), tools/e2e/lot-1-reparations.spec.mjs.
// Les autres espaces ne bougent pas : un jeu, une routine ou l'atelier en cours continuent, et redessinent eux-mêmes leur partie d'adulte.
export const ESPACES_ADULTE = ['progress', 'cabinet'];

// Appelée par app.js avant de redessiner. « ?admin=1 » ouvre Progrès avec le cadenas déjà fermé : rien ne se referme, donc rien ne change.
export function versLEnfant(state) {
  if (ESPACES_ADULTE.includes(state.space)) state.space = 'home';
}

// Une fenêtre d'adulte posée sur la page se ferme avec le cadenas. Rend une fonction qui arrête d'écouter, à appeler quand la fenêtre se ferme seule.
export function fermerAvecLeCadenas(fermer) {
  const ecouter = (event) => {
    if (event.detail?.parent) return;
    arreter();
    fermer();
  };
  const arreter = () => document.removeEventListener('kalimati-parent', ecouter);
  document.addEventListener('kalimati-parent', ecouter);
  return arreter;
}

// Partie 2 : le cadenas au moment du toucher, pas à l'ouverture du jeu. style.css cache les boutons de l'adulte (rating-adult) ; un toucher parti juste avant
// la fermeture n'écrit rien non plus.
export const adulteOuvert = () => document.body.classList.contains('parent');
