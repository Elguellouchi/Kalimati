// Fichier : modules/brief-view.js
// Rôle : Lot X — écran « Résumé pour le rendez-vous » (60 secondes), mini-graphiques 8 semaines,
//        impression A4 noir et blanc, partage natif de la feuille HTML.
// Version : v10.93 (Lot X, L X-08 à L X-11, L X-17, L X-18).
// Dépendances : db.js, util.js, ui-icons.js, languages.js, error-log.js, goals.js, brief-data.js,
//   brief-i18n.js, carnet-i18n.js, focus-goals.js, followup.js (code KALI), aba.js (profil),
//   spaces.js (evaluateAll), native-bridge.js (partage dans l'application du store).
// API exportée : briefProgressSection, briefSummaryCard, openBriefScreen, renderBriefSheet, printBriefSheet, miniChartSvg.
// État partagé : aucun (lecture seule des réglages du carnet, des objectifs et des fiches conseils).
// Journal erreurs : LOG_TYPES.JS_RUNTIME, jamais de texte libre ni de prénom.
// Tests : tools/test-lot-x.mjs, tools/e2e/lot-x-outils-pro.spec.mjs.

import * as db from '../db.js';
import { h, btn, dayKey, svgNode } from './util.js';
import { appIcon } from './ui-icons.js';
import { getDarijaScript } from './languages.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { GOALS } from './goals.js';
import { buildBrief, promptTrend, weekKeyOfDay, normalizeBrief } from './brief-data.js';
import { briefT } from './brief-i18n.js';
import { carnetT } from './carnet-i18n.js';
import { CARNET_KEY, CARNET_TAGS } from './carnet.js';
import { FOCUS_KEY, PINNED_KEY } from './focus-goals.js';
import { getFollowupCode } from './followup.js';
import { profile } from './aba.js';
import { evaluateAll } from './spaces.js';
import { isNativeApp, nativeSaveFile } from './native-bridge.js';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MARK_LABELS = {
  repere_sante: 'mark_repere_sante',
  repere_ecole: 'mark_repere_ecole',
  repere_maison: 'mark_repere_maison',
  repere_vacances: 'mark_repere_vacances',
  repere_autre: 'mark_repere_autre',
};
const MINI_COLORS = { regularity: '#4E8F6D', success: '#5B7FA3', difficult: '#C2A35A' };

function warn(code, error) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'brief-view.js', sev: 'warn' });
}

function escapeXml(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeDay(day) {
  return typeof day === 'string' && DAY_RE.test(day) ? day : dayKey();
}

function shortDay(day) {
  const value = String(day || '');
  if (!DAY_RE.test(value)) return value || '—';
  return `${value.slice(8)}/${value.slice(5, 7)}`;
}

function dirOf(lang, script) {
  if (lang === 'ar') return 'rtl';
  if (lang === 'dr' && script !== 'latin') return 'rtl';
  return 'ltr';
}

function goalTitle(goalId) {
  return GOALS.find((goal) => goal.id === goalId)?.title || goalId;
}

async function resolveLang(fallback = null) {
  if (fallback && ['fr', 'dr', 'ar'].includes(fallback)) return fallback;
  try {
    const raw = await db.getSetting('lang');
    if (['fr', 'dr', 'ar'].includes(raw)) return raw;
  } catch (error) { warn('brief_lang_failed', error); }
  return 'fr';
}

async function readSetting(key, fallback) {
  try {
    const raw = await db.getSetting(key);
    return raw === undefined || raw === null ? fallback : raw;
  } catch (error) {
    warn('brief_read_failed', error);
    return fallback;
  }
}

// ---------- Mini-graphique 8 semaines avec les repères du carnet ----------
export function miniChartSvg({ values, max, weekKeys, marks, label, kind }) {
  const width = 164;
  const height = 92;
  const padL = 6;
  const padR = 6;
  const padT = 10;
  const padB = 14;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const y0 = padT + plotH;
  const colW = plotW / Math.max(1, values.length);
  const scaleMax = Math.max(1, Number(max) || 1);
  const color = MINI_COLORS[kind] || '#5B7FA3';
  const bars = values.map((value, index) => {
    if (value === null || value === undefined) return '';
    const n = Number(value);
    if (!Number.isFinite(n)) return '';
    const ratio = Math.max(0, Math.min(1, n / scaleMax));
    const bh = n > 0 ? Math.max(2, Math.round(ratio * plotH)) : 0;
    if (!bh) return '';
    const x = padL + index * colW + Math.max(1, colW * 0.18);
    const bw = Math.max(3, colW * 0.64);
    return `<rect x="${x.toFixed(1)}" y="${(y0 - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh}" rx="1.5" fill="${color}"/>`;
  }).join('');
  const sameWeekSeen = new Map();
  const markLines = (Array.isArray(marks) ? marks : []).map((mark) => {
    const week = weekKeyOfDay(mark.day);
    const idx = weekKeys.indexOf(week);
    if (idx < 0) return '';
    const seen = sameWeekSeen.get(idx) || 0;
    sameWeekSeen.set(idx, seen + 1);
    const offset = ((seen % 3) - 1) * 3;
    const x = padL + idx * colW + colW / 2 + offset;
    return `<g class="brief-mark"><line x1="${x.toFixed(1)}" y1="3" x2="${x.toFixed(1)}" y2="${y0}" stroke="#2F6F6A" stroke-width="1.3" stroke-dasharray="2 2"/><rect x="${(x - 2).toFixed(1)}" y="1" width="4" height="4" rx="1" fill="#2F6F6A"/><title>${escapeXml(shortDay(mark.day))} : ${escapeXml(mark.label || '')}</title></g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" class="brief-mini-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(label || '')}"><line x1="${padL}" y1="${y0}" x2="${width - padR}" y2="${y0}" stroke="#9E9E9E" stroke-width="1"/>${bars}${markLines ? `<g class="brief-marks">${markLines}</g>` : ''}</svg>`;
}

function buildMarks(marks, lang, script) {
  const seen = new Set();
  const out = [];
  for (const mark of Array.isArray(marks) ? marks : []) {
    if (!mark || !DAY_RE.test(String(mark.day || '')) || !MARK_LABELS[mark.kind]) continue;
    const key = `${mark.day}|${mark.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ day: mark.day, kind: mark.kind, label: carnetT(MARK_LABELS[mark.kind], lang, script) });
  }
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).slice(-30);
}

// ---------- Contenu de la feuille « Résumé pour le rendez-vous » ----------
export function renderBriefSheet(brief, {
  lang = 'fr', script = 'arabe', code = '', name = '', showName = false,
  day = dayKey(), receivedDay = null, family = true,
} = {}) {
  const data = normalizeBrief(brief) || normalizeBrief({ v: 1 }) || { v: 1, weeks: [], marks: [], tags28: {}, milestones: [], watch: [], focus: [], pinned: [] };
  const t = (key, vars) => briefT(key, lang, script, vars);
  const ct = (key, vars) => carnetT(key, lang, script, vars);
  const today = safeDay(day);
  const weeks = Array.isArray(data.weeks) ? data.weeks : [];
  const weekKeys = weeks.map((week) => week.week);
  const last = weeks[weeks.length - 1] || {};
  const activeLast = Math.min(7, Number(last.activeDays) || 0);
  const scoredLast = (Number(last.plus) || 0) + (Number(last.prompt) || 0) + (Number(last.minus) || 0);
  const successLast = scoredLast > 0 ? Math.round((100 * (Number(last.plus) || 0)) / scoredLast) : null;
  const difficultLast = Number(last.difficult) || 0;
  const valuesRegularity = weeks.map((week) => Math.min(7, Number(week.activeDays) || 0));
  const valuesSuccess = weeks.map((week) => {
    const total = (Number(week.plus) || 0) + (Number(week.prompt) || 0) + (Number(week.minus) || 0);
    return total > 0 ? Math.round((100 * (Number(week.plus) || 0)) / total) : null;
  });
  const valuesDifficult = weeks.map((week) => Number(week.difficult) || 0);
  const maxDifficult = Math.max(1, ...valuesDifficult);
  const markList = buildMarks(data.marks, lang, script)
    .filter((mark) => !weekKeys.length || weekKeys.includes(weekKeyOfDay(mark.day)));
  const whoText = family && showName && name ? name : t('codeLabel', { code: code || 'KALI-…' });
  const headerLine = t('firstLine', { who: whoText, day: shortDay(today) });

  const mini = (kind, title, values, max, caption) => h('div', { class: 'brief-mini' },
    h('strong', { class: 'brief-mini-title' }, title),
    h('div', { class: 'brief-mini-chart' }, svgNode(miniChartSvg({ values, max, weekKeys, marks: markList, label: title, kind }))),
    h('p', { class: 'brief-mini-caption' }, caption));
  const miniRow = h('div', { class: 'brief-minis' },
    mini('regularity', t('regularity'), valuesRegularity, 7, `${t('regularity')} : ${activeLast}/7`),
    mini('success', t('success'), valuesSuccess, 100, successLast === null ? t('noDataYet') : `${t('success')} : ${successLast} %`),
    mini('difficult', t('difficult'), valuesDifficult, maxDifficult, `${t('difficult')} : ${difficultLast} ${t('difficultUnit')}`));
  const chartsCaption = h('p', { class: 'brief-caption' }, `${t('captionWeeks')} · ${t('legendRegularity')} · ${t('captionMarks')}`);

  const focusSection = h('section', { class: 'brief-block brief-focus' },
    h('h3', {}, t('sectionFocus')),
    data.focus.length
      ? h('ul', { class: 'brief-list' }, data.focus.map((item) => h('li', { 'data-goal': item.goalId },
        `${goalTitle(item.goalId)} · ${t(`freq_${item.freq}`)} · ${t(`place_${item.place}`)}`)))
      : h('p', { class: 'note' }, t('noFocus')));

  const milestonesSection = h('section', { class: 'brief-block brief-milestones' },
    h('h3', {}, t('sectionMilestones')),
    data.milestones.length
      ? h('ul', { class: 'brief-list' }, data.milestones.map((item) => h('li', { 'data-goal': item.goalId },
        `${goalTitle(item.goalId)} — ${t('reachedOn', { day: shortDay(item.day) })}`)))
      : h('p', { class: 'note' }, t('noMilestones')));

  const watchSection = h('section', { class: 'brief-block brief-watch' },
    h('h3', {}, t('sectionWatch')),
    data.watch.length
      ? h('ul', { class: 'brief-list' }, data.watch.map((goalId) => h('li', { 'data-goal': goalId },
        h('strong', {}, goalTitle(goalId)), ' — ', t('watchLine'))))
      : h('p', { class: 'note' }, t('noWatch')));

  const trend = promptTrend(weeks);
  const topChange = trend.changes && trend.changes[0] ? trend.changes[0] : null;
  const trendLine = topChange
    ? t('trendSentence', { help: t(`trendHelp_${topChange.key}`), from: topChange.from, to: topChange.to })
    : null;
  const promptsSection = h('section', { class: 'brief-block brief-prompts' },
    h('h3', {}, t('sectionPrompts')),
    trendLine ? h('p', { class: 'brief-trend' }, trendLine) : null,
    h('p', { class: 'note brief-encouragement' }, t('encouragement')));

  const tagRows = CARNET_TAGS.filter((tag) => Number(data.tags28[tag]) > 0)
    .map((tag) => h('li', { 'data-tag': tag }, `${ct(`tag_${tag}`)} : ${Number(data.tags28[tag])}`));
  const carnetSection = h('section', { class: 'brief-block brief-carnet' },
    h('h3', {}, t('sectionCarnet')),
    tagRows.length ? h('ul', { class: 'brief-list brief-tags' }, tagRows) : h('p', { class: 'note' }, t('noCarnetCounts')));

  const footer = h('p', { class: 'brief-footer' },
    receivedDay ? t('sheetReceived', { day: shortDay(receivedDay) }) : t('sheetMade'));

  const sheet = h('article', { class: 'brief-sheet', 'data-lotx': 'brief-sheet' },
    h('h2', { class: 'brief-sheet-title' }, t('summaryTitle')),
    h('p', { class: 'brief-sheet-head' }, headerLine),
    miniRow,
    chartsCaption,
    focusSection,
    milestonesSection,
    watchSection,
    promptsSection,
    carnetSection,
    footer);
  sheet.dir = dirOf(lang, script);
  return sheet;
}

// ---------- Impression A4 (même méthode que les autres feuilles de l'application) ----------
export function printBriefSheet(sheet, { title = 'Résumé Kalimati' } = {}) {
  try {
    const printArea = typeof document !== 'undefined' ? document.getElementById('print-area') : null;
    if (!printArea || typeof window === 'undefined' || typeof window.print !== 'function') return false;
    const previousChildren = [...printArea.childNodes];
    const previousTitle = document.title;
    const previousAria = printArea.getAttribute('aria-hidden');
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      try { window.removeEventListener('afterprint', cleanup); } catch (error) { warn('brief_cleanup_failed', error); }
      printArea.replaceChildren(...previousChildren);
      if (previousAria === null) printArea.removeAttribute('aria-hidden');
      else printArea.setAttribute('aria-hidden', previousAria);
      document.title = previousTitle;
    };
    const clone = sheet.cloneNode(true);
    clone.classList.add('brief-print-sheet');
    printArea.replaceChildren(clone);
    printArea.setAttribute('aria-hidden', 'false');
    document.title = title;
    window.addEventListener('afterprint', cleanup);
    try {
      window.print();
      return true;
    } catch (error) {
      warn('brief_print_failed', error);
      cleanup();
      return false;
    }
  } catch (error) {
    warn('brief_print_failed', error);
    return false;
  }
}

function shareHtml(sheet, lang, title) {
  const safeTitle = String(title).replace(/[<>&"]/g, '');
  const css = 'body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#000;background:#fff;margin:20px;line-height:1.4}h2{font-size:20px;margin:0 0 4px}h3{font-size:15px;margin:10px 0 4px}.brief-sheet-head,.brief-caption,.brief-mini-caption,.note,.brief-footer{font-size:12px}.brief-minis{display:flex;gap:10px;flex-wrap:wrap}.brief-mini{flex:1;min-width:150px}.brief-mini-svg{width:100%;height:auto}ul{margin:2px 0 6px;padding-left:18px;font-size:13px}p{margin:3px 0}';
  return `<!doctype html><html lang="${escapeXml(lang || 'fr')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeXml(safeTitle)}</title><style>${css}</style></head><body>${sheet.outerHTML}</body></html>`;
}

function fileNameFor(code, day) {
  const safeCode = String(code || 'KALI').replace(/[^A-Za-z0-9-]/g, '') || 'KALI';
  return `resume-${safeCode}-${safeDay(day)}.html`;
}

function makeSheetNode(brief, opts) {
  let showName = false;
  const { lang, script } = opts;
  const t = (key, vars) => briefT(key, lang, script, vars);
  const sheetHolder = h('div', { class: 'brief-sheet-holder' });
  const status = h('p', { class: 'note brief-status', role: 'status' });
  const repaint = () => {
    const sheet = renderBriefSheet(brief, { ...opts, showName });
    sheetHolder.replaceChildren(sheet);
    return sheet;
  };
  const shareBtn = btn(t('shareSheet'), async () => {
    const sheet = repaint();
    try {
      const file = new File([shareHtml(sheet, lang, t('summaryTitle'))], fileNameFor(opts.code, opts.day), { type: 'text/html' });
      const result = await nativeSaveFile(file, { title: t('summaryTitle') });
      if (result === 'failed') status.textContent = t('printUnavailable');
      else if (result === 'shared') status.textContent = '';
    } catch (error) {
      warn('brief_share_failed', error);
      status.textContent = t('printUnavailable');
    }
  }, 'ghost brief-share');
  shareBtn.setAttribute('data-lotx', 'brief-share');
  shareBtn.hidden = !isNativeApp();
  const printBtn = btn(t('printBtn'), () => {
    const sheet = repaint();
    const ok = printBriefSheet(sheet, { title: t('summaryTitle') });
    if (!ok) {
      status.textContent = t('printUnavailable');
      if (isNativeApp()) shareBtn.hidden = false;
    } else {
      status.textContent = '';
    }
  }, 'primary brief-print');
  printBtn.setAttribute('data-lotx', 'brief-print');

  const controls = [printBtn, shareBtn];
  if (opts.family) {
    const box = h('input', { type: 'checkbox', class: 'brief-show-name-check' });
    box.checked = false;
    box.onchange = () => { showName = Boolean(box.checked); repaint(); };
    controls.unshift(h('label', { class: 'row brief-name-toggle' }, box, ' ', t('showName')));
  }
  if (typeof opts.onClose === 'function') {
    const close = h('button', { type: 'button', class: 'btn ghost tiny brief-close', 'aria-label': t('close'), onclick: opts.onClose }, appIcon('x', 18));
    controls.push(close);
  }
  const root = h('div', { class: 'brief-view', 'data-lotx': 'brief-view' },
    h('div', { class: 'row wrap brief-toolbar' }, controls),
    status,
    sheetHolder);
  root.dir = dirOf(lang, script);
  repaint();
  return root;
}

// Section pour l'écran Progrès de la famille (onglet « Résumé 60 s »).
export function briefProgressSection({ lang = 'fr', trials = [], abcLogs = [], orthoLogs = [], scheduleLogs = [], goalResults = null } = {}) {
  const script = getDarijaScript();
  const box = h('section', { class: 'card-box brief-card', id: 'pg-resume', 'data-lotx': 'brief-progress' },
    h('h3', {}, briefT('summaryTitle', lang, script)),
    h('p', { class: 'note' }, '…'));
  (async () => {
    try {
      const [carnet, focus, pinned, code] = await Promise.all([
        readSetting(CARNET_KEY, []),
        readSetting(FOCUS_KEY, []),
        readSetting(PINNED_KEY, []),
        getFollowupCode().catch(() => ''),
      ]);
      const today = dayKey();
      const brief = buildBrief({
        trials, abcLogs, carnet, focus, pinned, goalResults,
        day: today, orthoLogs, scheduleLogs,
      });
      const node = makeSheetNode(brief, {
        lang, script, code, name: profile.name || '', day: today, receivedDay: null, family: true,
      });
      box.replaceChildren(h('h3', {}, briefT('summaryTitle', lang, script)),
        h('p', { class: 'note' }, briefT('summarySub', lang, script)), node);
    } catch (error) {
      warn('brief_progress_failed', error);
      box.replaceChildren(h('h3', {}, briefT('summaryTitle', lang, script)),
        h('p', { class: 'note' }, briefT('printUnavailable', lang, script)));
    }
  })();
  return box;
}

// Carte compacte dans l'Aperçu du cabinet (fiche reçue avec brief).
export function briefSummaryCard({ brief, code = '', receivedDay = null, lang = 'fr' } = {}) {
  const data = normalizeBrief(brief);
  if (!data) return null;
  const script = getDarijaScript();
  const day = safeDay(receivedDay || dayKey());
  const node = makeSheetNode(data, {
    lang, script, code, name: '', day, receivedDay: day, family: false,
  });
  return h('section', { class: 'card-box brief-card cab-brief', 'data-lotx': 'cab-brief' },
    h('h3', {}, briefT('summaryTitle', lang, script)),
    node);
}

async function loadAllBriefData() {
  const safe = (promise, fallback) => promise.catch((error) => { warn('brief_load_failed', error); return fallback; });
  const [evaluated, abcLogs, orthoLogs, scheduleLogs, carnet, focus, pinned, code] = await Promise.all([
    safe(evaluateAll(), { all: [], results: null }),
    safe(db.getAllAbcLogs(), []),
    safe(db.getAllOrthoLogs(), []),
    safe(db.getAllScheduleLogs(), []),
    safe(readSetting(CARNET_KEY, []), []),
    safe(readSetting(FOCUS_KEY, []), []),
    safe(readSetting(PINNED_KEY, []), []),
    safe(getFollowupCode().catch(() => ''), ''),
  ]);
  const today = dayKey();
  const brief = buildBrief({
    trials: evaluated?.all || [],
    abcLogs,
    carnet,
    focus,
    pinned,
    goalResults: evaluated?.results || null,
    day: today,
    orthoLogs,
    scheduleLogs,
  });
  return { brief, code, day: today };
}

// Écran « Résumé pour le rendez-vous » (porte du profil psy / ortho, mode adulte).
export async function openBriefScreen({ lang = null, onClose = null } = {}) {
  const currentLang = await resolveLang(lang);
  const script = getDarijaScript();
  const t = (key, vars) => briefT(key, currentLang, script, vars);
  const overlay = h('div', {
    class: 'lotx-overlay brief-overlay', role: 'dialog', 'aria-modal': 'true',
    'aria-label': t('summaryTitle'), dir: dirOf(currentLang, script),
  });
  const panel = h('div', { class: 'lotx-panel brief-panel' },
    h('p', { class: 'note' }, '…'));
  overlay.append(panel);
  document.body.append(overlay);
  const close = () => { overlay.remove(); if (typeof onClose === 'function') onClose(); };
  overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
  try {
    const { brief, code, day } = await loadAllBriefData();
    const node = makeSheetNode(brief, {
      lang: currentLang, script, code, name: profile.name || '', day, receivedDay: null, family: true, onClose: close,
    });
    panel.replaceChildren(
      h('div', { class: 'row between lotx-head' },
        h('div', {}, h('h2', {}, t('summaryTitle')), h('p', { class: 'note' }, t('summarySub'))),
        h('button', { type: 'button', class: 'btn ghost tiny lotx-close', 'aria-label': t('close'), onclick: close }, appIcon('x', 18))),
      node);
  } catch (error) {
    warn('brief_screen_failed', error);
    panel.replaceChildren(
      h('div', { class: 'row between lotx-head' },
        h('h2', {}, t('summaryTitle')),
        h('button', { type: 'button', class: 'btn ghost tiny lotx-close', 'aria-label': t('close'), onclick: close }, appIcon('x', 18))),
      h('p', { class: 'note' }, t('printUnavailable')));
  }
  return overlay;
}
