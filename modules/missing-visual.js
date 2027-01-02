// missing-visual.js — erreur douce « image absente » (maquette X05).
// Rôle : quand une image de carte ne peut pas être lue, le dire calmement (ambre, jamais rouge),
// garder la carte utilisable, et laisser l'adulte choisir une autre image.
// Dépendances : util.js, visuals.js, db-fallback (indirect), error-log.js.
// API exportée : installerMissingVisual() (branche une seule écoute), signalerImageAbsente(detail).
// État partagé : aucun. Journal erreurs : LOG_TYPES.JS_RUNTIME (sans nom ni photo).
// Tests : tools/capture-lot-i.mjs (X05).
import { h } from './util.js';
import { openPhotoPickerModal } from './visuals.js';

let installed = false;

function panelFor() {
  let panel = document.getElementById('visual-missing');
  const talk = document.querySelector('#view .talk') || document.querySelector('.screen.talk');
  if (!talk) return null;
  if (!panel) {
    panel = h('div', { class: 'visual-missing-panel', id: 'visual-missing', role: 'status', hidden: true });
    const grid = talk.querySelector('.grid');
    if (grid && grid.parentNode === talk) grid.after(panel);
    else talk.append(panel);
  }
  return panel;
}

export function signalerImageAbsente({ key, label } = {}) {
  // Lot AL (A06-38) : ce message, avec son signe d'alerte, est pour l'adulte. Devant l'enfant, l'image de secours suffit ; le journal garde la trace.
  if (!document.body.classList.contains('parent')) return;
  const panel = panelFor();
  if (!panel) return;
  const retry = h('button', {
    type: 'button', class: 'btn ghost',
    // Lot AL (A06-37) : redessine l'écran (app.js), la photo est relue. Sans `key` : avec elle, views.js croirait la photo retirée.
    onclick: () => { panel.hidden = true; document.dispatchEvent(new CustomEvent('visual-changed')); },
  }, '↻ Réessayer');
  const choose = key ? h('button', {
    type: 'button', class: 'btn primary',
    onclick: () => { openPhotoPickerModal(key, label || '', { sansPhoto: false, textes: [label] }); panel.hidden = true; }, // Parler : photo libre, comme dans son éditeur
  }, 'Choisir une image') : null;
  panel.replaceChildren(
    h('p', { class: 'visual-missing-title' },
      h('span', { class: 'visual-missing-icon', 'aria-hidden': 'true' }, '⚠'),
      h('span', {}, 'Cette image n’est pas dans le téléphone. La carte reste utilisable.')),
    h('div', { class: 'visual-missing-actions' }, retry, choose),
    h('p', { class: 'note visual-missing-note' }, 'Aucune carte n’est supprimée. L’erreur est notée dans le journal, sans nom ni photo.'));
  // Le panneau ne fait défiler l'écran qu'à sa première apparition. Sinon, chaque
  // image manquante (plusieurs cartes, ou un nouvel essai de lecture) tirait la grille
  // hors de vue au milieu des touches : l'enfant perdait sa place (relevé Pixel 393 × 851).
  const firstTime = panel.hidden;
  panel.hidden = false;
  if (firstTime) panel.scrollIntoView?.({ block: 'nearest' });
}

export function installerMissingVisual() {
  if (installed) return;
  installed = true;
  document.addEventListener('kalimati-visual-missing', (event) => signalerImageAbsente(event.detail || {}));
}
