// carte-video.js — Lot AL : la vidéo d'une carte, en grand, sans le son (le mot est dit par la voix de la carte). Sortie d'app.js.
// Dépendances : ./util.js, ./error-log.js.
// API exportée : playCardVideo.
// État partagé : aucun. L'adresse temporaire de la vidéo est libérée à la fermeture.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a01.mjs (son coupé), e2e généraux.
import { h } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export function playCardVideo(card) {
  const url = URL.createObjectURL(card.video);
  const video = h('video', { src: url, autoplay: true, muted: true, playsinline: true });
  // v10.5 (A11) : bouton « Fermer » visible, touche Échap, et retour à la carte touchée.
  const opener = document.activeElement;
  let closed = false;
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  const closeBtn = h('button', { type: 'button', class: 'btn primary video-close-btn', 'aria-label': 'Fermer la vidéo', onclick: (e) => { e.stopPropagation(); close(); } }, '✕ Fermer');
  const overlay = h('div', { class: 'video-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Vidéo : ${card.fr || ''}`, onclick: () => close() }, video, closeBtn);
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    overlay.remove(); URL.revokeObjectURL(url);
    try { opener?.focus?.(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_rien', { module: 'modules/carte-video.js', sev: 'warn' }); }
  }
  document.addEventListener('keydown', onKey);
  video.onended = close;
  video.onerror = close;
  document.body.append(overlay);
  closeBtn.focus();
}
