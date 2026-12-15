// widgets.js — Composants réutilisés par les exercices : choix sans erreur, séquences, jetons, tri, vidéo modèle.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, media.js, drag.js, nour.js, visuals.js, rewards-kids.js…
// API exportée : setActiveGameId, getActiveGameId, stopAllChoiceTimers, setCalmMode, isCalmMode, setHintDelaySec, getHintDelaySec, normalizeTrialScore, computeHintDelayMs, setPlayableCards, setLevelChoiceProvider…
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : couvert par les e2e généraux.
// Composants réutilisés par les exercices : choix sans erreur, séquences, jetons, tri, vidéo modèle.
import * as db from '../db.js';
import { h, btn, shuffle, uid } from './util.js';
import { speak } from '../speech.js';
import { prepareVideo, setCalmModeAudio, isCalmModeAudio } from '../media.js';
import { draggable, hitTest } from './drag.js';
import { nour } from './nour.js';
import { renderVisual } from './visuals.js';
import { addStar } from './rewards-kids.js';
import { setHiddenConceptSlugs, slug } from './catalog.js';
import { cardPassesReviewFilter } from './lexique-rules.js';
import { tx, getActiveLang } from './section-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { levelParams } from './level-engine.js';
import { applyStageHelpDelay, autoHelpAllowed } from './lot-q.js';
import {
  MIN_CHOICES, MAX_CHOICES, ADAPT_WINDOW_SIZE, ADAPT_UP_THRESHOLD, ADAPT_DOWN_THRESHOLD,
  normalizeTrialScore, computeAdaptiveChoiceCount as computeAdaptiveChoiceCountPure,
} from './choice-level.js';

// === v10.9 (lot A) : réglages et moteurs (aide avant l'erreur, cartes masquées, mode calme, démo muette) ===
// === Lot P (v10.86) : le nombre d'images suit le niveau (L P-02), de 2 à 8 choix ===
export {
  MIN_CHOICES, MAX_CHOICES, ADAPT_WINDOW_SIZE, ADAPT_UP_THRESHOLD, ADAPT_DOWN_THRESHOLD,
  normalizeTrialScore,
} from './choice-level.js';
export const HINT_DELAY_OPTIONS = [3, 5, 8, 0]; // 0 = « pas d'aide »
export const DEFAULT_HINT_DELAY_SEC = 5;
export const DEMO_DURATION_MS = 2500;

let hintDelaySecState = DEFAULT_HINT_DELAY_SEC;
let fixedChoiceCountState = 'auto'; // 'auto' | 2 | 3 | 4 (réglage fixe « Toujours N », prioritaire sur le niveau)
let levelChoiceProvider = null; // fournisseur branché par spaces.js : (gameId) => { level, choices } | null
let calmModeState = false;
let activeGameId = 'default';
let catalogCardsState = [];
let playableReviewState = { parent: false, onlyReviewed: false };
let hiddenCardIds = new Set();
let hiddenCardWords = new Set();
let demosSeenState = {};
let gameStatsState = {};
let lastChoiceOutcome = null;
let reducedMotionOverride = null;
const activeBoardCleanups = new Set();

function normalizeWord(text) {
  return slug(String(text || ''));
}

export function setActiveGameId(gameId) {
  activeGameId = String(gameId || 'default');
}

export function getActiveGameId() {
  return activeGameId;
}

export function stopAllChoiceTimers() {
  activeBoardCleanups.forEach((fn) => {
    try { fn(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_deja_arrete', { module: 'modules/widgets.js', sev: 'warn' }); }
  });
  activeBoardCleanups.clear();
}

// ---------- Pépite 3 : Mode calme ----------
export function setCalmMode(active, { persist = false } = {}) {
  calmModeState = Boolean(active);
  setCalmModeAudio(calmModeState);
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.toggle('calm-mode', calmModeState);
    // Lot L (L5.2) : la classe calm-screen porte le voile doux, l'arrêt des animations
    // et le masquage des suggestions. calm-mode reste pour les règles existantes.
    document.body.classList.toggle('calm-screen', calmModeState);
  }
  if (typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') {
    document.dispatchEvent(new CustomEvent('kalimati-calm-mode', { detail: calmModeState }));
  }
  if (persist) {
    db.setSetting('calmMode', calmModeState).catch(() => {});
  }
  return calmModeState;
}

export function isCalmMode() {
  return Boolean(calmModeState || isCalmModeAudio());
}

// ---------- Pépite 1 : Délai d'aide avant l'erreur & estompage progressif ----------
export function setHintDelaySec(sec, { persist = false } = {}) {
  if (sec === 'off' || sec === false || sec === null || sec === '0' || Number(sec) <= 0) {
    hintDelaySecState = 0;
  } else {
    const n = Number(sec);
    hintDelaySecState = [3, 5, 8].includes(n) ? n : DEFAULT_HINT_DELAY_SEC;
  }
  if (persist) {
    db.setSetting('hintDelaySec', hintDelaySecState).catch(() => {});
  }
  return hintDelaySecState;
}

export function getHintDelaySec() {
  return hintDelaySecState;
}

// Calcule le délai d'aide en millisecondes (0 si « pas d'aide »).
// Estompage progressif : chaque paire de réussites autonomes récentes ajoute +1 s (jusqu'à +4 s).
export function computeHintDelayMs({ baseSec = hintDelaySecState, recentScores = [], streak = 0 } = {}) {
  if (baseSec === 'off' || baseSec === false || baseSec === null || Number(baseSec) <= 0) {
    return 0;
  }
  const base = [3, 5, 8].includes(Number(baseSec)) ? Number(baseSec) : DEFAULT_HINT_DELAY_SEC;
  const windowScores = Array.isArray(recentScores) ? recentScores.slice(-ADAPT_WINDOW_SIZE).map(normalizeTrialScore) : [];
  const autonomousCount = windowScores.filter((s) => s === 1).length;
  let trailingStreak = Number(streak) || 0;
  if (!trailingStreak && windowScores.length) {
    for (let i = windowScores.length - 1; i >= 0; i -= 1) {
      if (windowScores[i] === 1) trailingStreak += 1;
      else break;
    }
  }
  const effectiveGood = Math.max(autonomousCount, trailingStreak);
  const bonusSec = Math.min(4, Math.floor(effectiveGood / 2));
  return (base + bonusSec) * 1000;
}

// ---------- Pépite 2 : Cartes jouables non masquées ----------
export function setPlayableCards(cards = [], { parent = false, onlyReviewed = false } = {}) {
  catalogCardsState = Array.isArray(cards) ? cards : [];
  playableReviewState = { parent, onlyReviewed };
  hiddenCardIds = new Set();
  hiddenCardWords = new Set();
  for (const c of catalogCardsState) {
    if (c && !cardPassesReviewFilter(c, { parent, onlyReviewed })) {
      if (c.id) hiddenCardIds.add(String(c.id));
      if (c.vkey) hiddenCardIds.add(String(c.vkey));
      if (c.fr) hiddenCardWords.add(normalizeWord(c.fr));
    }
  }
  setHiddenConceptSlugs(hiddenCardWords);
  return playableCards(catalogCardsState);
}

export function playableCards(cards = catalogCardsState, { category = null, parent = playableReviewState.parent, onlyReviewed = playableReviewState.onlyReviewed } = {}) {
  const list = Array.isArray(cards) ? cards : [];
  return list.filter((c) => {
    if (!cardPassesReviewFilter(c, { parent, onlyReviewed })) return false;
    if (category && c.cat !== category) return false;
    return true;
  });
}

export function isChoiceHidden(choice) {
  if (!choice) return true;
  if (choice.hidden === true || (choice.card && choice.card.hidden === true)) return true;
  const id = choice.id || (choice.card && choice.card.id) || choice.vkey || '';
  if (id && hiddenCardIds.has(String(id))) return true;
  const word = normalizeWord(choice.fr || choice.label || (choice.card && choice.card.fr) || '');
  if (word && hiddenCardWords.has(word)) return true;
  return false;
}

export function filterPlayableChoices(choices = []) {
  const list = Array.isArray(choices) ? choices.filter(Boolean) : [];
  return list.filter((c) => !isChoiceHidden(c));
}

// ---------- Pépite 27 : Adaptation 2..8 choix sur les 8 derniers essais, guidée par le niveau (Lot P) ----------
// Branche le fournisseur de contexte niveau (appelé avec l'id du jeu en texte). Sans fournisseur, rien ne change.
export function setLevelChoiceProvider(provider) {
  levelChoiceProvider = typeof provider === 'function' ? provider : null;
  return levelChoiceProvider;
}

// Contexte niveau d'un jeu : { level, choices } borné 2..8, ou null si le jeu ne suit pas le niveau.
function currentLevelContext(gameId) {
  if (typeof levelChoiceProvider !== 'function') return null;
  try {
    const c = levelChoiceProvider(String(gameId || activeGameId || 'default'));
    if (!c || typeof c !== 'object') return null;
    const level = Number(c.level);
    const choices = Number(c.choices);
    if (!Number.isFinite(level) || !Number.isFinite(choices)) return null;
    return {
      level,
      choices: Math.max(MIN_CHOICES, Math.min(MAX_CHOICES, Math.round(choices))),
    };
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_contexte_niveau_jeu', { module: 'modules/widgets.js', sev: 'warn' });
    return null;
  }
}

export function setFixedChoiceCount(mode, { persist = false } = {}) {
  if (mode === 'auto' || mode === null || mode === undefined || mode === '' || mode === 0 || mode === '0') {
    fixedChoiceCountState = 'auto';
  } else {
    const n = Number(mode);
    fixedChoiceCountState = [2, 3, 4].includes(n) ? n : 'auto';
  }
  if (persist) {
    db.setSetting('fixedChoiceCount', fixedChoiceCountState).catch(() => {});
  }
  return fixedChoiceCountState;
}

export function getFixedChoiceCount() {
  return fixedChoiceCountState;
}

// Enveloppe locale : sans « fixedChoices » fourni, on lit le réglage courant du parent.
export function computeAdaptiveChoiceCount(options = {}) {
  return computeAdaptiveChoiceCountPure({ fixedChoices: fixedChoiceCountState, ...options });
}

// Crée ou met à jour la stat du jeu. Au changement de niveau, le nombre de choix repart du niveau
// et la fenêtre des 8 essais repart à zéro ; l'historique des scores et la série d'aide sont gardés.
function ensureGameStatWithContext(key, initialChoices, ctx) {
  const clampStart = (n) => Math.max(MIN_CHOICES, Math.min(MAX_CHOICES, Math.round(Number(n) || 2)));
  const start = ctx ? ctx.choices : clampStart(initialChoices);
  if (!gameStatsState[key]) {
    gameStatsState[key] = {
      currentChoices: start,
      scores: [],
      windowScores: [],
      streak: 0,
      level: ctx ? ctx.level : null,
      baseChoices: start,
    };
  } else if (ctx && gameStatsState[key].level !== ctx.level) {
    const stat = gameStatsState[key];
    stat.level = ctx.level;
    stat.baseChoices = ctx.choices;
    stat.currentChoices = ctx.choices;
    stat.windowScores = [];
    if (!Array.isArray(stat.scores)) stat.scores = [];
    if (!Number.isFinite(stat.streak)) stat.streak = 0;
  }
  return gameStatsState[key];
}

function ensureGameStat(gameId, initialChoices = 2) {
  const key = String(gameId || activeGameId || 'default');
  const ctx = currentLevelContext(key);
  return ensureGameStatWithContext(key, initialChoices, ctx);
}

export function setGameChoiceCount(gameId, count) {
  const stat = ensureGameStat(gameId, count);
  stat.currentChoices = Math.max(MIN_CHOICES, Math.min(MAX_CHOICES, Math.round(Number(count) || 2)));
  stat.windowScores = [];
  return stat.currentChoices;
}

export function recordGameTrialScore(gameId, outcome, { initialChoices = 2, persist = true } = {}) {
  const key = String(gameId || activeGameId || 'default');
  const ctx = currentLevelContext(key);
  const stat = ensureGameStatWithContext(key, initialChoices, ctx);
  const score = normalizeTrialScore(outcome);
  stat.scores.push(score);
  if (stat.scores.length > 24) stat.scores = stat.scores.slice(-24);
  stat.windowScores.push(score);
  stat.streak = score === 1 ? (stat.streak || 0) + 1 : 0;

  if (stat.windowScores.length >= ADAPT_WINDOW_SIZE) {
    stat.currentChoices = computeAdaptiveChoiceCount({
      recentScores: stat.windowScores.slice(-ADAPT_WINDOW_SIZE),
      currentChoices: stat.currentChoices,
      fixedChoices: fixedChoiceCountState,
      availableCount: MAX_CHOICES,
      levelChoices: ctx ? ctx.choices : null,
    });
    stat.windowScores = [];
  }

  if (persist) {
    db.setSetting('lotAGameStats', gameStatsState).catch(() => {});
  }
  return {
    gameId: key,
    score,
    currentChoices: stat.currentChoices,
    recentScores: [...stat.scores.slice(-ADAPT_WINDOW_SIZE)],
    streak: stat.streak,
  };
}

export function getGameChoiceCount(gameId, { availableCount = MAX_CHOICES, fallbackChoices = 2 } = {}) {
  const key = String(gameId || activeGameId || 'default');
  const ctx = currentLevelContext(key);
  const stat = ensureGameStatWithContext(key, fallbackChoices, ctx);
  return computeAdaptiveChoiceCount({
    recentScores: stat.windowScores,
    currentChoices: stat.currentChoices,
    fixedChoices: fixedChoiceCountState,
    availableCount,
    levelChoices: ctx ? ctx.choices : null,
  });
}

export function getGameStats(gameId) {
  const key = String(gameId || activeGameId || 'default');
  return ensureGameStat(key);
}

export function resetGameStats(gameId = null) {
  if (gameId) {
    delete gameStatsState[String(gameId)];
  } else {
    gameStatsState = {};
  }
}

export function preparePlayableChoices(choices = [], { targetCount = null, gameId = null, fallbackChoices = 2 } = {}) {
  const rawList = Array.isArray(choices) ? choices.filter(Boolean) : [];
  let playable = filterPlayableChoices(rawList);

  // Cas limite obligatoire : si toutes les cartes sont masquées, repli sur la bonne carte ou une carte de secours (jamais d'écran vide).
  if (playable.length === 0) {
    const rawCorrect = rawList.find((c) => c && c.correct) || rawList[0];
    playable = [rawCorrect ? { ...rawCorrect, hidden: false, correct: true } : { emoji: '🌟', label: 'Continuer', correct: true }];
  }

  let correctChoice = playable.find((c) => c.correct);
  if (!correctChoice) {
    const rawCorrect = rawList.find((c) => c && c.correct);
    if (rawCorrect) {
      correctChoice = { ...rawCorrect, hidden: false, correct: true };
      playable = [correctChoice, ...playable];
    } else {
      playable[0] = { ...playable[0], correct: true };
      correctChoice = playable[0];
    }
  }

  const distractors = playable.filter((c) => c !== correctChoice && !c.correct);
  const maxPossible = 1 + distractors.length;
  const desired = targetCount !== null && targetCount !== undefined
    ? Math.max(1, Math.min(MAX_CHOICES, Number(targetCount) || MIN_CHOICES))
    : getGameChoiceCount(gameId, { availableCount: maxPossible, fallbackChoices });
  const finalCount = Math.max(1, Math.min(desired, maxPossible));
  return [correctChoice, ...distractors.slice(0, Math.max(0, finalCount - 1))];
}

// ---------- Pépite 28 : Démonstration muette de 2,5 s au 1er lancement + prefers-reduced-motion ----------
export function setReducedMotionForTest(val) {
  reducedMotionOverride = val === null || val === undefined ? null : Boolean(val);
}

export function isReducedMotion() {
  if (reducedMotionOverride !== null) return reducedMotionOverride;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }
  return false;
}

export function hasSeenGameDemo(gameId) {
  const key = String(gameId || activeGameId || 'default');
  return Boolean(demosSeenState[key]);
}

export function markGameDemoSeen(gameId, { persist = true } = {}) {
  const key = String(gameId || activeGameId || 'default');
  demosSeenState[key] = true;
  if (persist) {
    db.setSetting('lotADemosSeen', demosSeenState).catch(() => {});
  }
  return true;
}

export function resetGameDemos(gameId = null) {
  if (gameId) {
    delete demosSeenState[String(gameId)];
  } else {
    demosSeenState = {};
  }
}

export function consumeLastChoiceOutcome(goalId = null) {
  if (!lastChoiceOutcome) return null;
  if (Date.now() - lastChoiceOutcome.ts > 5000) {
    lastChoiceOutcome = null;
    return null;
  }
  if (goalId && lastChoiceOutcome.gameId && lastChoiceOutcome.gameId !== 'default' && lastChoiceOutcome.gameId !== String(goalId)) {
    return null;
  }
  const outcome = lastChoiceOutcome;
  lastChoiceOutcome = null;
  return outcome;
}

export async function loadLotASettings(profileObj = null) {
  try {
    const [savedCalm, savedDelay, savedFixed, savedDemos, savedStats] = await db.getSettings([
      'calmMode',
      'hintDelaySec',
      'fixedChoiceCount',
      'lotADemosSeen',
      'lotAGameStats',
    ]);
    if (savedDemos && typeof savedDemos === 'object') demosSeenState = { ...savedDemos };
    if (savedStats && typeof savedStats === 'object') gameStatsState = { ...savedStats };
    const calm = (profileObj && typeof profileObj.calmMode === 'boolean')
      ? profileObj.calmMode
      : Boolean(savedCalm);
    const delay = (profileObj && profileObj.hintDelaySec !== undefined)
      ? profileObj.hintDelaySec
      : (savedDelay !== undefined && savedDelay !== null ? savedDelay : DEFAULT_HINT_DELAY_SEC);
    const fixed = (profileObj && profileObj.fixedChoiceCount !== undefined)
      ? profileObj.fixedChoiceCount
      : (savedFixed || 'auto');
    setCalmMode(calm, { persist: false });
    setHintDelaySec(delay, { persist: false });
    setFixedChoiceCount(fixed, { persist: false });
  } catch {
    if (profileObj) syncLotAFromProfile(profileObj);
  }
}

export function syncLotAFromProfile(profileObj = {}) {
  if (!profileObj || typeof profileObj !== 'object') return;
  if (profileObj.calmMode !== undefined) setCalmMode(Boolean(profileObj.calmMode), { persist: true });
  if (profileObj.hintDelaySec !== undefined) setHintDelaySec(profileObj.hintDelaySec, { persist: true });
  if (profileObj.fixedChoiceCount !== undefined) setFixedChoiceCount(profileObj.fixedChoiceCount, { persist: true });
}
// === [FIN MODIF v10.9-lot-A : Fonctions d'état et moteurs Lot A] ===

// Grande carte : vraie photo si le parent en a mis une, sinon illustration, sinon emoji.
export const bigCard = (emoji, label, cls = '', vkey = null) => h('div', { class: `big-card ${cls}`.trim() },
  renderVisual({ emoji, label, vkey }), label ? h('span', { class: 'label' }, label) : null);

// Choix avec apprentissage sans erreur : position mélangée, et si erreur les distracteurs s'estompent (opacité 0,25).
// onAnswer(firstTry, choice, outcome) est appelé une fois la bonne réponse touchée.
// v10.9 (lot A) : aide douce AVANT l'erreur (3/5/8 s), démo muette 2,5 s au 1er lancement d'un jeu,
// cartes masquées exclues, nombre de choix adapté (2 à 8) sur les 8 derniers essais.
// Lot P (v10.86) : le nombre d'images suit le niveau (L P-02), borné à ±1 par la règle des 8 essais.
// assessment : true pour les cotations d'adulte (atelier ortho) : ni aide automatique, ni démo, ni adaptation.
export function choiceBoard({
  choices,
  cols = 2,
  onAnswer,
  praise = 'Bravo',
  gameId = null,
  hintDelaySec = undefined,
  demoDurationMs = DEMO_DURATION_MS,
  assessment = false,
  targetCount = null,
} = {}) {
  let erred = false;
  let helped = false;
  let finished = false;
  let hintTimer = 0;
  let demoTimer = 0;

  const raw = Array.isArray(choices) ? choices.filter(Boolean) : [];
  const gId = String(gameId || activeGameId || 'default');
  const ctx = currentLevelContext(gId);
  // Point de départ = le nombre d'images du niveau quand le jeu le suit, sinon le nombre proposé (2 à 8).
  const fallbackN = ctx ? ctx.choices : Math.max(MIN_CHOICES, Math.min(MAX_CHOICES, raw.length || MIN_CHOICES));
  const stat = ensureGameStatWithContext(gId, fallbackN, ctx);
  const selectedChoices = preparePlayableChoices(raw, {
    // Lot Q (L Q-21) : un jeu peut imposer son nombre exact de choix (T.1 : 2, 2, 3, 4, 5, 5 distracteurs).
    targetCount: assessment ? Math.max(1, raw.length)
      : (targetCount !== null && targetCount !== undefined ? Math.max(1, Number(targetCount) || 1) : null),
    gameId: gId,
    fallbackChoices: fallbackN,
  });
  // v10.74 (lot design D) : sur un téléphone étroit, jamais plus de deux choix par ligne.
  // Les réponses tiennent ainsi en colonnes de deux avec des cibles de 96 px.
  const narrow = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(max-width: 430px)').matches;
  const maxCols = narrow ? 2 : 4;
  const effectiveCols = Math.max(1, Math.min(Number(cols) || 2, selectedChoices.length, maxCols));

  const clearTimers = () => {
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
    if (demoTimer) { clearTimeout(demoTimer); demoTimer = 0; }
  };

  const attachHand = (btnEl, isDemo) => {
    const existing = btnEl.querySelector('.choice-hand-hint');
    if (existing) existing.remove();
    const staticMode = isReducedMotion() || isCalmMode();
    btnEl.append(h('span', {
      class: `choice-hand-hint ${isDemo ? 'demo-hand' : 'help-hand'} ${staticMode ? 'choice-hand-static' : 'choice-hand-moving'}`,
      'aria-hidden': 'true',
    }, '👆'));
  };
  const removeHands = (btnEl) => {
    if (!btnEl) return;
    btnEl.classList.remove('choice-demo');
    btnEl.querySelectorAll('.choice-hand-hint').forEach((n) => n.remove());
  };

  const buttons = shuffle(selectedChoices).map((choice) => {
    const el = h('button', { type: 'button', class: 'choice' },
      (choice.render ? choice.render() : renderVisual(choice)), choice.label ? h('span', { class: 'label' }, choice.label) : null);
    el.onclick = () => {
      if (finished) return;
      // Lot L (L2-d) : l'image touchée reçoit un rond vert coché, les autres s'estompent.
      el.setAttribute('aria-pressed', 'true');
      if (!el.querySelector('.check-dot')) el.append(h('span', { class: 'check-dot', 'aria-hidden': 'true' }, '✓'));
      buttons.forEach((b) => { if (b.el !== el && (choice.correct || !b.choice.correct)) b.el.classList.add('faded'); });
      if (choice.correct) {
        finished = true;
        clearTimers();
        activeBoardCleanups.delete(clearTimers);
        removeHands(el);
        el.classList.remove('hint', 'choice-hint');
        el.classList.add('right');
        speak(praise);
        const firstTry = !erred && !helped;
        const outcome = {
          gameId: gId, ts: Date.now(), firstTry, helped: helped && !erred, erred,
          score: erred ? 0 : (helped ? 0.5 : 1),
          status: erred ? 'apres_erreur' : (helped ? 'avec_aide' : 'premier_coup'),
        };
        lastChoiceOutcome = outcome;
        if (!assessment) recordGameTrialScore(gId, outcome, { initialChoices: fallbackN });
        // v9.9 : une étoile seulement pour la réussite du premier coup, SANS aide (v10.9).
        if (firstTry) addStar();
        if (onAnswer) onAnswer(firstTry, choice, outcome);
        return;
      }
      erred = true;
      // v10.70 (lot design A) : jamais de secousse ni de son négatif.
      // Seul un halo fixe indique la bonne réponse ; le choix faux s'estompe.
      buttons.forEach((b) => { if (b.choice.correct) b.el.classList.add('hint'); else b.el.classList.add('faded'); });
    };
    return { el, choice };
  });

  const correctEntry = buttons.find((b) => b.choice.correct) || null;

  const showHelp = () => {
    hintTimer = 0;
    if (finished || !correctEntry) return;
    helped = true;
    correctEntry.el.classList.add('hint', 'choice-hint');
    attachHand(correctEntry.el, false);
  };
  const scheduleHelp = () => {
    if (finished || assessment) return;
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
    const delayBase = computeHintDelayMs({
      baseSec: hintDelaySec !== undefined ? hintDelaySec : hintDelaySecState,
      recentScores: stat.scores,
      streak: stat.streak,
    });
    // Lot Q (L Q-03) : main plus tardive aux étapes 4 et 5, jamais automatique à l'étape 6.
    // Un délai de base nul (« Pas d'aide ») reste nul.
    const stage = ctx ? levelParams(ctx.level).stage : 1;
    const delayMs = applyStageHelpDelay(delayBase, stage);
    if (delayMs > 0) hintTimer = setTimeout(showHelp, delayMs);
  };
  const playSilentDemo = () => {
    if (finished || !correctEntry) return false;
    clearTimers();
    activeBoardCleanups.add(clearTimers);
    helped = true; // toucher pendant la démo = réussite « avec aide »
    correctEntry.el.classList.add('choice-demo');
    attachHand(correctEntry.el, true);
    demoTimer = setTimeout(() => {
      demoTimer = 0;
      removeHands(correctEntry.el);
      helped = correctEntry.el.classList.contains('choice-hint');
      scheduleHelp();
    }, Math.max(50, Number(demoDurationMs) || DEMO_DURATION_MS));
    return true;
  };

  // Bouton « ? » (visible en mode parent seulement) pour rejouer la démo muette.
  const parentTools = assessment ? null : h('div', { class: 'choice-parent-tools', 'data-scan-ignore': 'true' },
    h('button', {
      type: 'button', class: 'choice-demo-btn', 'aria-label': 'Rejouer la démonstration muette',
      title: 'Rejouer la démonstration muette (2,5 s)',
      onclick: (e) => { if (e) e.stopPropagation(); playSilentDemo(); },
    }, '?'));

  // Lot N2 : plateau de choix = portée du défilement pour contacteurs.
  const boardEl = h('div', { class: 'choices', 'data-scan-scope': 'games', style: { '--cols': effectiveCols } }, parentTools, buttons.map((b) => b.el));
  boardEl.cleanup = clearTimers;
  boardEl.replayDemo = playSilentDemo;
  boardEl.triggerHintNow = showHelp;
  // Lot Q (L Q-02) : un modèle revu avec « 👀 Revoir » compte comme une aide.
  boardEl.markHelped = () => { if (!finished) helped = true; };
  if (!assessment) {
    activeBoardCleanups.add(clearTimers);
    const stage = ctx ? levelParams(ctx.level).stage : 1;
    if (!hasSeenGameDemo(gId)) {
      markGameDemoSeen(gId);
      // Étape 6 (maîtrise) : aucune main automatique, même à la première ouverture du jeu.
      if (autoHelpAllowed(stage)) playSilentDemo();
      else scheduleHelp();
    } else scheduleHelp();
  }
  return boardEl;
}

// Séquence d'étapes (analyse de tâche) cochées une à une par l'enfant. fade : masque les images (estompage).
export function sequenceBoard(steps, { fade = false, onComplete, onStep } = {}) {
  let index = 0;
  // Une étape peut porter un 3e élément { vkey } : sa photo personnalisée (ex. « toilet:essuyer »).
  const cards = steps.map(([emoji, label, extra], i) => h('button', { type: 'button', class: `step${i === 0 ? ' current' : ''}${fade ? ' faded-img' : ''}` },
    h('span', { class: 'step-num' }, String(i + 1)), renderVisual({ emoji, label, vkey: extra && extra.vkey }), h('span', { class: 'label' }, label)));
  cards.forEach((card, i) => {
    card.onclick = () => {
      if (i !== index) return;
      card.classList.remove('current');
      card.classList.add('done');
      speak(steps[i][1]);
      index += 1;
      if (onStep) onStep(i);
      if (index < cards.length) cards[index].classList.add('current');
      else { addStar(); if (onComplete) onComplete(); }
    };
  });
  const element = h('div', { class: 'sequence' }, cards);
  return {
    element,
    reset() {
      index = 0;
      cards.forEach((c, i) => { c.classList.remove('done', 'current'); if (i === 0) c.classList.add('current'); });
    },
    setFade(value) { cards.forEach((c) => c.classList.toggle('faded-img', value)); },
  };
}

// Économie de jetons : l'adulte donne une étoile à chaque effort.
export function tokenBoard({ count = 5, onFull } = {}) {
  let filled = 0;
  const stars = h('div', { class: 'tokens' });
  const select = h('select', { 'aria-label': 'Nombre de jetons' },
    [3, 4, 5, 6, 7, 8, 9, 10].map((n) => h('option', { value: n, selected: n === count }, `${n} ⭐`)));
  const draw = () => {
    const total = Number(select.value);
    stars.replaceChildren(...Array.from({ length: total }, (_, i) => h('span', { class: `token${i < filled ? ' on' : ''}` }, '⭐')));
  };
  select.onchange = () => { filled = 0; draw(); };
  const give = () => {
    const total = Number(select.value);
    if (filled >= total) return;
    filled += 1; draw();
    if (filled === total) { speak(tx('won', getActiveLang())); if (onFull) onFull(); }
  };
  draw();
  return {
    element: h('div', { class: 'token-board' }, stars, h('div', { class: 'row center' }, btn(tx('giveStar', getActiveLang()), give, 'primary'), btn('↺', () => { filled = 0; draw(); }, 'ghost'), select)),
    reset: () => { filled = 0; draw(); },
  };
}

// Tri vers des boîtes (glisser ou toucher l'image puis la boîte). onPlace(correct, item, bin).
export function sorter({ bins, items, onPlace, onDone }) {
  let selected = null;
  let remaining = items.length;
  const binEls = bins.map((bin) => h('div', { class: 'bin', dataset: { id: bin.id } },
    renderVisual({ emoji: bin.emoji, vkey: `bin:${bin.id}`, label: bin.fr }), h('span', { class: 'label' }, bin.fr), h('div', { class: 'bin-content' })));
  const pile = h('div', { class: 'pile' });

  const place = (itemEl, item, binEl) => {
    const correct = binEl.dataset.id === item.bin;
    if (onPlace) onPlace(correct, item, binEl.dataset.id);
    if (!correct) { itemEl.classList.add('wiggle-soft'); setTimeout(() => itemEl.classList.remove('wiggle-soft'), 400); return false; }
    itemEl.style.transform = '';
    itemEl.classList.remove('selected');
    itemEl.onclick = null;
    binEl.querySelector('.bin-content').append(itemEl);
    speak(item.fr);
    remaining -= 1;
    if (remaining === 0 && onDone) onDone();
    return true;
  };

  shuffle(items).forEach((item) => {
    const el = h('button', { type: 'button', class: 'sort-item' }, (item.render ? item.render() : renderVisual({ emoji: item.emoji, fr: item.fr }, { button: false })));
    el.onclick = () => { pile.querySelectorAll('.selected').forEach((s) => s.classList.remove('selected')); selected = { el, item }; el.classList.add('selected'); };
    draggable(el, { onDrop: ({ x, y }) => { const target = hitTest(x, y, binEls); return target ? place(el, item, target) : false; } });
    pile.append(el);
  });
  binEls.forEach((binEl) => { binEl.onclick = () => { if (selected && selected.el.parentElement === pile) { place(selected.el, selected.item, binEl); selected = null; } }; });
  return h('div', { class: 'sorter' }, h('div', { class: 'bins', style: { '--cols': Math.min(bins.length, 5) } }, binEls), pile);
}

// Compteur simple (passes de ballon, initiations…).
export function counter(label, { start = 0, onChange } = {}) {
  let value = start;
  const out = h('span', { class: 'counter-value' }, String(value));
  return h('div', { class: 'counter' }, h('span', {}, label), out,
    btn('＋', () => { value += 1; out.textContent = String(value); if (onChange) onChange(value); }, 'primary'));
}

// Vidéo modèle filmée par le parent (gestes, verbes), avec ralenti 0,5x. Sinon l'emoji.
export function videoModel(key, emoji, { canEdit = false } = {}) {
  const stage = h('div', { class: 'video-model' }, h('span', { class: 'emoji' }, emoji));
  let current = null;
  let rate = 1;
  const show = async () => {
    const [rec] = (await db.getRecordingsOf(`model:${key}`)).sort((a, b) => b.ts - a.ts);
    current = rec || null;
    if (!current) { stage.replaceChildren(h('span', { class: 'emoji' }, emoji)); return; }
    const url = URL.createObjectURL(current.blob);
    const video = h('video', { src: url, playsinline: true, muted: true, loop: true });
    video.playbackRate = rate;
    stage.replaceChildren(video);
  };
  const play = () => { const v = stage.querySelector('video'); if (v) { v.playbackRate = rate; v.currentTime = 0; v.play().catch(() => {}); } };
  const slow = btn('🐢 Ralenti 0,5x', () => { rate = rate === 1 ? 0.5 : 1; slow.classList.toggle('active', rate !== 1); play(); }, 'ghost');
  const controls = h('div', { class: 'row center' }, btn('▶ Voir le modèle', play, 'ghost'), slow);
  if (canEdit) {
    const input = h('input', { type: 'file', accept: 'video/*', capture: 'user', hidden: true });
    input.onchange = async () => {
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      try {
        const blob = await prepareVideo(file);
        (await db.getRecordingsOf(`model:${key}`)).forEach((r) => db.deleteRecording(r.id));
        await db.putRecording({ id: uid('rec'), key: `model:${key}`, ts: Date.now(), kind: 'model', blob });
        show();
      } catch (error) { window.alert(error.message); }
    };
    controls.append(h('label', { class: 'btn ghost' }, '📹 Filmer le modèle', input));
  }
  show();
  return h('div', { class: 'video-model-box' }, stage, controls);
}

// Onglets simples : modes = [[libellé, () => élément], ...]
export function modeTabs(modes, start = 0) {
  const body = h('div');
  const tabs = h('div', { class: 'seg' });
  const show = (i) => {
    tabs.replaceChildren(...modes.map(([label], j) => h('button', { type: 'button', class: j === i ? 'active' : '', onclick: () => show(j) }, label)));
    body.replaceChildren(modes[i][1]());
  };
  show(start);
  return h('div', { class: 'stack' }, tabs, body);
}

export const praise =(text = 'Bravo !') => h('div', { class: 'praise' }, nour({ pose: 'wave', size: 70, says: text }));

// v10.43 : après une bonne réponse, l'essai suivant arrive tout seul (plus de bouton « Essai suivant »).
// Un court temps pour la félicitation, puis on continue. Rien ne se passe si l'écran a changé entre-temps.
export const AUTO_NEXT_MS = 2000;
// v10.44 : bravo plus festif. Grand bandeau coloré, applaudissement qui rebondit une fois,
// confettis doux qui tombent une seule fois (pas de clignotement, pas de rouge),
// petite barre qui se remplit jusqu'à la question suivante. Mode calme / mouvement réduit : bravo fixe.
const CONFETTI_COLORS = ['#FFD54F', '#81C784', '#64B5F6', '#BA68C8', '#FFB74D', '#4DD0E1'];
export function autoNext(next, { delay = AUTO_NEXT_MS } = {}) {
  const confetti = h('div', { class: 'auto-next-confetti', 'aria-hidden': 'true' },
    Array.from({ length: 18 }, (_, i) => {
      const piece = h('i', {});
      piece.style.setProperty('--x', `${Math.round((i / 17) * 92 + 4 + (Math.random() * 6 - 3))}%`);
      piece.style.setProperty('--d', `${Math.round(Math.random() * 350)}ms`);
      piece.style.setProperty('--r', `${Math.round(Math.random() * 360)}deg`);
      piece.style.setProperty('--c', CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
      return piece;
    }));
  const bar = h('span', { class: 'auto-next-bar', 'aria-hidden': 'true' }, h('span', {}));
  bar.firstChild.style.setProperty('--t', `${delay}ms`);
  const el = h('div', { class: 'auto-next', role: 'status', 'aria-label': '👏' },
    confetti,
    h('div', { class: 'auto-next-burst' },
      h('span', { class: 'auto-next-side' }, '🎉'),
      h('span', { class: 'auto-next-clap' }, '👏'),
      h('span', { class: 'auto-next-side' }, '🎉')),
    h('div', { class: 'auto-next-stars', 'aria-hidden': 'true' }, '⭐ 🌟 ⭐'),
    bar);
  let done = false;
  setTimeout(() => { if (!done && el.isConnected) { done = true; next(); } }, delay);
  return el;
}
