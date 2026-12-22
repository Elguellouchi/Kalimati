// coping-choices.js — stratégies de calme partagées par le planning (ex-schedule.js) et le quadrillage des émotions (mood-meter.js).
// v10.69 : extrait d'ex-schedule.js pour que le planning (44 Ko) ne soit plus chargé par le premier écran.
// Dépendances : aucune.
// API exportée : COPING_CHOICES.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-pepites.mjs.

// v7 (Aegon) : Tableau « J'attends / Je me calme » (inspiré de Choiceworks Waiting & Coping Board)
// v10.23 (pépite 4) : la sixième colonne dit dans quelles zones du quadrillage des émotions le moyen aide
// (modules/mood-meter.js). Rien n'est noté : c'est l'enfant qui choisit.
export const COPING_CHOICES = [
  ['🫁', 'Respirer doucement (3 fois)', 'Ntnffes b chwiya', 'نتنفس بشوية', 'breath', ['green', 'yellow', 'red', 'blue']],
  ['🎧', 'Mettre mon casque anti-bruit', 'Ndir l casque', 'ندير الكاسك', 'action', ['yellow', 'red']],
  ['🧸', 'Serrer ma peluche / un câlin', 'N3enneq n-nounnous', 'نعنق النونوس', 'action', ['red', 'blue']],
  ['🔢', 'Compter jusqu’à 10', 'N7seb 7ta l 3achra', 'نحسب حتى لعشرة', 'count', ['yellow', 'red']],
  ['💧', 'Boire une gorgée d’eau', 'Nchreb chwiya d l ma', 'نشرب شوية د الما', 'action', ['yellow', 'red', 'blue']],
  ['🎵', 'Écouter une chanson douce', 'Nsme3 mousi9a', 'نسمع موسيقى', 'action', ['green', 'blue']],
];
