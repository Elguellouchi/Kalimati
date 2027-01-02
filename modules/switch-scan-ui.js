/**
 * switch-scan-ui.js — Réglages adulte du défilement pour contacteurs (Lot N2).
 *
 * Rôle : poser une boîte discrète dans l'espace parent (section « Grille »),
 * enregistrer les réglages dans `settings.switchScan` (aucune nouvelle table)
 * et brancher le moteur `switch-scan.js` sur l'écran courant.
 *
 * API exportée : setupSwitchScan, SWITCH_SCAN_BOX_ID.
 * Aucun réseau, aucun texte d'enfant, aucune donnée personnelle.
 */

import { h } from './util.js';
import * as db from '../db.js';
import { sayCard, speak, stopSpeaking } from '../speech.js';
import { logDiagnostic, LOG_TYPES } from './error-log.js';
import { attendreSilence, voixOccupee } from './file-voix.js';
import { garderReglage, PAS_ENREGISTRE } from './garder-reglage.js';
import { isAmazighLang, isExtraLang } from './languages.js';
import { isPaused } from './pause.js';
import { ditEnArabe } from './ecran-arabe.js';
import {
  SCAN_DELAYS_MS,
  SCAN_FOCUS_CLASS,
  SCAN_SETTING_KEY,
  createSwitchScan,
  normalizeScanSettings,
} from './switch-scan.js';

export const SWITCH_SCAN_BOX_ID = 'switch-scan-box';

/** Libellés des vitesses, dans l'ordre de SCAN_DELAYS_MS. */
const SPEED_LABELS = {
  1200: 'Très rapide — 1,2 s',
  1800: 'Rapide — 1,8 s',
  2500: 'Confort — 2,5 s',
  3500: 'Lent — 3,5 s',
  5000: 'Très lent — 5 s',
  7000: 'Très très lent — 7 s',
};

/** Consigne lue par le bouton 🔊, en français et en darija (lettres arabes). */
const INSTRUCTIONS = {
  fr: 'Défilement automatique. L’anneau avance tout seul. Un appui sur le contacteur choisit l’image entourée. La touche Échap arrête le défilement.',
  dr: 'الدوران التلقائي. الحلقة كتتحرك بوحدها. دقة على الزر كتختار التصويرة اللي فيها الحلقة. زر Échap كيوقف الدوران.',
};

/** Réglages lisibles par l'adulte, sans jargon. */
function stateText(settings) {
  if (!settings.enabled) return 'Désactivé. L’enfant touche les images normalement.';
  const switches = settings.switches === 2 ? '2 contacteurs' : '1 contacteur';
  return `Actif : ${switches}, ${settings.delayMs / 1000} s par image${settings.sound ? ', nom dit à voix haute' : ''}.`;
}

/**
 * Marque la page quand le défilement est actif. `views.js` s'en sert pour couper
 * l'ancien balayage : deux anneaux à la fois se contrediraient.
 */
function markActive(settings) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  document.documentElement.classList.toggle('switch-scan-on', Boolean(settings.enabled));
}

/**
 * Construit la boîte de réglages et met à jour le moteur à chaque changement.
 * `engine` vient de switch-scan.js ; `persist` écrit dans la base et rend vrai si c'est gardé.
 */
export function buildSwitchScanBox({ engine, getLang, persist }) {
  const settings = engine.getSettings();
  const status = h('p', { class: 'note switch-scan-state', 'aria-live': 'polite' }, stateText(settings));

  const apply = (patch) => {
    const before = engine.getSettings();
    const next = normalizeScanSettings({ ...before, ...patch });
    engine.setSettings(next);
    markActive(next);
    status.textContent = stateText(next);
    if (next.sound && !before.sound) { // Lot AL (A09-51) : l'appli Android parle sans « speechSynthesis »
      // Le navigateur n'autorise la voix qu'après un geste : ce changement vient d'un clic.
      speak('Défilement sonore activé'); // Lot AE : speak() lit en arabe si l'enfant est en darija ou en arabe
    }
    Promise.resolve(persist(next)).then((garde) => { if (garde === false) status.textContent = PAS_ENREGISTRE; });
    return next;
  };

  const enableChk = h('input', {
    type: 'checkbox',
    id: 'switch-scan-enabled',
    checked: settings.enabled ? 'checked' : null,
    onchange: (event) => apply({ enabled: Boolean(event.target.checked) }),
  });

  const switchesSelect = h('select', {
    id: 'switch-scan-switches',
    onchange: (event) => apply({ switches: Number(event.target.value) === 2 ? 2 : 1 }),
  },
  h('option', { value: '1', selected: settings.switches === 1 }, '1 contacteur — Espace ou Entrée choisit'),
  h('option', { value: '2', selected: settings.switches === 2 }, '2 contacteurs — Espace avance, Entrée choisit'));

  const delaySelect = h('select', {
    id: 'switch-scan-delay',
    onchange: (event) => apply({ delayMs: Number(event.target.value) }),
  }, SCAN_DELAYS_MS.map((ms) => h('option', { value: String(ms), selected: settings.delayMs === ms }, SPEED_LABELS[ms] || `${ms} ms`)));

  const soundChk = h('input', {
    type: 'checkbox',
    id: 'switch-scan-sound',
    checked: settings.sound ? 'checked' : null,
    onchange: (event) => apply({ sound: Boolean(event.target.checked) }),
  });

  const listenBtn = h('button', {
    type: 'button',
    class: 'btn ghost tiny',
    onclick: () => {
      const lang = getLang();
      const text = lang === 'dr' ? INSTRUCTIONS.dr : INSTRUCTIONS.fr;
      speak(text, lang === 'dr' ? { lang: 'ar' } : {}); // Lot AE
    },
  }, '🔊 Écouter la consigne');

  const box = h('details', { class: 'card-box switch-scan-box', id: SWITCH_SCAN_BOX_ID },
    h('summary', {}, '♿ Contacteurs : défilement automatique'),
    h('p', { class: 'note' }, 'Pour un enfant qui choisit avec un ou deux contacteurs (bouton, clavier Bluetooth). L’anneau avance tout seul ; un appui choisit l’image entourée.'),
    h('label', { class: 'check' }, enableChk, ' Activer le défilement automatique'),
    h('label', { class: 'check' }, 'Contacteurs : ', switchesSelect),
    h('label', { class: 'check' }, 'Vitesse : ', delaySelect),
    h('label', { class: 'check' }, soundChk, ' Dire le nom de l’image en avançant'),
    status,
    h('p', { class: 'note' }, 'Touches : Espace et Entrée. Deux contacteurs Bluetooth peuvent envoyer F1 (avancer) et F2 (choisir). Échap arrête le défilement.'),
    h('p', { class: 'note' }, 'Le défilement marche dans Parler (images), Ma journée (étapes) et les jeux (boutons de choix). Il s’arrête quand vous passez en mode parent.'),
    listenBtn);

  return {
    box,
    update(next) {
      const value = normalizeScanSettings(next);
      enableChk.checked = value.enabled;
      switchesSelect.value = String(value.switches);
      delaySelect.value = String(value.delayMs);
      soundChk.checked = value.sound;
      status.textContent = stateText(value);
    },
  };
}

/** Pose la boîte dans la section « Grille » de l'espace parent, sinon dans la barre parent. */
function mountBox(box) {
  if (typeof document === 'undefined') return false;
  const holder = document.querySelector('[data-hub="grille"] .hub-body')
    || document.getElementById('parent-bar');
  if (!holder) return false;
  holder.append(box);
  return true;
}

/**
 * Défilement sonore : dit le nom de l'image entourée.
 * Lot AL (A09-23) : une carte est dite comme quand on la touche, avec sa voix enregistrée (parent, Achird, voix livrée),
 * dans la langue de l'enfant. Avant, la voix du téléphone lisait « mot · mot jumeau » en français.
 * Lot AL (A09-24) : le nom d'avant est coupé si l'anneau a bougé ; une autre voix (carte choisie, consigne) finit d'abord,
 * et le nom n'est dit que si l'anneau est encore là.
 */
export function createScanVoice(getState) {
  let turn = 0;
  let speaking = 0; // le nom en train d'être dit, 0 si aucun

  function say(text, el) {
    const { lang = 'fr', cards = [] } = getState() || {};
    const id = (el && el.dataset && el.dataset.cardId) || '';
    const word = (el && el.querySelector && el.querySelector('.label, .scene-label')?.textContent) || String(text).split(' · ')[0];
    const card = id ? cards.find((c) => c.id === id) || { id, fr: word } : null;
    if (card) return sayCard(card, lang);
    if (isAmazighLang(lang)) return null; // aucune voix du téléphone ne lit l'amazigh
    return speak(word, isExtraLang(lang) && !ditEnArabe(lang) ? { lang } : {});
  }

  return async function announce(text, el = null) {
    turn += 1;
    const mine = turn;
    if (speaking) stopSpeaking();
    else if (el && voixOccupee()) {
      await attendreSilence();
      if (mine !== turn || !el.isConnected || !el.classList.contains(SCAN_FOCUS_CLASS)) return;
    }
    speaking = mine;
    try { await say(text, el); } finally { if (speaking === mine) speaking = 0; }
  };
}

/**
 * Branche tout le défilement pour contacteurs, une seule fois au démarrage.
 * Retourne le moteur (utile aux tests manuels dans la console).
 */
export function setupSwitchScan(app = {}) {
  const getLang = () => (app.state && app.state.lang) || 'fr';
  const engine = createSwitchScan({
    getRoot: () => document.body, // l'écran, et le bandeau du rappel des toilettes (bandeau-rappel.js), balayé après lui
    isBlocked: () => Boolean(app.state && app.state.parent),
    isPaused,
    isTalking: voixOccupee,
    announce: createScanVoice(() => app.state),
  });

  const persist = (settings) => garderReglage(SCAN_SETTING_KEY, settings, { module: 'switch-scan-ui.js' });

  const panel = buildSwitchScanBox({ engine, getLang, persist });

  // L'espace parent est construit avant ce module : la section existe déjà.
  if (!mountBox(panel.box) && typeof document !== 'undefined') {
    // Repli tardif : la barre parent peut encore être en cours de montage.
    setTimeout(() => mountBox(panel.box), 1200);
  }

  // Lu à l'ouverture, puis relu après une restauration, une synchro ou la fin du mode secours (Lot AL, A01-05) : avant, l'enfant
  // au contacteur restait sans défilement jusqu'à la prochaine ouverture. Un réglage inchangé ne relance pas l'anneau.
  const relire = () => db.getSetting(SCAN_SETTING_KEY)
    .then((saved) => {
      const settings = normalizeScanSettings(saved);
      if (JSON.stringify(settings) === JSON.stringify(engine.getSettings())) return;
      panel.update(settings);
      markActive(settings);
      engine.setSettings(settings);
    })
    .catch((error) => {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'switch scan réglage illisible', {
        module: 'switch-scan-ui.js',
        sev: 'warn',
        message: String((error && error.message) || error),
      });
    });
  void relire();
  if (typeof document !== 'undefined') document.addEventListener('kalimati-data-updated', () => { void relire(); });

  // Un vrai changement d'écran (Parler, Ma journée, jeux) repart de la première cible.
  // La phrase qui s'allonge dans Parler change le DOM mais pas la portée : le défilement continue.
  // Lot AL (A09-22) : le cadenas touché par l'adulte garde le clavier ; l'appui de l'enfant l'aurait rouvert. On le libère.
  if (typeof document !== 'undefined') {
    document.addEventListener('kalimati-parent', (event) => {
      if (!event.detail || event.detail.parent || !engine.isActive()) return;
      const focused = document.activeElement;
      if (focused && focused.closest && focused.closest('#lock, #parent-bar, .util-rail')) focused.blur();
      engine.refresh();
    });
  }
  if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
    const view = document.getElementById('view');
    if (view) {
      let pending = 0;
      let lastScope = view.querySelector('[data-scan-scope]');
      const observer = new MutationObserver(() => {
        if (pending) clearTimeout(pending);
        pending = setTimeout(() => {
          pending = 0;
          const scope = view.querySelector('[data-scan-scope]');
          if (scope === lastScope) return;
          lastScope = scope;
          engine.refresh();
        }, 80);
      });
      observer.observe(view, { childList: true, subtree: true });
    }
  }

  return engine;
}
