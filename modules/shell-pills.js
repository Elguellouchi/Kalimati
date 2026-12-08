// modules/shell-pills.js — Lot I (v10.79) : les petites pilules de la coque.
// Quatre choses seulement, et aucune donnée :
//   - la pilule « Sauvegarde · il y a N j » (mode parent) ouvre directement la section sauvegarde ;
//   - la pilule « Hors-ligne · tout fonctionne » et le bandeau X01 disent l'état du réseau, sans rouge ni son ;
//   - le bandeau X07 propose « Plus tard » ou « Redémarrer maintenant » quand une version attend.
// Dépendances : util.js, error-log.js. État partagé : aucun. Tests : e2e critical-flows.
import { h } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { formatDarijaText } from './languages.js';

// Texte court de la pilule, à partir du nombre de jours déjà calculé par showBackupAge().
export function backupPillText(days) {
  if (days === null || days === undefined) return 'Sauvegarde · jamais';
  if (days === 0) return 'Sauvegarde · aujourd’hui';
  return `Sauvegarde · il y a ${days} j`;
}

export function paintBackupPill(days, parent) {
  const pill = document.getElementById('backup-pill');
  const label = document.getElementById('backup-pill-label');
  if (pill) pill.hidden = !parent;
  if (label) label.textContent = backupPillText(days);
}

// X09 : le bouton calme suit la langue choisie, comme le bouton toilettes.
export function paintCalmLabel(lang) {
  const label = document.querySelector('#calm span');
  if (!label) return;
  label.textContent = lang === 'ar' ? 'هدوء'
    : lang === 'dr' ? formatDarijaText({ ar: 'هدوء', dr: 'Hdo2' }) : 'Calme';
}

export function setupShellPills() {
  const backup = document.getElementById('backup-pill');
  if (backup) {
    backup.onclick = () => {
      const toggle = document.getElementById('pb-toggle');
      if (toggle && toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
      const exportBtn = document.getElementById('export');
      const section = exportBtn && exportBtn.closest('details');
      if (section && !section.open) section.querySelector('summary')?.click();
      if (exportBtn) { exportBtn.scrollIntoView({ block: 'center' }); exportBtn.focus({ preventScroll: true }); }
    };
  }
  const net = document.getElementById('net-pill');
  const offlineBanner = document.getElementById('offline-banner');
  if (net || offlineBanner) {
    // X01 : la pilule ambre et le bandeau ciel disent la même chose, sans rouge ni son.
    const paint = () => {
      const offline = navigator.onLine === false;
      if (net) net.hidden = !offline;
      if (offlineBanner) offlineBanner.hidden = !offline;
    };
    paint();
    window.addEventListener('online', paint);
    window.addEventListener('offline', paint);
  }
  setupUpdateBanner();
}

// X07 : une nouvelle version attend. Le parent choisit « Plus tard » ou « Redémarrer maintenant ».
function setupUpdateBanner() {
  const banner = document.getElementById('update-banner');
  if (!banner || !('serviceWorker' in navigator)) return;
  const later = document.getElementById('update-later');
  const now = document.getElementById('update-now');
  let waiting = null;
  const show = (worker) => {
    if (!worker || !navigator.serviceWorker.controller) return;
    waiting = worker;
    banner.hidden = false;
  };
  navigator.serviceWorker.ready.then((reg) => {
    if (reg.waiting) show(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const fresh = reg.installing;
      if (!fresh) return;
      fresh.addEventListener('statechange', () => { if (fresh.state === 'installed') show(reg.waiting || fresh); });
    });
  }).catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_maj_indisponible', { module: 'modules/shell-pills.js', sev: 'warn' }));
  if (later) later.onclick = () => { banner.hidden = true; };
  if (now) now.onclick = () => {
    banner.hidden = true;
    try { waiting?.postMessage({ type: 'SKIP_WAITING' }); } catch {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_maj_refusee', { module: 'modules/shell-pills.js', sev: 'warn' });
    }
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  };
}

// Utile aux écrans qui fabriquent leur propre bandeau : la même pilule, jamais un emoji.
export const shellPill = (text, cls = '') => h('span', { class: `util ${cls}`.trim() }, text);
