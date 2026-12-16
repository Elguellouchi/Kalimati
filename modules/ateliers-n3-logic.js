// ateliers-n3-logic.js — Calculs purs des trois ateliers du lot N3 (miroir, syllabes, écriture).
// Aucun DOM, aucune base, aucun réseau : ce fichier se teste sous Node (tools/test-lot-n3.mjs).
// API exportée : MIRROR_GOAL, SYLLABLE_GOAL, HELP_LEVELS, mirrorTrial, syllableOutcome,
// goalForShape, fadeAfterSuccess, guideOpacity, writingOutcome.
// État partagé : aucun.
// Journal erreurs : aucun (aucune erreur attrapée ici).
import { outcomeFromErrors } from './auto-rating.js';

export const MIRROR_GOAL = 'D.1';
export const SYLLABLE_GOAL = 'Q.3';
// Trois niveaux d'aide visuelle dans l'atelier d'écriture : 1 rail, 2 pointillés, 3 repères pâles.
export const HELP_LEVELS = 3;

// L'enfant déclare lui-même qu'il a fait le visage. L'application ne regarde pas la caméra :
// aucun essai ne peut donc être « non réussi » ici, seulement autonome ou fait avec l'adulte.
export function mirrorTrial(helped = false) {
  const withHelp = Boolean(helped);
  return { erred: false, helped: withHelp, prompt: withHelp ? 'adulte' : null };
}

// Atelier des aimants : chaque pose ratée est une erreur. Aucune erreur = essai autonome.
export function syllableOutcome(errors = 0) {
  return outcomeFromErrors(errors);
}

// Une forme de trait (trait horizontal ou vertical) relève de S.1 ; un rond ou un pont relève de S.2.
const SHAPE_GOALS = Object.freeze({ h: 'S.1', v: 'S.1', rond: 'S.2', demi: 'S.2' });
export function goalForShape(shapeId) {
  return SHAPE_GOALS[shapeId] || 'S.1';
}

// Après chaque réussite, l'aide s'allège d'un cran (rail -> pointillés -> repères pâles).
// Elle ne descend jamais sous 1 ni ne dépasse 3 : l'enfant peut toujours revenir à l'aide.
export function fadeAfterSuccess(level, successes) {
  const safeLevel = Math.min(HELP_LEVELS, Math.max(1, Math.floor(Number(level) || 1)));
  const won = Math.max(0, Math.floor(Number(successes) || 0));
  return Math.min(HELP_LEVELS, safeLevel + won);
}

// Opacité de départ du modèle au début d'un tracé (le canvas complet reprend son opacité
// dès que l'enfant pose le doigt : son tracé reste toujours net).
export function guideOpacity(level, successes = 0) {
  const safeLevel = Math.min(HELP_LEVELS, Math.max(1, Math.floor(Number(level) || 1)));
  const base = { 1: 0.9, 2: 0.65, 3: 0.42 }[safeLevel];
  const won = Math.max(0, Math.floor(Number(successes) || 0));
  const faded = base - Math.min(0.3, 0.08 * won);
  return Math.max(0.2, Math.round(faded * 100) / 100);
}

// Fin de tracé : réussite avec l'aide affichée = « avec aide », réussite au niveau 3 = autonome,
// tracé raté = non réussi.
export function writingOutcome({ ok = false, helpLevel = 1 } = {}) {
  if (!ok) return { erred: true, helped: false, errors: 1 };
  const level = Math.min(HELP_LEVELS, Math.max(1, Math.floor(Number(helpLevel) || 1)));
  return level < HELP_LEVELS
    ? { erred: false, helped: true, prompt: 'aide-visuelle' }
    : { erred: false, helped: false };
}
