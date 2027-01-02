#!/usr/bin/env node
// Lot AL, raccords — ce qu'un groupe de corrections demandait à un autre, vérifié dans l'application assemblée.
// Node pur : petits faux objets (les mêmes que tools/test-lot-al-a02.mjs), aucune dépendance. Chaque contrôle porte l'identifiant de la demande.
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

const signaux = []; // ce que db.js envoie au journal d'erreurs
globalThis.dispatchEvent = (event) => { if (event.type === 'kalimati-diagnostic') signaux.push(event.detail.detail); return true; };
let feuilles = 0;
globalThis.print = () => { feuilles += 1; };
await load('modules/storage.js');
const db = await load('db.js');
const coffre = await load('modules/idb-crypto.js');
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const tousLes = (element, nom) => element.children.flatMap((child) => (child instanceof FakeElement ? [...(child.className.split(' ').includes(nom) ? [child] : []), ...tousLes(child, nom)] : []));

// ---------- Vidéos des cartes : lues au toucher, jamais perdues (A02-39) ----------
const octets = (graine) => Uint8Array.from({ length: 5000 }, (_, i) => (i * graine) % 251);
const film = (graine) => new Blob([octets(graine)], { type: 'video/mp4' });
const memeFilm = async (blob, graine, quand) => {
  assert.ok(blob instanceof Blob, `${quand} : il y a une vidéo`);
  assert.equal(blob.type, 'video/mp4', quand);
  assert.equal(Buffer.compare(Buffer.from(await blob.arrayBuffer()), Buffer.from(octets(graine))), 0, `${quand} : mêmes octets`);
};
const card = (id, more = {}) => ({ id, wordId: id, cat: 'base', fr: id, emoji: '🙂', gram: 'noun', photo: null, video: null, audios: {}, ...more });
const legere = async (id) => (await db.getCardsLegeres()).find((c) => c.id === id);
let grosses = 0;
const ouvrir = crypto.subtle.decrypt.bind(crypto.subtle);
crypto.subtle.decrypt = (algo, key, data) => { if (data.byteLength > 4000) grosses += 1; return ouvrir(algo, key, data); };

await check('A02-39 : l’écran reçoit les cartes sans déchiffrer une seule vidéo', async () => {
  await db.putCards([card('u-1', { video: film(3), photo: new Blob(['photo'], { type: 'image/png' }) }), card('u-2', { video: film(5) }), card('u-3')]);
  grosses = 0;
  const cartes = await db.getCardsLegeres();
  assert.equal(grosses, 0);
  assert.deepEqual(cartes.map((c) => coffre.estRangee(c.video)), [true, true, false]);
  assert.equal(cartes[2].video, null, 'sans vidéo : pas de marque');
  assert.equal(await cartes[0].photo.text(), 'photo', 'les photos sont toujours là');
  await memeFilm((await db.getCard('u-1')).video, 3, 'une carte');
  await memeFilm((await db.getAllCards()).find((c) => c.id === 'u-2').video, 5, 'la sauvegarde lit tout');
  assert.match(source('modules/backup-ui.js'), /db\.getAllCards\(\)/);
  assert.doesNotMatch(source('modules/backup-ui.js') + source('modules/restauration.js'), /getCardsLegeres/);
});

await check('A02-39 : mot changé, cartes déplacées, réception : la vidéo rangée reste, toujours chiffrée', async () => {
  await db.putCard({ ...await legere('u-1'), fr: 'Changé' });
  await db.putCards((await db.getCardsLegeres()).map((c, i) => ({ ...c, positions: { 4: { row: 1, col: i + 1 } } })));
  assert.equal((await db.getCard('u-1')).fr, 'Changé');
  await memeFilm((await db.getCard('u-1')).video, 3, 'mot changé puis déplacée');
  await memeFilm((await db.getCard('u-2')).video, 5, 'déplacée');
  assert.equal(await db.syncWrite('cards', { puts: [{ ...await legere('u-2'), fr: 'Reçu' }] }, () => true), 1);
  await memeFilm((await db.getCard('u-2')).video, 5, 'réception');
  assert.equal(coffre.isEnvelope(rowsOf('cards').get('u-1').video), true);
  assert.equal([...rowsOf('cards').values()].some((c) => coffre.estRangee(c.video)), false, 'la marque n’est jamais écrite');
});

await check('A02-39 : supprimée puis « Annuler », même si la clé du téléphone a changé entre les deux', async () => {
  const une = await legere('u-1');
  await db.deleteCard('u-1');
  assert.equal(await db.getCard('u-1'), undefined);
  await db.putCard(une);
  await memeFilm((await db.getCard('u-1')).video, 3, '« Annuler »');
  const deux = await db.getCardsLegeres();
  await db.deleteCards(['u-1', 'u-2']);
  await db.rotateLocalEncryptionKey();
  await db.rotateLocalEncryptionKey();
  await db.putCards(deux);
  await memeFilm((await db.getCard('u-1')).video, 3, 'clé changée');
  await memeFilm((await db.getCard('u-2')).video, 5, 'clé changée');
  assert.equal(signaux.includes('card_video_missing'), false);
});

await check('A02-39 : vidéo retirée ou remplacée par le parent : l’ancienne ne revient pas ; marque sans vidéo : rien, et c’est noté', async () => {
  const ancienne = await legere('u-1');
  await db.putCard({ ...ancienne, video: null });
  assert.equal((await db.getCard('u-1')).video, null);
  await db.putCard(ancienne);
  assert.equal((await db.getCard('u-1')).video, null, 'retirée : elle ne revient pas');
  assert.equal(signaux.includes('card_video_missing'), true);
  await db.putCard({ ...await legere('u-2'), video: film(7) });
  await memeFilm((await db.getCard('u-2')).video, 7, 'remplacée');
  await db.putCard(card('u-inconnue', { video: coffre.VIDEO_RANGEE }));
  assert.equal((await db.getCard('u-inconnue')).video, null);
});

await check('A02-39 : la vidéo est lue au toucher, et ne s’ouvre pas si l’écran a changé', async () => {
  const { playCardVideo } = await load('modules/carte-video.js');
  const vues = [];
  const adresse = URL.createObjectURL;
  URL.createObjectURL = (blob) => { vues.push(blob); return adresse(blob); };
  for (const type of ['focus', 'blur']) FakeElement.prototype[type] ||= () => {};
  document.body.children = [];
  await playCardVideo(await legere('u-2'));
  await memeFilm(vues[0], 7, 'au toucher');
  assert.equal(document.body.children[0].className, 'video-overlay');
  document.body.children = [];
  const vue = { firstElementChild: 'Parler' };
  const chercher = document.querySelector;
  document.querySelector = (selecteur) => (selecteur === '#view' ? vue : null);
  const attente = playCardVideo(await legere('u-2'));
  vue.firstElementChild = 'Accueil';
  await attente;
  assert.equal(document.body.children.length, 0);
  document.querySelector = chercher;
  URL.createObjectURL = adresse;
  // Une mise à jour des cartes à faire (identifiants qui changent) lit les cartes entières.
  assert.match(source('modules/app-boot.js'), /aJour \? db\.getCardsLegeres\(\) : db\.getAllCards\(\)/);
});

// ---------- Feuilles à imprimer ----------
await check('A08-61, A09-36 : une seule façon d’imprimer ; dans l’application des stores, la feuille est partagée', async () => {
  const fichiers = fs.readdirSync(path.join(ROOT, 'modules')).filter((nom) => nom.endsWith('.js'));
  const directs = fichiers.filter((nom) => source(`modules/${nom}`).replace(/\/\/.*$/gm, '').includes('window.print()'));
  assert.deepEqual(directs.filter((nom) => nom !== 'feuille-impression.js'), ['impression.js']);
  const { imprimerRoutines } = await load('modules/schedule-editor.js');
  const routines = [{ emoji: '☀️', title: 'Matin', steps: [{ id: 'a', fr: 'Je me lève' }, { id: 'b', fr: 'Cachée', hidden: true }, { id: 'c', fr: 'Je mange' }] }];
  document.body.children = [];
  feuilles = 0;
  await imprimerRoutines(routines, 'Ma routine quotidienne · Lou', () => document.createElement('img'));
  assert.equal(feuilles, 1);
  const [feuille] = document.body.children;
  assert.equal(tousLes(feuille, 'ps-row').length, 2, 'une étape cachée n’est pas imprimée');
  assert.match(feuille.text, /Je me lève/);
  // Application des stores : pas de fenêtre d'impression.
  const envois = [];
  FakeElement.prototype.cloneNode = function cloner() { return Object.assign(new FakeElement('div'), { outerHTML: `<div>${this.text}</div>` }); };
  globalThis.Capacitor = { isNativePlatform: () => true, Plugins: {} };
  globalThis.alert = (texte) => envois.push(texte);
  await imprimerRoutines(routines, 'Ma routine', () => document.createElement('img'));
  delete globalThis.Capacitor;
  assert.equal(feuilles, 1, 'window.print n’est pas appelé');
  assert.equal(envois.length, 1, 'un partage impossible est dit');
  for (const nom of ['ex-schedule.js', 'ex-autonomy.js']) assert.doesNotMatch(source(`modules/${nom}`), /isNativeApp/, `${nom} : le bouton est montré partout`);
  assert.match(source('modules/ex-autonomy.js'), /void imprimerFeuille\(/);
});

// ---------- Suivi des jeux ----------
const essai = await load('modules/choice-trial.js');
await check('A13-18 : cocher la journée, remplacer une étape, attendre : ni séance, ni niveau', async () => {
  assert.deepEqual([...essai.HORS_JEU].sort(), ['planning', 'replace-step', 'waiting-board']);
  const coche = (origine) => ({ id: `t-${origine}`, goalId: 'V.1', item: 'lever', result: 'plus', ts: Date.now(), meta: { source: origine, target: 'lever' } });
  for (const nom of essai.HORS_JEU) assert.equal(essai.observeRecordedTrial(coche(nom)), null, nom);
  const avant = JSON.stringify(essai.sessionMeta('V.1', undefined, 'lever'));
  essai.observeRecordedTrial(coche('planning'));
  assert.equal(JSON.stringify(essai.sessionMeta('V.1', undefined, 'lever')), avant);
  // 01/01/2027 (n° 61) : la question est posée par estDuJeu, qui lit cette liste ; les niveaux la posent aussi.
  for (const nom of essai.HORS_JEU) assert.equal(essai.estDuJeu(coche(nom)), false, nom);
  assert.equal(essai.estDuJeu(coche('jeu')), true);
  assert.match(source('modules/levels.js'), /const countsForLevel = [^;]*estDuJeu\(trial\);/);
  assert.match(source('modules/levels.js'), /estDuJeu[^;]*from '\.\/choice-trial\.js'/);
  assert.doesNotMatch(source('modules/levels.js'), /new Set\(\['planning'/, 'une seule liste');
});

await check('A16-20 : un réglage de jeu refusé par le téléphone est dit, et vaut jusqu’à la fermeture', async () => {
  putHook = (store) => { if (store === 'settings') throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); };
  await assert.rejects(() => essai.setEqualPraise(true));
  assert.equal(essai.equalPraiseFor(), true);
  const [cle] = Object.keys(essai.trialSwitchesFor('B.1'));
  await assert.rejects(() => essai.setTrialSwitchFor('B.1', cle, true));
  let refus = 0;
  assert.equal(essai.setHelpTypeFor('B.1', 'main', { refuse: () => { refus += 1; } }), 'main');
  await pause(60);
  assert.equal(refus, 1);
  putHook = null;
  await essai.setEqualPraise(false);
  assert.equal(await db.getSetting('equalPraise'), false);
  const ecran = source('modules/goal-report.js');
  assert.equal((ecran.match(/Note\.textContent = PAS_GARDE/g) || []).length, 3, 'aide, interrupteurs, bravo');
});

await check('A10-24 : mains, visage, dents : la barre de l’adulte dit la vérité, et rien ne coupe le soin', async () => {
  const moteur = await load('modules/level-engine.js');
  assert.deepEqual(moteur.LEVEL_STEPS_IDS, ['W.1', 'W.2', 'W.3', 'X.2']);
  for (const id of moteur.LEVEL_STEPS_IDS) assert.equal(moteur.followsLevel(id, true), false, `${id} : pas de relance automatique`);
  const { levelHeader } = await load('modules/levels.js');
  for (const [id, suit] of [['W.1', true], ['W.2', true], ['W.3', true], ['X.2', true], ['Z.1', false]]) {
    const barre = levelHeader(id, () => {});
    assert.equal(/Palier suivant/.test(barre.text), suit, id);
    assert.equal(tousLes(barre, 'level-not-following').length, suit ? 0 : 1, id);
  }
});

await check('A16-13 : H.2 reste sur 5 comptines pas encore sues', async () => {
  const { comptinesATravailler } = await load('modules/ex-verbal.js');
  const toutes = Array.from({ length: 25 }, (_, i) => ({ id: `c${i}` }));
  const noms = async () => (await comptinesATravailler(toutes)).map((c) => c.id);
  assert.deepEqual(await noms(), ['c0', 'c1', 'c2', 'c3', 'c4']);
  const passer = (item, resultats) => db.putTrials(resultats.map((result, i) => ({ id: `${item}-${i}-${result}`, goalId: 'H.2', item, result, ts: 1000 + i, day: '2026-01-01', week: '2026-W01', meta: {} })));
  await passer('c1', ['plus', 'plus', 'plus', 'plus']);
  assert.deepEqual(await noms(), ['c0', 'c1', 'c2', 'c3', 'c4'], '4 essais ne suffisent pas');
  await passer('c2', ['minus', 'plus', 'plus', 'plus', 'plus']);
  assert.deepEqual(await noms(), ['c0', 'c1', 'c3', 'c4', 'c5'], '4 sur 5 : sue, une nouvelle entre');
});

await check('A15-23 : les voix de l’enfant s’écoutent ; en mode parent seulement, elles s’effacent en deux touchers', async () => {
  const { voixDeLEnfant } = await load('modules/widgets-jeux.js');
  for (let i = 0; i < 6; i += 1) await db.putRecording({ id: `v${i}`, key: 'ortho:lait', ts: 1000 + i, blob: new Blob([`v${i}`], { type: 'audio/webm' }) });
  const enfant = voixDeLEnfant('ortho:lait');
  await enfant.montrer();
  assert.equal(enfant.element.children.length, 5);
  assert.equal(tousLes(enfant.element, 'btn').filter((b) => /🗑/.test(b.text)).length, 0);
  const parent = voixDeLEnfant('ortho:lait', { parent: true });
  await parent.montrer();
  const poubelle = tousLes(parent.element, 'btn').find((b) => /🗑/.test(b.text));
  assert.match(poubelle.className, /rating-adult/, 'partie 2 : cachée dès que le cadenas se ferme');
  for (let i = 0; i < 2; i += 1) { await poubelle.onclick({ target: poubelle }); await pause(700); }
  assert.equal((await db.getRecordingsOf('ortho:lait')).length, 6, 'cadenas fermé, rien ne s’efface');
  const fermee = document.body.classList; document.body.classList = { ...fermee, contains: (c) => c === 'parent' }; // l'adulte ouvre le cadenas
  await poubelle.onclick({ target: poubelle });
  assert.equal((await db.getRecordingsOf('ortho:lait')).length, 6, 'un seul toucher n’efface rien');
  await pause(700);
  await poubelle.onclick({ target: poubelle });
  assert.deepEqual((await db.getRecordingsOf('ortho:lait')).map((r) => r.id).sort(), ['v0', 'v1', 'v2', 'v3', 'v4']);
  document.body.classList = fermee;
  for (const nom of ['ex-imitation.js', 'ex-ortho.js']) assert.match(source(`modules/${nom}`), /voixDeLEnfant\(/, nom);
});

// ---------- Une seule règle, des mots justes ----------
await check('A02-50, A07-51, A17-23 : règle des 14 jours, titre du journal, mots en retard', async () => {
  const tableau = source('modules/dashboard.js');
  assert.doesNotMatch(tableau, />= 14|86400000\) : null/);
  assert.match(tableau, /phraseProgres\(etat/); assert.match(source('modules/etat-sauvegarde.js'), /from '\.\/backup-reminder\.js'/); // lot 1 (1.h) : la règle y est lue
  assert.doesNotMatch(source('modules/etat-sauvegarde.js'), />= 14|86400000/);
  assert.match(tableau, /deliverBackup\(file, \{ title: texteEcran\('Journal d’erreurs'\) \}\)/);
  const { backupNotes } = await load('modules/backup-ui.js');
  assert.match(backupNotes({ includeMedia: true, motsEnRetard: true }).join(' '), /derniers mots dits ne sont pas encore écrits/);
  assert.doesNotMatch(backupNotes({ includeMedia: true }).join(' '), /derniers mots/);
});

await check('A06-50 : l’orthophoniste a son nom dans le carnet, dans les quatre écritures', async () => {
  const { CARNET_TEXT } = await load('modules/carnet-i18n.js');
  assert.match(source('modules/carnet-ui.js'), /WHO_IDS = \['parents', 'psy', 'ortho'/);
  // 11.10 (Aziz : « الأرطوفونيست mot bizarre ») : la darija en lettres arabes dit le même mot que l'arabe.
  assert.deepEqual(CARNET_TEXT.who_ortho, { fr: 'Orthophoniste', dr: 'Ortofonist', 'dr-ar': 'أخصائي النطق', ar: 'أخصائي النطق' });
  for (const nom of fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js'))) assert.doesNotMatch(source(`modules/${nom}`), /أرطوفونيست/, nom);
});

await check('A16-26 : « inspiré de l’ATEC » partout où un score est montré, aussi en arabe', async () => {
  for (const nom of ['cabinet-boites.js', 'followup.js', 'cloud-cohort.js']) assert.match(source(`modules/${nom}`), /inspirés? de l[’']ATEC/, nom);
  assert.doesNotMatch(source('modules/cabinet-boites.js'), /'(?:bilans|dernier) ATEC'|de bilan ATEC|`ATEC :/);
  const { loadArabicTexts, toArabic, hasFrench } = await load('modules/texte-arabe.js');
  assert.equal(await loadArabicTexts(), true);
  for (const texte of ['bilans inspirés de l’ATEC', 'dernier bilan inspiré de l’ATEC', 'Bilan inspiré de l’ATEC : stable depuis le premier bilan.', 'Bilan inspiré de l’ATEC : 60 → 48 (-12 pts)',
    'Pas encore de notes orthophonie, de journal ABC ni de bilan inspiré de l’ATEC dans les fiches reçues.', 'Journal d’erreurs', 'Les derniers mots dits ne sont pas encore écrits dans le téléphone.',
    'Rien n’a été effacé. Réessayez.', 'Pas enregistré : ce réglage vaut seulement jusqu’à la fermeture de Kalimati.']) {
    for (const langue of ['ar', 'dr']) assert.equal(hasFrench(toArabic(texte, langue)), false, `${langue} : ${toArabic(texte, langue)}`);
  }
});

await check('A03-18, A14-60, A10-36 : perles comptées sans se couper, tableur sans formule, textes arabes attendus avant un jeu', async () => {
  assert.match(source('modules/ex-autonomy.js'), /speak\(String\(threaded\), \{ garder: true \}\)/);
  const { csvCell } = await load('modules/ex-abc.js');
  assert.doesNotMatch(csvCell('=1+1'), /^"?=/);
  assert.match(source('modules/admin-beta.js'), /csvCell\(i\.label\)/);
  assert.match(source('modules/spaces.js'), /Promise\.all\(\[jeuPret\(goalId\), arabe \? arabicScreenReady\(app\.state\.lang\) : null\]\)/);
});

await check('A05-46 : un écran du réseau qui ne s’ouvre pas est dit au parent', async () => {
  const { networkModeBox } = await load('modules/team-mode.js');
  const boite = networkModeBox({ openScreen() { throw new Error('panne'); } }, () => null);
  const boutons = tousLes(boite, 'btn').filter((b) => /^Ouvrir (l’écran Réseau|le Socle clinique)$/.test(b.text));
  assert.equal(boutons.length, 2);
  for (const bouton of boutons) {
    const etat = tousLes(boite, 'note')[0];
    etat.textContent = '';
    await bouton.onclick();
    assert.equal(etat.textContent, 'Cet écran n’a pas pu s’ouvrir. Réessayez dans un instant.', bouton.text);
  }
});

await check('A16-48, A17-47, A10-33 : fonctions de la base sans appelant retirées, leurs tables restent', () => {
  for (const nom of ['putGoal', 'ensureGoals', 'getMeasureSession', 'getAllOnlineKeys']) assert.equal(nom in db, false, nom);
  for (const table of ['pei_goals', 'measure_sessions', 'online_cache']) assert.match(source('db.js'), new RegExp(`'${table}'`), table);
});

console.log(`\nLot AL, raccords entre groupes : ${count} contrôles, tout est bon.`);
process.exit(0);
