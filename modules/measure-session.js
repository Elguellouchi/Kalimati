// measure-session.js — logique des séances de mesure (validation, démarrage, fin, abandon, résumés, séries et CSV), sans DOM.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ../db.js, ./compte-messages.js ; ./error-log.js (import dynamique).
// API exportée : MEASURE_TYPES, MEASURE_ACTIVITIES, MEASURE_PLACES, isMeasureSessionId, validateMeasureSession, getActiveMeasureSession, getActiveMeasureSessionId, onMeasureSessionChange, initMeasureSession, startMeasureSession, finishMeasureSession, abandonMeasureSession, setMeasureSessionAside, measureCountsFrozen, plannedEndOf, measureSessionIsLate, calculateMeasureSummary, buildMeasureSessionSeries, findBaselineInterventionBoundary, buildMeasureSessionsCsv.
// État partagé : la séance en cours (mémoire vive) et ses abonnés.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (import dynamique, cas attrapés).
// Tests : tools/test-measure-session.mjs, tools/test-i18n-csv.mjs, tools/test-relecture-11.11.mjs, tools/e2e/measure-session.spec.mjs.

import * as db from '../db.js';
import { trierMessages } from './compte-messages.js';
// Journal chargé à la demande : ce module est importé par backup.js dans Node (sans DOM).
const journal = (detail) => import('./error-log.js')
  .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'modules/measure-session.js', sev: 'warn' }))
  .catch(() => {});

const MAX_NOTES = 500;
const SESSION_ID = /^ms-\d{10,16}-[a-f0-9]{8}$/;
const OBSERVER = /^[\p{L}]{2,4}$/u;
const SUMMARY_FIELDS = ['messagesEnfant', 'messagesModele', 'motsDifferentsEnfant', 'dureeReelleSec'];
const FIELDS = new Set(['id', 'type', 'startTs', 'endTs', 'plannedMin', 'observer', 'notes', 'activity', 'place', 'abandonnee', ...SUMMARY_FIELDS]);
const CSV_COLUMNS = ['id', 'type', 'startTs', 'endTs', 'plannedMin', 'activity', 'place', 'duree_reelle_sec', 'messages_enfant', 'messages_modele', 'mots_differents_enfant'];
const pad = (value) => String(value).padStart(2, '0');

export const MEASURE_TYPES = ['baseline', 'intervention', 'suivi'];
export const MEASURE_ACTIVITIES = ['repas', 'jeu_libre', 'livre', 'bain', 'autre'];
export const MEASURE_PLACES = ['maison', 'ecole', 'cabinet'];

export function isMeasureSessionId(value) {
  return typeof value === 'string' && SESSION_ID.test(value);
}

export function validateMeasureSession(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (Object.keys(raw).some((key) => !FIELDS.has(key))) return null;
  const { id, type, startTs, endTs, plannedMin, observer, notes, activity, place } = raw;
  if (!isMeasureSessionId(id)) return null;
  if (!MEASURE_TYPES.includes(type)) return null;
  if (!Number.isSafeInteger(startTs) || startTs <= 0) return null;
  if (endTs !== null && (!Number.isSafeInteger(endTs) || endTs < startTs)) return null;
  if (![5, 10, 15].includes(plannedMin)) return null;
  if (typeof observer !== 'string' || !OBSERVER.test(observer)) return null;
  if (typeof notes !== 'string' || notes.length > MAX_NOTES) return null;
  if (!MEASURE_ACTIVITIES.includes(activity)) return null;
  if (!MEASURE_PLACES.includes(place)) return null;
  const out = { id, type, startTs, endTs, plannedMin, observer, notes, activity, place };
  // Lot AL (A17-02) : séance abandonnée ou retirée : gardée, montrée comme telle, jamais comptée. Seule valeur admise : true.
  if (raw.abandonnee !== undefined) {
    if (raw.abandonnee !== true || endTs === null) return null;
    out.abandonnee = true;
  }
  // R1 : les comptes figés à la fin d'une séance voyagent avec la fiche. Soit tous présents, soit aucun.
  const present = SUMMARY_FIELDS.filter((field) => raw[field] !== undefined);
  if (present.length) {
    if (present.length !== SUMMARY_FIELDS.length) return null;
    for (const field of SUMMARY_FIELDS) {
      if (!Number.isSafeInteger(raw[field]) || raw[field] < 0) return null;
      out[field] = raw[field];
    }
  }
  return out;
}

let activeSession = null;
const listeners = new Set();
const copy = (session) => (session ? { ...session } : null);

export function getActiveMeasureSession() {
  return copy(activeSession);
}

export function getActiveMeasureSessionId() {
  return activeSession ? activeSession.id : null;
}

export function onMeasureSessionChange(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function setActive(next) {
  activeSession = next ? validateMeasureSession(next) : null;
  for (const listener of [...listeners]) {
    try { listener(copy(activeSession)); } catch { journal('caught_un_abonne_defaillant_ne_casse_pas_la_sea'); }
  }
}

const dbStorage = {
  put: (session) => db.putMeasureSession(session),
  getAll: () => db.getAllMeasureSessions(),
};

function randomHex(random) {
  const part = () => Math.min(0xffff, Math.floor(random() * 0x10000)).toString(16).padStart(4, '0');
  return `${part()}${part()}`;
}

export async function initMeasureSession(options = {}) {
  const storage = options.storage || dbStorage;
  const rows = await storage.getAll();
  const open = (Array.isArray(rows) ? rows : [])
    .map((row) => validateMeasureSession(row))
    .filter((session) => session && session.endTs === null)
    .sort((a, b) => b.startTs - a.startTs)[0] || null;
  setActive(open);
  return getActiveMeasureSession();
}

export async function startMeasureSession(input, options = {}) {
  if (activeSession) return null;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const random = typeof options.random === 'function' ? options.random : Math.random;
  const storage = options.storage || dbStorage;
  const startTs = now();
  const candidate = validateMeasureSession({
    id: `ms-${startTs}-${randomHex(random)}`,
    type: input?.type,
    startTs,
    endTs: null,
    plannedMin: input?.plannedMin,
    observer: input?.observer,
    notes: '',
    activity: input?.activity,
    place: input?.place,
  });
  if (!candidate) return null;
  await storage.put(candidate);
  setActive(candidate);
  return getActiveMeasureSession();
}

export async function finishMeasureSession(input = {}, options = {}) {
  if (!activeSession) return null;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const storage = options.storage || dbStorage;
  const base = validateMeasureSession({
    ...activeSession,
    endTs: input.endTs ?? now(),
    notes: input.notes ?? '',
  });
  if (!base || base.endTs === null) return null;
  // R1 : on fige les comptes dans la fiche. Ils ne dépendront plus du journal, qui peut être
  // effacé, purgé ou mis en pause après la séance.
  const entries = Array.isArray(options.entries) ? options.entries : [];
  const summary = calculateMeasureSummary(base, entries, { now: base.endTs });
  const finished = validateMeasureSession({ ...base, ...summary });
  if (!finished) return null;
  await storage.put(finished);
  setActive(null);
  return finished;
}

// R3 : quand l'horloge du téléphone recule sous le début de séance, la fin normale est refusée
// et la séance ne pourrait plus jamais se fermer. L'abandon ferme toujours la séance, sans
// attendre une date de fin valide : endTs vaut au moins startTs.
export async function abandonMeasureSession(options = {}) {
  if (!activeSession) return null;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const storage = options.storage || dbStorage;
  const notes = typeof options.notes === 'string' ? options.notes.slice(0, MAX_NOTES) : activeSession.notes; // une note déjà tapée n'est pas perdue
  const abandoned = validateMeasureSession({ ...activeSession, notes, endTs: Math.max(now(), activeSession.startTs), abandonnee: true });
  if (!abandoned) return null;
  await storage.put(abandoned);
  setActive(null);
  return abandoned;
}

// Les comptes d'une séance terminée normalement sont figés dans sa fiche ; pas ceux d'une séance abandonnée.
export const measureCountsFrozen = (session) => SUMMARY_FIELDS.every((field) => typeof session?.[field] === 'number');

// Lot AL (A17-02) : retire une séance terminée des mesures, ou l'y remet. Rien n'est effacé : ses comptes sont figés avant.
export async function setMeasureSessionAside(session, aside, options = {}) {
  const valid = validateMeasureSession(session);
  if (!valid || valid.endTs === null) return null;
  const storage = options.storage || dbStorage;
  const rest = { ...valid };
  delete rest.abandonnee;
  const next = validateMeasureSession(aside
    ? { ...rest, ...calculateMeasureSummary(rest, options.entries), abandonnee: true }
    : rest);
  if (!next) return null;
  await storage.put(next);
  return next;
}

// Lot AL (A17-04) : une séance oubliée. Au-delà d'une fois et demie la durée prévue, l'adulte choisit ce qui compte.
export const plannedEndOf = (session) => session.startTs + session.plannedMin * 60000;
export const measureSessionIsLate = (session, now = Date.now()) => now - session.startTs > session.plannedMin * 90000;

// 11.11 : `net` faux = la règle d'avant, où relire la phrase avec ▶ ajoutait un message. Elle sert seulement à reconnaître une séance comptée ainsi.
function countSession(valid, entries, endTs, net) {
  const own = (Array.isArray(entries) ? entries : []).filter((entry) => entry && entry.session === valid.id && Array.isArray(entry.wordIds)
    && Number.isFinite(entry.ts) && entry.ts >= valid.startTs && entry.ts <= endTs);
  const kept = net ? trierMessages(own).messages : own;
  const child = kept.filter((entry) => entry.source === 'enfant');
  return {
    messagesEnfant: child.length,
    messagesModele: kept.filter((entry) => entry.source === 'modele').length,
    motsDifferentsEnfant: new Set(child.flatMap((entry) => entry.wordIds)).size,
  };
}

export function calculateMeasureSummary(session, entries, options = {}) {
  const valid = validateMeasureSession(session);
  if (!valid) return { messagesEnfant: 0, messagesModele: 0, motsDifferentsEnfant: 0, dureeReelleSec: 0 };
  // R1 : une séance terminée garde ses comptes figés. Effacer le journal ne la remet jamais à zéro.
  if (measureCountsFrozen(valid)) {
    const frozen = { messagesEnfant: valid.messagesEnfant, messagesModele: valid.messagesModele, motsDifferentsEnfant: valid.motsDifferentsEnfant, dureeReelleSec: valid.dureeReelleSec };
    // 11.11 : le journal a encore toutes ses lignes (l'ancien compte retombe juste) : elle suit la même règle que les nouvelles. Sinon, son nombre reste.
    const old = countSession(valid, entries, valid.endTs ?? valid.startTs, false);
    const same = old.messagesEnfant === frozen.messagesEnfant && old.messagesModele === frozen.messagesModele;
    return same ? { ...frozen, ...countSession(valid, entries, valid.endTs ?? valid.startTs, true) } : frozen;
  }
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const endTs = valid.endTs ?? now;
  return { ...countSession(valid, entries, endTs, true), dureeReelleSec: Math.max(0, Math.round((endTs - valid.startTs) / 1000)) };
}

export function buildMeasureSessionSeries(sessions, entries, options = {}) {
  const activity = options.activity;
  if (!MEASURE_ACTIVITIES.includes(activity)) throw new TypeError('Activité de graphique inconnue');
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  return (Array.isArray(sessions) ? sessions : [])
    .map((session) => validateMeasureSession(session))
    .filter((session) => session && session.endTs !== null && !session.abandonnee && session.activity === activity)
    .sort((a, b) => a.startTs - b.startTs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((session) => ({
      id: session.id,
      type: session.type,
      startTs: session.startTs,
      endTs: session.endTs,
      activity: session.activity,
      ...calculateMeasureSummary(session, entries, { now }),
    }));
}

export function findBaselineInterventionBoundary(series) {
  if (!Array.isArray(series)) return null;
  for (let index = 1; index < series.length; index += 1) {
    if (series[index - 1]?.type === 'baseline' && series[index]?.type === 'intervention') return index;
  }
  return null;
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r\n]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function dayKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function buildMeasureSessionsCsv(sessions, entries, options = {}) {
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const lines = [CSV_COLUMNS.join(';')];
  const ended = (Array.isArray(sessions) ? sessions : [])
    .map((session) => validateMeasureSession(session))
    .filter((session) => session && session.endTs !== null && !session.abandonnee)
    .sort((a, b) => a.startTs - b.startTs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const session of ended) {
    const summary = calculateMeasureSummary(session, entries, { now });
    lines.push([
      session.id,
      session.type,
      session.startTs,
      session.endTs,
      session.plannedMin,
      session.activity,
      session.place,
      summary.dureeReelleSec,
      summary.messagesEnfant,
      summary.messagesModele,
      summary.motsDifferentsEnfant,
    ].map(csvCell).join(';'));
  }
  return {
    filename: `kalimati-seances-${dayKey(options.date || new Date())}.csv`,
    content: `\uFEFF${lines.join('\r\n')}\r\n`,
  };
}
