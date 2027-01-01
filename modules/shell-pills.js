// modules/shell-pills.js — Lot I (v10.79) : les petites pilules de la coque.
// Quatre choses seulement, et aucune donnée :
//   - la pilule « Sauvegarde · il y a N j » (mode parent) ouvre directement la section sauvegarde ;
//   - la pilule « Hors-ligne · tout fonctionne » et le bandeau X01 disent l'état du réseau, sans rouge ni son ;
//   - le bandeau X07 propose « Plus tard » ou « Redémarrer maintenant » quand une version attend.
// Dépendances : error-log.js, etat-sauvegarde.js, languages.js, lot-l-i18n.js, messages-adultes.js, util.js. État partagé : aucun. Tests : e2e critical-flows, tools/test-lot-al-a08.mjs.
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { phrasePastille } from './etat-sauvegarde.js'; // Lot 1 (1.h)
import { formatDarijaText } from './languages.js';
import { lotLText } from './lot-l-i18n.js';
import { msg } from './messages-adultes.js';
import { mettreEnVue } from './util.js';

// Texte court de la pilule, à partir de l'état déjà lu par showBackupAge() (app.js).
export function paintBackupPill(etat, parent) {
  const pill = document.getElementById('backup-pill');
  const label = document.getElementById('backup-pill-label');
  if (pill) pill.hidden = !parent;
  if (label) label.textContent = phrasePastille(etat);
  const explique = document.getElementById('backup-explique'); // sous la date, dans les Réglages parent : pourquoi elle est vieille (01/01/2027)
  if (explique) explique.textContent = msg('copie_explique');
}

// X09 : le bouton calme suit la langue choisie, comme le bouton toilettes. Lot AL (A08-53) : les onze langues.
export function paintCalmLabel(lang) {
  const label = document.querySelector('#calm span');
  if (!label) return;
  label.textContent = lang === 'dr' ? formatDarijaText({ ar: 'هدوء', dr: 'Hdo2' }) : lotLText('calm', lang);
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
      document.dispatchEvent(new CustomEvent('kalimati-voir-sauvegarde')); // backup-ui.js y remet l'étape qui reste, s'il y en a une
      const panneau = document.getElementById('backup-panel'); // une sauvegarde pas finie : le geste qui reste d'abord
      if (panneau && !panneau.hidden) { mettreEnVue(panneau); return; }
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
  // Lot AL (A08-48) : le bandeau s'adresse au parent. Devant l'enfant, un toucher sur « Redémarrer maintenant »
  // rechargeait l'application et effaçait sa phrase. La mise à jour se fait de toute façon en arrière-plan.
  const paint = () => { banner.hidden = !(waiting && document.body.classList.contains('parent')); };
  const show = (worker) => {
    if (!worker || !navigator.serviceWorker.controller) return;
    waiting = worker;
    paint();
  };
  document.addEventListener('kalimati-parent', paint);
  navigator.serviceWorker.ready.then((reg) => {
    if (reg.waiting) show(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const fresh = reg.installing;
      if (!fresh) return;
      fresh.addEventListener('statechange', () => { if (fresh.state === 'installed') show(reg.waiting || fresh); });
    });
  }).catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_maj_indisponible', { module: 'modules/shell-pills.js', sev: 'warn' }));
  if (later) later.onclick = () => { waiting = null; paint(); };
  if (now) now.onclick = () => {
    banner.hidden = true;
    try { waiting?.postMessage({ type: 'SKIP_WAITING' }); } catch {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_maj_refusee', { module: 'modules/shell-pills.js', sev: 'warn' });
    }
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  };
}
