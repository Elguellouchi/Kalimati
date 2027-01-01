// modules/parent-hub.js — Lot C (v10.73) puis Lot I (v10.79) : la barre parent devient un hub de six sections.
// Les réglages existants sont DÉPLACÉS (mêmes nœuds, mêmes identifiants, mêmes écouteurs) :
// rien n'est recréé, aucun bouton ne perd son onclick déjà posé par backup-ui / obf / share / qr / pause.
// Lot I (I6, écran P02) : en-tête « Réglages parent · Sami · 1 enfant sur ce téléphone », six lignes
// avec icône SVG locale, et un bandeau bas qui rappelle qu'aucune donnée ne part du téléphone.
// Dépendances : modules/util.js (h, svgNode), modules/ui-icons.js (appIcon),
// modules/aba.js (firstName), modules/child-profiles.js (listChildren), modules/error-log.js, modules/store-app.js (Lot AB).
// API exportée : setupParentHub, HUB_SECTIONS.
// État partagé : aucun (les sections fermées sont gardées dans localStorage, préfixées « essai- »).
// Journal erreurs : oui, sans donnée personnelle.
// Tests : tools/test-design-c.mjs, tools/test-lot-al-a07.mjs ; e2e critical-flows (barre ouverte, #cols visible).

import { h, svgNode } from './util.js';
import { appIcon } from './ui-icons.js';
import { STORE_PRIVACY_URL, isStoreApp, privacyUrlForPage, storeTextsForPage } from './store-app.js'; // Lot AB (v10.96) : lien confidentialité
import { firstName } from './aba.js';
import { listChildren } from './child-profiles.js';
import { logDiagnostic, LOG_TYPES } from './error-log.js';
import { openCarnetScreen } from './carnet-ui.js';
import { openPeriodScreen, openTipsScreen } from './focus-goals-ui.js';
import { planImportBox } from './cabinet-plan.js';

const CLOSED_KEY = 'parentHubClosed';

// Icônes Lucide (licence ISC, déjà créditée dans assets/LICENSE-lucide.txt) qui manquent au jeu
// de la coque. Même trait que ui-icons.js : 24 de grille, 1,8, bouts arrondis.
const LOCAL_PATHS = {
  grid: '<rect width="7" height="7" x="3" y="3" rx="1" /> <rect width="7" height="7" x="14" y="3" rx="1" /> <rect width="7" height="7" x="14" y="14" rx="1" /> <rect width="7" height="7" x="3" y="14" rx="1" />',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /> <path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" /> <path d="M7 3v4a1 1 0 0 0 1 1h7" />',
  share: '<circle cx="18" cy="5" r="3" /> <circle cx="6" cy="12" r="3" /> <circle cx="18" cy="19" r="3" /> <line x1="8.59" x2="15.42" y1="13.51" y2="17.49" /> <line x1="15.41" x2="8.59" y1="6.51" y2="10.49" />',
  palette: '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" /> <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /> <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" /> <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /> <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />',
  'life-buoy': '<circle cx="12" cy="12" r="10" /> <path d="m4.93 4.93 4.24 4.24" /> <path d="m14.83 9.17 4.24-4.24" /> <path d="m14.83 14.83 4.24 4.24" /> <path d="m9.17 14.83-4.24 4.24" /> <circle cx="12" cy="12" r="4" />',
};

// Icône de ligne SVG (jamais un emoji pour une commande), cachée aux lecteurs d'écran.
function rowIcon(name, size = 18) {
  const inner = LOCAL_PATHS[name];
  if (!inner) return appIcon(name, size);
  return svgNode(`<svg class="hub-svg" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`);
}

// Ordre volontaire : ce que le parent règle le plus souvent d'abord, l'aide à la fin.
// Lot AL (A07-45) : chaque résumé dit ce qu'il y a vraiment dessous. Les autres enfants et le thème sont dans Progrès.
export const HUB_SECTIONS = [
  { id: 'profil', icon: 'user', title: 'Enfant et profil', note: 'Prénom, photos, carnet du jour, plan reçu' },
  { id: 'grille', icon: 'grid', title: 'Grille et cartes', note: 'Taille, ordre, mots, photos, voix, impression' },
  { id: 'sauvegarde', icon: 'save', title: 'Sauvegarde et restauration', note: 'Simple ou chiffrée · état de la sauvegarde' },
  { id: 'partage', icon: 'share', title: 'Partage', note: 'Grille de mots : lien, QR, fichier' },
  { id: 'apparence', icon: 'palette', title: 'Apparence et lecture', note: 'Langue, chiffres' },
  { id: 'aide', icon: 'life-buoy', title: 'Aide et confidentialité', note: 'Tout reste sur ce téléphone' },
];

// Lot AB (v10.96) : la page « Politique de confidentialité » doit être joignable depuis l'appli
// (exigence App Store et Google Play). Un simple lien : rien ne part tant que l'adulte ne le touche pas.
function privacyLink() {
  const texts = storeTextsForPage();
  const link = h('a', { href: STORE_PRIVACY_URL, target: '_blank', rel: 'noopener noreferrer', id: 'privacy-policy-link' }, texts.privacy);
  // Lot AL (A05-51) : la page suit la langue affichée au moment du toucher (elle peut changer après l'ouverture).
  link.addEventListener('click', () => { link.href = privacyUrlForPage(); });
  return h('p', { class: 'hub-help hub-privacy-link' }, link, ' · ', texts.privacyNote);
}

const byId = (id) => document.getElementById(id);
const labelFor = (id) => byId(id)?.closest('label') || byId(id);

function readClosed() {
  try {
    const raw = globalThis.KalimatiStorage?.getItem(CLOSED_KEY);
    if (!raw) return new Set();
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return new Set();
    return new Set(list.filter((id) => HUB_SECTIONS.some((section) => section.id === id)));
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'parent_hub_prefs_read_failed', { module: 'modules/parent-hub.js', sev: 'warn' });
    return new Set();
  }
}

function rememberClosed(closed) {
  try {
    globalThis.KalimatiStorage?.setItem(CLOSED_KEY, JSON.stringify([...closed]));
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'parent_hub_prefs_save_failed', { module: 'modules/parent-hub.js', sev: 'warn' });
  }
}

// Le résumé de « Sauvegarde » reprend le texte déjà calculé par showBackupAge().
// Une seule lecture de la base par rendu : on ne relit pas lastBackupAt ici.
function mirrorBackupState(age, badge) {
  if (!age || !badge) return;
  const sync = () => {
    // Lot AL (A07-46) : « ⚠️ » compte deux signes ; il en restait un, invisible, devant le texte.
    const text = (age.textContent || '').replace(/^(?:✅|⚠\uFE0F?)\s*/u, '').trim();
    badge.textContent = text || 'État à vérifier';
    badge.classList.toggle('late', age.classList.contains('late'));
  };
  sync();
  try {
    new MutationObserver(sync).observe(age, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'parent_hub_observer_failed', { module: 'modules/parent-hub.js', sev: 'warn' });
  }
}

// Range dans la section les nœuds DÉJÀ branchés. Un nœud déplacé garde ses écouteurs.
function fill(body, nodes) {
  for (const node of nodes) {
    if (node && node.parentElement !== body) body.append(node);
  }
}

// En-tête de l'écran P02 : titre, prénom réel et nombre d'enfants réellement enregistrés.
function hubSubtitle() {
  let count = 1;
  try { count = Math.max(1, listChildren().length); } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'parent_hub_children_failed', { module: 'modules/parent-hub.js', sev: 'warn' });
  }
  return `${firstName('fr')} · ${count} enfant${count > 1 ? 's' : ''} sur ce téléphone`;
}

function hubIntro() {
  const sub = h('p', { class: 'hub-screen-sub' }, hubSubtitle());
  // Lot AL (A07-43) : le panneau est fabriqué une seule fois. Son sous-titre est relu à chaque changement d'écran ou de mode.
  document.addEventListener('kalimati-parent', () => {
    const text = hubSubtitle();
    if (sub.dataset.fr !== text) { sub.dataset.fr = text; sub.textContent = text; }
  });
  const back = h('button', {
    type: 'button',
    class: 'hub-back',
    'aria-label': 'Fermer les réglages', // Lot AL (A07-44) : cette flèche ferme le panneau, elle ne remet pas le cadenas
    onclick: () => byId('pb-toggle')?.click(),
  }, appIcon('arrow-left', 18));

  return h('div', { class: 'hub-intro' },
    h('div', { class: 'hub-intro-text' },
      h('h2', { class: 'hub-screen-title' }, 'Réglages parent'),
      sub),
    back);
}

export function setupParentHub() {
  const bar = byId('parent-bar');
  if (!bar || bar.querySelector('.hub-section')) return;

  const languageSeg = bar.querySelector(':scope > .seg');
  const trailingHint = byId('parent-bar-hint') || bar.querySelector(':scope > span.pb-hint:not([id])');
  const backupAge = byId('backup-age');
  const backupState = backupAge
    ? h('div', { class: 'backup-state-card' }, h('strong', {}, 'État de la sauvegarde'), backupAge)
    : null;

  const nodes = {
    profil: [
      byId('wizard-btn'),
      byId('photos'),
      // Lot X : carnet du jour et réception d'un plan de période, hors ligne par défaut.
      h('div', { class: 'hub-lotx' },
        h('button', {
          type: 'button', class: 'btn ghost hub-carnet-open', 'data-lotx': 'hub-carnet',
          onclick: () => { void openCarnetScreen({}); },
        }, 'Carnet du jour'),
        // Lot AL (A21-18) : sans objectif choisi, l'accueil n'y mène pas ; ces deux écrans étaient introuvables.
        h('button', { type: 'button', class: 'btn ghost hub-period-open', onclick: () => { void openPeriodScreen({}); } }, 'Régler les objectifs de la période'),
        h('button', { type: 'button', class: 'btn ghost hub-tips-open', onclick: () => { void openTipsScreen({}); } }, 'Fiches conseils'),
        planImportBox({})),
    ],
    grille: [labelFor('cols'), byId('relayout'), byId('pause'), byId('setting-sheet-btn'), byId('setting-sheet-status')], // Lot 1 (1.c) : une feuille à garder, pas un partage
    sauvegarde: [
      byId('export'),
      backupState,
      h('p', { class: 'hub-help', id: 'backup-explique' }), // 01/01/2027 : rempli par shell-pills.js, dans la langue ouverte
      byId('backup-panel'), // tout près du bouton touché : sous les trois cases, le bouton suivant passait sous l'écran
      labelFor('backup-media'),
      labelFor('backup-encrypt'),
      labelFor('backup-utterance'),
      labelFor('import'),
      h('p', { class: 'hub-help' }, 'Restaurer AJOUTE la sauvegarde : les cartes déjà sur le téléphone ne sont pas effacées.'),
    ],
    partage: [
      byId('obf-export-json'),
      byId('obf-export-zip'),
      labelFor('obf-import'),
      byId('obf-status'),
      byId('share-grid-btn'),
      byId('share-link-box'),
      byId('share-status'),
      byId('qr-send-btn'),
      byId('qr-receive-btn'),
      byId('qr-status'),
    ],
    apparence: [languageSeg, labelFor('local-numbers')],
    aide: [
      trailingHint,
      h('p', { class: 'hub-help' }, isStoreApp()
        ? 'Aucune donnée ne part sans vous. Sauvegardez régulièrement : photos et voix vivent seulement dans ce téléphone.'
        : 'Aucune donnée de votre enfant ne part sans vous. Une seule exception : un compteur anonyme d’installations, qui se coupe dans Progrès ➜ Réseau. Sauvegardez régulièrement.'),
      privacyLink(),
    ],
  };

  const closed = readClosed();

  const intro = hubIntro();
  bar.append(intro);

  for (const section of HUB_SECTIONS) {
    const badge = h('span', { class: 'hub-note' }, section.note);
    const body = h('div', { class: 'hub-body' });
    const details = h('details', {
      class: `hub-section hub-${section.id}`,
      open: !closed.has(section.id),
      dataset: { hub: section.id },
    },
    h('summary', { class: 'hub-head' },
      h('span', { class: 'hub-icon', 'aria-hidden': 'true' }, rowIcon(section.icon)),
      h('span', { class: 'hub-grow' },
        h('span', { class: 'hub-title' }, section.title),
        badge),
      h('span', { class: 'hub-chevron', 'aria-hidden': 'true' }, appIcon('chevron', 18))),
    body);

    fill(body, nodes[section.id] || []);
    if (section.id === 'sauvegarde') mirrorBackupState(backupAge, badge);

    details.addEventListener('toggle', () => {
      if (details.open) closed.delete(section.id); else closed.add(section.id);
      rememberClosed(closed);
    });
    bar.append(details);
  }

  // Bandeau bas de P02 : trois faits vrais, aucune promesse commerciale.
  bar.append(h('div', { class: 'hub-privacy' },
    appIcon('shield', 18),
    h('span', {}, 'Aucun compte. Les données restent dans ce téléphone. La synchronisation est désactivée par défaut.')));
}
