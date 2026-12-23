// pause.js — Le même bouton du panneau parent relance.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : speech.js, error-log.js, section-i18n.js, languages.js, temps-pause.js.
// API exportée : isPaused, setPause, setupPause.
// État partagé : la pause en cours est gardée dans temps-pause.js (les minuteries des jeux la lisent aussi).
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a11.mjs, tools/e2e/accessibility-autism.spec.mjs (TAcc-10 à 12).
// Lot 10 (L10-04) : pause décidée par l'adulte. L'écran de l'enfant est figé (aucun toucher ne part),
// la voix s'arrête, les aides de la barre rapide se cachent et un grand « Pause » reste affiché.
// Le même bouton du panneau parent relance. Aucune donnée n'est modifiée.
import { stopSpeaking } from '../speech.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { tx, getActiveLang } from './section-i18n.js';
import { isExtraLang } from './languages.js';
import { enPause, poserPause } from './temps-pause.js';

// Lot AL (C01-14) : la barre des temps du verbe est figée elle aussi.
const FROZEN_ZONES = ['#view', '#strip', '#spaces', '#morph-slot'];
let banner = null;
let medias = []; // sons et vidéos arrêtés par la pause, relancés à la reprise
let gardeClics = false;

// Lot AL (A11-46) : le bouton parle la langue choisie. En darija et en arabe, l'écran le traduit (textes-ar-4.js).
const texte = (cle, fr) => (isExtraLang(getActiveLang()) ? tx(cle, getActiveLang()) : fr);

export function isPaused() {
  return enPause();
}

function ensureBanner() {
  if (banner) return banner;
  banner = document.createElement('div');
  banner.className = 'pause-banner';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');
  banner.hidden = true;
  document.body.append(banner);
  return banner;
}

// Lot AL (A11-13) : « inert » bloque le doigt, pas les clics faits par le programme. Le contacteur et le regard
// choisissaient encore une réponse derrière l'écran « Pause ».
function bloquerClics() {
  if (gardeClics || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  gardeClics = true;
  window.addEventListener('click', (event) => {
    if (!enPause() || !event.target || !event.target.closest || !event.target.closest(FROZEN_ZONES.join(','))) return;
    event.stopImmediatePropagation();
    event.preventDefault();
  }, true);
}

function arreterMedias() {
  medias = [...document.querySelectorAll('audio, video')].filter((media) => media.paused === false);
  document.querySelectorAll('audio, video').forEach((media) => {
    try { media.pause(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_deja_arrete', { module: 'modules/pause.js', sev: 'warn' }); }
  });
}

function relancerMedias() {
  medias.filter((media) => media.isConnected).forEach((media) => { media.play()?.catch?.(() => {}); }); // refus normal du navigateur
  medias = [];
}

export function setPause(on) {
  const paused = Boolean(on);
  const avant = enPause();
  bloquerClics();
  document.body.classList.toggle('paused', paused);
  for (const selector of FROZEN_ZONES) {
    const zone = document.querySelector(selector);
    if (zone) zone.inert = paused;
  }
  const panneau = ensureBanner();
  panneau.textContent = texte('pauseTimer', '⏸ Pause');
  panneau.hidden = !paused;
  const button = document.getElementById('pause');
  if (button) {
    button.textContent = paused ? texte('resumeTimer', '▶ Reprendre') : texte('pauseTimer', '⏸ Pause');
    button.setAttribute('aria-pressed', String(paused));
    if (paused) button.focus();
  }
  if (paused && !avant) arreterMedias();
  if (paused) stopSpeaking();
  poserPause(paused); // les minuteries des jeux s'arrêtent, ou reprennent où elles en étaient
  if (!paused && avant) relancerMedias();
  return paused;
}

export function setupPause() {
  const button = document.getElementById('pause');
  if (!button) return;
  button.addEventListener('click', () => setPause(!enPause()));
  ensureBanner(); // la bande existe avant la première pause : le lecteur d'écran l'annoncera
}
