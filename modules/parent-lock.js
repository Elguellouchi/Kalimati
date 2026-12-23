// parent-lock.js — cadenas du mode parent : appui long de 3 secondes pour ouvrir, toucher pour refermer.
// v10.62 : extrait de app.js pour garder le chef d'orchestre sous 600 lignes (LCode-01/LCode-03).
// Dépendances : storage-persist.js, ui-icons.js, util.js, error-log.js.
// API exportée : createParentLock, appuiLong, feuilleAppui.
// État partagé : state.parent (lu et écrit) ; state.modeling, state.model, state.wordLit (éteints à la fermeture).
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a07.mjs, outils e2e du mode parent (tools/e2e/).
import { h, svgNode } from './util.js';
import { ui } from './languages.js';
import { uiIcon } from './ui-icons.js';
import { requestPersistentStorage } from './storage-persist.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const HOLD_TO_UNLOCK_MS = 3000;
const RELOCK_GUARD_MS = 1500; // v10.4 : pas de reverrouillage accidentel juste après l'ouverture

// Lot AL (A07-03, A07-41) : le SEUL geste qui ouvre le mode adulte. Un doigt, ou la touche Entrée / Espace, gardé 3 secondes.
//   permis()  : faux = le geste ne commence pas (déjà en mode adulte).
//   ouvrir()  : appelé une fois, après 3 secondes, doigt toujours posé.
//   debut(), fin() : montrer puis cacher ce qui se passe.
// Rend { clicDuGeste } : vrai pour le clic que le navigateur envoie quand le doigt se lève après l'ouverture. Ce clic-là ne referme rien.
export function appuiLong(element, { permis = () => true, ouvrir, debut = () => {}, fin = () => {} }) {
  let timer = null;
  let doigt = null; // le doigt qui tient ; les autres ne comptent pas
  let ouvert = false; // ouvert par ce geste, doigt pas encore levé
  const arreter = () => { clearTimeout(timer); timer = null; doigt = null; fin(); };
  // Le doigt est levé : son clic arrive juste après, puis les touchers suivants comptent de nouveau.
  const lever = () => { arreter(); if (ouvert) setTimeout(() => { ouvert = false; }, 400); };
  const commencer = () => {
    clearTimeout(timer);
    ouvert = false;
    debut();
    timer = setTimeout(() => { arreter(); ouvert = true; ouvrir(); }, HOLD_TO_UNLOCK_MS);
  };
  element.addEventListener('pointerdown', (e) => {
    if (!permis()) { ouvert = false; return; }
    // Avant, chaque doigt lançait sa minuterie et lever les doigts n'arrêtait que la dernière : le mode adulte s'ouvrait tout seul.
    // « isPrimary » : aucun autre doigt n'est posé, donc l'ancien geste est fini même si le téléphone ne l'a pas dit.
    if (timer && e.isPrimary !== true) return;
    try { element.setPointerCapture(e.pointerId); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_ancien_navigateur', { module: 'parent-lock.js', sev: 'warn' }); }
    commencer();
    doigt = e.pointerId;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => element.addEventListener(type, (e) => {
    if (doigt !== null && e.pointerId !== doigt) return;
    lever();
  }));
  // v10.5 (A05) : au clavier, garder Entrée ou Espace enfoncé 3 secondes.
  const touche = (e) => e.key === 'Enter' || e.key === ' ';
  element.addEventListener('keydown', (e) => {
    if (!touche(e)) return;
    if (e.repeat) { e.preventDefault(); return; } // la touche gardée enfoncée refermait le cadenas qu'elle venait d'ouvrir
    ouvert = false;
    if (!permis() || timer) return;
    e.preventDefault();
    commencer();
  });
  element.addEventListener('keyup', (e) => { if (touche(e)) lever(); });
  element.addEventListener('blur', arreter);
  element.addEventListener('contextmenu', (e) => e.preventDefault());
  return { clicDuGeste: () => ouvert };
}

// Lot I (E14) : pendant l’appui long, une feuille en bas dit ce qui se passe. Une seule pour toute l'application.
// Elle ne reçoit aucun toucher (le doigt reste sur le bouton) et disparaît au relâchement.
let feuille = null;
export function feuilleAppui() {
  if (feuille?.sheet.isConnected) return feuille;
  const titre = h('strong', {});
  const aide = h('span', {});
  const fill = h('span', { class: 'hold-sheet-fill' });
  const sheet = h('div', { class: 'hold-sheet', id: 'hold-sheet', 'aria-hidden': 'true' },
    h('div', { class: 'hold-sheet-card' },
      h('span', { class: 'hold-sheet-icon', 'aria-hidden': 'true' }, svgNode(uiIcon('lock', 22))),
      h('div', { class: 'hold-sheet-text' }, titre, aide),
      h('span', { class: 'hold-sheet-track', 'aria-hidden': 'true' }, fill)));
  document.getElementById('hold-sheet')?.remove();
  document.body.append(sheet);
  // Le thème « Doux » coupe toutes les animations CSS (charte sensorielle).
  // La barre se remplit donc par petites mises à jour discrètes, sans animation.
  let timer = null;
  feuille = {
    sheet,
    montrer(langue) {
      // Maquette E14 : la feuille parle la langue de l’interface, comme tout le reste. Relue à chaque appui (A07-42).
      titre.textContent = ui('adultMode', langue) || 'Mode adulte';
      aide.textContent = ui('holdAdult3s', langue) || 'Restez appuyé 3 secondes';
      sheet.classList.add('on');
      clearInterval(timer);
      const started = Date.now();
      fill.style.transform = 'scaleX(0)';
      timer = setInterval(() => {
        fill.style.transform = `scaleX(${Math.min(1, (Date.now() - started) / HOLD_TO_UNLOCK_MS).toFixed(3)})`;
      }, 100);
    },
    cacher() {
      sheet.classList.remove('on');
      clearInterval(timer);
      timer = null;
    },
  };
  return feuille;
}

export function createParentLock({ state, renderAll }) {
  function setupLock() {
    const lock = document.getElementById('lock');
    lock.replaceChildren(
      h('span', { class: 'lock-off' }, svgNode(uiIcon('lock', 26))),
      h('span', { class: 'lock-on' }, svgNode(uiIcon('unlock', 26))),
    );
    lock.style.touchAction = 'none'; // v10.4 : un léger glissement du doigt n'annule plus l'appui sur iPhone
    const sheet = feuilleAppui();
    let unlockedAt = 0;
    const geste = appuiLong(lock, {
      permis: () => !state.parent,
      debut: () => { lock.classList.add('holding'); sheet.montrer(state.lang); },
      fin: () => { lock.classList.remove('holding'); sheet.cacher(); },
      // Lot 1 (L1-01) : au premier déverrouillage, demander au téléphone de garder les cartes pour de bon.
      ouvrir: () => {
        unlockedAt = Date.now();
        state.parent = true;
        renderAll();
        requestPersistentStorage({ auto: true }).catch((error) => { // Lot AL (A02-22) : redemandé au plus une fois par jour tant que c'est non
          logDiagnostic(LOG_TYPES.JS_RUNTIME, `persist_ask_failed:${error?.name || 'error'}`, { module: 'parent-lock.js', sev: 'warn' });
        });
      },
    });
    lock.addEventListener('click', () => {
      if (geste.clicDuGeste() || Date.now() - unlockedAt < RELOCK_GUARD_MS) return;
      if (!state.parent) return;
      // Lot AL (A19-26) : l'adulte referme le cadenas et rend le téléphone ; « Je montre » s'éteint, les mots de l'enfant vont de nouveau dans sa phrase.
      Object.assign(state, { parent: false, modeling: false, model: [], wordLit: null });
      renderAll();
    });
  }

  return { setupLock };
}
