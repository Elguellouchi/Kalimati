// auto-rating.js — Cotation automatique d'un essai à partir de ce qui s'est vraiment passé dans le jeu.
// Dépendances : choice-trial.js (fête de l'essai), error-log.js, util.js ; aba.js et widgets.js (imports dynamiques,
//   pour que le calcul reste testable sans base).
// API exportée : OUTCOME_STATUS, normalizeOutcome, cotationFromOutcome, rateFromOutcome, finEssai, outcomeFromErrors.
// État partagé : globalThis.__kaliCelebration, la fête du dernier essai, lue par autoNext (widgets.js).
// Journal erreurs : widgets indisponible, essai non enregistré.
// Tests : tools/test-lot-n1.mjs, tools/test-lot-al-a10.mjs.
//
// Lot AL (A10-11, A11-14) — FIN D'UN ESSAI DANS UN JEU SANS PLATEAU D'IMAGES (ordre, mémoire, tri, consignes, puzzle) :
//   la fête montrée doit être celle de l'essai qui vient de finir. Dans la même action que le dernier toucher :
//     const fete = finEssai(goalId, outcomeFromErrors(errors), { item, meta });   // enregistre l'essai, rend sa fête
//     after.replaceChildren(autoNext(next, { celebration: fete }));
//   Un jeu qui appelle encore rateFromOutcome(…) puis autoNext(next) dans la même action montre aussi la bonne fête :
//   rateFromOutcome la pose tout de suite, avant toute attente. Avec un choiceBoard, ne rien changer : le plateau
//   calcule déjà sa fête (outcome.gameId est rempli).
//
// Règle de cotation (décision du lot N1) :
//   - l'enfant réussit sans aucune aide ni erreur  -> 'plus'  (autonome, score 1)
//   - l'aide visuelle s'est affichée AVANT l'erreur puis réussite -> 'prompt' (avec aide, score 0,5)
//   - l'enfant s'est trompé au moins une fois      -> 'minus' (non réussi, meta.erred = true, score 0)
// Une seule ligne d'essai par essai de jeu : rateFromOutcome remplace l'ancien recordTrial
// simplifié et demande à recordTrial de ne pas relire l'aide en attente ({ skipOutcome: true }).

import { previewCelebration } from './choice-trial.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { dayKey } from './util.js';

export const OUTCOME_STATUS = Object.freeze({
  PREMIER: 'premier_coup',
  AIDE: 'avec_aide',
  ERREUR: 'apres_erreur',
});

// Nombre d'erreurs sûr (0 par défaut).
const count = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

// Met un résultat de jeu sous une forme unique : { erred, helped, status, errors }.
// Accepte l'objet fourni par choiceBoard (3e argument de onAnswer) ou un objet écrit à la main.
export function normalizeOutcome(outcome = {}) {
  const safe = outcome && typeof outcome === 'object' ? outcome : {};
  const errors = count(safe.errors);
  // Une erreur l'emporte toujours : l'essai est non réussi, même si l'aide s'était affichée avant.
  const erred = Boolean(safe.erred) || errors > 0 || safe.status === OUTCOME_STATUS.ERREUR;
  // L'aide ne compte que s'il n'y a pas eu d'erreur (sinon c'est « après erreur »).
  const helped = !erred && (Boolean(safe.helped) || safe.status === OUTCOME_STATUS.AIDE);
  const status = erred ? OUTCOME_STATUS.ERREUR : (helped ? OUTCOME_STATUS.AIDE : OUTCOME_STATUS.PREMIER);
  return { erred, helped, status, errors };
}

// Fonction pure : résultat de jeu -> cotation enregistrée dans la table « trials ».
// Renvoie { result, prompt, meta } ; ne touche ni au réseau, ni à la base.
export function cotationFromOutcome(outcome = {}) {
  const state = normalizeOutcome(outcome);
  if (state.erred) {
    return {
      result: 'minus',
      prompt: null,
      meta: { auto: true, status: OUTCOME_STATUS.ERREUR, erred: true, score: 0, errors: state.errors },
    };
  }
  if (state.helped) {
    return {
      result: 'prompt',
      prompt: (outcome && outcome.prompt) || 'aide-visuelle',
      meta: { auto: true, status: OUTCOME_STATUS.AIDE, aide: 'avec_aide', helped: true, score: 0.5 },
    };
  }
  return {
    result: 'plus',
    prompt: null,
    meta: { auto: true, status: OUTCOME_STATUS.PREMIER, score: 1 },
  };
}

// Résultat simple pour les jeux sans choiceBoard : nombre d'erreurs relevé par le jeu.
export function outcomeFromErrors(errors = 0) {
  const n = count(errors);
  return { erred: n > 0, helped: false, errors: n, status: n > 0 ? OUTCOME_STATUS.ERREUR : OUTCOME_STATUS.PREMIER, score: n > 0 ? 0 : 1 };
}

// Import différé : le calcul pur ci-dessus se teste sous Node sans IndexedDB.
let recordTrialLoader = null;
function loadRecordTrial() {
  if (!recordTrialLoader) recordTrialLoader = import('./aba.js').then((mod) => mod.recordTrial);
  return recordTrialLoader;
}

// Efface l'aide en attente de choiceBoard pour éviter qu'elle ne recote un essai suivant.
// Si widgets.js ne se charge pas, il n'y a rien à effacer : on le note au journal et on continue.
async function clearPendingOutcome(goalId) {
  let widgets;
  try {
    widgets = await import('./widgets.js');
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_widgets_indisponible_pour_effacer_aide', { module: 'modules/auto-rating.js', sev: 'warn' });
    return;
  }
  if (typeof widgets.consumeLastChoiceOutcome === 'function') widgets.consumeLastChoiceOutcome(goalId);
}

// Fête d'un essai de jeu sans plateau, calculée tout de suite avec les mêmes règles que l'essai enregistré
// (étape, genre, bravo égal, aide, erreur).
function feteDeLEssai(goalId, cotation, item, meta) {
  const infos = meta || {};
  return previewCelebration(goalId, {
    targetId: infos.target || item, result: cotation.result, day: dayKey(),
    kind: infos.kind || 'target', stage: Number(infos.stage) || 1, hadError: cotation.meta.erred === true,
  });
}

// La fête attend l'autoNext du jeu, appelé dans la même action ou juste après l'écriture de l'essai. Si le jeu n'en
// montre pas (essai raté, atelier quitté), elle s'efface : elle ne doit jamais servir à un autre jeu.
const FETE_MS = 1500;
function poserFete(fete) {
  globalThis.__kaliCelebration = fete;
  const minuteur = setTimeout(() => { if (globalThis.__kaliCelebration === fete) globalThis.__kaliCelebration = null; }, FETE_MS);
  if (minuteur && typeof minuteur.unref === 'function') minuteur.unref(); // tests Node : ne retient pas la fin du programme
}

// Lot AL (A11-14) : fin d'un essai sans plateau d'images. Enregistre l'essai et rend la fête à passer à autoNext.
export function finEssai(goalId, outcome, { item = null, meta = {} } = {}) {
  const fete = feteDeLEssai(goalId, cotationFromOutcome(outcome), item, meta);
  rateFromOutcome(goalId, outcome, { item, meta })
    .catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_essai_non_enregistre', { module: 'modules/auto-rating.js', sev: 'error' }));
  return fete;
}

// Enregistre l'essai coté automatiquement. Même table « trials », mêmes champs qu'avant :
// goalId, item, result, prompt, meta (avec meta.auto = true), intervenant, environment, reinforcer.
export async function rateFromOutcome(goalId, outcome, { item = null, meta = {} } = {}) {
  const cotation = cotationFromOutcome(outcome);
  // Lot AL (A10-11) : avant toute attente, sinon autoNext montrait la fête de l'essai d'avant.
  if (!(outcome && outcome.gameId)) poserFete(feteDeLEssai(goalId, cotation, item, meta));
  const recordTrial = await loadRecordTrial();
  const trial = await recordTrial(goalId, cotation.result, {
    item,
    prompt: cotation.prompt,
    // meta du jeu d'abord, cotation ensuite : auto / status / score ne peuvent pas être écrasés.
    meta: { ...(meta || {}), ...cotation.meta },
    skipOutcome: true,
  });
  await clearPendingOutcome(goalId);
  return trial;
}
