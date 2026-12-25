// kid-requests.js — les trois raccourcis de l'enfant et la grande carte « Pause / Aide ».
// Lot L (L1.1 et L1.2). Tout reste dans le téléphone : aucune requête, aucun son surprise.
// API exportée : REQUESTS, requestCardFor, requestSpeech, sanitizeShortcuts, setupKidShortcuts, paintKidShortcuts, openRequestCard, kidShortcutsSettingsBox.
// Tests : tools/test-lot-al-a20.mjs, tools/test-design-l.mjs.
import { h, wordDir } from './util.js';
import { recordingFor, sayCard, speak } from '../speech.js';
import { renderVisual } from './visuals.js';
import { recordUtterance, flushUtteranceLogs } from './utterance-log.js';
import { openCalm } from './calm.js';
import { tx } from './section-i18n.js';
import { lotLText } from './lot-l-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { formatDarijaText, htmlDirFor, isAmazighLang, isExtraLang, porteSonMot } from './languages.js';
import { amazighVoiceFor } from './voice-packs.js';
import { wantsArabic } from './ecran-arabe.js';
import { enLangue } from './textes-enfant-monde.js';
import { enregistrer } from './enregistrer.js';

const SETTING_KEY = 'kidShortcuts';
const DEFAULT_CHOICES = ['toilets', 'pause', 'aide'];
const ALLOWED = ['toilets', 'pause', 'aide', 'mal', 'calme', 'boire'];
// Ordre fixe dans la rangée : un raccourci choisi ne bouge jamais de place selon la sélection.
const ORDER = { toilets: 1, pause: 2, aide: 3, mal: 4, calme: 5, boire: 6 };

// Les quatre demandes qui ouvrent une grande carte. « Toilettes » et « Calme » gardent
// leur comportement existant (comptage, coin calme) : on ne les duplique pas.
// cardIds : la carte de Parler qui dit la même chose (son image, sa voix, celle du parent). Lot AL (A20-01) : cherchée par son
// identifiant, jamais par un morceau de mot : « J’ai mal » trouvait « J’ai faim ».
// say : la phrase dite, en français, en darija et en arabe. dr / drLat : le mot écrit en darija, selon l'écriture choisie.
export const REQUESTS = {
  pause: {
    label: 'Pause', dr: 'نرتاح', drLat: 'Nerta7', emoji: '⏸️', cardIds: ['w-besoins-pause'],
    say: ['J’ai besoin d’une pause', 'بغيت نرتاح', 'أحتاج إلى استراحة'],
  },
  aide: {
    label: 'Aide', dr: 'عاوني', drLat: '3awnni', emoji: '🤝', cardIds: ['c-base-aide-moi'],
    say: ['Aide-moi, s’il te plaît', 'عاوني عافاك', 'ساعدني من فضلك'],
  },
  mal: {
    label: 'J’ai mal', dr: 'كيضرني', drLat: 'Kayderni', emoji: '🤕', cardIds: ['c-base-j-ai-mal'],
    say: ['J’ai mal', 'كيضرني', 'يوجعني'],
  },
  boire: {
    label: 'Boire', dr: 'نشرب', drLat: 'Nchreb', emoji: '💧', cardIds: ['c-actions-boire'],
    say: ['Je veux boire', 'بغيت نشرب', 'أريد أن أشرب'],
  },
};

const darijaWord = (request) => formatDarijaText({ ar: request.dr, dr: request.drLat });
// Lot AL (A20-13, A20-36) : en darija, le mot écrit est celui que la voix dit, dans l'écriture choisie par la famille.
const labelOf = (id, lang) => {
  if (id === 'toilets') return lang === 'dr' ? formatDarijaText({ ar: 'طواليط', dr: 'Twalit' }) : lang === 'ar' ? 'المرحاض' : 'Toilettes';
  if (lang === 'dr' && REQUESTS[id]) return darijaWord(REQUESTS[id]);
  if (id === 'calme') return lotLText('calm', lang);
  return lotLText(id === 'pause' ? 'pause' : id === 'aide' ? 'help' : id === 'mal' ? 'pain' : 'drink', lang);
};

// La carte de la demande : la carte de départ si elle porte encore son mot, sinon une carte du parent qui a exactement le même mot.
// Une carte cachée ou réécrite (« J’ai mal » devenu autre chose) ne sert pas : l'image et la voix diraient autre chose que le mot.
export function requestCardFor(kind, cards = []) {
  const ids = REQUESTS[kind]?.cardIds || [];
  const same = (cards || []).filter((card) => card && !card.hidden && ids.some((id) => porteSonMot(card, id)));
  return same.find((card) => ids.includes(card.id) || ids.includes(card.wordId)) || same[0] || null;
}

// Ce que la voix dit : { card } (la carte, avec la voix du parent si elle existe) ou { text, lang }.
// Lot AL (A20-12) : en anglais, espagnol…, c'est le mot écrit à l'écran, dans sa langue ; avant, une voix anglaise lisait « J’ai mal ».
export function requestSpeech(kind, lang, card = null) {
  const request = REQUESTS[kind];
  if (isAmazighLang(lang)) return card && amazighVoiceFor(lang, card.id) ? { card } : { text: request.say[0], lang: 'fr' };
  if (card && (lang === 'fr' || recordingFor(card, lang))) return { card };
  if (lang === 'dr') return { text: request.say[1], lang: 'ar' };
  if (lang === 'ar') return { text: request.say[2], lang: 'ar' };
  return isExtraLang(lang) ? { text: labelOf(kind, lang), lang } : { text: request.say[0], lang: 'fr' };
}

let current = [...DEFAULT_CHOICES];
let primed = false; // v10.82 : valeur déjà lue dans la transaction de démarrage (app.js FIRST_KEYS)
let appRef = null;

function ensureButton(id, kind) {
  let button = document.getElementById(id);
  if (button) return button;
  button = h('button', { type: 'button', id, class: 'util kid-shortcut', 'data-kind': kind },
    h('span', { class: 'kid-ico', 'aria-hidden': 'true' }, REQUESTS[kind]?.emoji || '•'),
    h('span', { class: 'util-label' }));
  const rail = document.querySelector('.util-rail');
  const lock = document.getElementById('lock');
  if (rail) rail.insertBefore(button, lock);
  return button;
}

export function paintKidShortcuts() {
  const state = appRef?.state;
  const lang = state?.lang || 'fr';
  const parent = state?.parent === true;
  const rail = document.querySelector('.util-rail');
  if (!rail) return;
  const dir = htmlDirFor(lang); // la darija en lettres latines se lit de gauche à droite (A20-36)
  const toilet = document.getElementById('toilet');
  const calm = document.getElementById('calm');
  const lock = document.getElementById('lock');
  if (lock) lock.style.order = '9';

  // En mode parent, on ne cache jamais un outil : l'adulte garde Toilettes et Coin calme,
  // et les grandes cartes de demande ne s'affichent pas dans la rangée.
  const visible = parent ? new Set(['toilets']) : new Set(current);

  if (toilet) {
    const on = visible.has('toilets');
    toilet.classList.toggle('kid-shortcut', on);
    toilet.dataset.kind = 'toilets';
    toilet.style.order = String(ORDER.toilets);
    toilet.hidden = !on;
    toilet.setAttribute('dir', dir);
  }
  if (calm) {
    const on = visible.has('calme');
    // Lot L (L1.1) : dans la rangée de l'enfant, Coin calme n'apparaît que s'il est choisi ;
    // il reste joignable en un toucher depuis la carte Pause. En mode parent, on ne cache
    // jamais un outil : l'adulte le garde toujours visible.
    calm.hidden = !on && !parent;
    calm.classList.toggle('kid-shortcut', on);
    calm.style.order = String(ORDER.calme);
    calm.setAttribute('dir', dir);
  }

  const dynamic = {
    pause: ensureButton('kid-pause', 'pause'),
    aide: ensureButton('kid-aide', 'aide'),
    mal: ensureButton('kid-mal', 'mal'),
    boire: ensureButton('kid-boire', 'boire'),
  };
  Object.entries(dynamic).forEach(([kind, button]) => {
    const on = visible.has(kind);
    button.style.order = String(ORDER[kind]);
    button.hidden = !on;
    button.classList.toggle('kid-shortcut', on);
    button.setAttribute('dir', dir);
    button.querySelector('.util-label').textContent = labelOf(kind, lang);
    button.setAttribute('aria-label', labelOf(kind, lang));
    button.onclick = on ? () => openRequestCard(kind, button) : null;
  });
}

// Toujours trois raccourcis différents. Lot AL (A20-15) : une place vide ou en double est complétée, les autres choix restent.
export function sanitizeShortcuts(list) {
  const clean = Array.isArray(list) ? list.filter((id) => ALLOWED.includes(id)) : [];
  return [...new Set([...clean, ...DEFAULT_CHOICES])].slice(0, 3);
}

export async function loadKidShortcuts() {
  try {
    const db = await import('../db.js');
    current = sanitizeShortcuts(await db.getSetting(SETTING_KEY));
  } catch {
    // Lot AL (A20-24) : une lecture ratée garde les raccourcis déjà affichés ; ils ne reviennent pas à ceux de départ.
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'kid_shortcuts_read_failed', { module: 'modules/kid-requests.js', sev: 'warn' });
  }
  primed = true;
  return current;
}

// v10.82 : la valeur est lue avec les autres réglages du premier écran, dans la même
// transaction (FIRST_KEYS dans app.js). Au démarrage, le semis des cartes écrit en
// arrière-plan et bloquait une lecture de plus (~1,4 s sur WebKit) : l'accueil attendait.
// La valeur pré-lue est utilisée telle quelle, donc les trois choix ne sautent pas.
export function primeKidShortcuts(value) {
  current = sanitizeShortcuts(value);
  primed = true;
}

export async function setupKidShortcuts(app) {
  appRef = app;
  // Lecture terminée avant le premier rendu : les trois choix ne « sautent » pas à l'écran.
  // Si la valeur vient déjà de la transaction de démarrage, on ne relit pas la base ici.
  if (!primed) await loadKidShortcuts();
  paintKidShortcuts();
  const repaint = () => { void loadKidShortcuts().then(paintKidShortcuts); };
  // renderAll() envoie « kalimati-parent » à chaque dessin : langue et écriture changées comprises.
  document.addEventListener('kalimati-parent', paintKidShortcuts);
  document.addEventListener('kalimati-kid-shortcuts', repaint);
  window.addEventListener('resize', paintKidShortcuts, { passive: true });
}

export async function saveKidShortcuts(list) {
  const chosen = sanitizeShortcuts(list);
  const db = await import('../db.js');
  await db.setSetting(SETTING_KEY, chosen);
  current = chosen;
  document.dispatchEvent(new CustomEvent('kalimati-kid-shortcuts'));
  return chosen;
}

// Grande carte plein écran : une image, un mot géant, la voix, « Redire » et « Fermer ».
export function openRequestCard(kind, from = null) {
  const request = REQUESTS[kind];
  if (!request) return null;
  const lang = appRef?.state?.lang || 'fr';
  const word = labelOf(kind, lang);
  const under = darijaWord(request);
  const card = requestCardFor(kind, appRef?.state?.cards);

  const say = () => {
    try {
      const said = requestSpeech(kind, lang, card);
      if (said.card) sayCard(said.card, lang);
      else speak(said.text, { lang: said.lang });
    } catch {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'kid_request_say_failed', { module: 'modules/kid-requests.js', sev: 'warn' });
    }
  };

  const close = () => {
    layer.remove();
    document.removeEventListener('keydown', onKey);
    if (from && typeof from.focus === 'function') from.focus({ preventScroll: true });
  };
  const onKey = (event) => { if (event.key === 'Escape') close(); };

  let touchY = null;
  const layer = h('div', {
    class: 'kid-request', role: 'dialog', 'aria-modal': 'true', 'aria-label': word,
    dir: htmlDirFor(lang),
    ontouchstart: (e) => { touchY = e.touches?.[0]?.clientY ?? null; },
    ontouchend: (e) => {
      const endY = e.changedTouches?.[0]?.clientY;
      if (touchY !== null && endY !== undefined && endY - touchY > 80) close();
      touchY = null;
    },
  },
  h('div', { class: 'kid-request-visual', 'aria-hidden': 'true' },
    card ? renderVisual({ visualKey: card.visualKey, emoji: card.emoji, label: card.fr, gram: card.gram, lexicon: card.lexicon, wordId: card.wordId || card.id }, { button: false })
      : h('span', { class: 'kid-request-emoji' }, request.emoji)),
  h('p', { class: 'kid-request-word' }, word),
  under === word ? null : h('p', { class: 'kid-request-sub', dir: wordDir(under), lang: 'ar' }, under),
  h('div', { class: 'kid-request-actions' },
    h('button', { type: 'button', class: 'kid-request-say', onclick: say }, `🔊 ${lang === 'ar' ? 'إعادة' : lang === 'dr' ? formatDarijaText({ ar: 'عاود', dr: '3awed' }) : enLangue(lang, 'redire', 'Redire')}`),
    kind === 'pause' ? h('button', { type: 'button', class: 'kid-request-calm', onclick: () => { close(); openCalm(lang); } }, `🌈 ${lotLText('calm', lang)}`) : null,
    h('button', { type: 'button', class: 'kid-request-close', onclick: close }, `${tx('close', lang) || lotLText('close', lang)}`)));

  document.body.append(layer);
  document.addEventListener('keydown', onKey);
  say();
  try {
    recordUtterance({ cards: [{ id: `req-${kind}`, wordId: `req-${kind}`, fr: request.label }], source: 'enfant', mode: 'carte', lang, page: 'phrase' });
    // La demande part tout de suite dans le journal local (pas d'attente de 5 s).
    flushUtteranceLogs().catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'kid_request_log_failed', { module: 'modules/kid-requests.js', sev: 'warn' }));
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'kid_request_log_failed', { module: 'modules/kid-requests.js', sev: 'warn' });
  }
  layer.querySelector('.kid-request-close')?.focus({ preventScroll: true });
  return { close };
}

// Réglage parent : trois menus parmi six, gardés dans les réglages locaux.
export function kidShortcutsSettingsBox(app) {
  const lang = app?.state?.lang || 'fr';
  const build = (index) => {
    const select = h('select', { class: 'kid-shortcut-select', 'aria-label': `Raccourci ${index + 1}` },
      ALLOWED.map((id) => h('option', { value: id }, labelOf(id, wantsArabic(lang) ? lang : 'fr'))));
    select.value = current[index] || DEFAULT_CHOICES[index];
    return select;
  };
  const selects = [build(0), build(1), build(2)];
  const status = h('span', { class: 'note', role: 'status' });
  return h('details', { class: 'card-box', id: 'kid-shortcuts-settings' },
    h('summary', {}, '🧩 Raccourcis de l’enfant (trois choix)'),
    h('div', { class: 'stack' },
      h('p', { class: 'note' }, 'Ces trois raccourcis restent au même endroit, en haut de l’écran. Le compteur Toilettes 0/4 reste réservé au parent.'),
      h('div', { class: 'row wrap' }, selects),
      h('div', { class: 'row' },
        h('button', {
          type: 'button', class: 'btn primary',
          onclick: async () => {
            const chosen = selects.map((s) => s.value);
            // Lot AL (A20-15) : le même raccourci choisi deux fois effaçait les trois choix, avec « enregistrés ✅ ».
            if (new Set(chosen).size < 3) { status.textContent = 'Choisissez trois raccourcis différents.'; return; }
            await enregistrer(() => saveKidShortcuts(chosen), { note: status, ok: 'Raccourcis enregistrés ✅', code: 'kid_shortcuts', module: 'modules/kid-requests.js' });
          },
        }, 'Enregistrer les raccourcis'),
        status),
      h('p', { class: 'note' }, 'Coin calme reste toujours accessible en un toucher depuis la carte Pause.')));
}
