// Fichier : modules/focus-goals-ui.js
// Rôle : Lot X — écrans adultes « Objectifs de la période » et « Fiches conseils », carte d'accueil.
// Version : v10.93 (Lot X, L X-12, L X-13, L X-15, L X-17).
// Dépendances : db.js, util.js, ui-icons.js, languages.js, error-log.js, goals.js, focus-goals.js,
//   tips-cards.js, brief-i18n.js (textes), carnet-ui.js (bouton ＋ Noter), carnet-i18n.js.
// API exportée : openPeriodScreen, openTipsScreen, openTipCard, periodHomeCard.
// État partagé : réglages IndexedDB « focusGoals » et « pinnedTips ».
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans donnée personnelle.
// Tests : tools/e2e/lot-x-outils-pro.spec.mjs.

import * as db from '../db.js';
import { h, btn } from './util.js';
import { appIcon } from './ui-icons.js';
import { getDarijaScript } from './languages.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { GOALS } from './goals.js';
import {
  FOCUS_KEY, PINNED_KEY, FOCUS_FREQ, FOCUS_PLACE, MAX_FOCUS, MAX_PINNED,
  setFocus, removeFocus, normalizeFocus, activeFocus,
  pinTip, unpinTip, normalizePinned, activePinned,
} from './focus-goals.js';
import { TIPS, tipById, tipText } from './tips-cards.js';
import { briefT } from './brief-i18n.js';
import { carnetQuickButton } from './carnet-ui.js';

function warn(code, error) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'focus-goals-ui.js', sev: 'warn' });
}

async function resolveLang(fallback = null) {
  if (fallback && ['fr', 'dr', 'ar'].includes(fallback)) return fallback;
  try {
    const raw = await db.getSetting('lang');
    if (['fr', 'dr', 'ar'].includes(raw)) return raw;
  } catch (error) { warn('period_lang_failed', error); }
  return 'fr';
}

function dirOf(lang) {
  if (lang === 'ar') return 'rtl';
  if (lang === 'dr' && getDarijaScript() !== 'latin') return 'rtl';
  return 'ltr';
}

async function readSetting(key, fallback) {
  try {
    const raw = await db.getSetting(key);
    return raw === undefined || raw === null ? fallback : raw;
  } catch (error) {
    warn('period_read_failed', error);
    return fallback;
  }
}

const goalTitleOf = (goalId) => GOALS.find((goal) => goal.id === goalId)?.title || goalId;

export function focusSentence(item, lang, script) {
  const t = (key) => briefT(key, lang, script);
  return t('periodSentence', {
    goal: goalTitleOf(item.goalId),
    freq: t(`freq_${item.freq}`),
    place: t(`place_${item.place}`),
  });
}

function announceChange() {
  try { window.dispatchEvent(new CustomEvent('kalimati-period-changed')); } catch (error) { warn('period_announce_failed', error); }
}

function makeOverlay(lang, label) {
  const prevFocus = document.activeElement;
  const overlay = h('div', {
    class: 'lotx-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': label,
    dir: dirOf(lang),
  });
  const close = () => { overlay.remove(); prevFocus?.focus?.(); };
  overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
  document.body.append(overlay);
  return { overlay, close };
}

// ---------- Écran « Objectifs de la période » ----------
export async function openPeriodScreen({ lang = null, onChanged = null } = {}) {
  const currentLang = await resolveLang(lang);
  const script = getDarijaScript();
  const t = (key, vars) => briefT(key, currentLang, script, vars);
  const { overlay, close } = makeOverlay(currentLang, t('periodTitle'));
  const panel = h('div', { class: 'lotx-panel period-panel' });
  overlay.append(panel);
  let focus = normalizeFocus(await readSetting(FOCUS_KEY, []));
  let message = '';
  let undo = null; // { list, timer }
  const goalSel = h('select', { class: 'period-goal-select', 'aria-label': t('periodPick') },
    h('option', { value: '' }, t('periodPick')),
    GOALS.map((goal) => h('option', { value: goal.id }, `${goal.id} — ${goal.title}`)));
  const freqSel = h('select', { class: 'period-freq-select', 'aria-label': t('periodFreq') },
    FOCUS_FREQ.map((freq) => h('option', { value: freq }, t(`freq_${freq}`))));
  const placeSel = h('select', { class: 'period-place-select', 'aria-label': t('periodPlace') },
    FOCUS_PLACE.map((place) => h('option', { value: place }, t(`place_${place}`))));
  placeSel.value = 'partout';

  async function save(next, note = '') {
    focus = normalizeFocus(next);
    await db.setSetting(FOCUS_KEY, focus);
    message = note;
    if (onChanged) onChanged(focus);
    announceChange();
    draw();
  }

  function draw() {
    const active = activeFocus(focus);
    const rows = active.length ? active.map((item) => h('div', { class: 'period-row', 'data-goal': item.goalId },
      h('div', { class: 'period-row-main' },
        h('span', { class: 'period-marker' }, t('periodMarker')),
        h('span', { class: 'period-sentence' }, focusSentence(item, currentLang, script))),
      h('button', {
        type: 'button', class: 'btn ghost tiny period-remove', 'data-remove-goal': item.goalId,
        onclick: async () => {
          if (undo?.timer) clearTimeout(undo.timer);
          const before = focus.slice();
          undo = {
            list: before,
            timer: setTimeout(() => { undo = null; if (panel.isConnected) draw(); }, 5000),
          };
          await save(removeFocus(focus, item.goalId, { ts: Date.now() }), t('periodRemoved'));
        },
      }, t('periodRemove')))) : [h('p', { class: 'note period-empty' }, t('noFocus'))];

    const picker = h('div', { class: 'period-picker' },
      h('label', { class: 'field' }, h('span', {}, t('periodPick')), goalSel),
      h('label', { class: 'field' }, h('span', {}, t('periodFreq')), freqSel),
      h('label', { class: 'field' }, h('span', {}, t('periodPlace')), placeSel),
      h('button', {
        type: 'button', class: 'btn primary period-add',
        onclick: async () => {
          if (!goalSel.value) return;
          const exists = active.some((item) => item.goalId === goalSel.value);
          if (!exists && active.length >= MAX_FOCUS) { message = t('periodFull'); draw(); return; }
          const next = setFocus(focus, { goalId: goalSel.value, freq: freqSel.value, place: placeSel.value, since: new Date().toISOString().slice(0, 10) }, { ts: Date.now() });
          if (next === focus) { message = t('periodFull'); draw(); return; }
          await save(next, '');
        },
      }, t('periodAdd')));
    picker.querySelector('.field')?.setAttribute('aria-label', t('periodPick'));

    panel.replaceChildren(
      h('div', { class: 'row between lotx-head' },
        h('div', {}, h('h2', {}, t('periodTitle')), h('p', { class: 'note' }, t('periodSub'))),
        h('button', { type: 'button', class: 'btn ghost tiny lotx-close', 'aria-label': t('close'), onclick: close }, appIcon('x', 18))),
      h('div', { class: 'period-list' }, rows),
      undo ? h('div', { class: 'period-undo row wrap', role: 'status' },
        h('span', { class: 'note' }, message),
        h('button', {
          type: 'button', class: 'btn ghost tiny period-undo-btn',
          onclick: async () => {
            if (undo?.timer) clearTimeout(undo.timer);
            const restore = undo?.list || [];
            undo = null;
            await save(restore, '');
          },
        }, t('periodUndo'))) : (message ? h('p', { class: 'note', role: 'status' }, message) : null),
      active.length >= MAX_FOCUS ? h('p', { class: 'note period-full' }, t('periodFull')) : null,
      picker);
  }

  draw();
  return overlay;
}

// ---------- Fiche conseil (détail) ----------
export function buildTipCard(tip, lang, script, { onUnpin = null } = {}) {
  const variant = lang === 'ar' ? 'ar' : (lang === 'dr' ? (script === 'latin' ? 'dr' : 'dr-ar') : 'fr');
  const data = tipText(tip, variant);
  const t = (key, vars) => briefT(key, lang, script, vars);
  return h('article', { class: 'tip-card', 'data-tip': tip.id },
    h('div', { class: 'tip-card-head' },
      h('span', { class: 'tip-icon', 'aria-hidden': 'true' }, data.icon),
      h('h3', {}, data.title)),
    h('ul', { class: 'tip-points' }, data.points.map((point) => h('li', {}, point))),
    h('div', { class: 'tip-example' },
      h('strong', {}, t('tipExample')),
      h('p', {}, data.example)),
    onUnpin ? h('button', { type: 'button', class: 'btn ghost tiny tip-unpin', onclick: onUnpin }, t('tipUnpin')) : null);
}

export async function openTipCard(tipId, { lang = null } = {}) {
  const currentLang = await resolveLang(lang);
  const script = getDarijaScript();
  const tip = tipById(tipId);
  if (!tip) return null;
  const t = (key, vars) => briefT(key, currentLang, script, vars);
  const { overlay, close } = makeOverlay(currentLang, t('tipsTitle'));
  const panel = h('div', { class: 'lotx-panel tip-panel' },
    h('div', { class: 'row between lotx-head' },
      h('h2', {}, t('tipsTitle')),
      h('button', { type: 'button', class: 'btn ghost tiny lotx-close', 'aria-label': t('close'), onclick: close }, appIcon('x', 18))),
    buildTipCard(tip, currentLang, script));
  overlay.append(panel);
  return overlay;
}

// ---------- Écran « Fiches conseils » (épingler 3 fiches au plus) ----------
export async function openTipsScreen({ lang = null, onChanged = null } = {}) {
  const currentLang = await resolveLang(lang);
  const script = getDarijaScript();
  const t = (key, vars) => briefT(key, currentLang, script, vars);
  const { overlay, close } = makeOverlay(currentLang, t('tipsTitle'));
  const panel = h('div', { class: 'lotx-panel tips-panel' });
  overlay.append(panel);
  let pinned = normalizePinned(await readSetting(PINNED_KEY, []));
  let message = '';

  async function save(next, note = '') {
    pinned = normalizePinned(next);
    await db.setSetting(PINNED_KEY, pinned);
    message = note;
    if (onChanged) onChanged(pinned);
    announceChange();
    draw();
  }

  function draw() {
    const active = activePinned(pinned).map((item) => item.tipId);
    const cards = TIPS.map((tip) => {
      const isPinned = active.includes(tip.id);
      const card = buildTipCard(tip, currentLang, script);
      const toggle = h('button', {
        type: 'button', class: `btn tiny tip-pin${isPinned ? ' active' : ''}`, 'data-pin': tip.id,
        'aria-pressed': String(isPinned),
        onclick: async () => {
          if (isPinned) { await save(unpinTip(pinned, tip.id, { ts: Date.now() }), ''); return; }
          if (active.length >= MAX_PINNED) { message = t('tipMax'); draw(); return; }
          await save(pinTip(pinned, tip.id, { ts: Date.now() }), '');
        },
      }, isPinned ? t('tipPinned') : t('tipPin'));
      card.append(toggle);
      return card;
    });
    panel.replaceChildren(
      h('div', { class: 'row between lotx-head' },
        h('div', {}, h('h2', {}, t('tipsTitle')), h('p', { class: 'note' }, t('tipMax'))),
        h('button', { type: 'button', class: 'btn ghost tiny lotx-close', 'aria-label': t('close'), onclick: close }, appIcon('x', 18))),
      message ? h('p', { class: 'note', role: 'status' }, message) : null,
      h('div', { class: 'tips-list' }, cards));
  }

  draw();
  return overlay;
}

// ---------- Carte « Pour cette période » sur l'accueil (mode adulte seulement) ----------
export function periodHomeCard({ lang = null, onChanged = null } = {}) {
  let currentLang = lang || 'fr';
  const script = getDarijaScript();
  const t = (key, vars) => briefT(key, currentLang, script, vars);
  const box = h('section', { class: 'card-box period-home-card', 'data-lotx': 'period-home' });
  let focus = [];
  let pinned = [];

  const refresh = () => {
    const active = activeFocus(focus);
    const pinnedList = activePinned(pinned);
    const goalRows = active.length
      ? active.map((item) => h('p', { class: 'period-home-line', 'data-goal': item.goalId },
        h('span', { class: 'period-marker' }, t('periodMarker')),
        h('span', {}, focusSentence(item, currentLang, script))))
      : [h('p', { class: 'note period-home-empty' }, t('homeCardEmpty'))];
    const tipButtons = pinnedList.map((item) => {
      const tip = tipById(item.tipId);
      if (!tip) return null;
      const variant = currentLang === 'ar' ? 'ar' : (currentLang === 'dr' ? (script === 'latin' ? 'dr' : 'dr-ar') : 'fr');
      const title = tipText(tip, variant).title;
      return h('button', {
        type: 'button', class: 'btn ghost tiny period-home-tip', 'data-tip': tip.id,
        onclick: () => openTipCard(tip.id, { lang: currentLang }),
      }, `${tip.icon} ${title}`);
    }).filter(Boolean);
    const carnetBox = h('div', { class: 'period-home-carnet' }, carnetQuickButton({ lang: currentLang, onChanged: () => { if (onChanged) onChanged(); } }));
    // Consigne L X-15 : sans objectif de période ni fiche épinglée, la carte ne montre que « ＋ Noter ».
    if (!active.length && !pinnedList.length) {
      box.replaceChildren(carnetBox);
      return;
    }
    box.replaceChildren(
      h('div', { class: 'row between period-home-head' },
        h('h3', {}, t('homeCardTitle')),
        h('div', { class: 'row wrap period-home-actions' },
          h('button', {
            type: 'button', class: 'btn ghost tiny period-home-open', 'data-lotx': 'open-period',
            onclick: () => openPeriodScreen({ lang: currentLang, onChanged: (next) => { focus = next; refresh(); if (onChanged) onChanged(); } }),
          }, t('periodOpen')),
          h('button', {
            type: 'button', class: 'btn ghost tiny period-home-tips', 'data-lotx': 'open-tips',
            onclick: () => openTipsScreen({ lang: currentLang, onChanged: (next) => { pinned = next; refresh(); if (onChanged) onChanged(); } }),
          }, t('tipsTitle')))),
      h('div', { class: 'period-home-goals' }, goalRows),
      pinnedList.length ? h('div', { class: 'period-home-pinned' },
        h('p', { class: 'note' }, t('homeCardTips')),
        h('div', { class: 'row wrap' }, tipButtons)) : null,
      carnetBox);
  };

  const load = async () => {
    currentLang = await resolveLang(lang);
    focus = normalizeFocus(await readSetting(FOCUS_KEY, []));
    pinned = normalizePinned(await readSetting(PINNED_KEY, []));
    box.dir = dirOf(currentLang);
    refresh();
  };
  box.append(h('p', { class: 'note' }, '…'));
  load().catch((error) => { warn('period_home_failed', error); refresh(); });
  return box;
}
