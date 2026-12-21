// socle-clinic-screen.js — écran « Socle clinique » (maquette X08).
// Rôle : montrer d'un coup d'œil que rien ne sort du téléphone : réseau coupé,
// requêtes externes depuis l'ouverture, cache hors ligne, base locale, journal d'erreurs.
// Aucune requête n'est émise pour cet écran : tout est lu dans le téléphone.
// Dépendances : db.js, util.js, ui-icons.js, network-policy.js, team-mode.js, version.js,
//   child-profiles.js, error-log.js.
// API exportée : socleClinicScreen(nav, state).
// État partagé : aucun. Journal erreurs : LOG_TYPES.JS_RUNTIME si une lecture échoue.
// Tests : tools/capture-lot-i.mjs (X08), tools/test-clinical-mode.mjs.
import * as db from '../db.js';
import { h } from './util.js';
import { appIcon } from './ui-icons.js';
import { isTeamMode, setTeamMode } from './network-policy.js';
import { applyStrictClinicalMode } from './team-mode.js';
import { CACHE_VERSION, TRIAL_CACHE_VERSION } from './version.js';
import { listChildren } from './child-profiles.js';
import { LOG_TYPES, loadErrorLog, getErrorLogSnapshot, logDiagnostic } from './error-log.js';
import { isStoreApp, storeTextsForPage } from './store-app.js'; // Lot AB (v10.96)

const isTrial = () => globalThis.KalimatiStorage?.isTrial?.() === true;
const cacheName = () => (isTrial() ? TRIAL_CACHE_VERSION : CACHE_VERSION);
// Si le journal échoue lui-même (stockage saturé), on compte l'échec sans boucler.
let journalFailures = 0;

// Les requêtes réellement parties depuis l'ouverture, hors fichiers de l'application.
// Lecture seule de performance.getEntriesByType : aucun espion, aucune donnée envoyée.
function externalRequestCount() {
  try {
    if (typeof performance?.getEntriesByType !== 'function') return null;
    const origin = location.origin;
    return performance.getEntriesByType('resource').filter((entry) => {
      try { return new URL(entry.name).origin !== origin; } catch { return false; }
    }).length;
  } catch {
    return null;
  }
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

  async function paint() {
    const [dbOk, journalEntries] = await Promise.all([
      db.getSetting('seeded').then(() => true).catch(() => false),
      loadErrorLog().then(() => getErrorLogSnapshot()).catch(() => []),
    ]);
    let cacheOk = null;
    try { cacheOk = typeof caches !== 'undefined' ? (await caches.keys()).includes(cacheName()) : null; } catch { cacheOk = null; }
    const requests = externalRequestCount();
    const soft = journalEntries.filter((entry) => entry?.sev !== 'error').reduce((sum, entry) => sum + (Number(entry.count) || 1), 0);
    const kids = listChildren().length || 1;

    // La case dit « réseau coupé » : cochée quand le Socle clinique est actif, jamais l’inverse.
    // Lot AB (v10.96) : dans l'appli des stores, le réseau reste coupé (case figée).
    const toggle = h('input', { type: 'checkbox', class: 'socle-switch', checked: isTeamMode() ? null : 'checked', disabled: isStoreApp() ? true : null });
    let busy = false;
    toggle.onchange = async () => {
      if (busy) return;
      busy = true;
      try {
        if (toggle.checked) await applyStrictClinicalMode();
        else await setTeamMode(true);
      } catch {
        try { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'socle_toggle_failed', { module: 'modules/socle-clinic-screen.js', sev: 'warn' }); } catch { journalFailures += 1; }
      }
      busy = false;
      await paint();
    };
    const cut = !isTeamMode();
    const switchCard = h('div', { class: `pro-card socle-switch-card${cut ? ' is-cut' : ''}` },
      h('div', { class: 'socle-switch-text' },
        h('strong', {}, cut ? 'Réseau coupé, hors compteur anonyme' : 'Mode équipe activé'),
        h('span', { class: 'pro-sub' }, cut ? 'Le mode le plus protecteur, actif par défaut' : 'Les fonctions réseau restent éteintes une par une')),
      h('label', { class: 'socle-switch-label' }, toggle, h('span', { class: 'sr-only' }, 'Réseau coupé, hors compteur anonyme')));

    body.replaceChildren(
      switchCard,
      h('p', { class: 'socle-section-label' }, 'Contrôle'),
      controlRow({ icon: '📡', title: 'Requêtes depuis l’ouverture', sub: 'hors mises à jour demandées', chip: requests === null ? 'non mesuré' : `✓ ${requests}`, tone: requests ? 'warn' : 'ok' }),
      controlRow({ icon: '📦', title: 'Cache', sub: cacheName(), chip: cacheOk === true ? '✓ à jour' : cacheOk === false ? 'à préparer' : 'non mesurable', tone: cacheOk === true ? 'ok' : 'warn' }),
      controlRow({ icon: '🗄️', title: 'Base locale', sub: `version 13 · ${kids} enfant${kids > 1 ? 's' : ''}`, chip: dbOk ? '✓ ok' : 'à vérifier', tone: dbOk ? 'ok' : 'warn' }),
      controlRow({ icon: '📋', title: 'Journal d’erreurs', sub: '150 entrées max · sans données personnelles', chip: soft ? `${soft} douce${soft > 1 ? 's' : ''}` : '✓ aucune', tone: 'info' }),
      h('p', { class: 'note socle-note' }, isStoreApp() ? storeTextsForPage().team : 'La synchro d’équipe est un choix séparé. Elle ne s’active jamais par accident.'));
    body.removeAttribute('aria-busy');
  }

  paint().catch(() => {
    body.removeAttribute('aria-busy');
    body.replaceChildren(h('p', { class: 'note' }, 'L’état du Socle clinique ne peut pas être lu pour le moment.'));
  });
  return screen;
}
