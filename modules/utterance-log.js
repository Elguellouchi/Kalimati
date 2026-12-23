// utterance-log.js — journal local des mots dits : validation, file d'attente, écriture différée et purge.
// v10.62 : les catchs du diagnostic local sont journalisés à la demande (JS_RUNTIME).
// Dépendances : ../db.js, ./measure-session.js (et ./error-log.js importé à la demande).
// API exportée : localDay, retentionCutoff, validateUtteranceLogEntry, buildUtteranceEntry, createUtteranceLogController, initUtteranceLog, recordUtterance, flushUtteranceLogs, setUtteranceJournalEnabled, getUtteranceJournalEnabled, clearUtteranceLogs, purgeExpiredUtteranceLogs.
// État partagé : la file des mots pas encore écrits (mémoire vive) ; réglage « utteranceJournalEnabled » en base.
// Journal erreurs : JS_RUNTIME.
// Tests : tools/test-utterance-log.mjs, tools/test-backup-utterance-log.mjs, tools/e2e/utterance-log.spec.mjs.
import * as db from '../db.js';
import { isMeasureSessionId, getActiveMeasureSessionId } from './measure-session.js';
// Journal chargé à la demande : backup.js importe ce module dans Node (sans DOM).
const journal = (detail) => import('./error-log.js')
  .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'modules/utterance-log.js', sev: 'warn' }))
  .catch(() => {});

const SETTING_KEY = 'utteranceJournalEnabled';
const FLUSH_MS = 5000;
const MAX_RETRY_MS = 300000;
const MAX_WORD_IDS = 64;
const WORD_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const ENTRY_ID = /^u-\d{10,16}-[a-f0-9]{8}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const LANG = /^[a-z]{2,3}$/;
// 11.07 (réponse 52) : le moment de la phrase (Hier / Maintenant / Après), pour écrire « Je veux manger du pain » dans le journal. Les lignes déjà
// enregistrées n'ont pas ce champ : elles gardent leur liste de mots, rien n'est réécrit. Un ancien téléphone l'ignore.
const TEMPS = ['present', 'past', 'future'];
const PAGE = /^(?:base:[a-z0-9_-]{1,64}|place:[A-Za-z0-9_.:-]{1,96}|scene:[A-Za-z0-9_.:-]{1,96}|toilet|phrase)$/;

const pad = (value) => String(value).padStart(2, '0');

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function retentionCutoff(date = new Date()) {
  const cutoff = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  cutoff.setDate(cutoff.getDate() - 399);
  return localDay(cutoff);
}

function validDay(day) {
  if (typeof day !== 'string' || !DAY.test(day)) return false;
  const [year, month, date] = day.split('-').map(Number);
  if (year < 1000 || month < 1 || month > 12 || date < 1 || date > 31) return false;
  const parsed = new Date(year, month - 1, date);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === date;
}

export function validateUtteranceLogEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { id, ts, day, wordIds, source, mode, lang, page, session } = raw;
  if (typeof id !== 'string' || !ENTRY_ID.test(id)) return null;
  if (!Number.isSafeInteger(ts) || ts <= 0 || !id.startsWith(`u-${ts}-`)) return null;
  if (!validDay(day)) return null;
  if (!Array.isArray(wordIds) || wordIds.length < 1 || wordIds.length > MAX_WORD_IDS) return null;
  if (!wordIds.every((wordId) => typeof wordId === 'string' && WORD_ID.test(wordId))) return null;
  if (!['enfant', 'modele'].includes(source)) return null;
  if (!['carte', 'phrase'].includes(mode)) return null;
  if (mode === 'carte' && wordIds.length !== 1) return null;
  if (typeof lang !== 'string' || !LANG.test(lang)) return null;
  if (typeof page !== 'string' || !PAGE.test(page)) return null;
  if (session !== null && !isMeasureSessionId(session)) return null;
  return { id, ts, day, wordIds: [...wordIds], source, mode, lang, page, session, ...(mode === 'phrase' && TEMPS.includes(raw.temps) ? { temps: raw.temps } : {}) };
}

function randomHex(random) {
  const part = () => Math.min(0xffff, Math.floor(random() * 0x10000)).toString(16).padStart(4, '0');
  return `${part()}${part()}`;
}

export function buildUtteranceEntry(context = {}, options = {}) {
  const now = options.now || Date.now;
  const date = options.date || (() => new Date(now()));
  const random = options.random || Math.random;
  const ts = now();
  if (!Number.isSafeInteger(ts) || ts <= 0) return null;
  const cards = Array.isArray(context.cards) ? context.cards : [];
  const wordIds = cards.map((card) => {
    if (!card || typeof card !== 'object' || card.extra) return null;
    const wordId = typeof card.wordId === 'string' && card.wordId ? card.wordId : card.id;
    return typeof wordId === 'string' && WORD_ID.test(wordId) ? wordId : null;
  }).filter(Boolean).slice(0, MAX_WORD_IDS);
  if (!wordIds.length) return null;
  return validateUtteranceLogEntry({
    id: `u-${ts}-${randomHex(random)}`,
    ts,
    day: localDay(date()),
    wordIds,
    source: context.source,
    mode: context.mode,
    lang: context.lang,
    page: context.page,
    temps: context.temps,
    session: isMeasureSessionId(options.session) ? options.session : null,
  });
}

export function createUtteranceLogController(options = {}) {
  const storage = options.storage;
  if (!storage || typeof storage.putLogs !== 'function') throw new TypeError('Stockage du journal manquant');
  const now = options.now || Date.now;
  const flushMs = options.flushMs ?? FLUSH_MS;
  const setTimer = options.setTimer || setTimeout;
  const clearTimer = options.clearTimer || clearTimeout;
  const visibilityTarget = options.visibilityTarget ?? globalThis.document;
  const onDiagnostic = options.onDiagnostic || (() => {});
  const saveEnabled = options.saveEnabled || (async () => {});
  // Lot AL (A17-40) : fourni seulement si le réglage n'a pas pu être lu au démarrage. Les mots attendent alors en
  // mémoire et le choix du parent est relu avant toute écriture.
  let readEnabled = options.readEnabled || null;
  let chosen = false;
  const getSession = options.getSession || (() => null);
  let enabled = options.enabled !== false;
  let queue = [];
  let timer = null;
  let waitMs = flushMs;
  let flushing = false;
  let clearing = false;
  let flushPromise = null;
  let clearPromise = null;

  const diagnostic = (type) => {
    try { onDiagnostic(type); } catch { journal('caught_le_diagnostic_local_ne_doit_pas_casser_l'); }
  };
  const clearFlushTimer = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };
  const armFlushTimer = () => {
    if (timer !== null || !queue.length || clearing || flushing) return;
    timer = setTimer(() => { timer = null; void flush(); }, waitMs);
  };
  const settleSetting = async () => {
    const read = readEnabled;
    if (!read) return;
    const saved = await read();
    if (readEnabled !== read) return;
    readEnabled = null;
    if (saved !== false) return;
    queue = []; // le journal était en pause : rien de ce qui a été dit depuis l'ouverture n'est gardé
    if (!chosen) enabled = false;
  };
  // Vrai = tous les mots acceptés jusqu'ici sont écrits. Lot AL (A17-38) : un mot dit pendant une écriture en cours
  // part dans l'écriture suivante, au lieu d'être annoncé comme écrit.
  const flush = () => {
    if (clearing) return clearPromise.then(() => flush());
    if (flushing) return flushPromise.then(() => (queue.length ? flush() : true));
    if (!queue.length) return Promise.resolve(true);
    flushing = true;
    const operation = (readEnabled ? settleSetting() : Promise.resolve()).then(async () => {
      const snapshot = queue.slice();
      if (!snapshot.length) return true;
      await storage.putLogs(snapshot);
      const written = new Set(snapshot.map((entry) => entry.id));
      queue = queue.filter((entry) => !written.has(entry.id));
      waitMs = flushMs;
      return true;
    }).catch(() => {
      // Lot AL (A17-39) : mémoire pleine, on réessaie de moins en moins souvent (5 minutes au plus).
      waitMs = Math.min(waitMs * 2, MAX_RETRY_MS);
      diagnostic('utterance_log_flush_failed');
      return false;
    }).finally(() => {
      flushing = false;
      flushPromise = null;
      armFlushTimer();
    });
    flushPromise = operation;
    return operation;
  };
  const onVisibility = () => {
    if (visibilityTarget?.visibilityState === 'hidden') void flush();
  };
  visibilityTarget?.addEventListener?.('visibilitychange', onVisibility);

  const record = (context) => {
    if (!enabled) return null;
    let entry;
    try {
      let session = null;
      try { session = getSession(); } catch { session = null; }
      entry = buildUtteranceEntry(context, { now, date: options.date, random: options.random, session });
    } catch { diagnostic('utterance_log_record_failed'); return null; } // la voix, elle, est déjà partie
    if (!entry) return null;
    queue.push(entry);
    armFlushTimer();
    return entry;
  };
  // Le choix vaut tout de suite, même si le téléphone refuse de le garder ; l'erreur remonte alors à l'écran (A17-28).
  const setEnabled = async (value) => {
    enabled = Boolean(value);
    chosen = true;
    if (!enabled) clearFlushTimer();
    try { await settleSetting(); } catch { diagnostic('utterance_log_setting_failed'); }
    let saveError = null;
    try { await saveEnabled(enabled); } catch (error) { saveError = error; diagnostic('utterance_log_setting_failed'); }
    if (!enabled) await flush();
    armFlushTimer();
    if (saveError) throw saveError;
    return enabled;
  };
  const clear = () => {
    if (clearPromise) return clearPromise;
    clearing = true;
    clearFlushTimer();
    queue = [];
    const pendingWrite = flushPromise || Promise.resolve(false);
    clearPromise = (async () => {
      let ok = false;
      try {
        await pendingWrite;
        await storage.clearLogs(); // ne rend rien : seule une exception est un échec (A17-27)
        ok = true;
      } catch {
        diagnostic('utterance_log_clear_failed');
      } finally {
        clearing = false;
        clearPromise = null;
        armFlushTimer();
      }
      return ok;
    })();
    return clearPromise;
  };
  const purge = async () => {
    try {
      await storage.purgeBefore(retentionCutoff(new Date(now())));
      return true;
    } catch {
      diagnostic('utterance_log_purge_failed');
      return false;
    }
  };

  return {
    record,
    flush,
    setEnabled,
    clear,
    purge,
    settleSetting,
    queueSize: () => queue.length,
    queueEntries: () => queue.map((entry) => ({ ...entry, wordIds: [...entry.wordIds] })),
    flushing: () => flushing,
    enabled: () => enabled,
  };
}

let controller = null;
let controllerPromise = null;

export async function initUtteranceLog() {
  if (!controllerPromise) {
    controllerPromise = (async () => {
      let enabled = true;
      let readEnabled = null;
      try {
        const saved = await db.getSetting(SETTING_KEY);
        if (typeof saved === 'boolean') enabled = saved;
      } catch {
        void journal('utterance_log_setting_failed');
        readEnabled = () => db.getSetting(SETTING_KEY);
      }
      controller = createUtteranceLogController({
        enabled,
        readEnabled,
        storage: {
          putLogs: db.putUtteranceLogs,
          clearLogs: db.clearUtteranceLogs,
          purgeBefore: db.purgeUtteranceLogsBefore,
        },
        saveEnabled: (value) => db.setSetting(SETTING_KEY, value),
        getSession: getActiveMeasureSessionId,
        onDiagnostic: (type) => { void journal(type); }, // Lot AL (A17-22) : le nom de la panne reste lisible
      });
      return controller;
    })();
  }
  return controllerPromise;
}

export function recordUtterance(context) {
  return controller ? controller.record(context) : null;
}

export async function flushUtteranceLogs() {
  if (!controller) await initUtteranceLog();
  return controller.flush();
}

// Rejette si le choix n'a pas pu être gardé dans le téléphone (il vaut quand même jusqu'à la fermeture).
export async function setUtteranceJournalEnabled(enabled) {
  if (!controller) await initUtteranceLog();
  return controller.setEnabled(enabled);
}

export async function getUtteranceJournalEnabled() {
  if (!controller) await initUtteranceLog();
  try { await controller.settleSetting(); } catch { void journal('utterance_log_setting_failed'); }
  return controller.enabled();
}

export async function clearUtteranceLogs() {
  if (!controller) await initUtteranceLog();
  return controller.clear();
}

export async function purgeExpiredUtteranceLogs() {
  if (!controller) await initUtteranceLog();
  return controller.purge();
}
