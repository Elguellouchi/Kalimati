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
import { speak, sayTargetWord, sayWordIn } from '../speech.js'; import { attendreSilence } from './file-voix.js';
import { prepareVideo, setCalmModeAudio, isCalmModeAudio } from '../media.js';
import { draggable, hitTest } from './drag.js';
import { nour } from './nour.js';
import { renderVisual } from './visuals.js';
import { addStar } from './rewards-kids.js';
import { setHiddenConceptSlugs, slug } from './catalog.js';
import { cardPassesReviewFilter } from './lexique-rules.js';
import { tx, getActiveLang } from './section-i18n.js';
import { boardWords, stepIn } from './word-lang.js'; // Lot AD : mot montré et dit dans la langue de l'enfant
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { levelParams, effectiveChoices } from './level-engine.js';
import { applyStageHelpDelay, autoHelpAllowed, FIRST_LOOK_MS } from './lot-q.js';
import { prepareBoardChoices, markBoardShown, ignoreBoardTap, boardWrongTap, boardCorrect, boardHelpDelay, boardErrorlessOpacity, markBoardHelped, helpTypeFor, previewCelebration, targetKeyOf, boardKind, boardAwardsStar } from './choice-trial.js';
import { maybeSessionUI } from './session-plan.js';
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

export function setCalmMode(active, { persist = false } = {}) {
  calmModeState = Boolean(active);
  setCalmModeAudio(calmModeState);
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.toggle('calm-mode', calmModeState);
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

export function setLevelChoiceProvider(provider) {
  levelChoiceProvider = typeof provider === 'function' ? provider : null;
  return levelChoiceProvider;
}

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

export function computeAdaptiveChoiceCount(options = {}) {
  return computeAdaptiveChoiceCountPure({ fixedChoices: fixedChoiceCountState, ...options });
}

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
  const adaptive = computeAdaptiveChoiceCount({
    recentScores: stat.windowScores,
    currentChoices: stat.currentChoices,
    fixedChoices: fixedChoiceCountState,
    availableCount,
    levelChoices: ctx ? ctx.choices : null,
  });
  // Lot R (L R-27) : 2 images aux niveaux 1 à 10, 3 images de 11 à 50, sans marge adaptative.
  if (ctx && ctx.level <= 50 && Number(ctx.choices) <= 3) return effectiveChoices(ctx.level, adaptive);
  return adaptive;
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

export const bigCard = (emoji, label, cls = '', vkey = null) => h('div', { class: `big-card ${cls}`.trim() },
  renderVisual({ emoji, label, vkey }), label ? h('span', { class: 'label' }, label) : null);

export function choiceBoard({
  choices,
  cols = 2,
  onAnswer,
  praise = 'Bravo !',
  gameId = null,
  hintDelaySec = undefined,
  demoDurationMs = DEMO_DURATION_MS, demoDelayMs = FIRST_LOOK_MS, // Lot AD : la démo attend 3 s que l'enfant essaie
  assessment = false,
  targetCount = null,
  targetId = null,
  targetWord = null,
  localizeWords = true, // Lot AD : false si le mot français EST l'exercice (paires minimales)
} = {}) {
  let erred = false;
  let helped = false;
  let finished = false;
  let hintTimer = 0;
  let demoTimer = 0;

  const raw = Array.isArray(choices) ? choices.filter(Boolean) : [];
  const gId = String(gameId || activeGameId || 'default');
  const ctx = currentLevelContext(gId);
  const fallbackN = ctx ? effectiveChoices(ctx.level, ctx.choices) : Math.max(MIN_CHOICES, Math.min(MAX_CHOICES, raw.length || MIN_CHOICES));
  const stat = ensureGameStatWithContext(gId, fallbackN, ctx);
  const selectedChoices = preparePlayableChoices(raw, {
    targetCount: assessment ? Math.max(1, raw.length)
      : (targetCount !== null && targetCount !== undefined ? Math.max(1, Number(targetCount) || 1) : null),
    gameId: gId,
    fallbackChoices: fallbackN,
  });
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

  const correctIndex = selectedChoices.findIndex((c) => c && c.correct);
  const winChoice = correctIndex >= 0 ? selectedChoices[correctIndex] : null;
  // L S-09 : mot cible pour la voix, déduit du bon choix si le jeu ne l'a pas fourni.
  if (!targetWord && winChoice) targetWord = winChoice.word || winChoice.label || winChoice.fr || winChoice.spoken || null;
  const boardChoices = prepareBoardChoices(gId, selectedChoices, correctIndex, { assessment, stage: ctx ? levelParams(ctx.level).stage : 1, targetId });
  const helpType = assessment ? 'main' : helpTypeFor(gId);
  const errTargetId = targetKeyOf(correctIndex >= 0 ? selectedChoices[correctIndex] : null, targetId);
  const words = boardWords(getActiveLang(), localizeWords); // Lot AD : étiquettes et mots en darija si connus
  const buttons = boardChoices.map((choice) => {
    const el = h('button', { type: 'button', class: 'choice' },
      (choice.render ? choice.render() : renderVisual(choice)), choice.label ? h('span', { class: 'label' }, words.label(choice.label, choice.targetId)) : null);
    el.onclick = () => {
      if (finished) return;
      if (!assessment && ignoreBoardTap(gId, el)) return;
      el.setAttribute('aria-pressed', 'true');
      if (!el.querySelector('.check-dot')) el.append(h('span', { class: 'check-dot', 'aria-hidden': 'true' }, '✓'));
      buttons.forEach((b) => { if (b.el !== el && (choice.correct || !b.choice.correct)) b.el.classList.add('faded'); });
      if (choice.correct) {
        finished = true;
        clearTimers();
        removeHands(el);
        el.classList.remove('hint', 'choice-hint');
        el.classList.add('right');
        // L S-09, puis Lot AF : le mot cible d'abord, en entier, puis « Bravo ! ». Sans voix, le mot reste affiché sur l'image.
        const shownWord = choice.word || choice.label || choice.fr || choice.spoken || targetWord || null;
        if (shownWord && !el.querySelector('.label')) el.append(h('span', { class: 'label target-word' }, words.label(String(shownWord), choice.targetId || targetId)));
        const sayWord = words.spoken(winChoice, targetWord); if (sayWord) sayTargetWord(errTargetId, String(sayWord), words.wordLang, catalogCardsState);
        const sameWord = sayWord && [praise, words.praise(praise)].some((x) => String(x).toLowerCase() === String(sayWord).toLowerCase());
        speak(sameWord ? 'Bravo !' : words.praise(praise), { lang: getActiveLang(), bravo: true });
        if (helped) markBoardHelped(gId);
        if (!assessment) boardCorrect(gId);
        const firstTry = !erred && !helped;
        const outcome = {
          gameId: gId, ts: Date.now(), firstTry, helped: helped && !erred, erred,
          helpType: helped && !erred ? helpType : null,
          score: erred ? 0 : (helped ? 0.5 : 1),
          status: erred ? 'apres_erreur' : (helped ? 'avec_aide' : 'premier_coup'),
        };
        lastChoiceOutcome = outcome;
        // Lot R : aperçu immédiat de la célébration pour autoNext (pleine, demie, sobre, aucune).
        if (!assessment) {
          const previewResult = firstTry ? 'plus' : (erred ? 'minus' : 'prompt');
          const preview = previewCelebration(gId, { targetId: errTargetId, result: previewResult, day: new Date().toISOString().slice(0, 10), kind: boardKind(gId), stage: ctx ? levelParams(ctx.level).stage : 1, hadError: erred });
          if (typeof globalThis !== 'undefined') globalThis.__kaliCelebration = preview;
          setTimeout(() => maybeSessionUI(gId, getActiveLang()), 450);
        }
        if (!assessment) recordGameTrialScore(gId, outcome, { initialChoices: fallbackN });
        if (boardAwardsStar(gId, firstTry)) addStar();
        if (onAnswer) onAnswer(firstTry, choice, outcome);
        return;
      }
      const errless = assessment ? null : boardWrongTap(gId);
      // Sans erreur à 35/65 % : le piège protège l'essai (noté avec aide). À 100 % : règle normale.
      if (!errless || errless.protected === false) erred = true;
      if (errless) {
        buttons.forEach((b) => { if (!b.choice.correct) b.el.style.opacity = String(boardErrorlessOpacity(gId, errTargetId)); });
      }
      buttons.forEach((b) => { if (b.choice.correct) b.el.classList.add('hint'); else b.el.classList.add('faded'); });
    };
    return { el, choice };
  });

  const correctEntry = buttons.find((b) => b.choice.correct) || null;
  if (!assessment && helpType === 'sans-erreur') {
    const op = boardErrorlessOpacity(gId, errTargetId);
    buttons.forEach((b) => { if (!b.choice.correct) b.el.style.opacity = String(op); });
    // Tant que les pièges ne sont pas à 100 %, l'essai est noté « avec aide ».
    if (op < 1) { helped = true; markBoardHelped(gId, 'sans-erreur'); }
  }

  const showHelp = () => {
    hintTimer = 0;
    if (finished || !correctEntry) return;
    helped = true;
    markBoardHelped(gId, helpType);
    correctEntry.el.classList.add('hint', 'choice-hint');
    attachHand(correctEntry.el, false);
    if (helpType === 'moins-images' && buttons.length > 2) {
      let keptWrong = 0;
      buttons.forEach((b) => {
        if (b.choice.correct) return;
        if (keptWrong < 1) { keptWrong += 1; return; }
        b.el.classList.add('masked');
      });
    }
  };
  const scheduleHelp = () => {
    if (finished || assessment || boardKind(gId).startsWith('probe')) return;
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
    const baseSec = hintDelaySec !== undefined ? hintDelaySec : hintDelaySecState;
    const delayBase = computeHintDelayMs({ baseSec, recentScores: stat.scores, streak: stat.streak });
    const stage = ctx ? levelParams(ctx.level).stage : 1; const delayMs = applyStageHelpDelay(delayBase, stage);
    if (delayMs > 0 || (stage >= 6 && Number(baseSec) > 0)) {
      const engineDelay = boardHelpDelay(gId, { baseMs: delayMs > 0 ? delayMs : Math.round(Number(baseSec) * 1000), stage });
      if (engineDelay === null) return;
      hintTimer = setTimeout(showHelp, engineDelay > 0 ? engineDelay : 0);
    }
  };
  const playSilentDemo = () => {
    if (finished || !correctEntry) return false;
    clearTimers();
    activeBoardCleanups.add(clearTimers);
    helped = true; // toucher pendant la démo = réussite « avec aide »
    markBoardHelped(gId, 'demo');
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

  const parentTools = assessment ? null : h('div', { class: 'choice-parent-tools', 'data-scan-ignore': 'true' },
    h('button', {
      type: 'button', class: 'choice-demo-btn', 'aria-label': 'Rejouer la démonstration muette',
      title: 'Rejouer la démonstration muette (2,5 s)',
      onclick: (e) => { if (e) e.stopPropagation(); playSilentDemo(); },
    }, '?'));

  const boardEl = h('div', { class: 'choices', 'data-scan-scope': 'games', 'data-target-id': targetId || '', style: { '--cols': effectiveCols } }, parentTools, buttons.map((b) => b.el));
  boardEl.cleanup = clearTimers;
  boardEl.replayDemo = playSilentDemo;
  boardEl.triggerHintNow = showHelp;
  boardEl.markHelped = () => { if (!finished) { helped = true; markBoardHelped(gId); } };
  if (!assessment) {
    activeBoardCleanups.add(clearTimers);
    const stage = ctx ? levelParams(ctx.level).stage : 1;
    if (!hasSeenGameDemo(gId)) {
      markGameDemoSeen(gId);
      if (autoHelpAllowed(stage) && !boardKind(gId).startsWith('probe')) demoTimer = setTimeout(playSilentDemo, Math.max(0, Number(demoDelayMs) || 0));
      else scheduleHelp();
    } else scheduleHelp();
  }
  markBoardShown(gId);
  return boardEl;
}

export function sequenceBoard(steps, { fade = false, onComplete, onStep } = {}) {
  let index = 0; const texts = steps.map(([, fr, extra]) => stepIn(fr, extra, getActiveLang())); // Lot AD : darija ou arabe classique
  const cards = steps.map(([emoji, label, extra], i) => h('button', { type: 'button', class: `step${i === 0 ? ' current' : ''}${fade ? ' faded-img' : ''}` },
    h('span', { class: 'step-num' }, String(i + 1)), renderVisual({ emoji, label, vkey: extra && extra.vkey }), h('span', { class: 'label' }, texts[i])));
  cards.forEach((card, i) => {
    card.onclick = () => {
      if (i !== index) return;
      card.classList.remove('current');
      card.classList.add('done');
      speak(texts[i]);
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
    sayWordIn(item.fr, getActiveLang()); // Lot AD : darija si le mot est au lexique, jamais avec la mauvaise voix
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

export function counter(label, { start = 0, onChange } = {}) {
  let value = start;
  const out = h('span', { class: 'counter-value' }, String(value));
  return h('div', { class: 'counter' }, h('span', {}, label), out,
    btn('＋', () => { value += 1; out.textContent = String(value); if (onChange) onChange(value); }, 'primary'));
}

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

export const AUTO_NEXT_MS = 2000;
const CONFETTI_COLORS = ['#FFD54F', '#81C784', '#64B5F6', '#BA68C8', '#FFB74D', '#4DD0E1'];
export function autoNext(next, { delay = AUTO_NEXT_MS, celebration = null } = {}) {
  const mode = celebration || (typeof globalThis !== 'undefined' && globalThis.__kaliCelebration) || null;
  if (!celebration && mode && typeof globalThis !== 'undefined') { try { globalThis.__kaliCelebration = null; } catch (e) { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_celebration_non_effacee', { module: 'modules/widgets.js', sev: 'warn' }); } }
  const kind = mode && mode.type ? mode.type : 'full';
  const count = mode && Number.isFinite(mode.confetti) ? Math.max(0, Math.min(18, mode.confetti)) : 18;
  const confetti = h('div', { class: 'auto-next-confetti', 'aria-hidden': 'true' },
    Array.from({ length: count }, (_, i) => {
      const piece = h('i', {});
      const span = Math.max(1, count - 1);
      piece.style.setProperty('--x', `${Math.round((i / span) * 92 + 4 + (Math.random() * 6 - 3))}%`);
      piece.style.setProperty('--d', `${Math.round(Math.random() * 350)}ms`);
      piece.style.setProperty('--r', `${Math.round(Math.random() * 360)}deg`);
      piece.style.setProperty('--c', CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
      return piece;
    }));
  const bar = h('span', { class: 'auto-next-bar', 'aria-hidden': 'true' }, h('span', {}));
  bar.firstChild.style.setProperty('--t', `${delay}ms`);
  const cls = kind === 'full' ? 'auto-next' : `auto-next auto-next-${kind}`;
  const el = h('div', { class: cls, role: 'status', 'aria-label': '👏' },
    confetti,
    h('div', { class: 'auto-next-burst' },
      h('span', { class: 'auto-next-side' }, '🎉'),
      h('span', { class: 'auto-next-clap' }, '👏'),
      h('span', { class: 'auto-next-side' }, '🎉')),
    h('div', { class: 'auto-next-stars', 'aria-hidden': 'true' }, '⭐ 🌟 ⭐'),
    bar);
  let done = false;
  // Lot AF : le jeu suivant attend la fin du mot et du bravo (6 s au plus).
  setTimeout(async () => { await attendreSilence(); if (!done && el.isConnected) { done = true; next(); } }, delay);
  return el;
}
