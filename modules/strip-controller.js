// Bande de phrase : cartes touchées, accords, temps, suggestions, lecture
// Code déplacé tel quel depuis app.js (v10.42, Lot 4.1) : aucun comportement ne change.
// Les fonctions encore dans app.js sont lues au moment de l’appel (app.<nom>).
// strip-controller.js — bande de phrase : rendu des cartes, conjugaison affichée, suggestions et lecture.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ../speech.js, ./aac-plus.js, ./db-fallback.js, ./deux-touchers.js, ./ecran-arabe.js, ./error-log.js, ./ex-ortho.js, ./friends.js, ./languages.js, ./morphology.js, ./lexique-rules.js, ./parler-textes.js, ./phrase-enfant.js, ./talk-modes.js, ./tap-engine.js, ./twin-language.js, ./utterance-log.js, ./util.js.
// API exportée : createStripController (renderStrip, tenseHintFor, refreshTenseHints, renderMorphSlot, renderSuggestions, renderModel, renderTalkSub, setupStrip).
// État partagé : state.strip, state.playing, state.lang, state.parent, state.cards, state.space, state.modeling, state.model, state.talkMode, state.onlyReviewed, state.amazighScript, state.twin.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (phrase non calculée, mesure non gardée).
// Tests : tools/test-utterance-log.mjs, tools/test-mode-etude.mjs (lecture de source), tools/test-lot-al-a08.mjs.
import { COUPE, sayCards, sayNaturalSentence, setCardCatalog, stopSpeaking, unlockAudio } from '../speech.js';
import { clearConfirmNeeded, echoPracticeEnabled, suggestionsFor } from './aac-plus.js';
import { isFallbackMode } from './db-fallback.js';
import { TROP_VITE_MS } from './deux-touchers.js';
import { ecrireEnEntier } from './mot-entier.js';
import { wantsArabic } from './ecran-arabe.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { logOrtho } from './ex-ortho.js';
import { getDarijaScript, isAmazighLang, isExtraLang, langInfo, ui, zhClassifierAt } from './languages.js';
import { friendCompanionBanner } from './friends.js';
import { formatNumber } from './intl-format.js';
import { getTense, inflectStrip, setTense } from './morphology.js';
import { cardPassesReviewFilter } from './lexique-rules.js';
import { texteParler } from './parler-textes.js';
import { elider, motsDeLaPhrase, phraseEcrite } from './phrase-enfant.js';
import { showsCoach, showsHints } from './talk-modes.js';
import { TAP_COOLDOWN_MS } from './tap-engine.js';
import { twinOf, twinSwap } from './twin-language.js';
import { recordUtterance } from './utterance-log.js';
import { h } from './util.js';

// Lot AE : une seule écriture à la fois. Darija en lettres arabes : la phrase arabe seule.
const DEUX_ECRITURES = '  ·  ';
const darijaSentence = ({ sentenceDr, sentenceAr }) => (getDarijaScript() === 'latin'
  ? [sentenceDr, sentenceAr].filter(Boolean).join(DEUX_ECRITURES) : (sentenceAr || sentenceDr));
// Lot AL (A08-64) : toute panne attrapée va au journal, sans aucun mot de l'enfant.
const noter = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/strip-controller.js', sev: 'warn' });

export function createStripController(app) {
  const $ = (...args) => app.$(...args);
  const cardElement = (...args) => app.cardElement(...args);
  const fillLabel = (...args) => app.fillLabel(...args);
  const label = (...args) => app.label(...args);
  const openLangPicker = (...args) => app.openLangPicker(...args);
  const setLang = (...args) => app.setLang(...args);
  const showEchoCue = (...args) => app.showEchoCue(...args);
  const state = app.state;
  const tappableCard = (...args) => app.tappableCard(...args);
  // ---------- Bande de phrase (chaque mot garde sa langue : code-switching) ----------
  // v9.13 : le moteur hors-ligne (modules/morphology.js) conjugue et accorde la phrase. En français, en darija
  // et (v10.7) dans les 4 variétés amazighes (phrase affichée seulement : pas de voix du téléphone en amazigh).
  // v10.22 (Lot 2) : les 10 langues « extra » (en, es…) entrent aussi dans la barre — phrase assemblée
  // dans la langue de l'enfant, sans repli français.
  const morphLangOk = (strip) => strip.length > 0 && strip.every((item) => item.lang === 'fr' || item.lang === 'dr' || isAmazighLang(item.lang) || isExtraLang(item.lang));
  const stripAmazighLang = () => state.strip.find((item) => isAmazighLang(item.lang))?.lang || (isAmazighLang(state.lang) ? state.lang : null);
  const passesChildFilter = (card) => state.parent || cardPassesReviewFilter(card, { onlyReviewed: state.onlyReviewed });
  function pruneStripForReview() {
    const playing = state.playing;
    const kept = [];
    let nextPlaying = -1;
    state.strip.forEach((item, index) => {
      if (!passesChildFilter(item.card)) return;
      if (index === playing) nextPlaying = kept.length;
      kept.push(item);
    });
    if (kept.length === state.strip.length) return; // rien de retiré : la même phrase, on ne la remplace pas
    state.strip = kept;
    state.playing = nextPlaying;
  }
  function stripInflection() {
    if (!morphLangOk(state.strip)) return null;
    try { return inflectStrip(state.strip, { lang: stripAmazighLang(), scriptMode: state.amazighScript }); } catch (error) { noter('strip_inflection_failed', error); return null; }
  }

  // ---------- Lecture de la phrase ----------
  // Lot AL (A08-13, A03-37) : chaque lecture a son numéro et retient la phrase lue. Une lecture coupée, ou une phrase
  // changée pendant la lecture, éteint le mot allumé ; avant, l'ancien mot restait entouré dans la bande.
  let playTurn = 0;
  let readStrip = null;
  let reading = false;
  let readAt = 0;
  const stepOf = (turn) => (i) => {
    if (turn !== playTurn) return;
    if (i === -1) reading = false;
    state.playing = i;
    renderStrip();
  };
  function startReading() {
    playTurn += 1;
    readStrip = state.strip;
    reading = true;
    readAt = Date.now();
    return playTurn;
  }
  // Lot AL (A08-17) : deux touchers très rapprochés sur ▶ alors que cette même phrase est déjà en train d'être dite :
  // le 2e ne coupe pas la voix et n'est pas compté. La phrase est dite quand même : c'est celle du 1er toucher.
  const alreadyReading = () => reading && state.strip === readStrip && Math.abs(Date.now() - readAt) < TAP_COOLDOWN_MS;
  function endReading(turn) {
    if (turn !== playTurn) return;
    reading = false;
    if (state.playing === -1) return;
    state.playing = -1;
    renderStrip();
  }
  // Lot AL (A08-20) : « Tout effacer » garde la phrase 4 s pour « ↩ ». Dès que l'enfant pose un nouveau mot, cette
  // ancienne phrase est oubliée : avant, le bouton la remettait à la place du nouveau mot.
  let undoStrip = null;
  let endUndo = () => {};
  // Lot AL (C02-24) : « Effacer » garde son dessin et son mot après la première utilisation, dans la langue de l'enfant.
  // Avant, tout le bouton devenait « ✕ » jusqu'au prochain démarrage.
  let clearLang = null;
  function nameClear() {
    const mot = $('#btn-clear')?.querySelector('.clear-label');
    if (!mot || clearLang === state.lang) return;
    clearLang = state.lang;
    mot.textContent = texteParler('effacer', state.lang);
  }
  // Lot AL (A19-15) : phrase vide = nouveau départ, au présent. Avant, « Hier » restait choisi pour les phrases
  // suivantes, et sur téléphone plus aucun bouton ne permettait de revenir à « Maintenant ».
  function resetTenseWhenEmpty() {
    if (state.strip.length || undoStrip || getTense() === 'present') return;
    setTense('present');
    refreshTenseHints();
  }

  function renderStrip() {
    pruneStripForReview();
    if (state.playing !== -1 && state.strip !== readStrip) state.playing = -1;
    if (undoStrip && state.strip.length) { endUndo(); setTense('present'); }
    resetTenseWhenEmpty();
    setCardCatalog(state.cards);
    const formes = motsDeLaPhrase(state.strip, stripInflection(), label);
    const items = state.strip.map((item, i) => {
      const el = cardElement(item.card, { small: true, lang: item.lang });
      if (i === state.playing) el.classList.add('lit');
      // Étiquette conjuguée / accordée sous la carte (« Manger » devient « mange », « Content » devient « contente »).
      // v10.22 (Lot 2) : seulement pour le français, la darija et l'amazigh, dont le moteur connaît les formes
      // conjuguées. Une langue « extra » garde son mot traduit (sinon l'inflexion française écraserait la traduction).
      const shown = formes[i]; // Lot AL (A19-16) : « J'ai mangé », pas « Je ai mangé »
      const lab = el.querySelector('.label');
      const change = shown && lab && shown.trim().toLowerCase() !== label(item.card, item.lang).trim().toLowerCase();
      if (change) {
        lab.classList.add('inflected');
        el.title = shown;
      }
      if (shown && lab) fillLabel(lab, shown, item.lang); // réponse 52 : « manger » s'écrit pareil dans la bande et dans la phrase
      // v10.40 (Lot 2.3) : chinois, « 一 » + « 苹果 » s'écrit « 一个苹果 » (classificateur glissé).
      const clf = zhClassifierAt(state.strip, i);
      if (clf && lab) { fillLabel(lab, `${clf}${label(item.card, item.lang)}`, item.lang); lab.classList.add('inflected'); }
      ecrireEnEntier(lab); // 11.11 : « jouer au trampoline », jamais « jouer au trampol… »
      return el;
    });
    renderMorphSlot();
    const row = $('#strip-cards');
    row.replaceChildren(...items);
    // v9.7 : on montre toujours le dernier mot ajouté (ou le mot dit), même sur petit téléphone.
    const focus = items[state.playing] || items[items.length - 1];
    // v10.40 (Lot 2.1) : en arabe la bande défile vers la gauche : on montre le mot sans calcul de position.
    if (focus && document.documentElement.dir === 'rtl') focus.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    else if (focus) row.scrollLeft = Math.min(focus.offsetLeft + focus.offsetWidth - row.clientWidth + 6, focus.offsetLeft); // 11.11 : un mot plus large que la barre se lit depuis son début
    $('#strip').classList.toggle('empty', state.strip.length === 0);
    row.dataset.invite = texteParler('invite', state.lang); // Lot AL (C02-18) : l'invite de la barre vide, affichée par la feuille de style
    nameClear();
    $('#btn-lang').textContent = langInfo(state.lang).short;
    $('#btn-lang').setAttribute('aria-label', `Langue : ${langInfo(state.lang).name}. Changer de langue`);
    // v10.23 (pépite 1) : un seul bouton pour passer de la langue de la maison à celle de l'école.
    const twinBtn = $('#btn-twin');
    if (twinBtn) {
      const other = twinOf(state.twin, state.lang);
      twinBtn.hidden = !other;
      twinBtn.textContent = other ? langInfo(other).short : '';
      twinBtn.setAttribute('aria-label', other ? `Passer à la langue jumelle : ${langInfo(other).name}. Les cartes ne bougent pas.` : 'Langue jumelle');
    }
    renderSuggestions();
    renderTalkSub();
    refreshTenseHints();
  }

  // Le sous-titre de Parler. 11.15 : le grand cadre « Ta phrase » (Lot I, E03), rempli ici, est retiré : la barre du haut montre déjà la phrase,
  // ▶ et ✕, sur tous les écrans. Le cadre l'écrivait une deuxième fois et prenait la place des mots à choisir.
  function renderTalkSub() {
    const sub = document.getElementById('talk-sub');
    if (!sub) return;
    // Lot J (X09) : le sous-titre suit la langue de l’interface, y compris en arabe et en darija.
    const count = state.strip.length;
    // Lot AL (A08-55) : un dossier vide garde son message « grille vide » en mode adulte (data-vide, posé par views.js).
    sub.textContent = state.parent
      ? ui(sub.dataset.vide === '1' ? 'gridEmpty' : 'talkHintAdult', state.lang)
      : count
        ? ui(count > 1 ? 'talkHintWords' : 'talkHintWord', state.lang).replace('{n}', formatNumber(count, state.lang))
        : ui('talkHintIdle', state.lang);
  }

  // v10.19 : conjugaison visible là où l'enfant parle. Un verbe de la grille montre
  // sa forme au temps choisi (« Manger » → « a mangé »), sans quitter le tableau.
  function tenseHintFor(card) {
    if (card.gram !== 'verb' || getTense() === 'present') return '';
    // v10.22 (Lot 2) : le moteur ne conjugue pas encore les langues « extra » : pas d'indice français
    // sur une carte anglaise/espagnole (on n'affiche jamais une forme française à la place).
    if (isExtraLang(state.lang)) return '';
    const lang = state.lang === 'dr' || isAmazighLang(state.lang) ? state.lang : 'fr';
    try {
      const inflected = inflectStrip([{ card, lang }], { tense: getTense(), lang, scriptMode: state.amazighScript });
      const raw = String(inflected?.tokens?.[0]?.displayLabel || '').trim();
      const shown = lang === 'fr' ? elider(raw) : raw;
      const base = label(card, lang).trim();
      return shown && shown.toLowerCase() !== base.toLowerCase() ? shown : '';
    } catch (error) { noter('tense_hint_failed', error); return ''; }
  }
  function refreshTenseHints() {
    if (state.parent) return;
    for (const el of document.querySelectorAll('.talk .grid .card[data-card-id]')) {
      const card = state.cards.find((c) => c.id === el.dataset.cardId);
      if (!card) continue;
      let hint = el.querySelector('.card-tense');
      const text = card.hidden || !passesChildFilter(card) ? '' : tenseHintFor(card);
      if (!text) { hint?.remove(); continue; }
      if (!hint) { hint = h('span', { class: 'card-tense', 'aria-hidden': 'true' }); el.append(hint); }
      hint.textContent = text;
    }
  }

  const COACH_TENSES = {
    fr: [['past', '⏪ Hier'], ['present', '⏺ Maintenant'], ['future', '⏩ Après']],
    dr: [['past', '⏪ Lbarah'], ['present', '⏺ Daba'], ['future', '⏩ Men b3d']],
    'dr-ar': [['past', '⏪ البارح'], ['present', '⏺ دابا'], ['future', '⏩ من بعد']],
    shi: [['past', '⏪ Iḍelli'], ['present', '⏺ Dɣi'], ['future', '⏩ Deffir']],
    rif: [['past', '⏪ Iḍennaḍ'], ['present', '⏺ Luxa'], ['future', '⏩ Deffir']],
    tzm: [['past', '⏪ Iḍelli'], ['present', '⏺ Dɣi'], ['future', '⏩ Deffir']],
    zgh: [['past', '⏪ Iḍelli'], ['present', '⏺ Dɣi'], ['future', '⏩ Deffir']],
  };

  // 11.15 : ce bouton n'écrit la phrase que si elle dit plus que la barre (« … et regarder le dessin animé »). Pareille, elle serait à
  // l'écran deux fois. Les petites voyelles de l'arabe ne comptent pas (« أُرِيدُ » est « أريد ») ; en darija latine, seule l'écriture arabe reste.
  const texteDuCoach = (main, inflected, dessin) => {
    const pareil = (texte) => String(texte || '').replace(/[\u0640\u064B-\u065F\u0670]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    const barre = pareil(motsDeLaPhrase(state.strip, inflected, label).join(' '));
    const enPlus = String(main || '').split(DEUX_ECRITURES).filter((texte) => pareil(texte) && pareil(texte) !== barre).join(DEUX_ECRITURES);
    return enPlus ? `${dessin} ${enPlus}` : `🔊 ${texteParler('direPhrase', state.lang)}`;
  };

  // v10.19 : barre « Quand ? » repensée : trois grands moments et la phrase naturelle
  // qu'on peut écouter d'un toucher. Elle reste figée sous la bande de phrase.
  function coachBar({ compact = false } = {}) {
    const inflected = stripInflection();
    if (!inflected) return null;
    const amzLang = stripAmazighLang();
    let lang = 'fr';
    if (state.strip.every((item) => item.lang === 'dr')) lang = 'dr';
    else if (amzLang && (state.strip.every((item) => isAmazighLang(item.lang)) || isAmazighLang(state.lang))) lang = amzLang;
    const amzActive = isAmazighLang(lang);
    // Lot AL (A08-09) : phrase mélangée (« I want » + « Pain »). Aucune phrase française inventée : le bandeau montre
    // les mots posés et la voix dit chaque carte dans sa langue. Pareil pour des mots français posés avant de passer en
    // darija ou en arabe : la phrase française n'y est jamais dite, le bouton restait muet.
    const mixed = !inflected.extraLang && !amzActive && (state.strip.some((item) => isExtraLang(item.lang)) || (lang === 'fr' && wantsArabic(state.lang)));
    const sentences = {
      sentenceFr: inflected.sentenceFr, sentenceDr: inflected.sentenceDr, sentenceAr: inflected.sentenceAr,
      sentenceExtra: inflected.sentenceExtra, extraLang: inflected.extraLang, lang,
      sentenceAmazigh: inflected.sentenceAmazigh, sentenceAmazighLat: inflected.sentenceAmazighLat,
      sentenceAmazighTif: inflected.sentenceAmazighTif,
    };
    // v10.22 (Lot 2) : la phrase s'affiche dans la langue de l'enfant. Le français n'est qu'un écho,
    // jamais la ligne principale quand l'enfant parle une autre langue.
    const main = mixed ? motsDeLaPhrase(state.strip, inflected, label).join(' ') : inflected.extraLang
      ? (inflected.sentenceExtra || inflected.sentenceFr)
      : (amzActive
        ? (inflected.sentenceAmazigh || inflected.sentenceFr)
        : (lang === 'dr' ? darijaSentence(inflected) : inflected.sentenceFr));
    const sub = mixed ? '' : inflected.extraLang
      ? (inflected.extraLang !== 'ar' && inflected.sentenceFr && inflected.sentenceFr !== inflected.sentenceExtra ? `FR · ${inflected.sentenceFr}` : '')
      : (amzActive || (lang === 'dr' && getDarijaScript() === 'latin') ? `FR · ${inflected.sentenceFr}` : '');
    const speakCoach = async () => {
      if (alreadyReading()) return;
      unlockAudio();
      noteUtterance(); // Lot AL (A08-16) : ce bouton dit aussi la phrase de l'enfant, il compte comme ▶
      const strip = state.strip;
      const turn = startReading();
      const natural = mixed ? false : sayNaturalSentence({ ...sentences, cards: strip, tense: getTense() });
      if (!state.parent && !isFallbackMode()) recordUtterance({ cards: strip.map((item) => item.card), source: 'enfant', mode: 'phrase', lang: inflected.extraLang || (mixed ? state.lang : lang), page: 'phrase', temps: getTense() });
      const said = await natural;
      if (!said && turn === playTurn) await sayCards(strip, { onStep: stepOf(turn) });
      endReading(turn);
    };
    const arabicDarija = getDarijaScript() !== 'latin' && (lang === 'dr' || state.lang === 'dr');
    const tenses = COACH_TENSES[arabicDarija ? 'dr-ar' : lang] || COACH_TENSES.fr;
    // Lot K (K1) : sur téléphone, la bande de routine ne prend plus de hauteur.
    // Il reste une seule pastille « ⏰ Maintenant : … », sur la ligne des onglets.
    // Lot AL (A08-10) : le moteur ne conjugue pas l'anglais, l'espagnol, l'arabe… : pas de boutons Hier / Après sans effet.
    const useful = state.strip.some((item) => !isExtraLang(item.lang)) && (!isExtraLang(state.lang) || getTense() !== 'present');
    const tenseButton = ([code, text]) => h('button', {
      type: 'button',
      class: `coach-tense${getTense() === code ? ' active' : ''}`,
      'aria-pressed': String(getTense() === code),
      onclick: () => { setTense(code); refreshTenseHints(); renderStrip(); },
    }, text);
    if (compact) {
      return h('div', { class: 'coach coach-inline' },
        h('button', { type: 'button', class: 'coach-sentence', title: 'Écouter la phrase', onclick: speakCoach },
          h('strong', {}, texteDuCoach(main, inflected, '⏰'))),
        // Lot AL (A19-15) : la phrase est à « Hier » ou « Après » : un bouton pour revenir à maintenant.
        useful && getTense() !== 'present' ? tenseButton(tenses.find(([code]) => code === 'present')) : null);
    }
    return h('div', { class: 'coach' },
      useful ? h('div', { class: 'coach-row' },
        h('span', { class: 'coach-icon', 'aria-hidden': 'true', title: 'Quand ?' }, '⏰'),
        h('div', { class: 'coach-tenses', role: 'group', 'aria-label': 'Choisir le moment' }, tenses.map(tenseButton))) : null,
      h('button', { type: 'button', class: 'coach-sentence', title: 'Écouter la phrase', onclick: speakCoach },
        h('strong', {}, texteDuCoach(main, inflected, '🔊')),
        sub && sub !== `FR · ${main}` ? h('small', {}, sub) : null));
  }

  // Un téléphone, tenu droit ou de côté (11.15) : mêmes règles que css/lot-i-accueil-parler.css, section « Téléphone tenu de côté ».
  const ecranTelephone = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(max-width: 600px), (max-width: 1000px) and (max-height: 500px)') : null);

  // v9.13 : barre « ⏪ Hier / ⏺ Maintenant / ⏩ Après » + aperçu de la phrase complète,
  // sous la bande. v10.19 : elle devient le coach de conjugaison de la page Parler.
  // Lot 1 (1.m) : elle arrivait avec le premier mot et partait à l'effacement ; tout l'écran descendait puis remontait sous le doigt.
  // Dans Parler, sur grand écran, sa place est gardée dès l'ouverture : Nour l'occupe tant que la phrase est vide. Ailleurs (l'accueil),
  // la place qu'elle a prise reste jusqu'au prochain écran, ou jusqu'à la prochaine langue (11.19) : la barre des langues étrangères est vide
  // sur un petit téléphone, et la place prise par la darija ou le français y laissait une bande vide.
  let ecranDeLaBarre = '';
  function renderMorphSlot() {
    const slot = document.getElementById('morph-slot');
    if (!slot) return;
    // Lot K (K1) : une nouvelle vue Parler remplace la précédente ; on retire l'ancienne pastille.
    document.querySelectorAll('.talk-cats > .coach-inline').forEach((el) => el.remove());
    const show = morphLangOk(state.strip) && ['talk', 'home'].includes(state.space) && !state.modeling && showsCoach(state.talkMode);
    const phoneTalk = state.space === 'talk' && !state.parent && Boolean(ecranTelephone()?.matches);
    const bar = show ? coachBar({ compact: phoneTalk }) : null;
    const cats = phoneTalk && bar ? document.querySelector('.talk-cats') : null;
    const tient = state.space === 'talk' && !state.parent && !phoneTalk && !state.modeling && showsCoach(state.talkMode);
    const ecran = `${state.space} ${state.lang} ${state.parent} ${tient} ${Boolean(ecranTelephone()?.matches)}`;
    if (ecran !== ecranDeLaBarre || phoneTalk) { ecranDeLaBarre = ecran; slot.style.minHeight = ''; }
    slot.classList.toggle('tient', tient);
    if (cats) {
      cats.append(bar);
      slot.replaceChildren();
      slot.hidden = true;
      return;
    }
    const ami = tient && !state.strip.length ? friendCompanionBanner('talk', { lang: state.lang }) : null;
    slot.replaceChildren(...[bar || ami].filter(Boolean));
    slot.hidden = !bar && !tient && !slot.style.minHeight;
    if (bar && !tient) slot.style.minHeight = `${slot.offsetHeight}px`;
  }

  // 11.19 : à 320 points, les mots proposés tiennent sur une ligne (css/lot-i-accueil-parler.css). S'il manque de la place, le dernier part :
  // jamais un mot coupé, jamais une deuxième ligne qui pousse « Oups » sous le bord de l'écran.
  function surUneLigne(row) {
    const coupe = (el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    while (row.children.length > 1 && (row.scrollWidth > row.clientWidth + 1 || [...row.querySelectorAll('.label')].some(coupe))) row.lastElementChild.remove();
  }

  // Mots proposés après le dernier mot de la phrase (appris sur les phrases de l'enfant).
  function renderSuggestions() {
    const row = document.getElementById('suggest-row');
    if (!row) return;
    // 11.07 (réponse 53) : « Simple » = seulement les cartes. Aucun mot proposé, aucune carte qui brille ; Aide et Coach ne changent pas.
    const sansAide = state.modeling || !showsHints(state.talkMode);
    const hints = sansAide ? [] : suggestionsFor(state.strip, state.cards.filter(passesChildFilter));
    // Maquette E03 : sans proposition du moteur, trois mots sûrs restent offerts, pris dans les cartes
    // déjà présentes (rien n’est inventé). « s’il te plaît » d’abord : c’est le mot qui répare une demande.
    const FALLBACK_IDS = ['c-base-s-il-te-plait', 'c-base-encore', 'c-base-fini'];
    // Lot AL (A08-19) : un mot déjà posé dans la phrase n'est pas proposé une 2e fois.
    const used = new Set(state.strip.map((item) => item.card.id));
    const fallback = sansAide ? [] : FALLBACK_IDS.map((id) => state.cards.find((card) => card.id === id && passesChildFilter(card))).filter((card) => card && !used.has(card.id));
    // Maquette E03 : trois pastilles. Une seule proposition du moteur ne doit pas laisser
    // la rangée presque vide : on la complète avec les mots sûrs déjà présents sur ce téléphone.
    const next = sansAide ? [] : [...hints, ...fallback.filter((card) => !hints.some((hint) => hint.id === card.id))].slice(0, 3);
    row.replaceChildren(...next.map((card) => tappableCard(card, { small: true })));
    row.dataset.titre = texteParler('suggestions', state.lang);
    row.hidden = !next.length;
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 345px)').matches) surUneLigne(row);
    // v10.37 (mode Aide / Coach) : les cartes probables brillent dans la grille, sans prendre de place.
    document.querySelectorAll('.talk .grid .card.hint-glow').forEach((el) => el.classList.remove('hint-glow', 'hint-first'));
    if (state.strip.length) {
      next.forEach((card, i) => document.querySelectorAll(`.talk .grid .card[data-card-id="${CSS.escape(card.id)}"]`).forEach((el) => {
        el.classList.add('hint-glow');
        if (i === 0 && showsCoach(state.talkMode)) el.classList.add('hint-first');
      }));
    }
  }

  // Ligne « Je montre » : les mots montrés par l'adulte, à réécouter.
  function renderModel() {
    const line = document.getElementById('model-line');
    if (!line) return;
    if (!state.parent) state.model = state.model.filter((item) => passesChildFilter(item.card));
    line.replaceChildren(h('span', { class: 'suggest-label' }, '🧑‍🏫 Je montre :'),
      ...state.model.map((item) => { const el = cardElement(item.card, { small: true, lang: item.lang }); ecrireEnEntier(el.querySelector('.label')); return el; }),
      state.model.length ? h('button', { type: 'button', class: 'strip-btn play', 'aria-label': 'Redire', onclick: () => {
        const speaking = sayCards(state.model);
        if (!state.parent && !isFallbackMode()) recordUtterance({ cards: state.model.map((item) => item.card), source: 'modele', mode: 'phrase', lang: state.lang, page: 'phrase', temps: getTense() });
        return speaking;
      } }, '▶') : null);
  }

  // Mesure discrète pour le dossier orthophonique : longueur de chaque phrase dite dans Parler (une même phrase redite tout de suite ne compte qu'une fois).
  const SAME_UTTERANCE_MS = 10000;
  let lastUtterance = { text: '', at: 0 };
  function noteUtterance() {
    // Lot AL (A08-16) : une phrase essayée par le parent en mode adulte n'est pas une phrase de l'enfant.
    if (state.parent || isFallbackMode() || !state.strip.length) return;
    const text = state.strip.map((item) => label(item.card, item.lang)).join(' ');
    const now = Date.now();
    if (text === lastUtterance.text && now - lastUtterance.at < SAME_UTTERANCE_MS) return;
    lastUtterance = { text, at: now };
    // 11.07 (réponse 52) : le dossier écrit la phrase entière. La longueur compte toujours les cartes posées par l'enfant (« Je veux » + « Pain » = 2).
    logOrtho({ protocol: 'aac_mlu', mlu: state.strip.length, target: phraseEcrite(state.strip, stripInflection(), label), spontaneous: !state.modeling }).catch((error) => noter('utterance_measure_failed', error));
  }

  function setupStrip() {
    ecranTelephone()?.addEventListener?.('change', renderMorphSlot); // 11.15 : téléphone tourné pendant une phrase, la pastille change de place tout de suite
    $('#btn-play').onclick = async () => {
      if (alreadyReading()) return;
      // Lot 8 (L8-03) : Parler ne donne aucune récompense — la communication n'est jamais un jeu.
      noteUtterance();
      const turn = startReading();
      const step = stepOf(turn);
      const strip = state.strip;
      let finished = false;
      const speaking = sayCards(state.strip, { onStep: (i) => { if (i === -1) finished = true; step(i); } });
      if (!state.parent && !isFallbackMode()) recordUtterance({ cards: state.strip.map((item) => item.card), source: state.modeling ? 'modele' : 'enfant', mode: 'phrase', lang: state.lang, page: 'phrase', temps: getTense() });
      const coupee = await speaking === COUPE;
      endReading(turn);
      // v10.15 (pépite 11) : mode écho — « À toi ! » 2,5 s après la phrase, l'enfant imite.
      // Lot AL (A08-17) : seulement si la phrase a été dite jusqu'au bout et n'a pas changé.
      if (finished && !coupee && turn === playTurn && state.strip === strip && echoPracticeEnabled() && strip.length && !state.modeling) showEchoCue();
    };
    $('#btn-back').onclick = () => { state.strip = state.strip.slice(0, -1); renderStrip(); };
    // v10.1.3 : « Tout effacer » marche d'un simple toucher (l'appui long de la v9.9 ne marchait pas bien sur iPhone).
    // Pour une erreur, le bouton devient « ↩ » pendant 4 s : le toucher remet la phrase.
    const clearBtn = $('#btn-clear');
    const dessin = clearBtn.childNodes?.length ? [...clearBtn.childNodes] : ['✕']; // la croix et « Effacer » (C02-24)
    // Lot 1 (T3) : « ↩ » et « ✕ ? » tiennent dans la largeur de « Effacer ». Sur tablette, le bouton rétrécissait et ▶ glissait vers lui.
    const ecrire = (signe) => { if (clearBtn.style) clearBtn.style.minWidth = `${clearBtn.getBoundingClientRect?.().width || 44}px`; clearBtn.textContent = signe; };
    const redessinerCroix = () => { clearBtn.replaceChildren(...dessin); nameClear(); if (clearBtn.style) clearBtn.style.minWidth = ''; clearBtn.setAttribute('aria-label', 'Tout effacer'); };
    let undoTimer = null;
    endUndo = () => {
      clearTimeout(undoTimer); undoTimer = null; undoStrip = null;
      clearBtn.classList.remove('undo'); redessinerCroix();
    };
    clearBtn.setAttribute('aria-label', 'Tout effacer'); clearBtn.removeAttribute('title');
    // v10.5 (F11) : option du parent « 2 touchers sur ✕ » (éteinte par défaut). 1er toucher = « ✕ ? » pendant 3 s.
    let confirmTimer = null;
    let demandeLe = 0;
    const endConfirm = () => { clearTimeout(confirmTimer); confirmTimer = null; };
    clearBtn.onclick = () => {
      if (undoStrip) { state.strip = undoStrip; endUndo(); renderStrip(); return; }
      if (!state.strip.length) return;
      if (confirmTimer && performance.now() - demandeLe < TROP_VITE_MS) return; // Relecture R4 : un double toucher tremblé effaçait la phrase malgré l'option
      if (clearConfirmNeeded() && !confirmTimer) {
        demandeLe = performance.now();
        ecrire('✕ ?');
        clearBtn.setAttribute('aria-label', 'Toucher encore pour tout effacer');
        confirmTimer = setTimeout(() => { confirmTimer = null; redessinerCroix(); }, 3000);
        return;
      }
      endConfirm();
      stopSpeaking();
      undoStrip = state.strip; state.strip = []; state.playing = -1; renderStrip();
      ecrire('↩'); clearBtn.classList.add('undo');
      clearBtn.setAttribute('aria-label', 'Remettre la phrase');
      undoTimer = setTimeout(() => { endUndo(); resetTenseWhenEmpty(); }, 4000);
    };
    $('#btn-lang').onclick = openLangPicker;
    // v10.23 (pépite 1) : basculer ne touche ni les positions ni la phrase — chaque mot déjà posé garde sa langue,
    // donc l'enfant peut mélanger les deux langues dans une même phrase (code-switching).
    const twinBtn = $('#btn-twin');
    if (twinBtn) twinBtn.onclick = () => { const next = twinSwap(state.twin, state.lang); if (next && next !== state.lang) setLang(next); };
  }

  return { renderStrip, tenseHintFor, refreshTenseHints, renderMorphSlot, renderSuggestions, renderModel, renderTalkSub, setupStrip };
}
