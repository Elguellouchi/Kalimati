// widgets.js — Composants réutilisés par les exercices : choix sans erreur, séquences, jetons, tri, vidéo modèle.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, media.js, drag.js, nour.js, visuals.js, rewards-kids.js…
// API exportée : setActiveGameId, getActiveGameId, stopAllChoiceTimers, setCalmMode, isCalmMode, setHintDelaySec, getHintDelaySec, normalizeTrialScore, computeHintDelayMs, setPlayableCards, setLevelChoiceProvider…
// État partagé : réglages des jeux (mode calme, délai d'aide, nombre d'images), démonstrations déjà vues, statistiques
//   de chaque jeu, cartes masquées, dernier résultat, plateaux ouverts.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-a.mjs, tools/test-lot-al-a11.mjs et les e2e généraux.
// Composants réutilisés par les exercices : choix sans erreur, séquences, jetons, tri, vidéo modèle.
import * as db from '../db.js';
import { h, dayKey } from './util.js';
import { speak, sayTargetWord, recordingFor } from '../speech.js'; import { attendreSilence } from './file-voix.js';
import { setCalmModeAudio, isCalmModeAudio } from '../media.js';
import { nour } from './nour.js';
import { enPause, minuteurJeu } from './temps-pause.js';
import { texteJeu } from './jeux-langues.js';
import { libererVideos } from './widgets-jeux.js';
import { renderVisual } from './visuals.js';
import { addStar } from './rewards-kids.js';
import { setHiddenConceptSlugs, slug } from './catalog.js';
import { cardPassesReviewFilter } from './lexique-rules.js';
import { getActiveLang } from './section-i18n.js';
import { isExtraLang } from './languages.js'; import { boardWords, motDitDarija, stepIn } from './word-lang.js'; // Lot AD : mot montré et dit dans la langue de l'enfant
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { levelParams, effectiveChoices } from './level-engine.js';
import { applyStageHelpDelay, autoHelpAllowed, FIRST_LOOK_MS } from './lot-q.js';
import { prepareBoardChoices, markBoardShown, ignoreBoardTap, boardWrongTap, boardCorrect, boardHelpDelay, boardErrorlessOpacity, markBoardHelped, helpTypeFor, previewCelebration, targetKeyOf, boardKind, boardAwardsStar } from './choice-trial.js';
import { attenteAcces } from './temps-acces.js';
import { findCardForTarget } from './carte-du-mot.js'; import { noterMot } from './voix-famille.js'; import { spokenWord } from './word-lang.js';
import { finDeSeanceBientot } from './session-plan.js';
import {
  MIN_CHOICES, MAX_CHOICES, ADAPT_WINDOW_SIZE, normalizeTrialScore, computeAdaptiveChoiceCount as computeAdaptiveChoiceCountPure,
} from './choice-level.js';

// Lot AL : jetons, tri, compteur, vidéo modèle et onglets vivent dans widgets-jeux.js (plafond de 800 lignes).
export { tokenBoard, sorter, counter, videoModel, modeTabs, ongletsEcranEtAdulte } from './widgets-jeux.js';

// === v10.9 (lot A) : réglages et moteurs (aide avant l'erreur, cartes masquées, mode calme, démo muette) ===
// === Lot P (v10.86) : le nombre d'images suit le niveau (L P-02), de 2 à 8 choix ===
export {
  MIN_CHOICES, MAX_CHOICES, ADAPT_WINDOW_SIZE, normalizeTrialScore,
} from './choice-level.js';
const noter = (code, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/widgets.js', sev });
const objet = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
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
    try { fn(); } catch { noter('caught_deja_arrete'); }
  });
  activeBoardCleanups.clear();
  libererVideos();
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
    db.setSetting('calmMode', calmModeState).catch(() => noter('caught_mode_calme_non_enregistre'));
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
    db.setSetting('hintDelaySec', hintDelaySecState).catch(() => noter('caught_delai_aide_non_enregistre'));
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
    if (c?.hidden === true) {
      if (c.id) hiddenCardIds.add(String(c.id));
      if (c.vkey) hiddenCardIds.add(String(c.vkey));
      if (c.fr) hiddenCardWords.add(normalizeWord(c.fr));
    } else if (c && !cardPassesReviewFilter(c, { parent, onlyReviewed })) {
      // Lot AL (A06-02) : une carte neuve pas encore relue reste cachée, mais le mot des jeux, déjà publié, reste jouable.
      if (c.id) hiddenCardIds.add(String(c.id));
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
    noter('caught_contexte_niveau_jeu');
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
    db.setSetting('fixedChoiceCount', fixedChoiceCountState).catch(() => noter('caught_nombre_images_non_enregistre'));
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
  // Lot AL (A11-38) : une entrée abîmée ou d'une ancienne version est réparée à chaque lecture. Avant, le jeu plantait
  // à la bonne réponse : ni bravo, ni question suivante.
  const stat = gameStatsState[key] && typeof gameStatsState[key] === 'object' && !Array.isArray(gameStatsState[key])
    ? gameStatsState[key]
    : { currentChoices: start, level: ctx ? ctx.level : null };
  gameStatsState[key] = stat;
  if (!Array.isArray(stat.scores)) stat.scores = [];
  if (!Array.isArray(stat.windowScores)) stat.windowScores = [];
  if (!Number.isFinite(stat.streak)) stat.streak = 0;
  if (!Number.isFinite(stat.currentChoices)) stat.currentChoices = start;
  if (ctx && stat.level !== ctx.level) {
    stat.level = ctx.level;
    stat.currentChoices = ctx.choices;
    stat.windowScores = [];
  }
  return stat;
}

function ensureGameStat(gameId, initialChoices = 2) {
  const key = String(gameId || activeGameId || 'default');
  const ctx = currentLevelContext(key);
  return ensureGameStatWithContext(key, initialChoices, ctx);
}

// Lot AL (A10-03) : seule la ligne de ce jeu est écrite. Si les réglages n'ont pas pu être lus au démarrage, la ligne déjà
// gardée n'est pas remplacée par une ligne presque vide.
let reglagesLus = false;
function enregistrerJeu(cle, jeu, valeur, code) {
  db.updateSetting(cle, (tous) => (!reglagesLus && objet(tous)[jeu] !== undefined ? undefined : { ...objet(tous), [jeu]: valeur }))
    .catch(() => noter(code));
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
    enregistrerJeu('lotAGameStats', key, stat, 'caught_statistiques_jeu_non_enregistrees');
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
  // Lot AL (A10-15) : le réglage de l'adulte (« Toujours 2, 3 ou 4 ») passe avant cette règle.
  if (fixedChoiceCountState === 'auto' && ctx && ctx.level <= 50 && Number(ctx.choices) <= 3) return effectiveChoices(ctx.level, adaptive);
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
  // Lot AL (A20-22) : le réglage « Mouvement réduit » de l'application compte autant que celui du téléphone.
  if (typeof document !== 'undefined' && document.documentElement?.classList?.contains('motion-reduced')) return true;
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
    enregistrerJeu('lotADemosSeen', key, true, 'caught_demo_vue_non_enregistree');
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
    reglagesLus = true;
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
    noter('caught_reglages_des_jeux_illisibles');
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

// Lot AL (A11-28) : deux images qu'on ne peut pas distinguer (même dessin, ou même mot écrit) : l'enfant qui touche l'autre a
// raison. Avec les styles « OpenMoji » et « Émojis du téléphone », pêche et abricot ont le même dessin. Rend null si le dessin
// ne se compare pas (canvas, essais sans navigateur).
function apparence(el) {
  const html = el && typeof el.outerHTML === 'string' ? el.outerHTML.replace(/ data-[\w-]+="[^"]*"/g, '') : '';
  return !html || html.includes('<canvas') ? null : html;
}
// 11.07 (mot 13) : en darija, deux mots qui se disent pareil (« ڭرعة » : courgette et citrouille) sont aussi des jumelles, même sans mot écrit
// sous l'image, et même si leurs lettres latines diffèrent.
function sansJumelles(liste, choisir, mot, dessin, dit = () => '') {
  let reste = liste;
  let choix = choisir(reste);
  for (;;) {
    const bon = choix.find((c) => c.correct);
    if (!bon) return choix;
    const vue = apparence(dessin(bon));
    const jumelles = choix.filter((c) => c !== bon && !c.correct
      && ((bon.label && c.label && mot(c) === mot(bon)) || (dit(bon) && dit(c) === dit(bon)) || (vue && apparence(dessin(c)) === vue && (c.label || '') === (bon.label || ''))));
    if (!jumelles.length) return choix;
    reste = reste.filter((c) => !jumelles.includes(c));
    choix = choisir(reste);
  }
}

// Le mot de la bonne réponse, tel que la voix le dira, son étiquette, et la voix que la famille a déjà mise dans Parler.
function noterMotDuJeu(words, winChoice, targetWord, id) {
  const mot = words.spoken(winChoice, targetWord);
  if (!mot) { noterMot(null); return; }
  const carte = findCardForTarget(id, String(mot), catalogCardsState);
  noterMot({ dit: spokenWord(String(mot), words.wordLang, id).text, affiche: words.label(String(targetWord || mot), id), voixDeCarte: (carte && recordingFor(carte, words.wordLang)) || null });
}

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
  let helped = false; // une aide a été donnée pour tout l'essai (main, pièges effacés, « Revoir »)
  let demoEnCours = false; // toucher pendant la démonstration = réussite « avec aide »
  let finished = false;
  let hintTimer = null; // fonctions d'annulation (minuteurJeu : la pause de l'adulte arrête aussi l'aide et la démonstration)
  let demoTimer = null;

  const raw = Array.isArray(choices) ? choices.filter(Boolean) : [];
  const gId = String(gameId || activeGameId || 'default');
  const ctx = currentLevelContext(gId);
  const fallbackN = ctx ? effectiveChoices(ctx.level, ctx.choices) : Math.max(MIN_CHOICES, Math.min(MAX_CHOICES, raw.length || MIN_CHOICES));
  const stat = ensureGameStatWithContext(gId, fallbackN, ctx);
  const words = boardWords(getActiveLang(), localizeWords); // Lot AD : étiquettes et mots en darija si connus
  const choisir = (liste) => preparePlayableChoices(liste, {
    targetCount: assessment ? Math.max(1, liste.length)
      : (targetCount !== null && targetCount !== undefined ? Math.max(1, Number(targetCount) || 1) : null),
    gameId: gId,
    fallbackChoices: fallbackN,
  });
  const dessins = new Map(); // chaque image n'est dessinée qu'une fois
  const dessin = (c) => { if (!dessins.has(c)) dessins.set(c, c.render ? c.render() : renderVisual(c)); return dessins.get(c); };
  const selectedChoices = assessment ? choisir(raw) : sansJumelles(raw, choisir, (c) => words.label(c.label, c.targetId), dessin, (c) => (words.wordLang === 'dr' ? motDitDarija(c.label || c.word || c.fr, c.targetId) : ''));
  const narrow = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(max-width: 430px)').matches;
  const maxCols = narrow ? 2 : 4;
  const effectiveCols = Math.max(1, Math.min(Number(cols) || 2, selectedChoices.length, maxCols));

  const clearTimers = () => {
    if (hintTimer) { hintTimer(); hintTimer = null; }
    if (demoTimer) { demoTimer(); demoTimer = null; }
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
  if (!assessment && localizeWords) noterMotDuJeu(words, winChoice, targetWord, errTargetId); // 11.19 : le mot dit après la bonne réponse peut prendre la voix de la famille
  const buttons = boardChoices.map((choice) => {
    const el = h('button', { type: 'button', class: 'choice' },
      dessin(choice), choice.label ? h('span', { class: 'label' }, words.label(choice.label, choice.targetId)) : null);
    el.onclick = () => {
      if (finished) return;
      if (!assessment && ignoreBoardTap(gId, el)) return;
      buttons.forEach((b) => { if (b.el !== el && (choice.correct || !b.choice.correct)) b.el.classList.add('faded'); });
      if (choice.correct) {
        finished = true;
        clearTimers();
        removeHands(el);
        el.classList.remove('hint', 'choice-hint');
        el.classList.add('right');
        // 11.07 (réponse 39) : le rond vert ✓ et le bord vert seulement sur la bonne image. La mauvaise s'efface doucement, sans aucun signe.
        el.setAttribute('aria-pressed', 'true');
        if (!el.querySelector('.check-dot')) el.append(h('span', { class: 'check-dot', 'aria-hidden': 'true' }, '✓'));
        // L S-09, puis Lot AF : le mot cible d'abord, en entier, puis « Bravo ! ». Sans voix, le mot reste affiché sur l'image.
        const shownWord = choice.word || choice.label || choice.fr || choice.spoken || targetWord || null;
        if (shownWord && !el.querySelector('.label')) el.append(h('span', { class: 'label target-word' }, words.label(String(shownWord), choice.targetId || targetId)));
        const sayWord = words.spoken(winChoice, targetWord); if (sayWord) sayTargetWord(errTargetId, String(sayWord), words.wordLang, catalogCardsState);
        const sameWord = sayWord && [praise, words.praise(praise)].some((x) => String(x).toLowerCase() === String(sayWord).toLowerCase());
        speak(sameWord ? 'Bravo !' : words.praise(praise), { bravo: true }); // Lot AL (A03-31) : la voix suit la langue du texte
        const aidee = helped || demoEnCours;
        if (aidee) markBoardHelped(gId);
        if (!assessment) boardCorrect(gId);
        const firstTry = !erred && !aidee;
        const outcome = {
          gameId: gId, ts: Date.now(), firstTry, helped: aidee && !erred, erred,
          helpType: aidee && !erred ? helpType : null,
          score: erred ? 0 : (aidee ? 0.5 : 1),
          status: erred ? 'apres_erreur' : (aidee ? 'avec_aide' : 'premier_coup'),
        };
        lastChoiceOutcome = outcome;
        // Lot R : aperçu immédiat de la célébration pour autoNext (pleine, demie, sobre, aucune).
        if (!assessment) {
          const previewResult = firstTry ? 'plus' : (erred ? 'minus' : 'prompt');
          const preview = previewCelebration(gId, { targetId: errTargetId, result: previewResult, day: dayKey(), kind: boardKind(gId), stage: ctx ? levelParams(ctx.level).stage : 1, hadError: erred });
          if (typeof globalThis !== 'undefined') globalThis.__kaliCelebration = preview;
          finDeSeanceBientot(gId, getActiveLang());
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
    hintTimer = null;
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
    if (hintTimer) { hintTimer(); hintTimer = null; }
    const baseSec = hintDelaySec !== undefined ? hintDelaySec : hintDelaySecState;
    const delayBase = computeHintDelayMs({ baseSec, recentScores: stat.scores, streak: stat.streak });
    const stage = ctx ? levelParams(ctx.level).stage : 1; const delayMs = applyStageHelpDelay(delayBase, stage);
    if (delayMs > 0 || (stage >= 6 && Number(baseSec) > 0)) {
      const engineDelay = boardHelpDelay(gId, { baseMs: delayMs > 0 ? delayMs : Math.round(Number(baseSec) * 1000), stage });
      if (engineDelay === null) return;
      hintTimer = minuteurJeu(showHelp, engineDelay > 0 ? engineDelay : 0);
    }
  };
  const playSilentDemo = () => {
    if (finished || !correctEntry) return false;
    clearTimers();
    activeBoardCleanups.add(clearTimers);
    if (!hasSeenGameDemo(gId)) markGameDemoSeen(gId); // Lot AL (A11-50) : « vue » quand la main se montre, pas avant
    demoEnCours = true;
    markBoardHelped(gId, 'demo');
    correctEntry.el.classList.add('choice-demo');
    attachHand(correctEntry.el, true);
    demoTimer = minuteurJeu(() => {
      demoTimer = null;
      removeHands(correctEntry.el);
      // Lot AL (A11-09) : une aide déjà donnée (pièges effacés, « Revoir », main) compte toujours après la démonstration.
      demoEnCours = false;
      scheduleHelp();
    }, Math.max(50, Number(demoDurationMs) || DEMO_DURATION_MS));
    return true;
  };

  const parentTools = assessment ? null : h('div', { class: 'choice-parent-tools', 'data-scan-ignore': 'true' },
    h('button', {
      type: 'button', class: 'choice-demo-btn', 'aria-label': texteJeu('Rejouer la démonstration muette'),
      title: texteJeu('Rejouer la démonstration muette (2,5 s)'),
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
    const aideCoupee = !(Number(hintDelaySec !== undefined ? hintDelaySec : hintDelaySecState) > 0); // Lot AL (T02-07) : « Pas d'aide » coupe aussi la démonstration du premier jeu
    if (!aideCoupee && !hasSeenGameDemo(gId) && autoHelpAllowed(stage) && !boardKind(gId).startsWith('probe')) {
      demoTimer = minuteurJeu(playSilentDemo, Math.max(0, Number(demoDelayMs) || 0) + attenteAcces(buttons.length)); // Lot AL (A10-06)
    } else scheduleHelp();
  }
  markBoardShown(gId);
  return boardEl;
}

// Lot AL (A13-23) : une étape traduite est dite avec la voix de sa langue, jamais avec la voix française.
const extraDit = ([, fr], texte) => (texte !== fr && isExtraLang(getActiveLang()) ? { lang: getActiveLang() } : {});
export function sequenceBoard(steps, { fade = false, onComplete, onStep } = {}) {
  let index = 0; const texts = steps.map(([, fr, extra]) => stepIn(fr, extra, getActiveLang())); // Lot AD : darija ou arabe classique
  const cards = steps.map(([emoji, label, extra], i) => h('button', { type: 'button', class: `step${i === 0 ? ' current' : ''}${fade ? ' faded-img' : ''}` },
    h('span', { class: 'step-num' }, String(i + 1)), renderVisual({ emoji, label, vkey: extra && extra.vkey }), h('span', { class: 'label' }, texts[i])));
  cards.forEach((card, i) => {
    card.onclick = () => {
      if (i !== index) return;
      card.classList.remove('current');
      card.classList.add('done');
      speak(texts[i], extraDit(steps[i], texts[i]));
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

export const praise =(text = 'Bravo !') => h('div', { class: 'praise' }, nour({ pose: 'wave', size: 70, says: text }));

export const AUTO_NEXT_MS = 2000;
const CONFETTI_COLORS = ['#FFD54F', '#81C784', '#64B5F6', '#BA68C8', '#FFB74D', '#4DD0E1'];
export function autoNext(next, { delay = AUTO_NEXT_MS, celebration = null } = {}) {
  const mode = celebration || (typeof globalThis !== 'undefined' && globalThis.__kaliCelebration) || null;
  globalThis.__kaliCelebration = null; // Lot AL (A11-14) : effacée aussi quand le jeu donne sa fête, sinon elle servait au jeu suivant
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
  // Lot AL (A11-13) : pendant la pause de l'adulte, l'écran ne change pas ; le reste de l'attente reprend après.
  const passer = async () => {
    await attendreSilence();
    if (enPause()) { minuteurJeu(passer, 0); return; }
    if (!done && el.isConnected) { done = true; next(); }
  };
  minuteurJeu(passer, delay);
  return el;
}
