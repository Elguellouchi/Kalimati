// Fichier : modules/brief-data.js
// Rôle : Lot X — logique pure du résumé « 60 secondes » (8 semaines, repères, comptes, veille).
// Version : v10.93 (Lot X, L X-08 à L X-11, L X-16, L X-18).
// Dépendances : carnet.js, focus-goals.js, tips-cards.js, goals.js, essais-comptes.js.
// API exportée : reachedDayOf, buildBrief, normalizeBrief, watchGoals, helpWeeksFor, promptTrend, activityDaysOf, weekKeyOfDay, weekStartOf.
// État partagé : aucun. Aucune date cachée : le jour est toujours passé en paramètre.
// Journal erreurs : aucun.
// Tests : tools/test-lot-x.mjs.
// Règle : aucun texte libre, aucun prénom, aucun auteur dans le résumé. Seulement jours, comptes et identifiants.

import { CARNET_TAGS, CARNET_MARKS, marksOf, tagCountsOf, normalizeCarnet } from './carnet.js';
import { FOCUS_FREQ, FOCUS_PLACE, activeFocus, activePinned } from './focus-goals.js';
import { TIP_IDS } from './tips-cards.js';
import { GOALS } from './goals.js';
import { dansUnTaux } from './essais-comptes.js';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEK_RE = /^\d{4}-W\d{2}$/;
const GOAL_ID_RE = /^[A-Z]\.[0-9]{1,2}$/;
const GOAL_IDS = new Set(GOALS.map((goal) => goal.id));
const TIP_SET = new Set(TIP_IDS);
const MARK_SET = new Set(CARNET_MARKS);
const TAG_SET = new Set(CARNET_TAGS);
const PROMPT_KEYS = ['verbal', 'gestuel', 'partiel', 'physique', 'appli'];
const PROMPT_VALUES = ['verbal', 'gestuel', 'partiel', 'physique'];
const pad = (n) => String(n).padStart(2, '0');
// Lot AL (A05-31) : « 2026-02-30 » a la bonne forme mais n'existe pas.
const validDay = (value) => {
  if (typeof value !== 'string' || !DAY_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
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

// Lundi d'une semaine AAAA-Wss, en clé de jour (null si la clé est illisible).
export function weekStartOf(week) {
  if (!WEEK_RE.test(String(week || ''))) return null;
  const [year, number] = week.split('-W').map(Number);
  const fourth = new Date(Date.UTC(year, 0, 4)); // le 4 janvier est toujours dans la semaine 1
  fourth.setUTCDate(fourth.getUTCDate() - ((fourth.getUTCDay() || 7) - 1) + 7 * (number - 1));
  return fourth.toISOString().slice(0, 10);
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
  if (meta.auto === true || meta.aide) return true;
  const prompt = String(trial?.prompt || '');
  return prompt === 'aide-visuelle' || prompt === 'visuel' || prompt === 'auto' || prompt.startsWith('auto-');
}

function promptBuckets(trial) {
  // Renvoie la catégorie d'aide d'un essai guidé, ou null.
  if (!trial || trial.result !== 'prompt') return null;
  // Lot AL (A17-09) : le type choisi par l'adulte passe avant la marque « essai rempli par le jeu ».
  const prompt = String(trial.prompt || '');
  if (PROMPT_VALUES.includes(prompt)) return prompt;
  if (isAutoPrompt(trial)) return 'appli';
  if (trial.meta?.helpType && PROMPT_VALUES.includes(trial.meta.helpType)) return trial.meta.helpType;
  return null; // aide de l'adulte sans type précisé : ce n'est pas une aide de l'appli
}

// Jours des moments difficiles, un par moment. Lot AL (A17-10) : chaque fiche ABC compte ; une note du carnet saisie à
// moins d'une heure d'une fiche ABC raconte le même moment et ne compte pas en plus (une note au plus par fiche).
function difficultDays(abcLogs, carnet) {
  const sheets = (Array.isArray(abcLogs) ? abcLogs : []).filter((log) => log && validDay(log.day));
  const days = sheets.map((log) => log.day);
  const free = sheets.map((log) => Number(log.ts)).filter((ts) => ts > 0);
  for (const entry of normalizeCarnet(carnet)) {
    if (entry.deleted || entry.tag !== 'moment_difficile' || !validDay(entry.day)) continue;
    let match = -1;
    let gap = 3600000;
    free.forEach((ts, index) => {
      const distance = Math.abs(ts - Number(entry.ts));
      if (distance < gap) { gap = distance; match = index; }
    });
    if (match >= 0) free.splice(match, 1);
    else days.push(entry.day);
  }
  return days;
}

// Lot AL (A17-06) : premier jour où la règle de l'objectif a été remplie, et non jour du dernier essai.
// evaluate est modules/progress.js evaluate, passé en paramètre : ce fichier reste sans écran ni réglage.
// 11.07 (réponse 48) : sert aussi à objectifs-atteints.js. from : premier jour à regarder (les jours d'avant l'ont déjà été).
export function reachedDayOf(goalId, trials, evaluate, day, { from = null } = {}) {
  const goal = GOALS.find((item) => item.id === goalId);
  if (!goal || typeof evaluate !== 'function') return null;
  const until = trials.filter((t) => t && t.day && t.day <= day)
    .sort((a, b) => (a.day === b.day ? (a.ts || 0) - (b.ts || 0) : (a.day < b.day ? -1 : 1)));
  const own = until.filter((t) => t.goalId === goalId);
  const { rule } = goal;
  if (rule.type === 'daily') { // cette règle regarde les jours de suite jusqu'à aujourd'hui : on la suit jour par jour
    const counts = new Map();
    for (const t of own) if (t.result === 'plus') counts.set(t.day, (counts.get(t.day) || 0) + 1);
    for (const start of [...counts.keys()].sort()) {
      const run = Array.from({ length: rule.days }, (_, i) => addDays(start, i));
      if (run.every((d) => (counts.get(d) || 0) >= rule.perDay) && (!from || run[run.length - 1] >= from)) return run[run.length - 1];
    }
    return null;
  }
  if (rule.type === 'reduction') { // X.3 se juge sur une semaine finie : on la regarde le dimanche, même si rien n'y est noté
    const dimanche = (d) => addDays(d, (7 - new Date(`${d}T12:00:00`).getDay()) % 7);
    const semaines = [...new Set(own.map((t) => dimanche(t.day)))].filter((d) => d <= day && (!from || d >= from));
    return semaines.find((d) => { const part = own.filter((t) => t.day <= d); return evaluate(goal, part, part, { day: d })?.status === 'done'; }) || null;
  }
  const shared = ['reinforcers', 'envSkills', 'interveners'].includes(rule.type); // règles calculées sur tous les jeux
  const source = shared ? until : own;
  const ends = source.map((_, i) => i).filter((i) => (i + 1 === source.length || source[i + 1].day !== source[i].day) && (!from || source[i].day >= from));
  const doneAt = (i) => {
    const part = source.slice(0, i + 1);
    return evaluate(goal, shared ? part.filter((t) => t.goalId === goalId) : part, part, { day: source[i].day })?.status === 'done'; // vu de ce jour-là (réponse 46 : les 4 dernières semaines)
  };
  // Sur tous les essais, on avance de 7 jours notés en 7 jours notés, puis jour par jour dans le bon morceau.
  const step = shared ? 7 : 1;
  for (let from = 0; from < ends.length; from += step) {
    const block = ends.slice(from, from + step);
    if (step > 1 && !doneAt(block[block.length - 1])) continue;
    const hit = block.find(doneAt);
    if (hit !== undefined) return source[hit].day;
  }
  return null;
}

function scoredTrials(trials) {
  return (Array.isArray(trials) ? trials : []).filter((t) => t && t.day && dansUnTaux(t));
}

// Calcule le résumé complet à partir des données déjà chargées. Aucune requête, aucune horloge cachée.
// last7 sert seulement à l'écran de la famille : normalizeBrief le retire, il ne part donc jamais dans la fiche.
export function buildBrief({ trials = [], abcLogs = [], carnet = [], focus = [], pinned = [], goalResults = null, day, orthoLogs = [], scheduleLogs = [], evaluate = null } = {}) {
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
  const hardDays = difficultDays(abcLogs, carnet);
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
  for (const hardDay of hardDays) {
    const bucket = byWeek.get(weekKeyOfDay(hardDay));
    if (bucket) bucket.difficult += 1;
  }
  // Lot AL (A17-11) : les grands chiffres parlent des 7 derniers jours, pas de la semaine à peine commencée.
  const recent = (value) => value >= addDays(day, -6) && value <= day;
  const scored7 = scored.filter((t) => recent(t.day));
  const last7 = {
    activeDays: [...activityDays].filter(recent).length,
    plus: scored7.filter((t) => t.result === 'plus').length,
    prompt: scored7.filter((t) => t.result === 'prompt').length,
    minus: scored7.filter((t) => t.result === 'minus').length,
    difficult: hardDays.filter(recent).length,
  };

  const weeks = uniqueWeeks.map((week) => byWeek.get(week));
  const from120 = addDays(day, -119);
  const marks = marksOf(carnet, { from: from120, to: day }).slice(-30).map((m) => ({ day: m.day, kind: m.kind }));
  const counts = tagCountsOf(carnet, { from: addDays(day, -27), to: day });
  const tags28 = {};
  for (const tag of CARNET_TAGS) if (counts[tag] > 0) tags28[tag] = counts[tag];

  // Derniers objectifs atteints : jour fourni par le résultat, sinon premier jour où la règle a été remplie.
  // Sans jour sûr, l'objectif n'est pas listé : jamais une date inventée.
  const milestones = [];
  for (const [goalId, result] of goalEntries(goalResults)) {
    if (!GOAL_IDS.has(goalId) || result?.status !== 'done') continue;
    const reached = validDay(result.day) ? result.day : reachedDayOf(goalId, allTrials, evaluate, day);
    if (reached) milestones.push({ goalId, day: reached, ...(result.aConsolider ? { consolider: true } : {}) }); // 11.07 (réponse 48)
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
    last7,
  };
}

// Objectifs en cours à regarder ensemble : 8 essais cotés sur 14 jours (hors journée difficile),
// part de réussites sans aide de la dernière semaine non supérieure à la précédente et sous 50 %.
// Lot AL (A17-07) : les deux semaines doivent avoir des essais ; un objectif laissé de côté n'est pas « sans avancée ».
export function watchGoals(trials, goalResults, { day } = {}) {
  if (!validDay(day)) return [];
  const start14 = addDays(day, -13);
  const startLast = addDays(day, -6);
  const startPrev = addDays(day, -13);
  const endPrev = addDays(day, -7);
  // 11.07 (réponse 48) : un objectif atteint mais « à consolider » peut être regardé ensemble ; avant, il redevenait « en cours ».
  const statuses = new Map(goalEntries(goalResults).map(([id, result]) => [id, result?.aConsolider ? 'progress' : (result?.status || 'todo')]));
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
    if (!last.length || !prev.length) continue;
    const share = (rows) => rows.filter((t) => t.result === 'plus').length / rows.length;
    const lastShare = share(last);
    const prevShare = share(prev);
    if (lastShare <= prevShare && lastShare < 0.5) candidates.push({ goalId, worked: list.length });
  }
  candidates.sort((a, b) => (b.worked === a.worked ? a.goalId.localeCompare(b.goalId) : b.worked - a.worked));
  return candidates.slice(0, 2).map((item) => item.goalId);
}

// Comptes d'aide par semaine pour un objectif (8 semaines, de la plus ancienne à la plus récente).
// Sert aux petites barres empilées « Progrès par objectif » (L X-06) ; mêmes catégories que le résumé.
// trials : tous les essais cotés de la semaine ; partial : semaine en cours (pour promptTrend).
export function helpWeeksFor(trials, goalId, { day, environment = null, intervenant = null } = {}) {
  if (!validDay(day)) return [];
  const weekKeys = [];
  for (let i = 7; i >= 0; i -= 1) weekKeys.push(weekKeyOfDay(addDays(day, -7 * i)));
  const uniqueWeeks = [...new Set(weekKeys)].sort().slice(-8);
  const byWeek = new Map(uniqueWeeks.map((week) => [week, {
    week, trials: 0, partial: week === weekKeyOfDay(day) && weekKeyOfDay(addDays(day, 1)) === week,
    plus: 0, verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 0,
    prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 0 },
  }]));
  const pool = (Array.isArray(trials) ? trials : []).filter((t) => t && t.day && dansUnTaux(t)
    && (!goalId || t.goalId === goalId)
    && (!environment || t.environment === environment)
    && (!intervenant || t.intervenant === intervenant)
    && !(t.meta && /^probe-/.test(String(t.meta.kind || ''))))
    .filter((t) => t.day <= day);
  for (const trial of pool) {
    const bucket = byWeek.get(weekKeyOfDay(trial.day));
    if (!bucket) continue;
    bucket.trials += 1;
    if (trial.result === 'plus') bucket.plus += 1;
    else if (trial.result === 'prompt') {
      const cat = promptBuckets(trial);
      if (cat) { bucket.prompts[cat] += 1; bucket[cat] += 1; }
    }
  }
  return uniqueWeeks.map((week) => byWeek.get(week));
}

// Compare les 4 premières et les 4 dernières semaines : moyennes par semaine et phrase si ça bouge.
// Lot AL (A17-12) : la semaine en cours et les semaines sans essai ne comptent pas, et il faut au moins 2 semaines
// utiles de chaque côté. day : jour du résumé (sans lui, seule la marque « partial » de helpWeeksFor est regardée).
export function promptTrend(weeks, { day = null } = {}) {
  const list = Array.isArray(weeks) ? weeks.filter((w) => w && typeof w === 'object') : [];
  const current = validDay(day) && weekKeyOfDay(addDays(day, 1)) === weekKeyOfDay(day) ? weekKeyOfDay(day) : null;
  const useful = (week) => week.partial !== true && (!current || week.week !== current)
    && (week.trials === undefined || int(week.trials) > 0);
  const half = Math.ceil(list.length / 2);
  const before = list.slice(0, half).filter(useful);
  const after = list.slice(half).filter(useful);
  const average = (part) => Object.fromEntries(PROMPT_KEYS.map((key) => [key,
    Math.round(part.reduce((total, week) => total + int(week.prompts?.[key]), 0) / (part.length || 1))]));
  const from = average(before);
  const to = average(after);
  if (before.length < 2 || after.length < 2) return { from, to, changes: [], sentence: null };
  const changes = [];
  for (const key of PROMPT_KEYS) {
    if (from[key] !== to[key]) changes.push({ key, from: from[key], to: to[key], delta: to[key] - from[key] });
  }
  changes.sort((a, b) => (Math.abs(b.delta) === Math.abs(a.delta) ? a.key.localeCompare(b.key) : Math.abs(b.delta) - Math.abs(a.delta)));
  let sentence = null;
  if (changes.length) {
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
      milestones.push({ goalId: item.goalId, day: item.day, ...(item.consolider === true ? { consolider: true } : {}) });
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
