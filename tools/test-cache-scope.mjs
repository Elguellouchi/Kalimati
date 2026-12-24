// Lot 0, L0-11 : installation sans attendre le réseau, activation sans vider les autres versions.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { mainWorkerIgnoresTrial, publicationDecision } from './check-pages-root.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

const VOICE = './voix/fr/carte-test.mp3';
const SECOND_VOICE = './voix/fr/carte-test-2.mp3';
const VOICE_INDEX = './voix/index.json';
const VOICE_LIST = './voix/index.json?v=v11.09'; // Lot AF : la liste des voix de cette version
const IMAGE = './assets/mulberry/carte-test.svg';
const SECOND_IMAGE = './assets/mulberry/carte-test-2.svg';
const MISSING_IMAGE = './assets/emoji/image-manquante.svg';
const TIFINAGH_FONT = './assets/fonts/NotoSansTifinagh-Regular.woff2';

// Lot 11 (L11-01, L11-06, L11-07) : les nouveaux modules servis au navigateur sont mis en cache.
for (const file of ['./modules/idb-crypto.js', './modules/credits.js', './modules/local-encryption.js']) {
  assert.ok(sw.includes(`'${file}'`), `sw.js doit mettre en cache ${file}`);
}

// Laisse finir le travail de fond du worker (rien ici n'attend un vrai réseau) : des tours de boucle, pas une durée au hasard.
async function laisserFinir(tours = 50) {
  for (let i = 0; i < tours; i += 1) await new Promise((resolve) => { setImmediate(resolve); });
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function runInstall({ pathname = '/Kalimati/sw.js', old = {}, put, add } = {}) {
  const listeners = new Map();
  const copies = [];
  const downloads = [];
  const opened = [];
  const kept = [];
  const cache = {
    addAll: async () => {},
    put(file, response) {
      copies.push({ file, response });
      return (put ? put(file, response) : Promise.resolve()).then(() => { kept.push(file); });
    },
    add(request) {
      const file = request.file || request;
      if (file === VOICE_LIST) return Promise.resolve();
      downloads.push(file);
      return add ? add(file) : Promise.resolve();
    },
    // Lot AF : fillVoices() regarde ce qui est déjà gardé avant de redemander un son.
    keys: async () => kept.map((file) => ({ url: new URL(file, 'http://127.0.0.1:4173/').href })),
  };
  const context = {
    URL,
    self: {
      location: { origin: 'http://127.0.0.1:4173', pathname, href: 'http://127.0.0.1:4173/sw.js' },
      addEventListener: (name, handler) => listeners.set(name, handler),
    },
    caches: {
      open: async (name) => { opened.push(name); return cache; },
      match: async (file) => old[file] || null,
    },
    fetch: async (file) => ({
      ok: true,
      json: async () => file === VOICE_INDEX
        ? { fr: { 'carte-test': {}, 'carte-test-2': {} } }
        : { mulberry: ['mulberry/carte-test.svg', 'mulberry/carte-test-2.svg'], emoji: ['emoji/image-manquante.svg'] },
    }),
    Request: class {
      constructor(file, options) {
        this.file = file;
        this.options = options;
      }
    },
  };
  vm.runInNewContext(sw, context, { filename: 'sw.js' });
  assert.equal(typeof listeners.get('install'), 'function', 'le gestionnaire install doit être enregistré');
  let install;
  listeners.get('install')({ waitUntil: (promise) => { install = promise; } });
  return { install, copies, downloads, opened };
}

const cachedVoice = { source: 'ancienne voix' };
const cachedSecondVoice = { source: 'ancienne seconde voix' };
const cachedImage = { source: 'ancienne image' };
const cachedSecondImage = { source: 'ancienne seconde image' };
const oldAssets = {
  [VOICE_INDEX]: { source: 'ancien index vocal' },
  [VOICE]: cachedVoice,
  [SECOND_VOICE]: cachedSecondVoice,
  [IMAGE]: cachedImage,
  [SECOND_IMAGE]: cachedSecondImage,
  [TIFINAGH_FONT]: { source: 'ancienne police' },
};
const voiceCopyStarted = deferred();
const secondVoiceCopyStarted = deferred();
const imageCopyStarted = deferred();
const secondImageCopyStarted = deferred();
const voiceCopy = deferred();
const secondVoiceCopy = deferred();
const imageCopy = deferred();
const secondImageCopy = deferred();
const copying = runInstall({
  old: oldAssets,
  put(file) {
    if (file === VOICE) {
      voiceCopyStarted.resolve();
      return voiceCopy.promise;
    }
    if (file === SECOND_VOICE) {
      secondVoiceCopyStarted.resolve();
      return secondVoiceCopy.promise;
    }
    if (file === IMAGE) {
      imageCopyStarted.resolve();
      return imageCopy.promise;
    }
    if (file === SECOND_IMAGE) {
      secondImageCopyStarted.resolve();
      return secondImageCopy.promise;
    }
    return Promise.resolve();
  },
});
let copyInstallFinished = false;
copying.install.then(() => { copyInstallFinished = true; });
await voiceCopyStarted.promise;
assert.equal(copyInstallFinished, false, 'l’installation attend la recopie des voix depuis l’ancien cache');
voiceCopy.resolve();
await secondVoiceCopyStarted.promise;
await new Promise((resolve) => setImmediate(resolve));
assert.equal(copyInstallFinished, false, 'l’installation attend la dernière recopie de voix');
secondVoiceCopy.resolve();
await imageCopyStarted.promise;
assert.equal(copyInstallFinished, false, 'l’installation attend la recopie des images depuis l’ancien cache');
imageCopy.resolve();
await secondImageCopyStarted.promise;
await new Promise((resolve) => setImmediate(resolve));
assert.equal(copyInstallFinished, false, 'l’installation attend la dernière recopie d’image');
secondImageCopy.resolve();
await copying.install;
assert.equal(copying.copies.find((copy) => copy.file === VOICE).response, cachedVoice, 'la voix vient de l’ancien cache sans nouveau téléchargement');
assert.equal(copying.copies.find((copy) => copy.file === SECOND_VOICE).response, cachedSecondVoice, 'la seconde voix vient aussi de l’ancien cache');
assert.equal(copying.copies.find((copy) => copy.file === IMAGE).response, cachedImage, 'l’image vient de l’ancien cache sans nouveau téléchargement');
assert.equal(copying.copies.find((copy) => copy.file === SECOND_IMAGE).response, cachedSecondImage, 'la seconde image vient aussi de l’ancien cache');
assert.deepEqual([...new Set(copying.opened)], ['kalimati-v11-09'], 'le worker principal installe seulement le cache de sa version');

const trialInstalling = runInstall({ pathname: '/Kalimati/essai/sw.js' });
await trialInstalling.install;
assert.deepEqual([...new Set(trialInstalling.opened)], ['kalimati-essai-v11-09'], 'le worker d’essai installe seulement son cache séparé');

const fallbackDownloads = [];
const fallback = runInstall({
  old: oldAssets,
  put(file) {
    return file === VOICE ? Promise.reject(new Error('copie impossible')) : Promise.resolve();
  },
  add(file) {
    fallbackDownloads.push(file);
    return Promise.resolve();
  },
});
await fallback.install;
await laisserFinir();
assert.deepEqual([...fallbackDownloads].sort(), [VOICE, MISSING_IMAGE].sort(), 'une recopie locale ratée rejoint les téléchargements réseau pour ne pas perdre la voix');

const networkStarted = deferred();
const networkDownload = deferred();
const downloading = runInstall({
  old: oldAssets,
  add(file) {
    assert.equal(file, MISSING_IMAGE, 'seule l’image absente de l’ancien cache est téléchargée');
    networkStarted.resolve();
    return networkDownload.promise;
  },
});
await networkStarted.promise;
await downloading.install;
await laisserFinir(); // fillVoices() travaille encore après l'installation : un son redemandé à tort arrivait après le contrôle
assert.deepEqual(downloading.downloads, [MISSING_IMAGE], 'les ressources déjà copiées ne sont pas retéléchargées');
networkDownload.resolve();
await networkDownload.promise;

function activateWorker(pathname, keys) {
  const listeners = new Map();
  const deleted = [];
  let claimed = false;
  const context = {
    self: {
      location: { origin: 'http://127.0.0.1:4173', pathname },
      addEventListener: (name, handler) => listeners.set(name, handler),
      clients: { claim: async () => { claimed = true; } },
    },
    caches: {
      keys: async () => keys,
      delete: async (name) => { deleted.push(name); return true; },
    },
  };
  vm.runInNewContext(sw, context, { filename: 'sw.js' });
  assert.equal(typeof listeners.get('activate'), 'function', 'le gestionnaire activate doit être enregistré');
  let activation;
  listeners.get('activate')({ waitUntil: (promise) => { activation = promise; } });
  return activation.then(() => {
    assert.equal(claimed, true, 'le service worker prend le contrôle après nettoyage');
    return { deleted };
  });
}

const mainKeys = [
  'kalimati-v11-09',
  'kalimati-v10-46',
  'kalimati-essai-v11-09',
  'kalimati-essai-v10-46',
  'kalimati-amazigh-voices-fr',
  'autre-cache',
];
const main = await activateWorker('/Kalimati/sw.js', mainKeys);
assert.deepEqual(main.deleted, ['kalimati-v10-46'], 'la version principale conserve le cache d’essai, les voix amazighes et les caches étrangers');

const trialKeys = [
  'kalimati-essai-v11-09',
  'kalimati-essai-v10-46',
  'kalimati-v11-09',
  'kalimati-v10-46',
  'kalimati-essai-amazigh-voices-fr',
  'autre-cache',
];
const trial = await activateWorker('/Kalimati/essai/sw.js', trialKeys);
assert.deepEqual(trial.deleted, ['kalimati-essai-v10-46'], 'la version d’essai ne supprime que son ancien cache');

function fetchWorker(pathname) {
  const listeners = [];
  const context = {
    self: {
      location: { origin: 'http://127.0.0.1:4173', pathname },
      onfetch: null,
      addEventListener(name, handler) {
        if (name === 'fetch' && typeof handler === 'function') listeners.push(handler);
      },
      removeEventListener(name, handler) {
        if (name !== 'fetch') return;
        const index = listeners.indexOf(handler);
        if (index >= 0) listeners.splice(index, 1);
      },
    },
    URL,
    Request: class {
      constructor(url) { this.url = url; this.method = 'GET'; this.headers = new Headers(); }
    },
  };
  vm.runInNewContext(sw, context, { filename: 'sw.js' });
  if (context.self.onfetch !== null) throw new Error('onfetch n’est pas pris en charge par ce test');
  return async (event) => {
    let intercepted = false;
    const pending = [];
    const observed = {
      ...event,
      respondWith(value) {
        intercepted = true;
        pending.push(Promise.resolve(value));
        event.respondWith?.(value);
      },
      waitUntil(value) {
        pending.push(Promise.resolve(value));
        event.waitUntil?.(value);
      },
    };
    for (const listener of [...listeners]) pending.push(Promise.resolve(listener(observed)));
    await Promise.allSettled(pending);
    return intercepted;
  };
}

async function intercepts(pathname, requestUrl) {
  return fetchWorker(pathname)({
    request: new Request(requestUrl),
    respondWith() {},
    waitUntil() {},
  });
}

const origin = 'http://127.0.0.1:4173';
assert.equal(await intercepts('/Kalimati/sw.js', `${origin}/Kalimati/essai/`), false, 'le worker principal ignore /essai/');
assert.equal(await intercepts('/Kalimati/sw.js', `${origin}/Kalimati/enfants/essai/cartes`), false, 'le worker principal ignore tout segment /essai/');
assert.equal(await intercepts('/Kalimati/sw.js', `${origin}/Kalimati/essai-copie/`), true, 'le worker principal conserve les chemins similaires');
assert.equal(await intercepts('/Kalimati/sw.js', `${origin}/Kalimati/`), true, 'le worker principal intercepte toujours la racine');
assert.equal(await intercepts('/Kalimati/essai/sw.js', `${origin}/Kalimati/essai/`), true, 'le worker d’essai intercepte son propre chemin');

assert.equal(await mainWorkerIgnoresTrial(sw), true,
  'le contrôle de publication exécute le vrai worker principal et vérifie son comportement fetch');

const guardedListener = `self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!/(^|\\/)essai(?:\\/|$)/.test(url.pathname)) event.respondWith(fetch(event.request));
});`;
const gateRegressions = [
  {
    name: 'commentaire seul',
    source: `const TRIAL = false;\n// if (!TRIAL && /(^|\\/)essai(?:\\/|$)/.test(url.pathname)) return;\nself.addEventListener('fetch', (event) => event.respondWith(fetch(event.request)));`,
  },
  {
    name: 'premier écouteur fetch non gardé',
    source: `const TRIAL = false;\nself.addEventListener('fetch', (event) => event.respondWith(fetch(event.request)));\n${guardedListener}`,
  },
  {
    name: 'gestionnaire onfetch non gardé',
    source: `const TRIAL = false;\n${guardedListener}\nself.onfetch = (event) => event.respondWith(fetch(event.request));`,
  },
  {
    name: 'transport différé dans waitUntil',
    source: `const TRIAL = false;\nself.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (/(^|\\/)essai(?:\\/|$)/.test(url.pathname)) {
    event.waitUntil(Promise.resolve().then(() => fetch(event.request)));
    return;
  }
  event.respondWith(fetch(event.request));
});`,
  },
  {
    name: 'branche gardée seulement hors navigateur',
    source: `const TRIAL = false;\nself.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (typeof navigator === 'undefined' && typeof clients === 'undefined' && /(^|\\/)essai(?:\\/|$)/.test(url.pathname)) return;
  event.respondWith(fetch(event.request));
});`,
  },
  {
    name: 'chemin essai non listé',
    source: `const TRIAL = false;
const ignored = new Set(['/Kalimati/essai/', '/Kalimati/essai', '/Kalimati/essai/app.js', '/Kalimati/enfants/essai/cartes']);
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (ignored.has(url.pathname)) return;
  event.respondWith(fetch(event.request));
});`,
  },
  {
    name: 'interception des navigations essai',
    source: `const TRIAL = false;\nself.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (/(^|\\/)essai(?:\\/|$)/.test(url.pathname) && event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request));
});`,
  },
  {
    name: 'interception à la deuxième requête',
    source: `const TRIAL = false;
const seen = new Set();
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (/(^|\\/)essai(?:\\/|$)/.test(url.pathname) && !seen.has(url.pathname)) {
    seen.add(url.pathname);
    return;
  }
  event.respondWith(fetch(event.request));
});`,
  },
  {
    name: 'TRIAL forcé à true',
    source: `const TRIAL = true;\n${guardedListener}`,
  },
];
// Témoin : le même écouteur, sans défaut, est accepté. Sinon tous les refus ci-dessous pourraient venir d'une panne du contrôle.
assert.equal(await mainWorkerIgnoresTrial(`const TRIAL = false;\n${guardedListener}`), true, 'le contrôle G0 accepte un worker correct');
const acceptedRegressions = [];
for (const regression of gateRegressions) {
  const accepted = await mainWorkerIgnoresTrial(regression.source);
  console.log(`${accepted ? 'ACCEPTÉ À TORT' : 'REFUSÉ'} G0 — ${regression.name}`);
  if (accepted) acceptedRegressions.push(regression.name);
}
assert.deepEqual(acceptedRegressions, [], `le contrôle G0 accepte encore : ${acceptedRegressions.join(', ')}`);

// Règle de publication de la racine (02/12/2026) : une nouvelle racine de main exige la garde G0.
assert.equal(publicationDecision({ identical: true, guarded: null, requireMainGuard: false }).ok, true,
  'racine identique : publication permise');
assert.equal(publicationDecision({ identical: true, guarded: false, requireMainGuard: true }).ok, false,
  'racine identique mais G0 exigé et non prouvé : bloqué');
assert.equal(publicationDecision({ identical: false, guarded: true, requireMainGuard: false }).ok, true,
  'nouvelle racine avec garde G0 prouvée : publication permise');
assert.equal(publicationDecision({ identical: false, guarded: false, requireMainGuard: false }).ok, false,
  'nouvelle racine sans garde G0 : bloqué');
assert.equal(publicationDecision({ identical: false, guarded: null, requireMainGuard: false }).ok, false,
  'nouvelle racine sans contrôle G0 : bloqué');
for (const regression of gateRegressions) {
  const guarded = await mainWorkerIgnoresTrial(regression.source);
  assert.equal(publicationDecision({ identical: false, guarded, requireMainGuard: false }).ok, false,
    `nouvelle racine avec worker fautif (${regression.name}) : bloqué`);
}

console.log('test-cache-scope : OK');
