// levels.js — Progression à 1 000 niveaux, un parcours par objectif du PEI.
// v10.86 (Lot P) : la logique pure vit dans level-engine.js (paliers, montée rapide, filet de sécurité).
// Dépendances : db.js, util.js, aba.js, speech.js, media.js, level-engine.js.
// API exportée : loadLevels, levelOf, onLevelChange, setLevel, seeded, nextTrialRandom, rShuffle,
//   rPick, rSample, rInt, levelHeader, isFastClimbEnabled, setFastClimb,
//   MAX_LEVEL, TRIALS_PER_LEVEL, STAGES, STAGE_STARTS, JUMPS, clampLevel, stageOf, levelParams,
//   previousStageStart, nextStageStart, LEVEL_FOLLOW_ONLINE_IDS, LEVEL_FOLLOW_NEXT_IDS, LEVEL_FOLLOW_ALWAYS_IDS, followsLevel,
//   defaultLevelState, normalizeLevelState, applyLevelTrial, jumpLevelState.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux et les tests Node du moteur pur.
import * as db from '../db.js';
import { h, btn } from './util.js';
import { onTrial, onTrialCorrection, profile } from './aba.js';
import { speak } from '../speech.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { playClap } from '../media.js';
import {
  MAX_LEVEL, TRIALS_PER_LEVEL, STAGES, STAGE_STARTS, levelParams,
  previousStageStart, nextStageStart, followsLevel, normalizeLevelState, applyLevelTrial, jumpLevelState,
  stageOf, defaultLevelState,
} from './level-engine.js';
import { levelGate, stageGate, stepDown, countDistinctTargets } from './trial-engine.js';

export {
  MAX_LEVEL, TRIALS_PER_LEVEL, STAGES, STAGE_STARTS, JUMPS, clampLevel, stageOf, levelParams,
  previousStageStart, nextStageStart, LEVEL_FOLLOW_ONLINE_IDS, LEVEL_FOLLOW_NEXT_IDS, LEVEL_FOLLOW_ALWAYS_IDS, followsLevel,
  defaultLevelState, normalizeLevelState, applyLevelTrial, jumpLevelState,
} from './level-engine.js';

let levels = {};
const attempts = new Map(); // essais lancés dans le niveau en cours (pour varier sans répéter)
const listeners = new Set();
// Lot R (L R-02, R-15, R-16, R-20) : mémoire des essais récents, instantanés avant essai et compteurs de changement.
const recentByGoal = new Map();
const snapshotBefore = new Map();
const correctionApplied = new Set();
const trialsSinceChange = new Map();

export async function loadLevels() {
  levels = (await db.getSetting('levels')) || {};
  try {
    const all = await db.getAllTrials();
    const last = new Map();
    (all || []).forEach((t) => {
      if (!t || !t.goalId) return;
      const list = last.get(t.goalId) || [];
      list.push(t);
      if (list.length > 60) list.shift();
      last.set(t.goalId, list);
    });
    last.forEach((list, goalId) => recentByGoal.set(goalId, list.sort((a, b) => (a.ts || 0) - (b.ts || 0))));
  } catch (e) { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_essais_recents_illisibles', { module: 'modules/levels.js', sev: 'warn' }); }
}
const save = () => db.setSetting('levels', JSON.parse(JSON.stringify(levels)));

export function levelOf(goalId) {
  return normalizeLevelState(levels[goalId]);
}

export function onLevelChange(listener) { listeners.add(listener); return () => listeners.delete(listener); }
const notify = (goalId, reason) => listeners.forEach((fn) => fn(goalId, levelOf(goalId), reason));

export function setLevel(goalId, level) {
  levels = { ...levels, [goalId]: jumpLevelState(levelOf(goalId), level) };
  attempts.set(goalId, 0);
  trialsSinceChange.set(goalId, 0);
  save();
  notify(goalId, 'jump');
}

// Réglage « Montée rapide » : actif par défaut. Le dashboard enregistre ensuite le profil.
export function isFastClimbEnabled() {
  return profile.fastClimb !== false;
}
export function setFastClimb(enabled) {
  profile.fastClimb = enabled !== false;
  return profile.fastClimb;
}

// Douce célébration, sans flash ni bruit fort.
function celebrate(fromLevel, nextLevel) {
  const toast = h('div', { class: 'level-toast', role: 'status' }, `🌟 Niveau ${fromLevel} terminé ! Passage au niveau ${nextLevel}`);
  document.body.append(toast);
  playClap();
  speak(`Bravo ! Niveau ${fromLevel} terminé.`);
  setTimeout(() => toast.classList.add('out'), 2600);
  setTimeout(() => toast.remove(), 3400);
}

// Chaque essai (autonome, avec aide ou non réussi) passe par le moteur pur.
// Lot R : porte de niveau (80 % sur 10 essais), porte de palier (90 % sur 2 jours),
// retour en arrière doux (LR-20) et correction d'un essai comptée une seule fois (LR-02).
function remember(goalId, trial) {
  const list = (recentByGoal.get(goalId) || []).filter((t) => t.id !== trial.id);
  list.push(trial);
  if (list.length > 60) list.shift();
  recentByGoal.set(goalId, list.sort((a, b) => (a.ts || 0) - (b.ts || 0)));
  return list;
}

function applyOne(goalId, trial, { corrected = false } = {}) {
  const result = trial.result;
  if (result !== 'plus' && result !== 'prompt' && result !== 'minus') return;
  const current = levelOf(goalId);
  if (!corrected) snapshotBefore.set(`${goalId}|${trial.id}`, JSON.parse(JSON.stringify(current)));
  const list = remember(goalId, trial);
  const gate = levelGate(list);
  const outcome = applyLevelTrial(current, result, { fastClimb: isFastClimbEnabled(), canFinishLevel: gate.canFinishLevel, hardDay: Boolean(trial.meta && trial.meta.hardDay === true) });
  if (!outcome || outcome.event === 'ignored') return;
  let state = outcome.state;
  let event = outcome.event;
  let from = outcome.from;
  let next = outcome.next;
  // Porte de palier (LR-16) : on ne monte pas d'étape sans 90 % seul sur 2 jours différents.
  if (event === 'levelup') {
    const beforeStage = stageOf(current.currentLevel).index;
    const afterStage = stageOf(state.currentLevel).index;
    if (afterStage > beforeStage) {
      const byDay = {};
      list.forEach((t) => { if (t && t.day) (byDay[t.day] = byDay[t.day] || []).push(t); });
      // R-bis défaut 3 : cibles réelles vues sur 30 jours (meta.target), au moins 1.
      const targetsInGame = countDistinctTargets(list, { days: 30, day: trial.day || null });
      if (!stageGate(byDay, { targetsInGame }).canChangeStage) {
        state = { ...state, currentLevel: current.currentLevel, starsInLevel: TRIALS_PER_LEVEL, fastStreak: 0, safety: null };
        event = 'hold-stage';
      }
    }
  }
  // Retour en arrière doux (LR-20), jamais un jour difficile.
  const hardDay = Boolean(trial.meta && trial.meta.hardDay === true);
  if (event === 'star' || event === 'hold' || event === 'levelup') {
    if (!hardDay && !(state.safety && state.safety.active)) {
      const since = (trialsSinceChange.get(goalId) || 0) + 1;
      trialsSinceChange.set(goalId, since);
      const down = stepDown(list, {
        currentLevel: state.currentLevel,
        stageStart: stageOf(state.currentLevel).start,
        trialsSinceChange: since,
        afterImageWithdrawal: false,
      });
      if (down.down) {
        state = { ...state, currentLevel: down.to, starsInLevel: 0, cleanRun: 0, fastStreak: 0, safety: null, returnedTo: down.to };
        event = 'stepdown';
        trialsSinceChange.set(goalId, 0);
      }
    }
  }
  levels = { ...levels, [goalId]: state };
  if (event === 'levelup' || event === 'return' || event === 'stepdown' || event === 'hold-stage') attempts.set(goalId, 0);
  if (event === 'levelup' || event === 'stepdown') trialsSinceChange.set(goalId, 0);
  save();
  if (event === 'levelup') celebrate(from, next);
  if (event === 'stepdown') {
    try {
      const toast = h('div', { class: 'level-toast', role: 'status' }, `🌱 On consolide au niveau ${state.currentLevel}, sans se presser.`);
      document.body.append(toast);
      setTimeout(() => toast.classList.add('out'), 2600);
      setTimeout(() => toast.remove(), 3400);
    } catch (e) { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_toast_niveau_sans_dom', { module: 'modules/levels.js', sev: 'warn' }); }
  }
  notify(goalId, event);
}

onTrial((trial) => {
  if (!trial || !trial.goalId) return;
  const key = `${trial.goalId}|${trial.id}|${trial.meta && trial.meta.corrigeLe}`;
  if (trial.meta && trial.meta.corrige && correctionApplied.has(key)) return;
  if (trial.meta && trial.meta.corrige) correctionApplied.add(key);
  applyOne(trial.goalId, trial, { corrected: Boolean(trial.meta && trial.meta.corrige) });
});

// Correction d'un essai (LR-02) : on repart de l'état d'avant l'essai et on réapplique la nouvelle note, une seule fois.
onTrialCorrection(({ trial }) => {
  if (!trial || !trial.goalId) return;
  const goalId = trial.goalId;
  const key = `${goalId}|${trial.id}|${trial.meta && trial.meta.corrigeLe}`;
  if (correctionApplied.has(key)) return;
  correctionApplied.add(key);
  const before = snapshotBefore.get(`${goalId}|${trial.id}`);
  if (before) levels = { ...levels, [goalId]: normalizeLevelState(before) };
  const list = remember(goalId, trial);
  const gate = levelGate(list);
  const outcome = applyLevelTrial(levelOf(goalId), trial.result, { fastClimb: isFastClimbEnabled(), canFinishLevel: gate.canFinishLevel, hardDay: Boolean(trial.meta && trial.meta.hardDay === true) });
  if (!outcome || outcome.event === 'ignored') { save(); return; }
  levels = { ...levels, [goalId]: outcome.state };
  save();
  if (outcome.event === 'levelup') celebrate(outcome.from, outcome.next);
  notify(goalId, outcome.event);
});

// ---------- Hasard déterministe : (objectif, niveau, essai) donne toujours la même combinaison ----------
function hash(text) {
  let x = 2166136261;
  for (let i = 0; i < text.length; i += 1) { x ^= text.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}

export function seeded(seedText) {
  let a = hash(seedText);
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Générateur de l'essai suivant : varie à chaque essai, sans répétition à l'intérieur d'un niveau.
export function nextTrialRandom(goalId) {
  const level = levelOf(goalId).currentLevel;
  const n = attempts.get(goalId) || 0;
  attempts.set(goalId, n + 1);
  return seeded(`${goalId}|${level}|${n}`);
}

export const rPick = (rand, items) => items[Math.floor(rand() * items.length)];
export function rShuffle(rand, items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
  return copy;
}
export const rSample = (rand, items, n) => rShuffle(rand, items).slice(0, n);
export const rInt = (rand, min, max) => min + Math.floor(rand() * (max - min + 1));

// ---------- Bandeau « 🌟 Niveau X / 1000 » en haut de chaque exercice ----------
export function levelHeader(goalId, onChange, options = {}) {
  const box = h('div', { class: 'level-bar' });
  const draw = () => {
    const s = levelOf(goalId);
    const p = levelParams(s.currentLevel);
    const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    const follows = followsLevel(goalId, online);
    const jump = (n) => { setLevel(goalId, n); if (onChange) onChange(); };
    const children = [];
    children.push(h('div', { class: 'level-main' },
      h('strong', { class: 'level-badge' }, `🌟 Niveau ${s.currentLevel} / ${MAX_LEVEL}`),
      h('span', { class: `net ${online ? 'on' : 'off'}` }, online ? '🌐 Mode connecté enrichi' : '📴 Mode hors ligne'),
      h('span', { class: 'level-stars', role: 'status', 'aria-live': 'polite', 'aria-label': `${s.starsInLevel} réussites sur ${TRIALS_PER_LEVEL}` },
        Array.from({ length: TRIALS_PER_LEVEL }, (_, i) => (i < s.starsInLevel ? '⭐' : '☆')).join(' ')),
      h('small', { class: 'note' }, p.stageName)));
    if (follows) {
      const input = h('input', { type: 'number', min: 1, max: MAX_LEVEL, value: s.currentLevel, 'aria-label': 'Aller au niveau' });
      input.onchange = () => jump(input.value);
      const select = h('select', { 'aria-label': 'Paliers', onchange: (e) => { if (e.target.value) jump(e.target.value); } },
        h('option', { value: '' }, '🎚️ Palier'),
        STAGE_STARTS.map((n, i) => h('option', { value: n }, `${n} · ${STAGES[i].name}`)));
      children.push(h('div', { class: 'level-tools' },
        btn('◀ Palier précédent', () => jump(previousStageStart(s.currentLevel)), 'ghost tiny'),
        select,
        btn('Palier suivant ▶', () => jump(nextStageStart(s.currentLevel)), 'ghost tiny'),
        input));
    } else {
      // P-05 : ce jeu ne dépend pas du niveau, on le dit clairement à l'adulte.
      children.push(h('div', { class: 'level-tools' },
        h('small', { class: 'note level-not-following' }, 'Ce jeu ne change pas encore avec le niveau.')));
    }
    const fixed = Number(options && options.fixedChoices);
    if ([2, 3, 4].includes(fixed)) {
      children.push(h('small', { class: 'note level-fixed-note' }, `Nombre d'images fixé à ${fixed} dans les réglages.`));
    }
    if (s.returnedTo !== null && s.returnedTo !== undefined) {
      children.push(h('small', { class: 'note level-return-note' }, `Retour au niveau ${s.returnedTo} pour consolider.`));
    }
    box.replaceChildren(...children);
  };
  draw();
  const off = onLevelChange((id) => { if (id === goalId) draw(); });
  const net = () => draw();
  window.addEventListener('online', net);
  window.addEventListener('offline', net);
  box.cleanup = () => { off(); window.removeEventListener('online', net); window.removeEventListener('offline', net); };
  return box;
}
