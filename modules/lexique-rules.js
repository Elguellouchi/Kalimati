// lexique-rules.js — point d'entrée des règles du lexique : ré-exporte lexique-core et fusionne les catégories de base et du lexique.
// v10.69 : n'importe plus les mots (482 Ko) ; seules les catégories restent impatientes.
// Dépendances : ./lexique-core.js, ../data.js, ./lexique-categories.js.
// API exportée : allCategories, registerExtraCategory, planLexiqueApplication, supprimeesUneParUne, cardPassesReviewFilter, computeLexiqueStats.
// État partagé : allCategories (muté seulement par registerExtraCategory).
// Journal erreurs : aucun.
// Tests : tools/e2e/lot3-lexique.spec.mjs.

import * as core from './lexique-core.js';
import { CATEGORIES as baseCategories } from '../data.js';
import { LEXIQUE_CATEGORIES } from './lexique-categories.js';

export const allCategories = [...baseCategories, ...LEXIQUE_CATEGORIES.filter((category) => !baseCategories.some((base) => base.id === category.id))];

// Ajoute une grille importée (format OBF) aux onglets, une seule fois, sans toucher aux catégories existantes.
export function registerExtraCategory(category) {
  if (!category || typeof category.id !== 'string' || !/^obf-[a-z0-9]+$/.test(category.id)) return false;
  if (allCategories.some((entry) => entry.id === category.id)) return false;
  allCategories.push(category);
  return true;
}
export const planLexiqueApplication = core.planLexiqueApplication;
export const supprimeesUneParUne = core.supprimeesUneParUne;
export const cardPassesReviewFilter = core.cardPassesReviewFilter;
export const computeLexiqueStats = core.computeLexiqueStats;
