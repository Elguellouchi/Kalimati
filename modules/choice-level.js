// choice-level.js — Règles pures du nombre d'images des jeux (Lot A et Lot P).
// Dépendances : aucune. État partagé : aucun.
// API exportée : MIN_CHOICES, MAX_CHOICES, ADAPT_WINDOW_SIZE, ADAPT_UP_THRESHOLD,
// ADAPT_DOWN_THRESHOLD, normalizeTrialScore, computeAdaptiveChoiceCount.
// Tests : tools/test-lot-a.mjs, tools/test-lot-p.mjs.

export const MIN_CHOICES = 2;
export const MAX_CHOICES = 8;
export const ADAPT_WINDOW_SIZE = 8;
export const ADAPT_UP_THRESHOLD = 0.80;
export const ADAPT_DOWN_THRESHOLD = 0.65;

// Note d'un essai : 1 = réussite seule, 0,5 = avec aide, 0 = échec ou non réussi.
export function normalizeTrialScore(entry) {
  if (typeof entry === 'number') {
    if (entry >= 1) return 1;
    if (entry > 0) return 0.5;
    return 0;
  }
  if (typeof entry === 'boolean') return entry ? 1 : 0;
  if (typeof entry === 'string') {
    if (entry === 'plus' || entry === 'premier_coup' || entry === 'autonomous') return 1;
    if (entry === 'avec_aide' || entry === 'helped' || entry === 'prompt') return 0.5;
    return 0;
  }
  if (entry && typeof entry === 'object') {
    if (typeof entry.score === 'number') return normalizeTrialScore(entry.score);
    if (entry.erred) return 0;
    if (entry.helped || entry.status === 'avec_aide' || entry.result === 'prompt') return 0.5;
    if (entry.firstTry || entry.result === 'plus') return 1;
  }
  return 0;
}

// Lot P (v10.86) : le nombre d'images part du niveau, et la règle des 8 essais reste
// dans les bornes [niveau - 1, niveau + 1], toujours entre 2 et 8.
// Le réglage fixe du parent (« Toujours N ») reste prioritaire sur le niveau.
export function computeAdaptiveChoiceCount({
  recentScores = [],
  currentChoices = 2,
  fixedChoices = 'auto',
  availableCount = MAX_CHOICES,
  levelChoices = null,
} = {}) {
  const clampCount = (n) => Math.max(MIN_CHOICES, Math.min(MAX_CHOICES, Math.round(Number(n) || MIN_CHOICES)));
  const capByAvailable = (n) => {
    if (Number.isFinite(availableCount) && availableCount >= 0) {
      return Math.min(n, Math.max(1, availableCount));
    }
    return n;
  };

  // Réglage fixe du parent (« Toujours N ») : prioritaire sur le niveau et sur les essais.
  if (fixedChoices !== 'auto' && fixedChoices !== null && fixedChoices !== undefined && [2, 3, 4].includes(Number(fixedChoices))) {
    return capByAvailable(clampCount(fixedChoices));
  }

  // Bornes autorisées : [niveau - 1, niveau + 1] quand le jeu suit le niveau, sinon 2..8.
  const levelValue = Number(levelChoices);
  const hasLevel = levelChoices !== null && levelChoices !== undefined && levelChoices !== '' && Number.isFinite(levelValue);
  const levelBase = hasLevel ? clampCount(levelValue) : null;
  const minAllowed = levelBase !== null ? Math.max(MIN_CHOICES, levelBase - 1) : MIN_CHOICES;
  const maxAllowed = levelBase !== null ? Math.min(MAX_CHOICES, levelBase + 1) : MAX_CHOICES;

  let next = Math.max(minAllowed, Math.min(maxAllowed, clampCount(currentChoices)));
  const windowScores = Array.isArray(recentScores)
    ? recentScores.slice(-ADAPT_WINDOW_SIZE).map(normalizeTrialScore)
    : [];

  if (windowScores.length >= ADAPT_WINDOW_SIZE) {
    const avg = windowScores.reduce((sum, s) => sum + s, 0) / windowScores.length;
    if (avg > ADAPT_UP_THRESHOLD) {
      next = Math.max(minAllowed, Math.min(maxAllowed, next + 1));
    } else if (avg < ADAPT_DOWN_THRESHOLD) {
      next = Math.max(minAllowed, Math.min(maxAllowed, next - 1));
    }
  }

  return capByAvailable(next);
}
