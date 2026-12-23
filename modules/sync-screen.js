// sync-screen.js — écran « Synchronisation — état et file » (maquette T08).
// Rôle : dire la vérité sur la synchro d'équipe : dernier envoi réel, chiffrement annoncé,
// état de la configuration, et l'absence de file d'attente plutôt que des lignes inventées.
// Aucune requête n'est émise ici : tout est lu dans le téléphone (cloud-sync.js).
// Dépendances : db.js, util.js, ui-icons.js, intl-format.js, network-policy.js, cloud-sync.js, sync-oubli.js, store-app.js, error-log.js.
// API exportée : syncScreen, rememberScreenNavigator, screenNavigator, ouvrirPuisRevenir, nomDuRole.
// État partagé : le navigateur d'écrans retenu (aucune donnée de l'enfant).
// Journal erreurs : LOG_TYPES.JS_RUNTIME si une lecture échoue.
// Tests : tools/test-trial-cloud.mjs, tools/test-sync-zero-knowledge.mjs, tools/test-lot4-qualite.mjs.
import * as db from '../db.js';
import { h, skeleton } from './util.js';
import { appIcon } from './ui-icons.js';
import { formatDate, formatNumber, formatTime } from './intl-format.js';
import { isTeamMode } from './network-policy.js';
import {
  DEFAULT_SUPABASE_URL, LAST_SYNC_KEY, LAST_FAILURE_KEY, TRIAL_CLOUD_MESSAGE,
  PBKDF2_ITERATIONS, cloudAllowed, cleFacile, getCloudSyncConfig, isTrial,
} from './cloud-sync.js';
import { accordEtude } from './sync-oubli.js';
import { isStoreApp, storeTextsForPage } from './store-app.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const noterEcran = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/sync-screen.js' });

// Le tableau de bord rend la boîte « Réseau » avant celle de la synchronisation : elle nous
// transmet son navigateur d'écrans. C'est le seul moyen d'ouvrir un écran depuis
// cloud-cohort.js, qui ne reçoit pas de navigateur (dashboard.js n'est pas modifié ici).
let navigatorRef = null;
export function rememberScreenNavigator(nav) {
  if (nav && typeof nav.openScreen === 'function') navigatorRef = nav;
}
export const screenNavigator = () => navigatorRef;
// Lot AL (A04-28) : depuis la page Progrès, Retour ramène à la page Progrès entière, plus à une boîte seule sans sortie.
export const ouvrirPuisRevenir = (nav, ecran) => nav.openScreen(ecran, () => import('./dashboard.js').then((m) => m.dashboardScreen(nav)));

// Lot AL (A04-45) : le rôle est gardé en code (aba.js) ; à l'écran, un vrai mot.
const ROLES = { parents: 'les parents', psy: 'la psychologue', teacher: 'l’école' };
export const nomDuRole = (id) => ROLES[id] || 'les parents';

async function readState() {
  try {
    const [cfg, lastSync, accord, echec] = await Promise.all([
      getCloudSyncConfig(),
      db.getSetting(LAST_SYNC_KEY),
      accordEtude(),
      db.getSetting(LAST_FAILURE_KEY),
    ]);
    return { cfg, lastSync: lastSync && typeof lastSync === 'object' ? lastSync : null, optIn: accord.oui, echec: Number(echec?.at) || 0 };
  } catch (error) {
    noterEcran('sync_state_read_failed', error);
    return null;
  }
}

const mergedCount = (lastSync) => ['trialsAdded', 'orthoAdded', 'abcAdded', 'scheduleAdded', 'cardsChanged']
  .reduce((sum, key) => sum + (Number(lastSync?.[key]) || 0), 0);

const heureDe = (at) => `${formatDate(at, 'fr')} · ${formatTime(at, 'fr')}`; // un point : « à » restait en français en arabe
// Lot AL (A04-24, A04-27, A04-35) : l'envoi automatique et son dernier échec sont dits ; Mode équipe coupé, la copie du serveur aussi.
function lastSendCard(lastSync, { team, auto, echec }) {
  const enPlus = [
    auto ? h('p', { class: 'pro-note sync-sub' }, 'L’envoi automatique est activé : Kalimati envoie aussi à chaque ouverture.') : null,
    echec ? h('p', { class: 'pro-note sync-sub' }, `Dernier essai automatique : pas réussi (${heureDe(echec)}). Touchez « Synchroniser maintenant » pour voir pourquoi.`) : null,
    !team && lastSync?.lastSyncAt && !lastSync.copieEffacee ? h('p', { class: 'pro-note sync-sub' }, 'Une copie chiffrée est peut-être encore sur le serveur. Pour l’effacer : ouvrez Réseau, activez le Mode équipe, puis touchez « Effacer le relais serveur ».') : null,
  ];
  if (!lastSync?.lastSyncAt) {
    return h('section', { class: 'pro-card' },
      h('h3', { class: 'sync-card-title' }, 'Dernier envoi'),
      h('p', { class: 'pro-note' }, auto ? 'Aucun envoi synchronisé pour le moment.'
        : 'Aucun envoi synchronisé pour le moment. À part le compteur anonyme d’installations, Kalimati n’envoie que lorsque vous touchez « Synchroniser maintenant ».'),
      ...enPlus);
  }
  const when = heureDe(lastSync.lastSyncAt);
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
      `${nomDuRole(lastSync.authorRole)} · ${formatNumber(merged, 'fr')} élément${merged > 1 ? 's' : ''} fusionné${merged > 1 ? 's' : ''} à cet envoi.`),
    ...enPlus);
}

function queueCard(auto) {
  return h('section', { class: 'pro-card' },
    h('div', { class: 'sync-empty' },
      h('span', { class: 'sync-empty-ico', 'aria-hidden': 'true' }, appIcon('refresh', 20)),
      h('strong', {}, 'Aucun envoi en attente'),
      h('p', { class: 'pro-note' }, auto ? 'Il n’y a pas de file : un seul paquet chiffré part à la demande et à chaque ouverture. Rien ne réessaie tout seul entre deux ouvertures.'
        : 'Il n’y a pas de file : un seul paquet chiffré part à la demande, et rien ne réessaie tout seul en arrière-plan.')));
}

function conflictCard() {
  return h('section', { class: 'pro-card' },
    h('div', { class: 'sync-empty' },
      h('span', { class: 'sync-empty-ico', 'aria-hidden': 'true' }, appIcon('check', 20)),
      h('strong', {}, 'Aucun conflit à afficher'),
      h('p', { class: 'pro-note' }, 'À la fusion, la version la plus récente par identifiant est gardée : un essai, une note ou une carte ne se duplique pas.'),
      h('p', { class: 'pro-note' }, 'Si deux téléphones ont changé la même histoire ou la même note du carnet, les deux textes restent. L’histoire en plus porte « (2) » : gardez celle que vous voulez.')));
}

function configRow(title, sub, chip, tone = 'todo') {
  return h('div', { class: 'sync-config-row' },
    h('div', { class: 'pro-grow' }, h('strong', {}, title), h('p', { class: 'pro-note' }, sub)),
    h('span', { class: `pro-chip pro-chip--${tone}` }, chip));
}

function configCard(cfg, optIn) {
  const key = String(cfg?.familyKey || '').trim();
  // 11.07 (réponse 66) : une clé déjà utilisée n'est jamais en faute. Si elle est facile à deviner, un conseil calme.
  const facile = Boolean(key) && cleFacile(key);
  const server = !cfg?.supabaseUrl
    ? ['non configuré', 'todo']
    : cfg.supabaseUrl === DEFAULT_SUPABASE_URL
      ? ['serveur Kalimati', 'done']
      : ['serveur personnalisé', 'info'];
  return h('section', { class: 'pro-card' },
    h('h3', { class: 'sync-card-title' }, 'Configuration'),
    configRow('Clé familiale', key ? `${formatNumber(key.length, 'fr')} caractères, gardée dans ce téléphone` : 'pas encore créée', facile ? 'à renforcer' : 'prête', facile ? 'info' : key ? 'done' : 'todo'),
    facile ? h('p', { class: 'pro-note sync-sub' }, 'Cette clé marche toujours. Mais elle est facile à deviner. Quand vous avez un moment : Progrès → Synchronisation → « Créer une clé sûre ».') : null,
    configRow('Serveur relai', String(cfg?.supabaseUrl || 'adresse absente').replace(/^https?:\/\//, ''), server[0], server[1]),
    configRow('Envoi automatique', 'à chaque ouverture, avec Internet, seulement si le Mode équipe est actif', cfg?.autoSyncWifi ? 'activé' : 'désactivé', cfg?.autoSyncWifi ? 'done' : 'todo'),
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
      .then(({ networkScreen }) => (nav.pushScreen ? nav.pushScreen(() => networkScreen(nav)) : nav.openScreen(() => networkScreen(nav), () => syncScreen(nav))))
      .catch((error) => noterEcran('sync_open_network_failed', error));
  };

  async function paint() {
    const state = await readState();
    const trial = isTrial();
    const team = isTeamMode();
    const { cfg, lastSync, optIn, echec } = state || { cfg: null, lastSync: null, optIn: false, echec: 0 };
    const auto = team && !trial && cfg?.autoSyncWifi === true;
    if (isStoreApp()) { // Lot AL (A04-43) : la synchro est fermée dans l'appli des stores
      subtitle.textContent = '';
      body.replaceChildren(h('section', { class: 'pro-card' }, h('p', { class: 'pro-note' }, storeTextsForPage().team)),
        h('button', { type: 'button', class: 'pro-btn pro-btn--ghost', onclick: () => nav?.back?.() }, appIcon('arrow-left', 18), 'Revenir aux réglages'));
      body.removeAttribute('aria-busy');
      return;
    }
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
      lastSendCard(lastSync, { team, auto, echec: auto ? echec : 0 }),
      h('p', { class: 'pro-section' }, 'File d’envoi'),
      queueCard(auto),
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
    noterEcran('sync_screen_failed', error);
  });
  return screen;
}
