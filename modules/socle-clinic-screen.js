// socle-clinic-screen.js — écran « Socle clinique » (maquette X08).
// Rôle : montrer d'un coup d'œil que rien ne sort du téléphone : réseau coupé,
// requêtes externes depuis l'ouverture, cache hors ligne, base locale, journal d'erreurs.
// Aucune requête n'est émise pour cet écran : tout est lu dans le téléphone.
// Dépendances : db.js, util.js, ui-icons.js, network-policy.js, team-mode.js, version.js,
//   child-profiles.js, error-log.js, store-app.js.
// API exportée : socleClinicScreen(nav), externalRequestCount().
// État partagé : aucun. Journal erreurs : LOG_TYPES.JS_RUNTIME si une lecture échoue.
// Tests : tools/capture-lot-i.mjs (X08), tools/test-clinical-mode.mjs, tools/test-lot-al-a07.mjs.
import * as db from '../db.js';
import { h } from './util.js';
import { appIcon } from './ui-icons.js';
import { isTeamMode, isForcedOffline, setTeamMode, NETWORK_MODE_KEY, NETWORK_MODE_TEAM } from './network-policy.js';
import { applyStrictClinicalMode } from './team-mode.js';
import { CACHE_VERSION, TRIAL_CACHE_VERSION } from './version.js';
import { listChildren } from './child-profiles.js';
import { LOG_TYPES, loadErrorLog, getErrorLogSnapshot, logDiagnostic } from './error-log.js';
import { isStoreApp, storeTextsForPage } from './store-app.js'; // Lot AB (v10.96)

const isTrial = () => globalThis.KalimatiStorage?.isTrial?.() === true;
const cacheName = () => (isTrial() ? TRIAL_CACHE_VERSION : CACHE_VERSION);
const noter = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/socle-clinic-screen.js', sev: 'warn' });

// Lot AL (A07-39) : le téléphone ne garde qu'un certain nombre de lignes. Quand la liste est pleine, on ne sait plus
// combien de requêtes sont parties : l'écran le dit au lieu d'afficher « ✓ 0 ».
let listeRequetesPleine = false;
if (typeof performance !== 'undefined') performance.addEventListener?.('resourcetimingbufferfull', () => { listeRequetesPleine = true; });
const LIMITE_HABITUELLE = 250; // taille gardée par les navigateurs quand personne n'a demandé plus (boot-guard.js en demande 5000)

// Les requêtes réellement parties depuis l'ouverture, hors fichiers de l'application.
// Lecture seule de performance.getEntriesByType : aucun espion, aucune donnée envoyée.
// Rend { count, incomplete } ou null si le téléphone ne sait pas mesurer.
export function externalRequestCount() {
  try {
    if (typeof performance?.getEntriesByType !== 'function') return null;
    // Dans l'application iPhone, l'adresse est capacitor://localhost : ses propres fichiers étaient comptés comme des requêtes.
    const own = `${location.protocol}//${location.host}/`;
    const entries = performance.getEntriesByType('resource');
    const count = entries.filter((entry) => /^https?:/i.test(entry.name) && !entry.name.startsWith(own)).length;
    return { count, incomplete: listeRequetesPleine || entries.length === LIMITE_HABITUELLE };
  } catch {
    noter('socle_requests_read_failed');
    return null;
  }
}

function requestsChip(requests) {
  if (!requests || (requests.incomplete && !requests.count)) return { chip: 'non mesuré', tone: 'warn' };
  if (requests.incomplete) return { chip: `au moins ${requests.count}`, tone: 'warn' };
  return requests.count ? { chip: String(requests.count), tone: 'warn' } : { chip: '✓ 0', tone: 'ok' };
}

// Lot AL (A07-38) : une erreur grave se voit d'abord. Avant, la pastille disait « ✓ aucune » même avec des pannes dans le journal.
function journalChip(entries) {
  if (!entries) return { chip: 'à vérifier', tone: 'warn' };
  const total = (list) => list.reduce((sum, entry) => sum + (Number(entry.count) || 1), 0);
  const graves = total(entries.filter((entry) => entry?.sev === 'error'));
  const soft = total(entries.filter((entry) => entry?.sev !== 'error'));
  if (graves) return { chip: `${graves} à signaler`, tone: 'warn' };
  return { chip: soft ? `${soft} douce${soft > 1 ? 's' : ''}` : '✓ aucune', tone: 'info' };
}

function controlRow({ icon, title, sub, chip, tone = 'ok' }) {
  return h('div', { class: 'pro-card socle-row' },
    h('span', { class: 'socle-row-icon', 'aria-hidden': 'true' }, icon),
    h('span', { class: 'socle-row-text' }, h('strong', {}, title), h('span', { class: 'pro-sub' }, sub)),
    h('span', { class: `pro-chip pro-chip--${tone}` }, chip));
}

export function socleClinicScreen(nav) {
  const body = h('div', { class: 'socle-body', 'aria-busy': 'true' });
  const screen = h('div', { class: 'screen socle-screen' },
    h('div', { class: 'pro-head socle-head' },
      h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Retour', onclick: () => nav?.back?.() }, appIcon('arrow-left', 18)),
      h('div', { class: 'pro-titles' },
        h('h2', {}, 'Socle clinique'),
        h('p', { class: 'pro-sub' }, 'Une seule exception : le compteur anonyme'))),
    body);
  let message = '';

  async function paint() {
    const [dbOk, journalEntries] = await Promise.all([
      db.getSetting('seeded').then(() => true).catch(() => { noter('socle_db_read_failed'); return false; }),
      loadErrorLog().then(() => getErrorLogSnapshot()).catch(() => { noter('socle_journal_read_failed'); return null; }),
    ]);
    let cacheOk = null;
    try { cacheOk = typeof caches !== 'undefined' ? (await caches.keys()).includes(cacheName()) : null; } catch { noter('socle_cache_read_failed'); }
    const requests = requestsChip(externalRequestCount());
    const journal = journalChip(journalEntries);
    const kids = listChildren().length || 1;

    // La case dit « réseau coupé » : cochée quand le Socle clinique est actif, jamais l’inverse.
    // Lot AB (v10.96) : dans l'appli des stores, le réseau reste coupé (case figée).
    const toggle = h('input', { type: 'checkbox', class: 'socle-switch', checked: isTeamMode() ? null : 'checked', disabled: isStoreApp() ? true : null });
    // A05-45 : en mode étude, le réseau est verrouillé ; la case se recochait seule, sans dire pourquoi.
    const study = !isStoreApp() && isForcedOffline();
    if (study) toggle.disabled = true;
    let busy = false;
    toggle.onchange = async () => {
      if (busy) return;
      busy = true;
      let kept = false;
      try {
        if (toggle.checked) kept = await applyStrictClinicalMode();
        else {
          await setTeamMode(true);
          kept = (await db.getSetting(NETWORK_MODE_KEY)) === NETWORK_MODE_TEAM;
        }
      } catch { noter('socle_toggle_failed'); }
      busy = false;
      // A04-42, A05-26 : dire quand le choix n'a pas pu être gardé (même phrase que dans Progrès).
      message = kept ? '' : '⚠️ Ce choix vaut pour cette fois seulement : il n’a pas pu être gardé. La mémoire du téléphone est peut-être pleine. Libérez de la place, puis recommencez.';
      await paint();
    };
    const cut = !isTeamMode();
    const switchCard = h('div', { class: `pro-card socle-switch-card${cut ? ' is-cut' : ''}` },
      h('div', { class: 'socle-switch-text' },
        h('strong', {}, cut ? 'Réseau coupé, hors compteur anonyme' : 'Mode équipe activé'),
        h('span', { class: 'pro-sub' }, cut ? 'Le mode le plus protecteur, actif par défaut' : 'Les fonctions réseau restent éteintes une par une')),
      h('label', { class: 'socle-switch-label' }, toggle, h('span', { class: 'sr-only' }, 'Réseau coupé, hors compteur anonyme')));

    const note = study ? 'Mode étude en cours : le réseau reste coupé. Votre choix reviendra à la fin du mode étude.' : message;

    body.replaceChildren(
      switchCard,
      ...(note ? [h('p', { class: 'note', role: 'status' }, note)] : []),
      h('p', { class: 'socle-section-label' }, 'Contrôle'),
      controlRow({ icon: '📡', title: 'Requêtes depuis l’ouverture', sub: 'hors mises à jour demandées', ...requests }),
      controlRow({ icon: '📦', title: 'Cache', sub: cacheName(), chip: cacheOk === true ? '✓ à jour' : cacheOk === false ? 'à préparer' : 'non mesurable', tone: cacheOk === true ? 'ok' : 'warn' }),
      controlRow({ icon: '🗄️', title: 'Base locale', sub: `version ${db.DB_VERSION} · ${kids} enfant${kids > 1 ? 's' : ''}`, chip: dbOk ? '✓ ok' : 'à vérifier', tone: dbOk ? 'ok' : 'warn' }),
      controlRow({ icon: '📋', title: 'Journal d’erreurs', sub: '150 entrées max · sans données personnelles', ...journal }),
      h('p', { class: 'note socle-note' }, isStoreApp() ? storeTextsForPage().team : 'La synchro d’équipe est un choix séparé. Elle ne s’active jamais par accident.'));
    body.removeAttribute('aria-busy');
  }

  paint().catch(() => {
    noter('socle_screen_failed');
    body.removeAttribute('aria-busy');
    body.replaceChildren(h('p', { class: 'note' }, 'L’état du Socle clinique ne peut pas être lu pour le moment.'));
  });
  return screen;
}
