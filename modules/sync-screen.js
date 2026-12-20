// sync-screen.js — écran « Synchronisation — état et file » (maquette T08).
// Rôle : dire la vérité sur la synchro d'équipe : dernier envoi réel, chiffrement annoncé,
// état de la configuration, et l'absence de file d'attente plutôt que des lignes inventées.
// Aucune requête n'est émise ici : tout est lu dans le téléphone (cloud-sync.js).
// Dépendances : db.js, util.js, ui-icons.js, intl-format.js, network-policy.js, cloud-sync.js, error-log.js.
// API exportée : syncScreen, rememberScreenNavigator, screenNavigator.
// État partagé : le navigateur d'écrans retenu (aucune donnée de l'enfant).
// Journal erreurs : LOG_TYPES.JS_RUNTIME si une lecture échoue.
// Tests : tools/test-trial-cloud.mjs, tools/test-sync-zero-knowledge.mjs, tools/test-lot4-qualite.mjs.
import * as db from '../db.js';
import { h, skeleton } from './util.js';
import { appIcon } from './ui-icons.js';
import { formatDate, formatNumber, formatTime } from './intl-format.js';
import { isTeamMode } from './network-policy.js';
import {
  DEFAULT_SUPABASE_URL, LAST_SYNC_KEY, COHORT_OPTIN_KEY, TRIAL_CLOUD_MESSAGE,
  PBKDF2_ITERATIONS, cloudAllowed, familyKeyProblem, getCloudSyncConfig, isTrial,
} from './cloud-sync.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Si le journal échoue lui-même (stockage saturé), on compte l'échec sans boucler.
let journalFailures = 0;

// Le tableau de bord rend la boîte « Réseau » avant celle de la synchronisation : elle nous
// transmet son navigateur d'écrans. C'est le seul moyen d'ouvrir un écran depuis
// cloud-cohort.js, qui ne reçoit pas de navigateur (dashboard.js n'est pas modifié ici).
let navigatorRef = null;
export function rememberScreenNavigator(nav) {
  if (nav && typeof nav.openScreen === 'function') navigatorRef = nav;
}
export const screenNavigator = () => navigatorRef;

async function readState() {
  try {
    const [cfg, lastSync, optIn] = await Promise.all([
      getCloudSyncConfig(),
      db.getSetting(LAST_SYNC_KEY),
      db.getSetting(COHORT_OPTIN_KEY),
    ]);
    return { cfg, lastSync: lastSync && typeof lastSync === 'object' ? lastSync : null, optIn: optIn === true };
  } catch (error) {
    try {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'sync_state_read_failed', { module: 'modules/sync-screen.js', detail: String(error?.name || 'error') });
    } catch { journalFailures += 1; }
    return null;
  }
}

const mergedCount = (lastSync) => ['trialsAdded', 'orthoAdded', 'abcAdded', 'cardsChanged']
  .reduce((sum, key) => sum + (Number(lastSync?.[key]) || 0), 0);

function lastSendCard(lastSync) {
  if (!lastSync?.lastSyncAt) {
    return h('section', { class: 'pro-card' },
      h('h3', { class: 'sync-card-title' }, 'Dernier envoi'),
      h('p', { class: 'pro-note' }, 'Aucun envoi synchronisé pour le moment. À part le compteur anonyme d’installations, Kalimati n’envoie que lorsque vous touchez « Synchroniser maintenant ».'));
  }
  const when = `${formatDate(lastSync.lastSyncAt, 'fr')} à ${formatTime(lastSync.lastSyncAt, 'fr')}`;
  const merged = mergedCount(lastSync);
  return h('section', { class: 'pro-card' },
    h('div', { class: 'pro-rowline' },
      h('div', { class: 'pro-grow' },
        h('strong', { class: 'sync-card-title' }, 'Dernier envoi'),
        h('p', { class: 'pro-note' }, when)),
      h('span', { class: 'pro-chip pro-chip--done' }, appIcon('check', 13), 'envoyé')),
    h('div', { class: 'sync-chips' },
      h('span', { class: 'pro-chip pro-chip--done' }, appIcon('lock', 13), 'AES-256-GCM'),
      h('span', { class: 'pro-chip pro-chip--info' }, `PBKDF2 ${formatNumber(PBKDF2_ITERATIONS, 'fr')}`),
      lastSync.roomHash ? h('span', { class: 'pro-chip pro-chip--ghost' }, `Salon #${lastSync.roomHash}`) : null),
    h('p', { class: 'pro-note sync-sub' },
      `${lastSync.authorRole || 'Parent'} · ${formatNumber(merged, 'fr')} élément${merged > 1 ? 's' : ''} fusionné${merged > 1 ? 's' : ''} à cet envoi.`));
}

function queueCard() {
  return h('section', { class: 'pro-card' },
    h('div', { class: 'sync-empty' },
      h('span', { class: 'sync-empty-ico', 'aria-hidden': 'true' }, appIcon('refresh', 20)),
      h('strong', {}, 'Aucun envoi en attente'),
      h('p', { class: 'pro-note' }, 'Il n’y a pas de file : un seul paquet chiffré part à la demande, et rien ne réessaie tout seul en arrière-plan.')));
}

function conflictCard() {
  return h('section', { class: 'pro-card' },
    h('div', { class: 'sync-empty' },
      h('span', { class: 'sync-empty-ico', 'aria-hidden': 'true' }, appIcon('check', 20)),
      h('strong', {}, 'Aucun conflit à afficher'),
      h('p', { class: 'pro-note' }, 'À la fusion, la version la plus récente par identifiant est gardée : un essai, une note ou une carte ne se duplique pas.')));
}

function configRow(title, sub, chip, tone = 'todo') {
  return h('div', { class: 'sync-config-row' },
    h('div', { class: 'pro-grow' }, h('strong', {}, title), h('p', { class: 'pro-note' }, sub)),
    h('span', { class: `pro-chip pro-chip--${tone}` }, chip));
}

function configCard(cfg, optIn) {
  const key = String(cfg?.familyKey || '').trim();
  const problem = key ? familyKeyProblem(key) : '';
  const server = !cfg?.supabaseUrl
    ? ['non configuré', 'todo']
    : cfg.supabaseUrl === DEFAULT_SUPABASE_URL
      ? ['serveur Kalimati', 'done']
      : ['serveur personnalisé', 'info'];
  return h('section', { class: 'pro-card' },
    h('h3', { class: 'sync-card-title' }, 'Configuration'),
    configRow('Clé familiale', key ? `${formatNumber(key.length, 'fr')} caractères, gardée dans ce téléphone` : 'pas encore créée', problem ? 'à changer' : 'prête', problem ? 'warn' : key ? 'done' : 'todo'),
    problem ? h('p', { class: 'pro-note sync-sub' }, problem) : null,
    configRow('Serveur relai', String(cfg?.supabaseUrl || 'adresse absente').replace(/^https?:\/\//, ''), server[0], server[1]),
    configRow('Envoi automatique en Wi-Fi', 'à chaque ouverture, seulement si le Mode équipe est actif', cfg?.autoSyncWifi ? 'activé' : 'désactivé', cfg?.autoSyncWifi ? 'done' : 'todo'),
    configRow('Étude clinique', 'consentement libre et révocable', optIn && cloudAllowed() ? 'actif' : 'sans consentement', optIn && cloudAllowed() ? 'done' : 'todo'));
}

export function syncScreen(nav) {
  const body = h('div', { class: 'pro-stack sync-body', 'aria-busy': 'true' }, skeleton(4, 'Chargement de la synchronisation'));
  const subtitle = h('p', { class: 'pro-sub' }, 'Lecture en cours');
  const screen = h('div', { class: 'screen sync-screen' },
    h('div', { class: 'pro-head sync-head' },
      h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Retour', onclick: () => nav?.back?.() }, appIcon('arrow-left', 18)),
      h('div', { class: 'pro-titles' }, h('h2', {}, 'Synchronisation'), subtitle)),
    body);

  const openNetwork = () => {
    if (!nav?.openScreen) return;
    import('./network-screen.js')
      .then(({ networkScreen }) => nav.openScreen(() => networkScreen(nav), () => syncScreen(nav)))
      .catch((error) => {
        try {
          logDiagnostic(LOG_TYPES.JS_RUNTIME, 'sync_open_network_failed', { module: 'modules/sync-screen.js', detail: String(error?.name || 'error') });
        } catch { journalFailures += 1; }
      });
  };

  async function paint() {
    const state = await readState();
    const trial = isTrial();
    const team = isTeamMode();
    const { cfg, lastSync, optIn } = state || { cfg: null, lastSync: null, optIn: false };
    subtitle.textContent = team ? 'Mode équipe · chiffrée' : 'Socle clinique · désactivée';

    body.replaceChildren(
      team
        ? null
        : h('div', { class: 'pro-banner pro-banner--info' }, appIcon('shield', 16),
          h('span', {}, trial
            ? TRIAL_CLOUD_MESSAGE
            : 'Synchro désactivée par le Mode Socle clinique. Pour l’activer : Réseau, puis Mode équipe, puis la case de synchronisation.')),
      trial && team
        ? h('div', { class: 'pro-banner pro-banner--info' }, appIcon('shield', 16), h('span', {}, TRIAL_CLOUD_MESSAGE))
        : null,
      !team && !trial
        ? h('button', { type: 'button', class: 'pro-btn pro-btn--ghost', onclick: openNetwork }, appIcon('shield', 18), 'Ouvrir Réseau')
        : null,
      lastSendCard(team ? lastSync : null),
      h('p', { class: 'pro-section' }, 'File d’envoi'),
      queueCard(),
      h('p', { class: 'pro-section' }, 'Conflits'),
      conflictCard(),
      h('p', { class: 'pro-section' }, 'Réglages'),
      configCard(cfg, optIn),
      h('p', { class: 'pro-note' }, 'Le paquet part chiffré avec la clé familiale. Kalimati ne voit pas son contenu en clair.'),
      h('button', { type: 'button', class: 'pro-btn pro-btn--ghost', onclick: () => nav?.back?.() }, appIcon('arrow-left', 18), 'Revenir aux réglages'));
    body.removeAttribute('aria-busy');
  }

  paint().catch((error) => {
    body.removeAttribute('aria-busy');
    body.replaceChildren(h('p', { class: 'note' }, 'L’état de la synchronisation ne peut pas être lu pour le moment.'));
    try {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'sync_screen_failed', { module: 'modules/sync-screen.js', detail: String(error?.name || 'error') });
    } catch { journalFailures += 1; }
  });
  return screen;
}
