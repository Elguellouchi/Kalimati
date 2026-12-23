// level-engine.js — Moteur pur des paliers et des niveaux (sans DOM, sans db, sans réseau).
// Lot P (v10.86) : exigences L P-01 (menu Palier aligné sur les vraies étapes),
// L P-04 (montée rapide avec filet de sécurité) et listes « suit le niveau » de L P-05.
// API exportée : MAX_LEVEL, TRIALS_PER_LEVEL, STAGES, STAGE_STARTS,
//   clampLevel, stageOf, levelParams, previousStageStart, nextStageStart,
//   LEVEL_FOLLOW_ONLINE_IDS, LEVEL_FOLLOW_NEXT_IDS, LEVEL_FOLLOW_ALWAYS_IDS, LEVEL_STEPS_IDS, followsLevel,
//   defaultLevelState, normalizeLevelState, applyLevelTrial, jumpLevelState.
// État partagé : aucun. Journal erreurs : aucun.

export const MAX_LEVEL = 1000;
export const TRIALS_PER_LEVEL = 5;

// Les 6 étapes du parcours. Les choix montent par paliers nets : 2, 3, 4, puis 5→6, 6→7, 8.
export const STAGES = [
  { upTo: 50, name: 'Initiation', choices: [2, 2], boxes: 2, perBox: 2, pieces: 4, steps: 2, maxCount: 3, criteria: 1, catalog: 0.15 },
  { upTo: 150, name: 'Exploration', choices: [3, 3], boxes: 3, perBox: 3, pieces: 6, steps: 2, maxCount: 5, criteria: 1, catalog: 0.35 },
  { upTo: 300, name: 'Consolidation', choices: [4, 4], boxes: 3, perBox: 3, pieces: 9, steps: 2, maxCount: 7, criteria: 1, catalog: 0.55 },
  { upTo: 500, name: 'Discrimination fine', choices: [5, 6], boxes: 4, perBox: 4, pieces: 12, steps: 3, maxCount: 10, criteria: 1, catalog: 0.75 },
  { upTo: 750, name: 'Généralisation avancée', choices: [6, 7], boxes: 4, perBox: 4, pieces: 16, steps: 3, maxCount: 15, criteria: 2, catalog: 0.9 },
  { upTo: 1000, name: 'Maîtrise', choices: [8, 8], boxes: 5, perBox: 4, pieces: 20, steps: 4, maxCount: 20, criteria: 2, catalog: 1 },
];

// Début de chaque étape (niveaux 1 à 1000).
export const STAGE_STARTS = [1, 51, 151, 301, 501, 751];

// Borne un niveau entre 1 et 1000, arrondi, avec repli à 1.
export function clampLevel(n) {
  return Math.max(1, Math.min(MAX_LEVEL, Math.round(Number(n) || 1)));
}

// Étape d'un niveau : index 0..5, début, fin et nom.
export function stageOf(level) {
  const l = clampLevel(level);
  const found = STAGES.findIndex((s) => l <= s.upTo);
  const index = found === -1 ? STAGES.length - 1 : found;
  return { index, start: STAGE_STARTS[index], upTo: STAGES[index].upTo, name: STAGES[index].name };
}

// Paramètres de difficulté d'un niveau (mêmes clés et même calcul qu'auparavant).
export function levelParams(level) {
  const l = clampLevel(level);
  const info = stageOf(l);
  const stage = STAGES[info.index];
  const progress = (l - info.start) / Math.max(1, stage.upTo - info.start); // 0 → 1 dans l'étape
  const [cMin, cMax] = stage.choices;
  return {
    level: l, stage: info.index + 1, stageName: stage.name,
    choices: Math.round(cMin + (cMax - cMin) * progress),
    boxes: stage.boxes, perBox: stage.perBox, pieces: stage.pieces, steps: stage.steps,
    maxCount: stage.maxCount, criteria: stage.criteria,
    catalogShare: stage.catalog, // part du catalogue utilisée (0,15 = mots du quotidien immédiat … 1 = tout)
    closeDistractors: l > 150, // distracteurs de la même famille à partir de la consolidation
    gridSize: l <= 150 ? 4 : (l <= 500 ? 6 : 8),
    commandSteps: stage.steps,
  };
}

// Lot R (L R-27) : au tout début (niveaux 1 à 10) 2 images ; niveaux 11 à 50 : 3 images ;
// ensuite le nombre d'images vient de l'étape. levelParams garde sa forme pour les anciens tests.
export function effectiveChoices(level, choices) {
  const l = clampLevel(level);
  if (l <= 10) return 2;
  if (l <= 50) return 3;
  return Math.max(1, Math.round(Number(choices) || 2));
}

// Début de l'étape précédente (reste à 1 pour la première étape).
export function previousStageStart(level) {
  const { index } = stageOf(level);
  return index > 0 ? STAGE_STARTS[index - 1] : 1;
}

// Début de l'étape suivante. À la dernière étape, il n'y en a pas : le niveau reste le même
// (Lot AL, A10-16 : il redescendait à 751, un enfant au niveau 900 perdait 149 niveaux).
export function nextStageStart(level) {
  const { index } = stageOf(level);
  return index + 1 < STAGE_STARTS.length ? STAGE_STARTS[index + 1] : clampLevel(level);
}

// ---------- Listes « suit le niveau » (L P-05) ----------
// Les 15 jeux de base de ex-online.js : ils suivent le niveau seulement quand la connexion est là.
export const LEVEL_FOLLOW_ONLINE_IDS = ['B.1', 'B.2', 'B.3', 'B.4', 'B.5', 'B.6', 'C.2', 'C.3', 'C.4', 'G.1', 'Q.1', 'R.1', 'R.2', 'T.2', 'T.3'];
// Les objectifs de ex-next.js dont le contenu change vraiment avec le niveau (images, taille du catalogue, étapes).
// Lot AL (A10-24) : 24 des 63 jeux n'y sont plus (A.4, A.6, A.7, D.4 à D.6, E.4, E.6, F.5, G.5 à G.7, H.6, K.2, L.5,
// L.6, M.4, N.4, S.4, S.5, V.4, X.4, Y.4, Z.4) : ils sont les mêmes du niveau 1 au niveau 1000, et la barre le dit.
export const LEVEL_FOLLOW_NEXT_IDS = ['A.5', 'B.7', 'B.8', 'B.9', 'B.10', 'B.11', 'B.12', 'B.13', 'B.14', 'B.15', 'C.5', 'C.6', 'C.7', 'C.8', 'C.9', 'C.10', 'E.5', 'F.4', 'F.6', 'F.7', 'G.4', 'H.4', 'H.5', 'H.7', 'K.3', 'L.4', 'P.4', 'Q.4', 'Q.5', 'Q.6', 'Q.7', 'R.4', 'R.5', 'R.6', 'R.7', 'R.8', 'T.4', 'U.4', 'W.4'];

// Jeux traités par le Lot Q qui suivent le niveau partout, même hors ligne (L Q-04).
// Les jeux en ligne du Lot P gardent leur liste ; les jeux hors ligne ont la leur, séparée.
export const LEVEL_FOLLOW_ALWAYS_IDS = ['B.1', 'B.2', 'B.3', 'B.4', 'B.5', 'B.6', 'C.2', 'C.3', 'C.4', 'G.1', 'Q.1', 'R.1', 'R.2', 'T.1', 'T.2', 'T.3', 'Q.2', 'Q.3', 'R.3', 'H.2', 'H.3'];

// Lot AL (A10-24, A13) : les mains, le visage et les dents montrent 4 étapes jusqu'au niveau 150, puis toutes (11.07, réponse 41) (activeStepsFor, ex-hygiene.js). Les toilettes (X.2) aussi (toiletSteps, ex-autonomy.js) : la barre disait à tort qu'elles ne changeaient pas.
// La barre de l'adulte le dit et propose les paliers. Rien d'autre ne change : une montée de niveau ne coupe pas le soin en cours.
export const LEVEL_STEPS_IDS = ['W.1', 'W.2', 'W.3', 'X.2'];

// Vrai si ce jeu suit le niveau. Les jeux du Lot Q suivent partout ; les jeux en ligne du
// Lot P suivent seulement quand la connexion est là.
export function followsLevel(goalId, online = true) {
  if (typeof goalId !== 'string') return false;
  if (LEVEL_FOLLOW_NEXT_IDS.includes(goalId)) return true;
  if (LEVEL_FOLLOW_ALWAYS_IDS.includes(goalId)) return true;
  return online !== false && LEVEL_FOLLOW_ONLINE_IDS.includes(goalId);
}

// ---------- État de niveau normalisé ----------
export function defaultLevelState() {
  return { currentLevel: 1, maxUnlocked: 1, starsInLevel: 0, totalCompleted: 0, cleanRun: 0, fastStreak: 0, safety: null, returnedTo: null };
}

// Fusionne un ancien enregistrement (sans cleanRun, fastStreak, safety, returnedTo) avec les valeurs par défaut.
export function normalizeLevelState(raw) {
  const base = defaultLevelState();
  if (!raw || typeof raw !== 'object') return base;
  const merged = { ...base, ...raw }; // garde aussi les champs inconnus
  merged.currentLevel = clampLevel(raw.currentLevel);
  merged.maxUnlocked = Math.max(clampLevel(raw.maxUnlocked), merged.currentLevel);
  merged.starsInLevel = Math.max(0, Math.min(TRIALS_PER_LEVEL, Math.round(Number(raw.starsInLevel) || 0)));
  merged.totalCompleted = Math.max(0, Math.round(Number(raw.totalCompleted) || 0));
  merged.cleanRun = Math.max(0, Math.round(Number(raw.cleanRun) || 0));
  merged.fastStreak = Math.max(0, Math.round(Number(raw.fastStreak) || 0));
  merged.safety = raw.safety && typeof raw.safety === 'object'
    ? { ...raw.safety, active: raw.safety.active === true, fromLevel: clampLevel(raw.safety.fromLevel), seen: Math.max(0, Math.round(Number(raw.safety.seen) || 0)), nonAlone: Math.max(0, Math.round(Number(raw.safety.nonAlone) || 0)) }
    : null;
  merged.returnedTo = raw.returnedTo === null || raw.returnedTo === undefined ? null : clampLevel(raw.returnedTo);
  return merged;
}

// Applique un essai à l'état d'un objectif. Fonction pure : l'état d'entrée n'est jamais modifié.
// result : 'plus' (autonome) | 'prompt' (avec aide) | 'minus' (non réussi) | 'log' (simple pointage).
// options.fastClimb : false quand le réglage « Montée rapide » est coupé (toujours +1, pas de filet).
export function applyLevelTrial(currentState, result, { fastClimb = true, canFinishLevel = true, hardDay = false } = {}) {
  const state = normalizeLevelState(currentState);
  if (result !== 'plus' && result !== 'prompt' && result !== 'minus') {
    return { state, event: 'ignored' };
  }
  const climbEnabled = fastClimb !== false;

  // Filet de sécurité (L P-04) : après une montée rapide, on regarde les 5 premiers essais.
  // Si 3 essais ne sont pas autonomes, l'enfant revient au niveau d'avant pour consolider.
  // Lot AL (A10-14, L R-31) : un essai de journée difficile n'entre pas dans la fenêtre ; avant, il faisait
  // redescendre l'enfant le lendemain, juste après une réussite.
  if (climbEnabled && state.safety && state.safety.active && !hardDay) {
    const safety = state.safety;
    const seen = (safety.seen || 0) + 1;
    const nonAlone = (safety.nonAlone || 0) + (result !== 'plus' ? 1 : 0);
    if (nonAlone >= 3) {
      const fromLevel = clampLevel(safety.fromLevel);
      state.currentLevel = fromLevel;
      state.starsInLevel = 0;
      state.cleanRun = 0;
      state.fastStreak = 0;
      state.safety = null;
      state.returnedTo = fromLevel;
      return { state, event: 'return', from: fromLevel, to: fromLevel };
    }
    if (seen >= TRIALS_PER_LEVEL) {
      state.safety = null; // fenêtre terminée sans retour
    } else {
      state.safety = { ...safety, active: true, fromLevel: clampLevel(safety.fromLevel), seen, nonAlone };
    }
  } else if (!climbEnabled && state.safety) {
    state.safety = null; // réglage coupé : aucune surveillance de montée rapide
  }

  if (result === 'prompt' || result === 'minus') {
    state.cleanRun = 0;
    return { state, event: 'trial' };
  }

  // result === 'plus'
  state.cleanRun = (state.cleanRun || 0) + 1;
  const stars = state.starsInLevel + 1;

  if (state.currentLevel >= MAX_LEVEL) {
    state.starsInLevel = Math.min(stars, TRIALS_PER_LEVEL);
    return { state, event: 'star' };
  }
  if (stars < TRIALS_PER_LEVEL) {
    state.starsInLevel = stars;
    return { state, event: 'star' };
  }
  // Lot R (L R-15) : 5 étoiles ne suffisent plus sans 80 % d'autonomes sur les 10 derniers essais.
  // L'adulte voit le niveau tenir tranquillement en attendant les essais suivants.
  if (!canFinishLevel) {
    state.starsInLevel = TRIALS_PER_LEVEL;
    return { state, event: 'hold' };
  }

  // 5e réussite du niveau : le niveau est terminé.
  const fromLevel = state.currentLevel;
  const fast = climbEnabled && state.cleanRun >= TRIALS_PER_LEVEL;
  let next;
  if (fast) {
    const streak = (state.fastStreak || 0) + 1;
    if (streak >= 2) {
      // Deux montées rapides de suite : on saute au début de l'étape suivante.
      const stageStart = nextStageStart(fromLevel);
      // Dernière étape : +10 comme une montée rapide simple (L Q-05), jamais un saut sec à 1000.
      next = stageStart > fromLevel ? Math.min(MAX_LEVEL, stageStart) : Math.min(MAX_LEVEL, fromLevel + 10);
      state.fastStreak = 0;
    } else {
      next = Math.min(MAX_LEVEL, fromLevel + 10);
      state.fastStreak = streak;
    }
    state.safety = { active: true, fromLevel, seen: 0, nonAlone: 0 };
    state.returnedTo = null;
  } else {
    next = Math.min(MAX_LEVEL, fromLevel + 1);
    state.fastStreak = 0;
    state.safety = null;
    state.returnedTo = null;
  }
  state.currentLevel = next;
  state.maxUnlocked = Math.max(state.maxUnlocked, next);
  state.starsInLevel = 0;
  state.cleanRun = 0;
  state.totalCompleted = (state.totalCompleted || 0) + 1;
  return { state, event: 'levelup', fast, from: fromLevel, next };
}

// Saut manuel de l'adulte vers un niveau : garde les compteurs de réussites et les champs inconnus.
export function jumpLevelState(currentState, level) {
  const state = normalizeLevelState(currentState);
  const next = clampLevel(level);
  state.currentLevel = next;
  state.maxUnlocked = Math.max(state.maxUnlocked, next);
  state.starsInLevel = 0;
  state.cleanRun = 0;
  state.fastStreak = 0;
  state.safety = null;
  state.returnedTo = null;
  return state;
}
