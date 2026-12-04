// lexique-rules.js — point d'entrée des règles du lexique : ré-exporte lexique-core et fusionne les catégories de base et du lexique.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ./lexique-core.js, ../data.js, ./lexique-data.js.
// API exportée : LEXIQUE, allCategories, planLexiqueApplication, isLexicallyCustomized, matchesHistoricalCard, cardPassesReviewFilter, computeLexiqueStats, computeReviewStatus.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/e2e/lot3-lexique.spec.mjs.

import * as core from './lexique-core.js';
import { CATEGORIES as baseCategories } from '../data.js';
import { LEXIQUE } from './lexique-data.js';

export { LEXIQUE };
export const allCategories = [...baseCategories, ...LEXIQUE.categories.filter((category) => !baseCategories.some((base) => base.id === category.id))];
export const planLexiqueApplication = core.planLexiqueApplication;
export const isLexicallyCustomized = core.isLexicallyCustomized;
export const matchesHistoricalCard = core.matchesHistoricalCard;
export const cardPassesReviewFilter = core.cardPassesReviewFilter;
export const computeLexiqueStats = core.computeLexiqueStats;
export const computeReviewStatus = core.computeReviewStatus;
