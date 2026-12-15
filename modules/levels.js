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
import { onTrial, profile } from './aba.js';
import { speak } from '../speech.js';
import { playClap } from '../media.js';
import {
  MAX_LEVEL, TRIALS_PER_LEVEL, STAGES, STAGE_STARTS, levelParams,
  previousStageStart, nextStageStart, followsLevel, normalizeLevelState, applyLevelTrial, jumpLevelState,
} from './level-engine.js';

export {
  MAX_LEVEL, TRIALS_PER_LEVEL, STAGES, STAGE_STARTS, JUMPS, clampLevel, stageOf, levelParams,
  previousStageStart, nextStageStart, LEVEL_FOLLOW_ONLINE_IDS, LEVEL_FOLLOW_NEXT_IDS, LEVEL_FOLLOW_ALWAYS_IDS, followsLevel,
  defaultLevelState, normalizeLevelState, applyLevelTrial, jumpLevelState,
} from './level-engine.js';

let levels = {};
const attempts = new Map(); // essais lancés dans le niveau en cours (pour varier sans répéter)
const listeners = new Set();

export async function loadLevels() { levels = (await db.getSetting('levels')) || {}; }
const save = () => db.setSetting('levels', JSON.parse(JSON.stringify(levels)));

export function levelOf(goalId) {
  return normalizeLevelState(levels[goalId]);
}

export function onLevelChange(listener) { listeners.add(listener); return () => listeners.delete(listener); }
const notify = (goalId, reason) => listeners.forEach((fn) => fn(goalId, levelOf(goalId), reason));

export function setLevel(goalId, level) {
  levels = { ...levels, [goalId]: jumpLevelState(levelOf(goalId), level) };
  attempts.set(goalId, 0);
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
onTrial((trial) => {
  if (!trial || !trial.goalId) return;
  const result = trial.result;
  if (result !== 'plus' && result !== 'prompt' && result !== 'minus') return;
  const current = levelOf(trial.goalId);
  const outcome = applyLevelTrial(current, result, { fastClimb: isFastClimbEnabled() });
  if (!outcome || outcome.event === 'ignored') return;
  levels = { ...levels, [trial.goalId]: outcome.state };
  if (outcome.event === 'levelup' || outcome.event === 'return') attempts.set(trial.goalId, 0);
  save();
  if (outcome.event === 'levelup') celebrate(outcome.from, outcome.next);
  notify(trial.goalId, outcome.event);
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
