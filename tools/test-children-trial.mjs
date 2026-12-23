import assert from 'node:assert/strict';

globalThis.location = { pathname: '/Kalimati/essai/' };
const mem = new Map();
globalThis.localStorage = {
  getItem: (key) => mem.get(key) ?? null,
  setItem: (key, value) => mem.set(key, String(value)),
  removeItem: (key) => mem.delete(key),
  key: (index) => [...mem.keys()][index] ?? null, // comme un vrai téléphone : l'effacement d'un enfant fait le tour des clés
  get length() { return mem.size; },
};
await import('../modules/storage.js');
const profiles = await import('../modules/child-profiles.js');

assert.equal(profiles.activeDbName(), 'essai-kalimati');
const id = profiles.addChild('Profil test', '○', 1800000000000);
assert.equal(profiles.dbNameFor(id), `essai-kalimati-child-${id}`);

globalThis.indexedDB = {
  databases: async () => [
    { name: 'kalimati-child-c1111' },
    { name: `essai-kalimati-child-${id}` },
    { name: 'essai-kalimati-child-c2222' },
    { name: 'autre-kalimati-child-c3333' },
  ],
};
const recovered = await profiles.recoverChildren();
assert.deepEqual(recovered.map((child) => child.id).sort(), ['c2222', id, 'main'].sort());

// Une base que le téléphone refuse d'effacer : l'enfant reste dans la liste, rien n'est annoncé effacé (A02-28).
globalThis.indexedDB.deleteDatabase = () => ({ set onerror(fn) { fn(); }, set onsuccess(fn) { /* jamais */ }, set onblocked(fn) { /* jamais */ } });
profiles.setActiveChild('main');
assert.equal(await profiles.removeChild(id), false);
assert.ok(profiles.listChildren().some((child) => child.id === id), 'effacement refusé : l’enfant reste dans la liste');

const deleted = [];
const deletedCaches = [];
globalThis.caches = {
  keys: async () => [
    `kalimati-essai-amazigh-voices-parent-fr:${id}`,
    `kalimati-amazigh-voices-parent-fr:${id}`,
    'autre-cache',
  ],
  delete: async (name) => { deletedCaches.push(name); return true; },
};
globalThis.indexedDB.deleteDatabase = (name) => {
  deleted.push(name);
  return { set onsuccess(fn) { fn(); }, set onerror(fn) { /* jamais */ }, set onblocked(fn) { /* jamais */ } };
};
// Étoiles : celles de cet enfant dans l'essai partent ; celles du vrai site et des autres enfants restent.
mem.set(`essai-kalimati-rewards-v1:${id}`, '3');
mem.set(`kalimati-rewards-v1:${id}`, '7');
mem.set('essai-kalimati-rewards-v1:c2222', '5');
assert.equal(await profiles.removeChild(id), true);
assert.equal(profiles.listChildren().some((child) => child.id === id), false, 'l’enfant effacé sort de la liste');
assert.equal(mem.has(`essai-kalimati-rewards-v1:${id}`), false, 'ses étoiles partent avec lui');
assert.equal(mem.get(`kalimati-rewards-v1:${id}`), '7', 'le vrai site n’est jamais touché par l’essai');
assert.equal(mem.get('essai-kalimati-rewards-v1:c2222'), '5', 'les étoiles des autres enfants restent');
assert.deepEqual(deleted, [`essai-kalimati-child-${id}`]);
assert.deepEqual(deletedCaches, [`kalimati-essai-amazigh-voices-parent-fr:${id}`]);
console.log('test-children-trial : OK');
