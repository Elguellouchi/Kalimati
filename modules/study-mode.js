// Lot 8 (L8-01 à L8-04) : mode étude — séparer parler et jouer.
// Réglage propre à ce téléphone : ni sauvegarde, ni synchro. Rien n'est supprimé.
// study-mode.js — mode étude : cache les jeux et coupe le réseau pour ne garder que la communication.
// v10.62 : les catchs vides sont maintenant journalisés (JS_RUNTIME).
// Dépendances : ../db.js, ./util.js, ./network-policy.js, ./error-log.js.
// API exportée : STUDY_MODE_KEY, STUDY_URL_PARAM, ESPACES_VISIBLES_ETUDE, ZONES_JEU_CACHEES_ETUDE, studyRequestedByUrl, resolveInitialStudyMode, isStudyMode, loadStudyMode, setStudyMode, spaceVisibleInStudy, tileVisibleInStudy, studyModeBox.
// État partagé : aucun (drapeau interne studyMode, réglage « studyMode » en base).
// Journal erreurs : JS_RUNTIME.
// Tests : tools/test-mode-etude.mjs.
import * as db from '../db.js';
import { h } from './util.js';
import { setForcedOffline } from './network-policy.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export const STUDY_MODE_KEY = 'studyMode';
export const STUDY_URL_PARAM = 'etude';
// Espaces ouverts à l'enfant en mode étude (L8-02). Accueil et Progrès restent des passages.
export const ESPACES_VISIBLES_ETUDE = Object.freeze(['talk', 'routines', 'emotions']);
// Zones de jeu cachées en mode étude : jeux, jardin, boutique d'habits, étoiles, masque, ballon.
export const ZONES_JEU_CACHEES_ETUDE = Object.freeze(['session', 'garden', 'wardrobe', 'stars', 'mask', 'balloons']);

let studyMode = false;

const noteStorage = (detail) => {
  try { logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'study-mode', sev: 'warn' }); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_journal_indisponible', { module: 'modules/study-mode.js', sev: 'warn' }); }
};

export function studyRequestedByUrl(search) {
  try {
    return new URLSearchParams(String(search || '')).get(STUDY_URL_PARAM) === '1';
  } catch {
    return false;
  }
}

// À l'installation (aucun réglage enregistré), ?etude=1 active le mode une fois.
// Un choix déjà enregistré par le parent garde toujours la priorité.
export function resolveInitialStudyMode(stored, search) {
  if (stored === true || stored === false) return stored;
  return studyRequestedByUrl(search);
}

// Pose ou lève le verrou réseau. On ne touche jamais au réglage enregistré par le parent :
// le mode équipe qu'il avait choisi revient en sortant du mode étude (rien n'est effacé).
function applyNetworkLock() {
  setForcedOffline(studyMode);
}

export const isStudyMode = () => studyMode;

export async function loadStudyMode() {
  let stored;
  try {
    stored = await db.getSetting(STUDY_MODE_KEY);
  } catch {
    stored = undefined;
    noteStorage('study_mode_read_failed');
  }
  studyMode = resolveInitialStudyMode(stored, globalThis.location?.search || '');
  await applyNetworkLock();
  if (stored === undefined && studyMode) {
    try { await db.setSetting(STUDY_MODE_KEY, true); } catch { noteStorage('study_mode_write_failed'); }
  }
  return studyMode;
}

export async function setStudyMode(enabled) {
  studyMode = enabled === true;
  await applyNetworkLock();
  try { await db.setSetting(STUDY_MODE_KEY, studyMode); } catch { noteStorage('study_mode_write_failed'); }
  try {
    const w = globalThis.window;
    if (w && typeof w.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      w.dispatchEvent(new CustomEvent('kalimati-study-mode', { detail: { enabled: studyMode } }));
    }
  } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_pas_de_fenetre_rien_a_prevenir', { module: 'modules/study-mode.js', sev: 'warn' }); }
  return studyMode;
}

export function spaceVisibleInStudy(spaceId) {
  if (!studyMode) return true;
  if (spaceId === 'home' || spaceId === 'progress') return true;
  return ESPACES_VISIBLES_ETUDE.includes(spaceId);
}

export function tileVisibleInStudy(tileId) {
  if (!studyMode) return true;
  return ESPACES_VISIBLES_ETUDE.includes(tileId);
}

// Réglage parent dans Progrès (L8-01).
export function studyModeBox() {
  const status = h('p', { class: 'note' });
  const chk = h('input', { type: 'checkbox', checked: studyMode ? 'checked' : null });
  const render = () => {
    chk.checked = studyMode;
    status.textContent = studyMode
      ? '📖 Mode étude activé : Parler, Ma journée et Émotions seulement. Jeux, jardin, boutique d’habits, étoiles, masque et ballon sont cachés. Rien n’est supprimé. Les quatre fonctions en ligne sont éteintes et grisées.'
      : '🟢 Mode étude désactivé : tous les espaces sont visibles et les réglages réseau du parent restent ceux qu’il a choisis.';
  };
  chk.onchange = async () => { await setStudyMode(chk.checked); render(); };
  render();
  return h('details', { class: 'card-box' },
    h('summary', {}, '📖 Mode étude (parler sans jeux)'),
    h('div', { class: 'stack' },
      status,
      h('label', { class: 'check' }, chk, ' J’active le mode étude'),
      h('p', { class: 'note' }, 'Pour les familles test : la communication n’est jamais un jeu. Cachés : Jeux, jardin, boutique d’habits, étoiles, masque, ballon. Rien n’est effacé : tout revient en désactivant le mode.')));
}
