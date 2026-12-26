// Contrôles v10.17 : la mise à jour du service worker ne recharge plus la page.
// Sur iPhone, un rechargement automatique pendant l'utilisation laissait IndexedDB
// endormie (écran vide) et pouvait se répéter.
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readSource } from './app-source.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readSource(rel); // v10.42 : « app.js » = app.js + ses modules découpés
const has = (rel, pattern, message) => assert.match(read(rel), pattern, message);
const lacks = (rel, pattern, message) => assert.doesNotMatch(read(rel), pattern, message);

// 1. Le service worker attend son tour : aucun skipWaiting à l'installation.
// Lecture T08 : une seule prise de main dans tout le fichier, celle du message. Avant, seule l'écriture « await self.skipWaiting() » était refusée :
// la même ligne sans « await » serait passée.
const swSource = read('sw.js').split('\n').map((line) => line.replace(/(^|\s)\/\/.*$/, '')).join('\n');
assert.equal((swSource.match(/skipWaiting/g) || []).length, 1, 'sw.js ne doit plus prendre la main pendant l’utilisation : un seul appel, à la demande');
has('sw.js', /SKIP_WAITING/, 'sw.js doit accepter l’actualisation manuelle (SKIP_WAITING)');
has('sw.js', /'\.\/modules\/app-update\.js'/, 'app-update.js doit être précaché');

// 2. Aucune activation ni aucun rechargement pendant que l'enfant utilise l'appli.
lacks('app.js', /pending && !reloaded[\s\S]{0,120}location\.reload\(\)/, 'app.js ne doit plus se recharger au changement de visibilité');
has('app.js', /startAppUpdateWatch\(\)/, 'app.js doit démarrer la surveillance de mise à jour');
has('modules/app-update.js', /export function startAppUpdateWatch/, 'app-update.js doit exporter startAppUpdateWatch');
has('modules/app-update.js', /export function updateBox/, 'app-update.js doit exporter updateBox');
has('modules/app-update.js', /register\(['"]\.\/sw\.js['"]\s*,\s*\{\s*updateViaCache:\s*['"]none['"]\s*,\s*scope:\s*['"]\.\/['"]\s*,?\s*\}/, 'portée explicite du service worker');
has('modules/dashboard.js', /updateBox\(\)/, 'Progrès doit proposer le bloc de mise à jour');
has('modules/app-update.js', /Mise à jour de l’application/, 'le titre du bloc de mise à jour doit exister');
lacks('modules/app-update.js', /Actualiser maintenant|set(?:Timeout|Interval)\s*\(/, 'aucune activation immédiate ni relance de secours');

for (const name of ['Element', 'DocumentFragment', 'Document']) globalThis[name] = class {};
globalThis.Node = class {};

function updateHarness({ controleur = false } = {}) {
  let visibility = 'visible';
  let reloads = 0;
  const messages = [];
  const documentListeners = new Map();
  const workerListeners = new Map();
  const waiting = { postMessage: (message) => messages.push(message) };
  const registration = { waiting, update: async () => {} };
  globalThis.document = {
    get visibilityState() { return visibility; },
    addEventListener: (type, listener) => documentListeners.set(type, listener),
  };
  globalThis.location = { reload: () => { reloads += 1; } };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      serviceWorker: {
        controller: controleur ? {} : null,
        register: async () => registration,
        addEventListener: (type, listener) => workerListeners.set(type, listener),
      },
    },
  });
  return {
    registration,
    messages,
    reloads: () => reloads,
    setVisibility: (value) => { visibility = value; },
    fireDocument: () => documentListeners.get('visibilitychange')?.(),
    fireController: () => workerListeners.get('controllerchange')?.(),
  };
}

async function startHarness(options) {
  const harness = updateHarness(options);
  const { startAppUpdateWatch } = await import(`${pathToFileURL(path.join(ROOT, 'modules/app-update.js')).href}?test=${Date.now()}-${Math.random()}`);
  startAppUpdateWatch();
  await new Promise((resolve) => { setImmediate(resolve); }); // l'inscription (promesse) est terminée, quel que soit le nombre d'étapes
  return harness;
}

{
  const app = await startHarness();
  app.fireDocument();
  assert.equal(app.messages.length, 0, 'visible : aucune activation du worker en attente');
  assert.equal(app.reloads(), 0, 'visible : aucun rechargement');
  app.setVisibility('hidden');
  app.fireDocument();
  assert.deepEqual(app.messages, [{ type: 'SKIP_WAITING' }], 'arrière-plan : le worker en attente est activé');
  app.fireController();
  assert.equal(app.reloads(), 1, 'arrière-plan : la nouvelle version est appliquée');
}

{
  const app = await startHarness();
  app.setVisibility('hidden');
  app.fireDocument();
  app.setVisibility('visible');
  app.fireController();
  assert.equal(app.reloads(), 0, 'un controllerchange visible doit différer le rechargement');
  app.setVisibility('hidden');
  app.fireDocument();
  assert.equal(app.reloads(), 1, 'le rechargement différé a lieu au prochain passage en arrière-plan');
}

// Une autre fenêtre, ou le navigateur, a changé la version pendant l'usage : la page le sait, et se recharge au prochain passage en arrière-plan.
{
  const app = await startHarness({ controleur: true }); app.registration.waiting = null;
  app.fireController(); assert.equal(app.reloads(), 0, 'jamais pendant l’usage');
  app.setVisibility('hidden'); app.fireDocument(); assert.equal(app.reloads(), 1);
  const premiere = await startHarness(); premiere.registration.waiting = null; // première installation : la page n'avait pas de service worker, rien ne change pour elle
  premiere.fireController(); premiere.setVisibility('hidden'); premiere.fireDocument(); assert.equal(premiere.reloads(), 0);
}

// 2 bis. Version légère (11.13) : revenir dans l'application ne redemande pas sw.js à chaque fois. Le navigateur le relit déjà à l'ouverture ;
// une application laissée ouverte regarde une fois par heure. Une recherche ratée (pas de réseau) est refaite au retour suivant.
{
  const vraie = Date.now; let heure = vraie(); Date.now = () => heure;
  try {
    const app = await startHarness(); app.registration.waiting = null;
    let recherches = 0; let echec = false;
    app.registration.update = async () => { recherches += 1; if (echec) throw new TypeError('pas de réseau'); };
    const revenir = async () => { app.fireDocument(); await new Promise((resolve) => { setImmediate(resolve); }); };
    for (let i = 0; i < 20; i += 1) { heure += 60000; await revenir(); }
    assert.equal(recherches, 0, 'vingt retours en vingt minutes : aucune demande');
    heure += 41 * 60000; await revenir(); await revenir();
    assert.equal(recherches, 1, 'une heure après : une recherche, une seule');
    echec = true; heure += 61 * 60000; await revenir(); await revenir();
    assert.equal(recherches, 3, 'une recherche ratée est refaite au retour suivant');
  } finally { Date.now = vraie; }
}

// 3. Le réseau ne peut plus bloquer indéfiniment une ouverture.
// Lecture T08 : le vrai sw.js tourne avec un réseau muet et aucune copie gardée. Avant, seul le mot « Gateway Timeout » était cherché.
{
  const handlers = {};
  let taken = 0;
  const attentes = [];
  const context = {
    URL, Response, Headers, Request, Promise, console, Date,
    self: {
      location: new URL('https://app.test/sw.js'), navigator: { onLine: true }, skipWaiting: () => { taken += 1; },
      addEventListener: (type, handler) => { handlers[type] = handler; },
    },
    caches: { open: async () => ({ match: async () => undefined, put: async () => {}, keys: async () => [] }), has: async () => false, match: async () => undefined },
    fetch: () => new Promise(() => {}),
    setTimeout: (fn, ms) => { attentes.push(ms); return setTimeout(fn, 5); }, // l'attente voulue est notée, puis raccourcie
  };
  vm.runInNewContext(read('sw.js'), context, { filename: 'sw.js' });
  for (const [url, mode] of [['https://app.test/', 'navigate'], ['https://app.test/app.js', 'cors']]) {
    attentes.length = 0;
    let answer;
    handlers.fetch({ request: { url, method: 'GET', mode, headers: new Headers() }, respondWith: (value) => { answer = value; }, waitUntil: () => {} });
    const response = await Promise.race([answer, new Promise((resolve) => { setTimeout(() => resolve(null), 3000); })]);
    assert.ok(response, `le service worker doit couper une requête qui ne répond jamais (${url})`);
    assert.equal(response.status, 504);
    assert.ok(attentes.reduce((somme, ms) => somme + ms, 0) <= 10000, `réponse en dix secondes au plus (${attentes.join(' + ')} ms)`);
  }
  // La nouvelle version prend la main seulement sur le message de l'application.
  handlers.message({ data: { type: 'AUTRE' } });
  handlers.message({ data: null });
  assert.equal(taken, 0, 'un autre message ne change rien');
  handlers.message({ data: { type: 'SKIP_WAITING' } });
  assert.equal(taken, 1, 'SKIP_WAITING active la nouvelle version');
}

console.log('Mise à jour en arrière-plan uniquement (L1-08) : contrôles passés.');
