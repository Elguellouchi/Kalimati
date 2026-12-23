// Lot 8 (L8-01 à L8-04) : mode étude — séparer parler et jouer.
// 11.07 (réponse 57) : le mode étude vaut pour l'enfant ouvert seulement (une base par enfant), pas pour les autres enfants du téléphone.
// Ouvrir un autre enfant recharge la page : son propre réglage est lu. Ni sauvegarde, ni synchro. Rien n'est supprimé.
// study-mode.js — mode étude : cache les jeux et coupe le réseau pour ne garder que la communication.
// v10.62 : les catchs vides sont maintenant journalisés (JS_RUNTIME).
// Dépendances : ../db.js, ./child-profiles.js, ./util.js, ./network-policy.js, ./error-log.js.
// API exportée : STUDY_MODE_KEY, STUDY_URL_PARAM, ESPACES_VISIBLES_ETUDE, ZONES_JEU_CACHEES_ETUDE, studyRequestedByUrl, resolveInitialStudyMode, isStudyMode, loadStudyMode, setStudyMode, spaceVisibleInStudy, tileVisibleInStudy, ETUDE_NON_GARDEE, studyModeBox.
// État partagé : aucun (drapeau interne studyMode, réglage « studyMode » en base).
// Journal erreurs : JS_RUNTIME.
// Tests : tools/test-mode-etude.mjs, tools/test-lot-al-a21.mjs, tools/test-reponses-p.mjs.
import * as db from '../db.js';
import { MAIN_ID, activeChildId } from './child-profiles.js';
import { h } from './util.js';
import { setForcedOffline } from './network-policy.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export const STUDY_MODE_KEY = 'studyMode';
export const STUDY_URL_PARAM = 'etude';
// Espaces ouverts à l'enfant en mode étude (L8-02). Accueil et Progrès restent des passages.
export const ESPACES_VISIBLES_ETUDE = Object.freeze(['talk', 'routines', 'emotions']);
// Zones de jeu cachées en mode étude : jeux, jardin, boutique d'habits, étoiles, masque, ballon (liste lue par les tests).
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
// Un choix déjà enregistré par le parent garde toujours la priorité. L'adresse ne vaut que pour l'enfant de l'installation : elle reste la même
// quand on ouvre un deuxième enfant, qui recevait le mode étude sans que personne l'ait choisi.
export function resolveInitialStudyMode(stored, search) {
  if (stored === true || stored === false) return stored;
  return studyRequestedByUrl(search);
}

// Lot AL (A21-19) : une lecture ratée n'est pas « jamais réglé ». On réessaie une fois avant le premier écran.
async function readStored() {
  for (let essai = 0; essai < 2; essai += 1) {
    try { return { lu: true, stored: await db.getSetting(STUDY_MODE_KEY) }; } catch { noteStorage('study_mode_read_failed'); }
  }
  return { lu: false, stored: undefined };
}

// Pose ou lève le verrou réseau. On ne touche jamais au réglage enregistré par le parent :
// le mode équipe qu'il avait choisi revient en sortant du mode étude (rien n'est effacé).
function applyNetworkLock(inconnu = false) {
  setForcedOffline(studyMode || inconnu);
}

export const isStudyMode = () => studyMode;

export async function loadStudyMode() {
  const { lu, stored } = await readStored();
  studyMode = resolveInitialStudyMode(stored, activeChildId() === MAIN_ID ? globalThis.location?.search || '' : '');
  applyNetworkLock(!lu); // réglage illisible : rien ne part sur le réseau pendant cette séance
  if (lu && stored === undefined && studyMode) {
    try { await db.setSetting(STUDY_MODE_KEY, true); } catch { noteStorage('study_mode_write_failed'); }
  }
  return studyMode;
}

// Rend { enabled, saved } : saved = false quand le téléphone n'a pas pu garder le choix (il vaut pour cette séance seulement).
export async function setStudyMode(enabled) {
  studyMode = enabled === true;
  applyNetworkLock();
  let saved = true;
  try { await db.setSetting(STUDY_MODE_KEY, studyMode); } catch { saved = false; noteStorage('study_mode_write_failed'); }
  try {
    const w = globalThis.window;
    if (w && typeof w.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      w.dispatchEvent(new CustomEvent('kalimati-study-mode', { detail: { enabled: studyMode } }));
    }
  } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_pas_de_fenetre_rien_a_prevenir', { module: 'modules/study-mode.js', sev: 'warn' }); }
  return { enabled: studyMode, saved };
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

export const ETUDE_NON_GARDEE = '📖 Mode étude activé pour cette séance seulement : le téléphone n’a pas pu l’enregistrer. Libérez de la place, puis recommencez.';

// Réglage parent dans Progrès (L8-01).
export function studyModeBox() {
  const status = h('p', { class: 'note' });
  const chk = h('input', { type: 'checkbox', checked: studyMode ? 'checked' : null });
  const render = (saved = true) => {
    chk.checked = studyMode;
    if (!saved) {
      status.textContent = studyMode
        ? ETUDE_NON_GARDEE
        : '🟢 Mode étude désactivé pour cette séance seulement : le téléphone n’a pas pu l’enregistrer. Libérez de la place, puis recommencez.';
      return;
    }
    status.textContent = studyMode
      ? '📖 Mode étude activé : Parler, Ma journée et Émotions seulement. Jeux, jardin, boutique d’habits, étoiles, masque et ballon sont cachés. Rien n’est supprimé. Les quatre fonctions en ligne sont éteintes et grisées.'
      : '🟢 Mode étude désactivé : tous les espaces sont visibles et les réglages réseau du parent restent ceux qu’il a choisis.';
  };
  chk.onchange = async () => { const { saved } = await setStudyMode(chk.checked); render(saved); };
  render();
  return h('details', { class: 'card-box' },
    h('summary', {}, '📖 Mode étude (parler sans jeux)'),
    h('div', { class: 'stack' },
      status,
      h('label', { class: 'check' }, chk, ' J’active le mode étude'),
      h('p', { class: 'note' }, 'Ce réglage vaut pour l’enfant ouvert seulement. Les autres enfants de ce téléphone ne changent pas.'),
      h('p', { class: 'note' }, 'Pour les familles test : la communication n’est jamais un jeu. Cachés : Jeux, jardin, boutique d’habits, étoiles, masque, ballon. Rien n’est effacé : tout revient en désactivant le mode.')));
}
