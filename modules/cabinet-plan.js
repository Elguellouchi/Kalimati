// Fichier : modules/cabinet-plan.js
// Rôle : Lot X — envoyer un plan depuis le cabinet et recevoir/appliquer un plan côté famille.
// Version : v10.93 (Lot X, L X-14, L X-15, L X-17).
// Dépendances : db.js, util.js, ui-icons.js, languages.js, error-log.js, backup.js (deliverBackup),
//   focus-goals.js, plan-file.js, tips-cards.js, brief-i18n.js.
// API exportée : sendPlanButton, planImportBox.
// État partagé : réglages IndexedDB « focusGoals » et « pinnedTips ».
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans donnée personnelle.
// Tests : tools/test-lot-x.mjs, tools/e2e/lot-x-outils-pro.spec.mjs.

import * as db from '../db.js';
import { h, btn, dayKey } from './util.js';
import { getDarijaScript } from './languages.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { deliverBackup } from '../backup.js';
import { FOCUS_KEY, PINNED_KEY, normalizeFocus, normalizePinned } from './focus-goals.js';
import { buildPlan, readPlan, planFileName, applyPlanLists } from './plan-file.js';
import { tipById, tipText } from './tips-cards.js';
import { briefT } from './brief-i18n.js';
import { GOALS } from './goals.js';

function warn(code, error) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'cabinet-plan.js', sev: 'warn' });
}

async function resolveLang(fallback = null) {
  if (fallback && ['fr', 'dr', 'ar'].includes(fallback)) return fallback;
  try {
    const raw = await db.getSetting('lang');
    if (['fr', 'dr', 'ar'].includes(raw)) return raw;
  } catch (error) { warn('plan_lang_failed', error); }
  return 'fr';
}

function dirOf(lang) {
  if (lang === 'ar') return 'rtl';
  if (lang === 'dr' && getDarijaScript() !== 'latin') return 'rtl';
  return 'ltr';
}

const goalTitleOf = (goalId) => GOALS.find((goal) => goal.id === goalId)?.title || goalId;

function announcePlanChange() {
  try { window.dispatchEvent(new CustomEvent('kalimati-period-changed')); } catch (error) { warn('plan_announce_failed', error); }
}

function tipTitleOf(tipId, lang, script) {
  const tip = tipById(tipId);
  if (!tip) return tipId;
  const variant = lang === 'ar' ? 'ar' : (lang === 'dr' ? (script === 'latin' ? 'dr' : 'dr-ar') : 'fr');
  return `${tip.icon} ${tipText(tip, variant).title}`;
}

// ---------- Cabinet : bouton « Envoyer un plan à la famille » ----------
// Lot AA (L AA-04) : getLists permet au panneau de préparation de fournir les choix gardés ;
// sans cette option, le bouton reprend exactement les choix de la dernière fiche reçue.
export function sendPlanButton({ code, latest = null, lang = 'fr', onStatus = null, getLists = null } = {}) {
  const t = (key, vars) => briefT(key, lang, getDarijaScript(), vars);
  const status = h('p', { class: 'note plan-status', role: 'status' });
  const report = (text) => { status.textContent = text; if (onStatus) onStatus(text); };
  const button = h('button', {
    type: 'button', class: 'pro-btn pro-btn--ghost cab-plan-send', 'data-lotx': 'plan-send',
    onclick: async () => {
      let focus = null;
      let pinned = null;
      if (typeof getLists === 'function') {
        const lists = getLists();
        if (lists && typeof lists === 'object') {
          focus = Array.isArray(lists.focus) ? lists.focus : [];
          pinned = Array.isArray(lists.pinned) ? lists.pinned : [];
        }
      }
      if (!Array.isArray(focus)) {
        const brief = latest?.brief || null;
        focus = Array.isArray(brief?.focus) ? brief.focus : [];
        pinned = Array.isArray(brief?.pinned) ? brief.pinned : [];
      }
      if (!Array.isArray(pinned)) pinned = [];
      if (!focus.length && !pinned.length) { report(t('planNoGoal')); return; }
      try {
        const day = dayKey();
        const plan = buildPlan({ focus, pinned, day });
        const name = planFileName(code, day);
        const file = new File([JSON.stringify(plan, null, 2)], name, { type: 'application/json;charset=utf-8' });
        const outcome = await deliverBackup(file);
        report(outcome === 'cancelled' ? '' : t('planSent'));
      } catch (error) {
        warn('plan_send_failed', error);
        report(t('planInvalid'));
      }
    },
  }, t('planSend'));
  return h('div', { class: 'cab-plan-box' }, button, status);
}

// ---------- Famille (hub parent) : « J'ai reçu un plan » ----------
export function planImportBox({ lang = null, onChanged = null } = {}) {
  let currentLang = lang || 'fr';
  const t = (key, vars) => briefT(key, currentLang, getDarijaScript(), vars);
  const status = h('p', { class: 'note plan-status', role: 'status' });
  const preview = h('div', { class: 'plan-preview' });
  const input = h('input', { type: 'file', accept: '.json,application/json', class: 'plan-file-input', 'aria-label': briefT('planFileLabel', currentLang, getDarijaScript()) });
  input.hidden = true;
  let pending = null;

  const clearPreview = () => { pending = null; preview.replaceChildren(); };

  const apply = async () => {
    if (!pending) return;
    try {
      const [localFocus, localPinned] = await Promise.all([
        db.getSetting(FOCUS_KEY).catch(() => []),
        db.getSetting(PINNED_KEY).catch(() => []),
      ]);
      const next = applyPlanLists(localFocus, localPinned, pending, { ts: Date.now() });
      await Promise.all([
        db.setSetting(FOCUS_KEY, normalizeFocus(next.focus)),
        db.setSetting(PINNED_KEY, normalizePinned(next.pinned)),
      ]);
      status.textContent = t('planApplied');
      clearPreview();
      announcePlanChange();
      if (onChanged) onChanged();
    } catch (error) {
      warn('plan_apply_failed', error);
      status.textContent = t('planLoadError');
    }
  };

  const drawPreview = (plan) => {
    const script = getDarijaScript();
    const focusRows = plan.focus.length
      ? plan.focus.map((item) => h('li', {}, briefT('periodSentence', currentLang, script, {
        goal: goalTitleOf(item.goalId),
        freq: briefT(`freq_${item.freq}`, currentLang, script),
        place: briefT(`place_${item.place}`, currentLang, script),
      })))
      : [h('li', { class: 'note' }, briefT('noFocus', currentLang, script))];
    preview.replaceChildren(
      h('h4', {}, briefT('planReceiveTitle', currentLang, script)),
      h('p', { class: 'note' }, briefT('planFrom', currentLang, script, { day: plan.day })),
      h('p', { class: 'note' }, briefT('planPreviewFocus', currentLang, script)),
      h('ul', { class: 'plan-focus-list' }, focusRows),
      h('p', { class: 'note' }, briefT('planPreviewTips', currentLang, script)),
      h('ul', { class: 'plan-tips-list' }, plan.pinned.length
        ? plan.pinned.map((tipId) => h('li', {}, tipTitleOf(tipId, currentLang, script)))
        : [h('li', { class: 'note' }, '—')]),
      h('div', { class: 'row wrap' },
        h('button', { type: 'button', class: 'btn primary plan-apply', onclick: () => { void apply(); } }, briefT('planApply', currentLang, script)),
        h('button', {
          type: 'button', class: 'btn ghost plan-cancel',
          onclick: () => { clearPreview(); status.textContent = briefT('planCancelled', currentLang, script); },
        }, briefT('planCancel', currentLang, script))));
  };

  input.onchange = async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const plan = readPlan(text);
      pending = plan;
      status.textContent = '';
      drawPreview(plan);
    } catch (error) {
      warn('plan_read_failed', error);
      clearPreview();
      status.textContent = error?.message && /JSON|texte|champ|inconnu|refus/i.test(error.message) && !/KALIMATI/i.test(error.message)
        ? `${t('planInvalid')}` : t('planInvalid');
    } finally {
      input.value = '';
    }
  };

  const button = h('button', {
    type: 'button', class: 'btn ghost tiny plan-receive-btn', 'data-lotx': 'plan-receive',
    onclick: () => input.click(),
  }, t('planReceive'));

  const box = h('div', { class: 'plan-import-box', dir: dirOf(currentLang) },
    h('div', { class: 'row wrap' }, button, input), status, preview);

  if (!lang) {
    resolveLang(null).then((found) => {
      currentLang = found;
      button.textContent = briefT('planReceive', currentLang, getDarijaScript());
      box.dir = dirOf(currentLang);
    }).catch(() => {});
  }
  return box;
}
