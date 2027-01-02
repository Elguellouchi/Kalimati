// followup-schema.js — Fiche de suivi pseudonymisée : schéma pur, sans DOM ni réseau.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : essais-comptes.js, brief-data.js (Lot X : résumé facultatif de la fiche), fiche-detail.js (Lot AM : détail facultatif pour le psychologue et l'orthophoniste).
// API exportée : newFollowupCode, ageYearsOf, ageBandOf, normalizeFollowup, parseFollowupText, seriesOf, percentOf, promptTotal, summaryOf, echangesSeuls, weatherOf, weatherBetween, comparables, recentAutonomy, latestCard, previousCard, cardDeLEspace, completerDetails, isFutureDay, goalStateText, sectionAverages…
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// Fiche de suivi pseudonymisée : schéma pur, sans DOM ni réseau.
// Le téléphone de la famille construit la fiche ; l'espace thérapeute la valide avant de la garder.
// Rien d'identifiant ici : ni prénom, ni photo, ni voix, ni date de naissance, ni texte libre.

import { normalizeBrief } from './brief-data.js';
import { lireDetailPsy, lireDetailOrtho } from './fiche-detail.js';
import { aUnTaux } from './essais-comptes.js';

export { normalizeBrief };

export const FOLLOWUP_KIND = 'kalimati-followup';
export const FOLLOWUP_VERSION = 1;
// Alphabet sans I, O, 0 ni 1 : un code se lit et se recopie sans confusion.
export const CODE_RE = /^KALI-[A-HJ-NP-Z2-9]{4}$/;
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const GOAL_ID_RE = /^[A-Z]\.[0-9]{1,2}$/;
const SAFE_ID_RE = /^[a-z][a-z0-9_-]{0,19}$/;
const AGE_BANDS = ['moins de 4 ans', '4 à 6 ans', '7 à 9 ans', '10 à 12 ans', '13 ans et plus'];
const STATUSES = new Set(['todo', 'progress', 'done']);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_SNAPSHOT_GOALS = 200;
const MAX_SNAPSHOT_DAYS = 120;

export function newFollowupCode() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return `KALI-${[...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('')}`;
}

// Lot AL (A17-21) : l'âge est un texte libre. « 30 mois » = 2 ans et demi ; « 2 ans 6 mois » = 2 ans ; au-delà de 25, illisible.
export function ageYearsOf(age) {
  const text = String(age ?? '').replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660));
  let years = Number.parseInt(text, 10);
  const months = /mois|month|mes|ch?har|ch?her|\d ?m\b|شهر|شهور|أشهر/i.test(text) && !/\ban|year|año|3am|عام|سن/i.test(text);
  if (months) years /= 12;
  return Number.isFinite(years) && years > 0 && years <= 25 ? years : null;
}

export function ageBandOf(age) {
  const years = ageYearsOf(age);
  if (years === null) return null;
  if (years < 4) return AGE_BANDS[0];
  if (years < 7) return AGE_BANDS[1];
  if (years < 10) return AGE_BANDS[2];
  if (years < 13) return AGE_BANDS[3];
  return AGE_BANDS[4];
}

const int = (value, max = 1e6) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : 0;
};
const pct = (value) => {
  if (value === null || value === undefined || value === '') return null; // pas de mesure n'est pas 0 % (A17-20)
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null;
};
// Lot AL (A05-31) : un jour qui n'existe pas (« 2026-02-30 ») est refusé ici, pas par le serveur.
const dayOrNull = (value) => {
  if (typeof value !== 'string' || !DAY_RE.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
};
const safeId = (value) => (typeof value === 'string' && SAFE_ID_RE.test(value) ? value : null);

// Reconstruit la fiche champ par champ : tout ce qui n'est pas prévu ici est écarté.
function normalizeGoals(list) {
  return Array.isArray(list) ? list.slice(0, MAX_SNAPSHOT_GOALS).flatMap((g) => {
    if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !GOAL_ID_RE.test(g.id)) return [];
    const status = STATUSES.has(g.status) ? g.status : 'todo';
    const atteint = status === 'done' ? { ...(dayOrNull(g.day) ? { day: g.day } : {}), ...(g.consolider === true ? { consolider: true } : {}) } : {}; // facultatifs : une fiche d'avant n'en a pas
    return [{ id: g.id, status, pct: pct(g.pct) ?? 0, count: int(g.count), ...atteint, ...(g.avant === true ? { avant: true } : {}), ...(g.sansTaux === true ? { sansTaux: true } : {}) }]; // sansTaux : X.3, trop peu de notes, facultatif. avant : des notes d'avant le cadenas (anciennes-notes.js), facultatif
  }) : [];
}

function normalizeDays(list) {
  const byDay = new Map();
  if (Array.isArray(list)) {
    list.slice(-MAX_SNAPSHOT_DAYS * 2).forEach((d) => {
      const dk = d && dayOrNull(d.day);
      if (dk) byDay.set(dk, { day: dk, trials: int(d.trials), autonomy: pct(d.autonomy) });
    });
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-MAX_SNAPSHOT_DAYS);
}

function normalizeRows(list, max = 12) {
  return Array.isArray(list) ? list.slice(0, max).flatMap((row) => {
    const id = safeId(row && row.id);
    return id ? [{ id, trials: int(row.trials), autonomy: pct(row.autonomy), days: int(row.days, 400) }] : [];
  }) : [];
}

function normalizePrompts(value) {
  const out = {};
  if (value && typeof value === 'object') {
    for (const [key, count] of Object.entries(value).slice(0, 12)) {
      const id = safeId(key);
      if (id) out[id] = int(count);
    }
  }
  return out;
}

function normalizeAtec(value) {
  if (!value || typeof value !== 'object' || !dayOrNull(value.day)) return null;
  return {
    day: value.day,
    total: int(value.total, 179),
    baseline: value.baseline === null || value.baseline === undefined ? null : int(value.baseline, 179),
  };
}

function normalizeTotals(totals) {
  return {
    trials: int(totals.trials),
    scored: int(totals.scored),
    plus: int(totals.plus),
    prompt: int(totals.prompt),
    minus: int(totals.minus),
    activeDays: int(totals.activeDays, 4000),
    lastDay: dayOrNull(totals.lastDay),
    ...(totals.sansF3 === true ? { sansF3: true } : {}), // facultatif : une fiche d'avant n'en a pas (voir comparables)
  };
}

// Reconstruit la fiche champ par champ : tout ce qui n'est pas prévu ici est écarté.
export function normalizeFollowup(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Fiche illisible.');
  if (raw.kind !== FOLLOWUP_KIND) throw new Error('Ce fichier n’est pas une fiche Kalimati.');
  if (Number(raw.v) !== FOLLOWUP_VERSION) throw new Error(`Version de fiche non prise en charge (${raw.v ?? '?'}).`);
  const code = typeof raw.code === 'string' ? raw.code.trim().toUpperCase() : '';
  if (!CODE_RE.test(code)) throw new Error('Code de fiche invalide (attendu : KALI-XXXX).');
  const day = dayOrNull(raw.day);
  if (!day) throw new Error('Date de fiche invalide.');

  const totals = raw.totals && typeof raw.totals === 'object' ? raw.totals : {};
  const group = (value) => (value && typeof value === 'object' ? value : {});
  const routines = group(raw.routines);
  const routineLogs = int(routines.logs);
  const abc = group(raw.abc);
  const ortho = group(raw.ortho);
  const mlu = Number(ortho.mlu);
  // Lot AM : détail facultatif, rangé dans « abc » et « ortho ». Une fiche sans détail reste identique.
  const detail = (value) => (value ? { detail: value } : {});

  return {
    kind: FOLLOWUP_KIND,
    v: FOLLOWUP_VERSION,
    code,
    day,
    ageBand: AGE_BANDS.includes(raw.ageBand) ? raw.ageBand : null,
    totals: normalizeTotals(totals),
    // Les fiches faites avant le Lot AL écrivaient 0 quand aucun essai n'était noté : ce 0-là veut dire « pas de mesure ».
    autonomy: int(totals.scored) === 0 && Number(raw.autonomy) === 0 ? null : pct(raw.autonomy),
    goals: normalizeGoals(raw.goals),
    days: normalizeDays(raw.days),
    intervenants: normalizeRows(raw.intervenants),
    environments: normalizeRows(raw.environments),
    prompts: normalizePrompts(raw.prompts),
    routines: { logs: routineLogs, autonomous: Math.min(int(routines.autonomous), routineLogs), reminded: Math.min(int(routines.reminded), routineLogs), days: int(routines.days, 4000) },
    abc: { total: int(abc.total), last30: int(abc.last30), ...detail(lireDetailPsy(abc.detail)) },
    ortho: { total: int(ortho.total), last30: int(ortho.last30), mlu: Number.isFinite(mlu) && mlu > 0 ? Math.round(mlu * 10) / 10 : null, ...detail(lireDetailOrtho(ortho.detail)) },
    atec: normalizeAtec(raw.atec),
    // Lot X (L X-08, L X-16) : le résumé est facultatif ; une fiche sans résumé reste identique.
    ...(raw.brief !== undefined && raw.brief !== null ? { brief: normalizeBrief(raw.brief) } : {}),
  };
}

export function parseFollowupText(text) {
  let data;
  try { data = JSON.parse(String(text || '')); } catch { throw new Error('Le fichier n’est pas un JSON valide.'); }
  return normalizeFollowup(data);
}

const pad = (n) => String(n).padStart(2, '0');
const shiftDay = (day, delta) => {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d + delta);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};
export const dayGap = (from, to = todayKey()) => (from && DAY_RE.test(from) && DAY_RE.test(to) ? Math.round((Date.parse(to) - Date.parse(from)) / 86400000) : null);
// 11.07 (réponse 48) : l'état d'un objectif de la fiche, le même mot à l'écran et sur la feuille imprimée.
export function goalStateText(goal, progress = 'En cours') {
  if (goal.status !== 'done') return goal.status === 'progress' ? progress : 'À commencer';
  const atteint = goal.day ? `Atteint le ${goal.day.split('-').reverse().join('/')}` : 'Atteint';
  return goal.consolider ? `${atteint} · à consolider` : atteint;
}
export const shortDay = (day) => (DAY_RE.test(day || '') ? `${day.slice(8)}/${day.slice(5, 7)}` : '');

// Série jour par jour (les trous restent vides : on ne comble jamais avec 0).
export function seriesOf(card, days = 28, endDay = todayKey()) {
  const byDay = new Map((card?.days || []).map((d) => [d.day, d]));
  const start = shiftDay(endDay, -(days - 1));
  return Array.from({ length: days }, (_, i) => {
    const day = shiftDay(start, i);
    const entry = byDay.get(day);
    return { day, trials: entry?.trials || 0, autonomy: entry?.autonomy ?? null };
  });
}

export function percentOf(plus, total) {
  return total > 0 ? Math.round((100 * plus) / total) : null;
}

export function promptTotal(card) {
  return Object.values(card?.prompts || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

export function summaryOf(card, today = todayKey()) {
  if (!card) return { hasData: false, autonomy: null, trials: 0, goalsDone: 0, goalsProgress: 0, goalsWorked: 0, lastDay: null, daysSince: null };
  const done = card.goals.filter((g) => g.status === 'done').length;
  const progress = card.goals.filter((g) => g.status === 'progress').length;
  const lastDay = card.totals.lastDay || [...card.days].reverse().find((d) => d.trials)?.day || card.day;
  return {
    hasData: card.totals.scored > 0 || card.days.length > 0 || card.goals.some((g) => g.count > 0), // F.3 seul : aucun taux, mais la fiche est là
    autonomy: card.autonomy,
    trials: card.totals.scored,
    goalsDone: done,
    goalsProgress: progress,
    goalsWorked: card.goals.length,
    lastDay,
    daysSince: lastDay ? Math.max(0, dayGap(lastDay, today)) : null, // jamais « il y a -5 j » (A07-57)
  };
}

// 01/01/2027 (partie 2) : une famille qui ne joue qu'à F.3 n'a aucun essai noté. Là où l'écran écrirait « 0 essai », il écrit ce nombre : « 20 échanges ».
export const echangesSeuls = (card) => (card.totals.scored ? 0 : card.goals.find((g) => !aUnTaux(g.id))?.count || 0);

// Lot AL (A07-57) : un téléphone de famille mal réglé envoie une fiche datée du futur. Elle ne cache plus les vraies fiches.
export const isFutureDay = (day) => String(day || '') > shiftDay(todayKey(), 1);
const usableCards = (record) => {
  const all = record?.snapshots || [];
  const real = all.filter((card) => !isFutureDay(card.day));
  return real.length ? real : all;
};
export const latestCard = (record) => usableCards(record).at(-1) || null;
export const previousCard = (record) => usableCards(record).at(-2) || null;

// Lot AM : la famille peut envoyer une fiche au psychologue, puis une à l'orthophoniste. Chaque espace lit la dernière fiche qui porte son détail…
const PART = { psy: 'abc', ortho: 'ortho' };
export const cardDeLEspace = (record, role) => [...usableCards(record)].reverse().find((card) => card[PART[role]]?.detail) || null;
// … et deux fiches du même jour se complètent : la deuxième n'efface pas le détail que seule la première portait.
export function completerDetails(card, memeJour) {
  const manque = Object.values(PART).filter((part) => !card[part]?.detail && memeJour?.[part]?.detail);
  return manque.length ? { ...card, ...Object.fromEntries(manque.map((part) => [part, { ...card[part], detail: memeJour[part].detail }])) } : card;
}

// Lot AL (A07-14) : autonomie des 28 jours de la fiche (card.days), pesée par le nombre d'essais. null = aucun essai noté.
// Le chiffre de la fiche, lui, compte tous les essais depuis le début : un mois difficile n'y changeait presque rien.
export function recentAutonomy(card) {
  const days = (card?.days || []).filter((d) => d.trials > 0 && d.autonomy !== null);
  const trials = days.reduce((sum, d) => sum + d.trials, 0);
  return trials ? Math.round(days.reduce((sum, d) => sum + d.autonomy * d.trials, 0) / trials) : null;
}

// 31/12/2026 : avant, F.3 comptait dans les taux de la fiche ; une fiche neuve (totals.sansF3) ne le compte plus. Si l'enfant y joue, une fiche de chaque sorte
// ne se comparent pas : le professionnel lirait un recul que l'enfant n'a pas eu.
export const comparables = (a, b) => Boolean(a?.totals.sansF3) === Boolean(b?.totals.sansF3) || ![a, b].some((card) => card?.goals.some((g) => !aUnTaux(g.id)));

// Repère d'un dossier : le recul (10 points, règle d'avant) compare les 28 jours de la fiche à ceux de la fiche d'avant.
export function weatherBetween(card, avant = null) {
  const previous = comparables(card, avant) ? avant : null;
  const summary = summaryOf(card);
  const [now, before] = [recentAutonomy(card), recentAutonomy(previous)];
  if (now === null || before === null) return weatherOf(summary, previous?.autonomy ?? null);
  return weatherOf({ ...summary, recent: now }, before);
}

// Météo douce : jamais de rouge ni de note punitive, seulement un repère de suivi.
export function weatherOf(summary, previousAutonomy = null) {
  if (!summary?.hasData) return { id: 'new', emoji: '🌱', label: 'En attente de fiche', tone: 'neutral' };
  if (summary.daysSince !== null && summary.daysSince > 7) return { id: 'wait', emoji: '🌧️', label: 'À relancer', tone: 'wait' };
  if (previousAutonomy !== null && previousAutonomy !== undefined && summary.autonomy !== null && (summary.recent ?? summary.autonomy) - previousAutonomy <= -10) {
    return { id: 'watch', emoji: '⛅', label: 'Léger recul', tone: 'watch' };
  }
  if ((summary.autonomy ?? 0) >= 75) return { id: 'great', emoji: '☀️', label: 'Belle dynamique', tone: 'good' };
  return { id: 'ok', emoji: '🌤️', label: 'En progression', tone: 'good' };
}

// Moyenne par section ABLLS-R (graphique collectif), calculée sur les objectifs travaillés. F.3 n'a pas de pourcentage : il n'entre pas dans la moyenne.
export function sectionAverages(card) {
  const map = new Map();
  for (const goal of card?.goals || []) {
    const section = goal.id.split('.')[0];
    if (!map.has(section)) map.set(section, { worked: 0, scored: 0, done: 0 });
    const entry = map.get(section);
    const compte = aUnTaux(goal.id) && !goal.sansTaux && (goal.count > 0 || goal.pct > 0);
    entry.worked += 1;
    entry.scored += compte ? 1 : 0;
    entry.done += goal.status === 'done' ? 1 : 0;
    entry.pct = (entry.pct || 0) + (compte ? goal.pct : 0);
  }
  for (const entry of map.values()) entry.pct = entry.scored ? Math.round(entry.pct / entry.scored) : 0;
  return map;
}

export function collectiveKpis(patients, endDay = todayKey()) {
  const latest = patients.map(latestCard).filter(Boolean);
  let autonomySum = 0;
  let autonomyCount = 0;
  let goalsDone = 0;
  let trialsWeek = 0;
  let active7 = 0;
  latest.forEach((card) => {
    const summary = summaryOf(card, endDay);
    if (summary.autonomy !== null) { autonomySum += summary.autonomy; autonomyCount += 1; }
    goalsDone += summary.goalsDone;
    if (summary.daysSince !== null && summary.daysSince <= 7) active7 += 1;
    trialsWeek += seriesOf(card, 7, endDay).reduce((sum, d) => sum + d.trials, 0);
  });
  return {
    patients: patients.length,
    withData: latest.length,
    active7,
    autonomy: autonomyCount ? Math.round(autonomySum / autonomyCount) : null,
    goalsDone,
    trialsWeek,
  };
}

// Lignes du suivi de l'accompagnement (école / AVS / maison / routines).
export function avsRows(patients) {
  return patients.map((patient) => {
    const card = latestCard(patient);
    const summary = summaryOf(card);
    const env = (id) => card?.environments.find((e) => e.id === id) || null;
    const teacher = card?.intervenants.find((e) => e.id === 'teacher') || null;
    return {
      code: patient.code,
      label: patient.label,
      emoji: patient.emoji,
      card,
      summary,
      school: env('school'),
      home: env('home'),
      clinic: env('clinic'),
      teacher,
      prompts: promptTotal(card),
      routines: card?.routines || { logs: 0, autonomous: 0, reminded: 0, days: 0 },
      weather: weatherBetween(card, previousCard(patient)), // même météo que dans le dossier (A07-16)
    };
  });
}

// Points de la courbe d'autonomie : segments séparés pour ne pas relier des jours sans données.
export function sparklinePaths(values, width = 120, height = 36) {
  const pad = 3;
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const yOf = (value) => height - pad - (Math.max(0, Math.min(100, value)) / 100) * (height - pad * 2);
  const points = values.map((value, i) => (value === null || value === undefined ? null : { x: pad + i * step, y: yOf(value) }));
  const segments = [];
  let current = [];
  points.forEach((point) => {
    if (!point) { if (current.length > 1) segments.push(current); current = []; return; }
    current.push(point);
  });
  if (current.length > 1) segments.push(current);
  const dots = points.filter((point) => point);
  const last = [...points].reverse().find((point) => point) || null;
  return {
    segments: segments.map((list) => list.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')),
    dots,
    last,
    width,
    height,
  };
}
