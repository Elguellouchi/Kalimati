// db-fallback.js — Lot 1 / Tâche 4 (L1-07) : mode secours si IndexedDB se bloque.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : data.js, error-log.js, grid-layout.js, util.js.
// API exportée : isFallbackMode, enableFallbackMode, getFallbackCards, fallbackBannerElement, FALLBACK_BANNER_TEXT.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.STORAGE_QUOTA, LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-db-fallback.mjs.
// Lot 1 / Tâche 4 (L1-07) : mode secours si IndexedDB se bloque.
// La voix de l'enfant ne doit jamais tomber en panne : si la base du téléphone ne répond pas
// (Safari iPhone, verrou de fichier), l'application affiche les cartes de départ et la synthèse
// vocale reste disponible. Aucun écran vide, aucune alerte rouge, aucun son d'échec.
import { defaultCards } from '../data.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { assignPositions } from './grid-layout.js';
import { h } from './util.js';

export const FALLBACK_BANNER_TEXT = 'Mode secours : vos cartes reviendront au prochain démarrage.';

// Colonnes par défaut quand la base ne peut pas dire la taille choisie par le parent.
const FALLBACK_COLS = 4;

let fallbackActive = false;
let fallbackCards = [];
let incidentLogged = false;

// Cartes de départ, sans photo ni voix propre : la parole passe par les mp3 livrés ou la voix du téléphone.
// assignPositions donne une place fixe (gridRow / gridCol) pour que la grille s'affiche tout de suite.
function buildFallbackCards() {
  return assignPositions(defaultCards().map((card) => ({ ...card, audios: { ...(card.audios || {}) } })), FALLBACK_COLS);
}

export function isFallbackMode() {
  return fallbackActive;
}

export function enableFallbackMode(reason) {
  fallbackActive = true;
  if (!fallbackCards.length) fallbackCards = buildFallbackCards();
  if (!incidentLogged) {
    incidentLogged = true;
    const type = reason && reason.name === 'QuotaExceededError' ? LOG_TYPES.STORAGE_QUOTA : LOG_TYPES.JS_RUNTIME;
    // Détail technique fixe : ni prénom, ni phrase, ni identifiant de carte de la famille.
    logDiagnostic(type, 'idb_fallback_mode', { module: 'modules/db-fallback.js' });
  }
  return getFallbackCards();
}

export function getFallbackCards() {
  if (!fallbackCards.length) fallbackCards = buildFallbackCards();
  return fallbackCards.map((card) => ({ ...card, audios: { ...(card.audios || {}) } }));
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
