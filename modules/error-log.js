// Fichier : modules/error-log.js
// Rôle : journal d'erreurs et de diagnostic 100 % local (tampon circulaire de 150 entrées, sans donnée personnelle).
// Version : v10.62 (Lot 17) — documenté LCode-20 ; ne se journalise jamais lui-même.
// Dépendances : db.js, util.js.
// API exportée : ERROR_LOG_KEY, LOG_TYPES, setDiagnosticForbiddenNames, setDiagnosticContextProvider, loadErrorLog, logDiagnostic, flushErrorLogNow, clearErrorLog, getErrorLogSnapshot, initGlobalErrorLogger, recordRejectedTap, buildPreImprovementReport, exportDiagnosticFile, errorLogSettingsBox.
// État partagé : aucun state.* ; tampon en mémoire vive, réglage IndexedDB diagnosticLog.
// Tests : tools/test-error-log.mjs.
// 🛠️ Journal d'erreurs & de diagnostic local-first (v10.8)
// Règle obligatoire d'ingénierie : ce journal DOIT être consulté et traité en amont
// de toute amélioration ou nouvelle fonctionnalité de Kalimati.
// - 100 % local-first : tampon circulaire de 150 entrées max (~40 Ko) dans IndexedDB (settings.diagnosticLog)
//   avec repli automatique en mémoire RAM si le stockage du téléphone est saturé.
// - Zéro donnée personnelle d'enfant : aucun prénom, aucun âge, aucune phrase (strip),
//   aucun score ABA/ATEC, aucune voix ou photo, aucune clé (#key=...), aucune URL blob:/data:.
// - Zéro alerte ni rouge en mode enfant : interception silencieuse.

import * as db from '../db.js';
import { h, btn, dayKey } from './util.js';

export const ERROR_LOG_KEY = 'diagnosticLog';
export const ERROR_LOG_FORMAT = 'kalimati-diagnostic-log-v1';
export const MAX_LOG_ENTRIES = 150;

export const LOG_TYPES = {
  AUDIO_SILENT: 'AUDIO_SILENT',   // Carte muette, fichier voix absent, échec audio.play() iOS
  STORAGE_QUOTA: 'STORAGE_QUOTA', // QuotaExceededError IndexedDB / CacheStorage
  UX_FRICTION: 'UX_FRICTION',     // Rafale de touchers refusés (appui trop court, doigt qui glisse, double toucher), cadenas
  JS_RUNTIME: 'JS_RUNTIME',       // window.onerror, unhandledrejection, erreur DOM
  SYNC_PACK: 'SYNC_PACK',         // Délai ARASAAC 6 s, pack vocal incomplet, fichier Douar refusé
};

// Toute carte « personnes » propre à la famille est reconnue par son préfixe (cf. sanitizeCardId) :
// aucun identifiant nominatif n'a besoin d'être écrit ici.

let memoryRing = [];
let loadedFromDb = false; // vrai seulement après une lecture réussie : sinon l'ancien journal serait écrasé
let loading = null;       // une seule lecture en cours
let dirty = false;        // des entrées attendent d'être écrites
let writing = false;
let failures = 0;
let flushTimer = 0;
let listenersInstalled = false;
let contextProvider = () => ({ v: '10.8', lang: 'fr', space: 'home' });
// v10.8 (fusion Claude) : prénoms de la famille (profil) à effacer aussi des entrées.
// Lot AL (A17-01) : une liste, ou une fonction relue à chaque entrée (le profil change après le démarrage).
let familyNames = [];
let familyNamesNow = null;
export function setDiagnosticForbiddenNames(names) {
  if (typeof names === 'function') familyNamesNow = names;
  else familyNames = Array.isArray(names) ? names : [];
}

// Suivi des rafales de touchers refusés par modules/tap-engine.js (UX_FRICTION)
let rejectedTapWindowStart = 0;
let rejectedTapCount = 0;

export function setDiagnosticContextProvider(fn) {
  if (typeof fn === 'function') contextProvider = fn;
}

// ---------- 1. Filtre d'anonymisation strict (zéro donnée d'enfant) ----------
export function sanitizeCardId(cardId) {
  if (!cardId || typeof cardId !== 'string') return '';
  const clean = cardId.trim();
  if (!clean) return '';
  if (clean === 'card:personal' || clean === 'card:custom') return clean; // entrée déjà masquée, relue du téléphone
  // v10.8 (fusion Claude) : même règle que les packs de voix : toute carte « personnes » propre à la famille
  // (prénom de l'enfant, de la sœur, de la thérapeute…) est masquée ; Papa, Maman, Papi, Mamie, Maîtresse restent.
  if (/^c-personnes-(?!papa$|maman$|papi$|mamie$|maitresse$)/.test(clean)) return 'card:personal';
  // Seules les cartes du catalogue standard (c-<cat>-<slug> ou c-rural-<slug> ou c-pack-<slug>) sont gardées telles quelles
  if (/^c-(base|manger|boire|jouer|actions|personnes|besoins|emotions|decrire|lieux|rural|pack)-[a-z0-9-]+$/.test(clean)) {
    return !clean.startsWith('c-personnes-') && slugHasName(clean) ? 'card:personal' : clean;
  }
  // Lot AL (A17-26) : mots du lexique (w-…), demandes (req-…) et émotions (emotion-…) : listes publiques du dépôt.
  // Les cartes de la famille (u-…, obf-…, qr-…) restent masquées, et un mot importé qui porte un prénom aussi.
  if (/^(?:w|req|emotion)-[a-z0-9-]{1,80}$/.test(clean)) return slugHasName(clean) ? 'card:personal' : clean;
  return 'card:custom';
}

// Prénoms à masquer : le nom entier et chacun de ses morceaux (« Zoé El Amrani » : aussi « Zoé » et « Amrani »).
// Les mots neutres (« Mon enfant », « Papa ») ne sont pas des prénoms.
const NEUTRAL_WORDS = /^(?:mon|ma|mes|enfant|fr[èe]re|s(?:œ|oe)ur|papa|maman|طفلي|بابا|ماما)$/i;
function forbiddenNames(extra = []) {
  let live;
  try { live = familyNamesNow?.() || []; } catch { live = []; }
  const out = new Set();
  for (const raw of [...familyNames, ...live, ...extra]) {
    const name = String(raw || '').normalize('NFC').trim();
    for (const part of [name, ...name.split(/[\s-]+/).filter((bit) => bit.length >= 3)]) {
      if (part.length >= 2 && !NEUTRAL_WORDS.test(part)) out.add(part);
    }
  }
  return [...out].sort((a, b) => b.length - a.length).slice(0, 60);
}

// « \b » ne connaît que les lettres sans accent : « Zoé », « Élie » ou « ياسين » passaient. La limite est donc
// « pas une lettre, pas un chiffre » ; en arabe, و ف ب ل ك collés devant le prénom ne le cachent pas.
const nameRegexes = new Map();
function nameRegex(name) {
  if (!nameRegexes.has(name)) {
    if (nameRegexes.size > 200) nameRegexes.clear();
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const joined = /^[\u0600-\u06FF]/.test(name) ? '[وفبلكد]{0,2}' : '';
    nameRegexes.set(name, new RegExp(`(^|[^\\p{L}\\p{N}])(${joined})${escaped}(?=$|[^\\p{L}\\p{N}])`, 'giu'));
  }
  return nameRegexes.get(name);
}

const slugOf = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const slugHasName = (id) => forbiddenNames().some((name) => { const slug = slugOf(name); return slug.length >= 2 && `-${id}-`.includes(`-${slug}-`); });

export function sanitizeText(raw, extraForbidden = []) {
  if (raw === null || raw === undefined) return '';
  let s = String(raw).trim().slice(0, 4000);
  if (!s) return '';

  // Purge des fragments secrets (#key=..., ?key=..., token=..., bearer)
  s = s.replace(/#[a-z0-9_-]*key=[^\s&"']+/gi, '#key=[REDACTED]');
  s = s.replace(/([?&](?:key|token|secret|password|passphrase|auth)=)[^\s&"']+/gi, '$1[REDACTED]');
  // Lot N5 : une clé familiale recopiée par erreur dans un message ne reste jamais dans le journal.
  s = s.replace(/KALI-SYNC-[A-Za-z0-9-]{4,}/gi, '[CLÉ]');
  // Purge des URLs blob: et data:
  s = s.replace(/\bblob:[^\s)"']+/gi, 'blob:[REDACTED]');
  s = s.replace(/\bdata:[^\s)"']+/gi, 'data:[REDACTED]');
  // Purge des chemins complets pour ne garder que le nom de fichier (ex: modules/dashboard.js:142)
  s = s.replace(/https?:\/\/[^\s/]+\/(?:Kalimati\/)?/gi, '');
  s = s.replace(/file:\/\/\/[^\s]+?\/([^/\s]+)$/gi, '$1');

  // Adresses e-mail (compte de l'Espace Pro recopié dans un message d'erreur).
  s = s.replace(/[^\s@<>"'(]+@[^\s@<>"')]+\.[A-Za-z]{2,}/g, '[EMAIL]');

  // Purge des prénoms du profil (remplis sur le téléphone) et de la liste passée par l'appelant.
  s = s.normalize('NFC');
  for (const name of forbiddenNames(extraForbidden)) s = s.replace(nameRegex(name), '$1$2[PRENOM]');

  return s.slice(0, 180);
}

export function sanitizeLogEntry(raw = {}, extraForbidden = []) {
  const known = typeof LOG_TYPES[raw.type] === 'string';
  const type = known ? LOG_TYPES[raw.type] : LOG_TYPES.JS_RUNTIME;
  const sev = ['error', 'warn', 'info'].includes(raw.sev)
    ? raw.sev
    : (type === LOG_TYPES.JS_RUNTIME || type === LOG_TYPES.STORAGE_QUOTA ? 'error' : 'warn');

  // Lot AL (A17-22) : un type inconnu devient JS_RUNTIME, mais son nom reste dans le détail.
  const detail = sanitizeText((known || !raw.type ? raw.detail : `${raw.type}:${raw.detail || ''}`) || 'unknown', extraForbidden);
  const cardId = raw.cardId ? sanitizeCardId(raw.cardId) : undefined;
  const moduleName = raw.module ? sanitizeText(raw.module, extraForbidden).slice(0, 64) : undefined;
  const packId = raw.packId ? sanitizeText(raw.packId, extraForbidden).slice(0, 48) : undefined;

  let rawCtx;
  try {
    rawCtx = { ...(contextProvider() || {}), ...(raw.ctx || {}) };
  } catch {
    rawCtx = raw.ctx || {};
  }

  const ctx = {
    v: sanitizeText(rawCtx.v || '10.8').slice(0, 16),
    lang: sanitizeText(rawCtx.lang || 'fr').slice(0, 8),
    space: sanitizeText(rawCtx.space || 'home').slice(0, 24),
    online: typeof rawCtx.online === 'boolean'
      ? rawCtx.online
      : (typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : true),
  };

  // Horodatage arrondi à la minute (YYYY-MM-DDTHH:MMZ)
  const nowIso = (raw.at ? new Date(raw.at) : new Date()).toISOString().slice(0, 16) + 'Z';
  // Lot AL (A17-23) : une durée ou un compte (« 1043ms », « 12/300 ») ne crée pas une nouvelle ligne à chaque fois.
  const sameDetail = detail.replace(/\d+(?:[.,]\d+)?\s?ms\b/g, '#ms').replace(/\b\d+\/\d+\b/g, '#/#').slice(0, 60);
  const fpParts = [type, ctx.lang, cardId || moduleName || packId || '', sameDetail];
  const fp = fpParts.filter(Boolean).join(':');

  const clean = {
    fp,
    type,
    sev,
    count: Math.max(1, Number(raw.count) || 1),
    firstAt: raw.firstAt || nowIso,
    lastAt: raw.lastAt || nowIso,
    ctx,
    detail,
  };
  if (cardId) clean.cardId = cardId;
  if (moduleName) clean.module = moduleName;
  if (packId) clean.packId = packId;
  if (typeof raw.usageMb === 'number') clean.usageMb = Math.round(raw.usageMb * 10) / 10;
  if (typeof raw.quotaMb === 'number') clean.quotaMb = Math.round(raw.quotaMb * 10) / 10;
  return clean;
}

// ---------- 2. Tampon circulaire local (150 entrées max, dédupliqué par empreinte) ----------
// Lot AL (A17-24) : une seule lecture à la fois ; si elle échoue, le journal gardé dans le téléphone n'est pas touché
// et la lecture sera refaite avant la prochaine écriture.
export function loadErrorLog() {
  if (loadedFromDb) return Promise.resolve(memoryRing);
  if (!loading) loading = (async () => {
    try {
      const saved = await db.getSetting(ERROR_LOG_KEY);
      if (!loadedFromDb) { // le parent a pu vider le journal pendant la lecture
        const recent = memoryRing;
        memoryRing = [];
        for (const item of [...(Array.isArray(saved) ? saved : []), ...recent]) {
          try { upsertIntoRing(sanitizeLogEntry(item)); } catch { /* entrée illisible : les autres restent */ }
        }
        loadedFromDb = true;
        if (recent.length) scheduleFlush();
      }
    } catch {
      // Garde le tampon RAM si IndexedDB est indisponible
    } finally { loading = null; }
    return memoryRing;
  })();
  return loading;
}

const msOf = (detail) => Number(/(\d+(?:\.\d+)?)\s?ms\b/.exec(detail || '')?.[1]) || 0;

function upsertIntoRing(entry) {
  const existingIdx = memoryRing.findIndex((x) => x.fp === entry.fp);
  if (existingIdx >= 0) {
    const prev = memoryRing[existingIdx];
    prev.count = (Number(prev.count) || 1) + (Number(entry.count) || 1);
    prev.lastAt = entry.lastAt;
    prev.ctx = entry.ctx;
    if (msOf(entry.detail) > msOf(prev.detail)) prev.detail = entry.detail; // on garde la durée la plus longue
    // Remonte l'entrée récente en fin de tampon
    memoryRing.splice(existingIdx, 1);
    memoryRing.push(prev);
  } else {
    memoryRing.push(entry);
    if (memoryRing.length > MAX_LOG_ENTRIES) {
      memoryRing.splice(0, memoryRing.length - MAX_LOG_ENTRIES);
    }
  }
}

// v10.8 (fusion Claude) : mémoire pleine = pas d'écriture du journal pendant 60 s (sinon chaque échec
// d'écriture créerait une nouvelle entrée, puis un nouvel échec, sans fin).
// Lot AL (A17-25) : l'écriture est retardée, jamais oubliée ; après un échec, 5 nouveaux essais de plus en plus espacés.
const FLUSH_MS = 350;
const QUOTA_PAUSE_MS = 60000;
let quotaPauseUntil = 0;
function scheduleFlush() {
  dirty = true;
  if (flushTimer) return;
  const wait = Math.max(FLUSH_MS, quotaPauseUntil - Date.now());
  flushTimer = setTimeout(() => { flushTimer = 0; void writeLog(); }, wait);
  if (wait > FLUSH_MS) flushTimer?.unref?.(); // sous Node, les tests ne doivent pas attendre la fin de la pause
}

async function writeLog() {
  if (!loadedFromDb) await loadErrorLog();
  let ok = loadedFromDb; // lecture ratée : ne rien écrire par-dessus l'ancien journal
  if (ok) {
    cleanRing();
    dirty = false;
    writing = true;
    try { await db.setSetting(ERROR_LOG_KEY, memoryRing.slice(-MAX_LOG_ENTRIES)); } catch { ok = false; } finally { writing = false; }
  }
  if (ok) { failures = 0; return true; }
  dirty = true;
  quotaPauseUntil = Date.now() + QUOTA_PAUSE_MS * 2 ** Math.min(failures, 5);
  failures += 1;
  if (failures <= 5) scheduleFlush();
  return false;
}

// Les entrées notées avant que le profil soit lu (ou avant un changement de prénom) sont masquées à leur tour.
function cleanRing() {
  const before = memoryRing;
  memoryRing = [];
  for (const item of before) {
    try { upsertIntoRing(sanitizeLogEntry(item)); } catch { /* entrée illisible : les autres restent */ }
  }
}

export function logDiagnostic(type, detail, meta = {}) {
  try {
    const entry = sanitizeLogEntry({
      type,
      detail,
      ...meta,
    });
    // Le journal ne se journalise pas lui-même : sa propre écriture refusée relancerait un échec sans fin.
    if (writing && entry.type === LOG_TYPES.STORAGE_QUOTA && /^idb_quota_settings/.test(entry.detail)) return null;
    upsertIntoRing(entry);
    if (entry.type === LOG_TYPES.STORAGE_QUOTA && Date.now() >= quotaPauseUntil) quotaPauseUntil = Date.now() + QUOTA_PAUSE_MS;
    scheduleFlush();
    return entry;
  } catch {
    return null;
  }
}

// Écrit tout de suite ce qui attend (page cachée ou fermée).
export async function flushErrorLogNow() {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = 0;
  }
  return writeLog();
}

// Renvoie true si le journal gardé dans le téléphone est vraiment vidé.
export async function clearErrorLog() {
  memoryRing = [];
  loadedFromDb = true; // l'ancien journal n'est plus à relire : il est remplacé
  dirty = false;
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = 0;
  }
  try {
    await db.setSetting(ERROR_LOG_KEY, []);
    return true;
  } catch { return false; /* le journal ne peut pas se journaliser lui-même */ }
}

export function getErrorLogSnapshot() {
  return memoryRing.map((e) => ({ ...e, ctx: { ...e.ctx } }));
}

// ---------- 3. Capteurs globaux & capteurs de friction ----------
export function initGlobalErrorLogger({ getContext } = {}) {
  if (typeof getContext === 'function') setDiagnosticContextProvider(getContext);
  loadErrorLog().catch(() => {});

  if (listenersInstalled || typeof window === 'undefined') return;
  listenersInstalled = true;

  window.addEventListener('error', (event) => {
    const file = event?.filename ? event.filename.split('/').slice(-2).join('/') : 'window';
    const loc = event?.lineno ? `${file}:${event.lineno}` : file;
    const msg = event?.error?.name
      ? `${event.error.name}: ${event.message || ''}`
      : (event?.message || 'runtime_error');
    logDiagnostic(LOG_TYPES.JS_RUNTIME, msg, { module: loc, sev: 'error' });
  });

  // Lot AL (A17-47) : la dernière erreur avant une fermeture est écrite sans attendre.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && dirty) void flushErrorLogNow();
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const name = reason?.name || 'UnhandledRejection';
    const msg = reason?.message || String(reason || 'promise_rejected');
    const type = name === 'QuotaExceededError' ? LOG_TYPES.STORAGE_QUOTA : LOG_TYPES.JS_RUNTIME;
    logDiagnostic(type, `${name}: ${msg}`, { sev: 'error' });
  });
}

// Capteur de touchers refusés : une friction UX seulement si l'enfant fait une rafale (>= 4 refus en 2 s).
// Lot AL (A17-42) : reason dit pourquoi (court, glisse, double) ; sans raison, « burst » : aucune durée inventée.
export function recordRejectedTap({ cardId, space, reason } = {}) {
  const now = Date.now();
  if (now - rejectedTapWindowStart > 2000) {
    rejectedTapWindowStart = now;
    rejectedTapCount = 1;
    return;
  }
  rejectedTapCount += 1;
  if (rejectedTapCount === 4) {
    logDiagnostic(LOG_TYPES.UX_FRICTION, `tap_rejected_${['court', 'glisse', 'double'].includes(reason) ? reason : 'burst'}`, {
      cardId,
      sev: 'info',
      ctx: space ? { space } : undefined,
    });
  }
}

// ---------- 4. Pré-vol obligatoire avant toute amélioration (Pre-Improvement Audit) ----------
// Regroupe les entrées par type puis les trie par nombre d'occurrences décroissant.
function groupEntriesByType(list) {
  const byType = {
    [LOG_TYPES.JS_RUNTIME]: [],
    [LOG_TYPES.STORAGE_QUOTA]: [],
    [LOG_TYPES.AUDIO_SILENT]: [],
    [LOG_TYPES.SYNC_PACK]: [],
    [LOG_TYPES.UX_FRICTION]: [],
  };
  for (const item of list) {
    const bucket = byType[item.type] || byType[LOG_TYPES.JS_RUNTIME];
    bucket.push(item);
  }
  for (const k of Object.keys(byType)) {
    byType[k].sort((a, b) => (Number(b.count) || 1) - (Number(a.count) || 1));
  }
  return byType;
}

// Un son parti en retard n'est pas une carte muette (A17-23).
const isSlowSound = (e) => /^audio_slow\b/.test(e?.detail || '');

// Traduit chaque type d'incident en action prioritaire pour l'adulte.
function blockerRowsForType(priority, entries, summaryOf) {
  return entries.map((e) => ({ priority, fp: e.fp, count: e.count, summary: summaryOf(e) }));
}

// Action items obligatoires à traiter en amont de la prochaine version.
function buildBlockers(byType) {
  return [
    ...blockerRowsForType('P0-CRASH', byType[LOG_TYPES.JS_RUNTIME].slice(0, 5),
      (e) => `Corriger l’exception JS dans ${e.module || e.ctx?.space || 'app'} (${e.detail}) — vue ${e.count} fois.`),
    ...blockerRowsForType('P0-QUOTA', byType[LOG_TYPES.STORAGE_QUOTA].slice(0, 3),
      (e) => `Résoudre la saturation mémoire (${e.detail}) — vue ${e.count} fois.`),
    ...blockerRowsForType('P1-AUDIO', byType[LOG_TYPES.AUDIO_SILENT].slice(0, 10),
      (e) => (isSlowSound(e)
        ? `Son en retard pour ${e.cardId || 'carte'} en « ${e.ctx?.lang || '?'} » (${e.detail}) — ${e.count} fois.`
        : `Ajouter ou réparer la voix manquante pour ${e.cardId || 'carte'} en « ${e.ctx?.lang || '?'} » (${e.detail}) — touchée ${e.count} fois.`)),
    ...blockerRowsForType('P1-PACK', byType[LOG_TYPES.SYNC_PACK].slice(0, 5),
      (e) => `Fiabiliser le chargement du pack ${e.packId || ''} (${e.detail}) — ${e.count} occurrences.`),
    ...blockerRowsForType('P2-UX', byType[LOG_TYPES.UX_FRICTION].slice(0, 5),
      (e) => `Ajuster l’ergonomie tactile sur ${e.ctx?.space || 'grille'} (${e.detail}) — ${e.count} rafales.`),
  ];
}

export function buildPreImprovementReport(entries = memoryRing) {
  const list = Array.isArray(entries) ? entries : [];
  const byType = groupEntriesByType(list);
  const blockersToFixFirst = buildBlockers(byType);

  return {
    format: ERROR_LOG_FORMAT,
    generatedAt: new Date().toISOString().slice(0, 16) + 'Z',
    mandatoryRule: 'À consulter et traiter obligatoirement en amont de toute nouvelle amélioration Kalimati.',
    totals: {
      uniqueIssues: list.length,
      totalOccurrences: list.reduce((s, x) => s + (Number(x.count) || 1), 0),
      jsErrors: byType[LOG_TYPES.JS_RUNTIME].length,
      quotaErrors: byType[LOG_TYPES.STORAGE_QUOTA].length,
      silentCards: byType[LOG_TYPES.AUDIO_SILENT].filter((e) => !isSlowSound(e)).length,
      slowSounds: list.filter(isSlowSound).length,
      packIssues: byType[LOG_TYPES.SYNC_PACK].length,
      uxFrictions: byType[LOG_TYPES.UX_FRICTION].filter((e) => !isSlowSound(e)).length,
    },
    blockersToFixFirst,
    entries: list,
  };
}

export function exportDiagnosticFile() {
  cleanRing(); // ce qui sort du téléphone est masqué avec les prénoms d'aujourd'hui
  const report = buildPreImprovementReport();
  const json = JSON.stringify(report, null, 2);
  const dateStr = dayKey();
  const fileName = `kalimati-journal-erreurs-${dateStr}.json`;
  return {
    fileName,
    report,
    json,
    blob: new Blob([json], { type: 'application/json' }),
  };
}

// ---------- 5. Panneau Parent dans Progrès (consultation & export en 1 toucher) ----------
function kpiLineFor(t) {
  return h('p', {},
    h('strong', {}, t.uniqueIssues === 0
      ? '✅ Aucun incident enregistré sur ce téléphone.'
      : `📊 ${t.uniqueIssues} sujet(s) détecté(s) (${t.totalOccurrences} occurrences) : `),
    t.uniqueIssues > 0
      ? `${t.silentCards} carte(s) muette(s) · ${t.jsErrors} erreur(s) JS · ${t.quotaErrors} alerte(s) mémoire · ${t.packIssues} délai(s) réseau/pack · ${t.uxFrictions} friction(s) tactile(s) · ${t.slowSounds} son(s) en retard`
      : '');
}

function priorityListFor(report) {
  if (!report.blockersToFixFirst.length) return null;
  return h('div', { class: 'stack' },
    h('h4', { style: { margin: '6px 0 2px' } }, '🎯 Priorités à traiter en amont de la prochaine version :'),
    ...report.blockersToFixFirst.slice(0, 8).map((b) => h('div', {
      class: 'note',
      style: { padding: '6px 8px', borderBottom: '1px solid var(--line)' },
    }, h('strong', {}, `[${b.priority}] `), b.summary)));
}

export function errorLogSettingsBox({ onDeliverFile } = {}) {
  const wrap = h('details', { class: 'card-box' },
    h('summary', {}, '🛠️ Journal d’erreurs (Amélioration continue)'));
  const body = h('div', { class: 'stack' });
  wrap.append(body);

  // Les trois actions du panneau : copier, exporter, vider (si besoin).
  function actionButtons(statusNote) {
    const copyBtn = btn('📋 Copier le journal anonyme', async () => {
      try {
        const { json } = exportDiagnosticFile();
        await navigator.clipboard.writeText(json);
        statusNote.textContent = '✅ Journal anonyme copié dans le presse-papiers (prêt à coller pour l’audit en amont).';
      } catch (error) {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `error_log_copy_failed:${error?.name || 'error'}`, { module: 'modules/error-log.js', sev: 'info' });
        statusNote.textContent = '⚠️ Copie directe non disponible sur ce navigateur : utilisez Exporter (.json).';
      }
    }, 'primary tiny');

    const exportBtn = btn('📤 Exporter le journal (.json)', async () => {
      try {
        const { fileName, blob } = exportDiagnosticFile();
        const file = new File([blob], fileName, { type: 'application/json' });
        if (typeof onDeliverFile === 'function') {
          const result = await onDeliverFile(file);
          if (result === 'cancelled') { statusNote.textContent = 'Envoi annulé.'; return; }
        } else {
          const url = URL.createObjectURL(file);
          const a = h('a', { href: url, download: file.name });
          document.body.append(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 120000);
        }
        statusNote.textContent = `✅ Fichier « ${fileName} » généré (0 donnée d’enfant).`;
      } catch (err) {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `error_log_export_failed:${err?.name || 'error'}`, { module: 'modules/error-log.js', sev: 'warn' });
        statusNote.textContent = `⚠️ ${err?.message || err}`;
      }
    }, 'ghost tiny');
    return { copyBtn, exportBtn };
  }

  async function render(message = '') {
    await loadErrorLog();
    cleanRing();
    const report = buildPreImprovementReport();
    const t = report.totals;

    const statusNote = h('p', { class: 'note', role: 'status', 'aria-live': 'polite' },
      message || 'Ce journal 100 % local et anonyme (zéro prénom, zéro voix, zéro phrase) recense les blocages techniques et les cartes restées muettes. Il est obligatoirement traité en amont de chaque mise à jour.');

    const { copyBtn, exportBtn } = actionButtons(statusNote);
    const clearBtn = t.uniqueIssues > 0 ? btn('🗑️ Vider le journal', async () => {
      const ok = await clearErrorLog();
      render(ok ? '🗑️ Journal d’erreurs vidé.' : 'Effacement impossible pour le moment.');
    }, 'ghost tiny') : null;

    body.replaceChildren(
      statusNote,
      kpiLineFor(t),
      priorityListFor(report),
      h('div', { class: 'row wrap' }, copyBtn, exportBtn, clearBtn),
    );
  }

  wrap.addEventListener('toggle', () => {
    if (wrap.open) render();
  });
  render();
  return wrap;
}
