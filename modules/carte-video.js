// carte-video.js — Lot AL : la vidéo d'une carte, en grand, sans le son (le mot est dit par la voix de la carte). Sortie d'app.js.
// Lot AL (A02-39) : la vidéo reste rangée jusqu'au toucher ; elle est lue ici, au moment de la montrer.
// Dépendances : ../db.js, ./idb-crypto.js, ./util.js, ./error-log.js.
// API exportée : playCardVideo.
// État partagé : le numéro du dernier toucher (une seule vidéo s'ouvre). L'adresse temporaire de la vidéo est libérée à la fermeture.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a01.mjs (son coupé), tools/test-lot-al-raccords.mjs (lecture au toucher), e2e généraux.
import { getCard } from '../db.js';
import { estRangee } from './idb-crypto.js';
import { h } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

let toucher = 0;

// Écran quitté ou autre carte touchée pendant la lecture : la vidéo ne s'ouvre pas par-dessus. Fichier illisible : le mot est déjà dit, c'est noté.
async function lireEtMontrer(card) {
  const moi = toucher;
  const ecran = document.querySelector?.('#view')?.firstElementChild;
  try {
    const video = (await getCard(card.id))?.video;
    if (moi !== toucher || ecran !== document.querySelector?.('#view')?.firstElementChild) return;
    if (!video) throw Object.assign(new Error('video'), { name: 'NotReadableError' });
    montrer(card, video);
  } catch (error) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `card_video_unreadable:${error?.name || 'error'}`, { module: 'modules/carte-video.js', sev: 'warn' });
  }
}

export function playCardVideo(card) {
  toucher += 1;
  if (estRangee(card.video)) return lireEtMontrer(card);
  montrer(card, card.video);
  return Promise.resolve();
}

function montrer(card, fichier) {
  const url = URL.createObjectURL(fichier);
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
