// essais-comptes.js — Quels essais comptent pour les étoiles, les niveaux, les objectifs et les courbes : une seule règle pour tous (11.07).
// Dépendances : aucune.
// API exportée : GENRES_NON_COMPTES, compteAuBut, noteParAdulte, JEUX_DU_REPAS, donneUneEtoile, faitMonter.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-reponses-m.mjs, tools/test-securite-enfant.mjs (repas et silence).

// Réponse 50 (Aziz) : « Compter seulement les nouvelles images ». L'échauffement, la révision, le contrôle et le nouvel essai d'une image
// ratée montrent des images déjà vues : ils sont enregistrés, mais ne montent ni étoile, ni niveau, ni taux de réussite.
export const GENRES_NON_COMPTES = Object.freeze(['warmup', 'transfer', 'review', 'probe-maintien', 'probe-generalisation']);
export const compteAuBut = (trial) => !GENRES_NON_COMPTES.includes((trial && trial.meta && trial.meta.kind) || (trial && trial.kind) || 'target');

// Réponse 44 (Aziz) : « Seulement ce que l'adulte a noté ». Un essai écrit par le jeu (meta.auto) n'en est pas un, sauf si l'adulte l'a corrigé ensuite.
export const noteParAdulte = (trial) => trial?.meta?.auto !== true || trial.meta.corrige === true;

// 31/12/2026, sécurité de l'enfant : manger ne fait rien gagner. Un enfant mange selon sa faim, pas pour une étoile. Dans ces trois jeux : ni étoile, ni
// jeton, ni autocollant, ni ami, ni niveau, ni bravo. La note de l'adulte reste, pour l'adulte : elle avance l'objectif. V.4 (mettre la table) n'en
// est pas : on n'y mange pas.
export const JEUX_DU_REPAS = Object.freeze(['V.1', 'V.2', 'V.3']);
export const donneUneEtoile = (goalId) => !JEUX_DU_REPAS.includes(goalId);
// Sans niveau non plus. F.3 (un son pendant l'échange) : se taire n'est pas une erreur ; une ligne de niveau qui monte seulement quand il parle le lui
// dirait quand même. X.1 (demander les toilettes) : à la dixième demande, la voix disait « Bravo ! Niveau 1 terminé ». Un besoin n'est pas un jeu.
const SANS_NIVEAU = ['F.3', 'X.1'];
export const faitMonter = (goalId) => donneUneEtoile(goalId) && !SANS_NIVEAU.includes(goalId);
