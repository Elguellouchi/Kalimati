#!/usr/bin/env node
// Lot AL, groupe A01 — ouverture, mise à jour, mode hors ligne. Node pur : petits faux objets, aucune dépendance.
// Chaque contrôle porte l'identifiant de l'erreur corrigée.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(`../${rel}`);
const source = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
let count = 0;
async function check(name, fn) { await fn(); count += 1; console.log(`✅ ${name}`); }

// ---------- 1. sw.js : fausse horloge, avancée par les attentes de sw.js elles-mêmes (3 s d'attente = 30 ms réelles) ----------
const SITE = 'https://app.test';
const VERSION = /const CACHE_VERSION = '([^']+)'/.exec(source('sw.js'))[1];
const OWN = `kalimati-${VERSION}`;
const pageOf = (version, text = 'page') => `<meta name="kalimati-version" content="${version.replace('-', '.')}"><p>${text}</p>`;

function worker({ net, copies = {}, others = {} }) {
  const handlers = {};
  const asked = [];
  const clock = { now: 1000 };
  const stores = new Map([[OWN, new Map(Object.entries(copies))], ...Object.entries(others).map(([name, files]) => [name, new Map(Object.entries(files))])]);
  const href = (key) => { const url = new URL(typeof key === 'string' ? key : key.url, `${SITE}/`); url.hash = ''; return url.href; };
  const find = (files, key) => { const body = files.get(href(key).slice(SITE.length)); return body === undefined ? undefined : new Response(body); };
  const cacheOf = (name) => ({
    match: async (key) => find(stores.get(name), key),
    put: async (key, response) => { stores.get(name).set(href(key).slice(SITE.length), await response.text()); },
    keys: async () => [],
  });
  const context = {
    URL, Response, Headers, Request, Promise, console,
    self: { location: new URL(`${SITE}/sw.js`), navigator: { onLine: true }, addEventListener: (type, handler) => { handlers[type] = handler; } },
    caches: {
      open: async (name) => { if (!stores.has(name)) stores.set(name, new Map()); return cacheOf(name); },
      has: async (name) => stores.has(name),
      match: async (key) => { for (const files of stores.values()) { const hit = find(files, key); if (hit) return hit; } return undefined; },
    },
    fetch: async (request) => { const url = href(request).slice(SITE.length); asked.push(url); return net(url); },
    setTimeout: (fn, ms) => setTimeout(() => { clock.now += ms; fn(); }, 30),
    Date: class { static now() { return clock.now; } },
  };
  vm.runInNewContext(source('sw.js'), context, { filename: 'sw.js' });
  const ask = async (url, mode = 'cors') => {
    let answer;
    const later = [];
    const request = { url: `${SITE}${url}`, method: 'GET', mode, headers: new Headers() };
    const start = clock.now;
    handlers.fetch({ request, respondWith: (value) => { answer = value; }, waitUntil: (value) => later.push(value) });
    const response = await answer;
    return { text: await response.text(), status: response.status, seconds: (clock.now - start) / 1000 };
  };
  return { ask, page: (url) => ask(url, 'navigate'), stores, asked, clock, own: stores.get(OWN) };
}
const never = () => new Promise(() => {});
const offline = async () => { throw new TypeError('pas de réseau'); };
const COPIES = { '/': pageOf(VERSION, 'copie'), '/index.html': pageOf(VERSION, 'copie'), '/app.js': 'copie app', '/modules/a.js': 'copie a', '/modules/b.js': 'copie b', '/modules/c.js': 'copie c' };

await check('A01-12 — réseau muet : on attend 3 s une seule fois, les étages suivants viennent de la copie', async () => {
  const sw = worker({ net: never, copies: COPIES });
  const start = sw.clock.now;
  assert.match((await sw.page('/')).text, /copie/);
  for (const file of ['/app.js', '/modules/a.js', '/modules/b.js', '/modules/c.js']) assert.equal((await sw.ask(file)).text, COPIES[file]);
  assert.equal(sw.clock.now - start, 3000, '3 s en tout pour cinq étages (avant : 15 s)');
  assert.deepEqual(sw.asked, ['/'], 'aucune requête inutile sur un réseau déjà saturé');
  sw.clock.now += 32000;
  sw.asked.length = 0;
  await Promise.race([sw.ask('/modules/a.js'), pause(10)]);
  assert.deepEqual(sw.asked, ['/modules/a.js'], 'après 30 s, le réseau est de nouveau essayé');
});

await check('A01-12 — un fichier coupé au milieu, ou une panne du site (503) : la copie entière est servie', async () => {
  const cut = () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('debut')); c.error(new Error('coupé')); } }));
  const sw = worker({ net: async (url) => (url === '/app.js' ? cut() : new Response('panne', { status: 503 })), copies: COPIES });
  assert.equal((await sw.ask('/app.js')).text, 'copie app');
  assert.match((await sw.page('/')).text, /copie/);
  assert.equal((await sw.ask('/modules/inconnu.js')).status, 503, 'sans copie, la réponse du site passe');
  assert.equal(sw.own.get('/app.js'), 'copie app', 'une panne n’est jamais gardée');
});

await check('A01-13 — une invitation s’ouvre, même hors ligne, et son code n’est jamais gardé', async () => {
  const online = worker({ net: async () => new Response(pageOf(VERSION, 'site')), copies: COPIES });
  assert.match((await online.page('/?invite=KALI-SECRET')).text, /site/);
  await online.page('/?team=KALI-SECRET#key=KALI-SYNC-SECRET');
  await online.page('/#key=KALI-SYNC-SECRET');
  await pause(5);
  for (const files of online.stores.values()) for (const [url, body] of files) assert.doesNotMatch(url + body, /SECRET|[?#]/, url);
  assert.match(online.own.get('/'), /site/, 'la page ordinaire est mise à jour');
  const off = worker({ net: offline, copies: COPIES });
  const page = await off.page('/?invite=KALI-SECRET');
  assert.match(page.text, /copie/);
  assert.equal(page.seconds, 0, 'sans réseau, la copie s’ouvre tout de suite');
});

await check('Mise à jour — une nouvelle version du site ne se mélange jamais à la copie gardée', async () => {
  const NEXT = 'v99-01';
  const files = { '/': pageOf(NEXT, 'nouvelle'), '/app.js': 'nouveau app', '/modules/a.js': 'nouveau a' };
  let cut = false;
  const sw = worker({ net: async (url) => { if (cut) return never(); return new Response(files[url]); }, copies: COPIES });
  assert.match((await sw.page('/')).text, /nouvelle/);
  assert.equal((await sw.ask('/app.js')).text, 'nouveau app');
  await pause(5);
  assert.equal(sw.own.get('/app.js'), 'copie app', 'la copie hors ligne reste entière, dans son ancienne version');
  assert.match(sw.own.get('/'), /copie/);
  // La nouvelle version est déjà rangée par le nouveau service worker : ses fichiers à elle sont servis.
  cut = true;
  sw.stores.set(`kalimati-${NEXT}`, new Map([['/modules/a.js', 'nouveau a rangé']]));
  assert.equal((await sw.ask('/modules/a.js')).text, 'nouveau a rangé');
  // La famille touche « Réessayer » sur ce réseau lent : tout s'ouvre dans l'ancienne version, sans mélange.
  assert.match((await sw.page('/')).text, /copie/);
  assert.equal((await sw.ask('/app.js')).text, 'copie app');
  assert.equal((await sw.ask('/modules/b.js')).text, 'copie b');
});

await check('Hors ligne — tout vient de la copie, sans attente ; une page inconnue ouvre l’application', async () => {
  const sw = worker({ net: offline, copies: COPIES });
  for (const file of ['/app.js', '/modules/a.js']) { const got = await sw.ask(file); assert.equal(got.text, COPIES[file]); assert.equal(got.seconds, 0); }
  assert.match((await sw.page('/une-page-inconnue')).text, /copie/);
  assert.equal((await sw.ask('/modules/absent.js')).status, 504);
});

// ---------- 2. Petit monde pour les modules ----------
class FakeRequest { constructor() { this.result = undefined; this.error = null; this.onsuccess = null; } }
globalThis.IDBRequest = FakeRequest;
const stores = new Map(); // magasin → { keyPath, rows }
let refused = () => false; // clés de réglage dont la lecture échoue
const moves = []; // écritures de cartes, dans l'ordre
let line = Promise.resolve();
const fakeBase = {
  objectStoreNames: { contains: (one) => stores.has(one) },
  createObjectStore(one, { keyPath = null } = {}) { stores.set(one, { keyPath, rows: new Map() }); return { createIndex() {}, indexNames: { contains: () => true } }; },
  close() {},
  transaction(names) {
    const tx = { queue: [], error: null, oncomplete: null, onabort: null };
    tx.abort = () => { tx.aborted = true; };
    tx.objectStore = (name) => {
      const { keyPath, rows } = stores.get(name);
      const ask = (work) => { const request = new FakeRequest(); tx.queue.push(() => { request.result = work(); request.onsuccess?.({ target: request }); }); return request; };
      return {
        createIndex() {}, indexNames: { contains: () => true },
        get(key) { if (name === 'settings' && refused(key)) throw new Error('lecture refusée'); return ask(() => structuredClone(rows.get(key))); },
        getAll: () => ask(() => structuredClone([...rows.values()])),
        getAllKeys: () => ask(() => [...rows.keys()]),
        put(value, key) { const id = keyPath ? value[keyPath] : key; return ask(() => { if (name === 'cards') moves.push(`+${id}`); rows.set(id, structuredClone(value)); return id; }); },
        delete: (key) => ask(() => { if (name === 'cards') moves.push(`-${key}`); rows.delete(key); }),
      };
    };
    void names;
    line = line.then(async () => {
      await null;
      while (tx.queue.length && !tx.aborted) { tx.queue.shift()(); await null; }
      if (tx.aborted) tx.onabort?.(); else tx.oncomplete?.();
    });
    return tx;
  },
};
globalThis.indexedDB = {
  databases: async () => [],
  open() {
    const request = new FakeRequest();
    setTimeout(() => { request.result = fakeBase; request.transaction = fakeBase.transaction([]); if (!stores.size) request.onupgradeneeded?.({ oldVersion: 0 }); request.onsuccess?.(); }, 0);
    return request;
  },
};
const local = new Map();
globalThis.localStorage = { getItem: (key) => local.get(key) ?? null, setItem: (key, value) => local.set(key, String(value)), removeItem: (key) => local.delete(key), key: (i) => [...local.keys()][i] ?? null, get length() { return local.size; } };
class FakeElement extends EventTarget {
  constructor(tag) {
    super();
    this.tagName = String(tag).toUpperCase(); this.children = []; this.style = { setProperty() {} }; this.dataset = {}; this.attrs = {}; this.className = ''; this.isConnected = true; this.value = '';
    const classes = new Set();
    this.classList = { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) };
  }
  setAttribute(key, value) { this.attrs[key] = value; } getAttribute(key) { return this.attrs[key] ?? null; } removeAttribute(key) { delete this.attrs[key]; }
  append(...nodes) { this.children.push(...nodes); } replaceChildren(...nodes) { this.children = nodes; }
  set textContent(text) { this.children = [String(text)]; } get textContent() { return this.children.map((child) => (typeof child === 'string' ? child : child?.textContent ?? '')).join(' '); }
  matches(selector) { return /textarea/.test(selector) && ['TEXTAREA', 'INPUT'].includes(this.tagName); }
  closest(selector) { return selector === '#view' && this.dansLaVue ? this : null; }
  querySelector() { return null; } querySelectorAll() { return []; } remove() {}
}
class FakeDocument extends EventTarget {
  constructor() { super(); this.body = new FakeElement('body'); this.documentElement = new FakeElement('html'); this.visibilityState = 'visible'; }
  createElement(tag) { return new FakeElement(tag); } createTextNode(text) { return String(text); } getElementById() { return null; } querySelector() { return null; } querySelectorAll() { return []; }
}
globalThis.Node = FakeElement; globalThis.Element = FakeElement; globalThis.Document = FakeDocument; globalThis.DocumentFragment = class {};
globalThis.document = new FakeDocument();
globalThis.window = Object.assign(new EventTarget(), { location: { hash: '', search: '', pathname: '/' }, document: globalThis.document });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true, userAgent: 'test' } });
await load('modules/storage.js');

const db = await load('db.js');
const { createCardLoader } = await load('modules/app-boot.js');
const { getErrorLogSnapshot } = await load('modules/error-log.js');
const FLAGS = { seeded: true, v2migrated: true, v3migrated: true, v7migrated: true, v92migrated: true, 'v10.20migrated': true };
const card = (id, extra = {}) => ({ id, cat: 'personnes', fr: id, dr: id, ar: '', emoji: '🙂', gram: 'person', order: 1, ...extra });

// ---------- 3. Cartes au démarrage ----------
await check('A01-01 — drapeaux illisibles : aucune migration, aucune écriture, les cartes du téléphone s’affichent', async () => {
  await db.putCards([card('u-une'), card('u-deux')]);
  await db.setSettings(FLAGS);
  moves.length = 0;
  refused = (key) => key === 'v3migrated';
  const { loadCards } = createCardLoader(() => 4);
  const shown = await loadCards();
  await pause(20);
  assert.deepEqual(shown.map((c) => c.id), ['u-une', 'u-deux'], 'pas de carte de départ ajoutée');
  assert.ok(shown.every((c) => c.gridRow && c.gridCol), 'chaque carte a sa place à l’écran');
  assert.deepEqual(moves, [], 'rien n’est écrit ni effacé');
  assert.ok(getErrorLogSnapshot().some((e) => e.detail === 'migration_flags_unreadable'), 'c’est au journal');
  await db.deleteCard('u-une'); await db.deleteCard('u-deux');
  await assert.rejects(loadCards(), /migration_flags_unreadable/, 'sans cartes ni drapeaux : app.js passe en mode secours');
  refused = () => false;
});

await check('A01-02 — les cartes remplacées sont effacées après l’écriture des nouvelles', async () => {
  const { profile } = await load('modules/aba.js');
  profile.name = 'Zed';
  await db.putCards([card('vieux-moi', { fr: 'Zed' }), card('u-garde')]);
  await db.setSettings({ ...FLAGS, v3migrated: null });
  moves.length = 0;
  const shown = await createCardLoader(() => 4).loadCards();
  await pause(60);
  profile.name = '';
  assert.ok(!shown.some((c) => c.id === 'vieux-moi'));
  const erased = moves.indexOf('-vieux-moi');
  assert.ok(erased > 0, 'l’ancienne carte est bien effacée');
  assert.ok(moves.indexOf('+u-garde') >= 0 && moves.lastIndexOf('+u-garde') < erased, 'après l’écriture des autres');
  assert.equal(await db.getSetting('v3migrated'), true, 'le drapeau est posé à la fin');
});

// ---------- 4. Relecture des réglages ----------
const relecture = await load('modules/relecture.js');
const { getActiveLang } = await load('modules/section-i18n.js');
const freshState = () => ({ lang: 'fr', cols: 4, twin: null, placeBoards: [], scenes: [], videos: [], talkMode: 'coach', amazighScript: 'both', onlyReviewed: false, emojiSkinTone: 'default', space: 'home', playing: -1 });

await check('A01-05 — une seule fonction relit tout : langue, sens de lecture, colonnes, lieux, mode Parler, binôme…', async () => {
  await db.setSettings({ lang: 'ar', cols: 3, twinLang: { a: 'dr', b: 'fr' }, talkMode: 'simple', uppercaseText: true, onlyReviewed: true, emojiSkinTone: '3', placeBoards: [{ id: 'p1', title: 'Chez Mamie', text: 'Pain' }] });
  let directions = 0;
  const app = { state: freshState(), applyLangDir: () => { directions += 1; } };
  relecture.applySavedSettings(app, await relecture.readSavedSettings());
  assert.equal(app.state.lang, 'ar'); assert.equal(getActiveLang(), 'ar'); assert.equal(directions, 1, 'le sens de lecture suit la langue');
  assert.equal(app.state.cols, 3); assert.deepEqual(app.state.twin, { a: 'dr', b: 'fr' }); assert.equal(app.state.talkMode, 'simple');
  assert.equal(app.state.placeBoards[0].title, 'Chez Mamie'); assert.equal(app.state.onlyReviewed, true); assert.equal(app.state.emojiSkinTone, '3');
  assert.ok(document.body.classList.contains('uppercase'));
  const later = { state: { ...freshState(), lang: 'dr', cols: 5, onlyReviewed: true }, applyLangDir() {} };
  relecture.applySavedSettings(later, {});
  assert.deepEqual([later.state.lang, later.state.cols, later.state.onlyReviewed], ['dr', 5, true], 'un réglage absent ne change ni la langue ni la taille affichées');
});

await check('A01-16 — une lecture ratée est refaite une fois, puis l’erreur remonte (mode secours)', async () => {
  let times = 0;
  refused = (key) => key === 'lang' && (times += 1) === 1;
  assert.equal((await relecture.readSavedSettings()).lang, 'ar');
  refused = (key) => key === 'lang';
  await assert.rejects(relecture.readSavedSettings());
  refused = () => false;
});

await check('A08-54 — un texte en cours d’écriture est reconnu ; un écran au repos aussi', () => {
  relecture.watchScreen();
  const type = (field, value) => { field.value = value; const event = new Event('input'); Object.defineProperty(event, 'target', { value: field }); document.dispatchEvent(event); };
  const field = Object.assign(new FakeElement('textarea'), { dansLaVue: true });
  assert.equal(relecture.textInProgress(), false);
  type(field, 'On va à');
  assert.equal(relecture.textInProgress(), true);
  type(field, '');
  assert.equal(relecture.textInProgress(), false, 'effacé : rien à perdre');
  type(field, 'encore'); field.isConnected = false;
  assert.equal(relecture.textInProgress(), false, 'écran quitté');
  assert.equal(relecture.screenAtRest(freshState()), true);
  assert.equal(relecture.screenAtRest({ ...freshState(), playing: 0 }), false, 'une phrase est en train d’être dite');
  document.dispatchEvent(new Event('pointerdown'));
  assert.equal(relecture.screenAtRest(freshState()), false, 'l’enfant vient de toucher');
});

// ---------- 5. Mise à jour ----------
async function updateButton({ registration, native = false }) {
  globalThis.navigator.serviceWorker = { getRegistration: async () => registration, ready: never() };
  if (native) globalThis.window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' }; else delete globalThis.window.Capacitor;
  globalThis.Capacitor = globalThis.window.Capacitor;
  const { updateBox } = await import(`../modules/app-update.js?cas=${Math.random()}`);
  const box = updateBox();
  const buttons = box.children.flatMap((child) => child.children || []).filter((child) => child?.tagName === 'BUTTON');
  if (buttons[0]) await buttons[0].onclick();
  return { text: box.textContent, buttons: buttons.length };
}
const worker2 = (state = {}) => Object.assign(new EventTarget(), state);
await check('A01-06, A01-07 — « Vérifier une mise à jour » dit ce qui s’est passé, et répond toujours', async () => {
  assert.match((await updateButton({ registration: { update: async () => {} } })).text, /Vous êtes à jour/);
  const cut = await updateButton({ registration: { update: async () => { throw new TypeError('hors ligne'); } } });
  assert.match(cut.text, /Pas de réponse d’Internet/); assert.doesNotMatch(cut.text, /à jour \(/);
  assert.match((await updateButton({ registration: { installing: worker2(), update: async () => {} } })).text, /se télécharge/);
  assert.match((await updateButton({ registration: { waiting: {}, update: async () => {} } })).text, /est prête/);
  assert.match((await updateButton({ registration: undefined })).text, /indisponible/, 'rien d’installé : une réponse, pas « Recherche… » sans fin');
  const store = await updateButton({ native: true });
  assert.equal(store.buttons, 0); assert.match(store.text, /magasin d’applications/);
  assert.ok(getErrorLogSnapshot().some((e) => /^service_worker_update_failed/.test(e.detail)));
});

await check('A01-08 — l’échec d’installation du mode hors ligne est écrit au journal', async () => {
  delete globalThis.window.Capacitor; delete globalThis.Capacitor;
  globalThis.navigator.serviceWorker = { addEventListener() {}, register: async () => { throw new TypeError('refusé'); } };
  const { startAppUpdateWatch } = await import('../modules/app-update.js?cas=echec');
  startAppUpdateWatch();
  await pause(20);
  assert.ok(getErrorLogSnapshot().some((e) => /^service_worker_register_failed/.test(e.detail)));
});

// ---------- 6. Filet de démarrage, petits outils ----------
await check('A01-15, A17-43 — « démarrage lent » arrive au journal, tout de suite ou au prochain démarrage', () => {
  const run = (heard) => {
    const kept = new Map();
    const view = new EventTarget();
    if (heard) view.addEventListener('kalimati-diagnostic', (e) => { heard.push(e.detail.detail); e.preventDefault(); });
    Object.assign(view, { location: {}, KalimatiStorage: { setItem: (key, value) => kept.set(key, value) } });
    const doc = new FakeDocument();
    doc.documentElement.hasAttribute = () => false;
    const element = () => Object.assign(new FakeElement('div'), { appendChild() {} });
    doc.createElement = element; doc.body.appendChild = () => {};
    vm.runInNewContext(source('boot-guard.js'), { window: view, document: doc, CustomEvent, setTimeout: (fn, ms) => { if (ms === 10000) fn(); } });
    return kept;
  };
  const heard = [];
  assert.equal(run(heard).size, 0); assert.deepEqual(heard, ['boot_slow_delai']);
  assert.equal(run(null).get('kalimati-boot-retard'), 'delai', 'app.js absent : gardé pour le prochain démarrage');
  assert.match(source('app.js'), /getItem\('kalimati-boot-retard'\)/);
});

await check('A06-19, A06-22, A09-58, A20-28 — date du lexique, « oeuf » = « œuf », mémoire pleine', async () => {
  const { isNewer } = await load('modules/util.js');
  const lexique = { updatedAt: '2026-12-20T10:00:00Z' }; const famille = { updatedAt: Date.parse('2026-12-19T10:00:00Z') };
  assert.equal(isNewer(lexique, famille), false, 'une carte posée par le lexique ne passe jamais devant une correction de la famille');
  assert.equal(isNewer(famille, lexique), true);
  assert.equal(isNewer({}, {}), false);
  const { normWord } = await load('modules/word-key.js');
  for (const [typed, key] of [['Oeuf', 'œuf'], ['COEUR', 'cœur'], ['l‘oeil', "l'œil"], ['Sœur', 'sœur'], ['Poêle', 'poele'], ['Noël', 'noel']]) assert.equal(normWord(typed), key);
  const { GAME_WORDS_DR } = await load('modules/game-words-dr.js');
  for (const key of Object.keys(GAME_WORDS_DR)) assert.equal(normWord(key), key, `clé de voix intacte : ${key}`);
  const { dismissDouxNotice } = await load('modules/theme-history.js');
  dismissDouxNotice('later', { storage: { setItem: () => false } });
  await pause(20);
  assert.ok(getErrorLogSnapshot().some((e) => e.detail === 'caught_stockage_indisponible'), 'une écriture refusée est notée');
});

await check('A09-21 — contacteurs et mode Regard : sauvegardés, revenus sur un autre téléphone, sans allumer sa caméra', async () => {
  const { EXPORTED_SETTINGS, fusionnerReglage } = await load('modules/donnees-famille.js');
  for (const key of ['switchScan', 'eyeTrackingConfig', 'amazighScript', 'installedThematicPacks']) assert.ok(EXPORTED_SETTINGS.includes(key), key);
  const saved = { enabled: true, dwellMs: 1200, largeGaps: true, headCamera: true };
  assert.deepEqual(fusionnerReglage('eyeTrackingConfig', undefined, saved, { neuf: true }), { ...saved, headCamera: false });
  assert.equal(fusionnerReglage('eyeTrackingConfig', { enabled: false, headCamera: true }, { ...saved, headCamera: false }).headCamera, true, 'le choix de ce téléphone reste');
  assert.equal(fusionnerReglage('switchScan', undefined, { enabled: true }).enabled, true);
});

await check('app.js — quatre colonnes par défaut, rappel relancé, une demande par minute, premier écran mesuré', () => {
  const app = source('app.js');
  assert.match(app, /cols: 4, parent: false/, 'A01-10');
  assert.match(app, /addEventListener\('pageshow', \(event\) => \{ if \(event\.persisted\) relancerRappel\(\); \}\)/, 'A01-03');
  assert.match(app, /Date\.now\(\) - demandeA < TOILET_ASK_MS\) return;/, 'A01-11');
  assert.match(app, /state\.space === 'home'\) \{ view\.replaceChildren\(homeScreen\(\)\); recordFirstRender\(\);/, 'A01-09');
  assert.match(app, /if \(!isFallbackMode\(\)\) applySavedSettings\(app, \{ \.\.\.saved, \.\.\.lexiqueSettings \}\);/, 'A01-16');
  assert.match(app, /onConfigured: \(\) => refreshAfterDataUpdate\(\{ entier: true \}\)/, 'A01-05');
  assert.ok(source('sw.js').includes("'./modules/relecture.js', './modules/carte-video.js'"), 'nouveaux fichiers gardés hors ligne');
});

console.log(`\n🎉 test-lot-al-a01 : OK (${count} contrôles).`);
process.exit(0);
