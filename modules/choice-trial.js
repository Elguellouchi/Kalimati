// choice-trial.js — Branchement du moteur pur (trial-engine.js) sur les plateaux de choix et les essais.
// Lot R (v10.88) : positions équilibrées (L R-04), aides par cible (L R-05, R-06), latence et méta (L R-01),
// filtre anti-tremblement (L R-29), célébrations (L R-09, R-11), mot cible après la réponse (L R-12).
// Dépendances : db.js, util.js, error-log.js, trial-engine.js.
// État partagé : cache des états par objectif (miroir du réglage trialState:<objectif>, borné à 200 cibles).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (lecture/écriture du réglage seulement).
// Tests : tools/test-lot-r.mjs (partie pure) et e2e Lot R.

import * as db from '../db.js';
import { dayKey } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import {
  defaultTrialState, normalizeTrialState, balancedPosition, notePosition, helpDelayFor,
  applyTrial, errorlessOpacity, adjustErrorless,
} from './trial-engine.js';

const states = new Map();
const loaded = new Set();
const boards = new Map();
const lastTap = new Map();
const KEY = (goalId) => `trialState:${goalId}`;
let sessionLengthCache = 12;
try { db.getSetting('sessionLength').then((v) => { if (v !== undefined && v !== null) sessionLengthCache = Number(v) || 0; }).catch(() => { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_duree_seance_illisible', { module: 'modules/choice-trial.js', sev: 'warn' }); }); } catch (e) { sessionLengthCache = 12; }
export const sessionLengthFor = () => sessionLengthCache;
export const setSessionLengthFor = (n) => { sessionLengthCache = Math.max(0, Math.round(Number(n) || 0)); return db.setSetting('sessionLength', sessionLengthCache).catch(() => { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_duree_seance_non_enregistree', { module: 'modules/choice-trial.js', sev: 'warn' }); return sessionLengthCache; }); };

// Type d'aide par jeu (LR-06) : main (défaut), moins-images, sans-erreur.
// Réglage adulte enregistré dans le réglage local « helpTypes » (aucune table, aucune donnée nominative).
const HELP_TYPE_VALUES = ['main', 'moins-images', 'sans-erreur'];
let helpTypesCache = {};
try {
  db.getSetting('helpTypes').then((raw) => {
    if (raw && typeof raw === 'object') helpTypesCache = { ...raw };
  }).catch(() => { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_aide_jeux_illisible', { module: 'modules/choice-trial.js', sev: 'warn' }); });
} catch (e) { helpTypesCache = {}; }
export function helpTypeFor(goalId) {
  const t = helpTypesCache[String(goalId || '')];
  return HELP_TYPE_VALUES.includes(t) ? t : 'main';
}
export function setHelpTypeFor(goalId, type, { persist = true } = {}) {
  const id = String(goalId || '');
  const clean = HELP_TYPE_VALUES.includes(type) ? type : 'main';
  if (!id) return clean;
  if (clean === 'main') delete helpTypesCache[id];
  else helpTypesCache[id] = clean;
  if (persist) {
    db.setSetting('helpTypes', { ...helpTypesCache }).catch(() => {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_aide_jeu_non_enregistree', { module: 'modules/choice-trial.js', sev: 'warn' });
    });
  }
  return clean;
}

const now = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

export function getTrialState(goalId) {
  const id = String(goalId || 'default');
  if (!states.has(id)) {
    states.set(id, defaultTrialState());
    loadTrialState(id);
  }
  return states.get(id);
}

export async function loadTrialState(goalId) {
  const id = String(goalId || 'default');
  if (loaded.has(id)) return states.get(id);
  loaded.add(id);
  try {
    const raw = await db.getSetting(KEY(id));
    if (!states.has(id)) states.set(id, defaultTrialState());
    if (raw) {
      const cur = states.get(id);
      // Si un essai a déjà été joué avant la fin du chargement, on fusionne sans écraser.
      const base = cur && cur.trialCount > 0 ? cur : normalizeTrialState(raw);
      states.set(id, base);
    }
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_etat_essais_illisible', { module: 'modules/choice-trial.js', sev: 'warn' });
  }
  return states.get(id);
}

export function setTrialState(goalId, state) {
  const id = String(goalId || 'default');
  const clean = normalizeTrialState(state);
  states.set(id, clean);
  loaded.add(id);
  db.setSetting(KEY(id), clean).catch(() => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_etat_essais_non_enregistre', { module: 'modules/choice-trial.js', sev: 'warn' });
  });
  return clean;
}

const correctOf = (choices, index) => {
  if (Number.isInteger(index) && index >= 0 && choices[index]) return choices[index];
  return choices.find((c) => c && c.correct) || null;
};

// Identifiant de cible propre : jamais la chaîne « _ » ni un texte vide.
export const cleanTargetId = (value) => {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  return !s || s === '_' ? null : s;
};

// Clé de cible d'un choix : targetId, id, vkey, label, fr ou emoji ; sinon la cible passée par le plateau, sinon null.
export const targetKeyOf = (choice, fallbackTargetId = null) => {
  if (choice) {
    const raw = choice.targetId !== undefined && choice.targetId !== null ? choice.targetId
      : (choice.id !== undefined && choice.id !== null ? choice.id
        : (choice.vkey !== undefined && choice.vkey !== null ? choice.vkey
          : (choice.label || choice.fr || choice.emoji || '')));
    const key = cleanTargetId(raw);
    if (key) return key;
  }
  return cleanTargetId(fallbackTargetId);
};

// Réordonne un plateau pour équilibrer la position de la bonne réponse (LR-04).
// Retourne un nouveau tableau ; ne déplace jamais les cartes de la grille de communication.
export function prepareBoardChoices(goalId, choices, correctIndex, { assessment = false, stage = 1, kind = 'target', targetId = null } = {}) {
  const id = String(goalId || 'default');
  const list = Array.isArray(choices) ? choices.slice() : [];
  const correct = correctOf(list, correctIndex);
  if (!list.length) return list;
  const cIdx = list.indexOf(correct);
  const resolvedTargetId = targetKeyOf(correct, targetId);
  let ordered = list;
  let pos = cIdx;
  if (!assessment && cIdx >= 0 && list.length > 1) {
    let state = getTrialState(id);
    pos = balancedPosition(state, list.length, { rand: Math.random });
    const others = list.filter((_, i) => i !== cIdx);
    const rest = others.slice();
    ordered = [];
    for (let i = 0; i < list.length; i += 1) {
      if (i === pos) ordered.push(correct);
      else ordered.push(rest.shift());
    }
    state = notePosition(state, list.length, pos);
    states.set(id, state);
  }
  boards.set(id, {
    targetId: resolvedTargetId, pos, n: list.length, stage, kind, helpType: helpTypeFor(id),
    shownAt: now(), startedAt: now(), wrongTaps: 0, helped: false, helpDelayMs: 0, assessment,
  });
  return ordered;
}

export function markBoardShown(goalId) {
  const b = boards.get(String(goalId || 'default'));
  if (!b) return;
  b.shownAt = now();
  b.startedAt = b.shownAt;
  b.wrongTaps = 0;
}

// Filtre anti-tremblement (LR-29) : toucher < 400 ms après l'affichage ignoré ;
// second toucher sur la même image < 350 ms compté une seule fois. Ces touchers ne sont ni erreur ni réussite.
export function ignoreBoardTap(goalId, element) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  const t = now();
  // En vrai navigateur, l'élément est rattaché à la page : le filtre des 400 ms s'applique.
  if (b && element && element.isConnected && t - b.shownAt < 400) return true;
  const prev = lastTap.get(id);
  if (prev && prev.element === element && t - prev.at < 350) return true;
  lastTap.set(id, { element, at: t });
  return false;
}

export function boardWrongTap(goalId) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  if (!b) return null;
  b.wrongTaps += 1;
  if (b.helpType === 'sans-erreur') {
    const prev = b.targetId ? ((getTrialState(id).targets[b.targetId] || {}).errorless || 0) : 0;
    let level = prev;
    if (b.targetId) {
      const state = adjustErrorless(getTrialState(id), b.targetId, -1);
      states.set(id, state);
      level = state.targets[b.targetId] ? state.targets[b.targetId].errorless : 0;
    }
    return { targetId: b.targetId, level, protected: prev < 2 };
  }
  return null;
}

// Aide « sans-erreur » : une réussite fait monter l'affichage (35 % → 65 % → 100 %),
// une hésitation de plus de 6 s le fait redescendre doucement (LR-08).
export function boardCorrect(goalId) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  if (!b || b.helpType !== 'sans-erreur') return null;
  if (!b.targetId) return 0;
  const hesitated = b.shownAt && (now() - b.shownAt) > 6000;
  const state = adjustErrorless(getTrialState(id), b.targetId, hesitated ? -1 : +1);
  setTrialState(id, state);
  return state.targets[b.targetId] ? state.targets[b.targetId].errorless : 0;
}

export function boardErrorlessOpacity(goalId, targetId) {
  const key = cleanTargetId(targetId);
  if (!key) return errorlessOpacity(0);
  const t = getTrialState(goalId).targets[key];
  return errorlessOpacity(t ? t.errorless : 0);
}

// Délai d'aide du plateau : moteur (0, 2 s, 4 s, base ou aucun). baseMs vient des règles Lot A/Q.
export function boardHelpDelay(goalId, { baseMs = 0, stage = 1, scanning = false } = {}) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  const targetId = b ? b.targetId : null;
  const baseSec = baseMs > 0 ? baseMs / 1000 : null;
  const delay = helpDelayFor(getTrialState(id), targetId, { baseSec, stage, scanning });
  if (b) b.helpDelayMs = delay === null ? -1 : delay;
  return delay;
}

export function markBoardHelped(goalId, how = null) {
  const b = boards.get(String(goalId || 'default'));
  if (b) { b.helped = true; if (how) b.helpType = how; }
}

export function finishBoard(goalId, { choice = null } = {}) {
  const id = String(goalId || 'default');
  const b = boards.get(id);
  if (!b) return null;
  const t = now();
  const latencyMs = Math.max(0, Math.round(t - b.shownAt));
  const targetId = choice ? targetKeyOf(choice, b.targetId) : b.targetId;
  const out = {
    targetId, pos: b.pos, n: b.n, latencyMs, wrongTaps: b.wrongTaps,
    helpType: b.helpType, helpDelayMs: b.helpDelayMs, stage: b.stage, kind: b.kind,
    continued: t - b.shownAt > 12000, // contacteurs / regard : latence non fiable
  };
  return out;
}

export function consumeBoardMeta(goalId) {
  return finishBoard(goalId);
}

// Aperçu synchrone de la célébration pour le plateau (utilisé avant l'écriture en base).
export function previewCelebration(goalId, trial) {
  const res = applyTrial(getTrialState(goalId), trial);
  return res.celebration;
}

// Numéro de séance du jour et premier essai du jour pour cette cible (LR-01, LR-21).
export function sessionMeta(goalId, day, targetId = null) {
  const state = getTrialState(goalId);
  const same = state.session && state.session.day === day;
  const session = same ? state.session.n + 1 : 1;
  const key = cleanTargetId(targetId);
  if (key) {
    const t = state.targets[key];
    return { session, firstOfDay: !t || t.lastSeenDay !== day };
  }
  return { session, firstOfDay: !same || state.session.n === 0 };
}

// Enregistre l'essai dans l'état de la cible et calcule la célébration (LR-09, R-11).
export function observeRecordedTrial(trial) {
  if (!trial || !trial.goalId) return null;
  const meta = trial.meta || {};
  const id = String(trial.goalId);
  const targetId = cleanTargetId(meta.target) || cleanTargetId(trial.item);
  const day = trial.day || dayKey();
  const kind = meta.kind || 'target';
  const stage = Number(meta.stage) || 1;
  const hadError = meta.erred === true || meta.status === 'apres_erreur' || meta.afterError === true;
  const res = applyTrial(getTrialState(id), {
    targetId, result: trial.result, day, kind, stage, hadError,
    hardDay: meta.hardDay === true,
    form: meta.form || null,
  });
  states.set(id, res.state);
  db.setSetting(KEY(id), res.state).catch(() => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_etat_essais_non_enregistre', { module: 'modules/choice-trial.js', sev: 'warn' });
  });
  const celebration = res.celebration || { type: 'full', star: true, banner: true, confetti: 18 };
  if (typeof globalThis !== 'undefined') globalThis.__kaliCelebration = celebration;
  return celebration;
}

// Réinitialise le compteur de séance du jour (bouton « Encore »).
export function restartSession(goalId) {
  const id = String(goalId || 'default');
  const state = normalizeTrialState(getTrialState(id));
  state.session = { day: dayKey(), n: 0 };
  setTrialState(id, state);
  return state;
}

export function currentSessionCount(goalId) {
  const st = getTrialState(goalId);
  return st.session && st.session.day === dayKey() ? st.session.n : 0;
}

export function resetChoiceTrialCache() {
  states.clear(); loaded.clear(); boards.clear(); lastTap.clear();
}
