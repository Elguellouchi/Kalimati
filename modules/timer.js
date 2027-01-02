// « Mon sablier visuel » : un disque qui se remplit doucement, sans tic-tac ni clignotement.
// Silencieux et sans chiffres par défaut ; le compte à rebours chiffré est une option parentale.
// timer.js — sablier visuel silencieux (disque qui se remplit) et petit sablier de quelques secondes.
// v10.62 : le chrome SVG du disque passe par svgNode au lieu de innerHTML.
// Dépendances : ./util.js, ./nour.js, ./section-i18n.js, ./jeux-langues.js, ./temps-pause.js, ./error-log.js.
// API exportée : TIMER_SETTING_KEY, setTimerShowNumbers, getTimerShowNumbers, timerVisualState, visualTimer, hourglass.
// État partagé : le réglage « afficher les chiffres » (timerShowNumbers).
// Journal erreurs : écran impossible à garder allumé (LOG_TYPES.JS_RUNTIME, info).
// Tests : tools/test-lot-al-a11.mjs, tools/test-clinical-mode.mjs (lecture de source), tools/e2e/measure-session.spec.mjs.
import { h, btn, formatTime, svgNode } from './util.js';
import { nour } from './nour.js';
import { tx, getActiveLang } from './section-i18n.js';
import { texteJeu } from './jeux-langues.js';
import { enPause, surPause, minuteurJeu } from './temps-pause.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

function sectorPath(fraction) {
  const f = Math.max(0, Math.min(0.9999, fraction));
  if (f <= 0) return '';
  const angle = f * 2 * Math.PI;
  const x = 50 + 45 * Math.sin(angle);
  const y = 50 - 45 * Math.cos(angle);
  return `M50 50 L50 5 A45 45 0 ${f > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`;
}

// 🕰️ Option parentale : par défaut le sablier est silencieux et se remplit doucement, sans chiffres.
// Le compte à rebours chiffré (et ses alertes) reste une option explicite.
export const TIMER_SETTING_KEY = 'timerShowNumbers';
let timerShowNumbers = false;
export function setTimerShowNumbers(value) { timerShowNumbers = value === true; }
export const getTimerShowNumbers = () => timerShowNumbers;

export function timerVisualState(remaining, total, showNumbers = timerShowNumbers) {
  const safeTotal = Math.max(1, Number(total) || 0);
  const left = Math.max(0, Math.min(safeTotal, Number(remaining) || 0));
  return showNumbers
    ? { fraction: left / safeTotal, showClock: true }
    : { fraction: 1 - left / safeTotal, showClock: false };
}

// Lot AL (A11-49) : l'écran reste allumé pendant que le sablier tourne, sinon l'enfant ne le voit plus au bout de 30 secondes.
// Le navigateur relâche tout seul quand l'application est cachée ; on redemande au retour. Refusé ou absent : rien ne change.
const noterEcran = () => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_ecran_non_garde_allume', { module: 'modules/timer.js', sev: 'info' });
function ecranAllume() {
  let verrou = null;
  let voulu = false;
  const prendre = async () => {
    if (!voulu || verrou || typeof navigator === 'undefined' || !navigator.wakeLock || document.visibilityState === 'hidden') return;
    try {
      const obtenu = await navigator.wakeLock.request('screen');
      if (!voulu || verrou) { obtenu.release().catch(noterEcran); return; }
      verrou = obtenu;
      obtenu.addEventListener?.('release', () => { if (verrou === obtenu) verrou = null; });
    } catch { noterEcran(); }
  };
  return {
    garder() {
      if (voulu) return;
      voulu = true;
      document.addEventListener?.('visibilitychange', prendre);
      prendre();
    },
    laisser() {
      if (!voulu) return;
      voulu = false;
      document.removeEventListener?.('visibilitychange', prendre);
      const ancien = verrou;
      verrou = null;
      if (ancien) ancien.release().catch(noterEcran);
    },
  };
}

// options : minutes, choices (liste de minutes proposées), pose de la loutre, onEnd(secondes), onStart().
// Lot AL (A11-06, A11-49, A11-13) : le temps suit l'heure (écran éteint compris), s'arrête pendant la pause de l'adulte,
// et le sablier d'un écran fermé ne finit jamais : il ne note rien et ne parle pas ailleurs.
export function visualTimer({ minutes = 10, choices = [3, 5, 10, 12, 15], pose = 'stand', color = '#4FC3B8', showNumbers = timerShowNumbers, premierGeste = false, onEnd, onStart } = {}) {
  let total = minutes * 60;
  let remaining = total;
  let running = false;
  let endAt = 0; // heure de fin, en millisecondes ; 0 = arrêté
  let frame = 0;
  let startedAt = null;
  let fini = false; // 11.07 (réponse 40) : séance terminée avant la fin du sablier ; « Démarrer » repart alors de zéro
  let oublierPause = null;
  const ecran = ecranAllume();

  const disc = h('div', { class: 'timer-disc' });
  disc.append(svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="var(--bg)" stroke="var(--line)" stroke-width="2"/>
    <path class="timer-sector" fill="${color}"/></svg>`));
  const sector = disc.querySelector('.timer-sector');
  const clock = h('div', { class: 'timer-clock' }, formatTime(remaining));
  clock.hidden = !showNumbers;
  const select = h('select', { 'aria-label': texteJeu('Durée') }, choices.map((m) => h('option', { value: m, selected: m === minutes }, `${m} min`)));
  const timerText = (key) => tx(key, getActiveLang());
  const startBtn = btn(timerText('startTimer'), () => (running ? pause() : start()), premierGeste ? 'primary premier-geste' : 'primary');
  const resetBtn = btn('↺', () => reset(), 'ghost');

  const draw = () => {
    const view = timerVisualState(remaining, total, showNumbers);
    sector.setAttribute('d', sectorPath(view.fraction));
    clock.hidden = !view.showClock;
    if (view.showClock) clock.textContent = formatTime(Math.ceil(remaining));
  };
  const mesurer = () => { if (endAt) remaining = Math.max(0, (endAt - Date.now()) / 1000); };
  const compter = () => { endAt = Date.now() + remaining * 1000; cancelAnimationFrame(frame); frame = requestAnimationFrame(loop); };
  const arreter = () => {
    mesurer();
    running = false; endAt = 0;
    cancelAnimationFrame(frame);
    ecran.laisser();
    if (oublierPause) { oublierPause(); oublierPause = null; }
  };
  function loop() {
    if (!running) return;
    if (!element.isConnected) { arreter(); return; } // jeu fermé
    if (!endAt) return; // pause de l'adulte
    mesurer();
    if (remaining <= 0) { arreter(); remaining = 0; draw(); startBtn.textContent = timerText('startTimer'); if (onEnd) onEnd(total); return; }
    draw();
    frame = requestAnimationFrame(loop);
  }
  function start() {
    if (running) return;
    if (remaining <= 0 || fini) reset();
    running = true; startBtn.textContent = timerText('pauseTimer');
    if (!startedAt) { startedAt = Date.now(); if (onStart) onStart(); }
    oublierPause = surPause((active) => {
      if (active) { mesurer(); endAt = 0; cancelAnimationFrame(frame); draw(); } else compter();
    });
    ecran.garder();
    if (!enPause()) compter();
  }
  function pause() { arreter(); startBtn.textContent = timerText('resumeTimer'); }
  function reset() { pause(); fini = false; total = Number(select.value) * 60; remaining = total; startedAt = null; startBtn.textContent = timerText('startTimer'); draw(); }
  select.onchange = reset;

  const element = h('div', { class: `timer${showNumbers ? '' : ' timer-silent'}` },
    h('div', { class: 'timer-visual' }, disc, nour({ pose, size: 90 })),
    clock,
    h('div', { class: 'row center' }, select, startBtn, resetBtn));
  draw();

  return {
    element,
    elapsed: () => { mesurer(); return total - remaining; },
    isRunning: () => running,
    stop: arreter,
    finish: () => { arreter(); fini = true; startBtn.textContent = timerText('startTimer'); }, // garde le disque et la durée affichés
  };
}

// Petit sablier visuel (N.2 : 4 secondes, Y.3 : 3 secondes) : une barre qui se vide doucement.
// Lot AL (A11-06, A11-13) : il s'arrête pendant la pause, et ne finit pas si le jeu a été fermé.
export function hourglass(seconds, onEnd) {
  const fill = h('div', { class: 'hourglass-fill' });
  const element = h('div', { class: 'hourglass' }, fill);
  let annuler = () => {};
  const vider = (secondes, depart) => {
    // La durée passe par une variable CSS : le mouvement réduit peut garder le sablier.
    fill.style.setProperty('--hourglass-s', `${secondes}s`);
    if (depart) { fill.classList.add('no-anim'); fill.style.transform = depart; }
    void fill.offsetWidth;
    fill.classList.remove('no-anim');
    fill.style.transform = 'scaleX(0)';
  };
  const run = () => {
    annuler();
    vider(seconds, 'scaleX(1)');
    annuler = minuteurJeu(() => { if (element.isConnected && onEnd) onEnd(); }, seconds * 1000, {
      surArret: () => { const ici = getComputedStyle(fill).transform; fill.classList.add('no-anim'); fill.style.transform = ici && ici !== 'none' ? ici : fill.style.transform; },
      surReprise: (reste) => vider(reste / 1000, null),
    });
  };
  return { element, run, stop: () => annuler() };
}
