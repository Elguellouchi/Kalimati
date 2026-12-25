// Fichier : modules/views.js
// Rôle : vues de l'app — espace Parler, les 5 espaces, accueil. Version : v10.62 (Lot 17), LCode-20.
// Dépendances : modules cœur (aba, languages, grid-layout, voice-packs, error-log…) et app.js à l'appel.
// API exportée : createViews. État : state.* via l'objet app. Journal : LOG_TYPES.JS_RUNTIME. Tests : tools/e2e/.
// Vues : espace Parler, les 5 espaces et l’écran d’accueil
// Code déplacé tel quel depuis app.js (v10.42, Lot 4.1) : aucun comportement ne change.
// Les fonctions encore dans app.js sont lues au moment de l’appel (app.<nom>).
import * as db from '../db.js';
import { GRAMMAR, visualKeyOf, cardAudio } from '../data.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
// editor.js n'est chargé qu'à l'ouverture de l'éditeur (v10.69) : son code n'est pas nécessaire
// au premier écran ; l'import statique retirait 2 modules du chemin de démarrage pour rien.
import { speak, stopSpeaking, unlockAudio, defaultVoiceUrl, loadDefaultVoices } from '../speech.js';
import { scanSpeed, touchSettingsBox } from './aac-plus.js';
import { ofName } from './aba.js';
import { tipOfDay } from './caregiver-tips.js';
import { clinicT } from './clinic-i18n.js';
import { friendCompanionBanner } from './friends.js';
import { cardAt, freeRestoredPlaces, moveCard, nextFreeSlot } from './grid-layout.js';
import { formatNumber } from './intl-format.js';
import { categoryName, htmlDirFor, isAmazighLang, isExtraLang, ui } from './languages.js';
import { allCategories, cardPassesReviewFilter } from './lexique-rules.js';
import { appIcon } from './ui-icons.js';
import { createHomeViews } from './views-home.js';
import { chercherCartes } from './talk-modes.js';
import { texteParler } from './parler-textes.js';
import { arabicText } from './ecran-arabe.js';
import { imprimerFeuille } from './impression.js';
import { arrowTarget, bindScanTouch, printAacBoard } from './parler-grille.js';
import { amazighVoiceFor, removeParentAmazighVoicesOfCard } from './voice-packs.js';
import { jumeauAffiche, twinOf } from './twin-language.js';
import { buildPrintArea, planPrintSheets } from './print-grid.js';
import { grammarTabs, passesGrammar } from './grammar-tabs.js';
import { createWordWeekScreen } from './word-week-screen.js';
import { btn, h, svgNode } from './util.js';
import { FALLBACK_BANNER_TEXT, FALLBACK_NOTE_TEXT, fallbackNoticeElement, isFallbackMode } from './db-fallback.js';
import { installerMissingVisual } from './missing-visual.js';
import { clearVisual, hasPhoto, setVisual } from './visuals.js';
import { preloadVisibleVoices, preloadCategoryVoices, preloadGridIdle, cancelIdlePreload, NEXT_IDLE_PRIME_MAX } from './voice-preload.js';
import { spaceVisibleInStudy } from './study-mode.js';
import { installProfileJourney } from './profile-journey.js'; // Lot U : démarrage et accueil par profil
import { installNativeBridge } from './native-bridge.js'; // Lot V : exports de fichiers dans l'appli iOS / Android

export function createViews(app) { installerMissingVisual();
  installProfileJourney(app); // Lot U : app.profileProRow, app.profileHomeStrip, app.profileLine
  installNativeBridge(); // Lot V : sans effet dans un navigateur
  const $ = (...args) => app.$(...args);
  const CORE_CAT = app.CORE_CAT;
  const cardVisual = (...args) => app.cardVisual(...args);
  const keyringBox = (...args) => app.keyringBox(...args);
  const label = (...args) => app.label(...args);
  const motorPlanBox = (...args) => app.motorPlanBox(...args);
  const nav = app.nav;
  const photoUrls = app.photoUrls;
  const placeBoardView = (...args) => app.placeBoardView(...args);
  const placeEditorBox = (...args) => app.placeEditorBox(...args);
  const refreshTenseHints = (...args) => app.refreshTenseHints(...args);
  const renderAll = (...args) => app.renderAll(...args);
  const renderModel = (...args) => app.renderModel(...args);
  const renderSuggestions = (...args) => app.renderSuggestions(...args);
  const renderView = (...args) => app.renderView(...args);
  const saveLayoutFingerprint = (...args) => app.saveLayoutFingerprint(...args);
  const sceneEditorBox = (...args) => app.sceneEditorBox(...args);
  const state = app.state;
  const noter = (code, error, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/views.js', sev });
  const talkModeBox = (...args) => app.talkModeBox(...args);
  const tappableCard = (...args) => app.tappableCard(...args);
  const tenseHintFor = (...args) => app.tenseHintFor(...args);
  const textToPictoBox = (...args) => app.textToPictoBox(...args);
  const twinBox = (...args) => app.twinBox(...args);
  const videoEditorBox = (...args) => app.videoEditorBox(...args);
  // ---------- Espace Parler ----------
  const sortedCards = (cat) => state.cards.filter((c) => c.cat === cat).sort((a, b) => (a.gridRow - b.gridRow) || (a.gridCol - b.gridCol) || (a.order - b.order));
  const childSees = (card) => cardPassesReviewFilter(card, { parent: false, onlyReviewed: state.onlyReviewed });
  const visibleFor = (card) => state.parent || childSees(card);
  // Maquette E04 : filtre par famille de mots en mode adulte. Il masque sans déplacer les cartes.
  let grammarFilter = 'all';
  // Lot AL (A08-23, A19-27) : ouvrir un dossier referme la famille de mots, le lieu et la recherche par besoin qui le
  // cachaient. Avant, une carte trouvée ou une question de l'adulte changeait le dossier sans que rien ne bouge.
  function resetTalkFilters() { grammarFilter = 'all'; state.place = null; state.intent = null; }
  function goToCategory(cat) { state.cat = cat; resetTalkFilters(); renderView(); }
  // Lot AL (A08-24) : le mot cherché et la réponse restent écrits quand l'écran est redessiné.
  let lastSearch = { q: '', msg: '' };
  // Lot K bis (KB2) : une seule campagne de préchargement au repos par catégorie affichée.
  let idleScanKey = '';
  // La première touche de clavier de l'adulte arrête le travail de fond (appui long du
  // cadenas) ; l'écran Parler relancera sa campagne à son prochain affichage.
  let idleKeyWired = false;
  let voicesAwaited = false;
  function stopIdleOnKey() {
    idleKeyWired = false;
    window.removeEventListener('keydown', stopIdleOnKey, true);
    cancelIdleVoicePreload();
  }
  // Lot K bis (KB2) : dès que l'écran Parler est affiché (et tout de suite au démarrage,
  // pendant que l'enfant regarde l'accueil), on prépare la catégorie affichée, puis le premier
  // écran de chaque autre catégorie, une catégorie après l'autre, sans bloquer l'enfant.
  // Une catégorie jamais ouverte est le cas lent : elle reçoit ses lecteurs avant les autres.
  function startIdleVoiceScan() {
    const scanKey = `${state.lang}|${state.cat}`;
    if (scanKey === idleScanKey) return;
    const useMp3 = state.lang === 'fr' || state.lang === 'dr';
    const options = { getDefaultUrl: useMp3 ? defaultVoiceUrl : null };
    idleScanKey = scanKey;
    // La catégorie affichée est déjà préparée par le préchargement de la page visible.
    // Les catégories qui la suivent passent devant : c'est l'onglet voisin que l'enfant
    // touche le plus souvent ensuite.
    const order = allCategories.map((category) => category.id);
    const current = order.indexOf(state.cat);
    const ids = current >= 0
      ? [...order.slice(current + 1), ...order.slice(0, current)]
      : order.slice();
    // La première catégorie préparée (l'onglet voisin) reçoit deux rangées de lecteurs ;
    // les autres une seule, pour que toutes soient prêtes pendant le repos.
    const prepared = preloadGridIdle(ids,
      (id) => sortedCards(id).filter(visibleFor), state.lang, {
        ...options,
        primeMaxFor: (id) => (id === ids[0] ? NEXT_IDLE_PRIME_MAX : undefined),
      });
    // Lot AL (A08-58) : à la première ouverture, la liste des voix peut arriver après nous. Rien n'a été préparé :
    // on recommence une fois quand elle est là (avant, il fallait changer de dossier).
    if (!prepared && useMp3 && !voicesAwaited) {
      voicesAwaited = true;
      void loadDefaultVoices().then(() => {
        if (idleScanKey !== scanKey) return;
        idleScanKey = '';
        startIdleVoiceScan();
      });
    }
    if (!idleKeyWired) {
      idleKeyWired = true;
      window.addEventListener('keydown', stopIdleOnKey, true);
    }
  }
  const grammarFor = (card) => (state.parent ? passesGrammar(card, grammarFilter) : true);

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
  // Lot AL (A08-54) : seuls le contour de la grille, le bouton et la note changent. Avant, toute la page était
  // redessinée et effaçait ce que le parent était en train d'écrire dans les outils adulte.
  const exploreText = (on) => (on ? `⏹ ${clinicT('exploreOn', state.lang)}` : clinicT('explore', state.lang)); // le texte porte déjà son 👁️
  function paintExplore() {
    const on = exploreActive();
    document.querySelector('.talk .grid')?.classList.toggle('exploring', on);
    const button = document.querySelector('.explore-toggle');
    if (!button) return;
    button.classList.toggle('on', on);
    button.textContent = exploreText(on);
    document.querySelector('.explore-note')?.remove();
    if (on) button.after(h('p', { class: 'note explore-note' }, clinicT('exploreOn', state.lang)));
  }
  function toggleExplore() {
    clearTimeout(exploreTimer); exploreTimer = 0;
    if (exploreActive()) exploreUntil = 0;
    else {
      exploreUntil = Date.now() + EXPLORE_MS;
      exploreTimer = setTimeout(() => { exploreUntil = 0; paintExplore(); }, EXPLORE_MS);
    }
    paintExplore();
  }

  // Chemin lumineux de la recherche : un contour fixe, sans clignotement.
  // v10.70 (lot design A) : le défilement animé respecte le mouvement réduit.
  function flashSearch(card) {
    requestAnimationFrame(() => {
      const reduce = document.documentElement.classList.contains('motion-reduced') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; // A20-22
      const tab = document.querySelector(`.tab[data-cat="${card.cat}"]`);
      if (tab) { tab.classList.add('search-flash'); tab.scrollIntoView({ block: 'nearest', inline: 'center' }); }
      setTimeout(() => {
        const el = document.querySelector(`.talk .grid .card[data-card-id="${CSS.escape(card.id)}"]`);
        if (el) { el.classList.add('search-flash'); el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); }
        setTimeout(() => document.querySelectorAll('.search-flash').forEach((node) => node.classList.remove('search-flash')), 3200);
      }, 400);
    });
  }
  // Lot AL (A08-25) : l'ordre des réponses est décidé par chercherCartes(). Rend faux si aucune carte ne correspond.
  function runSearch(query) {
    const { cards, intent } = chercherCartes(query, state.cards.filter(visibleFor), (c) => [label(c, state.lang), c.fr, c.dr, c.ar]);
    if (!cards.length) { lastSearch = { q: query, msg: clinicT('searchNotFound', state.lang) }; return false; }
    lastSearch = { q: query, msg: intent ? intentText(cards) : clinicT('searchFound', state.lang, { word: label(cards[0], state.lang) }) };
    // v10.37 (recherche par intention) : « il a soif » montre Eau, Lait, Jus… d'un coup.
    if (intent && !state.parent) {
      state.intent = { title: query.slice(0, 40), cards };
      state.place = 'intent';
      renderView();
    } else {
      goToCategory(cards[0].cat);
      flashSearch(cards[0]);
    }
    return true;
  }
  const intentText = (cards) => `💡 ${cards.map((c) => label(c, state.lang)).join(', ')}`;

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
    // Lot AL (A08-59) : en mode adulte, « Je montre » resté allumé garde son bouton pour l'arrêter.
    const modelToggle = state.parent && !state.modeling ? null : h('button', { type: 'button', class: `btn ghost tiny model-toggle${state.modeling ? ' on' : ''}`,
      onclick: () => { state.modeling = !state.modeling; state.model = []; if (!state.modeling) state.wordLit = null; renderView(); renderSuggestions(); } },
    state.modeling ? '✋ Arrêter « Je montre »' : '🧑‍🏫 Je montre (adulte)');
    const modelLine = state.modeling ? h('div', { class: 'model-line', id: 'model-line' }) : null;
    const suggest = h('div', { class: 'suggest-row', id: 'suggest-row', hidden: true });
    // v10.15 (pépite 29) : deux aides qui parlent sans vider la phrase.
    const sayPill = (key, fr) => {
      unlockAudio(); stopSpeaking();
      const words = state.lang === 'fr' ? fr : clinicT(key, state.lang);
      // Lot AL (A08-52) : aucune voix du téléphone ne lit l'amazigh ; ces textes y sont en français.
      speak(String(words).replace(/^[^\p{L}\p{N}]+/u, ''), { lang: isAmazighLang(state.lang) ? 'fr' : state.lang });
    };
    // v10.23 (pépite 2) : la barre des mots essentiels reste à l'écran en permanence — elle ne vide jamais
    // la phrase en cours. L'enfant peut dire « Non », « Attends » ou « Oups » au milieu d'une phrase.
    // Sur téléphone (600 px au plus), cette barre est cachée (v10.30) : seul « Oups » y reste, dans `oups` (11.07, réponse 60).
    const railChip = (emoji, key, fr) => h('button', { type: 'button', class: 'rail-chip', onclick: () => sayPill(key, fr) },
      `${emoji} ${clinicT(key, state.lang)}`);
    const rail = state.parent ? null : h('div', { class: 'talk-rail', 'aria-label': 'Mots rapides, toujours visibles' },
      h('div', { class: 'rail-help' },
        railChip('⏳', 'quickWait', 'Attends, je prépare ma phrase !'),
        railChip('😄', 'quickJoke', 'C’est une blague !'),
        railChip('🙈', 'quickOups', 'Oups, je me suis trompé !')),
      h('div', { class: 'rail-cards' }, quickCards.map((card) => tappable(card, { small: true, className: 'quick-card' }))));
    // 11.07 (réponse 60) : sur téléphone, « Oups » a sa ligne sous la grille. Aucune carte ne bouge ; ailleurs, la ligne est cachée.
    const oups = state.parent ? null : h('div', { class: 'oups-ligne' }, railChip('🙈', 'quickOups', 'Oups, je me suis trompé !'));
    // v10.15 (pépite 23) : questions de l'adulte — un toucher filtre la catégorie des réponses.
    const askRow = h('div', { class: 'ask-pills', 'aria-label': 'Questions' },
      ASK_PILLS.map(([emoji, key, fr, cat]) => h('button', { type: 'button', class: `ask-pill${state.cat === cat ? ' active' : ''}`, onclick: () => { lastSearch = { q: '', msg: '' }; goToCategory(cat); sayPill(key, fr); } }, // A08-11 : redessiner coupe la voix, la question vient après
        `${emoji} ${clinicT(key, state.lang)}`)));
    // v10.15 (pépite 17) : recherche parent — l'onglet puis la carte clignotent (chemin lumineux).
    const searchNote = h('p', { class: 'note search-note', role: 'status', hidden: !lastSearch.msg }, lastSearch.msg);
    const searchInput = h('input', { type: 'search', class: 'clinic-search-input', placeholder: clinicT('searchPlaceholder', state.lang), 'aria-label': clinicT('search', state.lang) });
    searchInput.value = lastSearch.q;
    const doSearch = () => {
      const q = searchInput.value.trim();
      if (!q || runSearch(q)) return;
      searchNote.hidden = false;
      searchNote.textContent = lastSearch.msg;
    };
    searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSearch(); });
    const searchBox = state.parent || !state.modeling ? h('div', { class: 'clinic-search' }, h('div', { class: 'row' }, searchInput, btn(clinicT('search', state.lang), doSearch, 'ghost tiny')), searchNote) : null;
    const exploring = exploreActive();
    const exploreBtn = state.parent ? h('button', { type: 'button', class: `btn ghost tiny explore-toggle${exploring ? ' on' : ''}`, onclick: toggleExplore }, exploreText(exploring)) : null;
    const exploreNote = exploring ? h('p', { class: 'note explore-note' }, clinicT('exploreOn', state.lang)) : null;
    // v9.12 : Nour accompagne l'espace Parler (masquable par le parent). v10.19 : il laisse la place dès que la phrase commence.
    const friend = state.parent ? null : friendCompanionBanner('talk', { lang: state.lang });
    // Grandes tuiles de catégories : emoji + mot, jamais une petite pastille illisible.
    const tabs = h('nav', { class: 'tabs talk-cats', 'aria-label': 'Catégories' }, allCategories.map((category) => {
      const tab = h('button', {
        type: 'button',
        class: `tab talk-cat${category.id === state.cat ? ' active' : ''}`,
        'aria-current': category.id === state.cat ? 'true' : null,
        onclick: () => { state.cat = category.id; grammarFilter = 'all'; lastSearch = { q: '', msg: '' }; renderView(); requestAnimationFrame(() => document.querySelector('.talk-board-head')?.scrollIntoView({ block: 'nearest' })); },
        // Lot K bis (KB2) : le doigt touche l'onglet ; ses douze premières voix partent aussitôt,
        // avant même que la grille de la catégorie soit affichée.
        onpointerdown: () => {
          const useMp3 = state.lang === 'fr' || state.lang === 'dr';
          preloadCategoryVoices(sortedCards(category.id).filter(visibleFor), state.lang, { getDefaultUrl: useMp3 ? defaultVoiceUrl : null });
        },
      },
      h('span', { class: 'talk-cat-emoji', 'aria-hidden': 'true' }, category.emoji || CATEGORY_EMOJI[category.id] || '💬'),
      h('span', { class: 'talk-cat-name' }, category.id === 'base' && state.lang === 'fr' ? 'Mes mots' : categoryName(category, state.lang)));
      tab.dataset.cat = category.id;
      tab.style.setProperty('--cat', category.color);
      tab.style.setProperty('--cat-soft', category.colorSoft || '#8A8175');
      return tab;
    }));
    // v10.33 (pages par lieu) : un onglet de plus, à la fin des dossiers. Il ne change pas les cartes de base.
    if (!state.parent) {
      const placeTab = h('button', { type: 'button', class: `tab talk-cat place-tab${state.place ? ' active' : ''}`, 'aria-current': state.place ? 'true' : null,
        onclick: () => { state.place = state.place ? null : 'pick'; renderView(); } },
      h('span', { class: 'talk-cat-emoji', 'aria-hidden': 'true' }, '📍'), h('span', { class: 'talk-cat-name' }, isExtraLang(state.lang) ? categoryName({ id: 'lieux', fr: 'Lieux' }, state.lang) : 'Lieux'));
      placeTab.style.setProperty('--cat', '#5E60CE');
      placeTab.style.setProperty('--cat-soft', '#74B4AE');
      tabs.append(placeTab);
    }
    const activeCategory = allCategories.find((c) => c.id === state.cat) || allCategories[0];
    // Maquette E04 : en mode adulte, une famille choisie filtre toutes les cartes du téléphone,
    // pas seulement le dossier ouvert. « Tout » garde le dossier de catégorie habituel.
    const familyView = state.parent && grammarFilter !== 'all';
    const FAMILY_TITLES = { verb: 'Verbes', noun: 'Noms', place: 'Lieux' };
    const boardCards = familyView
      ? state.cards.filter((card) => passesGrammar(card, grammarFilter))
      : sortedCards(state.cat);
    const boardTitle = familyView ? FAMILY_TITLES[grammarFilter] : (activeCategory.id === 'base' && state.lang === 'fr' ? 'Mes mots' : categoryName(activeCategory, state.lang));
    const boardHead = h('div', { class: 'talk-board-head' },
      h('span', { class: 'talk-board-emoji', 'aria-hidden': 'true' }, familyView ? '💬' : (activeCategory.emoji || CATEGORY_EMOJI[state.cat] || '💬')),
      h('h2', { class: 'talk-board-title' }, boardTitle),
      h('span', { class: 'talk-board-count' }, formatNumber(boardCards.filter((card) => visibleFor(card) && grammarFor(card)).length, state.lang)));
    // Lot N2 : la grille est la portée du défilement pour contacteurs (l'anneau passe de carte en carte).
    // Lot O : data-scan-label porte le nom de la catégorie, dit une seule fois à l'entrée de l'écran.
    const grid = h('div', { class: `grid${exploring ? ' exploring' : ''}`, 'data-scan-scope': 'talk', 'data-scan-label': boardTitle, style: { '--cols': state.cols, '--cat-board': activeCategory.color, '--cat-soft': activeCategory.colorSoft || '#8A8175' } });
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
    // Maquette E04 : familles de mots (compteurs réels sur tout le téléphone) au-dessus de la grille.
    const grammarBar = state.parent && !placeView ? grammarTabs({
      cards: state.cards,
      active: grammarFilter,
      lang: state.lang,
      onPick: (id) => { grammarFilter = id; lastSearch = { q: '', msg: '' }; renderView(); },
    }) : null;
    // Lot AL (A06-14) : après la dernière carte montrée, les cartes jamais relues ne laissent plus une longue zone vide.
    // Les places plus haut ne changent pas, et une carte masquée par l'adulte garde toujours la sienne.
    const lastRow = Math.max(0, ...boardCards.filter((card) => card.hidden || visibleFor(card)).map((card) => Number(card.gridRow) || 0));
    // Lot AL (A04-12) : deux cartes enregistrées sur la même case se cachent. Devant l'adulte seulement, celle du
    // dessous est posée dans une case libre pour qu'il puisse la voir et lui choisir une place. Rien n'est écrit.
    const onTop = new Map(boardCards.map((card) => [`${card.gridRow}:${card.gridCol}`, card.id]));
    for (const card of placeView ? [] : boardCards) {
      if (!state.parent && !card.hidden && !visibleFor(card) && Number(card.gridRow) > lastRow) continue;
      const el = tappable(card);
      // Lot 7 (L7-04) : le mot de la semaine garde un contour doux pendant « Je montre ».
      if (state.modeling && state.wordLit === card.id) el.classList.add('wow-lit');
      // La grille d'une famille montre les cartes de plusieurs dossiers : leur place d'origine
      // n'a plus de sens, on laisse la grille les poser à la suite.
      if (!familyView && (!state.parent || onTop.get(`${card.gridRow}:${card.gridCol}`) === card.id)) {
        el.style.gridRow = String(card.gridRow);
        el.style.gridColumn = String(card.gridCol);
      }
      if (!visibleFor(card) || !grammarFor(card)) {
        el.style.visibility = 'hidden';
        el.setAttribute('aria-hidden', 'true');
        el.tabIndex = -1;
      }
      const hint = !state.parent && visibleFor(card) ? tenseHintFor(card) : '';
      if (hint) el.append(h('span', { class: 'card-tense', 'aria-hidden': 'true' }, hint));
      // Maquette E04 : dans la vue adulte, une coche dit « ce mot est relu ».
      // Même règle que la ligne d’état plus bas : statut de relecture du lexique, jamais une estimation.
      if (state.parent && ['relu-clinique', 'relu-langue'].includes(card.lexicon?.status)) {
        el.classList.add('is-reviewed');
        el.append(h('span', { class: 'card-review', 'aria-hidden': 'true' }, '✓'));
      }
      grid.append(el);
    }
    // Maquette X04 : la grille vide est un vrai état d'accueil, avec deux portes adultes.
    // Une famille vide en mode adulte a son propre message, sans panier.
    const noVisibleCards = !placeView && !boardCards.some(visibleFor);
    const noGrammarCards = state.parent && !placeView && familyView
      && !boardCards.some((card) => visibleFor(card) && grammarFor(card));
    if (state.parent && !noVisibleCards) {
      const add = h('button', { type: 'button', class: 'card add', onclick: () => editCard(null) }, h('span', { class: 'emoji' }, '＋'), h('span', { class: 'label' }, 'Ajouter'));
      if (!familyView) {
        const slot = nextFreeSlot(state.cards, state.cat, state.cols);
        add.style.gridRow = String(slot.gridRow);
        add.style.gridColumn = String(slot.gridCol);
      }
      grid.append(add);
    }
    // Lot F (v10.76) : jamais une grille vide devant l'enfant (maquette X04). Un adulte peut
    // ajouter des cartes ou en recevoir d'une autre famille, sans rouge ni alerte.
    if (noVisibleCards) {
      const empty = h('div', { class: 'grid-empty', role: 'status' },
        h('span', { class: 'grid-empty-emoji', 'aria-hidden': 'true' }, '🧺'),
        h('p', { class: 'grid-empty-title' }, texteParler('videTitre', state.lang)),
        h('p', { class: 'note' }, texteParler('videAide', state.lang)));
      if (state.parent) {
        empty.append(
          btn('＋ Ajouter une carte', () => editCard(null), 'primary'),
          btn('Recevoir une grille', () => document.getElementById('qr-receive-btn')?.click(), 'ghost'));
      }
      grid.append(empty);
      if (state.parent) {
        grid.append(h('p', { class: 'grid-empty-note', role: 'note' },
          h('span', { class: 'grid-empty-note-icon', 'aria-hidden': 'true' }, 'ⓘ'),
          ' Le mode enfant n’ouvre jamais l’éditeur : seule la porte parent le permet.'));
      }
    }
    const personalise = state.parent && ['emotions', 'personnes'].includes(state.cat)
      ? h('button', { type: 'button', class: 'btn primary wide photo-cta', onclick: () => { state.space = 'emotions'; renderSpaces(); nav.openGallery(); } },
        state.cat === 'emotions' ? `📸 Personnaliser les émotions avec les vraies photos ${ofName()}, de sa sœur, de Papa et Maman` : '📸 Mettre les vraies photos de la famille')
      : null;
    // Lot 6 (L6-01) : impression de la catégorie affichée, aux places de la taille active (L6-02).
    const printGridControl = () => {
      const secondToggle = h('input', { type: 'checkbox', id: 'print-second-lang', checked: Boolean(state.twin) });
      const secondLabel = h('label', { class: 'pb-hint print-second-lang', hidden: !jumeauAffiche(state.twin, state.lang) }, secondToggle, ' 2e langue en petit dessous');
      // Lot AL (A08-26) : une famille de mots réunit des cartes de plusieurs dossiers, qui ont les mêmes places : elles
      // se suivent sur la feuille, comme à l'écran. Les cartes que l'enfant ne voit pas ne sont pas imprimées.
      const shown = boardCards.filter(childSees);
      const cards = !familyView ? shown : shown.map((card, i) => ({ ...card, positions: { [state.cols]: { row: Math.floor(i / state.cols) + 1, col: (i % state.cols) + 1 } } }));
      const sansPlace = planPrintSheets(cards, state.cols).leftover.length; // Lot AL (A18-33) : dit avant d'imprimer
      const button = btn('🖨️ Imprimer la grille', () => {
        const secondLang = secondToggle.checked ? jumeauAffiche(state.twin, state.lang) : null;
        const area = buildPrintArea({
          cards,
          cols: state.cols,
          categoryLabel: boardTitle,
          dateLabel: new Date().toLocaleDateString('fr-FR'),
          lang: state.lang,
          secondLang,
          rtl: htmlDirFor(state.lang) === 'rtl', // A18-20 : la darija en lettres arabes aussi, mêmes places qu'à l'écran
          secondRtl: Boolean(secondLang) && htmlDirFor(secondLang) === 'rtl',
          word: (card, code) => label(card, code),
          renderVisual: (card) => cardVisual(card),
          grammarColor: (card) => (GRAMMAR[card.gram] || GRAMMAR.noun).color,
        });
        area.setAttribute('aria-hidden', 'true');
        void imprimerFeuille(area, { titre: `Kalimati — ${boardTitle}` });
      }, 'ghost');
      button.id = 'print-grid-btn';
      return h('div', { class: 'print-grid-box' }, button, secondLabel,
        sansPlace ? h('p', { class: 'note' }, `Cartes sans place dans la grille, imprimées à la fin : ${formatNumber(sansPlace, state.lang)}.`) : null);
    };
    // Tous les réglages adultes sont repliés derrière un seul bouton, pour laisser la place aux mots.
    // Lot I (I2) : une ligne discrète, sans emoji, sous les images.
    const adultTools = h('details', { class: 'talk-adult', open: state.parent || state.modeling ? true : null },
      h('summary', {}, ui('adultOptions', state.lang)),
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
      state.parent ? app.importedGridBox?.() : null, // Lot AL (A18-16) : retirer une grille ajoutée
      state.parent ? btn('🖨️ Imprimer / PDF le tableau CAA', () => printAacBoard({ cards: state.cards.filter(childSees), cardVisual, label }), 'ghost') : null,
      state.parent ? keyringBox() : null,
      state.parent ? twinBox() : null,
      state.parent ? touchSettingsBox() : null, state.parent ? motorPlanBox() : null);
    // Lot I (E02) : un titre simple, puis les catégories, puis les images.
    // E03 : le sous-titre est mis à jour à chaque mot posé par strip-controller (id talk-sub).
    // Maquette E04 : la loupe ouvre la recherche déjà présente dans les options adultes.
    const SEARCH_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>';
    const talkHead = h('div', { class: 'talk-head' },
      h('div', { class: 'talk-head-text' },
        h('h1', { class: 'talk-title' }, state.parent ? `${ui('talk', state.lang) || 'Parler'} · grille` : (ui('talk', state.lang) || 'Parler')),
        h('p', { class: 'talk-sub', id: 'talk-sub', dir: 'auto', dataset: { vide: noVisibleCards ? '1' : '' } }, state.parent
          ? (noVisibleCards ? ui('gridEmpty', state.lang) : ui('talkHintAdult', state.lang))
          : ui('talkHintIdle', state.lang))),
      state.parent ? h('button', {
        type: 'button', class: 'pro-round talk-search-jump', 'aria-label': 'Chercher un mot',
        onclick: () => { adultTools.open = true; requestAnimationFrame(() => searchInput.focus()); },
      }, svgNode(SEARCH_SVG)) : null);
    // Lot I (E03) : la phrase en cours s’affiche en grand. Le contenu est rempli par
    // strip-controller à chaque changement de la bande, donc il suit le toucher d’une carte.
    const phrasePanel = h('section', { class: 'talk-phrase', id: 'talk-phrase', 'aria-label': 'Ta phrase', hidden: true });
    // Maquette E04 : sous la grille, trois compteurs réels pour l’adulte. Rien n’est estimé :
    // « relu » vient du statut lexique, « masqué » de la carte, « sans voix » de l’absence de son.
    const statusRow = state.parent ? (() => {
      const list = placeView ? [] : boardCards;
      const reviewed = list.filter((card) => ['relu-clinique', 'relu-langue'].includes(card.lexicon?.status)).length;
      const hidden = list.filter((card) => card.hidden).length;
      // Lot AL (A08-27) : en amazigh, la voix vient du pack ou du parent ; ailleurs, le téléphone lit le mot.
      const hasVoice = (card) => (isAmazighLang(state.lang) ? Boolean(amazighVoiceFor(state.lang, card.id))
        : isExtraLang(state.lang) || Boolean(cardAudio(card, state.lang) || defaultVoiceUrl(card, state.lang)));
      const voiceless = list.filter((card) => !hasVoice(card)).length;
      return h('div', { class: 'talk-status-row' },
        h('span', { class: 'talk-status talk-status--ok' }, `✓ ${formatNumber(reviewed, state.lang)} mot${reviewed > 1 ? 's' : ''} relu${reviewed > 1 ? 's' : ''}`),
        hidden ? h('span', { class: 'talk-status talk-status--warn' }, `⚠ ${formatNumber(hidden, state.lang)} masqué${hidden > 1 ? 's' : ''}`) : null,
        voiceless ? h('span', { class: 'talk-status talk-status--soft' }, `🎙️ ${formatNumber(voiceless, state.lang)} sans voix`) : null);
    })() : null;
    // Lot K (K1) : la grille, les suggestions et « Options adultes » vivent dans UNE seule zone
    // qui défile. Sur téléphone, cette zone prend la hauteur restante : la grille garde ainsi
    // toujours ses trois rangées, même après « Je veux ». Ailleurs, la zone reste transparente.
    const board = h('div', { class: 'board-scroll' },
      // Maquette E04 : la ligne d’état de l’adulte se lit juste sous la grille, avant les suggestions.
      grid, statusRow, suggest, oups,
      // Filtre famille vide : un simple mot, jamais une alerte rouge.
      noGrammarCards ? h('p', { class: 'note talk-gram-empty' }, 'Aucun mot de cette famille sur ce téléphone.') : null,
      // Maquette X03 : base lente → cartes de départ utilisables, message ambre, jamais rouge.
      isFallbackMode() ? h('p', { class: 'note fallback-note' }, FALLBACK_NOTE_TEXT) : null,
      adultTools, rail);
    const view = h('div', { class: `talk${state.modeling ? ' modeling' : ''}${noPhrase ? '' : ' has-phrase'}${rail ? ' has-rail' : ''}` },
      // Maquette E02 : les suggestions se lisent sous la grille, pas avant. L’ordre DOM compte
      // aussi pour la navigation au clavier : Tab depuis les familles tombe sur la première carte.
      talkHead, phrasePanel, fallbackNoticeElement(), friend, starterRow, placeView || tabs, boardHead, grammarBar, board);
    // Lot 1, L1-06 : les voix des cartes visibles partent en pré-chargement, jamais pendant le rendu.
    // Les mp3 livrés n'existent qu'en français et en darija ; les autres langues passent par la voix du téléphone.
    const visibleCards = [...starterCards, ...quickCards, ...(placeView ? [] : boardCards.filter(visibleFor))];
    const useDefaultMp3 = state.lang === 'fr' || state.lang === 'dr';
    preloadVisibleVoices(visibleCards, state.lang, { getDefaultUrl: useDefaultMp3 ? defaultVoiceUrl : null });
    // Lot K bis (KB2) : appareil au repos, on prépare le premier écran des autres catégories,
    // une catégorie après l'autre. Rien ne bloque l'enfant ; l'arrêt suit la page en arrière-plan.
    startIdleVoiceScan();
    // Lot N2 : quand le défilement pour contacteurs est actif, il remplace l'ancien balayage
    // (deux anneaux à la fois se contrediraient). Coupé, l'ancien balayage marche comme avant.
    const ms = document.documentElement.classList.contains('switch-scan-on') ? 0 : scanSpeed();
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
        bindScanTouch(view, () => targets[idx]);
      }
    }
    queueMicrotask(() => {
      renderSuggestions();
      app.renderMorphSlot?.(); // Lot AL (A08-12) : la pastille « ⏰ phrase » se pose sur les nouveaux onglets
      renderModel();
      // E03 : la vue vient d’être posée ; on remplit la phrase en cours si elle existe déjà.
      app.renderTalkPhrase?.();
      refreshTenseHints();
      centerActiveTab();
    });
    return view;
  }
  // Lot AE : seule la rangée des onglets glisse. scrollIntoView descendait aussi la page sur ordinateur,
  // et le haut des premières cartes passait sous la barre.
  function centerActiveTab() {
    const tab = document.querySelector('.talk-cat.active');
    const row = tab?.parentElement;
    if (!row || typeof row.scrollBy !== 'function') return;
    const a = tab.getBoundingClientRect(); const b = row.getBoundingClientRect();
    row.scrollBy({ left: a.left + a.width / 2 - (b.left + b.width / 2), top: 0 });
  }
  const CATEGORY_EMOJI = {
    base: '⭐', manger: '🍽️', boire: '🥤', jouer: '🧸', actions: '🏃',
    personnes: '👨‍👩‍👧', besoins: '🆘', emotions: '😊', decrire: '🎨', lieux: '📍',
  };
  // Lot AL (A02-01) : en mode secours, l'écran montre les cartes de départ. Les écrire remplacerait les vraies cartes.
  function refuseInFallback() {
    if (!isFallbackMode()) return false;
    window.alert(arabicText(FALLBACK_BANNER_TEXT));
    return true;
  }
  async function saveCards(changed) {
    if (refuseInFallback()) throw new Error('fallback_cards_not_saved');
    // v10.10 : chaque carte modifiée porte sa date. La synchro ne remplace plus une
    // modification locale par un paquet distant plus ancien. Lot AL : jamais une date plus vieille que la précédente.
    const now = Date.now();
    const stamped = changed.map((c) => ({ ...c, updatedAt: Math.max(now, (Number(c.updatedAt) || 0) + 1) }));
    await db.putCards(stamped);
    const ids = new Set(stamped.map((c) => c.id));
    state.cards = [...state.cards.filter((c) => !ids.has(c.id)), ...stamped];
    await saveLayoutFingerprint(state.cards); // Lot 2 (L2-10) : action adulte → nouvelle empreinte
  }

  // Lot AL (A08-29, A04-07) : la date de chaque suppression est gardée. Sans elle, une carte supprimée ici revenait à
  // la synchro suivante, parce que l'autre téléphone de la famille l'avait encore (voir cloud-sync.js).
  const markDeleted = (id, deleted, last = 0) => db.updateSetting('syncDeleted', (before) => {
    const marks = { ...(before || {}) };
    if (deleted) marks[`cards:${id}`] = Math.max(Date.now(), last + 1); else delete marks[`cards:${id}`];
    return marks;
  }).catch((error) => noter('card_delete_mark_failed', error));

  // Lot AL (A08-32) : la photo d'une carte est gardée sur la carte et dans les images partagées. « Revenir à l'image par
  // défaut » (Émotions, Nos vraies photos) n'effaçait que la deuxième, et l'ancienne photo restait dans Parler.
  // clearVisual() est toujours un geste de l'adulte sur cette image. L'éditeur, lui, a déjà changé la carte.
  document.addEventListener('visual-changed', (event) => {
    const key = event.detail?.key;
    if (!key || hasPhoto(key) || isFallbackMode()) return;
    const stale = state.cards.filter((card) => card.photo && visualKeyOf(card) === key).map((card) => ({ ...card, photo: null }));
    // Deux cartes avec des photos différentes sous la même image : on ne sait pas laquelle retirer, rien n'est touché.
    if (!stale.length || new Set(state.cards.filter((card) => card.photo && visualKeyOf(card) === key).map((card) => card.photo.size)).size > 1) return;
    const ids = new Map(stale.map((card) => [card.id, card]));
    state.cards = state.cards.map((card) => ids.get(card.id) || card);
    state.strip = state.strip.map((item) => (ids.has(item.card.id) ? { ...item, card: ids.get(item.card.id) } : item));
    saveCards(stale).catch((error) => noter('card_photo_clear_failed', error));
  });

  let editorOpening = false;
  async function editCard(card) {
    // Lot AL (A08-42) : un seul éditeur à la fois ; une ouverture ratée se dit et entre au journal.
    if (editorOpening || refuseInFallback()) return;
    editorOpening = true;
    try { await openCardEditor(card); } catch (error) {
      noter('card_editor_open_failed', error, 'error');
      window.alert(arabicText('Cet écran n’a pas pu s’ouvrir. Réessayez dans un instant.'));
    } finally { editorOpening = false; }
  }
  async function openCardEditor(card) {
    // L'éditeur montre la photo partagée de la carte (visual_overrides) si elle existe.
    const key = card ? visualKeyOf(card) : null;
    const shared = key ? await db.getVisualOverride(key) : null;
    const before = card ? ((shared && shared.blob) || card.photo || null) : null;
    // Lot C (v10.73) : copie de la carte réellement enregistrée, pour une annulation fidèle.
    const original = card ? { ...card } : null;
    // v10.69 : le module éditeur arrive au moment où l'adulte ouvre l'éditeur, pas au démarrage.
    const { openEditor } = await import('../editor.js');
    if (!state.parent) return; // 11.11 : le cadenas s'est refermé pendant le chargement ; l'écran est à l'enfant
    openEditor(card ? { ...card, photo: before } : null, {
      defaultCat: state.cat,
      amazighLang: isAmazighLang(state.lang) ? state.lang : null, // v10.7 : ligne « voix amazighe » dans l'éditeur
      lang: state.lang, autreLang: twinOf(state.twin, state.lang), // 11.07 (réponse 54) : la voix du parent aussi en arabe, anglais et espagnol
      cols: state.cols, // Lot 2 (L2-07) : confirmation 2 touchers seulement pour un vrai déplacement de la taille active
      occupiedBy: (cat, row, col, exceptId) => cardAt(state.cards, cat, row, col, exceptId), // Lot AL (A08-02)
      onSave: async (saved, { slot, catChanged, photoSource = null }) => {
        let cards = state.cards.filter((c) => c.id !== saved.id);
        let placed = saved;
        if (!saved.gridRow || catChanged) placed = { ...saved, ...nextFreeSlot(cards, saved.cat, state.cols) };
        cards = [...cards, placed];
        if (slot && slot.col <= state.cols) cards = moveCard(cards, placed.id, slot.row, slot.col, state.cols);
        const changed = cards.filter((c) => c !== state.cards.find((old) => old.id === c.id));
        await saveCards(changed);
        // La photo de la carte vaut partout : repas en famille, studio des émotions, exercices.
        // Lot AL (A18-08) : l'origine de l'image est gardée (photo de famille ou pictogramme ARASAAC).
        if (saved.photo && saved.photo !== before) await setVisual(visualKeyOf(saved), saved.photo, { source: photoSource || 'editor', label: saved.fr });
        if (!saved.photo && before) await clearVisual(visualKeyOf(saved));
        state.strip = state.strip.map((item) => (item.card.id === saved.id ? { ...item, card: state.cards.find((c) => c.id === saved.id) } : item));
        renderAll();
      },
      onDelete: async (id) => {
        await db.deleteCard(id);
        await markDeleted(id, true, Number(state.cards.find((c) => c.id === id)?.updatedAt) || 0); // la suppression date d'après la carte, même si l'heure du téléphone est en retard
        const cached = photoUrls.get(id); // v10.5 (C10) : libère l'image gardée en mémoire
        if (cached) { URL.revokeObjectURL(cached.url); photoUrls.delete(id); }
        state.cards = state.cards.filter((c) => c.id !== id);
        state.strip = state.strip.filter((item) => item.card.id !== id);
        await saveLayoutFingerprint(state.cards); // Lot 2 (L2-10) : action adulte → nouvelle empreinte
        renderAll();
      },
      // Lot C (v10.73) : « Annuler » remet la carte supprimée, à la place déjà enregistrée.
      // Lot AL (A08-31) : sauf si une autre carte y a été posée entre temps ; elle prend alors la première case libre.
      onRestore: async (restored) => {
        const card = { ...freeRestoredPlaces(state.cards, original || restored, state.cols), updatedAt: Math.max(Date.now(), (Number(original?.updatedAt) || 0) + 2) };
        await db.putCards([card]);
        await markDeleted(card.id, false);
        state.cards = [...state.cards.filter((c) => c.id !== card.id), card];
        await saveLayoutFingerprint(state.cards);
        renderAll();
      },
      // Lot AL (A08-28, A08-30) : la barre « Annuler » a disparu. Ce que la carte laissait derrière elle part aussi : les
      // voix amazighes du parent et la photo, si aucune autre carte ne s'en sert. Une image partagée (emotion:, person:) reste.
      onForget: async (id) => {
        if (state.cards.some((c) => c.id === id)) return;
        await removeParentAmazighVoicesOfCard(id);
        if (key === `card:${id}` && !state.cards.some((c) => visualKeyOf(c) === key)) await db.deleteVisualOverride(key);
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
    // Lot I (E01/E16) : icône au trait, nom dessous.
    // Lot L (L1-g) : cinq espaces pour l'enfant ; Progrès n'apparaît qu'une fois le parent déverrouillé.
    $('#spaces').replaceChildren(...SPACES.filter(([id]) => spaceVisibleInStudy(id)).filter(([id]) => id !== 'progress' || state.parent).map(([id, , text, icon]) => {
      const button = h('button', {
        type: 'button', class: `space-btn${state.space === id ? ' active' : ''}`, 'aria-current': state.space === id ? 'page' : null,
        'aria-label': ui(id, state.lang) || text, title: ui(id, state.lang) || text,
        onclick: () => openSpace(id),
      }, h('span', { class: 'space-icon', 'aria-hidden': 'true' }, appIcon(icon)), h('span', { class: 'space-text' }, ui(id, state.lang) || text));
      button.dataset.space = id;
      return button;
    }));
  }

  function openSpace(asked) {
    // Lot AL (A21-21) : en mode étude, cadenas fermé, aucun chemin ne mène à un espace caché (ateliers, ballons).
    const id = state.parent || spaceVisibleInStudy(asked) ? asked : 'home';
    stopScan();
    hideEchoCue();
    lastSearch = { q: '', msg: '' };
    state.space = id;
    renderSpaces();
    renderView();
  }

  // ---------- Lot design J : « Mot de la semaine » et « Vos questions » ----------
  // Section déplacée dans modules/word-week-screen.js (fiche E15) : views.js garde l'espace
  // Parler et la navigation, plus le contenu des fiches.
  const { wordOfWeekBox } = createWordWeekScreen(app, { getHomeScreen: () => homeScreen });

  // ---------- Écran d'accueil et voix amazighes : déplacés dans views-home.js (Lot 17, LCode-03) ----------
  const homeViews = createHomeViews(app, { openSpace, wordOfWeekBox });
  const { homeScreen, fillAmazighVoiceLine } = homeViews;

  // Lot K bis (KB2) : un geste de l'adulte arrête le travail de fond ; la campagne pourra
  // repartir quand l'écran Parler se réaffichera (la clé est oubliée en même temps).
  const cancelIdleVoicePreload = () => {
    idleScanKey = '';
    cancelIdlePreload();
  };

  return { exploreActive, renderTalk, resetTalkFilters, editCard, renderSpaces, openSpace, homeScreen, fillAmazighVoiceLine, showEchoCue, saveCards, startIdleVoiceScan, cancelIdleVoicePreload };
}
