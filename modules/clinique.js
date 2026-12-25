// Fichier : modules/clinique.js
// Rôle : ateliers cliniques guidés (pépites 4, 12, 15, 19, 25, 27, 33, 35), 100 % hors ligne.
// Version : v10.62 (Lot 17) — catch journalisés, en-tête documentaire LCode-20.
// Dépendances : db.js, util.js, languages.js, speech.js, capteurs.js, cahier-de-vie.js, clinic-mots.js, widgets.js, error-log.js.
// API exportée : clinicHome, closeClinic.
// État partagé : aucun state.* ; réglages et essais dans la base de l'enfant.
// Journal : LOG_TYPES.JS_RUNTIME (audio, minuteur, nettoyage). Tests : tools/test-clinique.mjs, tools/test-lot-al-a07.mjs.
// v10.15 : Ateliers cliniques (bonnes pratiques du dossier bonnes-pratiques, pépites 4, 12, 15, 19,
// 25, 27, 33, 35). Une séance guidée, des jeux sans erreur et des supports du quotidien.
// Tout se passe dans le téléphone : aucune photo, aucune voix, aucun mot n'est envoyé sur internet.
import { h, btn, pick, sample, shuffle, dayKey } from './util.js';
import { GAME_WORDS_DR } from './game-words-dr.js'; import { normWord } from './word-key.js';
import { speak, sayCard, stopSpeaking } from '../speech.js';
import { choiceBoard, stopAllChoiceTimers, autoNext, setPlayableCards, playableCards, isChoiceHidden } from './widgets.js';
import { renderVisual } from './visuals.js';
import { playBeep } from '../media.js';
import { creerMicro } from './capteurs.js';
import { setSetting, getSetting, putLifeBook } from '../db.js';
import { tx } from './section-i18n.js';
import { clinicT } from './clinic-i18n.js';
import { arabicText } from './ecran-arabe.js';
import { inArabic, pickContent } from './contenu-arabe.js'; // Lot AE
import { cardWord, formatDarijaText, isDarijaArabicScript } from './languages.js';
import { enLettresArabes } from './texte-dit.js';
import { aSesMots, complementAtelier, motAtelier, motDit } from './clinic-mots.js';
import { lifeTool } from './cahier-de-vie.js';
import { avecSon } from './consigne-dite.js';
import { visualKeyOf } from '../data.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { appIcon } from './ui-icons.js';
import { stopBrief } from './clinic-brief.js';

const noter = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/clinique.js', sev: 'warn' });

let toolCleanups = [];
let ecouteCadenas = null;

export function closeClinic() {
  clearTool();
  if (ecouteCadenas) document.removeEventListener('kalimati-parent', ecouteCadenas);
  ecouteCadenas = null;
}

function clearTool() {
  stopAllChoiceTimers(); // Lot AL (A07-72) : l'aide de l'atelier quitté ne compte plus pour le suivant
  toolCleanups.splice(0).forEach((fn) => { try { fn(); } catch { noter('caught_deja_arrete'); } });
  stopSpeaking();
}

export function clinicHome({ lang = 'fr', cards = [], parent = false, onlyReviewed = false } = {}) {
  closeClinic();
  const root = h('div', { class: 'screen clinic' });
  const ctx = { lang, parent };
  // Lot AL (A07-36) : les mots du jour sont pour l'enfant. Un mot que les familles ne doivent pas voir n'y est jamais, cadenas ouvert ou non.
  const choisirCartes = () => {
    setPlayableCards(cards, { parent: ctx.parent, onlyReviewed });
    ctx.cards = playableCards(cards, { parent: false, onlyReviewed }).filter((card) => !card.hidden);
  };
  choisirCartes();
  ctx.T = (key, vars) => clinicT(key, lang, vars);
  ctx.onLeave = (fn) => { toolCleanups.push(fn); };
  // Lot AL (A07-01) : l'ordre compte. Arrêter l'ancien atelier, fabriquer le nouveau, le poser à l'écran, puis le démarrer.
  // Avant, il démarrait avant d'être posé (écran vide), et ses propres nettoyages partaient dès l'ouverture.
  ctx.show = (make) => {
    clearTool();
    ctx.onParentChange = null;
    const node = typeof make === 'function' ? make() : make;
    if (!node) return;
    root.replaceChildren(node);
    if (typeof node.demarrer === 'function') node.demarrer();
  };
  ctx.shell = (title, sub, ...children) => h('section', { class: 'clinic-tool' },
    h('div', { class: 'row spread' },
      h('button', { type: 'button', class: 'btn ghost tiny', onclick: () => ctx.show(() => clinicHub(ctx)) }, tx('back', lang))),
    h('h2', {}, title),
    sub ? h('p', { class: 'note' }, sub) : null,
    ...children);
  const tools = {
    daily: () => dailyTool(ctx),
    verbs: () => verbsTool(ctx),
    // Maquette T05 : la fiche de préparation précède le jeu, sans rien inventer.
    stop: () => stopBrief({ onBack: () => ctx.show(() => clinicHub(ctx)), onStart: () => ctx.show(() => stopTool(ctx)) }),
    signs: () => signsTool(ctx),
    life: () => lifeTool(ctx),
    pain: () => painTool(ctx),
    draw: () => drawTool(ctx),
    urgent: () => urgentTool(ctx),
  };
  ctx.open = (id) => { if (tools[id]) ctx.show(tools[id]); };
  // Lot AL (A07-37) : le cadenas s'ouvre ou se ferme pendant un atelier. Le cahier de vie montre ou retire les boutons de l'adulte ;
  // les jeux en cours ne bougent pas.
  ecouteCadenas = (event) => {
    const next = event.detail?.parent === true;
    if (next === ctx.parent) return;
    ctx.parent = next;
    choisirCartes();
    ctx.onParentChange?.();
  };
  document.addEventListener('kalimati-parent', ecouteCadenas);
  ctx.show(() => clinicHub(ctx));
  return root;
}

// ---------- Accueil des ateliers ----------
const TOOL_TILES = [
  ['daily', '⏱️', 'daily', 'dailySub'],
  ['verbs', '🧠', 'verbs', 'verbsSub'],
  ['stop', '📦', 'stop', 'stopSub'],
  ['signs', '🔠', 'signs', 'signsSub'],
  ['life', '📔', 'life', 'lifeSub'],
  ['pain', '🩹', 'pain', 'painSub'],
  ['draw', '🎨', 'draw', 'drawSub'],
  ['urgent', '🆘', 'urgent', 'urgentSub'],
];

// Maquette T04 : en-tête « Ateliers » + pastille « local », puis les ateliers en deux colonnes.
function clinicHub(ctx) {
  const { T } = ctx;
  const done = h('p', { class: 'note' }, '');
  getSetting('clinicSeance').then((s) => {
    if (s && s.day === dayKey() && done.isConnected) done.textContent = T('sessionDoneToday');
  }).catch(() => noter('clinic_session_read_failed'));
  const tiles = TOOL_TILES.map(([id, emoji, titleKey, subKey]) => h('button', {
    type: 'button', class: 'clinic-tile pro-tile', onclick: () => ctx.open(id),
  },
  h('span', { class: 'clinic-tile-emoji pro-tile-emoji', 'aria-hidden': 'true' }, emoji),
  h('strong', {}, T(titleKey).replace(/^[^\p{L}\p{N}]+/u, '')),
  h('small', {}, T(subKey))));
  return h('div', { class: 'clinic-hub' },
    h('div', { class: 'pro-head' },
      h('div', { class: 'pro-titles' },
        h('h1', { class: 'clinic-title' }, T('clinic')),
        h('p', { class: 'pro-sub' }, 'Outils de séance · prêts hors-ligne')),
      h('span', { class: 'pro-chip pro-chip--info clinic-local-chip' }, appIcon('shield', 14), 'local')),
    h('p', { class: 'clinic-hub-intro' }, 'Choisissez un atelier. Tout se passe dans le téléphone, sans erreur ni note rouge.'),
    h('p', { class: 'note clinic-more-games' }, T('clinicMoreInGames')),
    done,
    h('div', { class: 'clinic-tiles pro-tiles' }, tiles),
    h('div', { class: 'pro-banner pro-banner--info clinic-local' }, appIcon('shield', 16),
      h('span', {}, 'Ces ateliers n’ajoutent rien au suivi. Le téléphone retient seulement l’aide à donner.')));
}

// ---------- Outils partagés ----------
function visualOf(card) {
  return renderVisual({ visualKey: visualKeyOf(card), emoji: card.emoji || '❔', label: card.fr, gram: card.gram, lexicon: card.lexicon, wordId: card.wordId || card.id }, { button: false });
}

const sayBravo = () => speak('Bravo !');

// ---------- Pépite 4 : matrices verbe + 3 compléments ----------
// frSay complète « Je mange {x} », « Je joue avec {x} »… ; sayAr est la phrase enregistrée en darija ;
// groupe : un vêtement n'est jamais un piège pour un autre vêtement (A07-02).
const MATRICES = [
  {
    id: 'eat', emoji: '🍽️', verbFr: 'Manger', sayKey: 'sayEat', sayAr: 'كاناكل {x}',
    items: [
      { emoji: '🍞', fr: 'Pain', frSay: 'du pain', dr: 'Lkhobz', ar: 'الخبز' },
      { emoji: '🍎', fr: 'Pomme', frSay: 'une pomme', dr: 'Ttfa7a', ar: 'التفاحة' },
      { emoji: '🍌', fr: 'Banane', frSay: 'une banane', dr: 'Lbanan', ar: 'الموزة' },
    ],
  },
  {
    id: 'drink', emoji: '🥤', verbFr: 'Boire', sayKey: 'sayDrink', sayAr: 'كانشرب {x}',
    items: [
      { emoji: '💧', fr: 'Eau', frSay: 'de l’eau', dr: 'Lma', ar: 'الماء' },
      { emoji: '🥛', fr: 'Lait', frSay: 'du lait', dr: 'L7lib', ar: 'الحليب' },
      { emoji: '🧃', fr: 'Jus', frSay: 'du jus', dr: 'L3sir', ar: 'العصير' },
    ],
  },
  {
    id: 'play', emoji: '🧸', verbFr: 'Jouer', sayKey: 'sayPlay', sayAr: 'كانلعب ب{x}',
    items: [
      { emoji: '⚽', fr: 'Ballon', frSay: 'le ballon', dr: 'Lkora', ar: 'الكرة' },
      { emoji: '🪆', fr: 'Poupée', frSay: 'la poupée', dr: 'L3roussa', ar: 'الدمية' },
      { emoji: '🎵', fr: 'Musique', frSay: 'la musique', dr: 'Lmousi9a', ar: 'الموسيقى' },
    ],
  },
  {
    id: 'put', emoji: '🧺', verbFr: 'Mettre', sayKey: 'sayPut', sayAr: 'كانحط {x}',
    items: [
      { emoji: '👟', fr: 'Chaussures', groupe: 'habit', frSay: 'les chaussures', dr: 'Sbbat', ar: 'الصباط' },
      { emoji: '🧥', fr: 'Manteau', groupe: 'habit', frSay: 'le manteau', dr: 'Jakita', ar: 'الجاكيط' },
      { emoji: '🎩', fr: 'Chapeau', groupe: 'habit', frSay: 'le chapeau', dr: 'Bonia', ar: 'القبعة' },
    ],
  },
  {
    id: 'takeoff', emoji: '🧦', verbFr: 'Enlever', sayKey: 'sayTakeOff', sayAr: 'كانحيد {x}',
    items: [
      { emoji: '🧦', fr: 'Chaussettes', groupe: 'habit', frSay: 'les chaussettes', dr: 'Tqachr', ar: 'التقاشر' },
      { emoji: '🧢', fr: 'Bonnet', groupe: 'habit', frSay: 'le bonnet', dr: 'Bonia', ar: 'البونية' },
      { emoji: '🧥', fr: 'Manteau', groupe: 'habit', frSay: 'le manteau', dr: 'Jakita', ar: 'الجاكيط' },
    ],
  },
  {
    id: 'touch', emoji: '👆', verbFr: 'Toucher', sayKey: 'sayTouch', sayAr: 'كانمس {x}',
    items: [
      { emoji: '👃', fr: 'Nez', frSay: 'le nez', dr: 'Nnif', ar: 'النيف' },
      { emoji: '👂', fr: 'Oreille', frSay: 'l’oreille', dr: 'Lwden', ar: 'الودن' },
      { emoji: '🦶', fr: 'Pied', frSay: 'le pied', dr: 'Rjel', ar: 'الرجل' },
    ],
  },
];

// v10.24 : les libellés des ateliers suivent l'écriture darija choisie au réglage parent.
function itemLabel(item, lang) {
  if (lang === 'dr') return formatDarijaText(item) || item.fr;
  return lang === 'ar' ? arabicText(item.fr, 'ar') : motAtelier(item.fr, lang);
}

// Lot AL (A07-25) : la phrase entière. Ce qui est écrit est ce qui est dit (en darija, les mots des sons enregistrés).
function phraseEcrite(ctx, matrix, item) {
  if (ctx.lang === 'dr' && isDarijaArabicScript()) return matrix.sayAr.replace('{x}', item.ar);
  const x = ctx.lang === 'dr' ? item.dr
    : ctx.lang === 'ar' ? arabicText(item.fr, 'ar').split(' ').map((mot) => mot.replace(/^(?!ال)/, 'ال')).join(' ')
      : complementAtelier(ctx.lang, matrix.id, matrix.items.indexOf(item)) || item.frSay;
  return ctx.T(matrix.sayKey, { x });
}

function speakPhrase(ctx, matrix, item) {
  if (ctx.lang === 'dr') speak(matrix.sayAr.replace('{x}', item.ar), { lang: 'ar' });
  else speak(phraseEcrite(ctx, matrix, item));
}

// Lot AL (A07-24) : la question est dite à l'ouverture, pour l'enfant qui ne lit pas.
// « Je touche … » irait avec toutes les images : cette question-là est toujours la phrase entière (A07-02).
function speakQuestion(ctx, matrix, item) {
  if (matrix.id === 'touch') { speakPhrase(ctx, matrix, item); return; }
  if (!['dr', 'ar'].includes(ctx.lang)) { speak(ctx.T(matrix.sayKey, { x: '…' })); return; }
  // « أنا كنلعب ب … » est dit « أنا كنلعب » : le petit mot attend la réponse.
  speak(enLettresArabes(() => ctx.T(matrix.sayKey, { x: '' })).trim().replace(/\s(?:ب|مع)$/, ''), { lang: 'ar' });
}

function matrixRound(stage, ctx, onNext) {
  const { T } = ctx;
  const matrix = pick(MATRICES);
  const visibles = matrix.items.filter((item) => !isChoiceHidden({ fr: item.fr }));
  const target = pick(visibles.length ? visibles : matrix.items);
  // Lot AL (A07-02) : une seule bonne image. Ni la même image, ni un autre vêtement quand on met ou enlève un vêtement.
  const others = [...new Map(MATRICES.filter((m) => m !== matrix).flatMap((m) => m.items).map((item) => [item.fr, item])).values()]
    .filter((item) => !matrix.items.some((own) => own.fr === item.fr) && !(target.groupe && item.groupe === target.groupe) && !isChoiceHidden({ fr: item.fr }));
  const choices = shuffle([
    { ...target, id: `${matrix.id}-${target.fr}`, correct: true },
    ...sample(others, 2).map((item) => ({ ...item, id: `d-${item.fr}`, correct: false })),
  ]).map((item) => ({ ...item, label: itemLabel(item, ctx.lang) }));
  const nextRow = h('div', { class: 'row center' });
  nextRow.hidden = true;
  const board = choiceBoard({
    choices,
    cols: 3,
    gameId: `clinic-${matrix.id}`,
    onAnswer: () => {
      speakPhrase(ctx, matrix, target);
      nextRow.hidden = false;
      nextRow.replaceChildren(autoNext(onNext, { delay: 2500 }));
    },
  });
  const hear = btn('🔊', () => speakQuestion(ctx, matrix, target), 'ghost tiny');
  hear.setAttribute('aria-label', T('lifePlay').replace(/^[^\p{L}]+/u, ''));
  stage.replaceChildren(
    h('h3', {}, T('matrixTitle')),
    h('p', { class: 'clinic-question' }, `${matrix.emoji} ${matrix.id === 'touch' ? phraseEcrite(ctx, matrix, target) : T(matrix.sayKey, { x: '…' })} `, hear),
    board,
    nextRow);
  speakQuestion(ctx, matrix, target);
}

function verbsTool(ctx) {
  const stage = h('div', { class: 'clinic-stage' });
  const root = ctx.shell(ctx.T('verbs'), ctx.T('verbsSub'), stage);
  root.demarrer = () => matrixRound(stage, ctx, () => ctx.open('verbs'));
  return root;
}

// ---------- Pépite 15 : séance du jour (5 cartes, matrice, voix, ballons) ----------
const DAILY_STEPS = 4;

function dailyTool(ctx) {
  const { T } = ctx;
  const step = h('p', { class: 'note' });
  const stage = h('div', { class: 'clinic-stage' });
  const root = ctx.shell(T('daily'), T('dailySub'), step, stage);
  let phase = 0;
  let finEtape = () => {}; // ce que l'étape ouverte laisse derrière elle : micro, minuterie (A07-27)
  ctx.onLeave(() => finEtape());

  const go = (n) => {
    if (!root.isConnected) return;
    finEtape();
    finEtape = () => {};
    stopAllChoiceTimers();
    phase = Math.min(n, DAILY_STEPS - 1);
    step.textContent = T('stepOf', { n: phase + 1, total: DAILY_STEPS });
    if (phase === 0) cardsPhase();
    else if (phase === 1) matrixRound(stage, ctx, () => go(2));
    else if (phase === 2) voicePhase();
    else balloonsPhase();
  };

  function cardsPhase() {
    const teach = sample(ctx.cards, 5);
    const seen = new Set();
    const nextBtn = btn(T('next'), () => go(1), 'primary');
    nextBtn.hidden = teach.length > 0;
    // Lot AL (A07-26) : un enfant qui ne touche pas les cinq cartes n'est pas bloqué. « Suivant » arrive au bout de 10 secondes.
    const attente = setTimeout(() => { if (!stage.querySelector('.auto-next')) nextBtn.hidden = false; }, 10000);
    finEtape = () => clearTimeout(attente);
    const grid = h('div', { class: 'clinic-grid' });
    teach.forEach((card) => {
      const el = h('button', { type: 'button', class: 'clinic-card' }, visualOf(card), h('span', { class: 'label' }, cardWord(card, ctx.lang)));
      el.onclick = () => {
        sayCard(card, ctx.lang);
        el.classList.add('seen');
        seen.add(card.id);
        if (seen.size >= teach.length && !stage.querySelector('.auto-next')) {
          nextBtn.hidden = true;
          grid.after(autoNext(() => go(1), { delay: 2500 }));
        }
      };
      grid.append(el);
    });
    stage.replaceChildren(
      h('h3', {}, T('cardsTitle')),
      h('p', { class: 'note' }, T('cardsHint')),
      grid,
      h('div', { class: 'row center' }, nextBtn));
  }

  function voicePhase() {
    const balloon = h('div', { class: 'clinic-balloon' }, '🎈');
    const hint = h('p', { class: 'note' }, T('voiceHint'));
    // Lot AL (A07-26) : « Suivant » est là dès le début. Un enfant qui ne fait pas de son continue sa séance, sans jugement.
    const nextBtn = btn(T('next'), () => go(3), 'primary');
    const micro = creerMicro();
    let quitte = false;
    let finished = false;
    let voicedMs = 0;
    let lastFrame = 0;
    const couper = () => Promise.resolve(micro.fermer()).catch(() => noter('caught_micro_deja_coupe'));
    // Lot AL (A07-27) : étape ou atelier quitté, le micro est coupé, même si le téléphone ne le donne qu'après.
    finEtape = () => { quitte = true; finished = true; couper(); };
    const finish = async (why) => {
      if (finished) return;
      finished = true;
      await couper();
      if (quitte) return;
      if (why === 'mic') { hint.textContent = T('voiceMicOff'); return; }
      balloon.classList.add('full');
      sayBravo();
      nextBtn.hidden = true;
      nextBtn.after(autoNext(() => go(3), { delay: 2500 }));
    };
    const begin = async () => {
      startBtn.hidden = true;
      hint.textContent = T('voiceHint');
      try {
        await micro.ecouter({
          onLevel: (level) => {
            if (finished) return;
            balloon.style.transform = `scale(${0.7 + Math.min(1, level) * 1.1})`;
            const now = performance.now();
            if (lastFrame && level > 0.25) voicedMs += now - lastFrame;
            lastFrame = now;
            if (voicedMs > 1400) finish('voiced');
          },
        });
      } catch {
        noter('clinic_mic_failed');
        finish('mic');
      }
    };
    const startBtn = btn(T('start'), begin, 'primary');
    stage.replaceChildren(
      h('h3', {}, T('voiceTitle')),
      h('p', { class: 'note' }, T('voiceHint')),
      h('div', { class: 'clinic-balloon-row' }, balloon),
      hint,
      h('div', { class: 'row center' }, startBtn, nextBtn));
  }

  function balloonsPhase() {
    let popped = 0;
    const row = h('div', { class: 'clinic-balloons' });
    const done = h('p', { class: 'clinic-question' }, '');
    const again = btn(T('again'), () => ctx.open('daily'), 'primary');
    again.hidden = true;
    for (let i = 0; i < 3; i += 1) {
      const b = h('button', { type: 'button', class: 'clinic-balloon small' }, '🎈');
      b.onclick = () => {
        if (b.classList.contains('pop')) return;
        b.classList.add('pop');
        playBeep();
        popped += 1;
        if (popped >= 3) {
          done.textContent = T('bravo');
          again.hidden = false;
          setSetting('clinicSeance', { day: dayKey(), at: Date.now() }).catch(() => noter('clinic_session_save_failed'));
          sayBravo();
        }
      };
      row.append(b);
    }
    stage.replaceChildren(
      h('h3', {}, T('balloons')),
      h('p', { class: 'note' }, T('balloonsHint')),
      row,
      done,
      h('div', { class: 'row center' }, again));
  }

  root.demarrer = () => go(0);
  return root;
}

// ---------- Pépite 25 : OK Stop (le coffre qui s'ouvre et se ferme) ----------
function stopTool(ctx) {
  const { T } = ctx;
  const chest = h('button', { type: 'button', class: 'clinic-chest' }, '📦');
  const label = h('p', { class: 'clinic-question' }, '');
  const pointsEl = h('p', { class: 'note' }, T('stopPoints', { n: 0 }));
  const againRow = h('div', { class: 'row center' });
  let points = 0;
  let phase = 'idle';
  let closedTaps = 0;
  let cycles = 0;
  let timer = 0;
  let token = 0;

  const setOpen = (open) => {
    phase = open ? 'open' : 'closed';
    chest.classList.toggle('open', open);
    chest.classList.toggle('closed', !open);
    label.textContent = open ? T('stopOpen') : T('stopClosed');
    if (!open) direFerme(); // Lot AL (A07-68) : la voix annonce la fermeture, comme la fiche de préparation le promet
  };
  // Lot AL (A07-64) : la phrase seule, sans « ⏸️ » que certains téléphones lisent « bouton pause ».
  // 11.07 (réponse 3) : en darija, « مسدود. نحبس. » (deux mots enregistrés) tant que la phrase entière n'a pas son enregistrement.
  const direFerme = () => {
    const phrase = T('stopClosed').replace(/^[^\p{L}]+/u, '');
    speak(ctx.lang === 'dr' ? avecSon(phrase, 'مسدود. نحبس.') : phrase);
  };

  const cycle = () => {
    if (!chest.isConnected) return;
    const mine = ++token;
    closedTaps = 0;
    setOpen(true);
    timer = setTimeout(() => {
      if (mine !== token || !chest.isConnected) return;
      setOpen(false);
      timer = setTimeout(() => {
        if (mine !== token || !chest.isConnected) return;
        cycles += 1;
        if (cycles >= 3) {
          phase = 'done';
          label.textContent = T('stopEnd');
          againRow.replaceChildren(btn(T('again'), () => ctx.show(() => stopTool(ctx)), 'primary'));
          sayBravo();
        } else {
          cycle();
        }
      }, 4000);
    }, 4000 + Math.random() * 6000);
  };

  chest.onclick = () => {
    if (phase === 'open') {
      points += 1;
      pointsEl.textContent = T('stopPoints', { n: points });
      playBeep();
      chest.classList.remove('bump');
      void chest.offsetWidth;
      chest.classList.add('bump');
    } else if (phase === 'closed' && closedTaps === 0) {
      closedTaps += 1;
      direFerme();
    }
  };
  ctx.onLeave(() => { token += 1; clearTimeout(timer); });

  const root = ctx.shell(T('stop'), T('stopSub'), chest, label, pointsEl, againRow,
    h('p', { class: 'note' }, T('localNote')));
  root.demarrer = cycle;
  return root;
}

// ---------- Pépite 27 : l'Attrape-Signes ----------
const signLetters = () => pickContent(['A', 'B', 'D', 'M', 'N', 'T', 'S', 'K', 'Z', 'R'], ['ا', 'ب', 'د', 'م', 'ن', 'ت', 'س', 'ك', 'ز', 'ر']);
const SIGN_ROUNDS = 5;

function signVariants(target) {
  const variants = [];
  const seen = new Set([target.join('')]);
  while (variants.length < 3) {
    const copy = [...target];
    const at = Math.floor(Math.random() * copy.length);
    const next = pick(signLetters().filter((l) => l !== copy[at]));
    copy[at] = next;
    const key = copy.join('');
    if (!seen.has(key)) { seen.add(key); variants.push(copy); }
  }
  return variants;
}

function signsTool(ctx) {
  const { T } = ctx;
  const stage = h('div', { class: 'clinic-stage' });
  const root = ctx.shell(T('signs'), T('signsSub'), stage);
  let round = 0;

  const drawRound = () => {
    if (!root.isConnected) return;
    if (round >= SIGN_ROUNDS) {
      stage.replaceChildren(
        h('h3', {}, T('bravo')),
        h('div', { class: 'row center' }, btn(T('again'), () => ctx.open('signs'), 'primary')));
      sayBravo();
      return;
    }
    const length = 2 + Math.floor(Math.random() * 3);
    const target = Array.from({ length }, () => pick(signLetters()));
    const board = choiceBoard({
      choices: [{ letters: target, id: `s-${round}`, correct: true }, ...signVariants(target).map((letters, i) => ({ letters, id: `v-${round}-${i}`, correct: false }))]
        .map((c) => ({ ...c, render: () => h('span', { class: 'clinic-signs' }, c.letters.join(' ')) })),
      cols: 2,
      gameId: 'clinic-signs',
      onAnswer: () => {
        round += 1;
        nextRow.hidden = false;
        nextRow.replaceChildren(autoNext(drawRound));
      },
    });
    const nextRow = h('div', { class: 'row center' });
    nextRow.hidden = true;
    stage.replaceChildren(
      h('p', { class: 'note' }, T('signsRound', { n: round + 1, total: SIGN_ROUNDS })),
      h('h3', {}, T('signsFind', { letters: target.join(' ') })),
      board,
      nextRow);
    speak(target.join(' '), { lang: inArabic() ? 'ar' : 'fr', rate: 0.8 });
  };

  root.demarrer = drawRound;
  return root;
}

// ---------- Pépite 12 : mon cahier de vie → cahier-de-vie.js ----------

// ---------- Pépite 19 : où j'ai mal ? ----------
const PAIN_ZONES = [
  { id: 'head', emoji: '🧑', key: 'painHead', ar: 'راسي كيضرني' },
  { id: 'belly', emoji: '🫃', key: 'painBelly', ar: 'كرشي كيضرني' },
  { id: 'teeth', emoji: '🦷', key: 'painTeeth', ar: 'سناني كيضروني' },
  { id: 'throat', emoji: '🗣️', key: 'painThroat', ar: 'حلقي كيضرني' },
  { id: 'ears', emoji: '👂', key: 'painEars', ar: 'ودنيا كيضروني' },
  { id: 'leg', emoji: '🦵', key: 'painLeg', ar: 'رجلي كيضرني' },
];
// En darija, le mot écrit est celui du son enregistré (A07-33). Avant, « قوي » était écrit et « بزاف » était dit.
const PAIN_FACES = [
  { emoji: '🙂', key: 'pain1', ar: 'شوية', dr: 'chwiya' },
  { emoji: '😕', key: 'pain2', ar: 'نص نص', dr: 'noss noss' },
  { emoji: '😣', key: 'pain3', ar: 'بزاف', dr: 'bezzaf' },
  { emoji: '😖', key: 'pain4', ar: 'بزاف بزاف', dr: 'bezzaf bezzaf' },
  { emoji: '😭', key: 'pain5', ar: 'بزاف بزاف بزاف', dr: 'bezzaf bezzaf bezzaf' },
];

function painTool(ctx) {
  const { T } = ctx;
  const stage = h('div', { class: 'clinic-stage' });
  const root = ctx.shell(T('pain'), T('painSub'), stage);
  const force = (face) => (ctx.lang === 'dr' ? formatDarijaText(face) : T(face.key));
  const dire = (zone, face = null) => {
    if (ctx.lang === 'dr') { speak(face ? `${zone.ar}. ${face.ar}.` : zone.ar, { lang: 'ar' }); return; }
    // Lot AL (A07-35) : en anglais, espagnol… toute la phrase est dans la langue de l'enfant.
    if (aSesMots(ctx.lang)) { speak(`${motDit('J’ai mal', ctx.lang)}: ${T(zone.key)}.${face ? ` ${T(face.key)}.` : ''}`, { lang: ctx.lang }); return; }
    speak(`J’ai mal : ${T(zone.key)}.${face ? ` C’est ${T(face.key)}.` : ''}`);
  };

  const drawZones = () => {
    const grid = h('div', { class: 'clinic-grid' });
    PAIN_ZONES.forEach((zone) => {
      const b = h('button', { type: 'button', class: 'clinic-card' },
        // Lot AL (A07-32) : le ventre était montré par un cœur. Il prend l'image du mot « ventre » du catalogue.
        zone.id === 'belly' ? renderVisual({ emoji: zone.emoji, fr: 'Ventre' }, { button: false })
          : h('span', { class: 'clinic-big-emoji', 'aria-hidden': 'true' }, zone.emoji),
        h('span', { class: 'label' }, T(zone.key)));
      b.onclick = () => {
        dire(zone);
        drawFaces(zone);
      };
      grid.append(b);
    });
    stage.replaceChildren(h('h3', {}, T('painWhere')), grid);
  };

  const drawFaces = (zone) => {
    const row = h('div', { class: 'clinic-faces' });
    PAIN_FACES.forEach((face) => {
      const b = h('button', { type: 'button', class: 'clinic-face' },
        h('span', { class: 'clinic-big-emoji', 'aria-hidden': 'true' }, face.emoji),
        h('small', {}, force(face)));
      b.onclick = () => {
        dire(zone, face);
        stage.replaceChildren(
          h('h3', {}, T('painSaid')),
          h('p', { class: 'clinic-question' }, `${zone.emoji} ${T(zone.key)} · ${face.emoji} ${force(face)}`),
          h('div', { class: 'row center' }, btn(T('again'), drawZones, 'primary')));
      };
      row.append(b);
    });
    stage.replaceChildren(h('h3', {}, T('painHow')), row);
  };

  drawZones();
  return root;
}

// ---------- Pépite 23 : l'ardoise magique ----------
function drawTool(ctx) {
  const { T } = ctx;
  const canvas = h('canvas', { class: 'clinic-canvas', width: 900, height: 620 });
  const colors = ['#222222', '#E53935', '#1E88E5', '#43A047', '#FDD835', '#D81B60'];
  const colorNames = ['Noir', 'Rouge', 'Bleu', 'Vert', 'Jaune', 'Rose']; // lus par les lecteurs d'écran, jamais « #FDD835 »
  let color = colors[0];
  let doigt = null; // Lot AL (A07-65) : le doigt qui dessine ; la paume ou un deuxième doigt ne trace rien
  let last = null;
  let aGarder = false; // un trait qui n'est pas encore dans le cahier de vie
  const g = canvas.getContext('2d');
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.lineWidth = 10;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  const pos = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * canvas.width) / rect.width,
      y: ((event.clientY - rect.top) * canvas.height) / rect.height,
    };
  };
  canvas.onpointerdown = (event) => {
    if (doigt !== null && event.isPrimary !== true) return;
    doigt = event.pointerId;
    aGarder = true;
    canvas.setPointerCapture(event.pointerId);
    last = pos(event);
    g.fillStyle = color;
    g.beginPath();
    g.arc(last.x, last.y, g.lineWidth / 2, 0, Math.PI * 2);
    g.fill();
  };
  canvas.onpointermove = (event) => {
    if (event.pointerId !== doigt) return;
    const p = pos(event);
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(last.x, last.y);
    g.lineTo(p.x, p.y);
    g.stroke();
    last = p;
  };
  const lever = (event) => { if (event.pointerId === doigt) { doigt = null; last = null; } };
  canvas.onpointerup = lever;
  canvas.onpointercancel = lever;

  const swatches = h('div', { class: 'clinic-colors' }, colors.map((c, index) => {
    const b = h('button', { type: 'button', class: `clinic-swatch${c === color ? ' active' : ''}`, 'aria-label': colorNames[index] });
    b.style.background = c;
    b.onclick = () => {
      color = c;
      swatches.querySelectorAll('.clinic-swatch').forEach((s) => s.classList.toggle('active', s === b));
    };
    return b;
  }));
  const flash = h('p', { class: 'note', role: 'status' }, '');
  const clear = () => {
    aGarder = false;
    garde = false;
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, canvas.width, canvas.height);
  };
  // Lot AL (A07-31) : chaque dessin a sa ligne et se revoit dans « Mon cahier de vie ». Avant, le suivant effaçait le précédent et aucun ne se voyait.
  let enCours = false;
  let garde = false; // le dessin affiché est déjà gardé
  const keep = async () => {
    if (enCours) return;
    if (!aGarder) { flash.textContent = garde ? T('lifeSaved') : T('drawHint'); return; }
    enCours = true;
    aGarder = false;
    try {
      const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', 0.9); });
      if (!blob) throw new Error('image vide');
      await putLifeBook({ slot: `dessin-${Date.now()}`, day: dayKey(), updatedAt: Date.now(), photoBlob: blob });
      garde = true;
      flash.textContent = T('lifeSaved');
    } catch {
      aGarder = true;
      noter('drawing_save_failed');
      flash.textContent = 'Pas enregistré. Réessayez.';
    }
    enCours = false;
  };

  return ctx.shell(T('draw'), T('drawSub'),
    h('p', { class: 'note' }, T('drawHint')),
    swatches,
    h('div', { class: 'clinic-canvas-wrap' }, canvas),
    h('div', { class: 'row center' }, btn(T('drawClear'), clear, 'ghost'), btn(T('drawSave'), keep, 'primary')),
    flash);
}

// ---------- Pépite 33 : cartes d'urgence ----------
const URGENT_CARDS = [
  ['🆘', 'Aide-moi', '3awnouni', 'ساعدوني'],
  ['😣', 'J’ai mal', 'Kaydarni', 'كيضرني'],
  ['😨', 'J’ai peur', 'Khayef', 'خايف'],
  ['💧', 'Eau', 'Lma', 'الماء'],
  ['🚽', 'Toilettes', 'Twalit', 'طواليط'],
  ['👩', 'Maman', 'Mama', 'ماما'],
  ['👨', 'Papa', 'Baba', 'بابا'],
  ['🤗', 'Câlin', '3enqa', 'عناق'],
  ['🍞', 'Manger', 'Makla', 'ماكلة'],
  ['🥤', 'Boire', 'Chorb', 'شرب'],
  ['😴', 'Dormir', 'N3es', 'نعس'],
  ['🌿', 'Calme', 'Hadi', 'هادي'],
  ['✅', 'Oui', 'Iyeh', 'إيه'],
  ['❌', 'Non', 'La', 'لا'],
  ['✋', 'Stop', '7bess', 'حبس'], // 11.07 (réponse 12) : « وقف » reste « Debout »
  ['⏸️', 'Pause', 'Rta7', 'رتاح'],
  ['🎧', 'Casque', 'Kask', 'الكاسك'],
  ['🥵', 'Chaud', 'Skhoun', 'سخون'],
  ['🥶', 'Froid', 'Bared', 'بارد'],
  ['🤒', 'Malade', 'Mrid', 'مريض'],
  ['🩺', 'Docteur', 'Tbib', 'الطبيب'],
  ['⏳', 'Attends', 'Tsenn', 'تسنى'],
  ['🔁', 'Encore', 'Zid', 'زيد'],
  ['✔️', 'Fini', 'Sala', 'سالا'],
];

function urgentTool(ctx) {
  const { T } = ctx;
  // Lot AL (A07-34, A07-35) : le mot écrit est le mot dit. La liste ci-dessus n'a que la darija ; l'arabe vient de la traduction, les autres langues des cartes.
  const mot = (fr) => (ctx.lang === 'ar' ? arabicText(fr, 'ar') : motAtelier(fr, ctx.lang));
  const grid = h('div', { class: 'clinic-urgent' }, URGENT_CARDS.map(([emoji, fr, drUrgent, arUrgent]) => {
    const [ar, dr] = (ctx.lang === 'dr' && GAME_WORDS_DR[normWord(fr)]) || [arUrgent, drUrgent]; // Lot AK : en darija, le mot des cartes et des jeux
    const b = h('button', { type: 'button', class: 'clinic-urgent-card' },
      h('span', { class: 'clinic-big-emoji', 'aria-hidden': 'true' }, emoji),
      h('span', { class: 'label' }, ctx.lang === 'dr' ? (formatDarijaText({ ar, dr }) || fr) : mot(fr)));
    b.onclick = () => {
      if (ctx.lang === 'dr') speak(ar, { lang: 'ar' });
      else if (aSesMots(ctx.lang)) speak(motDit(fr, ctx.lang), { lang: ctx.lang });
      else speak(fr);
    };
    return b;
  }));
  return ctx.shell(T('urgent'), T('urgentSub'), h('p', { class: 'note' }, T('urgentHint')), grid);
}
