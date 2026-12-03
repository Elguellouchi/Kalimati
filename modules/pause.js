// Lot 10 (L10-04) : pause décidée par l'adulte. L'écran de l'enfant est figé (aucun toucher ne part),
// la voix s'arrête, les aides de la barre rapide se cachent et un grand « Pause » reste affiché.
// Le même bouton du panneau parent relance. Aucune donnée n'est modifiée.
import { stopSpeaking } from '../speech.js';

const FROZEN_ZONES = ['#view', '#strip', '#spaces'];
let paused = false;
let banner = null;

export function isPaused() {
  return paused;
}

function ensureBanner() {
  if (banner) return banner;
  banner = document.createElement('div');
  banner.className = 'pause-banner';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');
  banner.textContent = '⏸ Pause';
  banner.hidden = true;
  document.body.append(banner);
  return banner;
}

export function setPause(on) {
  paused = Boolean(on);
  document.body.classList.toggle('paused', paused);
  for (const selector of FROZEN_ZONES) {
    const zone = document.querySelector(selector);
    if (zone) zone.inert = paused;
  }
  ensureBanner().hidden = !paused;
  const button = document.getElementById('pause');
  if (button) {
    button.textContent = paused ? '▶ Reprendre' : '⏸ Pause';
    button.setAttribute('aria-pressed', String(paused));
    if (paused) button.focus();
  }
  if (paused) {
    stopSpeaking();
    document.querySelectorAll('audio').forEach((audio) => { try { audio.pause(); } catch { /* déjà arrêté */ } });
  }
  return paused;
}

export function setupPause() {
  const button = document.getElementById('pause');
  if (!button) return;
  button.addEventListener('click', () => setPause(!paused));
  // Une mise à jour de l'application ne doit jamais laisser l'écran figé sans son bouton.
  ensureBanner();
}
