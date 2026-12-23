/**
 * switch-scan.js — Défilement automatique pour contacteurs (Lot N2).
 *
 * Rôle : faire avancer tout seul un anneau doux d'une cible à l'autre (cartes,
 * étapes de la journée, boutons de jeu), puis choisir la cible surlignée quand
 * l'enfant appuie sur son contacteur. Un contacteur : Espace ou Entrée choisit.
 * Deux contacteurs : Espace avance, Entrée choisit (ou F1 / F2).
 *
 * Ce fichier ne touche ni au réseau, ni à IndexedDB, ni au DOM au chargement :
 * il reste importable sous Node pour les tests (tools/test-lot-n2.mjs).
 * Aucune couleur, aucune animation ici : le rendu est dans css/lot-n-contacteurs.css.
 */
import { setDefilement } from './temps-acces.js'; // Lot AL (A10-06) : les jeux attendent un tour avant d'aider

/** Vitesses proposées à l'adulte, en millisecondes (7 s ajoutée au Lot O, réponse Aziz). */
export const SCAN_DELAYS_MS = [1200, 1800, 2500, 3500, 5000, 7000];

/** Réglages par défaut : jamais actif sans l'accord de l'adulte. */
export const DEFAULT_SCAN_SETTINGS = Object.freeze({
  enabled: false,
  switches: 1,
  delayMs: 2500,
  sound: false,
});

/** Clé de réglage rangée dans la table `settings` (aucune nouvelle table). */
export const SCAN_SETTING_KEY = 'switchScan';

/** Classe posée sur la cible surlignée. */
export const SCAN_FOCUS_CLASS = 'scan-focus';

/** Attribut qui délimite une portée de défilement (grille, liste, plateau). */
export const SCAN_SCOPE_ATTRIBUTE = 'data-scan-scope';

/** Portée visitée après les autres : les boutons « retour » d'un lieu ou d'une scène. */
const SCAN_LAST_ATTRIBUTE = 'data-scan-last';

/** Fenêtre posée par-dessus l'écran (coin calme, vidéo, « Sur moi », demande, fin de séance). */
const WINDOW_SELECTOR = '[role="dialog"]';

/** Défilement sonore : l'anneau attend la fin de la voix, au plus ce temps, vérifié à ce rythme. */
const VOICE_WAIT_MAX_MS = 8000;
const VOICE_WAIT_STEP_MS = 120;

/** Cibles acceptées : de vrais boutons atteignables au clavier. */
const TARGET_SELECTOR = 'button:not([disabled]), [role="button"], a[href]';

/**
 * Zones que le défilement ne prend jamais : barre parent, cadenas, dialogues,
 * outils adultes. On les sort de la liste plutôt que d'espérer ne pas les voir.
 */
const IGNORE_SELECTOR = [
  'dialog',
  '#lock',
  '#parent-bar',
  '.util-rail',
  '.parent-tools',
  '[data-scan-ignore]',
].join(', ');

/**
 * Nettoie un réglage lu dans la base ou dans l'interface.
 * Tout ce qui n'est pas reconnu retombe sur la valeur par défaut.
 */
export function normalizeScanSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const delay = Number(source.delayMs);
  return {
    enabled: source.enabled === true,
    switches: Number(source.switches) === 2 ? 2 : 1,
    delayMs: SCAN_DELAYS_MS.includes(delay) ? delay : DEFAULT_SCAN_SETTINGS.delayMs,
    sound: source.sound === true,
  };
}

/** Délai courant en millisecondes, toujours l'une des vitesses de SCAN_DELAYS_MS. */
export function scanDelayMs(settings) {
  return normalizeScanSettings(settings).delayMs;
}

/**
 * Indice suivant dans une boucle 0 → n-1 → 0.
 * direction = 1 avance, direction = -1 recule. count <= 0 renvoie -1.
 */
export function nextScanIndex(current, count, direction = 1) {
  const total = Math.max(0, Math.floor(Number(count) || 0));
  if (!total) return -1;
  const step = Number(direction) < 0 ? -1 : 1;
  const at = Number(current);
  if (!Number.isInteger(at) || at < 0 || at >= total) return step > 0 ? 0 : total - 1;
  return (at + step + total) % total;
}

/** Le focus clavier est-il dans un champ de saisie ? */
function isTyping(target) {
  if (!target || !target.closest) return false;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

/**
 * Nom de la portée (« catégorie ») écrit par l'écran, ex. « Fruits ».
 * Lot O : lu une fois quand l'écran change ; ensuite seuls les noms d'images sont dits.
 */
function scopeLabelOf(host) {
  if (!host) return '';
  const raw = (host.dataset && host.dataset.scanLabel)
    || (host.getAttribute ? host.getAttribute('data-scan-label') : '')
    || '';
  return String(raw).replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** Nom court d'une cible, pour le défilement sonore. */
function labelOf(el) {
  if (!el) return '';
  const raw = el.getAttribute('aria-label') || el.dataset.scanLabel || el.textContent || '';
  return String(raw)
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/**
 * Moteur de défilement.
 *
 * options :
 *  - settings    réglages de départ (normalisés)
 *  - getRoot     fonction qui rend le conteneur d'écran (par défaut #view)
 *  - isBlocked   fonction qui dit si le défilement doit se taire (mode parent…)
 *  - isPaused    fonction qui dit si l'adulte a mis l'écran en pause : rien n'avance et l'appui ne fait rien
 *  - isTalking   fonction qui dit si une voix parle : avec l'option sonore, l'anneau l'attend
 *  - announce    fonction appelée avec le nom à dire et sa cible (null pour le nom de la catégorie)
 *  - document / window  injectables pour les tests
 */
export function createSwitchScan(options = {}) {
  const doc = options.document || (typeof document === 'undefined' ? null : document);
  const win = options.window || (typeof window === 'undefined' ? null : window);
  const getRoot = typeof options.getRoot === 'function'
    ? options.getRoot
    : () => (doc ? doc.getElementById('view') : null);
  const isBlocked = typeof options.isBlocked === 'function' ? options.isBlocked : () => false;
  const isPaused = typeof options.isPaused === 'function' ? options.isPaused : () => false;
  const isTalking = typeof options.isTalking === 'function' ? options.isTalking : () => false;
  const announce = typeof options.announce === 'function' ? options.announce : () => {};

  let settings = normalizeScanSettings(options.settings);
  let timer = 0;
  let index = -1;
  let current = null;
  let active = false;
  let attached = false;
  let here = null; // portée balayée en ce moment (grille, plateau, ou fenêtre posée par-dessus)
  let named = null; // portée dont le nom a déjà été dit
  let waited = 0; // temps passé à attendre la fin d'une voix
  let held = ''; // contacteur gardé appuyé : la touche déjà prise en compte
  let byTab = false; // un adulte se déplace au clavier (touche Tab)

  function reducedMotion() {
    // Deux sources : le réglage du téléphone et le réglage « Mouvement réduit » de l'application.
    if (doc && doc.documentElement && doc.documentElement.classList.contains('motion-reduced')) return true;
    return Boolean(win && win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function dialogOpen() {
    return Boolean(doc && doc.querySelector('dialog[open]'));
  }

  function blocked() {
    return dialogOpen() || Boolean(isBlocked()) || Boolean(isPaused());
  }

  // Une portée est un simple conteneur (div) : elle n'est jamais focusable, donc
  // on ne lui applique pas la règle tabIndex des cibles. Sinon aucune portée n'est visible.
  function rendered(el) {
    if (!el || !el.isConnected) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('[hidden], [inert]')) return false;
    if (el.style && el.style.visibility === 'hidden') return false;
    // Une image retirée par l'aide du jeu (« masked ») garde sa place mais ne se voit plus : l'anneau ne s'y pose pas.
    if (win && typeof win.getComputedStyle === 'function' && win.getComputedStyle(el).visibility === 'hidden') return false;
    return typeof el.getClientRects === 'function' && el.getClientRects().length > 0;
  }

  function visible(el) {
    return rendered(el) && el.tabIndex !== -1;
  }

  /**
   * Lot AL (A09-22) : la fenêtre posée par-dessus l'écran, s'il y en a une. Avant, le défilement continuait derrière :
   * l'appui choisissait une carte cachée. Il passe maintenant sur les boutons de la fenêtre, « Fermer » compris :
   * un enfant qui n'a que son contacteur peut en sortir.
   */
  function topWindow() {
    if (!doc || typeof doc.querySelectorAll !== 'function') return null;
    return [...doc.querySelectorAll(WINDOW_SELECTOR)].filter(rendered).pop() || null;
  }

  /** Portées visibles du moment, dans l'ordre de la page, les « retour » à la fin ; sans portée, pas de défilement. */
  function scopes() {
    const over = topWindow();
    if (over) return [over];
    const root = getRoot();
    if (!root || !root.querySelectorAll) return [];
    const last = (el) => Number(Boolean(el.getAttribute && el.getAttribute(SCAN_LAST_ATTRIBUTE)));
    return [...root.querySelectorAll(`[${SCAN_SCOPE_ATTRIBUTE}]`)].filter(rendered).sort((a, b) => last(a) - last(b));
  }

  /** Cibles visibles des portées, sans doublon ni bouton imbriqué. */
  function targets(from = scopes()) {
    const all = new Set(from.flatMap((host) => [...host.querySelectorAll(TARGET_SELECTOR)]));
    return [...all]
      .filter((el) => !el.closest(IGNORE_SELECTOR) && visible(el))
      .filter((el) => !(el.parentElement && el.parentElement.closest('button, [role="button"]')));
  }

  /** Cibles du moment. Si la portée a changé (fenêtre ouverte ou fermée), on repart de la première. */
  function liveTargets() {
    const from = scopes();
    if ((from[0] || null) !== here) {
      here = from[0] || null;
      index = -1;
    }
    return targets(from);
  }

  function clearTimer() {
    if (!timer) return;
    if (win && win.clearTimeout) win.clearTimeout(timer);
    timer = 0;
  }

  function paint(el) {
    if (current && current !== el) current.classList.remove(SCAN_FOCUS_CLASS);
    current = el || null;
    if (!current) return;
    current.classList.add(SCAN_FOCUS_CLASS);
    // On amène la cible dans l'écran sans jamais faire sauter la page : « nearest » seulement.
    if (typeof current.scrollIntoView === 'function') {
      current.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: reducedMotion() ? 'auto' : 'smooth',
      });
    }
    if (settings.sound) {
      const name = labelOf(current);
      if (name) announce(name, current);
    }
  }

  function schedule() {
    clearTimer();
    waited = 0;
    if (!active || !win || !win.setTimeout) return;
    timer = win.setTimeout(tick, settings.delayMs);
  }

  /**
   * Option sonore. Rend vrai s'il faut attendre avant de bouger l'anneau.
   * Lot AL (A09-24) : la voix en cours (nom de l'image, consigne du jeu, carte choisie) finit d'abord. Avant, les noms
   * s'ajoutaient dans la file : l'enfant entendait « Aide-moi » quand l'anneau était déjà sur « Encore ».
   * Lot O : la catégorie est dite une seule fois à chaque entrée dans l'écran, avant le premier nom d'image.
   */
  function voiceFirst() {
    if (!settings.sound) return false;
    if (here && here !== named && here.getAttribute('role') !== 'dialog') {
      named = here;
      const name = scopeLabelOf(here);
      if (name) announce(name, null);
    }
    if (!isTalking() || waited >= VOICE_WAIT_MAX_MS) return false;
    waited += VOICE_WAIT_STEP_MS;
    clearTimer();
    timer = win.setTimeout(tick, VOICE_WAIT_STEP_MS);
    return true;
  }

  function tick() {
    timer = 0;
    if (!active) return;
    if (blocked()) {
      paint(null);
      named = null; // de retour en mode enfant, la catégorie est redite avant la première image (A09-50)
      schedule();
      return;
    }
    const list = liveTargets();
    if (voiceFirst()) return;
    if (!list.length) {
      paint(null);
      index = -1;
      schedule();
      return;
    }
    if (index >= list.length) index = -1;
    index = nextScanIndex(index, list.length, 1);
    paint(list[index]);
    schedule();
  }

  function advance(direction = 1) {
    if (!active || blocked()) return;
    const list = liveTargets();
    if (!list.length) return;
    index = nextScanIndex(index, list.length, direction);
    paint(list[index]);
  }

  function choose() {
    if (!active || blocked()) return;
    // Seule l'image entourée peut être choisie : jamais une autre qui aurait pris sa place entre-temps.
    if (!current || !liveTargets().includes(current)) return;
    if (typeof current.click === 'function') current.click();
  }

  function act(kind) {
    if (kind === 'advance') {
      advance(1);
      schedule();
      return;
    }
    choose();
    schedule();
  }

  /** Le contacteur remplace le clic : on ne laisse pas la touche cliquer deux fois. */
  function swallow(event) {
    event.preventDefault();
    if (event.stopPropagation) event.stopPropagation();
  }

  function onKeyDown(event) {
    if (!active || !event || event.defaultPrevented) return;
    const key = event.key;
    const code = event.code || '';
    const pressed = code || key;
    if (key === 'Tab') { byTab = true; return; }
    const space = key === ' ' || key === 'Spacebar' || code === 'Space';
    const enter = key === 'Enter' || code === 'Enter' || code === 'NumpadEnter';
    const f1 = key === 'F1';
    const f2 = key === 'F2';
    const escape = key === 'Escape' || key === 'Esc';
    const ours = space || enter || f1 || f2;
    // Pause de l'adulte, en mode enfant : l'appui ne relance rien et n'ouvre rien (A11-13).
    if (ours && !isBlocked() && !dialogOpen() && isPaused()) { swallow(event); return; }
    if (blocked() || isTyping(event.target)) return;
    // Lot AL (A09-22) : ces boutons gardent leurs touches seulement pour un adulte venu au clavier (Tab). Sinon le
    // bouton touché en dernier au doigt (cadenas, coin calme, toilettes) prenait tous les appuis du contacteur.
    if (byTab && event.target && event.target.closest && event.target.closest('#lock, #parent-bar, .util-rail')) return;

    if (escape) {
      // Échap arrête le défilement et laisse l'événement filer (fermeture de dialogue).
      stop();
      return;
    }
    if (!ours) return;
    // Lot AL (A09-07) : contacteur gardé appuyé. Le clavier répète la touche : un appui, même long, ne fait qu'un choix.
    if (event.repeat && (held === pressed || targets().length)) { swallow(event); return; }
    // Aucune portée à balayer sur cet écran : le clavier normal garde ses touches.
    if (!targets().length) return;

    const two = settings.switches === 2;
    const kind = f1 || (space && two) ? 'advance' : 'choose';
    held = pressed;
    swallow(event);
    act(kind);
  }

  // Certains navigateurs cliquent quand la barre d'espace se relève : le bouton actif serait touché une deuxième fois.
  function onKeyUp(event) {
    if (!event || !held || (event.code || event.key) !== held) return;
    held = '';
    swallow(event);
  }

  function onPointerDown() {
    byTab = false;
  }

  function onVisibility() {
    if (!doc || doc.visibilityState === 'visible') {
      if (active) schedule();
      return;
    }
    clearTimer();
  }

  function attach() {
    if (attached || !win || !doc) return;
    win.addEventListener('keydown', onKeyDown, true);
    win.addEventListener('keyup', onKeyUp, true);
    win.addEventListener('pointerdown', onPointerDown, true);
    doc.addEventListener('visibilitychange', onVisibility);
    attached = true;
  }

  function detach() {
    if (!attached || !win || !doc) return;
    win.removeEventListener('keydown', onKeyDown, true);
    win.removeEventListener('keyup', onKeyUp, true);
    win.removeEventListener('pointerdown', onPointerDown, true);
    doc.removeEventListener('visibilitychange', onVisibility);
    attached = false;
  }

  function start() {
    if (!doc || !settings.enabled) return;
    attach();
    active = true;
    setDefilement(settings);
    clearTimer();
    waited = 0;
    index = -1;
    here = null;
    named = null;
    paint(null);
    tick();
  }

  function stop() {
    active = false;
    setDefilement(null);
    clearTimer();
    if (current) current.classList.remove(SCAN_FOCUS_CLASS);
    current = null;
    index = -1;
    held = '';
    byTab = false;
  }

  function setSettings(next) {
    settings = normalizeScanSettings(next);
    if (!settings.enabled) {
      stop();
      return;
    }
    start();
  }

  function refresh() {
    if (!settings.enabled) {
      stop();
      return;
    }
    start();
  }

  return {
    start,
    stop,
    refresh,
    setSettings,
    advance,
    choose,
    getSettings: () => ({ ...settings }),
    getIndex: () => index,
    isActive: () => active,
    dispose() {
      stop();
      detach();
    },
  };
}
