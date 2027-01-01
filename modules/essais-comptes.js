// essais-comptes.js — Quels essais comptent pour les étoiles, les niveaux, les objectifs, les courbes et les pourcentages : une seule règle pour tous (11.07).
// Dépendances : aucune.
// API exportée : GENRES_NON_COMPTES, compteAuBut, noteParAdulte, faitMonter, estUnSilence, aUnTaux, dansUnTaux.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-reponses-m.mjs, tools/test-securite-enfant.mjs (repas, toilettes et silence).

// Réponse 50 (Aziz) : « Compter seulement les nouvelles images ». L'échauffement, la révision, le contrôle et le nouvel essai d'une image
// ratée montrent des images déjà vues : ils sont enregistrés, mais ne montent ni étoile, ni niveau, ni taux de réussite.
export const GENRES_NON_COMPTES = Object.freeze(['warmup', 'transfer', 'review', 'probe-maintien', 'probe-generalisation']);
export const compteAuBut = (trial) => !GENRES_NON_COMPTES.includes((trial && trial.meta && trial.meta.kind) || (trial && trial.kind) || 'target');

// Réponse 44 (Aziz) : « Seulement ce que l'adulte a noté ». Un essai écrit par le jeu (meta.auto) n'en est pas un, sauf si l'adulte l'a corrigé ensuite.
export const noteParAdulte = (trial) => trial?.meta?.auto !== true || trial.meta.corrige === true;

// 31/12/2026, sécurité de l'enfant : dans ces jeux, l'enfant n'a rien à gagner : ni étoile, ni autocollant, ni ami, ni niveau, ni bravo, et il ne lit ni
// « En cours » ni « Atteint ». La note de l'adulte reste, pour l'adulte : elle avance l'objectif. Une seule liste, lue partout.
//   V.1, V.2, V.3 : un enfant mange selon sa faim, pas pour une étoile (V.4, mettre la table, n'en est pas : on n'y mange pas) ;
//   X.1, X.3, X.4 : aller aux toilettes est un besoin, pas un jeu ;
//   F.3 : se taire n'est pas une erreur ; ce qui monte seulement quand il fait un son le lui dirait quand même.
const RIEN_A_GAGNER = ['V.1', 'V.2', 'V.3', 'X.1', 'X.3', 'X.4', 'F.3'];
export const faitMonter = (goalId) => !RIEN_A_GAGNER.includes(goalId);

// « Bonjour » (L.1) : cinq secondes sans réponse. L'adulte garde la mesure (« non réussi »), l'enfant n'y perd pas de niveau. Avant la marque `silence`,
// ce jeu n'écrivait « non réussi » que pour ça. Un « réussi » que l'adulte a corrigé en « non réussi » (meta.avant) est son avis, pas un silence.
export const estUnSilence = (trial) => trial?.result === 'minus'
  && (trial.meta?.silence === true || (trial.goalId === 'L.1' && trial.meta?.mode === 'simulateur' && (trial.meta.avant?.result || 'minus') === 'minus'));

// F.3 n'a pas de pourcentage non plus, pour l'adulte. Un silence n'est pas un essai : il ne resterait que les sons, et un son en vingt échanges se lirait
// « 100 % ». Ses échanges, anciens silences compris, n'entrent donc dans aucun taux, aucune courbe, aucun total d'essais notés. Il reste la phrase
// « Meilleure suite » et le nombre d'échanges.
const SANS_TAUX = ['F.3'];
export const aUnTaux = (goalId) => !SANS_TAUX.includes(goalId);
// Un essai noté (seul, avec aide, non réussi) qui entre dans un pourcentage ou un total. Un simple passage (« log ») n'en est pas un.
export const dansUnTaux = (trial) => ['plus', 'prompt', 'minus'].includes(trial?.result) && aUnTaux(trial.goalId);
