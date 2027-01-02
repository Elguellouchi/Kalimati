// essais-comptes.js — Quels essais comptent pour les étoiles, les niveaux, les objectifs, les courbes et les pourcentages : une seule règle pour tous (11.07).
// Dépendances : aucune.
// API exportée : GENRES_NON_COMPTES, compteAuBut, noteParAdulte, faitMonter, faitGagner, horsEcran, toucheLeJeu, peutFaireRetomber, aUnTaux, dansUnTaux, sablierFini, nombreDit.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-reponses-m.mjs, tools/test-securite-enfant.mjs (repas, toilettes, F.3), tools/test-note-de-l-adulte.mjs (les notes prises hors de l'écran),
//   tools/test-partie-2-b1.mjs (les toilettes ne se gagnent pas), tools/test-partie-2-b2.mjs (le sablier fini), tools/test-partie-2-c.mjs (« 20 échanges »).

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

// 01/01/2027 (n° 61) : la note prise hors de l'écran. L'adulte note ce que l'enfant dit (« expressif » : « Nomme », « Je dis le mot ») ou fait en vrai
// (« reel » : « En vrai », « Dans la vraie vie »). C'est un autre travail que le jeu de l'écran : un enfant peut montrer toutes les lettres et n'en
// nommer aucune. Avant, trois « pas encore » notés là faisaient retomber son jeu du niveau 11 au niveau 1.
const HORS_ECRAN = ['expressif', 'reel'];
// Les versions d'avant n'écrivaient pas cette marque pour « Je dis le mot » (H.2, H.3) ni pour le vrai brossage (W.3) : ces notes se reconnaissent à ce
// qui manque (ni image choisie, ni erreur d'écran). Sinon, leurs « pas encore » feraient encore retomber l'enfant les premiers jours.
const sansMarque = (t) => (t?.goalId === 'W.3' ? t.item === 'brossage' : ['H.2', 'H.3'].includes(t?.goalId) && !t.meta?.auto && !t.meta?.choix && t.meta?.aide !== 'choix-visuel' && t.meta?.avant?.aide !== 'choix-visuel' && t.prompt !== 'visuel');
export const horsEcran = (trial) => HORS_ECRAN.includes(trial?.meta?.mode) || (!trial?.meta?.mode && sansMarque(trial));
// « Nomme » (Q.1) et « En vrai » (C.3), accord d'Aziz : ces notes ne touchent le jeu de l'écran dans aucun sens, ni niveau, ni mémoire des images.
// L'étoile d'une réussite, l'autocollant et l'objectif restent.
// 02/01/2027 (partie 2) : X.2 « En vrai » aussi. Aller aux toilettes est un besoin : la note avance l'objectif, et rien d'autre (voir faitGagner).
const A_PART = ['Q.1', 'C.3', 'X.2'];
export const toucheLeJeu = (trial) => !(horsEcran(trial) && A_PART.includes(trial.goalId));
// 02/01/2027 (partie 2) : les toilettes ne se gagnent pas. Un vrai passage noté dans X.2 ne donne ni étoile, ni autocollant, ni ami. Les deux jeux d'images de
// X.2 gardent leurs étoiles et leur niveau. « Nomme » et « En vrai » (C.3) gardent l'étoile.
const VECU_SANS_RECOMPENSE = ['X.2'];
export const faitGagner = (trial) => faitMonter(trial?.goalId) && !(horsEcran(trial) && VECU_SANS_RECOMPENSE.includes(trial.goalId));
// Partout ailleurs (soins, « Bonjour », comptines, associations), une réussite hors de l'écran fait avancer comme avant ; le reste ne fait
// plus retomber. Pareil pour la bonne image choisie dans H.2 et H.3 : elle s'écrit « avec aide », parce que l'image aide, et trois de suite faisaient
// retomber (`avant` : l'adulte a ensuite précisé l'aide).
// Exprès, deux jeux restent comme avant : les syllabes (Q.3) et les gestes (D.1). Là, la note de l'adulte est celle du jeu lui-même ; c'est un atelier à
// côté (aimants, miroir) qui écrit dans le même objectif. Si la lecture devient trop dure, « pas encore » doit la rendre plus facile.
const bonneImage = (trial) => trial?.result === 'prompt' && [trial.meta?.aide, trial.meta?.avant?.aide].includes('choix-visuel');
export const peutFaireRetomber = (trial) => trial?.result !== 'plus' && !horsEcran(trial) && !bonneImage(trial);

// F.3 n'a pas de pourcentage non plus, pour l'adulte. Un silence n'est pas un essai : il ne resterait que les sons, et un son en vingt échanges se lirait
// « 100 % ». Ses échanges, anciens silences compris, n'entrent donc dans aucun taux, aucune courbe, aucun total d'essais notés. Il reste la phrase
// « Meilleure suite » et le nombre d'échanges.
const SANS_TAUX = ['F.3'];
export const aUnTaux = (goalId) => !SANS_TAUX.includes(goalId);
// Un essai noté (seul, avec aide, non réussi) qui entre dans un pourcentage ou un total. Un simple passage (« log ») n'en est pas un.
export const dansUnTaux = (trial) => ['plus', 'prompt', 'minus'].includes(trial?.result) && aUnTaux(trial.goalId);

// 02/01/2027, partie 2 : A.1 et A.4, le sablier est allé au bout, cadenas fermé. Personne n'a dit si c'était réussi : c'est un simple passage (« log »), avec
// cette marque. Il n'entre dans aucun taux, aucun objectif, aucune étoile, aucun niveau, aucun nombre d'essais, et ce n'est pas une « séance courte faite »
// (meta.faite). L'adulte lit son nombre dans le jeu ; sa note, prise sur le même écran, remplace le sablier fini.
export const sablierFini = (trial) => trial?.result === 'log' && trial.meta?.sablierFini === true;

// 01/01/2027 (partie 2) : le nombre de F.3 se lit « 20 échanges ». « 20 essais » à côté de « Essais notés : 0 », c'était deux nombres sous le même mot.
export function nombreDit(goalId, n, dit = n) {
  if (aUnTaux(goalId)) return n > 1 ? `${dit} essais` : `${dit} essai`;
  return n > 1 ? `${dit} échanges` : `${dit} échange`;
}
