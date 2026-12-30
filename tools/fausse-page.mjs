// fausse-page.mjs — une petite page, une petite base et un petit téléphone, pour essayer de vrais écrans dans Node, sans dépendance.
// Repris de tools/test-lot-al-a07.mjs. En plus : le calendrier avance (jourSuivant), les fichiers enregistrés (telecharges), les feuilles
// imprimées (feuilles) et les questions posées à l'adulte (questions, reponses) sont gardés pour être relus.
// Utilisé par tools/test-reponses-c.mjs. À importer AVANT les modules de l'application.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------- Temps rapide ----------
const [vraiTimeout, vraiInterval] = [setTimeout, setInterval];
globalThis.setTimeout = (f, ms = 0, ...a) => vraiTimeout(f, ms / 20, ...a);
globalThis.setInterval = (f, ms = 0, ...a) => vraiInterval(f, ms / 20, ...a);
export const attendre = (ms) => new Promise((ok) => { vraiTimeout(ok, ms); });
// Le calendrier avance quand l'essai le demande : jourSuivant(1) = demain, même heure.
const VraieDate = Date; let decalage = 0;
class DateEssai extends VraieDate { constructor(...a) { if (a.length) super(...a); else super(VraieDate.now() + decalage); } static now() { return VraieDate.now() + decalage; } }
globalThis.Date = DateEssai;
export const jourSuivant = (n) => { decalage += n * 86400000; };
export const jusque = async (test, ms = 3000) => { for (const fin = VraieDate.now() + ms; VraieDate.now() < fin;) { if (await test()) return true; await attendre(2); } return false; };

// ---------- Fausse page ----------
const camel = (k) => k.replace(/-(\w)/g, (_, c) => c.toUpperCase());
export class Faux extends EventTarget {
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
  click() { if (this.disabled) return; const nom = this.download || this.getAttribute('download'); if (this.tagName === 'A' && nom) telecharges.push({ nom, blob: adresses.get(this.href || this.getAttribute('href')) }); const e = { target: this, preventDefault() {}, stopPropagation() { this.stop = true; } }; for (let n = this; n && !e.stop; n = n.parentElement) { n.onclick?.(e); n.dispatchEvent(new Event('click')); } }
  showModal() { this.open = true; }
  close() { if (!this.open) return; this.open = false; this.dispatchEvent(new Event('close')); }
}
export const poser = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
for (const k of ['Node', 'Element', 'HTMLElement']) poser(k, Faux);
poser('DocumentFragment', class {}); poser('Document', class {});
const doc = new Faux('#document');
Object.assign(doc, { createElement: (t) => new Faux(t), createElementNS: (_, t) => new Faux(t), createTextNode: (t) => { const n = new Faux('#text'); n.texte = String(t); return n; }, importNode: (n) => n, getElementById: (id) => doc.querySelectorAll(`[id="${id}"]`)[0] || null, hidden: false, visibilityState: 'visible' });
poser('document', doc);
doc.documentElement = new Faux('html'); doc.body = new Faux('body'); doc.documentElement.append(doc.body); doc.append(doc.documentElement);
poser('DOMParser', class { parseFromString(texte) {
  const svg = new Faux('svg'); // un dessin : seules ses formes nommées (class="…") existent
  for (const [, tag, cls] of texte.matchAll(/<(\w+)[^>]*? class="([^"]+)"/g)) { const f = new Faux(tag); f.className = cls; svg.append(f); }
  return { querySelector: () => null, documentElement: svg, body: new Faux('body') };
} });
poser('navigator', { userAgent: 'Node', onLine: true, maxTouchPoints: 0 });
poser('window', globalThis); poser('CSS', { escape: (s) => String(s) }); poser('location', { href: 'capacitor://localhost/', protocol: 'capacitor:', host: 'localhost', origin: 'null', search: '', hash: '' });
const cible = new EventTarget(); for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent']) poser(k, cible[k].bind(cible));
poser('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
poser('requestAnimationFrame', (f) => vraiTimeout(() => f(performance.now()), 1)); poser('cancelAnimationFrame', clearTimeout);
const memoire = new Map(); poser('localStorage', { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, String(v)), removeItem: (k) => memoire.delete(k) });

// ---------- Fausse base (la même que tools/test-lot-al-a02.mjs) ----------
const isPlain = (value) => value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const clone = (value) => (Array.isArray(value) ? value.map(clone) : (isPlain(value) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)])) : value));

// Fausse base : transactions l'une après l'autre, annulation complète, comme la vraie.
class FakeRequest { constructor() { this.result = undefined; this.error = null; this.onsuccess = null; } }
globalThis.IDBRequest = FakeRequest;
globalThis.IDBKeyRange = { upperBound: (value) => value };
export const bases = new Map(); // nom → Map(magasin → { keyPath, rows })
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
    openCursor() { // une fiche après l'autre : `continue` redemande la suivante, dans la même transaction
      const cles = [...store.rows.keys()]; let i = -1; const request = new FakeRequest();
      const suite = () => { tx.queue.push(() => { i += 1; request.result = i < cles.length ? { value: clone(store.rows.get(cles[i])), key: cles[i], continue: suite } : null; request.onsuccess?.({ target: request }); }); };
      if (tx.done) throw Object.assign(new Error('transaction finie'), { name: 'TransactionInactiveError' }); suite(); return request;
    },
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
  deleteDatabase(name) { const request = new FakeRequest(); setTimeout(() => { if (indexedDB.refuse) request.onerror?.(); else { bases.delete(name); request.onsuccess?.(); } }, 0); return request; },
};

// ---------- Le reste du téléphone, au plus simple ----------
const adresses = new Map(); let numero = 0;
export const telecharges = []; // { nom, blob } : ce que l'adulte a enregistré
URL.createObjectURL = (blob) => { numero += 1; adresses.set(`blob:${numero}`, blob); return `blob:${numero}`; };
URL.revokeObjectURL = () => {}; // gardé : l'essai lit le fichier après
export const feuilles = []; // le texte de chaque feuille imprimée
globalThis.print = () => { for (const f of document.querySelectorAll('.print-area')) feuilles.push(f.textContent); globalThis.dispatchEvent(new Event('afterprint')); };
export const questions = []; export const reponses = []; // window.confirm : la phrase, puis la réponse prévue (oui par défaut)
globalThis.confirm = (texte) => { questions.push(texte); return reponses.length ? reponses.shift() : true; };
globalThis.alert = (texte) => { questions.push(texte); };
globalThis.prompt = (_, valeur) => valeur;
poser('Audio', class { constructor() { this.paused = true; } addEventListener() {} removeEventListener() {} load() {} removeAttribute() {} play() { return Promise.resolve(); } pause() {} });
poser('speechSynthesis', { speaking: false, addEventListener() {}, resume() {}, cancel() {}, getVoices: () => [], speak(u) { u.onend?.(); } });
poser('SpeechSynthesisUtterance', class { constructor(t) { this.text = t; } });
export const envois = []; // chaque demande faite au réseau
poser('fetch', async (url, options) => { const u = String(url); if (/^https?:/.test(u)) { envois.push({ url: u, options }); return new Response('[]'); } const f = path.join(ROOT, decodeURIComponent(u.split('?')[0].replace(/^\.\//, ''))); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 }); });
Object.assign(navigator, { mediaDevices: { getUserMedia: async () => { throw Object.assign(new Error('refusé'), { name: 'NotAllowedError' }); } } });
poser('createImageBitmap', async () => ({ width: 10, height: 10, close() {} }));
poser('Image', class { set src(v) { vraiTimeout(() => this.onerror?.(), 0); } });
poser('MutationObserver', class { observe() {} disconnect() {} takeRecords() { return []; } });
poser('NodeFilter', { SHOW_ELEMENT: 1, SHOW_TEXT: 4 }); document.createTreeWalker = () => ({ nextNode: () => null });
Faux.prototype.getContext = () => ({ fillRect() {}, drawImage() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}, fillText() {}, clearRect() {} });
export const photo = { suivante: 'photo' }; // ce que donne la prochaine photo une fois préparée
Faux.prototype.toBlob = function toBlob(f, type = 'image/jpeg') { vraiTimeout(() => f(new Blob([photo.suivante], { type })), 0); };
Faux.prototype.scrollIntoView = () => {};
export const boutons = (ou, re) => ou.querySelectorAll('button').filter((b) => re.test(b.textContent));
export const bouton = (ou, re) => boutons(ou, re)[0];
export const texteDe = (ou) => ou.textContent.replace(/\s+/g, ' ').trim();
