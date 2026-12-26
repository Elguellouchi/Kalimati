// app-update.js — L1-08 : activation et rechargement uniquement quand l'application passe en arrière-plan.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : version.js, util.js, error-log.js, native-bridge.js.
// API exportée : startAppUpdateWatch, updateBox.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-update.mjs, tools/test-lot-al-a01.mjs.
// L1-08 : activation et rechargement uniquement quand l'application passe en arrière-plan.
import { APP_VERSION } from './version.js';
import { h } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { isNativeApp } from './native-bridge.js';

const noter = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/app-update.js', sev: 'warn' });

let registration = null;
let applying = false;
let reloadPending = false;
// Version légère (11.13) : chaque recherche est une demande au site. Le navigateur en fait une à l'ouverture ; ensuite, une par heure suffit.
const RECHERCHE_MS = 3600000;
let derniereRecherche = Date.now();

function activateWaiting() {
  if (!registration?.waiting || applying) return;
  // Ne pas remplacer un worker tiers qui contrôlerait déjà cette portée.
  if (registration.active && !registration.active.scriptURL.endsWith('/sw.js')) return;
  applying = true;
  registration.waiting.postMessage({ type: 'SKIP_WAITING' });
}

export function startAppUpdateWatch() {
  if (!('serviceWorker' in navigator)) return;
  // Lot V : l'application des stores embarque ses fichiers et se met à jour par le store.
  // Un ancien cache hors ligne servirait des fichiers périmés : on n'en installe aucun.
  if (isNativeApp()) {
    navigator.serviceWorker.getRegistrations?.().then((regs) => regs.forEach((reg) => reg.unregister())).catch((error) => noter('service_worker_remove_failed', error));
    return;
  }
  let avait = Boolean(navigator.serviceWorker.controller); // sinon, premier changement = première installation : la page est déjà la bonne
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!applying && !avait) { avait = true; return; }
    applying = false;
    if (document.visibilityState === 'hidden') location.reload();
    else reloadPending = true;
  });
  navigator.serviceWorker.register('./sw.js', {
    updateViaCache: 'none',
    scope: './',
  }).then((reg) => {
    registration = reg;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (navigator.onLine === false || Date.now() - derniereRecherche < RECHERCHE_MS) return;
        derniereRecherche = Date.now();
        reg.update().catch((error) => { derniereRecherche = 0; noter('service_worker_update_failed', error); });
        return;
      }
      if (reloadPending) {
        reloadPending = false;
        location.reload();
        return;
      }
      activateWaiting();
    });
  }).catch((error) => noter('service_worker_register_failed', error)); // Lot AL (A01-08) : l'appli marche quand même, mais pas sans Internet
}

const PRETE = 'Une nouvelle version est prête. Elle s’appliquera quand l’application passera en arrière-plan.';

// Lot AL (A01-06) : dit ce qui s'est vraiment passé. Avant, « Vous êtes à jour » s'affichait aussi sans Internet.
async function verifier(status) {
  status.textContent = 'Recherche de mise à jour…';
  try {
    // Lot AL (A01-07) : « ready » n'arrive jamais si rien n'est installé ; getRegistration répond toujours.
    registration = registration || await navigator.serviceWorker.getRegistration();
  } catch (error) { noter('service_worker_unavailable', error); }
  if (!registration) {
    status.textContent = 'Mise à jour indisponible : ouvrez Kalimati depuis le site ou l’icône installée.';
    return;
  }
  let repondu = true;
  try { await registration.update(); } catch (error) { repondu = false; noter('service_worker_update_failed', error); }
  const nouvelle = registration.installing;
  if (registration.waiting) status.textContent = PRETE;
  else if (nouvelle) {
    status.textContent = 'Une nouvelle version se télécharge. Elle s’appliquera quand l’application passera en arrière-plan.';
    nouvelle.addEventListener('statechange', () => { if (nouvelle.state === 'installed') status.textContent = PRETE; });
  } else if (repondu) status.textContent = `Vous êtes à jour (version ${APP_VERSION}).`;
  else status.textContent = 'Pas de réponse d’Internet : la vérification n’a pas pu se faire. Réessayez plus tard.';
}

export function updateBox() {
  // Lot AL (A01-07) : l'application des stores est mise à jour par le store. Pas de bouton qui ne répondrait jamais.
  const store = isNativeApp();
  const status = h('p', { class: 'note' }, store
    ? `Version ${APP_VERSION} · la mise à jour se fait par le magasin d’applications du téléphone.`
    : `Version ${APP_VERSION} · une nouvelle version s'applique quand l'application passe en arrière-plan.`);
  const check = store ? null : h('button', { type: 'button', class: 'btn ghost', onclick: async () => {
    check.disabled = true;
    try { await verifier(status); } finally { check.disabled = false; }
  } }, '🔎 Vérifier une mise à jour');
  return h('section', { class: 'card-box' }, h('h3', {}, '🔄 Mise à jour de l’application'), status, check ? h('div', { class: 'row' }, check) : null);
}
