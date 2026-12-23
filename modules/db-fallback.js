// db-fallback.js — Lot 1 / Tâche 4 (L1-07) : mode secours si IndexedDB se bloque.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : data.js, db.js, error-log.js, grid-layout.js, languages.js, child-profiles.js, util.js.
// API exportée : isFallbackMode, enableFallbackMode, disableFallbackMode, getFallbackCards, rememberDisplay, rememberedDisplay,
//   watchReturn, fallbackBannerElement, FALLBACK_BANNER_TEXT.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.STORAGE_QUOTA, LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-db-fallback.mjs, tools/test-lot-al-a02.mjs.
// Lot 1 / Tâche 4 (L1-07) : mode secours si IndexedDB se bloque.
// La voix de l'enfant ne doit jamais tomber en panne : si la base du téléphone ne répond pas
// (Safari iPhone, verrou de fichier), l'application affiche les cartes de départ et la synthèse
// vocale reste disponible. Aucun écran vide, aucune alerte rouge, aucun son d'échec.
import { defaultCards } from '../data.js';
import * as db from '../db.js';
import { perChildKey } from './child-profiles.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { GRID_SIZES, assignPositions } from './grid-layout.js';
import { LANGS } from './languages.js';
import { h } from './util.js';

export const FALLBACK_BANNER_TEXT = 'Mode secours : vos cartes reviendront au prochain démarrage.';

// Colonnes par défaut quand la base ne peut pas dire la taille choisie par le parent.
const FALLBACK_COLS = 4;

let fallbackActive = false;
let incidentLogged = false;
const prepared = new Map(); // taille de grille → cartes de départ placées

// Cartes de départ, sans photo ni voix propre : la parole passe par les mp3 livrés ou la voix du téléphone.
// assignPositions donne une place fixe (gridRow / gridCol) pour que la grille s'affiche tout de suite.
function buildFallbackCards(cols) {
  return assignPositions(defaultCards().map((card) => ({ ...card, audios: { ...(card.audios || {}) } })), cols);
}

export function isFallbackMode() {
  return fallbackActive;
}

// `cols` : taille de grille affichée. Sans elle, la taille gardée à part (rememberDisplay), sinon 4 (Lot AL, A02-25).
export function enableFallbackMode(reason, cols) {
  fallbackActive = true;
  db.lockCards(true); // Lot AL (A02-01) : les cartes de départ ne peuvent plus écraser celles de la famille
  if (!incidentLogged) {
    incidentLogged = true;
    const type = reason && reason.name === 'QuotaExceededError' ? LOG_TYPES.STORAGE_QUOTA : LOG_TYPES.JS_RUNTIME;
    // Détail technique fixe : ni prénom, ni phrase, ni identifiant de carte de la famille.
    logDiagnostic(type, 'idb_fallback_mode', { module: 'modules/db-fallback.js' });
  }
  return getFallbackCards(cols);
}

export function disableFallbackMode() {
  fallbackActive = false;
  db.lockCards(false);
}

export function getFallbackCards(cols = rememberedDisplay().cols || FALLBACK_COLS) {
  if (!prepared.has(cols)) prepared.set(cols, buildFallbackCards(cols));
  return prepared.get(cols).map((card) => ({ ...card, audios: { ...(card.audios || {}) } }));
}

// Lot AL (A02-25, A02-26) : la langue et la taille de grille sont recopiées hors de la base. Quand elle ne répond pas, un enfant qui
// parle darija garde la darija, et ses cartes gardent leurs colonnes. Rien d'autre n'est recopié.
const LANG_COPY = 'kalimati-lang';
const COLS_COPY = 'kalimati-cols';
const keep = (name, value) => { if (globalThis.KalimatiStorage?.getItem(name) !== String(value)) globalThis.KalimatiStorage.setItem(name, value); };
export function rememberDisplay({ lang, cols }) {
  if (fallbackActive) return;
  if (LANGS.some((item) => item.code === lang)) keep(perChildKey(LANG_COPY), lang);
  if (GRID_SIZES.includes(Number(cols))) keep(perChildKey(COLS_COPY), cols);
}
export function rememberedDisplay() {
  const lang = globalThis.KalimatiStorage?.getItem(perChildKey(LANG_COPY)) || '';
  const cols = Number(globalThis.KalimatiStorage?.getItem(perChildKey(COLS_COPY)));
  return { lang: LANGS.some((item) => item.code === lang) ? lang : '', cols: GRID_SIZES.includes(cols) ? cols : 0 };
}

// Lot AL (A02-38) : en mode secours, on regarde de temps en temps si la base répond. Si oui, et si l'enfant n'est pas en train de faire
// une phrase (`calm()`), ses vraies cartes reviennent : la page se recharge si la base est rapide ; sinon, ou si la page vient déjà d'être
// rechargée, `refresh()` remplace les cartes sur place. Jamais de rechargement en boucle.
const QUICK_MS = 2500;
const openedByReload = () => globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.type === 'reload';
export function watchReturn({ calm, refresh, reload = () => window.location.reload(), delay = 5000 }) {
  const again = () => { setTimeout(check, delay); };
  async function check() {
    if (!fallbackActive) return;
    if (!calm()) { again(); return; }
    const start = Date.now();
    try { await db.getAllCards(); } catch { again(); return; }
    if (!calm()) { again(); return; }
    if (Date.now() - start < QUICK_MS && !openedByReload()) { reload(); return; }
    disableFallbackMode();
    refresh();
  }
  again();
}

// Bandeau discret du mode parent. Renvoie null en mode enfant ou hors mode secours.
// Lot F (v10.76) : même message, avec un bouton « Réessayer » qui recharge l'application.
export function fallbackBannerElement({ parent = false } = {}) {
  if (!fallbackActive || !parent) return null;
  return h('div', { class: 'note fallback-banner', id: 'fallback-banner', role: 'status' },
    h('span', {}, FALLBACK_BANNER_TEXT),
    h('button', { type: 'button', class: 'btn ghost tiny', onclick: () => window.location.reload() }, '🔄 Réessayer'));
}

// Maquette X03 : le même incident, dit à l'enfant et à l'adulte sur l'écran Parler.
// Texte ambre (jamais rouge), aucune alerte sonore, les cartes de départ restent utilisables.
export const FALLBACK_NOTICE_TEXT = 'La mémoire du téléphone répond lentement. On montre les cartes de départ en attendant.';
export const FALLBACK_NOTE_TEXT = 'Aucune donnée n’est effacée. Vos cartes reviennent dès que le téléphone répond.';

export function fallbackNoticeElement() {
  if (!fallbackActive) return null;
  // Un seul bandeau à la fois : l'ancien message du parent dit la même chose.
  document.getElementById('fallback-banner')?.remove();
  return h('div', { class: 'note fallback-banner fallback-notice', id: 'fallback-notice', role: 'status' },
    h('span', { class: 'fallback-notice-icon', 'aria-hidden': 'true' }, '⚠'),
    h('span', { class: 'fallback-notice-text' }, FALLBACK_NOTICE_TEXT),
    h('button', { type: 'button', class: 'btn ghost tiny fallback-retry', onclick: () => window.location.reload() }, 'Réessayer'));
}
