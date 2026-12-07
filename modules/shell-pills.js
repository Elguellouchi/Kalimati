// modules/shell-pills.js — Lot I (v10.79) : les petites pilules de la coque.
// Deux choses seulement, et aucune donnée :
//   - la pilule « Sauvegarde · il y a N j » (mode parent) ouvre directement la section sauvegarde ;
//   - la pilule « Hors-ligne · tout fonctionne » dit l'état du réseau, sans rouge ni son.
// Dépendances : aucune. État partagé : aucun. Journal erreurs : aucun. Tests : e2e critical-flows.
import { h } from './util.js';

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
  if (net) {
    const paint = () => { net.hidden = navigator.onLine !== false; };
    paint();
    window.addEventListener('online', paint);
    window.addEventListener('offline', paint);
  }
}

// Utile aux écrans qui fabriquent leur propre bandeau : la même pilule, jamais un emoji.
export const shellPill = (text, cls = '') => h('span', { class: `util ${cls}`.trim() }, text);
