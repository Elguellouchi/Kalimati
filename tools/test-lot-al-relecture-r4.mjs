// test-lot-al-relecture-r4.mjs — Lot AL, relecture R4 : cabinet, bilans, chiffrement des photos et des voix, moteur du toucher.
// Node seul, sans dépendance : une petite fausse page et une petite fausse mémoire (celles de test-lot-al-a07.mjs).
// Les fiches « 11.06 » ci-dessous ont été écrites par le vrai code de la 11.06, puis recopiées telles quelles.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const dodo = (ms = 0) => new Promise((r) => { setTimeout(r, ms); });
const jusque = async (test, ms = 5000) => { for (const fin = Date.now() + ms; Date.now() < fin;) { if (await test()) return true; await dodo(5); } return false; };
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });

// ---------- Fausse page ----------
const camel = (k) => k.replace(/-(\w)/g, (_, c) => c.toUpperCase());
class Faux extends EventTarget {
  constructor(tag) { super(); this.tagName = String(tag).toUpperCase(); this.nodeName = this.tagName; this.childNodes = []; this.parentElement = null; this.attrs = new Map(); this.dataset = {}; this.style = { setProperty(k, v) { this[k] = v; } }; this.className = ''; this.texte = ''; this.valeur = null; this.disabled = false; this.hidden = false; this.open = false; }
  get children() { return this.childNodes.filter((c) => c.tagName !== '#TEXT'); }
  get firstChild() { return this.childNodes[0] || null; }
  get parentNode() { return this.parentElement; }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document; }
  get offsetWidth() { return 1; }
  // Une liste vaut ce qu'on lui a donné, sinon son choix marqué, sinon le premier.
  get value() { const o = this.tagName === 'SELECT' && this.valeur === null ? this.children.find((c) => c.hasAttribute('selected')) || this.children[0] : null; return o ? o.value : this.valeur ?? ''; }
  set value(v) { this.valeur = String(v); }
  get clientWidth() { return 320; }
  get textContent() { return this.tagName === '#TEXT' ? this.texte : this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(t) { if (this.tagName === '#TEXT') this.texte = String(t); else this.replaceChildren(...(t === '' ? [] : [String(t)])); }
  get classList() {
    const lire = () => new Set(String(this.className).split(/\s+/).filter(Boolean)); const poser = (s) => { this.className = [...s].join(' '); };
    return { contains: (c) => lire().has(c), add: (...l) => { const s = lire(); l.forEach((c) => s.add(c)); poser(s); }, remove: (...l) => { const s = lire(); l.forEach((c) => s.delete(c)); poser(s); },
      toggle: (c, force) => { const s = lire(); const oui = force === undefined ? !s.has(c) : Boolean(force); if (oui) s.add(c); else s.delete(c); poser(s); return oui; } };
  }
  get attributes() { return [...this.attrs].map(([name, value]) => ({ name, value })); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'class') this.className = String(v); else if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = String(v); else if (k === 'value') this.value = String(v); }
  getAttribute(k) { return k.startsWith('data-') ? this.dataset[camel(k.slice(5))] ?? null : this.attrs.get(k) ?? null; }
  hasAttribute(k) { return this.getAttribute(k) !== null; }
  removeAttribute(k) { this.attrs.delete(k); }
  insert(i, nodes) { const l = nodes.filter((n) => n !== null && n !== undefined).map((n) => { if (n instanceof Faux) { n.remove(); return n; } return document.createTextNode(n); }); l.forEach((n) => { n.parentElement = this; }); this.childNodes.splice(i, 0, ...l); }
  append(...n) { this.insert(this.childNodes.length, n); }
  appendChild(n) { this.append(n); return n; }
  prepend(...n) { this.insert(0, n); }
  replaceChildren(...n) { this.childNodes.forEach((c) => { c.parentElement = null; }); this.childNodes = []; this.append(...n); }
  before(...n) { this.parentElement?.insert(this.parentElement.childNodes.indexOf(this), n); }
  after(...n) { this.parentElement?.insert(this.parentElement.childNodes.indexOf(this) + 1, n); }
  replaceWith(...n) { this.before(...n); this.remove(); }
  remove() { if (this.parentElement) { this.parentElement.childNodes = this.parentElement.childNodes.filter((c) => c !== this); this.parentElement = null; } }
  contains(n) { for (let x = n; x; x = x.parentElement) if (x === this) return true; return false; }
  matches(selecteur) {
    return selecteur.split(',').some((s) => {
      const parts = s.trim().split(/\s+/); const seul = (n, p) => {
        const attrs = [...p.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)]; const reste = p.replace(/\[[^\]]*\]/g, ''); const [tag, ...cls] = reste.split('.');
        return (!tag || tag === '*' || tag.toUpperCase() === n.tagName) && cls.every((c) => n.classList.contains(c)) && attrs.every(([, k, v]) => (v === undefined ? n.hasAttribute(k) : n.getAttribute(k) === v));
      };
      if (!seul(this, parts.pop())) return false;
      let n = this.parentElement;
      while (parts.length) { while (n && !seul(n, parts.at(-1))) n = n.parentElement; if (!n) return false; parts.pop(); n = n.parentElement; }
      return true;
    });
  }
  closest(s) { for (let n = this; n; n = n.parentElement) if (n.matches(s)) return n; return null; }
  querySelectorAll(s) { return this.children.flatMap((c) => [...(c.matches(s) ? [c] : []), ...c.querySelectorAll(s)]); }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  insertAdjacentHTML() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 }; }
  setPointerCapture() {}
  focus() {}
  click() { if (this.disabled) return; const e = { target: this, preventDefault() {}, stopPropagation() { this.stop = true; } }; for (let n = this; n && !e.stop; n = n.parentElement) { n.onclick?.(e); n.dispatchEvent(new Event('click')); } }
  showModal() { this.open = true; }
  close() { if (!this.open) return; this.open = false; this.dispatchEvent(new Event('close')); }
}
for (const k of ['Node', 'Element', 'HTMLElement']) def(k, Faux);
def('DocumentFragment', class {}); def('Document', class {});
const doc = new Faux('#document');
Object.assign(doc, { createElement: (t) => new Faux(t), createElementNS: (_, t) => new Faux(t), createTextNode: (t) => { const n = new Faux('#text'); n.texte = String(t); return n; }, importNode: (n) => n, getElementById: () => null, hidden: false, visibilityState: 'visible' });
def('document', doc); doc.documentElement = new Faux('html'); doc.body = new Faux('body'); doc.documentElement.append(doc.body); doc.append(doc.documentElement);
def('DOMParser', class { parseFromString() { return { querySelector: () => null, documentElement: new Faux('svg'), body: new Faux('body') }; } });
def('window', globalThis); def('navigator', { userAgent: 'essai', onLine: false, maxTouchPoints: 0 }); def('location', { href: 'https://essai.test/', protocol: 'https:', host: 'essai.test', origin: 'https://essai.test', search: '', hash: '', pathname: '/' });
def('localStorage', { getItem: () => null, setItem() {}, removeItem() {} }); def('sessionStorage', globalThis.localStorage);
def('matchMedia', () => ({ matches: false, addEventListener() {} })); def('requestAnimationFrame', (f) => setTimeout(f, 0)); def('cancelAnimationFrame', clearTimeout);
for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent']) def(k, () => true);
def('fetch', async () => { throw new Error('hors ligne'); }); def('Audio', class { play() { return Promise.reject(new Error('muet')); } pause() {} addEventListener() {} });
// Horloge des gestes, avancée à la main.
let gestes = 1e6; def('performance', { now: () => gestes });

// ---------- Fausse mémoire du téléphone ----------
const isPlain = (value) => value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const clone = (value) => (Array.isArray(value) ? value.map(clone) : (isPlain(value) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)])) : value));

// Fausse base : transactions l'une après l'autre, annulation complète, comme la vraie.
class FakeRequest { constructor() { this.result = undefined; this.error = null; this.onsuccess = null; } }
globalThis.IDBRequest = FakeRequest;
globalThis.IDBKeyRange = { upperBound: (value) => value };
const bases = new Map(); // nom → Map(magasin → { keyPath, rows })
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
      while (tx.queue.length && !tx.aborted) { try { tx.queue.shift()(); } catch (e) { tx.error = e; tx.aborted = true; } await null; } // une erreur dans une réponse annule tout, comme en vrai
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
};
const lignes = (magasin) => bases.get('kalimati').stores.get(magasin).rows; // pour poser une fiche telle que la 11.06 l'a laissée

const M = (f) => import(`../modules/${f}.js`);
const db = await import('../db.js');
const bouton = (el, re) => el.querySelectorAll('button').find((b) => re.test(b.textContent));
const montrer = (el) => { doc.body.replaceChildren(el); return el; };
let vus = 0;
async function check(nom, fn) { await fn(); vus += 1; console.log(`✅ ${nom}`); }

// ---------- 1. Bilans tous les 3 mois ----------
await check('R4-01 : des bilans gardés sous l’ancien nom seulement restent après un nouveau bilan, puis après une suppression', async () => {
  const { atecScreen, getAtecHistory } = await M('atec');
  const vieux = (id, day, total) => ({ id, day, ts: Date.parse(day), total, scores: { speech: 1, social: 2, sensory: 3, behavior: 4 } });
  await db.setSetting('atecHistory', [vieux('atec_1', '2026-03-01', 90), vieux('atec_2', '2026-06-01', 70)]); // un ancien fichier rendu à la 11.06
  const ecran = montrer(atecScreen({ back() {} })); assert.ok(await jusque(() => ecran.querySelectorAll('.atec-q').length === 77));
  ecran.querySelectorAll('.atec-q').forEach((q) => q.querySelector('.abc-chip').click());
  bouton(ecran, /Enregistrer ce bilan/).click(); assert.ok(await jusque(async () => (await db.getSetting('atec_history'))?.length), 'bilan non écrit');
  assert.deepEqual((await getAtecHistory()).map((b) => b.total), [90, 70, 0]);
  await db.deleteSetting('atec_history'); await db.setSetting('atecHistory', [vieux('atec_1', '2026-03-01', 90), vieux('atec_2', '2026-06-01', 70)]);
  const autre = montrer(atecScreen({ back() {} })); assert.ok(await jusque(() => bouton(autre, /Supprimer|🗑/)));
  const supprimer = bouton(autre, /Supprimer|🗑/); supprimer.click(); gestes += 700; supprimer.click();
  assert.ok(await jusque(async () => (await getAtecHistory()).length === 1), 'un seul bilan retiré, l’autre reste');
});

// ---------- 2. Un double toucher involontaire n'efface rien ----------
await check('R4-03 : « Retirer du cabinet », un double toucher ne retire pas le dossier ; deux vrais touchers, oui', async () => {
  await db.putFollowup({ code: 'KALI-ABCD', label: 'Lynx', emoji: '🦊', createdDay: '2026-11-01', updatedDay: null, snapshots: [] });
  const { cabinetScreen } = await M('cabinet'); const ecran = montrer(cabinetScreen({ parent: true, onClose() {} }));
  assert.ok(await jusque(() => ecran.querySelector('.cab-patient'))); ecran.querySelector('.cab-patient').click();
  if (!bouton(ecran, /Retirer du cabinet/)) ecran.querySelectorAll('button').find((b) => b.getAttribute('aria-label') === 'Réglages du dossier').click();
  const retirer = bouton(ecran, /Retirer du cabinet/); retirer.click(); gestes += 150; retirer.click(); await dodo(40);
  assert.equal((await db.getAllFollowups()).length, 1, 'double toucher : le dossier reste'); assert.match(retirer.textContent, /Confirmer le retrait/);
  gestes += 700; retirer.click(); assert.ok(await jusque(async () => !(await db.getAllFollowups()).length), 'deuxième vrai toucher');
});
await check('R4-04 : option « 2 touchers sur ✕ », un double toucher tremblé n’efface pas la phrase ; deux vrais touchers, oui', async () => {
  await db.setSetting('touch', { confirmClear: true }); await (await M('aac-plus')).loadAacPlus();
  const pieces = Object.fromEntries(['strip', 'strip-cards', 'btn-lang', 'btn-play', 'btn-back', 'btn-clear', 'morph-slot', 'suggest-row', 'talk-sub', 'talk-phrase'].map((id) => { const n = new Faux('div'); n.id = id; return [id, n]; }));
  montrer(new Faux('main')).append(...Object.values(pieces)); const carte = (card) => { const n = new Faux('button'); n.dataset.cardId = card.id; return n; };
  const card = { id: 'c-1', cat: 'base', fr: 'Encore', emoji: '➕' };
  const state = { strip: [{ card, word: 'Encore' }], playing: -1, lang: 'fr', parent: false, cards: [card], space: 'talk', modeling: false, model: [], talkMode: 'simple', onlyReviewed: false, amazighScript: 'both', twin: null };
  const app = { state, $: (x) => pieces[x.slice(1)] || null, cardElement: carte, tappableCard: carte, cardVisual: () => new Faux('i'), label: (c) => c.fr, fillLabel: (n, t) => { n.textContent = t; }, openLangPicker() {}, setLang() {}, showEchoCue() {} };
  const bande = (await M('strip-controller')).createStripController(app); bande.setupStrip(); bande.renderStrip(); const croix = pieces['btn-clear'];
  croix.onclick(); gestes += 120; croix.onclick(); assert.equal(state.strip.length, 1, 'double toucher : la phrase reste'); assert.equal(croix.textContent, '✕ ?');
  gestes += 700; croix.onclick(); assert.equal(state.strip.length, 0); croix.onclick(); assert.equal(state.strip.length, 1, '↩ remet la phrase');
  await db.setSetting('touch', {}); await (await M('aac-plus')).loadAacPlus();
});
await check('R4-03 : aucun bouton qui efface ne se fabrique sa propre confirmation sans le délai de 0,6 s', () => {
  const faits_main = [];
  // network-screen.js : le deuxième toucher est sur un autre bouton, plus bas ; un double toucher ne peut pas l'atteindre.
  for (const f of fs.readdirSync(new URL('../modules/', import.meta.url)).filter((x) => x.endsWith('.js') && x !== 'network-screen.js')) {
    const code = fs.readFileSync(new URL(`../modules/${f}`, import.meta.url), 'utf8');
    if (/let (?:armed|sure)\w* =|let armedAt =/.test(code) && !/TROP_VITE_MS|DOUBLE_TAP_MS|< 600\b/.test(code)) faits_main.push(f);
  }
  assert.deepEqual(faits_main, []);
});

// ---------- 3. Photos et voix chiffrées par la 11.06 ----------
const CLE = 'KALI-SYNC-TEST-TEST-TEST';
const paquet = (salt, iv, ciphertext, type) => ({ __k: 'kalimati-idb-enc-v1', _enc: true, cipher: 'AES-256-GCM', kdf: 'HKDF-SHA256', salt, iv, ciphertext, type });
const PHOTO = paquet('dJaTOZiuxhHR108EApzFtw==', 'd/H2O3Duzi6JZ4o7', '3wcwiNehjAFc4ChBrMfosEq2x2wm', 'image/jpeg');
const VOIX = paquet('tol7BUPLeImVuWdFKjfFcQ==', '1wVnhMZwf5gRYe+7', 'S1p77rkEb+SXe6/qGdQTPIa7xlY=', 'audio/webm');
const LIVRE = paquet('AUYSwUC7LnkWj+R6MAmnqA==', '3bcCyIbUJ1Zh2jYp', 'O1GLdh5BAZgxkacTKV0GPSRaXW5x', 'image/jpeg');
await check('Chiffrement : photo, voix et livre de vie écrits par la 11.06 s’ouvrent, puis s’ouvrent encore après une clé renouvelée', async () => {
  lignes('cards').set('c-1', { id: 'c-1', cat: 'base', fr: 'Encore', photo: PHOTO, audios: { fr: VOIX } }); lignes('life_book').set('moi', { slot: 'moi', photoBlob: LIVRE, audioBlob: null });
  await db.setSetting('idbFamilyKey', ` ${CLE} `); // la 11.06 acceptait une clé avec des espaces autour
  const lire = async () => { const c = await db.getCard('c-1'); return [await c.photo?.text(), c.photo?.type, await c.audios.fr?.text(), await (await db.getLifeBook('moi')).photoBlob?.text()]; };
  assert.deepEqual(await lire(), ['PHOTO', 'image/jpeg', 'VOIX', 'LIVRE']);
  await db.putCard({ ...(await db.getCard('c-1')), fr: 'Encore !' }); assert.deepEqual(await lire(), ['PHOTO', 'image/jpeg', 'VOIX', 'LIVRE']);
  await db.rotateLocalEncryptionKey(); assert.notEqual(await db.getSetting('idbFamilyKey'), CLE); assert.deepEqual(await lire(), ['PHOTO', 'image/jpeg', 'VOIX', 'LIVRE']);
});
await check('Chiffrement : une photo que plus aucune clé n’ouvre n’empêche rien et n’est jamais écrasée', async () => {
  lignes('cards').set('c-2', { id: 'c-2', cat: 'base', fr: 'Perdue', photo: PHOTO }); // chiffrée avec l'ancienne clé, renouvelée depuis
  assert.equal((await db.getAllCards()).length, 2); const lue = await db.getCard('c-2'); assert.equal(lue.photo, null); assert.equal(db.unreadableCount(), 1);
  await db.putCard({ ...lue, fr: 'Changée' }); assert.equal(lignes('cards').get('c-2').fr, 'Changée'); assert.deepEqual(lignes('cards').get('c-2').photo, PHOTO, 'le paquet d’origine est toujours là');
});

// ---------- 4. Le toucher de l'enfant ----------
await check('Toucher : 4 000 gestes au hasard, aucun choix perdu, aucun compté deux fois, chaque voix lancée finit par un choix ou un arrêt', async () => {
  const { bindTap } = await M('tap-engine');
  let graine = 11; const hasard = (a, b) => { graine = (graine * 48271) % 2147483647; return a + (graine % (b - a + 1)); };
  const cartes = ['un', 'deux'].map((id) => { const el = new Faux('button'); el.dataset.cardId = id; const n = { choix: 0, voix: 0, arret: 0 }; bindTap(el, () => { n.choix += 1; }, { onPress: () => { n.voix += 1; }, onCancel: () => { n.arret += 1; } }); return { id, el, n }; });
  const envoyer = (el, type, x = 0) => el.dispatchEvent(Object.assign(new Event(type), { button: 0, clientX: x, clientY: 0, pointerId: 1 }));
  let dernier = { id: '', a: -1e9 }; let attendus = 0;
  for (let i = 0; i < 4000; i += 1) {
    const { id, el, n } = cartes[hasard(0, 1)]; gestes += hasard(30, 1500); const geste = hasard(0, 9);
    const avant = cartes.reduce((s, c) => s + c.n.choix, 0); let compte = false;
    if (geste === 0) { envoyer(el, 'pointerdown'); gestes += 60; envoyer(el, 'pointermove', 30); envoyer(el, 'pointercancel'); } // la page défile : pas un choix
    else {
      if (geste > 1) { envoyer(el, 'pointerdown'); gestes += hasard(20, 900); if (geste === 2) envoyer(el, 'pointermove', 3); envoyer(el, 'pointerup'); gestes += hasard(0, 30); } // sinon contacteur ou clavier : le clic seul
      compte = !(dernier.id === id && gestes - dernier.a < 400); el.click();
      if (compte) { attendus += 1; dernier = { id, a: gestes }; }
    }
    assert.equal(cartes.reduce((s, c) => s + c.n.choix, 0) - avant, compte ? 1 : 0, `geste ${i} (${geste}) sur « ${id} »`);
    assert.ok(n.arret <= n.voix, 'un arrêt sans voix');
  }
  const total = cartes.reduce((s, c) => ({ choix: s.choix + c.n.choix, voix: s.voix + c.n.voix, arret: s.arret + c.n.arret }), { choix: 0, voix: 0, arret: 0 });
  assert.equal(total.choix, attendus); assert.ok(total.voix - total.arret <= total.choix, 'une voix est restée sans choix ni arrêt');
});
console.log(`test-lot-al-relecture-r4 : ${vus} contrôles OK`);
process.exit(0);
