// Fichier : modules/amazigh-voices-screen.js
// Rôle : écran « Voix amazighes » de l'enfant (E17) et son réglage adulte (P13).
//   Chaque variété amazighe a sa carte : état réel, nombre de cartes prêtes, taille lue sur
//   le téléphone, et une action « Vérifier la voix » / « Réessayer » / « Installer ».
//   Aucun chiffre n'est inventé : tout vient de modules/voice-packs.js et de la base locale.
// Dépendances : db.js, util.js, ui-icons.js, error-log.js, languages.js, voice-packs.js,
//   storage-warning.js (formatBytes), study-mode.js.
// API exportée : amazighVoicesScreen(nav, state, home), amazighVoicesParentScreen(nav).
//   `home` est l'écran d'où l'on vient : « Retour » y ramène, même après être passé par le réglage adulte.
// État partagé : state.parent (lecture seule) ; aucune écriture.
// Journal erreurs : LOG_TYPES.JS_RUNTIME si la lecture des packs échoue (sans donnée d'enfant).
// Tests : tools/test-lot-al-a06.mjs, tools/test-lot4-qualite.mjs, tools/test-mode-etude.mjs, tools/e2e/ (accueil).
// v10.79 (Lot design J) : remplace le paragraphe technique de l'accueil par une fiche lisible.
// Rien ne part sur internet : seul le pack vocal du site se télécharge si un adulte le demande.

import * as db from '../db.js';
import { h, skeleton, svgNode } from './util.js';
import { appIcon, uiIcon } from './ui-icons.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { LANGS, isAmazighLang } from './languages.js';
import {
  amazighVoiceStatus, getInstalledVoicePacks, retryAmazighVoicePack,
} from './voice-packs.js';
import { formatBytes } from './storage-warning.js';
import { isStudyMode } from './study-mode.js';

const AMAZIGH_LANGS = LANGS.filter((lang) => isAmazighLang(lang.code));
const reportFailure = (detail) => logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'amazigh-voices-screen', sev: 'warn' });

const percentOf = (count, expected) => {
  if (!expected || expected <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((count / expected) * 100)));
};

// État réel d'une variété : rien n'est deviné. `info` est ce que le téléphone a noté lors
// du dernier téléchargement ; `status` est l'état vivant (en cours, prêt, éteint).
function readState(lang, packs) {
  const status = amazighVoiceStatus(lang);
  const info = packs[lang] || null;
  // Lot AL (A06-35) : sans mémoire de fichiers (Chrome sur iPhone), les voix ne durent que le temps de l'ouverture.
  // Le nombre noté la dernière fois ne prouve donc rien : seules comptent les voix chargées maintenant.
  const stored = info && !status.memoryOnly ? Number(info.count) || 0 : 0;
  const expected = info ? Number(info.expected) || 0 : 0;
  const count = status.downloading ? status.done : (stored || (status.loaded ? status.ready : 0));
  const total = status.downloading && status.total ? status.total : expected;
  let kind = 'missing';
  if (status.downloading) kind = 'downloading';
  else if (status.declined) kind = 'declined';
  else if (count > 0 && total > 0 && count < total) kind = 'partial';
  else if (count > 0) kind = 'ready';
  return { status, info, count, total, kind };
}

const chipFor = (state) => {
  if (state.kind === 'ready') return h('span', { class: 'pro-chip pro-chip--done' }, appIcon('check', 13), 'prêtes');
  if (state.kind === 'partial' || state.kind === 'downloading') return h('span', { class: 'pro-chip pro-chip--progress' }, appIcon('clock', 13), 'en cours');
  if (state.kind === 'declined') return h('span', { class: 'pro-chip pro-chip--ghost' }, 'supprimées');
  return h('span', { class: 'pro-chip pro-chip--todo' }, 'à installer');
};

// Une phrase qui dit la vérité du téléphone, sans chiffre inventé.
function subFor(state, lang, { parent = false } = {}) {
  const name = lang.name;
  if (state.kind === 'downloading') {
    const done = state.status.done || 0;
    const total = state.status.total || state.total || 0;
    return total ? `${done} cartes sur ${total} arrivées…` : `Les voix ${name} arrivent…`;
  }
  // Lot AL (A06-34) : la raison d'un téléchargement raté était connue et jamais montrée.
  if (state.status.failed && (state.kind === 'missing' || state.kind === 'partial')) {
    return /^pas d.internet/.test(state.status.failed) ? `⚠️ Voix ${name} pas encore arrivées : ${state.status.failed}.`
      : `Les voix ${name} ne sont pas arrivées. Réessayez plus tard.`;
  }
  if (parent) {
    // Fiche adulte : le compte exact, comme la maquette « 312 / 642 ». Rien n'est arrondi.
    if (state.kind === 'partial' || state.kind === 'ready') return state.total ? `${state.count} / ${state.total}` : `${state.count} cartes prêtes`;
  }
  if (state.kind === 'partial') return `${state.count} cartes sur ${state.total} arrivées`;
  if (state.kind === 'ready') {
    const expected = state.total || state.count;
    return expected && expected !== state.count ? `${state.count} cartes prêtes sur ${expected}` : `${state.count} cartes prêtes`;
  }
  if (state.kind === 'declined') return 'pack supprimé par un adulte · la carte reste muette';
  return 'non installé sur ce téléphone';
}

const sourceLabel = (info) => {
  if (!info) return '';
  if (info.source === 'douar') return 'voix d’adultes « Voix du Douar »';
  if (info.trial) return 'voix d’essai (synthèse) · à faire écouter à un locuteur natif';
  return 'voix du site Kalimati';
};

// Action réelle : toujours retryAmazighVoicePack, qui remet le compteur d'essais à zéro. Aucun autre chemin réseau n'est ouvert.
// Lot AL (A06-34) : « Installer » passait par l'arrivée automatique, qui refuse sans rien dire après un échec récent.
function actionFor(lang, state, onDone, { parent = false } = {}) {
  if (state.kind === 'declined') return null;
  const study = isStudyMode();
  const label = state.kind === 'ready' ? 'Vérifier la voix'
    : (parent ? (state.kind === 'missing' ? 'Installer' : 'Reprendre') : 'Réessayer');
  const icon = parent && state.kind === 'missing' ? appIcon('download', 16) : appIcon('refresh', 16);
  const button = h('button', {
    type: 'button',
    class: 'pro-btn pro-btn--ghost pro-btn--sm amz-retry',
    title: study ? 'Désactivé en mode étude' : null,
    disabled: study || state.kind === 'downloading',
    onclick: () => {
      button.disabled = true;
      Promise.resolve(retryAmazighVoicePack(lang.code)).catch(() => reportFailure('amazigh_voice_action_failed')).finally(() => onDone());
    },
  }, icon, label);
  return button;
}

function meterFor(state) {
  const percent = state.status.downloading && state.status.total
    ? percentOf(state.status.done, state.status.total)
    : percentOf(state.count, state.total);
  if (percent === null) return null;
  const warn = state.kind !== 'ready' ? ' amz-meter--warn' : '';
  return h('div', { class: `pro-meter amz-meter${warn}`, role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(percent) },
    h('i', { style: { width: `${percent}%` } }));
}

// Une carte par variété, la même forme pour l'enfant et pour l'adulte.
function languageCard(lang, state, onDone, { parent = false } = {}) {
  const action = actionFor(lang, state, onDone, { parent });
  const source = parent ? sourceLabel(state.info) : '';
  return h('section', { class: `pro-card amz-card amz-card--${state.kind}`, 'aria-labelledby': `amz-title-${lang.code}` },
    h('div', { class: 'pro-rowline' },
      h('span', { class: 'pro-avatar', 'aria-hidden': 'true' }, svgNode(uiIcon('mic', 18))),
      h('span', { class: 'pro-grow' },
        h('b', { id: `amz-title-${lang.code}`, class: 'amz-card-title' }, parent ? lang.name : `Voix ${lang.name}`),
        h('span', { class: 'pro-note amz-card-sub' }, subFor(state, lang, { parent }))),
      chipFor(state)),
    meterFor(state),
    source ? h('p', { class: 'pro-note amz-source' }, source) : null,
    action ? h('div', { class: 'amz-action' }, action) : null);
}

const silenceNote = () => h('p', { class: 'pro-note amz-silence' },
  'Si un pack manque, la carte reste silencieuse : jamais la voix du téléphone en amazigh.');

// Écran E17 : état lisible, pour l'enfant et pour l'adulte à côté de lui.
export function amazighVoicesScreen(nav, state = {}, home = null) {
  const body = h('div', { class: 'stack amz-voices-body', 'aria-busy': 'true' }, skeleton(3, 'Chargement des voix amazighes'));
  // Lot AL (A06-33) : au retour du réglage adulte, l'historique ne contient plus que cet écran. « Retour » rouvre donc `home`.
  const retour = () => (home ? nav?.openScreen?.(home) : nav?.back?.());
  const screen = h('div', { class: 'screen amz-voices' },
    h('div', { class: 'pro-head' },
      h('button', { type: 'button', class: 'pro-round amz-back', 'aria-label': 'Retour', onclick: retour }, appIcon('arrow-left', 18)),
      h('div', { class: 'pro-titles' },
        h('h2', {}, 'Voix amazighes'),
        h('p', { class: 'pro-sub' }, 'Sur ce téléphone, sans réseau'))),
    body);

  let painting = false;
  const paint = async () => {
    if (painting) return;
    painting = true;
    let packs = {};
    try {
      packs = await getInstalledVoicePacks();
    } catch {
      reportFailure('amazigh_voice_packs_unreadable');
      packs = {};
    }
    painting = false;
    if (!screen.isConnected) return;
    const rows = AMAZIGH_LANGS.map((lang) => languageCard(lang, readState(lang.code, packs), () => { void paint(); }));
    const parentLink = state.parent
      ? h('button', {
        type: 'button', class: 'pro-btn pro-btn--quiet amz-parent-link',
        onclick: () => nav?.openScreen?.(() => amazighVoicesParentScreen(nav), () => amazighVoicesScreen(nav, state, home)),
      }, appIcon('settings', 16), 'Réglages des voix (adulte)')
      : null;
    // replaceChildren n’accepte pas null : on retire les éléments absents avant d’écrire.
    body.replaceChildren(...[...rows, silenceNote(), parentLink].filter(Boolean));
    body.removeAttribute('aria-busy');
  };

  // Le téléchargement prévient quand une voix arrive : la fiche se met à jour sans recharger l'écran.
  const onProgress = () => {
    if (!screen.isConnected) { document.removeEventListener('kalimati-amazigh-voices-progress', onProgress); return; }
    void paint();
  };
  document.addEventListener('kalimati-amazigh-voices-progress', onProgress);
  void paint();
  return screen;
}

// Écran P13 : le réglage adulte, avec l'espace utilisé dans le téléphone (mesure réelle).
export function amazighVoicesParentScreen(nav) {
  const body = h('div', { class: 'stack amz-voices-body', 'aria-busy': 'true' }, skeleton(4, 'Chargement des packs de voix'));
  const sub = h('p', { class: 'pro-sub' }, 'Pack local · licence d’essai');
  const screen = h('div', { class: 'screen amz-voices amz-voices--parent' },
    h('div', { class: 'pro-head' },
      h('button', { type: 'button', class: 'pro-round amz-back', 'aria-label': 'Retour', onclick: () => nav?.back?.() }, appIcon('arrow-left', 18)),
      h('div', { class: 'pro-titles' }, h('h2', {}, 'Voix amazighes'), sub)),
    body);

  let painting = false;
  const paint = async () => {
    if (painting) return;
    painting = true;
    let packs = {};
    let estimate = null;
    try {
      packs = await getInstalledVoicePacks();
      estimate = await db.storageEstimate();
    } catch {
      reportFailure('amazigh_voice_packs_unreadable');
    }
    painting = false;
    if (!screen.isConnected) return;
    const states = AMAZIGH_LANGS.map((lang) => readState(lang.code, packs));
    const readyList = AMAZIGH_LANGS.filter((lang, index) => states[index].kind === 'ready');
    const firstReady = readyList.length === 1 ? AMAZIGH_LANGS.indexOf(readyList[0]) : -1;
    const ready = readyList.length;
    const used = Number(estimate?.usage);
    const storageLine = Number.isFinite(used) && used > 0
      ? h('p', { class: 'pro-note amz-storage' }, `Espace utilisé dans ce téléphone : ${formatBytes(used)} (voix et cartes comprises).`)
      : null;
    // La bannière nomme la variété prête : « Tamazight : 642 cartes prêtes sur ce téléphone. »
    const bannerText = !ready
      ? 'Aucun pack de voix amazighe n’est encore installé ici.'
      : (firstReady >= 0
        ? `${AMAZIGH_LANGS[firstReady].name} : ${states[firstReady].count} cartes prêtes sur ce téléphone.`
        : `${ready} variétés prêtes sur ce téléphone.`);
    // replaceChildren n’accepte pas null : on retire les éléments absents avant d’écrire.
    body.replaceChildren(...[
      h('div', { class: `pro-banner ${ready ? 'pro-banner--ok' : 'pro-banner--info'}` },
        appIcon(ready ? 'check' : 'info', 16),
        h('span', {}, bannerText)),
      ...AMAZIGH_LANGS.map((lang, index) => languageCard(lang, states[index], () => { void paint(); }, { parent: true })),
      silenceNote(),
      storageLine,
    ].filter(Boolean));
    body.removeAttribute('aria-busy');
    sub.textContent = ready ? `Pack local · ${ready} prête${ready > 1 ? 's' : ''}` : 'Pack local · à installer';
  };

  const onProgress = () => {
    if (!screen.isConnected) { document.removeEventListener('kalimati-amazigh-voices-progress', onProgress); return; }
    void paint();
  };
  document.addEventListener('kalimati-amazigh-voices-progress', onProgress);
  void paint();
  return screen;
}
