// kid-requests.js — les trois raccourcis de l'enfant et la grande carte « Pause / Aide ».
// Lot L (L1.1 et L1.2). Tout reste dans le téléphone : aucune requête, aucun son surprise.
// API exportée : setupKidShortcuts, paintKidShortcuts, openRequestCard, kidShortcutsSettingsBox.
import { h } from './util.js';
import { sayCard, speak } from '../speech.js';
import { renderVisual } from './visuals.js';
import { recordUtterance, flushUtteranceLogs } from './utterance-log.js';
import { openCalm } from './calm.js';
import { tx } from './section-i18n.js';
import { lotLText } from './lot-l-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const SETTING_KEY = 'kidShortcuts';
const DEFAULT_CHOICES = ['toilets', 'pause', 'aide'];
const ALLOWED = ['toilets', 'pause', 'aide', 'mal', 'calme', 'boire'];
// Ordre fixe dans la rangée : un raccourci choisi ne bouge jamais de place selon la sélection.
const ORDER = { toilets: 1, pause: 2, aide: 3, mal: 4, calme: 5, boire: 6 };

// Les quatre demandes qui ouvrent une grande carte. « Toilettes » et « Calme » gardent
// leur comportement existant (comptage, coin calme) : on ne les duplique pas.
export const REQUESTS = {
  pause: {
    label: 'Pause', dr: 'نرتاح', ar: 'استراحة', emoji: '⏸️',
    say: ['J’ai besoin d’une pause', 'بغيت نرتاح', 'أحتاج إلى استراحة'],
  },
  aide: {
    label: 'Aide', dr: 'عاوني', ar: 'مساعدة', emoji: '🤝',
    say: ['Aide-moi, s’il te plaît', 'عاوني عفاك', 'ساعدني من فضلك'],
  },
  mal: {
    label: 'J’ai mal', dr: 'كيضرني', ar: 'يوجعني', emoji: '🤕',
    say: ['J’ai mal', 'كيضرني', 'يوجعني'],
  },
  boire: {
    label: 'Boire', dr: 'نشرب', ar: 'الشرب', emoji: '💧',
    say: ['Je veux boire', 'بغيت نشرب', 'أريد أن أشرب'],
  },
};

const labelOf = (id, lang) => {
  if (id === 'toilets') return lang === 'dr' ? 'بيت الما' : lang === 'ar' ? 'الحمام' : 'Toilettes';
  if (id === 'calme') return lotLText('calm', lang);
  return lotLText(id === 'pause' ? 'pause' : id === 'aide' ? 'help' : id === 'mal' ? 'pain' : 'drink', lang);
};

let current = [...DEFAULT_CHOICES];
let primed = false; // v10.82 : valeur déjà lue dans la transaction de démarrage (app.js FIRST_KEYS)
let appRef = null;
let trigger = null;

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
  const rtl = lang === 'dr' || lang === 'ar';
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
    toilet.setAttribute('dir', rtl ? 'rtl' : 'ltr');
  }
  if (calm) {
    const on = visible.has('calme');
    // Lot L (L1.1) : dans la rangée de l'enfant, Coin calme n'apparaît que s'il est choisi ;
    // il reste joignable en un toucher depuis la carte Pause. En mode parent, on ne cache
    // jamais un outil : l'adulte le garde toujours visible.
    calm.hidden = !on && !parent;
    calm.classList.toggle('kid-shortcut', on);
    calm.style.order = String(ORDER.calme);
    calm.setAttribute('dir', rtl ? 'rtl' : 'ltr');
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
    button.setAttribute('dir', rtl ? 'rtl' : 'ltr');
    button.querySelector('.util-label').textContent = labelOf(kind, lang);
    button.setAttribute('aria-label', labelOf(kind, lang));
    button.onclick = on ? () => openRequestCard(kind, button) : null;
  });
}

function sanitize(list) {
  const clean = Array.isArray(list) ? list.filter((id) => ALLOWED.includes(id)) : [];
  const unique = [...new Set(clean)].slice(0, 3);
  return unique.length === 3 ? unique : [...DEFAULT_CHOICES];
}

export async function loadKidShortcuts() {
  try {
    const db = await import('../db.js');
    current = sanitize(await db.getSetting(SETTING_KEY));
  } catch {
    current = [...DEFAULT_CHOICES];
  }
  primed = true;
  return current;
}

// v10.82 : la valeur est lue avec les autres réglages du premier écran, dans la même
// transaction (FIRST_KEYS dans app.js). Au démarrage, le semis des cartes écrit en
// arrière-plan et bloquait une lecture de plus (~1,4 s sur WebKit) : l'accueil attendait.
// La valeur pré-lue est utilisée telle quelle, donc les trois choix ne sautent pas.
export function primeKidShortcuts(value) {
  current = sanitize(value);
  primed = true;
}

export async function setupKidShortcuts(app) {
  appRef = app;
  // Lecture terminée avant le premier rendu : les trois choix ne « sautent » pas à l'écran.
  // Si la valeur vient déjà de la transaction de démarrage, on ne relit pas la base ici.
  if (!primed) await loadKidShortcuts();
  paintKidShortcuts();
  const repaint = () => { void loadKidShortcuts().then(paintKidShortcuts); };
  document.addEventListener('kalimati-parent', paintKidShortcuts);
  document.addEventListener('kalimati-kid-shortcuts', repaint);
  window.addEventListener('kalimati-lang', paintKidShortcuts);
  window.addEventListener('resize', paintKidShortcuts, { passive: true });
}

export async function saveKidShortcuts(list, app) {
  const chosen = sanitize(list);
  const db = await import('../db.js');
  await db.setSetting(SETTING_KEY, chosen);
  current = chosen;
  if (app) app.state.kidShortcuts = chosen;
  document.dispatchEvent(new CustomEvent('kalimati-kid-shortcuts'));
  return chosen;
}

// Grande carte plein écran : une image, un mot géant, la voix, « Redire » et « Fermer ».
export function openRequestCard(kind, from = null) {
  const request = REQUESTS[kind];
  if (!request) return null;
  trigger = from;
  const lang = appRef?.state?.lang || 'fr';
  const rtl = lang === 'dr' || lang === 'ar';
  const phrase = lang === 'dr' ? request.say[1] : lang === 'ar' ? request.say[2] : request.say[0];
  const word = labelOf(kind, lang);
  const card = appRef?.state?.cards?.find((c) => c.fr && new RegExp(request.label.split(' ')[0], 'i').test(c.fr)) || null;

  const say = () => {
    try {
      if (card && lang === 'fr') sayCard(card, lang);
      else speak(phrase, { lang: lang === 'dr' ? 'ar' : lang });
    } catch (error) {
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
    dir: rtl ? 'rtl' : 'ltr',
    ontouchstart: (e) => { touchY = e.touches?.[0]?.clientY ?? null; },
    ontouchend: (e) => {
      const endY = e.changedTouches?.[0]?.clientY;
      if (touchY !== null && endY !== undefined && endY - touchY > 80) close();
      touchY = null;
    },
  },
  h('div', { class: 'kid-request-visual', 'aria-hidden': 'true' },
    card ? renderVisual({ visualKey: card.visualKey, emoji: card.emoji, label: card.fr, gram: card.gram, lexicon: card.lexicon }, { button: false })
      : h('span', { class: 'kid-request-emoji' }, request.emoji)),
  h('p', { class: 'kid-request-word' }, word),
  request.dr === word ? null : h('p', { class: 'kid-request-sub', dir: 'rtl', lang: 'ar' }, request.dr),
  h('div', { class: 'kid-request-actions' },
    h('button', { type: 'button', class: 'kid-request-say', onclick: say }, `🔊 ${lang === 'ar' ? 'أعد' : lang === 'dr' ? 'عاود' : 'Redire'}`),
    kind === 'pause' ? h('button', { type: 'button', class: 'kid-request-calm', onclick: () => { close(); openCalm(lang); } }, `🌈 ${lotLText('calm', lang)}`) : null,
    h('button', { type: 'button', class: 'kid-request-close', onclick: close }, `${tx('close', lang) || lotLText('close', lang)}`)));

  document.body.append(layer);
  document.addEventListener('keydown', onKey);
  say();
  try {
    recordUtterance({ cards: [{ id: `req-${kind}`, wordId: `req-${kind}`, fr: request.label }], source: 'enfant', mode: 'carte', lang, page: 'phrase' });
    // La demande part tout de suite dans le journal local (pas d'attente de 5 s).
    void flushUtteranceLogs().catch(() => {});
  } catch (error) {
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
      ALLOWED.map((id) => h('option', { value: id }, labelOf(id, 'fr'))));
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
            await saveKidShortcuts(selects.map((s) => s.value), app);
            status.textContent = 'Raccourcis enregistrés ✅';
          },
        }, 'Enregistrer les raccourcis'),
        status),
      h('p', { class: 'note' }, lang === 'ar' ? '' : 'Coin calme reste toujours accessible en un toucher depuis la carte Pause.')));
}
