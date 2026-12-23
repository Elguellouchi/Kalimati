// aac-plus.js — Mots suivants proposés (appris localement) et toucher adapté.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, garder-reglage.js.
// API exportée : loadAacPlus, learnTap, suggestionsFor, trackPress, touchAllowed, touchSettingsBox, resetSuggestions, TREMOR_PX, steadyHandEnabled, echoPracticeEnabled…
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (réglage non gardé, par garder-reglage.js).
// Tests : tools/test-lot-al-a08.mjs, tools/test-lot-al-a09.mjs.
// v7.1 / v10.5 : Mots suivants proposés (appris localement sur les phrases de l'enfant) & Toucher adapté.
// - 4.62 · F11 : Option parentale « Demander 2 touchers sur ✕ pour tout effacer » (désactivée par défaut pour garder la croix ✕ en 1 toucher + ↩ 4 s).
// - 4.76 · C12 : Plafonnement de la taille de l'historique bigrammes (MAX_HISTORY_KEYS = 250) pour éviter toute croissance infinie.
import * as db from '../db.js';
import { h } from './util.js';
import { garderReglage, PAS_ENREGISTRE } from './garder-reglage.js';

const HISTORY_KEY = 'aacHistory';
const TOUCH_KEY = 'touch';
const SAVE_DELAY_MS = 800;
const BIGRAM_WEIGHT = 10;
const MAX_HISTORY_KEYS = 250;
const MAX_FOLLOWERS = 40;
const MODULE = 'modules/aac-plus.js';

let history = { uni: {}, bi: {} };
let touch = { repeatMs: 0, holdMs: 0, scanMs: 0, confirmClear: false, steadyHand: false, echo: false };
let saveTimer = 0;
let lastTapAt = -Infinity; // horloge de la page (performance.now) : l'heure du téléphone peut reculer (A09-33)
let appris = []; // touchers [mot d'avant, mot] pas encore écrits dans la base
let ecriture = Promise.resolve(); // une seule écriture à la fois : un toucher n'est jamais compté deux fois
let remises = 0; // change à chaque remise à zéro

const objet = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const propre = (saved) => ({ uni: objet(objet(saved).uni), bi: objet(objet(saved).bi) });

export async function loadAacPlus() {
  const [savedHistory, savedTouch] = await db.getSettings([HISTORY_KEY, TOUCH_KEY]);
  history = appris.reduce(apprendre, propre(savedHistory));
  touch = { ...touch, ...objet(savedTouch) };
}

// === [DEBUT MODIF v10.5 : 4.76 · C12 — Plafonnement de l'historique unigrammes/bigrammes] ===
// Lot AL (A09-32) : un mot de plus. Le mot touché va à la fin (le plus récent) et n'est jamais celui qu'on retire : on
// retire le moins dit, et le plus ancien à égalité. Avant, le 41e mot était jeté à chaque fois et jamais appris.
function ajouter(compte, id, max) {
  const suite = { ...compte };
  delete suite[id];
  const entrees = [...Object.entries(suite), [id, (Number(compte[id]) || 0) + 1]];
  while (entrees.length > max) {
    let moins = 0;
    for (let i = 1; i < entrees.length - 1; i += 1) if ((Number(entrees[i][1]) || 0) < (Number(entrees[moins][1]) || 0)) moins = i;
    entrees.splice(moins, 1);
  }
  return Object.fromEntries(entrees);
}
// === [FIN MODIF v10.5 : 4.76 · C12] ===

function apprendre({ uni, bi }, [avant, id]) {
  return { uni: ajouter(uni, id, MAX_HISTORY_KEYS), bi: avant ? { ...bi, [avant]: ajouter(objet(bi[avant]), id, MAX_FOLLOWERS) } : bi };
}

// Lot AL (A09-04, A09-62) : seuls les nouveaux touchers sont ajoutés à ce qui est gardé. Avant, toute la mémoire de la page
// était réécrite : elle effaçait des mots revenus d'une synchro, ou tout l'historique s'il n'avait pas pu être lu.
async function ecrireAppris() {
  const lot = appris;
  const tour = remises;
  if (!lot.length) return;
  let ecrit = null;
  if (!await garderReglage(HISTORY_KEY, (garde) => { ecrit = lot.reduce(apprendre, propre(garde)); return ecrit; }, { module: MODULE })) return; // reste dans « appris » : repris au toucher suivant
  if (tour !== remises) return; // remis à zéro pendant l'écriture
  appris = appris.filter((x) => !lot.includes(x));
  history = appris.reduce(apprendre, ecrit);
}
const persist = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { ecriture = ecriture.then(ecrireAppris); }, SAVE_DELAY_MS);
};

// Une carte touchée par l'enfant (pas en mode « Je montre ») : on retient le mot et ce qui le précédait.
export function learnTap(previousId, card) {
  if (!card || !card.id) return;
  const toucher = [previousId || null, card.id];
  history = apprendre(history, toucher);
  appris = [...appris, toucher].slice(-MAX_HISTORY_KEYS);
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

export const resetSuggestions = () => {
  clearTimeout(saveTimer);
  remises += 1;
  appris = [];
  history = { uni: {}, bi: {} };
  return garderReglage(HISTORY_KEY, { uni: {}, bi: {} }, { module: MODULE });
};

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
  let downAt = null;
  let start = null;
  el._movedPx = 0;
  el.addEventListener('pointerdown', (event) => {
    downAt = performance.now();
    start = [event.clientX, event.clientY];
    el._movedPx = 0;
  });
  el.addEventListener('pointermove', (event) => {
    if (!start) return;
    el._movedPx = Math.max(el._movedPx, Math.hypot(event.clientX - start[0], event.clientY - start[1]));
  });
  el.addEventListener('pointerup', () => { start = null; });
  el.addEventListener('pointercancel', () => { start = null; });
  return () => (downAt === null ? Number.MAX_SAFE_INTEGER : performance.now() - downAt);
}

// Retient l'heure du toucher quand il est accepté : tap-engine.js l'appelle en dernier.
export function touchAllowed(pressMs) {
  const now = performance.now();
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
  const note = h('p', { class: 'note', role: 'status' });
  // Seul le réglage touché est écrit : les autres gardent la valeur du téléphone, même si la page ne les a pas lus.
  const regler = (patch) => { touch = { ...touch, ...patch }; return garderReglage(TOUCH_KEY, (garde) => ({ ...objet(garde), ...patch }), { note, module: MODULE }); };
  const select = (key, choices) => h('select', {
    onchange: (e) => { void regler({ [key]: Number(e.target.value) }); },
  }, choices.map(([value, text]) => h('option', { value, selected: touch[key] === value }, text)));
  const check = (key) => h('input', { type: 'checkbox', checked: touch[key] ? 'checked' : null, onchange: (e) => { void regler({ [key]: Boolean(e.target.checked) }); } });
  // v10.15 : anti-tremblement (pépite 21) et mode écho (pépite 11).
  return h('details', { class: 'card-box touch-box' }, h('summary', {}, '✋ Toucher adapté et mots proposés'),
    h('label', { class: 'check' }, 'Ignorer les touches répétées : ', select('repeatMs', REPEAT_CHOICES)),
    h('label', { class: 'check' }, 'Pour choisir un mot : ', select('holdMs', HOLD_CHOICES)),
    h('label', { class: 'check' }, '♿ Balayage visuel (Switch Scanning) : ', select('scanMs', SCAN_CHOICES)),
    h('label', { class: 'check' }, check('confirmClear'), ' Demander 2 touchers sur ✕ pour vider la phrase (en plus du bouton ↩ d’annulation de 4 s)'),
    h('label', { class: 'check' }, check('steadyHand'), ' 🖐️ Anti-tremblement : ne pas choisir une carte si le doigt glisse de plus de 14 px'),
    h('label', { class: 'check' }, check('echo'), ' 🎧 Mode écho : après chaque mot, « À toi ! » pendant 2,5 s (imitation)'),
    note,
    h('p', { class: 'note' }, 'Les mots proposés sous la phrase sont appris localement sur cet appareil et ne quittent jamais le téléphone.'),
    h('button', { type: 'button', class: 'btn ghost tiny', onclick: async (e) => { const bouton = e.target; bouton.textContent = await resetSuggestions() ? 'Mots proposés remis à zéro ✔' : PAS_ENREGISTRE; } }, 'Remettre les mots proposés à zéro'));
}
