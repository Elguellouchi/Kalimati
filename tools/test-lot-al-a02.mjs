#!/usr/bin/env node
// Lot AL, groupe A02 — données, sauvegarde, restauration, médias, enfants. Node pur : petits faux objets, aucune dépendance.
// Chaque contrôle porte l'identifiant de l'erreur corrigée.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(`../${rel}`);
const source = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
let count = 0;
async function check(name, fn) { await fn(); count += 1; console.log(`✅ ${name}`); }

// ---------- Petit monde ----------
const isPlain = (value) => value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const clone = (value) => (Array.isArray(value) ? value.map(clone) : (isPlain(value) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)])) : value));

// Fausse base : transactions l'une après l'autre, annulation complète, comme la vraie.
class FakeRequest { constructor() { this.result = undefined; this.error = null; this.onsuccess = null; } }
globalThis.IDBRequest = FakeRequest;
globalThis.IDBKeyRange = { upperBound: (value) => value };
const bases = new Map(); // nom → Map(magasin → { keyPath, rows })
let putHook = null; // simule une panne
function fakeStore(base, name, tx) {
  const store = base.stores.get(name);
  const ask = (work) => {
    if (tx.done) throw Object.assign(new Error('transaction finie'), { name: 'TransactionInactiveError' });
    const request = new FakeRequest();
    tx.queue.push(() => { request.result = work(); request.onsuccess?.({ target: request }); });
    return request;
  };
  return {
    createIndex() {}, indexNames: { contains: () => true },
    get: (key) => ask(() => clone(store.rows.get(key))),
    getAll: () => ask(() => [...store.rows.values()].map(clone)),
    getAllKeys: () => ask(() => [...store.rows.keys()]),
    count: () => ask(() => store.rows.size),
    put(value, key) {
      const id = store.keyPath ? value[store.keyPath] : key;
      if (id === undefined) throw Object.assign(new Error('sans clé'), { name: 'DataError' });
      if (putHook) putHook(name, id);
      const kept = clone(value);
      return ask(() => { store.rows.set(id, kept); return id; });
    },
    delete: (key) => ask(() => { store.rows.delete(key); }),
    clear: () => ask(() => store.rows.clear()),
    index: (field) => ({ getAll: (value) => ask(() => [...store.rows.values()].filter((row) => row[field] === value).map(clone)) }),
  };
}
function fakeBase(name) {
  if (!bases.has(name)) bases.set(name, { stores: new Map(), line: Promise.resolve() });
  const base = bases.get(name);
  const transaction = (names) => {
    const tx = { queue: [], done: false, aborted: false, error: null, oncomplete: null, onerror: null, onabort: null };
    let saved = null;
    tx.objectStore = (one) => fakeStore(base, one, tx);
    tx.abort = () => { if (tx.done) throw new Error('déjà finie'); tx.aborted = true; };
    base.line = base.line.then(async () => {
      saved = new Map([names].flat().map((one) => [one, new Map(base.stores.get(one).rows)]));
      await null;
      while (tx.queue.length && !tx.aborted) { tx.queue.shift()(); await null; }
      tx.done = true;
      if (tx.aborted) { for (const [one, rows] of saved) base.stores.get(one).rows = rows; tx.onabort?.(); } else tx.oncomplete?.();
    });
    return tx;
  };
  return {
    objectStoreNames: { contains: (one) => base.stores.has(one), [Symbol.iterator]: () => base.stores.keys() },
    createObjectStore(one, { keyPath = null } = {}) { base.stores.set(one, { keyPath, rows: new Map() }); return { createIndex() {}, indexNames: { contains: () => true } }; },
    transaction, close() {},
  };
}
globalThis.indexedDB = {
  databases: async () => [...bases.keys()].map((name) => ({ name })),
  open(name, version) {
    const request = new FakeRequest();
    setTimeout(() => {
      const fresh = !bases.has(name);
      request.result = fakeBase(name);
      let refused = false;
      if (!version) request.transaction = { abort: () => { refused = true; } }; // annuler la création d'une base la fait disparaître, comme en vrai
      if (fresh) request.onupgradeneeded?.({ oldVersion: 0 });
      if (refused) { bases.delete(name); request.onerror?.(); return; }
      request.onsuccess?.();
    }, 0);
    return request;
  },
  deleteDatabase(name) { const request = new FakeRequest(); setTimeout(() => { if (indexedDB.refuse) request.onerror?.(); else { bases.delete(name); request.onsuccess?.(); } }, 0); return request; },
};
const rowsOf = (store) => bases.get('kalimati').stores.get(store).rows;

const local = new Map();
globalThis.localStorage = {
  refuse: false, get length() { return local.size; }, key: (i) => [...local.keys()][i] ?? null,
  getItem: (key) => (local.has(key) ? local.get(key) : null), removeItem: (key) => local.delete(key),
  setItem(key, value) { if (this.refuse) throw new Error('refus'); local.set(key, String(value)); },
};
class FakeElement extends EventTarget {
  constructor(tag) {
    super();
    this.tagName = String(tag).toUpperCase(); this.children = []; this.style = { setProperty() {} }; this.dataset = {}; this.attrs = {}; this.className = '';
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  setAttribute(key, value) { this.attrs[key] = value; } getAttribute(key) { return this.attrs[key] ?? null; } removeAttribute(key) { delete this.attrs[key]; }
  append(...nodes) { this.children.push(...nodes); } appendChild(node) { this.children.push(node); return node; } replaceChildren(...nodes) { this.children = nodes; }
  remove() {} closest() { return null; } querySelector() { return null; } querySelectorAll() { return []; } click() {} play() { return Promise.resolve(); } pause() {} load() {}
  get text() { return this.children.map((child) => (typeof child === 'string' ? child : child?.text ?? '')).join(' '); }
}
const drawn = [];
Object.assign(globalThis, {
  window: globalThis, Element: FakeElement, HTMLElement: FakeElement, Node: FakeElement, DocumentFragment: class {}, Document: class {}, SVGElement: class {},
  Audio: class extends FakeElement { constructor() { super('audio'); } }, MutationObserver: class { observe() {} disconnect() {} },
  addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, location: { pathname: '/', search: '', hash: '', href: 'https://x.test/', reload() { globalThis.reloads = (globalThis.reloads || 0) + 1; } },
  matchMedia: () => ({ matches: false, addEventListener() {} }), requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  document: Object.assign(new EventTarget(), {
    documentElement: new FakeElement('html'), body: new FakeElement('body'), head: new FakeElement('head'), hidden: false, visibilityState: 'visible',
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElementNS: (_, tag) => new FakeElement(tag), createTextNode: (text) => ({ text }),
    createDocumentFragment: () => new FakeElement('fragment'),
    createElement(tag) {
      const element = new FakeElement(tag);
      if (tag === 'canvas') {
        element.getContext = () => ({ set fillStyle(value) { drawn.push(`fond ${value}`); }, fillRect: () => drawn.push('remplir'), drawImage: () => drawn.push('image') });
        element.toBlob = (done, type) => done(new Blob(['jpeg'], { type }));
      }
      return element;
    },
  }),
  FileReader: class { async readAsDataURL(blob) { const bytes = Buffer.from(await blob.arrayBuffer()); this.result = `data:${blob.type || 'application/octet-stream'};base64,${bytes.toString('base64')}`; this.onload?.(); } },
});
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'test', language: 'fr' }, configurable: true, writable: true });

await load('modules/storage.js');
const profiles = await load('modules/child-profiles.js');
const db = await load('db.js');
const F = await load('modules/donnees-famille.js');
const B = await load('backup.js');
const voice = (text = 'voix', type = 'audio/webm') => new Blob([text], { type });
const read = (blob) => (blob ? blob.text() : null);
const card = (id, more = {}) => ({ id, wordId: id, cat: 'base', fr: id, dr: '', ar: '', emoji: '🙂', gram: 'noun', photo: null, video: null, audios: {}, ...more });
const file = (data) => new File([JSON.stringify(data)], 'x.json');

// ---------- Fusions ----------
await check('A02-07 : une voix d’histoire n’est jamais remplacée par {} ni par rien', async () => {
  const mine = [{ id: 's', title: 'A', pages: [{ text: 'un', audio: voice('UN') }, { text: 'deux', audio: voice('DEUX') }, { text: 'trois', audio: voice('TROIS') }] }];
  for (const gagne of ['local', 'recu']) {
    const [story] = F.fusionnerHistoires(mine, [{ id: 's', title: 'B', pages: [{ text: 'un', audio: {} }, { text: 'neuf' }] }], { gagne });
    const voices = await Promise.all(story.pages.map((page) => read(page.audio)));
    assert.deepEqual(voices, ['UN', 'DEUX', 'TROIS'], gagne);
    assert.equal(story.pages[1].text, 'deux', 'la phrase reste avec sa voix');
  }
  assert.equal(F.fusionnerHistoires([], [{ id: 's', pages: [{ text: 'x', audio: {} }] }])[0].pages[0].audio, null, 'ancien fichier abîmé réparé');
  assert.equal(await read(F.fusionnerHistoires([{ id: 's', pages: [{ text: 'x' }] }], [{ id: 's', pages: [{ text: 'x', audio: voice('Y') }] }])[0].pages[0].audio), 'Y', 'une voix manquante revient');
  assert.deepEqual(F.sansFichiers({ a: [voice()], b: { c: voice(), d: 1 } }), { a: [null], b: { c: null, d: 1 } });
  assert.match(source('modules/stories.js'), /page\.audio instanceof Blob \? sonGarde\(page\.audio\) : null/); // Lot AL (A15-44) : ni {} ni un son vide
});

await check('A02-08 : routines fusionnées par étape, une voix d’étape est toujours gardée', async () => {
  const mine = { id: 'routines', updatedAt: 1, routines: [{ id: 'matin', title: 'M', steps: [{ id: 'a', fr: 'A', audioFr: voice('A') }, { id: 'b', fr: 'B', audios: { ar: voice('B') } }] }] };
  const merged = F.fusionnerRoutines(mine, { id: 'routines', updatedAt: 5, routines: [{ id: 'matin', title: 'M2', steps: [{ id: 'a', fr: 'A', minutes: 9, audioFr: {} }] }, { id: 'soir', steps: [] }] });
  const [matin] = merged.routines;
  assert.equal(matin.title, 'M2');
  assert.equal(matin.steps[0].minutes, 9);
  assert.equal(await read(matin.steps[0].audioFr), 'A');
  // Demande de A13 (A13-04) : l'activité a changé (« A » devenu « A2 ») : sa voix n'est pas dite pour l'autre, elle attend dans `avant`.
  const [autre] = F.fusionnerRoutines(mine, { id: 'routines', updatedAt: 5, routines: [{ id: 'matin', steps: [{ id: 'a', fr: 'A2', audioFr: {} }] }] }).routines;
  assert.equal(autre.steps[0].fr, 'A2');
  assert.equal(autre.steps[0].audioFr, null);
  assert.deepEqual(await Promise.all(autre.steps[0].avant.map(async (a) => [a.fr, await read(a.audioFr)])), [['A', 'A']]);
  assert.equal(matin.steps[1].hidden, true, 'étape retirée ailleurs : gardée masquée avec sa voix');
  assert.equal(await read(matin.steps[1].audios.ar), 'B');
  assert.equal(merged.routines.length, 2);
});

await check('A07-04 : dossiers du cabinet, une fiche par jour, le surnom du téléphone reste', () => {
  const snapshot = (day, trials) => ({ kind: 'kalimati-followup', v: 1, code: 'KALI-ABCD', day, totals: { trials }, goals: [], days: [] });
  const merged = F.fusionnerFiches({ code: 'KALI-ABCD', label: 'Lou', createdDay: '2026-02-01', snapshots: [snapshot('2026-02-01', 9)] },
    { code: 'KALI-ABCD', label: 'Autre', createdDay: '2026-01-01', snapshots: [snapshot('2026-01-01', 1), snapshot('2026-02-01', 2), { abime: true }] });
  assert.equal(merged.label, 'Lou');
  assert.equal(merged.createdDay, '2026-01-01');
  assert.deepEqual(merged.snapshots.map((s) => [s.day, s.totals.trials]), [['2026-01-01', 1], ['2026-02-01', 9]]);
});

await check('A02-16, A02-17, A02-47, A09-03 : réglages réunis, rien n’est perdu, une valeur abîmée est écartée', () => {
  const R = F.fusionnerReglage;
  assert.deepEqual(R('placeBoards', [{ id: 'neuf' }], [{ id: 'vieux' }]).map((b) => b.id), ['neuf', 'vieux']);
  assert.deepEqual(R('visualScenes', [{ id: 'neuf' }], []).map((b) => b.id), ['neuf']);
  assert.deepEqual(R('friendsAlbum', { unlocked: ['nour', 'bouma'] }, { unlocked: ['nour', 'zitoun'] }).unlocked, ['nour', 'bouma', 'zitoun']);
  assert.deepEqual(R('profile', { name: 'Ici', age: '' }, { name: 'Fichier', age: '7' }), { name: 'Ici', age: '7' });
  assert.equal(R('levels', { 'G.1': { currentLevel: 1, totalCompleted: 1 } }, { 'G.1': { currentLevel: 5, totalCompleted: 40 } })['G.1'].currentLevel, 5);
  assert.equal(R('levels', { 'G.1': { currentLevel: 9, totalCompleted: 90 } }, { 'G.1': { currentLevel: 5, totalCompleted: 40 } })['G.1'].currentLevel, 9);
  assert.deepEqual(R('aacHistory', { uni: { a: 1 }, bi: { a: { b: 2 } } }, { uni: { a: 9 }, bi: { a: { b: 1, c: 3 } } }), { uni: { a: 9 }, bi: { a: { b: 2, c: 3 } } });
  assert.equal(R('cols', 4, 5), 4);
  assert.equal(R('cols', 4, 5, { neuf: true }), 5);
  assert.deepEqual(F.reglagesValides({ cols: 'abc', lang: 'zz', stories: 'x', aacHistory: null, talkMode: 'aide' }), { talkMode: 'aide' });
  for (const secret of ['familyAesKey', 'familyEncryptionKey', 'idbFamilyKey', 'idbOldFamilyKeys', 'cloudSyncConfig', 'supabaseConfig', 'proAuthSession', 'proChildLinkKeys']) assert.equal(F.isExportedKey(secret), false, secret);
});

await check('A02-09, A02-10, A02-11 : la carte la plus récente gagne, les médias manquants reviennent, jamais deux cartes sur une case', async () => {
  const old = card('u-1', { fr: 'Vieux', audios: { fr: voice('VIEILLE'), dr: voice('DARIJA') }, updatedAt: 1000 });
  const [kept] = B.mergeBackupCards([card('u-1', { fr: 'Récent', audios: { fr: voice('RECENTE') }, updatedAt: 2000 })], [old]);
  assert.equal(kept.fr, 'Récent');
  assert.equal(await read(kept.audios.fr), 'RECENTE');
  assert.equal(await read(kept.audios.dr), 'DARIJA', 'une voix absente du téléphone revient');
  const lexicon = { owned: true, wordId: 'w-carotte', sourceCategory: 'manger' };
  const [word] = B.mergeBackupCards([card('w-carotte', { cat: 'manger', lexicon })], [card('w-carotte', { cat: 'manger', lexicon, audios: { fr: voice('MAMAN') } })]);
  assert.equal(await read(word.audios.fr), 'MAMAN');
  // Échange fait par le parent : u-1 a pris la case de A.
  const factory = [card('A', { positions: { 4: { row: 1, col: 1 } } }), card('B', { positions: { 4: { row: 1, col: 2 } } })];
  const fromFile = [card('A', { positions: { 4: { row: 1, col: 3 } } }), card('u-1', { positions: { 4: { row: 1, col: 1 } } })];
  for (const neuf of [true, false]) {
    const merged = B.separateCards(B.mergeBackupCards(factory, fromFile, { neuf }), factory, fromFile, { neuf });
    const place = (id) => merged.find((c) => c.id === id).positions[4] || null;
    assert.deepEqual(place('A'), neuf ? { row: 1, col: 3 } : { row: 1, col: 1 });
    assert.deepEqual(place('u-1'), neuf ? { row: 1, col: 1 } : null, 'sur un téléphone utilisé, c’est la carte ajoutée qui cherche une place');
  }
});

// ---------- Fichier ----------
await check('A02-07, A02-08, A02-15, A02-40, A02-46 : le fichier contient tout et tout revient', async () => {
  const types = ['audio/webm; codecs=opus', 'audio/mp4;codecs="mp4a.40.2"', '', 'application/octet-stream', 'video/webm;codecs=vp8,opus'];
  const cards = types.map((type, i) => card(`u-${i}`, { audios: { fr: voice(`V${i}`, type) }, updatedAt: 7 }));
  const settings = { stories: [{ id: 's', pages: [{ text: 'x', audio: voice('H') }] }], familyAesKey: 'SECRET', familyEncryptionKey: 'SECRET', aboutMe: { a: 1 } };
  const data = { cards, settings, includeMedia: true, childId: 'main', sceneImages: [{ id: 'sc', blob: voice('SC', 'image/png') }], rewards: { total: 3 },
    visuals: [{ key: 'person:maman', blob: voice('P', 'image/png'), meta: { source: 'arasaac', label: 'privé' }, ts: 1 }, { key: 'vide', blob: null }],
    scheduleConfigs: [{ id: 'routines', routines: [{ id: 'm', steps: [{ id: 'a', audioFr: voice('R') }] }] }], scheduleLogs: [{ id: 'l', ts: 1 }], followups: [{ code: 'KALI-ABCD', snapshots: [] }] };
  const made = await B.buildBackupFile(data);
  const { dayKey } = await load('modules/util.js');
  assert.match(made.name, new RegExp(`^kalimati-sauvegarde-${dayKey()}-\\d\\dh\\d\\dm\\d\\d\\.json$`)); // 02/01/2027 : l'heure aussi
  assert.equal((await made.text()).includes('SECRET'), false, 'aucune clé dans le fichier');
  const back = await B.readBackup(made);
  assert.equal(back.mediasRefuses, 0);
  for (let i = 0; i < types.length; i += 1) assert.equal(await read(back.cards[i].audios.fr), `V${i}`, types[i] || 'type vide');
  assert.match(back.cards[2].audios.fr.type, /^audio\//);
  assert.equal(back.cards[0].updatedAt, 7);
  assert.equal(await read(back.settings.stories[0].pages[0].audio), 'H');
  assert.equal(await read(back.scheduleConfigs[0].routines[0].steps[0].audioFr), 'R');
  assert.equal(await read(back.sceneImages[0].blob), 'SC');
  assert.deepEqual([back.scheduleLogs.length, back.followups.length, back.rewards.total, back.childId, back.visuals.length], [1, 1, 3, 'main', 1]);
  assert.deepEqual(back.visuals[0].meta, { source: 'arasaac' });
  const light = await (await B.buildBackupFile({ ...data, includeMedia: false })).text();
  assert.equal(/base64|aboutMe/.test(light), false, 'sans les médias : ni son, ni photo, ni fiche « Sur moi »');
});

await check('Anciens fichiers lisibles, fichier abîmé réparé, version plus récente expliquée', async () => {
  for (const v of [1, 2, 3, 4]) {
    const back = await B.readBackup(file({ format: `kalimati-backup-v${v}`, cards: [{ id: 'c', cat: 'base', fr: 'x', audioFr: 'data:audio/webm;base64,Vg==' }], settings: { stories: [{ id: 's', pages: [{ text: 't', audio: {} }] }], cols: 'abc' } }));
    assert.equal(await read(back.cards[0].audios.fr), 'V');
    if (v > 1) assert.equal(back.settings.stories[0].pages[0].audio, null);
    assert.equal('cols' in back.settings, false);
  }
  const broken = await B.readBackup(file({ format: 'kalimati-backup-v4', cards: [{ id: 'c', cat: 'base', fr: 'x', photo: 'data:text/html;base64,Vg==' }] }));
  assert.equal(broken.mediasRefuses, 1, 'un fichier refusé est compté');
  await assert.rejects(() => B.readBackup(file({ format: 'kalimati-backup-v99', cards: [] })), /plus récente/);
  await assert.rejects(() => B.readBackup(file({ hello: 1 })), /pas une sauvegarde/);
});

await check('A02-52 : dans l’application, un fichier non créé n’est jamais annoncé réussi', async () => {
  globalThis.Capacitor = { isNativePlatform: () => true, Plugins: {} };
  await assert.rejects(() => B.deliverBackup(file({})), /n’a pas pu créer le fichier/);
  delete globalThis.Capacitor;
});

// ---------- Base ----------
await check('A02-01, A02-37 : mode secours sans écriture de carte ; un groupe refusé n’écrit rien', async () => {
  await db.putCard(card('u-vraie', { fr: 'Mamouna', audios: { fr: voice() } }));
  db.lockCards(true);
  for (const write of [() => db.putCards([card('u-vraie')]), () => db.putCard(card('u-vraie')), () => db.deleteCard('u-vraie'), () => db.clearCards(), () => db.restoreAll({ cards: [card('u-vraie')] }, {}, () => undefined)]) {
    await assert.rejects(write, /Mode secours/);
  }
  db.lockCards(false);
  assert.equal((await db.getCard('u-vraie')).fr, 'Mamouna');
  await assert.rejects(() => db.putCards([card('u-debut'), { fr: 'sans id' }]));
  assert.equal(await db.getCard('u-debut'), undefined);
});

await check('A02-04, A02-05 : deux fenêtres, une clé renouvelée, un changement pendant le travail', async () => {
  const other = await load('db.js?fenetre=2');
  await Promise.all([db.putCard(card('u-a', { photo: voice('A', 'image/png') })), other.putCard(card('u-b', { photo: voice('B', 'image/png') }))]);
  await Promise.all([db.rotateLocalEncryptionKey(), other.putCard(card('u-c', { photo: voice('C', 'image/png') })), other.deleteCard('u-b')]);
  // Pire cas : la clé est renouvelée ailleurs juste pendant le chiffrement d'une nouvelle photo.
  const seal = crypto.subtle.encrypt;
  crypto.subtle.encrypt = async function encrypt(...args) {
    const sealed = await seal.apply(crypto.subtle, args);
    crypto.subtle.encrypt = seal;
    await db.rotateLocalEncryptionKey();
    return sealed;
  };
  await other.putCard(card('u-d', { photo: voice('D', 'image/png') }));
  const all = await db.getAllCards();
  assert.equal(await read(all.find((c) => c.id === 'u-d').photo), 'D');
  assert.equal(await read(all.find((c) => c.id === 'u-a').photo), 'A');
  assert.equal(await read(all.find((c) => c.id === 'u-c').photo), 'C');
  assert.equal(all.some((c) => c.id === 'u-b'), false, 'une carte supprimée ne revient pas');
  assert.equal(db.unreadableCount(), 0);
  assert.equal('ciphertext' in rowsOf('cards').get('u-a').photo, true, 'chiffrée dans la base');
});

await check('A02-06 : le premier chiffrement garde le mot corrigé pendant ce temps', async () => {
  rowsOf('settings').delete('idbEncryptionMigrated');
  rowsOf('cards').set('u-claire', card('u-claire', { photo: voice('CLAIRE', 'image/png') }));
  const work = db.encryptSensitiveAtRest();
  await db.putCard(card('u-claire', { fr: 'Corrigé', photo: voice('NOUVELLE', 'image/png') }));
  await work;
  const now = await db.getCard('u-claire');
  assert.deepEqual([now.fr, await read(now.photo)], ['Corrigé', 'NOUVELLE']);
});

// ---------- Sauvegarde et restauration ----------
const ui = await load('modules/backup-ui.js');
const Rst = await load('modules/restauration.js');
await check('A02-02, A02-08 : la sauvegarde lit la base, jamais l’écran, et dit ce qu’elle ne contient pas', async () => {
  await db.setSettings({ 'trialState:B.1': { trialCount: 4 }, obfGrids: [{ id: 'g', name: 'Grille' }], familyAesKey: 'SECRET' });
  await db.putScheduleConfig({ id: 'prefs', mode: 'steps' });
  await db.putFollowup({ code: 'KALI-ABCD', label: 'Lou', snapshots: [] });
  const data = await ui.collectBackup({ includeMedia: true });
  assert.ok(data.cards.some((c) => c.id === 'u-vraie'));
  assert.deepEqual([data.settings['trialState:B.1'].trialCount, data.settings.obfGrids.length, data.scheduleConfigs.length, data.followups.length], [4, 1, 1, 1]);
  assert.equal('familyAesKey' in data.settings, false);
  const notes = ui.backupNotes(data).join(' ');
  assert.match(notes, /cahier de vie/);
  assert.match(notes, /Dossiers du cabinet dans ce fichier : 1/);
  const code = source('modules/backup-ui.js');
  const debut = code.indexOf('async function preparer('); assert.ok(debut > 0, 'la préparation est trouvée'); // lot 1 (1.h) : le bouton et le rappel passent par elle
  assert.ok(code.indexOf('isFallbackMode()', debut) < code.indexOf('collectBackup({ includeMedia', debut), 'le mode secours est refusé avant de lire');
});

const emptyBackup = async (more) => B.parseBackup({ format: 'kalimati-backup-v5', cards: [], ...more });
await check('A02-18, A02-36 : une cotation corrigée reste ; une panne au milieu ne change rien', async () => {
  const trial = (result, meta) => ({ id: 't1', goalId: 'B.1', ts: 5, day: '2026-01-01', week: '2026-W01', result, meta });
  await db.putTrials([trial('plus', { corrigeLe: 9 })]);
  const backup = await emptyBackup({ cards: [card('u-neuve', { positions: { 4: { row: 9, col: 1 } } })], trials: [trial('minus', {}), { ...trial('plus', {}), id: 't2' }], settings: { placeBoards: [{ id: 'b' }] } });
  const plan = await Rst.preparer(backup);
  assert.deepEqual(plan.lots.trials.map((t) => t.id), ['t2']);
  assert.equal(plan.neuf, false);
  putHook = (store, id) => { if (store === 'settings' && id === 'placeBoards') throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); };
  await assert.rejects(() => Rst.ecrire(plan), /pleine/);
  putHook = null;
  assert.equal(await db.getCard('u-neuve'), undefined, 'aucune carte écrite');
  assert.equal((await db.getAllTrials()).length, 1, 'aucun essai écrit');
  await Rst.ecrire(plan);
  assert.equal((await db.getCard('u-neuve')).fr, 'u-neuve');
  assert.equal((await db.getAllTrials()).find((t) => t.id === 't1').result, 'plus');
  assert.equal((await db.getSetting('placeBoards')).length, 1);
});

await check('A02-11 : téléphone neuf, la taille et les places apprises reviennent', async () => {
  assert.equal(Rst.telephoneNeuf({ trials: [], aacHistory: { uni: { a: 3 } } }), true);
  assert.equal(Rst.telephoneNeuf({ trials: [], aacHistory: { uni: { a: 300 } } }), false);
  assert.equal(Rst.telephoneNeuf({ trials: [{}] }), false);
});

await check('A02-12, A02-13, A09-04 : autre enfant annoncé, puis la page se recharge', async () => {
  const { profile } = await load('modules/aba.js');
  profile.name = 'Lina';
  const asked = [];
  globalThis.alert = (text) => asked.push(text);
  globalThis.confirm = (text) => { asked.push(text); return !/Attention/.test(text) || asked.accept === true; };
  const other = file({ format: 'kalimati-backup-v5', cards: [], settings: { profile: { name: 'Sami' }, talkMode: 'simple' } });
  assert.equal(await Rst.proposerRestauration(other, { demander: () => null }), false, 'refusé : rien n’est écrit');
  assert.match(asked[0], /« Sami ».*« Lina »/s);
  assert.equal(await db.getSetting('talkMode'), undefined);
  assert.equal(globalThis.reloads, undefined);
  asked.accept = true;
  assert.equal(await Rst.proposerRestauration(other, { demander: () => null }), true);
  assert.equal(await db.getSetting('talkMode'), 'simple');
  assert.equal(globalThis.reloads, 1);
});

await check('A02-42 : un mot de passe faux est redemandé', async () => {
  const sealed = await B.encryptBackupFile(await B.buildBackupFile({ cards: [] }), 'le-bon-mot-de-passe');
  const answers = ['un-mauvais-mot', 'le-bon-mot-de-passe'];
  const messages = [];
  assert.equal(await Rst.proposerRestauration(sealed, { demander: (message) => { messages.push(message); return answers.shift(); } }), true);
  assert.equal(messages[0], '');
  assert.match(messages[1], /incorrect/);
});

await check('A20-02 : étoiles, autocollants, habits et jardin réunis', async () => {
  const rewards = await load('modules/rewards-kids.js');
  assert.equal(rewards.rewardsForBackup(), null);
  rewards.mergeRewards({ total: 5, stars: 1, stickers: [{ emoji: '🐢', at: 1 }], garden: { stage: 3, lastGrowDay: '2026-01-02' } });
  rewards.mergeRewards({ total: 2, stars: 0, stickers: [{ emoji: '🐢', at: 1 }, { emoji: '⭐', at: 2 }], wardrobe: { owned: ['noeud'] }, garden: { stage: 1 } });
  const all = rewards.rewardsForBackup();
  assert.deepEqual([all.total, all.stars, all.stickers.length, all.wardrobe.owned, all.garden.stage], [5, 1, 2, ['noeud'], 3]);
});

// ---------- Mode secours ----------
await check('A02-25, A02-26, A02-38 : langue et taille gardées en secours ; les vraies cartes reviennent', async () => {
  const S = await load('modules/db-fallback.js');
  S.rememberDisplay({ lang: 'dr', cols: 3 });
  S.enableFallbackMode(new Error('lent'));
  assert.deepEqual(S.rememberedDisplay(), { lang: 'dr', cols: 3 });
  assert.ok(S.getFallbackCards().every((c) => c.gridCol <= 3 && c.positions['3']), 'cartes rangées sur 3 colonnes');
  S.rememberDisplay({ lang: 'fr', cols: 5 });
  assert.equal(S.rememberedDisplay().lang, 'dr', 'les valeurs de secours ne sont jamais recopiées');
  let calm = false;
  const done = new Promise((resolve) => { S.watchReturn({ calm: () => calm, refresh: resolve, reload: () => resolve('recharge'), delay: 5 }); });
  setTimeout(() => { calm = true; }, 20);
  assert.equal(await done, 'recharge');
  S.disableFallbackMode();
  await db.putCard(card('u-apres'));
  const DB = source('db.js');
  const budget = 1000 + 2000 + 300 + 2200;
  assert.ok(/wakeIndexedDb\(maxMs = 1000\)/.test(DB) && /openOnce\(2000\)/.test(DB) && /wakeIndexedDb\(300\)\.then\(\(\) => openOnce\(2200\)\)/.test(DB) && budget < 6000, 'les deux essais tiennent en moins de 6 s');
});

// ---------- Enfants ----------
await check('A02-27, A02-28, A02-29, A02-45 : enfants', async () => {
  assert.equal(profiles.activeChildId(), 'main');
  const id = profiles.addChild('Deux', '🙂', 1795440000000);
  profiles.setActiveChild(id);
  assert.equal(profiles.activeChildId(), 'main', 'cette fenêtre garde son enfant');
  assert.equal(profiles.perChildKey('voix'), 'voix');
  assert.equal(await profiles.removeChild(id), false, 'enfant choisi dans une autre fenêtre : pas effacé');
  profiles.setActiveChild('main');
  localStorage.refuse = true;
  assert.equal(profiles.addChild('Trois', '🙂', 1795440000001), null, 'refus du téléphone : pas de faux « ajouté »');
  localStorage.refuse = false;
  bases.delete(`kalimati-child-${id}`);
  assert.equal(await profiles.countFollowups(id), 0, 'enfant jamais ouvert : aucun dossier');
  assert.equal(bases.has(`kalimati-child-${id}`), false, 'regarder ne crée pas de base vide');
  local.set(`kalimati-rewards-v1:${id}`, '{}');
  indexedDB.refuse = true;
  assert.equal(await profiles.removeChild(id), false);
  assert.ok(profiles.listChildren().some((c) => c.id === id), 'effacement raté : l’enfant reste dans la liste');
  indexedDB.refuse = false;
  assert.equal(await profiles.removeChild(id), true);
  assert.equal(profiles.listChildren().some((c) => c.id === id), false);
  assert.equal(local.has(`kalimati-rewards-v1:${id}`), false, 'ses étoiles partent avec lui');
  for (const one of ['caaaaa', 'cbbbbb', 'cccccc']) fakeBase(`kalimati-child-${one}`);
  assert.deepEqual((await profiles.recoverChildren()).map((c) => c.name), ['', 'Enfant 2', 'Enfant 3', 'Enfant 4']);
});

// ---------- Médias, stockage, anciennes cartes ----------
await check('A02-30 à A02-33 : photo sur un téléphone ancien, fond blanc, vidéo sans réponse, micro refermé', async () => {
  const media = await load('media.js');
  globalThis.createImageBitmap = async (_, options) => { if (options) throw new TypeError('option inconnue'); return { width: 10, height: 10, close() {} }; };
  assert.equal((await media.preparePhoto(new File(['x'], 'a.png', { type: 'image/png' }))).type, 'image/jpeg');
  assert.deepEqual(drawn, ['fond #fff', 'remplir', 'image']);
  const realTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => realTimeout(fn, ms === 4000 ? 5 : ms);
  const film = new File([new Uint8Array(4)], 'v.mp4', { type: 'video/mp4' });
  assert.equal(await media.prepareVideo(film), film, 'durée inconnue après 4 s : la vidéo est gardée');
  globalThis.setTimeout = realTimeout;
  let stopped = 0;
  navigator.mediaDevices = { getUserMedia: async () => ({ getTracks: () => [{ stop: () => { stopped += 1; } }] }) };
  globalThis.MediaRecorder = class { constructor() { throw new Error('refus'); } };
  await assert.rejects(() => media.startRecording());
  assert.equal(stopped, 1);
});

await check('A02-19, A04-56, A02-22, A02-48 : anciens essais, protection redemandée, deux proches gardés', async () => {
  const { oldTrialsOf } = await load('modules/storage-screen.js');
  const now = Date.now();
  assert.deepEqual(oldTrialsOf([{ id: 'vieux', ts: now - 400 * 86400000 }, { id: 'recent', ts: now }, { id: 'sans date' }], now).map((t) => t.id), ['vieux']);
  const persist = await load('modules/storage-persist.js');
  let asked = 0;
  navigator.storage = { persist: async () => { asked += 1; return false; }, persisted: async () => true };
  await db.setSetting('storagePersisted', false);
  await persist.requestPersistentStorage({ auto: true });
  await persist.requestPersistentStorage({ auto: true });
  assert.equal(asked, 1, 'une fois par jour au plus');
  assert.equal(await persist.getStoragePersistedStatus(), true, 'un ancien non devenu oui est vu');
  const { planPersonRename } = await load('modules/card-migration.js');
  const plan = planPersonRename([card('c-personnes-a', { cat: 'personnes', fr: 'Tonton', visualKey: 'person:un' }), card('c-personnes-b', { cat: 'personnes', fr: 'Tata', visualKey: 'person:deux' })]);
  assert.deepEqual([...plan.renameCardId.keys()], ['c-personnes-a']);
  assert.equal(plan.renameVkey.has('person:deux'), false);
});

console.log(`\ntest-lot-al-a02 : OK (${count} vérifications).`);
process.exit(0);
