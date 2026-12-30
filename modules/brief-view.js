// Fichier : modules/brief-view.js
// Rôle : Lot X — écran « Résumé pour le rendez-vous » (60 secondes), mini-graphiques 8 semaines,
//        impression A4 noir et blanc, partage natif de la feuille HTML.
// Version : v10.93 (Lot X, L X-08 à L X-11, L X-17, L X-18).
// Dépendances : db.js, util.js, ui-icons.js, languages.js, error-log.js, goals.js, brief-data.js,
//   brief-i18n.js, carnet-i18n.js, focus-goals.js, followup.js (code KALI), aba.js (profil), progress.js (evaluate),
//   spaces.js (evaluateAll), section-i18n.js, feuille-impression.js, native-bridge.js (partage dans l'application du store).
// API exportée : briefProgressSection, briefSummaryCard, openBriefScreen, renderBriefSheet, printBriefSheet, miniChartSvg.
// État partagé : l'ouverture en cours de la fenêtre (réglages du carnet, des objectifs et des fiches : lecture seule).
// Journal erreurs : LOG_TYPES.JS_RUNTIME, jamais de texte libre ni de prénom.
// Tests : tools/test-lot-x.mjs, tools/e2e/lot-x-outils-pro.spec.mjs.

import * as db from '../db.js';
import { h, btn, addDays, dayKey, svgNode } from './util.js';
import { appIcon } from './ui-icons.js';
import { getDarijaScript } from './languages.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { GOALS } from './goals.js';
import { buildBrief, promptTrend, weekKeyOfDay, weekStartOf, normalizeBrief } from './brief-data.js';
import { briefT } from './brief-i18n.js';
import { carnetT } from './carnet-i18n.js';
import { CARNET_KEY, CARNET_TAGS } from './carnet.js';
import { FOCUS_KEY, PINNED_KEY } from './focus-goals.js';
import { cardCode } from './followup.js';
import { profile } from './aba.js';
import { evaluate } from './progress.js';
import { evaluateAll } from './spaces.js';
import { goalTitle as translatedTitle, langueEcran, tx } from './section-i18n.js';
import { imprimerFeuille, partagerFeuille } from './feuille-impression.js';
import { isNativeApp } from './native-bridge.js';
import { fermerAvecLeCadenas } from './cadenas-referme.js'; // Lot 1 (1.e)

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
  return globalThis.document?.documentElement?.dir === 'rtl' ? 'rtl' : 'ltr'; // Lot AM : au cabinet, les textes français sont traduits à l'écran ; la feuille suit le sens de la page
}

// Lot AL (A17-14) : le titre de l'objectif dans la langue de la feuille.
function goalTitle(goalId, lang) {
  const goal = GOALS.find((item) => item.id === goalId);
  return goal ? translatedTitle(goal, langueEcran(lang)) : goalId;
}

async function resolveLang(fallback = null) {
  if (fallback && ['fr', 'dr', 'ar'].includes(fallback)) return fallback;
  try {
    const raw = await db.getSetting('lang');
    if (['fr', 'dr', 'ar'].includes(raw)) return raw;
  } catch (error) { warn('brief_lang_failed', error); }
  return 'fr';
}

// Lot AL (A17-33) : chaque lecture ratée est retenue dans failed ; la feuille le dit au lieu de montrer des zéros.
async function readOr(promise, fallback, failed, name) {
  try {
    return (await promise) ?? fallback;
  } catch (error) {
    failed.push(name);
    warn(`brief_read_failed_${name}`, error);
    return fallback;
  }
}
const readLists = (failed) => Promise.all([
  readOr(db.getSetting(CARNET_KEY), [], failed, 'carnet'),
  readOr(db.getSetting(FOCUS_KEY), [], failed, 'focus'),
  readOr(db.getSetting(PINNED_KEY), [], failed, 'pinned'),
  readOr(cardCode(), '', failed, 'code'),
]);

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
    const bh = n > 0 ? Math.max(2, Math.round(ratio * plotH)) : 1.5; // zéro connu : trait bas (A17-13) ; vide = pas de donnée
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

// Lot AL (A17-11) : les grands chiffres. Chez la famille : les 7 derniers jours. Sur une fiche reçue, qui n'a que des
// semaines : la dernière semaine finie, avec sa date.
function recentOf(brief, weeks, day) {
  const last7 = brief?.last7;
  if (last7 && typeof last7 === 'object') return { row: last7, week: null };
  const current = weekKeyOfDay(day);
  const running = weekKeyOfDay(addDays(day, 1)) === current;
  const row = [...weeks].reverse().find((week) => !running || week.week !== current) || weeks[weeks.length - 1] || {};
  return { row, week: weekStartOf(row.week) };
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
  const count = (value) => Math.max(0, Math.round(Number(value) || 0));
  const { row: last, week: lastWeek } = recentOf(brief, weeks, today);
  const period = lastWeek ? t('weekOf', { day: shortDay(lastWeek) }) : t('last7Days');
  const scoredLast = count(last.plus) + count(last.prompt) + count(last.minus);
  // Une semaine où rien n'a été noté reste vide ; un zéro mesuré se voit.
  const empty = (week) => !count(week.activeDays) && !count(week.trials) && !count(week.difficult);
  const valuesRegularity = weeks.map((week) => (empty(week) ? null : Math.min(7, count(week.activeDays))));
  const valuesSuccess = weeks.map((week) => {
    const total = count(week.plus) + count(week.prompt) + count(week.minus);
    return total > 0 ? Math.round((100 * count(week.plus)) / total) : null;
  });
  const valuesDifficult = weeks.map((week) => (empty(week) ? null : count(week.difficult)));
  const successText = scoredLast > 0 ? `${Math.round((100 * count(last.plus)) / scoredLast)} %`
    : (valuesSuccess.some((value) => value !== null) ? '—' : t('noDataYet'));
  const maxDifficult = Math.max(1, ...valuesDifficult.filter((value) => value !== null));
  const markList = buildMarks(data.marks, lang, script)
    .filter((mark) => !weekKeys.length || weekKeys.includes(weekKeyOfDay(mark.day)));
  const whoText = family && showName && name ? name : t('codeLabel', { code: code || 'KALI-…' });
  const headerLine = t('firstLine', { who: whoText, day: shortDay(today) });

  const mini = (kind, title, values, max, caption) => h('div', { class: 'brief-mini' },
    h('strong', { class: 'brief-mini-title' }, title),
    h('div', { class: 'brief-mini-chart' }, svgNode(miniChartSvg({ values, max, weekKeys, marks: markList, label: title, kind }))),
    h('p', { class: 'brief-mini-caption' }, caption));
  const miniRow = h('div', { class: 'brief-minis' },
    mini('regularity', t('regularity'), valuesRegularity, 7, `${period} : ${Math.min(7, count(last.activeDays))}/7`),
    mini('success', t('success'), valuesSuccess, 100, `${period} : ${successText}`),
    mini('difficult', t('difficult'), valuesDifficult, maxDifficult, `${period} : ${count(last.difficult)}`));
  const chartsCaption = h('p', { class: 'brief-caption' }, `${t('captionWeeks')} · ${t('legendRegularity')} · ${t('captionMarks')}`);

  const focusSection = h('section', { class: 'brief-block brief-focus' },
    h('h3', {}, t('sectionFocus')),
    data.focus.length
      ? h('ul', { class: 'brief-list' }, data.focus.map((item) => h('li', { 'data-goal': item.goalId },
        `${goalTitle(item.goalId, lang)} · ${t(`freq_${item.freq}`)} · ${t(`place_${item.place}`)}`)))
      : h('p', { class: 'note' }, t('noFocus')));

  const milestonesSection = h('section', { class: 'brief-block brief-milestones' },
    h('h3', {}, t('sectionMilestones')),
    data.milestones.length
      ? h('ul', { class: 'brief-list' }, data.milestones.map((item) => h('li', { 'data-goal': item.goalId },
        `${goalTitle(item.goalId, lang)} — ${t('reachedOn', { day: shortDay(item.day) })}${item.consolider ? ` · ${tx('statusConsolidate', lang)}` : ''}`)))
      : h('p', { class: 'note' }, t('noMilestones')));

  const watchSection = h('section', { class: 'brief-block brief-watch' },
    h('h3', {}, t('sectionWatch')),
    data.watch.length
      ? h('ul', { class: 'brief-list' }, data.watch.map((goalId) => h('li', { 'data-goal': goalId },
        h('strong', {}, goalTitle(goalId, lang)), ' — ', t('watchLine'))))
      : h('p', { class: 'note' }, t('noWatch')));

  const trend = promptTrend(weeks, { day: today });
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
    receivedDay ? t('sheetFrom', { day: shortDay(receivedDay) }) : t('sheetMade'));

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
    const clone = sheet.cloneNode(true);
    clone.classList.add('brief-print-sheet');
    return imprimerFeuille(clone, { titre: title });
  } catch (error) {
    warn('brief_print_failed', error);
    return false;
  }
}

const SHARE_CSS = '.brief-sheet-head,.brief-caption,.brief-mini-caption,.note,.brief-footer{font-size:12px}.brief-minis{display:flex;gap:10px;flex-wrap:wrap}.brief-mini{flex:1;min-width:150px}.brief-mini-svg{width:100%;height:auto}';

function fileNameFor(code, day) {
  const safeCode = String(code || 'KALI').replace(/[^A-Za-z0-9-]/g, '') || 'KALI';
  return `resume-${safeCode}-${safeDay(day)}.html`;
}

function makeSheetNode(brief, opts) {
  let showName = false;
  const { lang, script } = opts;
  const t = (key, vars) => briefT(key, lang, script, vars);
  const sheetHolder = h('div', { class: 'brief-sheet-holder' });
  const status = h('p', { class: 'note brief-status', role: 'status' }, opts.failed?.length ? t('partialData') : null);
  const repaint = () => {
    const sheet = renderBriefSheet(brief, { ...opts, showName });
    sheetHolder.replaceChildren(sheet);
    return sheet;
  };
  const shareBtn = btn(t('shareSheet'), async () => {
    const sheet = repaint();
    try {
      const result = await partagerFeuille(sheet, { titre: t('summaryTitle'), nom: fileNameFor(opts.code, opts.day), langue: lang || 'fr', css: SHARE_CSS });
      if (result === 'failed') status.textContent = t('shareFailed');
      else if (result === 'shared') status.textContent = '';
    } catch (error) {
      warn('brief_share_failed', error);
      status.textContent = t('shareFailed');
    }
  }, 'ghost brief-share');
  shareBtn.setAttribute('data-lotx', 'brief-share');
  shareBtn.hidden = !isNativeApp();
  const printBtn = btn(t('printBtn'), () => {
    const sheet = repaint();
    const ok = printBriefSheet(sheet, { title: t('summaryTitle') });
    status.textContent = ok ? '' : t('printUnavailable');
  }, 'primary brief-print');
  printBtn.setAttribute('data-lotx', 'brief-print');
  printBtn.hidden = isNativeApp(); // l'application des stores n'imprime pas : elle partage la feuille (A17-32)
  // Sans les essais, la feuille ne montrerait que des zéros : elle ne sort pas (A17-33).
  if (opts.failed?.includes('trials')) { printBtn.hidden = true; shareBtn.hidden = true; }

  const controls = [printBtn, shareBtn];
  if (opts.family) {
    const box = h('input', { type: 'checkbox', class: 'brief-show-name-check' });
    box.checked = false;
    box.onchange = () => { showName = Boolean(box.checked); repaint(); };
    controls.unshift(h('label', { class: 'row brief-name-toggle' }, box, ' ', t('showName')));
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
      const failed = [];
      if (goalResults instanceof Map && !goalResults.size) failed.push('trials'); // Progrès n'a pas pu lire les essais
      const [carnet, focus, pinned, code] = await readLists(failed);
      const today = dayKey();
      const brief = buildBrief({
        trials, abcLogs, carnet, focus, pinned, goalResults,
        day: today, orthoLogs, scheduleLogs, evaluate,
      });
      const node = makeSheetNode(brief, {
        failed, lang, script, code, name: profile.name || '', day: today, receivedDay: null, family: true,
      });
      box.replaceChildren(h('h3', {}, briefT('summaryTitle', lang, script)),
        h('p', { class: 'note' }, briefT('summarySub', lang, script)), node);
    } catch (error) {
      warn('brief_progress_failed', error);
      box.replaceChildren(h('h3', {}, briefT('summaryTitle', lang, script)),
        h('p', { class: 'note' }, briefT('briefFailed', lang, script)));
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
  const failed = [];
  const [evaluated, abcLogs, orthoLogs, scheduleLogs, [carnet, focus, pinned, code]] = await Promise.all([
    readOr(evaluateAll(), null, failed, 'trials'),
    readOr(db.getAllAbcLogs(), [], failed, 'abc'),
    readOr(db.getAllOrthoLogs(), [], failed, 'ortho'),
    readOr(db.getAllScheduleLogs(), [], failed, 'routines'),
    readLists(failed),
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
    evaluate,
  });
  return { brief, code, day: today, failed };
}

// Écran « Résumé pour le rendez-vous » (porte du profil psy / ortho, mode adulte).
// Lot AL (A17-35) : une seule fenêtre, même avec deux touchers rapides ; Échap la ferme et le bouton d'avant reprend le focus.
let opening = null;
export function openBriefScreen(options = {}) {
  const already = document.querySelector('.brief-overlay');
  if (already) { already.querySelector('.lotx-close')?.focus?.(); return Promise.resolve(already); }
  if (!opening) {
    const mine = showBriefScreen(options);
    opening = mine;
    mine.catch(() => {}).then(() => { if (opening === mine) opening = null; });
  }
  return opening;
}

async function showBriefScreen({ lang = null, onClose = null } = {}) {
  const prevFocus = document.activeElement;
  const currentLang = await resolveLang(lang);
  if (!document.body.classList.contains('parent')) return null; // 11.11 : cadenas refermé pendant la lecture
  const script = getDarijaScript();
  const t = (key, vars) => briefT(key, currentLang, script, vars);
  const overlay = h('div', {
    class: 'lotx-overlay brief-overlay', role: 'dialog', 'aria-modal': 'true',
    'aria-label': t('summaryTitle'), dir: dirOf(currentLang, script),
  });
  const onKey = (event) => { if (event.key === 'Escape') close(); };
  let sansCadenas = () => {};
  const close = () => {
    if (!overlay.isConnected) return;
    sansCadenas();
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    prevFocus?.focus?.();
    if (typeof onClose === 'function') onClose();
  };
  const closeBtn = h('button', { type: 'button', class: 'btn ghost tiny lotx-close', 'aria-label': t('close'), onclick: close }, appIcon('x', 18));
  const head = (sub) => h('div', { class: 'row between lotx-head' },
    h('div', {}, h('h2', {}, t('summaryTitle')), sub ? h('p', { class: 'note' }, sub) : null), closeBtn);
  const panel = h('div', { class: 'lotx-panel brief-panel' }, head(null), h('p', { class: 'note' }, '…'));
  overlay.append(panel);
  document.body.append(overlay);
  sansCadenas = fermerAvecLeCadenas(close); // Lot 1 (1.e)
  opening = null;
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
  closeBtn.focus?.({ preventScroll: true });
  try {
    const { brief, code, day, failed } = await loadAllBriefData();
    const node = makeSheetNode(brief, {
      failed, lang: currentLang, script, code, name: profile.name || '', day, receivedDay: null, family: true,
    });
    const focused = document.activeElement === closeBtn;
    panel.replaceChildren(head(t('summarySub')), node);
    if (focused) closeBtn.focus?.({ preventScroll: true });
  } catch (error) {
    warn('brief_screen_failed', error);
    panel.replaceChildren(head(null), h('p', { class: 'note' }, t('briefFailed')));
  }
  return overlay;
}
