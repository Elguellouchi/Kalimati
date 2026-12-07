// modules/parent-hub.js — Lot C (v10.73) : la barre parent devient un hub de six sections repliables.
// Les réglages existants sont DÉPLACÉS (mêmes nœuds, mêmes identifiants, mêmes écouteurs) :
// rien n'est recréé, aucun bouton ne perd son onclick déjà posé par backup-ui / obf / share / qr / pause.
// Dépendances : modules/util.js (h), modules/error-log.js.
// API exportée : setupParentHub, HUB_SECTIONS.
// État partagé : aucun (les sections fermées sont gardées dans localStorage, préfixées « essai- »).
// Journal erreurs : oui, sans donnée personnelle.
// Tests : tools/test-design-c.mjs ; e2e critical-flows (barre ouverte, #cols visible).

import { h } from './util.js';
import { logDiagnostic, LOG_TYPES } from './error-log.js';

const CLOSED_KEY = 'parentHubClosed';

// Ordre volontaire : ce que le parent règle le plus souvent d'abord, l'aide à la fin.
export const HUB_SECTIONS = [
  { id: 'profil', icon: '🧒', title: 'Enfant et profil', note: 'Nom, visage, vraies photos' },
  { id: 'grille', icon: '▦', title: 'Grille et cartes', note: 'Taille, ordre, pause' },
  { id: 'sauvegarde', icon: '💾', title: 'Sauvegarde et restauration', note: 'État de la sauvegarde' },
  { id: 'partage', icon: '🔗', title: 'Partage', note: 'Fiche, lien, QR, format ouvert' },
  { id: 'apparence', icon: '🌗', title: 'Apparence et lecture', note: 'Langue, chiffres' },
  { id: 'aide', icon: '❓', title: 'Aide et confidentialité', note: 'Tout reste sur ce téléphone' },
];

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
    const text = (age.textContent || '').replace(/^[✅⚠️]\s*/u, '').trim();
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
    profil: [byId('wizard-btn'), byId('photos')],
    grille: [labelFor('cols'), byId('relayout'), byId('pause')],
    sauvegarde: [
      byId('backup-reminder'),
      byId('export'),
      backupState,
      labelFor('backup-media'),
      labelFor('backup-encrypt'),
      labelFor('backup-utterance'),
      byId('backup-panel'),
      labelFor('import'),
      h('p', { class: 'hub-help' }, 'Restaurer AJOUTE la sauvegarde : les cartes déjà sur le téléphone ne sont pas effacées.'),
    ],
    partage: [
      byId('obf-export-json'),
      byId('obf-export-zip'),
      labelFor('obf-import'),
      byId('obf-status'),
      byId('setting-sheet-btn'),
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
      h('p', { class: 'hub-help' }, 'Aucune donnée ne part sans vous. Sauvegardez régulièrement : photos et voix vivent seulement dans ce téléphone.'),
    ],
  };

  const closed = readClosed();

  for (const section of HUB_SECTIONS) {
    const badge = h('span', { class: 'hub-note' }, section.note);
    const body = h('div', { class: 'hub-body' });
    const details = h('details', {
      class: `hub-section hub-${section.id}`,
      open: !closed.has(section.id),
      dataset: { hub: section.id },
    },
    h('summary', { class: 'hub-head' },
      h('span', { class: 'hub-icon', 'aria-hidden': 'true' }, section.icon),
      h('span', { class: 'hub-title' }, section.title),
      badge,
      h('span', { class: 'hub-chevron', 'aria-hidden': 'true' }, '▾')),
    body);

    fill(body, nodes[section.id] || []);
    if (section.id === 'sauvegarde') mirrorBackupState(backupAge, badge);

    details.addEventListener('toggle', () => {
      if (details.open) closed.delete(section.id); else closed.add(section.id);
      rememberClosed(closed);
    });
    bar.append(details);
  }
}
