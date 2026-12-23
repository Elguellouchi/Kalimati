// essais-comptes.js — Quels essais comptent pour les étoiles, les niveaux, les objectifs et les courbes : une seule règle pour tous (11.07).
// Dépendances : aucune.
// API exportée : GENRES_NON_COMPTES, compteAuBut, noteParAdulte.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-reponses-m.mjs.

// Réponse 50 (Aziz) : « Compter seulement les nouvelles images ». L'échauffement, la révision, le contrôle et le nouvel essai d'une image
// ratée montrent des images déjà vues : ils sont enregistrés, mais ne montent ni étoile, ni niveau, ni taux de réussite.
export const GENRES_NON_COMPTES = Object.freeze(['warmup', 'transfer', 'review', 'probe-maintien', 'probe-generalisation']);
export const compteAuBut = (trial) => !GENRES_NON_COMPTES.includes((trial && trial.meta && trial.meta.kind) || (trial && trial.kind) || 'target');

// Réponse 44 (Aziz) : « Seulement ce que l'adulte a noté ». Un essai écrit par le jeu (meta.auto) n'en est pas un, sauf si l'adulte l'a corrigé ensuite.
export const noteParAdulte = (trial) => trial?.meta?.auto !== true || trial.meta.corrige === true;
