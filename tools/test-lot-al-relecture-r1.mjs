#!/usr/bin/env node
// Lot AL, relecture R1 — données de la famille, sauvegarde, partage, hors ligne. Node pur : petits faux objets, aucune dépendance.
// Chaque contrôle porte le numéro du défaut trouvé à la relecture, ou la promesse vérifiée.
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
let count = 0;
async function check(name, fn) { await fn(); count += 1; console.log(`✅ ${name}`); }

// ---------- 1. sw.js : une armoire de copies par version, un faux réseau, une fausse horloge ----------
const SITE = 'https://app.test';
const SW = source('sw.js');
const VERSION = /const CACHE_VERSION = '([^']+)'/.exec(SW)[1];
const OWN = `kalimati-${VERSION}`;
const OLD = 'kalimati-v11-05';
// `net(url)` rend une Response, ou échoue. 3 s d'attente dans sw.js = 30 ms réelles.
function worker({ net, caches: contents = {} }) {
  const handlers = {};
  const asked = [];
  const clock = { now: 1000 };
  const stores = new Map(Object.entries(contents).map(([name, files]) => [name, new Map(Object.entries(files))]));
  const short = (key) => { const url = new URL(typeof key === 'string' ? key : key.url, `${SITE}/`); url.hash = ''; return url.href.slice(SITE.length); };
  const load = async (request) => { const url = short(request); asked.push(url); return net(url); };
  const open = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const files = stores.get(name);
    const cache = {
      match: async (key) => (files.has(short(key)) ? new Response(files.get(short(key))) : undefined),
      put: async (key, response) => { files.set(short(key), Buffer.from(await response.arrayBuffer())); },
      keys: async () => [...files.keys()].map((url) => ({ url: `${SITE}${url}` })),
      add: async (key) => cache.addAll([key]),
      addAll: async (keys) => { // tout ou rien, comme le téléphone
        const got = await Promise.all(keys.map(async (key) => { const response = await load(key); if (!response.ok) throw new TypeError(`absent : ${short(key)}`); return [key, response]; }));
        for (const [key, response] of got) await cache.put(key, response);
      },
    };
    return cache;
  };
  const context = {
    URL, Response, Headers, Promise, console, crypto: webcrypto, Uint8Array,
    Request: class { constructor(url) { this.url = new URL(url, `${SITE}/`).href; } },
    self: { location: new URL(`${SITE}/sw.js`), navigator: { onLine: true }, addEventListener: (type, handler) => { handlers[type] = handler; }, clients: { claim: async () => {} }, skipWaiting() {} },
    caches: {
      open: async (name) => open(name),
      has: async (name) => stores.has(name),
      keys: async () => [...stores.keys()],
      delete: async (name) => stores.delete(name),
      match: async (key) => { for (const files of stores.values()) if (files.has(short(key))) return new Response(files.get(short(key))); return undefined; },
    },
    fetch: load,
    setTimeout: (fn, ms) => setTimeout(() => { clock.now += ms; fn(); }, 30),
    Date: class { static now() { return clock.now; } },
  };
  vm.runInNewContext(SW, context, { filename: 'sw.js' });
  const run = async (type) => { const works = []; handlers[type]({ waitUntil: (work) => works.push(work) }); return Promise.all(works); };
  const ask = async (url, mode = 'cors') => {
    let answer;
    handlers.fetch({ request: { url: `${SITE}${url}`, method: 'GET', mode, headers: new Headers() }, respondWith: (value) => { answer = value; }, waitUntil: (work) => { work?.catch?.(() => {}); } });
    return answer;
  };
  return { run, ask, stores, asked, clock };
}
const file = (rel) => { const full = path.join(ROOT, decodeURIComponent(new URL(rel, `${SITE}/`).pathname)); return full.endsWith(path.sep) ? path.join(full, 'index.html') : full; };
const site = (url) => { const full = file(url); return fs.existsSync(full) ? new Response(fs.readFileSync(full)) : new Response('', { status: 404 }); };
const listed = [...new Set(vm.runInNewContext(`${/const FILES = \[[\s\S]*?\n\];/.exec(SW)[0].replace('const FILES =', 'globalThis.out =')} globalThis.out`))].map((one) => new URL(one, `${SITE}/`).href.slice(SITE.length));

await check('Installation — un seul fichier manquant : elle échoue, et la version d’avant reste entière', async () => {
  const before = { '/': 'ancienne page', '/app.js': 'ancien app' };
  const gone = listed.find((url) => /modules\/restauration\.js$/.test(url));
  assert.ok(gone, 'restauration.js est dans la liste');
  const sw = worker({ net: async (url) => (url === gone ? new Response('', { status: 404 }) : site(url)), caches: { [OLD]: before } });
  await assert.rejects(sw.run('install'), /absent/);
  assert.deepEqual([...sw.stores.get(OLD).entries()], Object.entries(before), 'l’ancienne copie n’a pas bougé');
});

await check('R1-02 — les voix françaises déjà gardées servent encore après la mise à jour, sans être redemandées', async () => {
  const index = JSON.parse(source('voix/index.json'));
  const [first, second] = Object.keys(index.hf);
  const sound = (id) => fs.readFileSync(path.join(ROOT, 'voix/fr', `${id}.mp3`));
  assert.equal(createHash('sha256').update(sound(first)).digest('hex').slice(0, 8), index.hf[first]);
  // En 11.06, l'adresse d'un son français ne portait pas son empreinte. Le deuxième est un ancien son, refait depuis.
  const kept = { [`/voix/fr/${first}.mp3`]: sound(first), [`/voix/fr/${second}.mp3`]: Buffer.from('ancien son') };
  const sw = worker({ net: async (url) => { if (/[?]h=/.test(url)) throw new TypeError('réseau coupé'); return site(url); }, caches: { [OLD]: kept } });
  await sw.run('install');
  const own = sw.stores.get(OWN);
  assert.deepEqual(own.get(`/voix/fr/${first}.mp3?h=${index.hf[first]}`), sound(first), 'le même son est repris sous sa nouvelle adresse');
  assert.equal(own.has(`/voix/fr/${second}.mp3?h=${index.hf[second]}`), false, 'un ancien son différent n’est jamais repris');
  await sw.run('activate');
  assert.deepEqual([...sw.stores.keys()], [OWN]);
});

await check('R1-01 — mise à jour sur un réseau lent : un fichier long arrive entier, jamais remplacé par celui d’une autre version', async () => {
  const slow = (text, ms) => new Response(new ReadableStream({ async start(c) { c.enqueue(new TextEncoder().encode(text.slice(0, 5))); await pause(ms); c.enqueue(new TextEncoder().encode(text.slice(5))); c.close(); } }));
  const page = '<meta name="kalimati-version" content="v99.01">nouvelle page';
  const sw = worker({ net: async (url) => (url === '/' ? new Response(page) : slow(`nouveau ${url}`, 200)), caches: { [OWN]: { '/': 'ancienne', '/app.js': 'ancien app', '/modules/a.js': 'ancien a' } } });
  assert.match(await (await sw.ask('/', 'navigate')).text(), /nouvelle page/);
  assert.equal(await (await sw.ask('/app.js')).text(), 'nouveau /app.js');
  const start = sw.clock.now;
  const next = await sw.ask('/modules/a.js');
  assert.equal(sw.clock.now, start, 'le réseau est déjà connu comme lent : pas 3 s de plus par fichier');
  assert.equal(await next.text(), 'nouveau /modules/a.js');
  await pause(250);
  assert.equal(String(sw.stores.get(OWN).get('/app.js')), 'ancien app', 'la copie hors ligne reste d’une seule version');
});

// ---------- 2. Ce qu'une famille en 11.06 a déjà écrit ----------
// Paquets fabriqués par le vrai code de 11.06, avec des clés d'essai.
const PHOTO_1106 = { __k: 'kalimati-idb-enc-v1', _enc: true, cipher: 'AES-256-GCM', kdf: 'HKDF-SHA256', salt: '7yoRnMjdeN3enJhbiPhQVg==', iv: '4YqtZ+2ZcvtvmL7H', ciphertext: 'pDzyNKevgWs8r1P0cdaIgQTlsnWDe7eEK/fq', type: 'image/png' };
const ENC_1106 = '{"kalimatiEncrypted":true,"cipher":"AES-256-GCM","kdf":"PBKDF2-SHA256-100K","version":"v11.06","createdAt":"2026-12-23T11:01:14.608Z","salt":"UYLQc5sqTOutDVXG8nDlfA==","iv":"phIKasufGhnn+JiW","ciphertext":"nGEwHhL5qYBwaYVIGfbgS6slEUdkGv95x9yhi11HFl2tWnuQ7I0PMTdOb1Je3HPaB4NIyb3dzSqf/EQfJc2zvhczarY9GNb/V/GbJ0HeuiXFRWaV6lIfgI9Cn04PyhalKGuybyccL9Lr36sooLlaozx6YDQ+gqFQlVxqe8sHLi+uD6/DJgG/QBH4cUfG3pNr1Jrwbe9dMbyXynbq5mfBmhP7jD/ZwK/13ipDkTLp"}';

await check('Famille en 11.06 — une photo chiffrée dans le téléphone et un ancien fichier .kalimati.enc s’ouvrent encore', async () => {
  const { decryptBlob } = await import('../modules/idb-crypto.js');
  const photo = await decryptBlob(PHOTO_1106, 'KALI-SYNC-TEST-TEST-TEST', 'cards');
  assert.equal(await photo.text(), 'photo 11.06');
  assert.equal(photo.type, 'image/png');
  const { lireSauvegarde } = await import('../modules/restauration.js');
  await assert.rejects(lireSauvegarde(new File([ENC_1106], 'x'), 'mauvaise-cle'), (error) => error.needsPassphrase === true);
  const backup = await lireSauvegarde(new File([ENC_1106], 'x'), 'ABCD-EFGH-IJKL-MNOP-QRST');
  assert.equal(backup.settings.profile.name, 'Test');
  assert.deepEqual(backup.trials.map((trial) => trial.id), ['t1']);
});

await check('R1-03 — un bilan supprimé, puis remis par une sauvegarde, reste après la synchro, ici et sur l’autre téléphone', async () => {
  const { fusionnerAtec } = await import('../modules/sync-fusion.js');
  const [un, deux] = [{ id: 'un', ts: 1, total: 60 }, { id: 'deux', ts: 2, total: 50 }];
  const ids = (liste) => liste.map((bilan) => bilan.id);
  const trace = { 'atec:un': 5 };
  assert.deepEqual(ids(fusionnerAtec([deux], [un, deux], { miennes: trace })), ['deux'], 'supprimé ici : l’autre téléphone ne le ramène pas');
  assert.deepEqual(ids(fusionnerAtec([un, deux], [deux], { leurs: trace })), ['deux'], 'supprimé là-bas : il part d’ici');
  const oubliees = new Set();
  assert.deepEqual(ids(fusionnerAtec([un, deux], [deux], { miennes: trace, leurs: trace, oubliees })), ['un', 'deux'], 'supprimé, puis remis ici');
  assert.deepEqual([...oubliees], ['atec:un'], 'sa suppression ne vaut plus et ne repart pas');
  // L'autre téléphone avait envoyé la même suppression ; il reçoit le bilan remis, sans suppression.
  const autre = new Set();
  assert.deepEqual(ids(fusionnerAtec([deux], [un, deux], { miennes: trace, suivi: true, tracesEnvoyees: trace, oubliees: autre })), ['un', 'deux']);
  assert.deepEqual([...autre], ['atec:un']);
});

await check('R1-06 — une ancienne photo renvoyée par un téléphone en 11.06 ne remplace pas celle choisie ici depuis', async () => {
  const { photoDejaPartie, photosParties } = await import('../modules/sync-fusion.js');
  const [ancienne, nouvelle] = [{ key: 'person:child', data: 'data:image/png;base64,AAAA' }, { key: 'person:child', data: 'data:image/png;base64,BBBB' }];
  let parties = photosParties(undefined, [ancienne]);
  assert.equal(photoDejaPartie(parties, ancienne), true, 'partie d’ici : si elle revient d’une 11.06, elle est ignorée');
  assert.equal(photoDejaPartie(parties, nouvelle), false, 'une photo jamais vue ici est acceptée');
  assert.equal(photoDejaPartie(undefined, ancienne), false, 'premier échange : rien n’est écarté');
  for (let i = 0; i < 9; i += 1) parties = photosParties(parties, [{ key: 'person:child', data: `data:image/png;base64,${i}` }]);
  assert.equal(parties['person:child'].length, 5, 'la mémoire reste courte');
  assert.equal(JSON.stringify(parties).includes('base64'), false, 'des empreintes seulement, jamais l’image');
  assert.match(source('modules/cloud-sync.js'), /filter\(\(v\) => remote\.suite \|\| !photoDejaPartie\(base\?\.photos, v\)\)/);
});

await check('R1-04, R1-05 — en arabe et en darija, la ligne d’une séance finie et le choix de l’écriture amazighe n’ont plus de français', async () => {
  const { loadArabicTexts, toArabic } = await import('../modules/texte-arabe.js');
  const { AMAZIGH_SCRIPTS } = await import('../modules/languages.js');
  assert.equal(await loadArabicTexts(), true);
  const view = source('modules/measure-session-view.js');
  assert.match(view, /sessionLine\(session\), ' · ',/, 'la ligne est en deux morceaux, traduits chacun à part');
  for (const lang of ['ar', 'dr']) for (const n of ['3', '٣']) {
    for (const text of ['Départ · Repas · Maison · 10 min prévues', `${n} min réelles · ${n} enfant · ${n} modèle · ${n} mots différents enfant`]) assert.doesNotMatch(toArabic(text, lang), /[a-zà-ÿ]/i, `${lang} : ${text}`);
  }
  for (const lang of ['ar', 'dr']) for (const { label } of AMAZIGH_SCRIPTS) assert.doesNotMatch(toArabic(label, lang), /[a-zà-ÿ]/i, `${lang} : ${label}`);
});

console.log(`Relecture R1 : ${count} contrôles.`);
