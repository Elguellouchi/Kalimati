// Fichier : modules/brief-data.js
// Rôle : Lot X — logique pure du résumé « 60 secondes » (8 semaines, repères, comptes, veille).
// Version : v10.93 (Lot X, L X-08 à L X-11, L X-16, L X-18).
// Dépendances : carnet.js, focus-goals.js, tips-cards.js, goals.js.
// API exportée : buildBrief, normalizeBrief, watchGoals, promptTrend, activityDaysOf.
// État partagé : aucun. Aucune date cachée : le jour est toujours passé en paramètre.
// Journal erreurs : aucun.
// Tests : tools/test-lot-x.mjs.
// Règle : aucun texte libre, aucun prénom, aucun auteur dans le résumé. Seulement jours, comptes et identifiants.

import { CARNET_TAGS, CARNET_MARKS, marksOf, tagCountsOf, normalizeCarnet } from './carnet.js';
import { FOCUS_FREQ, FOCUS_PLACE, normalizeFocus, activeFocus, normalizePinned, activePinned } from './focus-goals.js';
import { TIP_IDS } from './tips-cards.js';
import { GOALS } from './goals.js';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEK_RE = /^\d{4}-W\d{2}$/;
const GOAL_ID_RE = /^[A-Z]\.[0-9]{1,2}$/;
const GOAL_IDS = new Set(GOALS.map((goal) => goal.id));
const TIP_SET = new Set(TIP_IDS);
const MARK_SET = new Set(CARNET_MARKS);
const TAG_SET = new Set(CARNET_TAGS);
const PROMPT_KEYS = ['verbal', 'gestuel', 'partiel', 'physique', 'appli'];
const PROMPT_VALUES = ['verbal', 'gestuel', 'partiel', 'physique'];
const SCORED = ['plus', 'prompt', 'minus'];
const pad = (n) => String(n).padStart(2, '0');
const validDay = (value) => typeof value === 'string' && DAY_RE.test(value) && !Number.isNaN(Date.parse(value));
const int = (value, max = 1e6) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.round(n)) : 0;
};

function addDays(key, delta) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

// Semaine ISO AAAA-Wss calculée depuis une clé de jour (même règle que util.weekKey).
export function weekKeyOfDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - wd);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((dt - yearStart) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${pad(week)}`;
}

// Jours distincts où une activité a eu lieu : essais (tous), orthophonie, ABC, routines.
// Une seule définition dans l'application ; followup.js importe celle-ci.
export function activityDaysOf(trials, orthoLogs = [], abcLogs = [], scheduleLogs = []) {
  const days = new Set();
  const add = (list) => {
    if (!Array.isArray(list)) return;
    for (const item of list) if (item && item.day) days.add(item.day);
  };
  add(trials);
  add(orthoLogs);
  add(abcLogs);
  add(scheduleLogs);
  return days;
}

function goalEntries(goalResults) {
  const out = [];
  if (!goalResults) return out;
  if (goalResults instanceof Map) {
    for (const [id, result] of goalResults.entries()) out.push([id, result || {}]);
  } else if (Array.isArray(goalResults)) {
    for (const item of goalResults) {
      if (!item || typeof item !== 'object') continue;
      const id = item.goalId || item.id;
      if (typeof id === 'string') out.push([id, item]);
    }
  } else if (typeof goalResults === 'object') {
    for (const [id, result] of Object.entries(goalResults)) out.push([id, result || {}]);
  }
  return out;
}

function isAutoPrompt(trial) {
  const meta = trial?.meta || {};
  if (meta.auto === true || meta.aide === 'avec_aide') return true;
  const prompt = String(trial?.prompt || '');
  return prompt === 'aide-visuelle' || prompt === 'auto' || prompt.startsWith('auto-');
}

function promptBuckets(trial) {
  // Renvoie la catégorie d'aide d'un essai guidé, ou null.
  if (!trial || trial.result !== 'prompt') return null;
  if (isAutoPrompt(trial)) return 'appli';
  const prompt = String(trial.prompt || '');
  if (PROMPT_VALUES.includes(prompt)) return prompt;
  if (trial.meta?.helpType && PROMPT_VALUES.includes(trial.meta.helpType)) return trial.meta.helpType;
  return 'appli';
}

function difficultKeys(abcLogs, carnet) {
  const keys = new Set();
  const keyFor = (day, ts) => {
    if (!validDay(day)) return null;
    const stamp = Number(ts);
    if (Number.isFinite(stamp) && stamp > 0) return `${day}|h${Math.floor(stamp / 3600000)}`;
    return `${day}|d`;
  };
  if (Array.isArray(abcLogs)) {
    for (const log of abcLogs) {
      const key = log && keyFor(log.day, log.ts);
      if (key) keys.add(key);
    }
  }
  for (const entry of normalizeCarnet(carnet)) {
    if (entry.deleted || entry.tag !== 'moment_difficile') continue;
    const key = keyFor(entry.day, entry.ts);
    if (key) keys.add(key);
  }
  return keys;
}

function scoredTrials(trials) {
  return (Array.isArray(trials) ? trials : []).filter((t) => t && t.day && SCORED.includes(t.result));
}

// Calcule le résumé complet à partir des données déjà chargées. Aucune requête, aucune horloge cachée.
export function buildBrief({ trials = [], abcLogs = [], carnet = [], focus = [], pinned = [], goalResults = null, day, orthoLogs = [], scheduleLogs = [] } = {}) {
  if (!validDay(day)) throw new Error('Date du résumé invalide.');
  const allTrials = Array.isArray(trials) ? trials : [];
  const scored = scoredTrials(allTrials);
  const activityDays = activityDaysOf(allTrials, orthoLogs, abcLogs, scheduleLogs);
  const activityByWeek = new Map();
  for (const activeDay of activityDays) {
    const week = weekKeyOfDay(activeDay);
    activityByWeek.set(week, (activityByWeek.get(week) || 0) + 1);
  }
  const weekKeys = [];
  for (let i = 7; i >= 0; i -= 1) weekKeys.push(weekKeyOfDay(addDays(day, -7 * i)));
  // Par sécurité, on garde 8 semaines distinctes triées de la plus ancienne à la plus récente.
  const uniqueWeeks = [...new Set(weekKeys)].sort().slice(-8);
  const hardKeys = difficultKeys(abcLogs, carnet);
  const byWeek = new Map(uniqueWeeks.map((week) => [week, {
    week, activeDays: 0, trials: 0, plus: 0, prompt: 0, minus: 0, difficult: 0,
    prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 0 },
  }]));
  for (const week of uniqueWeeks) byWeek.get(week).activeDays = activityByWeek.get(week) || 0;

  for (const trial of scored) {
    const week = weekKeyOfDay(trial.day);
    const bucket = byWeek.get(week);
    if (!bucket) continue;
    bucket.trials += 1;
    if (trial.result === 'plus') bucket.plus += 1;
    else if (trial.result === 'prompt') {
      bucket.prompt += 1;
      const cat = promptBuckets(trial);
      if (cat) bucket.prompts[cat] += 1;
    } else if (trial.result === 'minus') bucket.minus += 1;
  }
  // Moments difficiles : ABC + tag du carnet, comptés une seule fois par jour et heure, chacun dans sa semaine.
  const difficultWeek = new Map();
  for (const key of hardKeys) {
    const dayPart = key.slice(0, 10);
    const week = weekKeyOfDay(dayPart);
    if (!byWeek.has(week)) continue;
    difficultWeek.set(key, week);
  }
  for (const week of difficultWeek.values()) byWeek.get(week).difficult += 1;

  const weeks = uniqueWeeks.map((week) => byWeek.get(week));
  const from120 = addDays(day, -119);
  const marks = marksOf(carnet, { from: from120, to: day }).slice(-30).map((m) => ({ day: m.day, kind: m.kind }));
  const counts = tagCountsOf(carnet, { from: addDays(day, -27), to: day });
  const tags28 = {};
  for (const tag of CARNET_TAGS) if (counts[tag] > 0) tags28[tag] = counts[tag];

  // Derniers objectifs atteints : jour fourni par le résultat, sinon dernier essai coté de l'objectif.
  const milestones = [];
  for (const [goalId, result] of goalEntries(goalResults)) {
    if (!GOAL_IDS.has(goalId) || result?.status !== 'done') continue;
    let reached = validDay(result.day) ? result.day : (validDay(result.dayKey) ? result.dayKey : null);
    if (!reached) {
      const days = scored.filter((t) => t.goalId === goalId && t.day <= day).map((t) => t.day).sort();
      reached = days.length ? days[days.length - 1] : null;
    }
    if (reached) milestones.push({ goalId, day: reached });
  }
  milestones.sort((a, b) => (a.day === b.day ? a.goalId.localeCompare(b.goalId) : (a.day < b.day ? 1 : -1)));
  const latestMilestones = milestones.slice(0, 3);

  const watch = watchGoals(allTrials, goalResults, { day });
  const focusOut = activeFocus(focus).slice(0, 3).map((item) => ({
    goalId: item.goalId, freq: item.freq, place: item.place, since: item.since || null,
  }));
  const pinnedOut = activePinned(pinned).map((item) => item.tipId).filter((id) => TIP_SET.has(id)).slice(0, 3);

  return {
    v: 1,
    weeks,
    marks,
    tags28,
    milestones: latestMilestones,
    watch,
    focus: focusOut,
    pinned: pinnedOut,
  };
}

// Objectifs en cours à regarder ensemble : 8 essais cotés sur 14 jours (hors journée difficile),
// part de réussites sans aide de la dernière semaine non supérieure à la précédente et sous 50 %.
export function watchGoals(trials, goalResults, { day } = {}) {
  if (!validDay(day)) return [];
  const start14 = addDays(day, -13);
  const startLast = addDays(day, -6);
  const startPrev = addDays(day, -13);
  const endPrev = addDays(day, -7);
  const statuses = new Map(goalEntries(goalResults).map(([id, result]) => [id, result?.status || 'todo']));
  const scored = scoredTrials(trials).filter((t) => t.day >= start14 && t.day <= day && !(t.meta && t.meta.hardDay === true));
  const byGoal = new Map();
  for (const trial of scored) {
    if (!GOAL_ID_RE.test(String(trial.goalId || ''))) continue;
    if (!byGoal.has(trial.goalId)) byGoal.set(trial.goalId, []);
    byGoal.get(trial.goalId).push(trial);
  }
  const candidates = [];
  for (const [goalId, list] of byGoal.entries()) {
    if (statuses.get(goalId) === 'done') continue;
    if (list.length < 8) continue;
    const last = list.filter((t) => t.day >= startLast);
    const prev = list.filter((t) => t.day >= startPrev && t.day <= endPrev);
    const share = (rows) => (rows.length ? rows.filter((t) => t.result === 'plus').length / rows.length : 0);
    const lastShare = share(last);
    const prevShare = share(prev);
    if (lastShare <= prevShare && lastShare < 0.5) candidates.push({ goalId, worked: list.length });
  }
  candidates.sort((a, b) => (b.worked === a.worked ? a.goalId.localeCompare(b.goalId) : b.worked - a.worked));
  return candidates.slice(0, 2).map((item) => item.goalId);
}

// Comptes d'aide par semaine pour un objectif (8 semaines, de la plus ancienne à la plus récente).
// Sert aux petites barres empilées « Progrès par objectif » (L X-06) ; mêmes catégories que le résumé.
export function helpWeeksFor(trials, goalId, { day, environment = null, intervenant = null } = {}) {
  if (!validDay(day)) return [];
  const weekKeys = [];
  for (let i = 7; i >= 0; i -= 1) weekKeys.push(weekKeyOfDay(addDays(day, -7 * i)));
  const uniqueWeeks = [...new Set(weekKeys)].sort().slice(-8);
  const byWeek = new Map(uniqueWeeks.map((week) => [week, {
    week, plus: 0, verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 0,
    prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 0 },
  }]));
  const pool = (Array.isArray(trials) ? trials : []).filter((t) => t && t.day && SCORED.includes(t.result)
    && (!goalId || t.goalId === goalId)
    && (!environment || t.environment === environment)
    && (!intervenant || t.intervenant === intervenant)
    && !(t.meta && /^probe-/.test(String(t.meta.kind || ''))))
    .filter((t) => t.day <= day);
  for (const trial of pool) {
    const bucket = byWeek.get(weekKeyOfDay(trial.day));
    if (!bucket) continue;
    if (trial.result === 'plus') bucket.plus += 1;
    else if (trial.result === 'prompt') {
      const cat = promptBuckets(trial);
      if (cat) { bucket.prompts[cat] += 1; bucket[cat] += 1; }
    }
  }
  return uniqueWeeks.map((week) => byWeek.get(week));
}

// Compare les 4 premières et les 4 dernières semaines : moyennes par semaine et phrase si ça bouge.
export function promptTrend(weeks) {
  const empty = () => ({ verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 0 });
  const list = Array.isArray(weeks) ? weeks.filter((w) => w && typeof w === 'object') : [];
  const sum = (part) => {
    const totals = empty();
    for (const week of part) {
      for (const key of PROMPT_KEYS) totals[key] += int(week.prompts?.[key]);
    }
    const count = part.length || 1;
    const avg = {};
    for (const key of PROMPT_KEYS) avg[key] = Math.round(totals[key] / count);
    return avg;
  };
  const from = sum(list.slice(0, 4));
  const to = sum(list.slice(-4));
  const changes = [];
  for (const key of PROMPT_KEYS) {
    if (from[key] !== to[key]) changes.push({ key, from: from[key], to: to[key], delta: to[key] - from[key] });
  }
  changes.sort((a, b) => (Math.abs(b.delta) === Math.abs(a.delta) ? a.key.localeCompare(b.key) : Math.abs(b.delta) - Math.abs(a.delta)));
  let sentence = null;
  if (changes.length && list.length) {
    const top = changes[0];
    const label = top.key === 'appli' ? 'de l’appli' : ({ verbal: 'verbale', gestuel: 'gestuelle', partiel: 'partielle', physique: 'physique' }[top.key] || top.key);
    const startWord = top.key === 'appli' ? 'L’aide de l’appli' : `L’aide ${label}`;
    sentence = `${startWord} est passée de ${top.from} à ${top.to} essais par semaine.`;
  }
  return { from, to, changes, sentence };
}

function cleanBriefWeeks(raw) {
  if (!Array.isArray(raw)) return [];
  const byWeek = new Map();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || typeof item.week !== 'string' || !WEEK_RE.test(item.week)) continue;
    const prompts = {};
    for (const key of PROMPT_KEYS) prompts[key] = int(item.prompts?.[key], 1e6);
    byWeek.set(item.week, {
      week: item.week,
      activeDays: int(item.activeDays, 7),
      trials: int(item.trials),
      plus: int(item.plus),
      prompt: int(item.prompt),
      minus: int(item.minus),
      difficult: int(item.difficult),
      prompts,
    });
  }
  return [...byWeek.values()].sort((a, b) => a.week.localeCompare(b.week)).slice(-8);
}

// Reconstruit le résumé champ par champ : tout champ inconnu ou texte libre est jeté.
export function normalizeBrief(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.v !== undefined && Number(raw.v) !== 1) return null;
  const marks = [];
  const seenMarks = new Set();
  if (Array.isArray(raw.marks)) {
    for (const mark of raw.marks) {
      if (!mark || typeof mark !== 'object' || !validDay(mark.day) || !MARK_SET.has(mark.kind)) continue;
      const key = `${mark.day}|${mark.kind}`;
      if (seenMarks.has(key) || marks.length >= 30) continue;
      seenMarks.add(key);
      marks.push({ day: mark.day, kind: mark.kind });
    }
  }
  const tags28 = {};
  if (raw.tags28 && typeof raw.tags28 === 'object' && !Array.isArray(raw.tags28)) {
    for (const [tag, count] of Object.entries(raw.tags28)) {
      if (!TAG_SET.has(tag)) continue;
      const value = int(count, 1e6);
      if (value > 0) tags28[tag] = value;
    }
  }
  const milestones = [];
  if (Array.isArray(raw.milestones)) {
    for (const item of raw.milestones) {
      if (!item || typeof item !== 'object' || !GOAL_IDS.has(item.goalId) || !validDay(item.day)) continue;
      if (milestones.some((m) => m.goalId === item.goalId)) continue;
      milestones.push({ goalId: item.goalId, day: item.day });
      if (milestones.length >= 3) break;
    }
  }
  const watch = [];
  if (Array.isArray(raw.watch)) {
    for (const id of raw.watch) {
      if (typeof id === 'string' && GOAL_IDS.has(id) && !watch.includes(id)) watch.push(id);
      if (watch.length >= 2) break;
    }
  }
  const focus = [];
  if (Array.isArray(raw.focus)) {
    for (const item of raw.focus) {
      if (!item || typeof item !== 'object' || !GOAL_IDS.has(item.goalId)) continue;
      if (!FOCUS_FREQ.includes(item.freq) || !FOCUS_PLACE.includes(item.place)) continue;
      if (focus.some((f) => f.goalId === item.goalId) || focus.length >= 3) continue;
      focus.push({ goalId: item.goalId, freq: item.freq, place: item.place, since: validDay(item.since) ? item.since : null });
    }
  }
  const pinned = [];
  if (Array.isArray(raw.pinned)) {
    for (const id of raw.pinned) {
      if (typeof id === 'string' && TIP_SET.has(id) && !pinned.includes(id)) pinned.push(id);
      if (pinned.length >= 3) break;
    }
  }
  return {
    v: 1,
    weeks: cleanBriefWeeks(raw.weeks),
    marks,
    tags28,
    milestones,
    watch,
    focus,
    pinned,
  };
}
