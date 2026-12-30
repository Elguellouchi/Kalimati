// test-lot-al-a05.mjs — Lot AL, groupe A05 : comptes des professionnels, dossiers partagés, invitations, console.
// Sans navigateur ni réseau : une petite base en mémoire, un petit écran, un faux serveur qui suit le contrat du SQL.
// Usage : node tools/test-lot-al-a05.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const ok = (text) => console.log(`✅ ${text}`);
const wait = (ms = 5) => new Promise((r) => { setTimeout(r, ms); });
const quota = () => Object.assign(new Error('quota'), { name: 'QuotaExceededError' });

// ---------- Petite base en mémoire (même contrat qu'IndexedDB pour db.js) ----------
const stores = new Map();
const table = (name) => { if (!stores.has(name)) stores.set(name, new Map()); return stores.get(name); };
const faults = { read: null, write: null }; // (table, clé) => vrai : cet accès échoue
globalThis.IDBRequest = class { constructor(result) { this.result = result; } };
const copy = (value) => (value === undefined ? undefined : structuredClone(value));
let turn = Promise.resolve(); // une transaction à la fois, comme IndexedDB sur une même table
function transaction() {
  const tr = { error: null };
  const undo = [];
  const waiting = [];
  let started = false;
  let dead = false;
  let open = 0;
  let release;
  const previous = turn;
  turn = new Promise((resolve) => { release = resolve; });
  const finish = () => { if (open || dead || !started) return; dead = true; tr.oncomplete?.(); release(); };
  tr.abort = () => { if (dead) return; dead = true; undo.reverse().forEach((back) => back()); setTimeout(() => { tr.onabort?.(); release(); }, 0); };
  const ask = (work) => {
    const req = new IDBRequest();
    open += 1;
    const go = () => {
      if (dead) return;
      req.result = work();
      setTimeout(() => { if (dead) return; req.onsuccess?.(); open -= 1; setTimeout(finish, 0); }, 0);
    };
    if (started) go(); else waiting.push(go);
    return req;
  };
  tr.objectStore = (name) => {
    const map = table(name);
    const write = (key, change) => ask(() => {
      if (faults.write?.(name, key)) { tr.error = quota(); tr.abort(); return undefined; }
      const before = map.has(key) ? [map.get(key)] : null;
      undo.push(() => { if (before) map.set(key, before[0]); else map.delete(key); });
      change();
      return key;
    });
    return {
      get: (key) => { if (faults.read?.(name, key)) throw new Error('lecture ratée'); return ask(() => copy(map.get(key))); },
      getAll: () => { if (faults.read?.(name, '*')) throw new Error('lecture ratée'); return ask(() => [...map.values()].map(copy)); },
      put: (value, key) => { const id = key ?? value.code ?? value.id; return write(id, () => map.set(id, copy(value))); },
      delete: (key) => write(key, () => map.delete(key)),
    };
  };
  void previous.then(() => { started = true; waiting.forEach((go) => go()); setTimeout(finish, 0); });
  return tr;
}
globalThis.indexedDB = {
  open: () => {
    const request = { result: { transaction, close() {} } };
    setTimeout(() => request.onsuccess?.(), 0);
    return request;
  },
};

// ---------- Petit écran : assez pour h(), les boutons et les textes ----------
class FakeNode {
  constructor(tag = '#text', text = '') { this.tag = tag; this.kids = []; this.text = text; this.attrs = {}; this.style = {}; this.dataset = {}; this.parent = null; this.listeners = {}; this.value = ''; }
  setAttribute(k, v) { this.attrs[k] = v; if (['hidden', 'disabled', 'checked'].includes(k)) this[k] = true; else if (k === 'value' || k === 'href') this[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  append(...nodes) { for (const n of nodes) { const node = n instanceof FakeNode ? n : new FakeNode('#text', String(n)); node.parent = this; this.kids.push(node); } }
  replaceChildren(...nodes) { this.kids.forEach((k) => { k.parent = null; }); this.kids = []; this.append(...nodes.filter((n) => n !== null && n !== undefined && n !== false)); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); this.parent = null; }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n === screen; }
  get lastElementChild() { return this.kids.filter((k) => k.tag !== '#text').at(-1) || null; }
  get textContent() { return this.tag === '#text' ? this.text : this.kids.map((k) => k.textContent).join(''); }
  set textContent(v) { this.replaceChildren(String(v)); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener() {}
  all(test, out = []) { if (test(this)) out.push(this); this.kids.forEach((k) => k.all(test, out)); return out; }
  querySelector(sel) { const m = /^\[data-tri="(\w+)"\]$/.exec(sel); return m ? this.all((n) => n.attrs['data-tri'] === m[1])[0] || null : null; }
  focus() { FakeNode.active = this; }
  select() {}
  click() { return this.onclick?.({ target: this }); }
}
const screen = new FakeNode('main');
globalThis.Node = FakeNode;
const windowListeners = {};
globalThis.window = globalThis;
globalThis.addEventListener = (type, fn) => { (windowListeners[type] ||= []).push(fn); };
globalThis.removeEventListener = (type, fn) => { windowListeners[type] = (windowListeners[type] || []).filter((f) => f !== fn); };
globalThis.dispatchEvent = (event) => { (windowListeners[event.type] || []).slice().forEach((fn) => fn(event)); return true; };
const emptySvg = { querySelector: () => null, documentElement: null };
globalThis.DOMParser = class { parseFromString() { return emptySvg; } };
globalThis.document = {
  createElement: (tag) => new FakeNode(tag), createTextNode: (t) => new FakeNode('#text', t), createDocumentFragment: () => new FakeNode('#fragment'),
  documentElement: { lang: 'fr', dir: 'ltr', dataset: {}, classList: { contains: () => false } }, addEventListener() {}, removeEventListener() {},
  body: Object.assign(new FakeNode('body'), { classList: { contains: () => false } }), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
};
globalThis.location = new URL('https://app.kalimati.test/');
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
let clipboardWorks = false;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true, userAgent: '', platform: '', clipboard: { writeText: async () => { if (!clipboardWorks) throw new Error('refus'); } } } });
const buttons = (root, text) => root.all((n) => n.tag === 'button' && n.textContent.includes(text));
const press = async (root, text, ms = 40) => { const [b] = buttons(root, text); assert.ok(b, `bouton « ${text} » absent`); void b.click(); await wait(ms); };

const db = await import('../db.js');
await import('../modules/storage.js');
const policy = await import('../modules/network-policy.js');
const auth = await import('../modules/pro-auth.js');
const pro = await import('../modules/pro-backend.js');
const { dayKey } = await import('../modules/util.js');
await policy.setTeamMode(true);

// ---------- Faux serveur : contrat des fonctions du dossier supabase/ ----------
const J = dayKey();
const veille = dayKey(new Date(Date.now() - 86400000));
const fiche = (code, day, extra = {}) => ({ kind: 'kalimati-followup', v: 1, code, day, totals: { trials: 10, scored: 10, plus: 5 }, autonomy: 50, goals: [], days: [], intervenants: [], environments: [], prompts: { verbal: 1, gestuel: 2 }, routines: {}, abc: {}, ortho: {}, atec: null, ...extra });
const resume = { v: 1 };
const dossier = (id, code, extra = {}) => ({ id, patient_code: code, alias_label: '', status: 'active', created_at: '2026-12-01T10:00:00Z', ...extra });
let srv;
function serveur(state = {}) {
  srv = { calls: [], children: [], cards: [], refuseBrief: false, refuseDays: [], refresh: 200, account: 'active', fail: {}, delay: 0, ...state };
  return srv;
}
const names = () => srv.calls.map((c) => c.name);
const reply = (status, body) => new Response(status === 204 ? null : JSON.stringify(body), { status });
globalThis.fetch = async (url, options = {}) => {
  const u = String(url);
  const body = options.body ? JSON.parse(options.body) : null;
  const name = u.includes('/rpc/') ? u.split('/rpc/')[1] : u.replace(/^.*\/auth\/v1\//, 'auth:');
  srv.calls.push({ name, body, url: u, signal: Boolean(options.signal) });
  if (srv.delay) await wait(srv.delay);
  if (srv.fail[name] === 'network') throw new TypeError('Failed to fetch');
  if (srv.fail[name]) return reply(...srv.fail[name]);
  if (name.startsWith('auth:logout')) return srv.silentLogout ? new Promise(() => {}) : reply(204);
  if (name.includes('refresh_token')) return srv.refresh === 200 ? reply(200, { access_token: 'neuf', refresh_token: 'R2', expires_in: 3600, user: { id: 'u' } }) : reply(srv.refresh, { error_code: 'refresh_token_not_found' });
  if (name.includes('grant_type=password')) return reply(200, { access_token: 'A', refresh_token: 'R', expires_in: srv.expires ?? 3600, user: { id: 'u', email: 'x@y.z' } });
  if (name === 'kalimati_pro_children_list') return reply(200, srv.children);
  if (name === 'kalimati_pro_followup_list') return reply(200, srv.cards);
  if (name === 'kalimati_pro_me') return reply(200, [{ role: 'orthophoniste', status: srv.account }]);
  if (name === 'kalimati_pro_child_create') { const c = dossier(`n${srv.children.length}`, body.p_patient_code); srv.children.push(c); return reply(200, [c]); }
  if (name === 'kalimati_pro_child_archive') { const c = srv.children.find((x) => x.id === body.p_child_id && x.status === 'active'); if (!c) return reply(403, { message: 'dossier introuvable ou non autorisé' }); c.status = 'archived'; return reply(200, true); }
  if (name === 'kalimati_pro_child_revoke' || name === 'kalimati_relay_delete') return reply(200, true);
  if (name === 'kalimati_pro_followup_put_many') {
    if (srv.refuseBrief && body.p_items.some((i) => 'brief' in i.snapshot)) return reply(400, { message: 'champ de fiche non autorisé' });
    if (body.p_items.some((i) => srv.refuseDays.includes(i.day) || srv.refuseDays.includes(i.child_id))) return reply(400, { message: 'date/time field value out of range' });
    for (const i of body.p_items) { srv.cards = srv.cards.filter((x) => !(x.child_id === i.child_id && x.day === i.day)); srv.cards.push({ child_id: i.child_id, day: i.day, snapshot: JSON.parse(JSON.stringify(i.snapshot, Object.keys(i.snapshot).length ? undefined : null)) }); }
    return reply(200, body.p_items.length);
  }
  return reply(404, { message: `fonction inconnue ${name}` });
};
const session = (extra = {}) => ({ accessToken: 'A', refreshToken: 'R', expiresAt: Date.now() + 3e6, email: 'x@y.z', userId: 'u', ...extra });
const poser = (record) => db.putFollowup({ label: 'Test', emoji: '🦊', createdDay: J, updatedDay: J, snapshots: [], ...record });
const fauteMessage = async (work) => { try { await work(); } catch (err) { return err.message; } return ''; };

serveur();
await auth.proSignIn('x@y.z', 'motdepasse');

// ---------- 1. Synchro : la fiche la plus récente gagne, rien ne se perd (A05-01, 02, 29, 30) ----------
serveur({ children: [dossier('c1', 'KALI-AAAA')], cards: [{ child_id: 'c1', day: J, snapshot: fiche('KALI-AAAA', J, { autonomy: 40 }) }] });
await poser({ code: 'KALI-AAAA', snapshots: [fiche('KALI-AAAA', J, { autonomy: 80 })] });
await pro.syncProCabinetFollowups();
assert.equal((await db.getFollowup('KALI-AAAA')).snapshots[0].autonomy, 80, 'A05-01 : la fiche corrigée du téléphone reste');
assert.equal(srv.cards[0].snapshot.autonomy, 80, 'A05-01 : elle est envoyée au serveur');
let meta = await pro.syncProCabinetFollowups();
assert.deepEqual([meta.imported, meta.pushed], [0, 0], 'A05-30 : rien de nouveau, rien à compter');
// Le serveur range les clés autrement (jsonb) : ce n'est pas une fiche différente.
srv.cards[0].snapshot = Object.fromEntries(Object.entries({ ...srv.cards[0].snapshot, prompts: { gestuel: 2, verbal: 1 } }).reverse());
meta = await pro.syncProCabinetFollowups();
assert.deepEqual([meta.imported, meta.pushed], [0, 0], 'ordre des clés sans importance');
// Changée ailleurs depuis (l'autre téléphone du praticien), pas ici : la version du serveur entre, même avec moins d'essais.
srv.cards[0].snapshot = fiche('KALI-AAAA', J, { autonomy: 33, totals: { trials: 9 } });
meta = await pro.syncProCabinetFollowups();
assert.equal((await db.getFollowup('KALI-AAAA')).snapshots[0].autonomy, 33);
assert.deepEqual([meta.imported, meta.pushed], [1, 0]);
// Aucune trace de synchro et les deux diffèrent : la fiche qui compte le plus d'essais.
await poser({ code: 'KALI-AAAA', snapshots: [fiche('KALI-AAAA', J, { autonomy: 1 })] });
srv.cards[0].snapshot = fiche('KALI-AAAA', J, { autonomy: 2, totals: { trials: 30 } });
await pro.syncProCabinetFollowups();
assert.equal((await db.getFollowup('KALI-AAAA')).snapshots[0].autonomy, 2);

serveur({ refuseBrief: true, children: [dossier('c2', 'KALI-BBBB')] });
await poser({ code: 'KALI-BBBB', snapshots: [fiche('KALI-BBBB', J, { brief: resume })] });
for (let i = 0; i < 3; i += 1) await pro.syncProCabinetFollowups();
assert.ok((await db.getFollowup('KALI-BBBB')).snapshots[0].brief, 'A05-02 : le résumé reste sur le téléphone');
assert.ok(!('brief' in srv.cards[0].snapshot));
await db.setSetting(pro.PRO_LAST_SYNC_KEY, { at: 1, briefRefusedDay: veille });
srv.refuseBrief = false; // le SQL du Lot X vient d'être lancé
await pro.syncProCabinetFollowups();
assert.ok(srv.cards[0].snapshot.brief, 'A05-02 : le résumé repart dès que le serveur l’accepte');
ok('Synchro : fiche la plus récente gardée, résumé jamais perdu, compteurs justes');

stores.get('followups').clear();
serveur({ children: ['KALI-CCCC', 'KALI-DDDD', 'KALI-EEEE'].map((c, i) => dossier(`x${i}`, c)), cards: ['KALI-CCCC', 'KALI-DDDD', 'KALI-EEEE'].map((c, i) => ({ child_id: `x${i}`, day: J, snapshot: fiche(c, J) })) });
await pro.syncProCabinetFollowups();
assert.deepEqual((await db.getAllFollowups()).map((r) => r.label).sort(), ['Enfant 1', 'Enfant 2', 'Enfant 3'], 'A05-29 : jamais deux fois le même numéro');
assert.equal(pro.nextChildNumber([{ label: 'Enfant 7' }, { label: 'Lina' }]), 8);

// ---------- 2. Une fiche refusée ne bloque pas les autres (A05-31) ----------
stores.get('followups').clear();
serveur({ children: ['KALI-AAAA', 'KALI-BBBB', 'KALI-CCCC'].map((c, i) => dossier(`r${i}`, c)), refuseDays: ['r1'] });
for (const c of ['KALI-AAAA', 'KALI-BBBB', 'KALI-CCCC']) await poser({ code: c, snapshots: [fiche(c, J), fiche(c, veille)] });
await poser({ code: 'KALI-CCCC', snapshots: [fiche('KALI-CCCC', J), { ...fiche('KALI-CCCC', veille), kind: 'abîmée' }] });
meta = await pro.syncProCabinetFollowups();
assert.equal(srv.cards.length, 3, 'les bonnes fiches arrivent');
assert.deepEqual(meta.refused, ['KALI-BBBB', 'KALI-CCCC'], 'les dossiers refusés sont nommés par leur code');
serveur({ children: Array.from({ length: 12 }, (_, i) => dossier(`q${i}`, `KALI-AAA${'BCDEFGHJKLMN'[i]}`)), refuseDays: [J] });
for (const c of srv.children) await poser({ code: c.patient_code, snapshots: [fiche(c.patient_code, J)] });
assert.match(await fauteMessage(() => pro.syncProCabinetFollowups()), /code 400/);
assert.ok(srv.calls.length < 40, `un serveur qui refuse tout ne reçoit pas des centaines d’envois (${srv.calls.length})`);
// Réseau coupé au milieu : ce qui est parti est noté, l'erreur se dit.
serveur({ children: [dossier('c1', 'KALI-AAAA')], fail: { kalimati_pro_followup_put_many: 'network' } });
await poser({ code: 'KALI-AAAA', snapshots: [fiche('KALI-AAAA', J)] });
assert.match(await fauteMessage(() => pro.syncProCabinetFollowups()), /Impossible de joindre le serveur/);
ok('Envoi : une fiche abîmée est isolée et nommée, les autres arrivent');

// ---------- 3. Lecture ratée : rien n'est écrasé (A05-03, A05-11, A05-12) ----------
stores.get('followups').clear();
serveur({ children: [dossier('c1', 'KALI-AAAA', { alias_label: 'Ancien' }), dossier('c9', 'KALI-FFFF'), dossier('c8', 'KALI-GGGG', { status: 'archived', alias_label: 'Parti' })] });
await poser({ code: 'KALI-AAAA', label: 'Lina', labelIsPlaceholder: true, snapshots: [fiche('KALI-AAAA', J)] });
faults.read = (name) => name === 'followups';
const seen = await pro.linkProChildrenLocally(await pro.listProChildren());
assert.equal(seen.length, 3, 'la liste s’affiche quand même');
assert.match(await fauteMessage(() => pro.syncProCabinetFollowups()), /lecture ratée/, 'la synchro s’arrête avant d’écrire');
faults.read = null;
let kept = await db.getFollowup('KALI-AAAA');
assert.deepEqual([kept.label, kept.snapshots.length], ['Lina', 1], 'A05-03 : la fiche est intacte');
const linked = await pro.linkProChildrenLocally(await pro.listProChildren());
assert.deepEqual((await db.getAllFollowups()).map((r) => r.code), ['KALI-AAAA'], 'A05-11 : aucun dossier vide créé, ni archivé');
assert.equal(linked[0].localLabel, 'Lina', 'A05-12 : le surnom tapé par l’adulte s’affiche');
assert.equal((await db.getFollowup('KALI-AAAA')).label, 'Lina', 'A05-12 : et n’est pas remplacé par celui du serveur');

await db.setSetting(pro.PRO_CHILD_KEYS_KEY, { ancien: 'KALI-PRO-AAAA-AAAA-AAAA' });
faults.read = (name, key) => key === pro.PRO_CHILD_KEYS_KEY;
let created = await pro.createProChildAccount({});
assert.equal(created.keySaved, false, 'l’écran saura que la clé n’est pas gardée');
faults.read = null;
assert.deepEqual(await db.getSetting(pro.PRO_CHILD_KEYS_KEY), { ancien: 'KALI-PRO-AAAA-AAAA-AAAA' }, 'A05-03 : les autres clés restent');
created = await pro.createProChildAccount({});
assert.equal(created.keySaved, true);
assert.equal(Object.keys(await db.getSetting(pro.PRO_CHILD_KEYS_KEY)).length, 2);
assert.equal(srv.calls.some((c) => JSON.stringify(c.body || '').includes(created.pairingLink.split('#key=')[1])), false, 'la clé ne part jamais au serveur');
ok('Lecture ratée : fiches, surnoms et clés d’appairage intacts');

// ---------- 4. Révoquer, archiver, réponses du serveur (A05-04, 10, 19, 33) ----------
serveur({ children: srv.children });
const childId = created.child.id;
const key = created.pairingLink.split('#key=')[1];
srv.fail.kalimati_relay_delete = 'network';
assert.match(await fauteMessage(() => pro.revokeProChildLink(childId)), /copie du serveur n’a pas pu être effacée/);
assert.ok(await pro.proPairingLinkFor(childId), 'la clé reste : on peut recommencer');
srv.fail = {};
assert.deepEqual(await pro.revokeProChildLink(childId), { relayCleared: true });
const erased = srv.calls.at(-1);
assert.equal(erased.name, 'kalimati_relay_delete', 'A05-04 : la copie du serveur est effacée');
assert.deepEqual(erased.body, { p_room_hash: await pro.roomHashForKey(key), p_write_token: await pro.writeTokenForKey(key) });
assert.equal(await pro.proPairingLinkFor(childId), '', 'puis la clé est oubliée');
assert.deepEqual(await pro.revokeProChildLink(childId), { relayCleared: false }, 'sans clé ici, l’écran ne dit pas « effacée »');
assert.match(await fauteMessage(() => pro.unarchiveProChild('x')), /serveur doit d’abord être mis à jour/, 'A05-10 : avant le SQL, une phrase claire');
assert.match(pro.proErrorMessage(403, 'compte professionnel non activé'), /administrateur doit vérifier/);
assert.match(pro.proErrorMessage(403, 'dossier introuvable ou non autorisé'), /déjà archivé/);
const realFetch = globalThis.fetch;
globalThis.fetch = async () => new Response('<html>portail</html>', { status: 200 });
assert.match(await fauteMessage(() => pro.listProChildren()), /illisible/, 'A05-33 : une page de portail n’est pas « aucun dossier »');
globalThis.fetch = realFetch;
assert.ok(srv.calls.every((c) => c.signal), 'A05-32 : chaque envoi a un délai maximum');
// Le réseau se coupe au milieu de la réponse : le délai (raccourci ici) arrête aussi la lecture.
{
  const realFetch = globalThis.fetch;
  const realTimeout = globalThis.setTimeout;
  globalThis.fetch = async (url, { signal }) => ({ ok: true, status: 200, text: () => new Promise((_, stop) => { signal.addEventListener('abort', () => stop(Object.assign(new Error('coupé'), { name: 'AbortError' }))); }) });
  globalThis.setTimeout = (fn, ms, ...rest) => realTimeout(fn, ms === 15000 ? 20 : ms, ...rest);
  const answer = await Promise.race([fauteMessage(() => pro.listProChildren()), wait(500).then(() => 'bloqué')]);
  globalThis.fetch = realFetch;
  globalThis.setTimeout = realTimeout;
  assert.match(answer, /délai dépassé/, 'A05-32 : une réponse coupée ne bloque pas l’écran');
}
ok('Révocation, archivage et réponses du serveur : ce que dit l’écran est vrai');

// ---------- 5. Connexion et session (A05-13 à A05-18, A05-35) ----------
serveur({ fail: { 'auth:token?grant_type=password': [400, { code: 400, error_code: 'email_not_confirmed' }] } });
assert.match(await fauteMessage(() => auth.proSignIn('a@b.c', 'motdepasse')), /Confirmez d’abord votre email/, 'A05-14');
serveur({ fail: { 'auth:token?grant_type=password': [400, { error_code: 'invalid_credentials' }] } });
assert.match(await fauteMessage(() => auth.proSignIn('a@b.c', 'motdepasse')), /incorrect/);
const inscrire = () => fauteMessage(() => auth.proSignUp('a@b.c', 'motdepasse', { rpps: '12345678' }));
serveur({ fail: { 'auth:signup': [200, { id: 'u', identities: [] }] } });
assert.match(await inscrire(), /peut-être déjà un compte/, 'A05-15');
serveur({ fail: { 'auth:signup': [422, { error_code: 'user_already_exists' }] } });
assert.match(await inscrire(), /existe déjà/);
serveur({ fail: { 'auth:signup': [500, { error_code: 'unexpected_failure' }] } });
assert.match(await inscrire(), /Vérifiez votre numéro professionnel/, 'A05-35');
serveur({ fail: { 'auth:signup': [200, { id: 'u', identities: [{}] }] } });
assert.equal((await auth.proSignUp('a@b.c', 'motdepasse', { rpps: '12345678' })).needsEmailConfirmation, true);

serveur({ expires: 1, delay: 5 });
await auth.proSignIn('x@y.z', 'motdepasse');
await pro.syncProCabinetFollowups();
assert.equal(names().filter((n) => n.includes('refresh_token')).length, 1, 'A05-16 : un seul renouvellement à la fois');
serveur({ expires: 1, delay: 80 });
await auth.proSignIn('x@y.z', 'motdepasse');
const late = fauteMessage(() => pro.listProChildren());
await wait(30);
await auth.proSignOut();
assert.match(await late, /Session fermée|Connectez-vous/);
assert.equal(await db.getSetting(auth.PRO_SESSION_KEY), undefined, 'A05-17 : la session ne revient pas toute seule');
assert.equal(await auth.proIsSignedIn(), false);
serveur({ expires: 1, refresh: 500 });
await auth.proSignIn('x@y.z', 'motdepasse');
assert.match(await fauteMessage(() => pro.listProChildren()), /ne répond pas/);
assert.equal(await auth.proIsSignedIn(), true, 'une panne du serveur ne déconnecte pas');
srv.refresh = 400;
assert.match(await fauteMessage(() => pro.listProChildren()), /Session expirée/, 'A05-13');
assert.equal(await auth.proIsSignedIn(), false, 'A05-13 : l’écran peut revenir à la connexion');
// Une autre fenêtre a déjà renouvelé : on prend sa session, on ne l'efface pas.
serveur({ expires: 1 });
await auth.proSignIn('x@y.z', 'motdepasse');
await db.setSetting(auth.PRO_SESSION_KEY, session({ accessToken: 'autre', refreshToken: 'R9' }));
srv.refresh = 400;
assert.equal(await auth.proAccessToken(), 'autre');

serveur({ silentLogout: true });
assert.equal(await Promise.race([auth.proSignOut(), wait(300).then(() => 'bloqué')]), true, 'A05-18 : la déconnexion n’attend pas le réseau');
await wait(20);
assert.deepEqual(names(), ['auth:logout?scope=local'], 'cet appareil seulement');
serveur();
await auth.proSignIn('x@y.z', 'motdepasse');
await policy.setTeamMode(false);
srv.calls.length = 0;
await auth.proSignOut();
await wait(20);
assert.deepEqual(names(), [], 'A05-18 : hors Mode équipe, rien ne part');
await policy.setTeamMode(true);
ok('Session : vraie raison affichée, un seul renouvellement, déconnexion immédiate et définitive');

// ---------- 6. L'écran de l'Espace Pro (A05-08, 09, 10, 13, 19) ----------
stores.get('followups').clear();
serveur({ account: 'pending' });
const { proCloudBox } = await import('../modules/pro-cabinet.js');
const state = { session: null, email: '', children: [], message: '', warning: '' };
const ctx = { pro: state, reload: async () => ctx.draw(), copyText: async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }, shortDay: (d) => `${d.slice(8)}/${d.slice(5, 7)}`, notify() {}, openAdmin() {}, draw: () => screen.replaceChildren(proCloudBox(ctx)) };
ctx.draw();
const [email, pass] = screen.all((n) => n.tag === 'input');
email.value = 'x@y.z'; pass.value = 'motdepasse';
await press(screen, 'Se connecter', 80);
assert.match(screen.textContent, /Compte en attente/, 'A05-19 : un compte pas encore activé est annoncé');
srv.account = 'active';
await press(screen, 'Créer un dossier pro', 120);
assert.match(screen.textContent, /créé\. Lien d’appairage .*#key=KALI-PRO-/, 'A05-08 : le lien est à l’écran');
await press(screen, 'Copier le lien');
assert.match(screen.textContent, /refusé la copie\. Lien à copier à la main : https:.*#key=KALI-PRO-/, 'A05-09');
clipboardWorks = true;
await press(screen, 'Copier le lien');
assert.match(screen.textContent, /✅ Lien d’appairage copié/);
await press(screen, 'Archiver');
await press(screen, 'Confirmer l’archivage');
assert.equal(names().includes('kalimati_pro_child_archive'), false, 'A05-10 : un double toucher rapide n’archive pas');
await wait(620);
await press(screen, 'Confirmer l’archivage', 120);
assert.match(screen.textContent, /archivé\./, 'A05-08 : la confirmation reste affichée');
assert.equal(buttons(screen, 'Archiver').length, 0, 'A05-10 : plus de bouton « Archiver » sur un dossier archivé');
assert.equal(buttons(screen, 'Remettre').length, 1);
await press(screen, 'Synchroniser les fiches', 120);
assert.match(screen.textContent, new RegExp(`Dernière synchro : ${ctx.shortDay(J)}`), 'A05-48 : la date de la dernière synchro se lit');
srv.fail.kalimati_pro_children_list = [401, {}];
srv.refresh = 400;
await press(screen, 'Mes dossiers pro', 80);
assert.match(screen.textContent, /Session expirée/);
assert.equal(buttons(screen, 'Se connecter').length, 1, 'A05-13 : le formulaire de connexion revient');
ok('Espace Pro : lien visible, archivage en deux touchers, compte en attente annoncé');

// ---------- 7. Super-Admin (A05-21, 36, 37) ----------
assert.equal(pro.localDayOf('2026-12-23'), '2026-12-23');
const late2330 = new Date(2026, 11, 24, 0, 30);
assert.equal(pro.localDayOf(late2330.toISOString()), '2026-12-24', 'A05-37 : le jour du téléphone');
serveur();
await auth.proSignIn('x@y.z', 'motdepasse');
srv.fail.kalimati_admin_stats = [200, { pros: [{ pro_id: 'adm', role: 'admin', status: 'active', children_count: 0 }, { pro_id: 'p1', role: 'orthophoniste', status: 'active', children_count: 4 }, { pro_id: 'p2', role: 'psychologue', status: 'pending', children_count: 0 }] }];
const { adminDashboardScreen } = await import('../modules/admin-dashboard.js');
screen.replaceChildren(adminDashboardScreen({}));
await wait(60);
assert.match(screen.textContent, /Moyenne : 4 dossier/, 'A05-36');
const [filter] = screen.all((n) => n.tag === 'input');
filter.oninput({ target: { value: 'psy' } });
assert.ok(filter.isConnected, 'A05-21 : le champ reste en place, le clavier aussi');
assert.equal(screen.all((n) => n.tag === 'tbody')[0].kids.length, 1);
ok('Super-Admin : filtre utilisable, moyenne et dates justes');

// ---------- 8. Invitations et console (A05-06, 22, 24, 25, 38 à 42) ----------
const beta = await import('../modules/admin-beta.js');
await beta.activateInviteCode('kali-local');
assert.deepEqual([await db.getSetting('activeInviteCode'), await beta.getBetaInvites()], ['KALI-LOCAL', []], 'A05-38 : aucune invitation inventée');
const pair = await Promise.all([beta.createBetaInvite({ label: 'A' }), beta.createBetaInvite({ label: 'B' })]);
let list = await beta.getBetaInvites();
assert.equal(list.length, 2, 'A05-39 : les deux liens sont gardés');
await beta.saveBetaInvites(list.filter((i) => i.code !== pair[0].code));
assert.match((await beta.createBetaInvite({})).code, /^KALI-003-/, 'A05-40 : un numéro ne sert qu’une fois');
for (let i = 0; i < 3; i += 1) await beta.activateInviteCode(pair[1].code);
list = await beta.getBetaInvites();
assert.equal(list.find((i) => i.code === pair[1].code).usedDevices, 1, 'A05-38 : un même téléphone compte une fois');
// A05-24 disait : jamais le prénom dans le message d'équipe. Lot 1 (11.18) : ce lien n'envoyait aucun progrès, il ne peut plus être créé du tout.
assert.deepEqual([beta.buildWhatsAppTeamLink, beta.buildTeamUrl], [undefined, undefined], 'lot 1 : plus de lien d’équipe à créer');

const { checkInviteEntry } = await import('../modules/invite-boot.js');
faults.write = (name) => name === 'settings';
assert.equal(await checkInviteEntry(), null, 'A05-06 : mémoire pleine, l’application s’ouvre quand même');
faults.write = null;

const packed = await beta.encryptPayload({ a: 1 }, 'une phrase longue');
assert.equal(JSON.parse(packed).iterations, 310000, 'A05-25');
assert.deepEqual(await beta.decryptPayload(packed, 'une phrase longue'), { a: 1 });
assert.match(await fauteMessage(() => beta.decryptPayload(packed, 'autre')), /Clé de chiffrement incorrecte/);
for (const bad of ['bonjour', '{}', '{"kalimatiEncrypted":true,"ciphertext":"AA"}', '{"kalimatiEncrypted":true,"ciphertext":"&","salt":"&","iv":"&"}']) {
  assert.match(await fauteMessage(() => beta.decryptPayload(bad, 'x')), /n’est pas une sauvegarde chiffrée/, 'A05-42');
}
// Fichier d'avant la correction : 100 000 tours, sans le champ « iterations ».
{
  const b64 = (bytes) => Buffer.from(bytes).toString('base64');
  const salt = crypto.getRandomValues(new Uint8Array(16)); const iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode('ancienne'), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode('{"vieux":true}')));
  assert.deepEqual(await beta.decryptPayload(JSON.stringify({ kalimatiEncrypted: true, salt: b64(salt), iv: b64(iv), ciphertext: b64(data) }), 'ancienne'), { vieux: true }, 'A05-25 : les anciennes sauvegardes s’ouvrent toujours');
}

await db.setSetting('superAdminKeyHash', 'ancienne-empreinte');
faults.read = (name, k) => k === 'superAdminKeyHash';
screen.replaceChildren(beta.superAdminScreen({ openScreen() {} }));
await wait(40);
assert.equal(screen.all((n) => n.tag === 'input').length, 0, 'A05-22 : lecture ratée, aucune porte de création');
faults.read = null;
await press(screen, 'Réessayer');
assert.match(screen.textContent, /Déverrouiller la Console/);
await db.deleteSetting('superAdminKeyHash');
screen.replaceChildren(beta.superAdminScreen({ openScreen() {} }));
await wait(40);
const type = () => screen.all((n) => n.tag === 'input').forEach((i) => { i.value = 'phrase-de-test'; });
await db.setSetting('superAdminKeyHash', 'posée-entre-temps');
type();
await press(screen, 'Enregistrer et ouvrir la console', 60);
assert.equal(await db.getSetting('superAdminKeyHash'), 'posée-entre-temps', 'A05-22 : une phrase déjà posée n’est jamais remplacée');
await db.deleteSetting('superAdminKeyHash');
screen.replaceChildren(beta.superAdminScreen({ openScreen() {} }));
await wait(40);
type();
await press(screen, 'Enregistrer et ouvrir la console', 80);
assert.match(screen.textContent, /Toutes \(2\)/);
faults.write = (name, k) => k === 'betaInvites';
const pending = (await beta.getBetaInvites()).filter((i) => i.status === 'pending').length;
await press(screen, 'Suspendre', 60);
faults.write = null;
assert.match(screen.textContent, new RegExp(`En attente \\(${pending}\\)`), 'A05-41 : l’écran montre ce qui est vraiment gardé');
assert.match(screen.textContent, /Enregistrement impossible/);
clipboardWorks = false;
const before = screen.all((n) => n.tag === 'code' && !n.hidden).length;
await press(screen, 'Copier', 40);
assert.equal(screen.all((n) => n.tag === 'code' && !n.hidden).length, before + 1, 'A05-44 : l’adresse apparaît quand la copie est refusée');
assert.match(read('modules/admin-beta.js'), /openSetupWizard\(\{ inviteCode: invite\.code, onDone: openConsole, dryRun: true \}\)/, 'A05-07');
const wizard = read('modules/admin-files.js');
// Lot AL (A06-43) : les écritures sont dans « enregistrer », appelée une seule fois, après la sortie de l'essai (essayé en vrai dans test-lot-al-a06).
assert.match(wizard, /maintenant ✅', async \(\) => \{\n\s+if \(dryRun\) \{\n\s+closeWizard\(\);[\s\S]{0,200}?return;\n\s+\}\n[^{}]{0,260}if \(!await enregistrer\(\)\)/, 'A05-07 : l’essai sort avant la première écriture');
assert.equal(wizard.match(/await enregistrer\(\)/g).length, 1, 'A05-07');
assert.equal(wizard.match(/await saveProfile\(/g).length, 1, 'A05-07');
ok('Invitations et console : aucun faux compteur, aucune porte ouverte par une lecture ratée');

// ---------- 9. Mode équipe, adresses, textes des stores (A05-26, 27, 28, 45, 46, 50, 51) ----------
const { networkModeBox } = await import('../modules/team-mode.js');
await policy.setTeamMode(true);
await db.setSetting('clinicalCohortOptIn', true);
const opened = [];
const box = networkModeBox({ openScreen: (screenFn, home) => opened.push(home) });
screen.replaceChildren(box);
const [check] = box.all((n) => n.tag === 'input');
faults.write = (name) => name === 'settings';
check.checked = false;
await check.onchange({ target: check });
faults.write = null;
assert.match(box.textContent, /n’a pas pu être gardé/, 'A05-26 : l’échec se dit');
await policy.setTeamMode(true);
faults.write = (name, k) => k === 'onlineLookupAllowed' || k === 'networkMode';
check.checked = false;
await check.onchange({ target: check });
faults.write = null;
assert.equal(await db.getSetting('clinicalCohortOptIn'), false, 'A05-26 : une écriture ratée n’empêche pas les suivantes');
policy.setForcedOffline(true);
dispatchEvent({ type: 'kalimati-study-mode' });
assert.equal(check.disabled, true);
assert.match(box.textContent, /Mode étude en cours/, 'A05-45');
policy.setForcedOffline(false);
dispatchEvent({ type: 'kalimati-study-mode' });
assert.equal(check.disabled, false);
assert.match(read('modules/team-mode.js'), /networkScreen\(nav\), backHome\)[\s\S]*socleClinicScreen\(nav\), backHome\)/, 'A05-27');

const { appBaseUrl, PUBLIC_APP_BASE } = await import('../modules/app-address.js');
const at = (href) => { const u = new URL(href); globalThis.location = { origin: href.startsWith('capacitor') ? 'capacitor://localhost' : u.origin, pathname: u.pathname }; return appBaseUrl(); };
assert.equal(at('https://localhost/'), PUBLIC_APP_BASE, 'A05-28 : Android');
assert.equal(at('capacitor://localhost/'), PUBLIC_APP_BASE, 'A05-28 : iPhone');
assert.equal(at('http://localhost:4173/'), 'http://localhost:4173/', 'serveur de test inchangé');
assert.equal(at('https://app.kalimati.ma/index.html'), PUBLIC_APP_BASE);
const store = await import('../modules/store-app.js');
const page = (lang) => store.privacyUrlForPage({ documentElement: { lang } });
assert.equal(page('fr'), store.STORE_PRIVACY_URL);
for (const lang of ['ar', 'ar-MA', 'ar-Latn']) assert.equal(page(lang), 'https://www.kalimati.ma/ar/confidentialite', 'A05-51');
assert.ok(read('docs/stores/app-store-fiche.md').includes(store.STORE_PRIVACY_URL_AR));
const latin = Object.values(store.storeAppTexts('dr', 'latin')).join(' ').replace(/« [^»]+ »/g, '');
assert.doesNotMatch(latin, /\b(?:application|version|navigateur|store|équipe|l’)/i, 'A05-50');
ok('Réseau : échec annoncé, mode étude expliqué, liens vers la bonne adresse');

// ---------- 10. Le SQL prêt pour Aziz (A05-04, 10, 20, 52) : écrit, jamais lancé ici ----------
const sqlFile = fs.readdirSync(path.join(ROOT, 'supabase/migrations')).find((name) => /^20261223\d+_lot_al_.*\.sql$/.test(name));
assert.ok(sqlFile, 'le fichier SQL du Lot AL doit exister');
const sql = read(`supabase/migrations/${sqlFile}`).split('\n').filter((line) => !/^\s*--/.test(line)).join('\n');
assert.doesNotMatch(sql, /\b(?:delete from|truncate|drop table|drop column|drop function)\b/i, 'aucune donnée ni fonction effacée');
assert.doesNotMatch(sql, /create policy|grant [^;]* to (?:anon|public)/i, 'aucune porte ouverte aux visiteurs');
for (const name of ['kalimati_pro_child_unarchive', 'kalimati_pro_is_active', 'kalimati_revoked_rooms']) assert.ok(sql.includes(name), name);
assert.match(sql, /alter table public\.kalimati_revoked_rooms enable row level security/);
assert.equal((sql.match(/security definer/g) || []).length, (sql.match(/set search_path = public/g) || []).length, 'chaque fonction fige son search_path');
ok('SQL du Lot AL : rejouable, sans effacement, fermé aux visiteurs');
process.exit(0);
