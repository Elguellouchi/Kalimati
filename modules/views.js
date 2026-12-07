// Fichier : modules/views.js
// Rôle : vues de l'app — espace Parler, les 5 espaces, accueil. Version : v10.62 (Lot 17), LCode-20.
// Dépendances : modules cœur (aba, languages, grid-layout, voice-packs, error-log…) et app.js à l'appel.
// API exportée : createViews. État : state.* via l'objet app. Journal : LOG_TYPES.JS_RUNTIME. Tests : tools/e2e/.
// Vues : espace Parler, les 5 espaces et l’écran d’accueil
// Code déplacé tel quel depuis app.js (v10.42, Lot 4.1) : aucun comportement ne change.
// Les fonctions encore dans app.js sont lues au moment de l’appel (app.<nom>).
import * as db from '../db.js';
import { fetchWithTimeout } from './net-fetch.js';
import { GRAMMAR, visualKeyOf } from '../data.js';
// editor.js n'est chargé qu'à l'ouverture de l'éditeur (v10.69) : son code n'est pas nécessaire
// au premier écran ; l'import statique retirait 2 modules du chemin de démarrage pour rien.
import { speak, stopSpeaking, unlockAudio, defaultVoiceUrl } from '../speech.js';
import { scanSpeed, touchSettingsBox } from './aac-plus.js';
import { firstName } from './aba.js';
import { tipOfDay } from './caregiver-tips.js';
import { clinicT } from './clinic-i18n.js';
import { friendCompanionBanner } from './friends.js';
import { moveCard, nextFreeSlot } from './grid-layout.js';
import { formatNumber } from './intl-format.js';
import { LANGS, categoryName, isAmazighLang, langInfo, ui } from './languages.js';
import { allCategories, cardPassesReviewFilter } from './lexique-rules.js';
import { appIcon } from './ui-icons.js';
import { createHomeViews } from './views-home.js';
import { tx } from './section-i18n.js';
import { cardsForIntent } from './talk-modes.js';
import { twinOf } from './twin-language.js';
import { printCategoryGrid } from './print-grid.js';
import { flushUtteranceLogs } from './utterance-log.js';
import {
  CONTENT_URL, QUESTIONS, SHOW_UNREVIEWED_KEY, WEEK_VIDEO_KEY, WORD_OF_WEEK_KEY,
  countWeek, nextSheet, parseContent, pickSheet, videoProblemForWeek, visibleSheets, weekBounds, weekSummary,
} from './word-of-week.js';
import { btn, h } from './util.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { clearVisual, setVisual } from './visuals.js';
import { preloadVisibleVoices } from './voice-preload.js';
import { spaceVisibleInStudy } from './study-mode.js';

// Lot 10 (LAcc-45) : les flèches du clavier suivent la position réelle des cartes à l'écran.
function focusableGridCards(grid) {
  return [...grid.querySelectorAll('button.card')]
    .filter((card) => card.tabIndex !== -1 && card.style.visibility !== 'hidden' && card.getClientRects().length > 0);
}

function arrowTarget(grid, current, key, rtl) {
  const cards = focusableGridCards(grid);
  if (cards.length < 2) return null;
  const cell = (card) => ({ row: Number.parseInt(card.style.gridRow, 10) || 0, col: Number.parseInt(card.style.gridColumn, 10) || 0 });
  const from = cell(current);
  let [dr, dc] = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[key] || [0, 0];
  if (rtl) dc = -dc;
  let best = null;
  let bestScore = Infinity;
  for (const card of cards) {
    if (card === current) continue;
    const to = cell(card);
    const rowDelta = to.row - from.row;
    const colDelta = to.col - from.col;
    const forward = dr ? Math.sign(rowDelta) === dr : Math.sign(colDelta) === dc;
    if (!forward) continue;
    const primary = Math.abs(dr ? rowDelta : colDelta);
    const secondary = Math.abs(dr ? colDelta : rowDelta);
    const score = primary * 10 + secondary;
    if (score < bestScore) { best = card; bestScore = score; }
  }
  return best;
}

export function createViews(app) {
  const $ = (...args) => app.$(...args);
  const CORE_CAT = app.CORE_CAT;
  const cardVisual = (...args) => app.cardVisual(...args);
  const keyringBox = (...args) => app.keyringBox(...args);
  const label = (...args) => app.label(...args);
  const motorPlanBox = (...args) => app.motorPlanBox(...args);
  const nav = app.nav;
  const openLangPicker = (...args) => app.openLangPicker(...args);
  const photoUrls = app.photoUrls;
  const placeBoardView = (...args) => app.placeBoardView(...args);
  const placeEditorBox = (...args) => app.placeEditorBox(...args);
  const refreshTenseHints = (...args) => app.refreshTenseHints(...args);
  const renderAll = (...args) => app.renderAll(...args);
  const renderModel = (...args) => app.renderModel(...args);
  const renderSuggestions = (...args) => app.renderSuggestions(...args);
  const renderView = (...args) => app.renderView(...args);
  const sayMenu = (...args) => app.sayMenu(...args);
  const saveLayoutFingerprint = (...args) => app.saveLayoutFingerprint(...args);
  const sceneEditorBox = (...args) => app.sceneEditorBox(...args);
  const state = app.state;
  const talkModeBox = (...args) => app.talkModeBox(...args);
  const tappableCard = (...args) => app.tappableCard(...args);
  const tenseHintFor = (...args) => app.tenseHintFor(...args);
  const textToPictoBox = (...args) => app.textToPictoBox(...args);
  const twinBox = (...args) => app.twinBox(...args);
  const videoEditorBox = (...args) => app.videoEditorBox(...args);
  // ---------- Espace Parler ----------
  const sortedCards = (cat) => state.cards.filter((c) => c.cat === cat).sort((a, b) => (a.gridRow - b.gridRow) || (a.gridCol - b.gridCol) || (a.order - b.order));
  const visibleFor = (card) => state.parent
    || cardPassesReviewFilter(card, { parent: false, onlyReviewed: state.onlyReviewed });

  // Apport PictoTEA : impression / export PDF du tableau CAA personnalisé (avec vraies photos / pictos)
  function printAacBoard() {
    const active = state.cards.filter((card) => cardPassesReviewFilter(card, { parent: false, onlyReviewed: state.onlyReviewed }));
    const cols = allCategories.map((cat) => {
      const items = active.filter((c) => c.cat === cat.id);
      if (!items.length) return null;
      return h('div', { class: 'aac-print-cat' },
        h('h3', { style: { '--cat': cat.color, '--cat-soft': cat.colorSoft || '#8A8175' } }, `${cat.emoji || ''} ${categoryName(cat, 'fr')}`.trim()),
        h('div', { class: 'aac-print-grid' }, items.map((c) => {
          const gram = GRAMMAR[c.gram] || GRAMMAR.noun;
          return h('div', { class: 'aac-print-card', style: { '--gram': gram.color, '--gram-soft': gram.colorSoft || '#8A8175' } },
            cardVisual(c),
            h('strong', {}, label(c, 'fr')),
            c.dr ? h('small', {}, c.dr) : null);
        })));
    }).filter(Boolean);
    const area = h('div', { class: 'print-area' },
      h('div', { class: 'print-sheet aac-print-sheet' },
        h('h1', {}, `Tableau de communication CAA · ${firstName()}`),
        h('p', { class: 'note' }, 'Support papier / plastifié pour la maison, le cartable et la classe.'),
        ...cols));
    document.body.append(area);
    const cleanup = () => { area.remove(); window.removeEventListener('afterprint', cleanup); };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => window.print(), 300);
  }

  // ---------- v10.15 : aides du cœur CAA (pépites 11, 16, 17, 23, 29) ----------
  // Mode écho : après la phrase, « À toi ! » pendant 2,5 s ; l'enfant imite, rien n'est enregistré.
  let echoTimer = 0;
  // v10.18 : la pastille « À toi ! » ne doit jamais rester ou apparaître sur un autre espace.
  function hideEchoCue() {
    clearTimeout(echoTimer);
    echoTimer = 0;
    document.getElementById('echo-cue')?.classList.remove('show');
  }
  function showEchoCue() {
    if (state.space !== 'talk') return;
    let el = document.getElementById('echo-cue');
    if (!el) {
      el = h('div', { class: 'echo-cue', id: 'echo-cue', 'aria-live': 'polite' }, h('span', { class: 'ear' }, '🎧'), h('span', {}));
      document.body.append(el);
    }
    el.lastElementChild.textContent = clinicT('echoCue', state.lang);
    el.classList.add('show');
    clearTimeout(echoTimer);
    echoTimer = setTimeout(() => el.classList.remove('show'), 2500);
  }

  // Explorer 30 s : l'enfant voit toutes les catégories ; le parent touche une carte pour la faire parler (sans ouvrir l'éditeur).
  const EXPLORE_MS = 30000;
  let exploreUntil = 0;
  let exploreTimer = 0;
  function exploreActive() { return exploreUntil > Date.now(); }
  function toggleExplore() {
    clearTimeout(exploreTimer); exploreTimer = 0;
    if (exploreActive()) exploreUntil = 0;
    else {
      exploreUntil = Date.now() + EXPLORE_MS;
      exploreTimer = setTimeout(() => { exploreUntil = 0; if (state.space === 'talk') renderView(); }, EXPLORE_MS);
    }
    renderView();
  }

  // Chemin lumineux de la recherche : un contour fixe, sans clignotement.
  // v10.70 (lot design A) : le défilement animé respecte le mouvement réduit.
  function flashSearch(card) {
    requestAnimationFrame(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const tab = document.querySelector(`.tab[data-cat="${card.cat}"]`);
      if (tab) { tab.classList.add('search-flash'); tab.scrollIntoView({ block: 'nearest', inline: 'center' }); }
      setTimeout(() => {
        const el = document.querySelector(`.card[data-card-id="${CSS.escape(card.id)}"]`);
        if (el) { el.classList.add('search-flash'); el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); }
        setTimeout(() => document.querySelectorAll('.search-flash').forEach((node) => node.classList.remove('search-flash')), 3200);
      }, 400);
    });
  }
  function runSearch(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return '';
    // v10.37 (recherche par intention) : « il a soif » montre Eau, Lait, Jus… d'un coup.
    const intentCards = cardsForIntent(q, state.cards.filter(visibleFor), (c) => [label(c, state.lang), c.fr, c.dr]);
    if (intentCards.length) {
      if (!state.parent) { state.intent = { title: String(query).trim().slice(0, 40), cards: intentCards }; state.place = 'intent'; renderView(); }
      else { state.cat = intentCards[0].cat; renderView(); flashSearch(intentCards[0]); }
      return `💡 ${intentCards.map((c) => label(c, state.lang)).join(', ')}`;
    }
    const found = state.cards.filter(visibleFor).find((c) => [label(c, state.lang), c.fr, c.dr].filter(Boolean).some((text) => String(text).toLowerCase().includes(q)));
    if (!found) return clinicT('searchNotFound', state.lang);
    state.cat = found.cat;
    renderView();
    flashSearch(found);
    return clinicT('searchFound', state.lang, { word: label(found, state.lang) });
  }

  // v10.15 (pépite 23) : questions de l'adulte. v10.19 : elles vivent dans les outils adulte.
  const ASK_PILLS = [
    ['🤗', 'askFeel', 'Comment tu te sens ?', 'emotions'],
    ['🙋', 'askWant', 'Qu’est-ce que tu veux ?', 'manger'],
    ['📍', 'askWhere', 'Où est-ce que tu vas ?', 'lieux'],
    ['❓', 'askWhat', 'Qu’est-ce que c’est ?', 'decrire'],
  ];

  let scanTimer = 0;
  function stopScan() { if (scanTimer) { clearInterval(scanTimer); scanTimer = 0; } }

  function renderTalk() {
    stopScan();
    const tappable = tappableCard;
    const pickCard = (id) => state.cards.find((c) => c.id === id && visibleFor(c));
    // v10.19 : six grands mots pour commencer, puis une rangée rapide pour continuer.
    const STARTER_IDS = ['c-base-je-veux', 'c-base-aide-moi', 'c-base-encore', 'c-base-fini', 'c-base-oui', 'c-base-non'];
    const QUICK_IDS = ['c-base-oui', 'c-base-non', 'c-base-aide-moi', 'c-base-attends', 'c-base-encore', 'c-base-fini'];
    const fallback = sortedCards(CORE_CAT).filter(visibleFor);
    const starters = STARTER_IDS.map(pickCard).filter(Boolean);
    const starterCards = starters.length ? starters : fallback.slice(0, 6);
    const quickCards = QUICK_IDS.map(pickCard).filter(Boolean);
    const noPhrase = state.strip.length === 0;
    const starterRow = state.parent ? null : h('div', { class: 'quick-pills talk-start', 'aria-label': 'Pour commencer' },
      starterCards.map((card) => tappable(card, { className: 'starter' })));
    // L'adulte peut ouvrir les outils sans quitter la page ; rien n'est imposé à l'enfant.
    const modelToggle = state.parent ? null : h('button', { type: 'button', class: `btn ghost tiny model-toggle${state.modeling ? ' on' : ''}`,
      onclick: () => { state.modeling = !state.modeling; state.model = []; if (!state.modeling) state.wordLit = null; renderView(); renderSuggestions(); } },
    state.modeling ? '✋ Arrêter « Je montre »' : '🧑‍🏫 Je montre (adulte)');
    const modelLine = state.modeling ? h('div', { class: 'model-line', id: 'model-line' }) : null;
    const suggest = h('div', { class: 'suggest-row', id: 'suggest-row', hidden: true });
    // v10.15 (pépite 29) : deux aides qui parlent sans vider la phrase.
    const sayPill = (key, fr) => {
      unlockAudio(); stopSpeaking();
      const words = state.lang === 'fr' ? fr : clinicT(key, state.lang);
      speak(String(words).replace(/^[^\p{L}\p{N}]+/u, ''), { lang: state.lang });
    };
    // v10.23 (pépite 2) : la barre des mots essentiels reste à l'écran en permanence — elle ne vide jamais
    // la phrase en cours. L'enfant peut dire « Non », « Attends » ou « Oups » au milieu d'une phrase.
    // Sur petit écran, les trois aides passent seules sur une deuxième ligne : elles ne doivent jamais
    // se retrouver hors écran, sinon le mot qui répare redevient introuvable.
    const railChip = (emoji, key, fr) => h('button', { type: 'button', class: 'rail-chip', onclick: () => sayPill(key, fr) },
      `${emoji} ${clinicT(key, state.lang)}`);
    const rail = state.parent ? null : h('div', { class: 'talk-rail', 'aria-label': 'Mots rapides, toujours visibles' },
      h('div', { class: 'rail-help' },
        railChip('⏳', 'quickWait', 'Attends, je prépare ma phrase !'),
        railChip('😄', 'quickJoke', 'C’est une blague !'),
        railChip('🙈', 'quickOups', 'Oups, je me suis trompé !')),
      h('div', { class: 'rail-cards' }, quickCards.map((card) => tappable(card, { small: true, className: 'quick-card' }))));
    // v10.15 (pépite 23) : questions de l'adulte — un toucher filtre la catégorie des réponses.
    const askRow = h('div', { class: 'ask-pills', 'aria-label': 'Questions' },
      ASK_PILLS.map(([emoji, key, fr, cat]) => h('button', { type: 'button', class: `ask-pill${state.cat === cat ? ' active' : ''}`, onclick: () => { sayPill(key, fr); state.cat = cat; renderView(); } },
        `${emoji} ${clinicT(key, state.lang)}`)));
    // v10.15 (pépite 17) : recherche parent — l'onglet puis la carte clignotent (chemin lumineux).
    const searchNote = h('p', { class: 'note search-note', hidden: true });
    const searchInput = h('input', { type: 'search', class: 'clinic-search-input', placeholder: clinicT('searchPlaceholder', state.lang), 'aria-label': clinicT('search', state.lang) });
    const doSearch = () => {
      const msg = runSearch(searchInput.value);
      if (msg) { searchNote.hidden = false; searchNote.textContent = msg; }
    };
    searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSearch(); });
    const searchBox = !state.modeling ? h('div', { class: 'clinic-search' }, h('div', { class: 'row' }, searchInput, btn(clinicT('search', state.lang), doSearch, 'ghost tiny')), searchNote) : null;
    const exploring = exploreActive();
    const exploreBtn = state.parent ? h('button', { type: 'button', class: `btn ghost tiny explore-toggle${exploring ? ' on' : ''}`, onclick: toggleExplore },
      exploring ? `⏹ ${clinicT('exploreOn', state.lang)}` : `👁️ ${clinicT('explore', state.lang)}`) : null;
    const exploreNote = exploring ? h('p', { class: 'note explore-note' }, clinicT('exploreOn', state.lang)) : null;
    // v9.12 : Nour accompagne l'espace Parler (masquable par le parent). v10.19 : il laisse la place dès que la phrase commence.
    const friend = state.parent ? null : friendCompanionBanner('talk', { lang: state.lang });
    // Grandes tuiles de catégories : emoji + mot, jamais une petite pastille illisible.
    const tabs = h('nav', { class: 'tabs talk-cats', 'aria-label': 'Catégories' }, allCategories.map((category) => {
      const tab = h('button', {
        type: 'button',
        class: `tab talk-cat${category.id === state.cat ? ' active' : ''}`,
        'aria-current': category.id === state.cat ? 'true' : null,
        onclick: () => { state.cat = category.id; renderView(); requestAnimationFrame(() => document.querySelector('.talk-board-head')?.scrollIntoView({ block: 'nearest' })); },
      },
      h('span', { class: 'talk-cat-emoji', 'aria-hidden': 'true' }, category.emoji || CATEGORY_EMOJI[category.id] || '💬'),
      h('span', { class: 'talk-cat-name' }, categoryName(category, state.lang)));
      tab.dataset.cat = category.id;
      tab.style.setProperty('--cat', category.color);
      tab.style.setProperty('--cat-soft', category.colorSoft || '#8A8175');
      return tab;
    }));
    // v10.33 (pages par lieu) : un onglet de plus, à la fin des dossiers. Il ne change pas les cartes de base.
    if (!state.parent) {
      const placeTab = h('button', { type: 'button', class: `tab talk-cat place-tab${state.place ? ' active' : ''}`, 'aria-current': state.place ? 'true' : null,
        onclick: () => { state.place = state.place ? null : 'pick'; renderView(); } },
      h('span', { class: 'talk-cat-emoji', 'aria-hidden': 'true' }, '📍'), h('span', { class: 'talk-cat-name' }, 'Lieux'));
      placeTab.style.setProperty('--cat', '#5E60CE');
      placeTab.style.setProperty('--cat-soft', '#74B4AE');
      tabs.append(placeTab);
    }
    const activeCategory = allCategories.find((c) => c.id === state.cat) || allCategories[0];
    const boardCards = sortedCards(state.cat);
    const boardHead = h('div', { class: 'talk-board-head' },
      h('span', { class: 'talk-board-emoji', 'aria-hidden': 'true' }, activeCategory.emoji || CATEGORY_EMOJI[state.cat] || '💬'),
      h('h2', { class: 'talk-board-title' }, categoryName(activeCategory, state.lang)),
      h('span', { class: 'talk-board-count' }, formatNumber(boardCards.filter(visibleFor).length, state.lang)));
    const grid = h('div', { class: `grid${exploring ? ' exploring' : ''}`, style: { '--cols': state.cols, '--cat-board': activeCategory.color, '--cat-soft': activeCategory.colorSoft || '#8A8175' } });
    grid.addEventListener('keydown', (event) => {
      const key = event.key;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return;
      const current = event.target.closest?.('button.card');
      if (!current || !grid.contains(current)) return;
      const target = arrowTarget(grid, current, key, getComputedStyle(grid).direction === 'rtl');
      if (!target) return;
      event.preventDefault();
      target.focus();
    });
    const placeView = !state.parent && state.place ? placeBoardView(grid, tappable) : null;
    for (const card of placeView ? [] : boardCards) {
      const el = tappable(card);
      // Lot 7 (L7-04) : le mot de la semaine garde un contour doux pendant « Je montre ».
      if (state.modeling && state.wordLit === card.id) el.classList.add('wow-lit');
      el.style.gridRow = String(card.gridRow);
      el.style.gridColumn = String(card.gridCol);
      const revealHidden = exploring
        && card.hidden
        && cardPassesReviewFilter(card, { onlyReviewed: state.onlyReviewed });
      if (!visibleFor(card) && !revealHidden) {
        el.style.visibility = 'hidden';
        el.setAttribute('aria-hidden', 'true');
        el.tabIndex = -1;
      }
      const hint = !state.parent && visibleFor(card) ? tenseHintFor(card) : '';
      if (hint) el.append(h('span', { class: 'card-tense', 'aria-hidden': 'true' }, hint));
      grid.append(el);
    }
    if (state.parent) {
      const slot = nextFreeSlot(state.cards, state.cat, state.cols);
      const add = h('button', { type: 'button', class: 'card add', onclick: () => editCard(null) }, h('span', { class: 'emoji' }, '＋'), h('span', { class: 'label' }, 'Ajouter'));
      add.style.gridRow = String(slot.gridRow);
      add.style.gridColumn = String(slot.gridCol);
      grid.append(add);
    }
    // Lot F (v10.76) : jamais une grille vide devant l'enfant (maquette X04). Un adulte peut
    // ajouter des cartes ou en recevoir d'une autre famille, sans rouge ni alerte.
    if (!state.parent && !placeView && !boardCards.some(visibleFor)) {
      grid.append(h('div', { class: 'grid-empty', role: 'status' },
        h('span', { class: 'grid-empty-emoji', 'aria-hidden': 'true' }, '🧺'),
        h('p', { class: 'grid-empty-title' }, 'Pas encore d’images ici'),
        h('p', { class: 'note' }, 'Un adulte peut ajouter des cartes depuis le mode parent, ou en recevoir d’une autre famille.')));
    }
    const personalise = state.parent && ['emotions', 'personnes'].includes(state.cat)
      ? h('button', { type: 'button', class: 'btn primary wide photo-cta', onclick: () => { state.space = 'emotions'; renderSpaces(); nav.openGallery(); } },
        state.cat === 'emotions' ? `📸 Personnaliser les émotions avec les vraies photos d’${firstName()}, de sa sœur, de Papa et Maman` : '📸 Mettre les vraies photos de la famille')
      : null;
    // Lot 6 (L6-01) : impression de la catégorie affichée, aux places de la taille active (L6-02).
    const printGridControl = () => {
      const secondToggle = h('input', { type: 'checkbox', id: 'print-second-lang', checked: Boolean(state.twin) });
      const secondLabel = h('label', { class: 'pb-hint print-second-lang', hidden: !state.twin }, secondToggle, ' 2e langue en petit dessous');
      const button = btn('🖨️ Imprimer la grille', () => {
        const secondLang = secondToggle.checked && state.twin ? twinOf(state.twin, state.lang) : null;
        printCategoryGrid({
          cards: boardCards.filter(visibleFor),
          cols: state.cols,
          categoryLabel: categoryName(activeCategory, state.lang),
          dateLabel: new Date().toLocaleDateString('fr-FR'),
          lang: state.lang,
          secondLang,
          rtl: Boolean(langInfo(state.lang).rtl),
          secondRtl: Boolean(secondLang && langInfo(secondLang).rtl),
          word: (card, code) => label(card, code),
          renderVisual: (card) => cardVisual(card),
          grammarColor: (card) => (GRAMMAR[card.gram] || GRAMMAR.noun).color,
        });
      }, 'ghost');
      button.id = 'print-grid-btn';
      return h('div', { class: 'print-grid-box' }, button, secondLabel);
    };
    // Tous les réglages adultes sont repliés derrière un seul bouton, pour laisser la place aux mots.
    // Lot I (I2) : une ligne discrète, sans emoji, sous les images.
    const adultTools = h('details', { class: 'talk-adult', open: state.parent || state.modeling ? true : null },
      h('summary', {}, 'Options adultes'),
      // v10.35 (pépite « Boussole pour l'aidant ») : un conseil par jour, sans lire les phrases de l'enfant.
      h('p', { class: 'caregiver-tip' }, h('strong', {}, '💡 Conseil du jour : '), tipOfDay(new Date(), { hasPlaceBoards: state.placeBoards.length > 0, hasScenes: state.scenes.length > 0 })),
      modelToggle, modelLine,
      askRow,
      searchBox, exploreBtn, exploreNote,
      personalise,
      talkModeBox(),
      textToPictoBox(),
      state.parent ? placeEditorBox() : null,
      state.parent ? sceneEditorBox() : null,
      state.parent ? videoEditorBox() : null,
      state.parent ? printGridControl() : null,
      state.parent ? btn('🖨️ Imprimer / PDF le tableau CAA', printAacBoard, 'ghost') : null,
      state.parent ? keyringBox() : null,
      state.parent ? twinBox() : null,
      state.parent ? touchSettingsBox() : null, state.parent ? motorPlanBox() : null, state.parent ? legend() : null);
    // Lot I (E02) : un titre simple, puis les catégories, puis les images.
    // E03 : le sous-titre est mis à jour à chaque mot posé par strip-controller (id talk-sub).
    const talkHead = h('div', { class: 'talk-head' },
      h('h1', { class: 'talk-title' }, state.parent ? `${ui('talk', state.lang) || 'Parler'} · grille` : (ui('talk', state.lang) || 'Parler')),
      h('p', { class: 'talk-sub', id: 'talk-sub' }, state.parent ? 'Mode adulte — les cartes se modifient' : 'Touche une image, puis écoute ta phrase'));
    // Lot I (E03) : la phrase en cours s’affiche en grand. Le contenu est rempli par
    // strip-controller à chaque changement de la bande, donc il suit le toucher d’une carte.
    const phrasePanel = h('section', { class: 'talk-phrase', id: 'talk-phrase', 'aria-label': 'Ta phrase', hidden: true });
    const view = h('div', { class: `talk${state.modeling ? ' modeling' : ''}${noPhrase ? '' : ' has-phrase'}${rail ? ' has-rail' : ''}` },
      talkHead, phrasePanel, friend, starterRow, placeView || tabs, boardHead, suggest, grid, adultTools, rail);
    // Lot 1, L1-06 : les voix des cartes visibles partent en pré-chargement, jamais pendant le rendu.
    // Les mp3 livrés n'existent qu'en français et en darija ; les autres langues passent par la voix du téléphone.
    const visibleCards = [...starterCards, ...quickCards, ...(placeView ? [] : boardCards.filter(visibleFor))];
    const useDefaultMp3 = state.lang === 'fr' || state.lang === 'dr';
    preloadVisibleVoices(visibleCards, state.lang, { getDefaultUrl: useDefaultMp3 ? defaultVoiceUrl : null });
    const ms = scanSpeed();
    if (!state.parent && ms > 0) {
      const targets = [...grid.querySelectorAll('.card')].filter((el) => el.style.visibility !== 'hidden');
      if (targets.length) {
        let idx = 0;
        targets[0].classList.add('scan-active');
        scanTimer = setInterval(() => {
          if (!grid.isConnected) { stopScan(); return; }
          targets[idx].classList.remove('scan-active');
          idx = (idx + 1) % targets.length;
          targets[idx].classList.add('scan-active');
        }, ms);
        view.addEventListener('click', (e) => {
          // v10.4 : un onglet, un mot rapide ou une suggestion se touchent normalement pendant le balayage.
          if (e.target.closest('.model-toggle, .tab, .tabs, .suggest-row, .friend-banner, .quick-pills, .ask-pills, .talk-rail, .talk-adult, .clinic-search, .explore-toggle')) return;
          const activeEl = targets[idx];
          if (activeEl && e.target.closest('.card') !== activeEl) {
            e.preventDefault();
            e.stopPropagation();
            activeEl.click();
          }
        }, { capture: true });
      }
    }
    queueMicrotask(() => {
      renderSuggestions();
      renderModel();
      // E03 : la vue vient d’être posée ; on remplit la phrase en cours si elle existe déjà.
      app.renderTalkPhrase?.();
      refreshTenseHints();
      document.querySelector('.talk-cat.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
    return view;
  }

  const CATEGORY_EMOJI = {
    base: '⭐', manger: '🍽️', boire: '🥤', jouer: '🧸', actions: '🏃',
    personnes: '👨‍👩‍👧', besoins: '🆘', emotions: '😊', decrire: '🎨', lieux: '📍',
  };

  const legend = () => h('div', { class: 'legend' }, Object.values(GRAMMAR).map((g) => h('span', {}, h('i', { style: { '--gram-soft': g.colorSoft || '#8A8175', background: g.color } }), g.label)));

  async function saveCards(changed) {
    // v10.10 : chaque carte modifiée porte sa date. La synchro ne remplace plus une
    // modification locale par un paquet distant plus ancien.
    const now = Date.now();
    const stamped = changed.map((c) => ({ ...c, updatedAt: now }));
    await db.putCards(stamped);
    const ids = new Set(stamped.map((c) => c.id));
    state.cards = [...state.cards.filter((c) => !ids.has(c.id)), ...stamped];
    await saveLayoutFingerprint(state.cards); // Lot 2 (L2-10) : action adulte → nouvelle empreinte
  }

  async function editCard(card) {
    // L'éditeur montre la photo partagée de la carte (visual_overrides) si elle existe.
    const key = card ? visualKeyOf(card) : null;
    const shared = key ? await db.getVisualOverride(key) : null;
    const before = card ? ((shared && shared.blob) || card.photo || null) : null;
    // Lot C (v10.73) : copie de la carte réellement enregistrée, pour une annulation fidèle.
    const original = card ? { ...card } : null;
    // v10.69 : le module éditeur arrive au moment où l'adulte ouvre l'éditeur, pas au démarrage.
    const { openEditor } = await import('../editor.js');
    openEditor(card ? { ...card, photo: before } : null, {
      defaultCat: state.cat,
      amazighLang: isAmazighLang(state.lang) ? state.lang : null, // v10.7 : ligne « voix amazighe » dans l'éditeur
      lang: state.lang, // v10.21 (Lot 1) : l'éditeur propose la voix dans la langue active, sans repasser par le français
      cols: state.cols, // Lot 2 (L2-07) : confirmation 2 touchers seulement pour un vrai déplacement de la taille active
      onSave: async (saved, { slot, catChanged }) => {
        let cards = state.cards.filter((c) => c.id !== saved.id);
        let placed = saved;
        if (!saved.gridRow || catChanged) placed = { ...saved, ...nextFreeSlot(cards, saved.cat, state.cols) };
        cards = [...cards, placed];
        if (slot && slot.col <= state.cols) cards = moveCard(cards, placed.id, slot.row, slot.col, state.cols);
        const changed = cards.filter((c) => c !== state.cards.find((old) => old.id === c.id));
        await saveCards(changed);
        // La photo de la carte vaut partout : repas en famille, studio des émotions, exercices.
        if (saved.photo && saved.photo !== before) await setVisual(visualKeyOf(saved), saved.photo, { source: 'editor', label: saved.fr });
        if (!saved.photo && before) await clearVisual(visualKeyOf(saved));
        state.strip = state.strip.map((item) => (item.card.id === saved.id ? { ...item, card: state.cards.find((c) => c.id === saved.id) } : item));
        renderAll();
      },
      onDelete: async (id) => {
        await db.deleteCard(id);
        const cached = photoUrls.get(id); // v10.5 (C10) : libère l'image gardée en mémoire
        if (cached) { URL.revokeObjectURL(cached.url); photoUrls.delete(id); }
        state.cards = state.cards.filter((c) => c.id !== id);
        state.strip = state.strip.filter((item) => item.card.id !== id);
        await saveLayoutFingerprint(state.cards); // Lot 2 (L2-10) : action adulte → nouvelle empreinte
        renderAll();
      },
      // Lot C (v10.73) : « Annuler » remet la carte supprimée, à la place déjà enregistrée.
      onRestore: async (restored) => {
        const card = { ...(original || restored), updatedAt: Date.now() };
        await db.putCards([card]);
        state.cards = [...state.cards.filter((c) => c.id !== card.id), card];
        await saveLayoutFingerprint(state.cards);
        renderAll();
      },
    });
  }

  // ---------- Les 5 espaces ----------
  // Lot I (v10.79) : la barre du bas utilise les icônes au trait des images de référence
  // (Lucide, modules/ui-icons.js). Le nom de l'icône voyage avec l'espace ; l'emoji reste
  // dans la liste pour les anciens appels, mais n'est plus affiché.
  const SPACES = [
    ['home', '🏠', 'Accueil', 'home'], ['talk', '🗣️', 'Parler', 'chat'], ['session', '🎮', 'Jeux', 'gamepad'],
    ['routines', '📅', 'Ma journée', 'calendar'], ['emotions', '😊', 'Émotions', 'smile'], ['progress', '📊', 'Progrès', 'chart'],
  ];

  function renderSpaces() {
    // Lot 8 (L8-02) : en mode étude, la barre ne garde que Parler, Ma journée et Émotions (et les passages).
    // Lot I (E01/E16) : icône au trait, nom dessous, petit cadenas au trait sur Progrès.
    $('#spaces').replaceChildren(...SPACES.filter(([id]) => spaceVisibleInStudy(id)).map(([id, emoji, text, icon]) => {
      const button = h('button', {
        type: 'button', class: `space-btn${state.space === id ? ' active' : ''}`, 'aria-current': state.space === id ? 'page' : null,
        'aria-label': ui(id, state.lang) || text, title: ui(id, state.lang) || text,
        onclick: () => openSpace(id),
      }, h('span', { class: 'space-icon', 'aria-hidden': 'true' }, appIcon(icon)), h('span', { class: 'space-text' }, ui(id, state.lang) || text), id === 'progress' && !state.parent ? h('span', { class: 'mini-lock', 'aria-hidden': 'true' }, appIcon('lock')) : null);
      button.dataset.space = id;
      return button;
    }));
  }

  function openSpace(id) {
    stopScan();
    hideEchoCue();
    state.space = id;
    renderSpaces();
    renderView();
  }

  // ---------- Lot 7 : Mot de la semaine (L7-03 à L7-09) ----------
  // Toute erreur attrapée va au journal local, sans donnée personnelle (AGENTS §4).
  const wowDiagnostic = (detail) => { try { logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'word-of-week', sev: 'warn' }); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_journal_indisponible', { module: 'modules/views.js', sev: 'warn' }); } };
  const wordCardFor = (sheet) => state.cards.find((c) => c.id === sheet.wordId || c.wordId === sheet.wordId) || null;

  function openQuestions() {
    nav.openScreen(() => questionsScreen(), homeScreen);
  }

  // L7-04 : active « Je montre » et éclaire la case du mot sans clignoter.
  function showWordOfWeek(sheet) {
    const card = wordCardFor(sheet);
    state.modeling = true;
    state.model = [];
    state.wordLit = card ? card.id : null;
    state.place = null;
    if (card) state.cat = card.cat;
    openSpace('talk');
    if (!card) return;
    requestAnimationFrame(() => {
      const el = document.querySelector(`.card[data-card-id="${CSS.escape(card.id)}"]`);
      if (!el) return;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  // L7-02 : ce réglage vaut pour les fiches et pour la page « Vos questions ».
  const unreviewedToggle = (checked, onChange) => {
    const box = h('input', { type: 'checkbox', checked });
    box.onchange = () => onChange(box.checked);
    return h('label', { class: 'check wow-unreviewed' }, box, ' Afficher les contenus non relus');
  };

  async function fillWeekCounter(node, wordId) {
    try {
      await flushUtteranceLogs();
      const entries = await db.getAllUtteranceLogs();
      if (node.isConnected) node.textContent = weekSummary(countWeek(entries, wordId, weekBounds()));
    } catch {
      wowDiagnostic('word_of_week_counter_failed');
      if (node.isConnected) node.textContent = 'Compteur indisponible pour le moment.';
    }
  }

  function weekVideoBox() {
    const status = h('p', { class: 'note', role: 'status' });
    const file = h('input', { type: 'file', accept: 'video/*', capture: 'environment', 'aria-label': 'Filmer 5 minutes de jeu' });
    const play = btn('▶️ Lire la vidéo', null, 'ghost tiny');
    const del = btn('🗑️ Supprimer', null, 'ghost tiny');
    let armedUntil = 0;
    let playingUrl = null;
    const refresh = async () => {
      const saved = await db.getSetting(WEEK_VIDEO_KEY).catch(() => null);
      const has = Boolean(saved && saved.blob);
      play.hidden = !has;
      del.hidden = !has;
    };
    play.onclick = async () => {
      const saved = await db.getSetting(WEEK_VIDEO_KEY).catch(() => null);
      if (!saved?.blob) return;
      if (playingUrl) URL.revokeObjectURL(playingUrl);
      playingUrl = URL.createObjectURL(saved.blob);
      const video = h('video', { src: playingUrl, controls: true, autoplay: true, playsinline: true });
      const closeVideo = () => {
        overlay.remove();
        if (playingUrl) { URL.revokeObjectURL(playingUrl); playingUrl = null; }
      };
      const close = h('button', { type: 'button', class: 'btn primary video-close-btn', 'aria-label': 'Fermer la vidéo', onclick: closeVideo }, '✕ Fermer');
      const overlay = h('div', { class: 'video-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Vidéo de jeu', onclick: closeVideo }, video, close);
      video.onended = closeVideo;
      video.onerror = closeVideo;
      document.body.append(overlay);
      close.focus();
    };
    del.onclick = async () => {
      if (Date.now() > armedUntil) {
        armedUntil = Date.now() + 5000;
        del.textContent = 'Confirmer';
        setTimeout(() => { del.textContent = '🗑️ Supprimer'; }, 5000);
        return;
      }
      armedUntil = 0;
      del.textContent = '🗑️ Supprimer';
      try { await db.setSetting(WEEK_VIDEO_KEY, null); status.textContent = 'Vidéo supprimée.'; } catch { status.textContent = 'Vidéo non supprimée.'; }
      await refresh();
    };
    const save = async () => {
      const video = file.files && file.files[0];
      const problem = videoProblemForWeek(video);
      if (problem) { status.textContent = problem; return; }
      status.textContent = 'Enregistrement…';
      try {
        await db.setSetting(WEEK_VIDEO_KEY, { blob: video, at: Date.now() });
        status.textContent = 'Vidéo gardée dans ce téléphone. Jamais envoyée, jamais dans la sauvegarde.';
        await refresh();
      } catch {
        wowDiagnostic('word_of_week_video_failed');
        status.textContent = 'La vidéo n’a pas pu être gardée (place du téléphone ?).';
      }
    };
    void refresh();
    return h('details', { class: 'wow-video' },
      h('summary', {}, '🎥 Filmer 5 minutes de jeu'),
      h('p', { class: 'note' }, 'La vidéo reste dans ce téléphone, pour la montrer à l’orthophoniste pendant la séance. Jamais envoyée, jamais dans la sauvegarde.'),
      file,
      h('div', { class: 'row wrap' }, btn('Enregistrer la vidéo', save, 'primary tiny'), play, del),
      status);
  }

  function wordOfWeekBox() {
    const body = h('div', { class: 'wow-body stack' }, h('p', { class: 'note' }, 'Chargement du mot de la semaine…'));
    const root = h('section', { class: 'card-box wow-box', id: 'word-of-week' }, h('h3', {}, '⭐ Mot de la semaine'), body);
    let sheets = [];
    let showUnreviewed = false;
    let selected = null;

    const saveSetting = (key, value) => db.setSetting(key, value).catch(() => wowDiagnostic('word_of_week_setting_failed'));

    const paint = () => {
      const visible = visibleSheets(sheets, { showUnreviewed });
      if (!visible.length) {
        body.replaceChildren(
          h('p', { class: 'note' }, sheets.length
            ? 'Cette fiche d’exemple attend la relecture d’un orthophoniste. Elle reste cachée par défaut.'
            : 'Aucun mot de la semaine n’est disponible dans ce téléphone.'),
          unreviewedToggle(showUnreviewed, (checked) => { showUnreviewed = checked; void saveSetting(SHOW_UNREVIEWED_KEY, checked); paint(); }));
        return;
      }
      selected = pickSheet(visible, selected?.wordId);
      const sheet = selected;
      const card = wordCardFor(sheet);
      const counter = h('p', { class: 'note wow-counter', role: 'status' }, 'Compteur de la semaine…');
      const choose = h('select', { id: 'wow-word-choice', 'aria-label': 'Choisir le mot de la semaine', onchange: () => { void selectSheet(choose.value); } },
        visible.map((item) => h('option', { value: item.wordId, selected: item.wordId === sheet.wordId }, item.titre)));
      body.replaceChildren(
        h('div', { class: 'wow-head' },
          card ? h('div', { class: 'wow-visual' }, cardVisual(card)) : null,
          h('div', { class: 'wow-text' },
            h('strong', { class: 'wow-word' }, sheet.titre),
            h('p', {}, sheet.pourquoi),
            sheet.relecteur ? null : h('span', { class: 'wow-pending' }, 'En attente de relecture'))),
        h('ul', { class: 'wow-games' }, sheet.jeux.map((jeu) => h('li', {}, jeu))),
        h('details', { class: 'wow-phrases' }, h('summary', {}, 'Phrases à montrer'),
          h('ul', {}, sheet.phrasesModele.map((phrase) => h('li', {}, phrase)))),
        h('div', { class: 'row wrap' },
          btn('👀 Je montre ce mot', () => showWordOfWeek(sheet), 'primary'),
          btn('⏭️ Mot suivant', () => { void selectSheet(nextSheet(visible, sheet.wordId)?.wordId); }, 'ghost tiny')),
        h('div', { class: 'row wrap wow-choose' }, h('label', { class: 'note', for: 'wow-word-choice' }, 'Choisir :'), choose),
        counter,
        unreviewedToggle(showUnreviewed, (checked) => { showUnreviewed = checked; void saveSetting(SHOW_UNREVIEWED_KEY, checked); paint(); }),
        h('div', { class: 'row wrap' }, btn('❓ Vos questions', openQuestions, 'ghost tiny')),
        weekVideoBox());
      void fillWeekCounter(counter, sheet.wordId);
    };

    const selectSheet = async (wordId) => {
      const visible = visibleSheets(sheets, { showUnreviewed });
      selected = pickSheet(visible, wordId);
      if (!selected) return;
      await saveSetting(WORD_OF_WEEK_KEY, selected.wordId);
      paint();
    };

    (async () => {
      let raw = null;
      try {
        const response = await fetchWithTimeout(CONTENT_URL, { cache: 'no-cache' });
        if (response.ok) raw = await response.json();
      } catch {
        wowDiagnostic('word_of_week_content_failed');
      }
      sheets = parseContent(raw);
      showUnreviewed = (await db.getSetting(SHOW_UNREVIEWED_KEY).catch(() => false)) === true;
      selected = pickSheet(visibleSheets(sheets, { showUnreviewed }), await db.getSetting(WORD_OF_WEEK_KEY).catch(() => null));
      if (root.isConnected) paint();
    })();
    return root;
  }

  // LClin-15 : une source scientifique est cliquable quand un lien PubMed/DOI existe.
  const sourceLine = (item) => (item.sourceUrl
    ? h('p', { class: 'note wow-source' }, 'Source : ',
      h('a', { href: item.sourceUrl, target: '_blank', rel: 'noopener noreferrer' }, item.source),
      item.sourceKind ? ` (${item.sourceKind}).` : '')
    : h('p', { class: 'note wow-source' }, `Source : ${item.source}`));

  function questionsScreen() {
    const list = h('div', { class: 'stack' }, h('p', { class: 'note' }, 'Chargement…'));
    let showUnreviewed = false;
    const toggle = (checked) => unreviewedToggle(checked, (value) => {
      showUnreviewed = value;
      void db.setSetting(SHOW_UNREVIEWED_KEY, value).catch(() => wowDiagnostic('word_of_week_setting_failed'));
      paint();
    });
    const paint = () => {
      list.replaceChildren(...(showUnreviewed
        ? [
          ...QUESTIONS.map((item) => h('article', { class: 'card-box wow-q' },
            h('h3', {}, item.question),
            h('p', {}, item.answer),
            sourceLine(item),
            h('span', { class: 'wow-pending' }, 'En attente de relecture'))),
          toggle(true),
        ]
        : [
          h('p', { class: 'note' }, 'Ces réponses attendent la relecture d’un orthophoniste. Elles restent cachées par défaut.'),
          toggle(false),
        ]));
    };
    (async () => {
      showUnreviewed = (await db.getSetting(SHOW_UNREVIEWED_KEY).catch(() => false)) === true;
      if (list.isConnected) paint();
    })();
    return h('div', { class: 'screen wow-questions' },
      h('div', { class: 'screen-head' },
        h('div', { class: 'nav-btns' }, btn('← Retour', () => nav.back(), 'back-btn')),
        h('h2', {}, '❓ Vos questions'),
        h('p', { class: 'note' }, 'Quatre réponses courtes, chacune avec sa source.')),
      list);
  }

  // ---------- Écran d'accueil et voix amazighes : déplacés dans views-home.js (Lot 17, LCode-03) ----------
  const homeViews = createHomeViews(app, { openSpace, wordOfWeekBox });
  const { homeScreen, fillAmazighVoiceLine } = homeViews;

  return { exploreActive, renderTalk, editCard, renderSpaces, openSpace, homeScreen, fillAmazighVoiceLine, showEchoCue, saveCards };
}
