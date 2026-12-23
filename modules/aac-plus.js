// aac-plus.js — Mots suivants proposés (appris localement) et toucher adapté.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js.
// API exportée : loadAacPlus, learnTap, suggestionsFor, trackPress, touchAllowed, touchSettingsBox, resetSuggestions, TREMOR_PX, steadyHandEnabled, echoPracticeEnabled…
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// v7.1 / v10.5 : Mots suivants proposés (appris localement sur les phrases de l'enfant) & Toucher adapté.
// - 4.62 · F11 : Option parentale « Demander 2 touchers sur ✕ pour tout effacer » (désactivée par défaut pour garder la croix ✕ en 1 toucher + ↩ 4 s).
// - 4.76 · C12 : Plafonnement de la taille de l'historique bigrammes (MAX_HISTORY_KEYS = 250) pour éviter toute croissance infinie.
import * as db from '../db.js';
import { h } from './util.js';

const HISTORY_KEY = 'aacHistory';
const TOUCH_KEY = 'touch';
const SAVE_DELAY_MS = 800;
const BIGRAM_WEIGHT = 10;
const MAX_HISTORY_KEYS = 250;

let history = { uni: {}, bi: {} };
let touch = { repeatMs: 0, holdMs: 0, scanMs: 0, confirmClear: false, steadyHand: false, echo: false };
let saveTimer = 0;
let lastTapAt = 0;

export async function loadAacPlus() {
  const [savedHistory, savedTouch] = await db.getSettings([HISTORY_KEY, TOUCH_KEY]);
  history = { uni: {}, bi: {}, ...(savedHistory || {}) };
  touch = { ...touch, ...(savedTouch || {}) };
}

// === [DEBUT MODIF v10.5 : 4.76 · C12 — Plafonnement de l'historique unigrammes/bigrammes] ===
function pruneHistoryMap(obj, maxKeys = MAX_HISTORY_KEYS) {
  const entries = Object.entries(obj || {});
  if (entries.length <= maxKeys) return obj;
  entries.sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0));
  return Object.fromEntries(entries.slice(0, maxKeys));
}
// === [FIN MODIF v10.5 : 4.76 · C12] ===

const persist = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => db.setSetting(HISTORY_KEY, history), SAVE_DELAY_MS);
};

// Une carte touchée par l'enfant (pas en mode « Je montre ») : on retient le mot et ce qui le précédait.
export function learnTap(previousId, card) {
  if (!card || !card.id) return;
  const followers = previousId ? (history.bi[previousId] || {}) : null;
  const nextUni = pruneHistoryMap({ ...history.uni, [card.id]: (history.uni[card.id] || 0) + 1 });
  const nextBi = previousId
    ? { ...history.bi, [previousId]: pruneHistoryMap({ ...followers, [card.id]: (followers[card.id] || 0) + 1 }, 40) }
    : history.bi;
  history = { uni: nextUni, bi: nextBi };
  persist();
}

// Jusqu'à n mots proposés après le dernier mot de la phrase.
export function suggestionsFor(strip, cards, n = 4) {
  if (!strip.length) return [];
  const byId = new Map(cards.filter((c) => !c.hidden).map((c) => [c.id, c]));
  const last = strip[strip.length - 1].card;
  const used = new Set(strip.map((item) => item.card.id));
  const score = new Map();
  Object.entries(history.bi[last.id] || {}).forEach(([id, count]) => score.set(id, count * BIGRAM_WEIGHT + (history.uni[id] || 0)));
  return [...score.entries()]
    .filter(([id]) => byId.has(id) && !used.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id]) => byId.get(id));
}

export const resetSuggestions = () => { history = { uni: {}, bi: {} }; return db.setSetting(HISTORY_KEY, history); };

// ---------- Toucher adapté ----------
// v10.15 (pépite 21) : anti-tremblement. Le doigt qui glisse de plus de 14 px entre l'appui
// et le relâchement ne choisit pas la carte : on évite les mots déclenchés par un tremblement.
export const TREMOR_PX = 14;
export const steadyHandEnabled = () => Boolean(touch.steadyHand);
export const echoPracticeEnabled = () => Boolean(touch.echo);
// Lot AL (A08-07, A08-51) : lus par tap-engine.js quand le doigt se pose, avant de faire partir la voix.
export const appuiDemande = () => Number(touch.holdMs) || 0;
export const repriseDemandee = () => Number(touch.repeatMs) || 0;

export function trackPress(el) {
  let downAt = 0;
  let start = null;
  el._movedPx = 0;
  el.addEventListener('pointerdown', (event) => {
    downAt = Date.now();
    start = [event.clientX, event.clientY];
    el._movedPx = 0;
  });
  el.addEventListener('pointermove', (event) => {
    if (!start) return;
    el._movedPx = Math.max(el._movedPx, Math.hypot(event.clientX - start[0], event.clientY - start[1]));
  });
  el.addEventListener('pointerup', () => { start = null; });
  el.addEventListener('pointercancel', () => { start = null; });
  return () => (downAt ? Date.now() - downAt : Number.MAX_SAFE_INTEGER);
}

export function touchAllowed(pressMs) {
  const now = Date.now();
  if (touch.repeatMs && now - lastTapAt < touch.repeatMs) return false;
  if (touch.holdMs && pressMs < touch.holdMs) return false;
  lastTapAt = now;
  return true;
}

const REPEAT_CHOICES = [[0, 'Non'], [600, '0,6 s'], [1200, '1,2 s']];
const HOLD_CHOICES = [[0, 'Toucher simple'], [300, 'Appui 0,3 s'], [600, 'Appui 0,6 s']];
const SCAN_CHOICES = [[0, 'Désactivé'], [1500, 'Rapide (1,5 s)'], [2500, 'Confort (2,5 s)'], [3500, 'Lent (3,5 s)']];
export const scanSpeed = () => Number(touch.scanMs) || 0;

// === [DEBUT MODIF v10.5 : 4.62 · F11 — Option de confirmation en 2 touchers sur la croix ✕] ===
export const clearConfirmNeeded = () => Boolean(touch.confirmClear);
// === [FIN MODIF v10.5 : 4.62 · F11] ===

export function touchSettingsBox() {
  const select = (key, choices) => h('select', {
    onchange: (e) => { touch = { ...touch, [key]: Number(e.target.value) }; db.setSetting(TOUCH_KEY, touch); },
  }, choices.map(([value, text]) => h('option', { value, selected: touch[key] === value }, text)));
  const confirmClearChk = h('input', {
    type: 'checkbox',
    checked: touch.confirmClear ? 'checked' : null,
    onchange: (e) => {
      touch = { ...touch, confirmClear: Boolean(e.target.checked) };
      db.setSetting(TOUCH_KEY, touch);
    },
  });
  // v10.15 : anti-tremblement (pépite 21) et mode écho (pépite 11).
  const steadyChk = h('input', {
    type: 'checkbox',
    checked: touch.steadyHand ? 'checked' : null,
    onchange: (e) => {
      touch = { ...touch, steadyHand: Boolean(e.target.checked) };
      db.setSetting(TOUCH_KEY, touch);
    },
  });
  const echoChk = h('input', {
    type: 'checkbox',
    checked: touch.echo ? 'checked' : null,
    onchange: (e) => {
      touch = { ...touch, echo: Boolean(e.target.checked) };
      db.setSetting(TOUCH_KEY, touch);
    },
  });
  return h('details', { class: 'card-box touch-box' }, h('summary', {}, '✋ Toucher adapté et mots proposés'),
    h('label', { class: 'check' }, 'Ignorer les touches répétées : ', select('repeatMs', REPEAT_CHOICES)),
    h('label', { class: 'check' }, 'Pour choisir un mot : ', select('holdMs', HOLD_CHOICES)),
    h('label', { class: 'check' }, '♿ Balayage visuel (Switch Scanning) : ', select('scanMs', SCAN_CHOICES)),
    h('label', { class: 'check' }, confirmClearChk, ' Demander 2 touchers sur ✕ pour vider la phrase (en plus du bouton ↩ d’annulation de 4 s)'),
    h('label', { class: 'check' }, steadyChk, ' 🖐️ Anti-tremblement : ne pas choisir une carte si le doigt glisse de plus de 14 px'),
    h('label', { class: 'check' }, echoChk, ' 🎧 Mode écho : après chaque mot, « À toi ! » pendant 2,5 s (imitation)'),
    h('p', { class: 'note' }, 'Les mots proposés sous la phrase sont appris localement sur cet appareil et ne quittent jamais le téléphone.'),
    h('button', { type: 'button', class: 'btn ghost tiny', onclick: async (e) => { await resetSuggestions(); e.target.textContent = 'Mots proposés remis à zéro ✔'; } }, 'Remettre les mots proposés à zéro'));
}
