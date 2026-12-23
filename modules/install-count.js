// install-count.js — Lot T (v10.90) : compteur anonyme d'installations (une seule requête écrite autorisée).
// Rôle : à la première ouverture et à l'ouverture depuis l'écran d'accueil, envoyer un mini paquet
// anonyme (type, plateforme, origine, jour local) vers la fonction Supabase prévue. Rien d'autre ne sort.
// Dépendances : ../db.js, ./child-profiles.js, ./cloud-sync.js, ./net-fetch.js, ./network-policy.js, ./db-fallback.js, ./error-log.js.
// API exportée : INSTALL_COUNT_KEY, INSTALL_COUNT_MAX_DAYS, platformOf, originOf, isStandalone,
// buildPing, readInstallCountState, setInstallCountRefused, compteurPossible, startInstallCount.
// État partagé : une clé PAR TÉLÉPHONE, « kalimati-install-count » (KalimatiStorage), recopiée dans le réglage IndexedDB « installCount » de
// l'enfant ouvert. Lot AL (A04-08) : le réglage seul était rangé par enfant ; ajouter un frère oubliait le refus et comptait encore « +1 ».
// Journal : LOG_TYPES.JS_RUNTIME, codes courts sans corps ni adresse.
// Tests : tools/test-lot-t.mjs, e2e du Lot T.
import * as db from '../db.js';
import { DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_PUBLISHABLE_KEY, isTrial } from './cloud-sync.js';
import { activeChildId, dbNameFor, listChildren } from './child-profiles.js';
import { fetchWithTimeout } from './net-fetch.js';
import { isForcedOffline } from './network-policy.js';
import { isFallbackMode } from './db-fallback.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { isNativeApp } from './native-bridge.js'; // Lot AB (v10.96) : aucun compteur dans l'appli des stores

export const INSTALL_COUNT_KEY = 'installCount';
export const INSTALL_COUNT_MAX_DAYS = 30;
const PHONE_KEY = 'kalimati-install-count';

// Délai après le démarrage avant le premier essai : l'application ne parle jamais pendant l'ouverture.
const FIRST_TRY_DELAY_MS = 20000;
const PING_TIMEOUT_MS = 8000;
const DAY_MS = 86400000;
const KINDS = ['ouverture', 'ecranAccueil'];
const STATUS_OUVERTURE = ['a_envoyer', 'envoye', 'abandonne'];
const STATUS_ECRAN = ['aucun', 'a_envoyer', 'envoye', 'abandonne'];
const PLATFORMS = ['ios', 'android', 'ordinateur', 'autre'];
const ORIGINS = ['kalimati_ma', 'github', 'apercu'];
const RPC_PATH = '/rest/v1/rpc/kalimati_install_ping';

// ---------- Jour local (jamais en UTC) ----------
const pad2 = (value) => String(value).padStart(2, '0');

function localDayOf(now) {
  let date;
  if (now instanceof Date) date = now;
  else if (typeof now === 'number' && Number.isFinite(now)) date = new Date(now);
  else date = new Date();
  if (Number.isNaN(date.getTime())) date = new Date();
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

// Vérifie le format AAAA-MM-JJ et l'existence réelle du jour dans le calendrier.
function parseDay(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const time = Date.UTC(year, month - 1, day);
  const check = new Date(time);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return time;
}

const isValidDay = (value) => parseDay(value) !== null;
const normalizeDay = (value) => (isValidDay(value) ? value.trim() : '');

function normalizeTries(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.floor(number);
}

// ---------- Forme de l'état ----------
function defaultState() {
  return {
    ouverture: { status: 'a_envoyer', day: '', tries: 0, lastTryDay: '' },
    ecranAccueil: { status: 'aucun', day: '', tries: 0, lastTryDay: '' },
    refused: false,
  };
}

function normalizeState(raw) {
  if (raw === undefined || raw === null || typeof raw !== 'object') return defaultState();
  const source = raw;
  const ouverture = source.ouverture && typeof source.ouverture === 'object' ? source.ouverture : {};
  const ecran = source.ecranAccueil && typeof source.ecranAccueil === 'object' ? source.ecranAccueil : {};
  return {
    ouverture: {
      status: STATUS_OUVERTURE.includes(ouverture.status) ? ouverture.status : 'a_envoyer',
      day: normalizeDay(ouverture.day),
      tries: normalizeTries(ouverture.tries),
      lastTryDay: normalizeDay(ouverture.lastTryDay),
    },
    ecranAccueil: {
      status: STATUS_ECRAN.includes(ecran.status) ? ecran.status : 'aucun',
      day: normalizeDay(ecran.day),
      tries: normalizeTries(ecran.tries),
      lastTryDay: normalizeDay(ecran.lastTryDay),
    },
    refused: source.refused === true,
  };
}

// ---------- Fonctions pures ----------
export function platformOf(ua, maxTouchPoints) {
  const text = typeof ua === 'string' ? ua.toLowerCase() : '';
  if (!text.trim()) return 'autre';
  const touch = Number(maxTouchPoints) || 0;
  if (/iphone|ipad|ipod/.test(text)) return 'ios';
  // iPad récent : le navigateur dit « Macintosh » mais l'écran est tactile.
  if (/macintosh|mac os x/.test(text) && touch > 1) return 'ios';
  // Android avant Linux : son UA contient « Linux ».
  if (/android/.test(text)) return 'android';
  if (/windows|macintosh|mac os x|linux|chromeos|\bcros\b/.test(text)) return 'ordinateur';
  return 'autre';
}

export function originOf(hostname) {
  if (typeof hostname !== 'string') return null;
  const host = hostname.trim().toLowerCase().replace(/:\d+$/, '');
  if (!host) return null;
  if (host === 'app.kalimati.ma') return 'kalimati_ma';
  if (host.length > '.github.io'.length && host.endsWith('.github.io')) return 'github';
  if (host.length > '.vercel.app'.length && host.endsWith('.vercel.app')) return 'apercu';
  return null;
}

export function isStandalone(win) {
  const target = win === undefined ? (typeof globalThis !== 'undefined' ? globalThis : null) : win;
  if (!target || typeof target !== 'object') return false;
  let displayMatches = false;
  try {
    if (typeof target.matchMedia === 'function') {
      const query = target.matchMedia('(display-mode: standalone)');
      displayMatches = Boolean(query && query.matches === true);
    }
  } catch {
    // Navigateur sans display-mode : on regarde le drapeau iOS ci-dessous.
    displayMatches = false;
  }
  if (displayMatches) return true;
  let iosFlag = false;
  try {
    iosFlag = Boolean(target.navigator && target.navigator.standalone === true);
  } catch {
    // Aucun drapeau accessible : l'application n'est pas considérée comme installée.
    iosFlag = false;
  }
  return iosFlag;
}

const mapKind = (kind) => {
  if (kind === 'ecranAccueil') return 'ecran_accueil';
  if (kind === 'ouverture' || kind === 'ecran_accueil') return kind;
  return null;
};

export function buildPing(kind, state, env) {
  const mapped = mapKind(kind);
  if (!mapped) return null;
  const options = env && typeof env === 'object' ? env : {};
  if (options.trial === true || options.forcedOffline === true || options.study === true || options.fallback === true) return null;
  if ((state && state.refused === true) || options.refused === true) return null;
  const origin = ORIGINS.includes(options.origin) ? options.origin : originOf(options.hostname);
  if (!origin) return null;
  const platform = PLATFORMS.includes(options.platform)
    ? options.platform
    : platformOf(options.userAgent || '', options.maxTouchPoints || 0);
  let day = isValidDay(options.day) ? options.day.trim() : '';
  if (!day) {
    const key = mapped === 'ouverture' ? 'ouverture' : 'ecranAccueil';
    const stored = state && state[key] && typeof state[key] === 'object' ? normalizeDay(state[key].day) : '';
    if (isValidDay(stored)) day = stored;
  }
  if (!day) day = localDayOf(options.now);
  return { p_kind: mapped, p_platform: platform, p_origin: origin, p_day: day };
}

// ---------- Lecture / écriture locale (sérialisées) ----------
const noteFailure = (detail) => {
  try {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'modules/install-count.js' });
  } catch {
    return null; // journal indisponible : le compteur continue sans bruit
  }
  return true;
};

// L'ancien réglage d'un autre enfant de ce téléphone. Sa base est seulement lue ; s'il n'en a pas encore, elle n'est pas créée.
function readOtherChild(id) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 3000);
    const finish = (settle, value, base = null) => { clearTimeout(timer); base?.close(); settle(value); };
    const request = globalThis.indexedDB.open(dbNameFor(id));
    request.onupgradeneeded = () => { request.transaction.abort(); finish(resolve, undefined); };
    request.onerror = () => finish(reject, request.error || new Error('open'));
    request.onsuccess = () => {
      const base = request.result;
      if (!base.objectStoreNames.contains('settings')) { finish(resolve, undefined, base); return; }
      const read = base.transaction('settings', 'readonly').objectStore('settings').get(INSTALL_COUNT_KEY);
      read.onsuccess = () => finish(resolve, read.result, base);
      read.onerror = () => finish(reject, read.error, base);
    };
  });
}

// Reprise unique des anciens réglages : un seul refus, chez n'importe quel enfant, vaut pour le téléphone ; un « +1 » déjà parti aussi.
const RANKS = ['aucun', 'a_envoyer', 'abandonne', 'envoye'];
function mergeStates(values) {
  const found = values.filter((value) => value !== undefined && value !== null).map(normalizeState);
  if (!found.length) return undefined;
  const best = (kind) => found.map((state) => state[kind]).reduce((a, b) => (RANKS.indexOf(b.status) > RANKS.indexOf(a.status) ? b : a));
  return { ouverture: best('ouverture'), ecranAccueil: best('ecranAccueil'), refused: found.some((state) => state.refused) };
}

const keepOnPhone = (state) => globalThis.KalimatiStorage.setItem(PHONE_KEY, JSON.stringify(state)) === true;
async function readStored() {
  try {
    const kept = globalThis.KalimatiStorage.getItem(PHONE_KEY);
    if (kept) return { ok: true, value: JSON.parse(kept) };
    const others = listChildren().map((child) => child.id).filter((id) => id !== activeChildId());
    const value = mergeStates(await Promise.all([db.getSetting(INSTALL_COUNT_KEY), ...others.map(readOtherChild)]));
    if (value && !isTrial()) keepOnPhone(value);
    return { ok: true, value };
  } catch {
    noteFailure('install_count_read_failed');
    return { ok: false, value: undefined }; // illisible : rien ne part
  }
}

// Vrai seulement si la clé du téléphone est écrite : sans elle, un autre enfant enverrait un deuxième « +1 ».
async function writeStored(state) {
  const written = keepOnPhone(state);
  let copied = true;
  try { await db.setSetting(INSTALL_COUNT_KEY, state); } catch { copied = false; }
  if (!written || !copied) noteFailure('install_count_write_failed');
  return written;
}

// Chaîne unique : aucune lecture/écriture concurrente ne peut écraser une mise à jour.
let stateChain = Promise.resolve();
function serialize(task) {
  const run = stateChain.then(task, task);
  stateChain = run.then(() => undefined, () => undefined);
  return run;
}

export async function readInstallCountState() {
  return serialize(async () => {
    const read = await readStored();
    return normalizeState(read.ok ? read.value : undefined);
  });
}

// ---------- Contexte et test seam ----------
function isTestMode() {
  try { return globalThis.__KALIMATI_INSTALL_COUNT_TEST__ === true; } catch { return false; }
}

function currentTestHost() {
  try {
    const value = globalThis.__KALIMATI_INSTALL_COUNT_TEST_HOST__;
    return typeof value === 'string' && value.length > 0 ? value : '';
  } catch { return ''; }
}

function resolveHostname(env) {
  if (env && env.hostname !== undefined && env.hostname !== null) return String(env.hostname);
  if (isTestMode()) {
    const simulated = currentTestHost();
    if (simulated) return simulated;
  }
  try { return String(globalThis.location && globalThis.location.hostname || ''); } catch { return ''; }
}

function currentNavigator() {
  try { return globalThis.navigator || null; } catch { return null; }
}

function contextAllowed(env, hostname) {
  const options = env && typeof env === 'object' ? env : {};
  if ((options.trial ?? isTrial()) === true) return false;
  if ((options.forcedOffline ?? isForcedOffline()) === true) return false;
  if (options.study === true) return false;
  // Lot AB (v10.96) : l'application des stores n'envoie aucun compteur (le store compte déjà).
  if ((options.native ?? isNativeApp()) === true) return false;
  if ((options.fallback ?? isFallbackMode()) === true) return false;
  if (!originOf(hostname)) return false;
  const nav = currentNavigator();
  const webdriver = options.webdriver !== undefined ? options.webdriver : (nav ? nav.webdriver : undefined);
  if (webdriver === true && !isTestMode()) return false;
  return true;
}

function isOnline(env) {
  const options = env && typeof env === 'object' ? env : {};
  if (options.online !== undefined) return options.online !== false;
  const nav = currentNavigator();
  return !nav || nav.onLine !== false;
}

function resolveWindow(env) {
  if (env && env.window && typeof env.window === 'object') return env.window;
  if (typeof globalThis.window !== 'undefined' && globalThis.window) return globalThis.window;
  return typeof window !== 'undefined' ? window : globalThis;
}

// ---------- Démarrage ----------
let started = false;
let startedAuthorized = false;
let startedAt = 0;
let activeEnv = {};
let activeHostname = '';
let activeWindow = null;
let refusedNow = false;
let attemptTimer = 0;

function logInternalFailure() {
  noteFailure('install_count_internal_failed');
}

function runWhenIdle(task) {
  const run = () => {
    Promise.resolve().then(task).catch(logInternalFailure);
  };
  const idle = typeof globalThis.requestIdleCallback === 'function' ? globalThis.requestIdleCallback : null;
  if (idle) {
    let scheduled = false;
    try {
      idle.call(globalThis, run, { timeout: 2000 });
      scheduled = true;
    } catch {
      scheduled = false; // repli sur une simple tâche immédiate
    }
    if (scheduled) return;
  }
  setTimeout(run, 0);
}

function scheduleAttempt(delayMs, env) {
  if (typeof setTimeout !== 'function') return;
  if (attemptTimer) clearTimeout(attemptTimer);
  attemptTimer = setTimeout(() => {
    attemptTimer = 0;
    runWhenIdle(() => attemptPending(env));
  }, Math.max(0, delayMs));
}

function scheduleRetry(env) {
  if (!startedAuthorized) return;
  const elapsed = Date.now() - startedAt;
  scheduleAttempt(Math.max(0, FIRST_TRY_DELAY_MS - elapsed), env);
}

function contextStillAllowed(env) {
  return startedAuthorized && contextAllowed(env, activeHostname);
}

async function releaseReservation(kind, today) {
  await serialize(async () => {
    const read = await readStored();
    if (!read.ok) return;
    const state = normalizeState(read.value);
    const item = state[kind];
    if (item && item.status === 'a_envoyer' && item.lastTryDay === today) {
      item.lastTryDay = '';
      await writeStored(state);
    }
  });
}

async function finishAttempt(kind, today, outcome) {
  if (outcome.detail) noteFailure(outcome.detail);
  await serialize(async () => {
    const read = await readStored();
    if (!read.ok) return;
    const state = normalizeState(read.value);
    const item = state[kind];
    if (!item) return;
    if (outcome.status === 'envoye') item.status = 'envoye';
    else if (outcome.status === 'abandonne') item.status = 'abandonne';
    else {
      item.status = 'a_envoyer';
      item.tries = normalizeTries(item.tries) + 1;
    }
    item.lastTryDay = today;
    if (state.refused) refusedNow = true;
    await writeStored(state);
  });
}

async function tryOne(kind, env) {
  const today = localDayOf(env ? env.now : undefined);
  if (!isValidDay(today)) return;
  let reserved = null;
  await serialize(async () => {
    if (refusedNow) return;
    const read = await readStored();
    if (!read.ok) return;
    const state = normalizeState(read.value);
    if (state.refused) {
      refusedNow = true;
      return;
    }
    const item = state[kind];
    if (!item || item.status !== 'a_envoyer') return;
    if (item.lastTryDay === today) return;
    if (isValidDay(item.day)) {
      const diff = (parseDay(today) - parseDay(item.day)) / DAY_MS;
      if (diff >= INSTALL_COUNT_MAX_DAYS) {
        item.status = 'abandonne';
        await writeStored(state);
        return;
      }
    }
    if (refusedNow || !contextStillAllowed(env) || !isOnline(env)) return;
    const nav = currentNavigator();
    const ping = buildPing(kind, state, {
      hostname: activeHostname,
      userAgent: env && env.userAgent !== undefined ? env.userAgent : (nav ? nav.userAgent || '' : ''),
      maxTouchPoints: env && env.maxTouchPoints !== undefined ? env.maxTouchPoints : (nav ? nav.maxTouchPoints || 0 : 0),
      platform: env ? env.platform : undefined,
      origin: env ? env.origin : undefined,
      now: env ? env.now : undefined,
      trial: env ? env.trial : undefined,
      forcedOffline: env ? env.forcedOffline : undefined,
      study: env ? env.study : undefined,
      fallback: env ? env.fallback : undefined,
      refused: state.refused === true || refusedNow,
    });
    if (!ping) return;
    item.lastTryDay = today;
    const written = await writeStored(state);
    if (!written) return;
    reserved = { ping };
  });
  if (!reserved) return;
  // Dernier contrôle avant l'envoi : un refus ou une coupure arrive toujours à temps.
  if (refusedNow || !contextStillAllowed(env) || !isOnline(env)) {
    await releaseReservation(kind, today);
    return;
  }
  const url = `${DEFAULT_SUPABASE_URL}${RPC_PATH}`;
  const options = {
    method: 'POST',
    headers: { apikey: DEFAULT_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(reserved.ping),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  };
  let response;
  try {
    response = await fetchWithTimeout(url, options, PING_TIMEOUT_MS);
  } catch (error) {
    const timedOut = Boolean(error) && (error.message === 'fetch_timeout' || error.name === 'AbortError');
    await finishAttempt(kind, today, {
      status: 'a_envoyer',
      detail: timedOut ? 'install_count_timeout' : 'install_count_network',
    });
    return;
  }
  if (response && response.ok) {
    await finishAttempt(kind, today, { status: 'envoye' });
    return;
  }
  const status = Number(response && response.status) || 0;
  if (status === 400 || status === 422) {
    await finishAttempt(kind, today, { status: 'abandonne', detail: `install_count_http_${status}` });
    return;
  }
  await finishAttempt(kind, today, {
    status: 'a_envoyer',
    detail: status ? `install_count_http_${status}` : 'install_count_network',
  });
}

async function attemptPending(env) {
  if (!startedAuthorized) return;
  if (!isOnline(env)) return;
  if (!contextStillAllowed(env)) return;
  for (const kind of KINDS) {
    if (!startedAuthorized || refusedNow) return;
    if (!contextStillAllowed(env) || !isOnline(env)) return;
    try {
      await tryOne(kind, env);
    } catch {
      logInternalFailure();
    }
  }
}

function addSafeListener(win, eventName, handler) {
  try {
    win.addEventListener(eventName, handler);
    return true;
  } catch {
    return false; // écouteur indisponible : le premier essai reste planifié
  }
}

function bindListeners(win) {
  if (!win || typeof win.addEventListener !== 'function') return;
  addSafeListener(win, 'online', () => {
    if (!startedAuthorized || refusedNow) return;
    scheduleRetry(activeEnv);
  });
  addSafeListener(win, 'appinstalled', () => {
    if (!startedAuthorized) return;
    serialize(async () => {
      if (refusedNow || !contextStillAllowed(activeEnv)) return;
      const read = await readStored();
      if (!read.ok) return;
      const state = normalizeState(read.value);
      if (state.refused) {
        refusedNow = true;
        return;
      }
      if (state.ecranAccueil.status !== 'aucun') return;
      state.ecranAccueil = { status: 'a_envoyer', day: localDayOf(activeEnv ? activeEnv.now : undefined), tries: 0, lastTryDay: '' };
      await writeStored(state);
    }).then(() => {
      if (startedAuthorized && !refusedNow) scheduleRetry(activeEnv);
    }).catch(logInternalFailure);
  });
}

export function startInstallCount(env = {}) {
  if (started) return;
  started = true;
  const options = env && typeof env === 'object' ? env : {};
  const hostname = resolveHostname(options);
  // Interdictions L T-03 : rien n'est écrit, rien n'est envoyé, aucun écouteur n'est branché.
  if (!contextAllowed(options, hostname)) return;
  startedAuthorized = true;
  startedAt = Date.now();
  activeEnv = options;
  activeHostname = hostname;
  activeWindow = resolveWindow(options);

  serialize(async () => {
    const read = await readStored();
    if (!read.ok) return;
    const absent = read.value === undefined || read.value === null;
    const state = normalizeState(read.value);
    if (state.refused) {
      refusedNow = true;
      return;
    }
    refusedNow = false;
    let dirty = false;
    if (absent) {
      state.ouverture = { status: 'a_envoyer', day: localDayOf(options.now), tries: 0, lastTryDay: '' };
      dirty = true;
    }
    if (isStandalone(activeWindow) && state.ecranAccueil.status === 'aucun') {
      state.ecranAccueil = { status: 'a_envoyer', day: localDayOf(options.now), tries: 0, lastTryDay: '' };
      dirty = true;
    }
    if (dirty) await writeStored(state);
  }).catch(logInternalFailure);

  bindListeners(activeWindow);
  scheduleAttempt(FIRST_TRY_DELAY_MS, options);
}

// Un « +1 » peut-il partir de cette adresse, maintenant ? (écran Réseau : ne pas promettre un envoi en mode étude)
export const compteurPossible = () => contextAllowed({}, activeHostname || resolveHostname({}));

// Rend l'état, plus `ecrit` : faux si le choix n'a pas pu être gardé. Lot AL (A04-29) : un refus est TOUJOURS enregistré, même en mode étude ou
// en mode secours. Avant, la case se recochait toute seule et le « +1 » partait à la fin de l'étude. Seule la version d'essai n'écrit rien.
export async function setInstallCountRefused(refused) {
  const value = refused === true;
  if (isTrial()) return { ...(await readInstallCountState()), ecrit: true };
  if (value) refusedNow = true;
  const state = await serialize(async () => {
    const read = await readStored();
    const absent = read.value === undefined || read.value === null;
    const current = normalizeState(read.value);
    current.refused = value;
    const ecrit = value || (read.ok && !absent) ? await writeStored(current) : read.ok;
    return { ...current, ecrit };
  });
  if (value) {
    refusedNow = true;
  } else {
    refusedNow = false;
    if (startedAuthorized && contextStillAllowed(activeEnv)) scheduleRetry(activeEnv);
  }
  return state;
}
