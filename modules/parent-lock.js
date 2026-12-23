// parent-lock.js — cadenas du mode parent : appui long de 3 secondes pour ouvrir, toucher pour refermer.
// v10.62 : extrait de app.js pour garder le chef d'orchestre sous 600 lignes (LCode-01/LCode-03).
// Dépendances : storage-persist.js, ui-icons.js, util.js, error-log.js.
// API exportée : createParentLock.
// État partagé : state.parent (lu et écrit) ; state.modeling, state.model, state.wordLit (éteints à la fermeture).
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : outils e2e du mode parent (tools/e2e/).
import { h, svgNode } from './util.js';
import { ui } from './languages.js';
import { uiIcon } from './ui-icons.js';
import { requestPersistentStorage } from './storage-persist.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const HOLD_TO_UNLOCK_MS = 3000;
const RELOCK_GUARD_MS = 1500; // v10.4 : pas de reverrouillage accidentel juste après l'ouverture

export function createParentLock({ state, renderAll }) {
  function setupLock() {
    const lock = document.getElementById('lock');
    lock.replaceChildren(
      h('span', { class: 'lock-off' }, svgNode(uiIcon('lock', 26))),
      h('span', { class: 'lock-on' }, svgNode(uiIcon('unlock', 26))),
    );
    lock.style.touchAction = 'none'; // v10.4 : un léger glissement du doigt n'annule plus l'appui sur iPhone
    // Lot I (E14) : pendant l’appui long, une feuille en bas dit ce qui se passe.
    // Elle ne reçoit aucun toucher (le doigt reste sur le cadenas) et disparaît au relâchement.
    document.getElementById('hold-sheet')?.remove();
    const sheet = h('div', { class: 'hold-sheet', id: 'hold-sheet', 'aria-hidden': 'true' },
      h('div', { class: 'hold-sheet-card' },
        h('span', { class: 'hold-sheet-icon', 'aria-hidden': 'true' }, svgNode(uiIcon('lock', 22))),
        h('div', { class: 'hold-sheet-text' },
          // Maquette E14 : la feuille parle la langue de l’interface, comme tout le reste.
          h('strong', {}, ui('adultMode', state.lang) || 'Mode adulte'),
          h('span', {}, ui('holdAdult3s', state.lang) || 'Restez appuyé 3 secondes')),
        h('span', { class: 'hold-sheet-track', 'aria-hidden': 'true' }, h('span', { class: 'hold-sheet-fill' }))));
    document.body.append(sheet);
    // Le thème « Doux » coupe toutes les animations CSS (charte sensorielle).
    // La barre se remplit donc par petites mises à jour discrètes, sans animation.
    let sheetTimer = null;
    const showSheet = () => {
      sheet.classList.add('on');
      const fill = sheet.querySelector('.hold-sheet-fill');
      clearInterval(sheetTimer);
      const started = Date.now();
      fill.style.transform = 'scaleX(0)';
      sheetTimer = setInterval(() => {
        const ratio = Math.min(1, (Date.now() - started) / HOLD_TO_UNLOCK_MS);
        fill.style.transform = `scaleX(${ratio.toFixed(3)})`;
      }, 100);
    };
    const hideSheet = () => {
      sheet.classList.remove('on');
      clearInterval(sheetTimer);
      sheetTimer = null;
    };
    let timer = null;
    let unlockedAt = 0;
    const cancel = () => { clearTimeout(timer); timer = null; lock.classList.remove('holding'); hideSheet(); };
    // Lot 1 (L1-01) : au premier déverrouillage, demander au téléphone de garder les cartes pour de bon.
    const unlockParent = () => {
      state.parent = true;
      renderAll();
      requestPersistentStorage({ auto: true }).catch(() => {}); // Lot AL (A02-22) : redemandé au plus une fois par jour tant que c'est non
    };
    const holdToUnlock = () => { cancel(); unlockedAt = Date.now(); unlockParent(); };
    lock.addEventListener('pointerdown', (e) => {
      if (state.parent) return;
      try { lock.setPointerCapture(e.pointerId); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_ancien_navigateur', { module: 'parent-lock.js', sev: 'warn' }); }
      lock.classList.add('holding');
      showSheet();
      timer = setTimeout(holdToUnlock, HOLD_TO_UNLOCK_MS);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => lock.addEventListener(type, cancel));
    // v10.5 (A05) : au clavier, garder Entrée ou Espace enfoncé 3 secondes.
    lock.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !state.parent && !timer) {
        e.preventDefault();
        lock.classList.add('holding');
        showSheet();
        timer = setTimeout(holdToUnlock, HOLD_TO_UNLOCK_MS);
      }
    });
    lock.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') cancel(); });
    lock.addEventListener('blur', cancel);
    lock.addEventListener('click', () => {
      if (Date.now() - unlockedAt < RELOCK_GUARD_MS) return;
      if (!state.parent) return;
      // Lot AL (A19-26) : l'adulte referme le cadenas et rend le téléphone ; « Je montre » s'éteint, les mots de l'enfant vont de nouveau dans sa phrase.
      Object.assign(state, { parent: false, modeling: false, model: [], wordLit: null });
      renderAll();
    });
    lock.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  return { setupLock };
}
