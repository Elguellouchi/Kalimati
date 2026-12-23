#!/usr/bin/env node
/**
 * Lot AL (A07) : ateliers guidés, cahier de vie, cadenas parent, cabinet du praticien, panneau parent, socle clinique.
 * Chaque contrôle porte l'identifiant de l'erreur corrigée. Les écrans sont vraiment ouverts, touchés et écoutés.
 * Sans navigateur : petite fausse page, fausse base, faux lecteurs, faux micro. Le temps passe 20 fois plus vite.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const source = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// ---------- Temps rapide ----------
const [vraiTimeout, vraiInterval] = [setTimeout, setInterval];
globalThis.setTimeout = (f, ms = 0, ...a) => vraiTimeout(f, ms / 20, ...a);
globalThis.setInterval = (f, ms = 0, ...a) => vraiInterval(f, ms / 20, ...a);
const attendre = (ms) => new Promise((ok) => { vraiTimeout(ok, ms); });
// Un enfant laisse au moins une demi-seconde entre deux touchers : sinon le plateau de jeu ne les compte pas.
const vraiNow = Date.now.bind(Date); const vraiChrono = performance.now.bind(performance); let avance = 0; Date.now = () => vraiNow() + avance; performance.now = () => vraiChrono() + avance;
const jusque = async (test, ms = 3000) => { for (const fin = Date.now() + ms; Date.now() < fin;) { if (await test()) return true; await attendre(2); } return false; };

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
const poser = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
for (const k of ['Node', 'Element', 'HTMLElement']) poser(k, Faux);
poser('DocumentFragment', class {}); poser('Document', class {});
const doc = new Faux('#document');
Object.assign(doc, { createElement: (t) => new Faux(t), createElementNS: (_, t) => new Faux(t), createTextNode: (t) => { const n = new Faux('#text'); n.texte = String(t); return n; }, importNode: (n) => n, getElementById: (id) => doc.querySelectorAll(`[id="${id}"]`)[0] || null, hidden: false, visibilityState: 'visible' });
poser('document', doc);
doc.documentElement = new Faux('html'); doc.body = new Faux('body'); doc.documentElement.append(doc.body); doc.append(doc.documentElement);
let dernierDessin = '';
poser('DOMParser', class { parseFromString(texte) {
  dernierDessin = texte;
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

// ---------- Faux lecteurs : le journal garde ce qui est vraiment dit ----------
const journal = [];
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'voix/index.json'), 'utf8'));
const lus = new Map();
poser('Audio', class {
  constructor(src = '') { this.src = src; this.paused = true; this.duration = 0.02; }
  addEventListener() {} removeEventListener() {} load() {} removeAttribute() { this.src = ''; }
  play() {
    this.paused = false;
    const m = /voix\/(\w+)\/([^?/]+)\.mp3/.exec(this.src);
    if (m && !lus.has(this.src)) lus.set(this.src, fs.existsSync(path.join(ROOT, 'voix', m[1], `${decodeURIComponent(m[2])}.mp3`)));
    if (m && !lus.get(this.src)) return Promise.reject(Object.assign(new Error('absent'), { name: 'NotSupportedError' }));
    return Promise.resolve().then(() => {
      if (this.paused) throw Object.assign(new Error('coupé'), { name: 'AbortError' });
      journal.push(m ? { voix: m[1], texte: index[m[1]][decodeURIComponent(m[2])] } : { voix: 'famille', texte: this.src });
      this.onplaying?.(); vraiTimeout(() => { if (!this.paused) { this.paused = true; this.onended?.(); } }, 1);
    });
  }
  pause() { this.paused = true; }
});
poser('SpeechSynthesisUtterance', class { constructor(t) { this.text = t; } });
let parle = null;
poser('speechSynthesis', { speaking: false, pending: false, addEventListener() {}, resume() {}, cancel() { const u = parle; parle = null; u?.onerror?.({ error: 'canceled' }); },
  getVoices: () => ['fr-FR', 'ar-SA', 'en-GB', 'es-ES'].map((lang) => ({ name: lang, lang, localService: true })),
  speak(u) { parle = u; journal.push({ voix: `téléphone ${u.lang}`, texte: u.text }); u.onstart?.(); vraiTimeout(() => { if (parle === u) { parle = null; u.onend?.(); } }, 1); } });
URL.createObjectURL = (b) => `blob:${b.nom || 'x'}`; URL.revokeObjectURL = () => {};
poser('fetch', async (url) => { const f = path.join(ROOT, decodeURIComponent(String(url).split('?')[0].replace(/^\.\//, ''))); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 }); });
// ---------- Faux micro, fausse photo, faux dessin ----------
const pistes = [];
const micro = { delai: 0, refus: false, taille: 5, niveau: 0 };
Object.assign(navigator, { mediaDevices: { getUserMedia: async () => {
  await attendre(micro.delai);
  if (micro.refus) throw Object.assign(new Error('refusé'), { name: 'NotAllowedError' });
  const piste = { live: true, stop() { this.live = false; } }; pistes.push(piste);
  return { getTracks: () => [piste] };
} } });
const microsOuverts = () => pistes.filter((p) => p.live).length;
poser('MediaRecorder', class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['x'.repeat(micro.taille)]) }); this.onstop?.(); } });
poser('AudioContext', class { constructor() { this.state = 'running'; this.currentTime = 0; } resume() { return Promise.resolve(); } createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
  createAnalyser() { return { fftSize: 1024, connect() {}, disconnect() {}, getByteTimeDomainData: (d) => d.fill(128 + micro.niveau) }; }
  createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
  createOscillator() { return { frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {}, disconnect() {} }; } decodeAudioData() { return Promise.reject(new Error('non')); } });
poser('createImageBitmap', async (f) => { if (f.illisible) throw new Error('illisible'); return { width: 10, height: 10, close() {} }; });
poser('Image', class { set src(v) { vraiTimeout(() => this.onerror?.(), 0); } });
const traits = [];
poser('MutationObserver', class { observe() {} disconnect() {} takeRecords() { return []; } });
poser('NodeFilter', { SHOW_ELEMENT: 1, SHOW_TEXT: 4 }); document.createTreeWalker = () => ({ nextNode: () => null });
Faux.prototype.getContext = () => ({ fillRect() {}, drawImage() {}, beginPath() {}, moveTo(x) { traits.push(x); }, lineTo() {}, stroke() {}, arc() {}, fill() {} });
Faux.prototype.toBlob = function toBlob(f) { vraiTimeout(() => f(new Blob(['dessin'])), 0); };
const rejets = []; process.on('unhandledRejection', (e) => rejets.push(e));

// ---------- Application ----------
await mod('modules/storage.js');
const db = await mod('db.js'); const speech = await mod('speech.js');
const { setActiveLang } = await mod('modules/section-i18n.js'); const { setDarijaScript } = await mod('modules/languages.js');
const { loadArabicTexts } = await mod('modules/texte-arabe.js'); const { syncArabicScreen } = await mod('modules/ecran-arabe.js');
const { clinicHome, closeClinic } = await mod('modules/clinique.js'); const { complementAtelier, motAtelier } = await mod('modules/clinic-mots.js');
const { appuiLong, createParentLock } = await mod('modules/parent-lock.js');
const util = await mod('modules/util.js'); const suivi = await mod('modules/followup-schema.js');
const { getErrorLogSnapshot, logDiagnostic, LOG_TYPES } = await mod('modules/error-log.js');
await loadArabicTexts(); setDarijaScript('arabe');

const erreurs = []; let controles = 0;
const verifier = (vrai, message) => { controles += 1; if (!vrai) erreurs.push(message); };
const egal = (a, b, message) => verifier(a === b, `${message} : « ${a} » au lieu de « ${b} »`);
const langue = async (l) => { setActiveLang(l); await syncArabicScreen(l); await speech.loadDefaultVoices(); };
const vue = new Faux('main'); document.body.append(vue);
const boutons = (ou, re) => ou.querySelectorAll('button').filter((b) => re.test(b.textContent));
const bouton = (ou, re) => boutons(ou, re)[0];
const texte = (ou = vue) => ou.textContent.replace(/\s+/g, ' ').trim();
const dits = async (ms = 40) => { await attendre(ms); return journal.splice(0); };
const TUILES = ['daily', 'verbs', 'stop', 'signs', 'life', 'pain', 'draw', 'urgent'];
const ouvrirAteliers = (options = {}) => { closeClinic(); const r = clinicHome({ lang: 'fr', cards: [], parent: true, ...options }); vue.replaceChildren(r); return r; };
const ouvrirAtelier = (id, options = {}) => { const r = ouvrirAteliers(options); r.querySelectorAll('.clinic-tile')[TUILES.indexOf(id)].click(); return r; };
const repondre = (r) => { for (const b of r.querySelectorAll('.choice')) { avance += 600; b.click(); if (r.querySelector('.choice.right')) return; } };
const cadenas = (parent) => document.dispatchEvent(Object.assign(new Event('kalimati-parent'), { detail: { parent, lang: 'fr' } }));
const carte = (n, extra = {}) => ({ id: `m${n}`, fr: `Mot${n}`, dr: `kelma${n}`, ar: `كلمة${n}`, emoji: '🍎', cat: 'test', ...extra });
const DESSIN = /[؀-ۿ]/; const FRANCAIS = /téléphone fr/;

// ---------- 1. Les huit ateliers s'ouvrent, avec un contenu (A07-01) ----------
const cartes = [1, 2, 3, 4, 5, 6].map((n) => carte(n));
for (const lang of ['fr', 'dr', 'ar', 'en']) {
  await langue(lang);
  for (const id of TUILES) {
    const r = ouvrirAtelier(id, { lang, cards: cartes });
    if (id === 'stop') bouton(r, /Commencer/).click();
    await attendre(12);
    const zone = r.querySelector('.clinic-stage');
    const plein = id === 'stop' ? r.querySelector('.clinic-chest').classList.contains('open') && r.querySelector('.clinic-question').textContent.length > 5
      : zone ? zone.querySelectorAll('button').length > 1 : r.querySelectorAll('button, canvas').length > 2;
    verifier(plein, `A07-01 : l'atelier « ${id} » est vide en ${lang}`);
  }
}
verifier(true, '');
await langue('fr');

// ---------- 2. Séance du jour ----------
const lireEtape = (r) => Number(/Étape (\d)/.exec(texte(r))?.[1]);
{ // A07-36 : un mot que les familles ne doivent pas voir n'est jamais proposé, cadenas ouvert ou non
  const non = { lexicon: { owned: true, customized: false, legacy: false, status: 'a-relire' } };
  const liste = [carte(1), carte(2), carte(3, { hidden: true }), carte(4, non), carte(5, non)];
  for (const parent of [true, false]) for (const onlyReviewed of [true, false]) {
    const r = ouvrirAtelier('daily', { cards: liste, parent, onlyReviewed });
    const vus = r.querySelectorAll('.clinic-card .label').map((n) => n.textContent).sort().join(',');
    egal(vus, 'Mot1,Mot2', `A07-36 : mots du jour (adulte ${parent}, relus seulement ${onlyReviewed})`);
  }
}
const allerALaVoix = async () => {
  const r = ouvrirAtelier('daily', { cards: cartes });
  verifier(bouton(r, /Suivant/).hidden, 'A07-26 : « Suivant » attend un peu à l’étape des cartes');
  verifier(await jusque(() => !bouton(r, /Suivant/).hidden, 900), 'A07-26 : « Suivant » arrive sans toucher les cinq cartes');
  bouton(r, /Suivant/).click();
  egal(lireEtape(r), 2, 'séance : étape de l’image');
  repondre(r);
  verifier(await jusque(() => lireEtape(r) === 3, 4000), 'séance : étape de la voix atteinte');
  return r;
};
let r = await allerALaVoix();
verifier(!bouton(r, /Suivant/).hidden, 'A07-26 : « Suivant » est là dès le début de l’étape de la voix');
micro.delai = 30; bouton(r, /Commencer/).click(); await attendre(3);
bouton(r, /Suivant/).click();
egal(lireEtape(r), 4, 'A07-26 : la séance continue sans la voix');
await attendre(60); egal(microsOuverts(), 0, 'A07-27 : micro resté allumé après « Suivant » pendant la demande');
verifier(r.querySelectorAll('.clinic-balloon').length === 3, 'séance : les trois ballons');
r.querySelectorAll('.clinic-balloon').forEach((b) => b.click()); await attendre(20);
egal((await db.getSetting('clinicSeance'))?.day, util.dayKey(), 'séance : gardée au dernier ballon');
r = await allerALaVoix(); bouton(r, /Commencer/).click(); await attendre(3); closeClinic(); vue.replaceChildren();
await attendre(60); egal(microsOuverts(), 0, 'A07-27 : micro resté allumé après avoir quitté l’atelier');
micro.delai = 0; micro.niveau = 90; r = await allerALaVoix(); bouton(r, /Commencer/).click();
verifier(await jusque(() => lireEtape(r) === 4, 9000), 'séance : la voix fait monter le ballon et la séance avance'); egal(microsOuverts(), 0, 'séance : micro refermé après la voix');
micro.niveau = 0; micro.refus = true; r = await allerALaVoix(); bouton(r, /Commencer/).click(); await attendre(20);
verifier(/micro n’est pas disponible/.test(texte(r)) && !bouton(r, /Suivant/).hidden, 'A07-26 : micro refusé, on le dit et on continue'); micro.refus = false;

// ---------- 3. Verbe + 3 compléments (A07-02, 24, 25, 35) ----------
const HABITS = { fr: ['Chaussures', 'Manteau', 'Chapeau', 'Chaussettes', 'Bonnet'] };
const VERBES = ['Je mange', 'Je bois', 'Je joue avec', 'Je mets', 'J’enlève', 'Je touche'];
const vusVerbes = new Set();
for (let i = 0; i < 160 || vusVerbes.size < 6; i += 1) {
  if (i > 900) break;
  closeClinic(); await attendre(2); journal.length = 0; r = ouvrirAtelier('verbs');
  const question = texte(r.querySelector('.clinic-question'));
  const verbe = VERBES.find((v) => question.includes(v)); vusVerbes.add(verbe);
  const images = r.querySelectorAll('.choice .label').map((n) => n.textContent);
  verifier(new Set(images).size === images.length, `A07-02 : deux fois la même image (${images})`);
  if (['Je mets', 'J’enlève'].includes(verbe)) verifier(images.filter((x) => HABITS.fr.includes(x)).length === 1, `A07-02 : « ${question} » a deux vêtements (${images})`);
  if (verbe === 'Je touche') verifier(/Je touche (le nez|l’oreille|le pied)/.test(question), `A07-02 : question ouverte « ${question} »`);
  if (i < 6) { const d = await dits(); verifier(d.length > 0 && d[0].texte.startsWith(verbe), `A07-24 : question non dite (${verbe} / ${d[0]?.texte})`); }
}
verifier(VERBES.every((v) => vusVerbes.has(v)), 'les six verbes ont été vus');
async function reponse(lang) { // ouvre, écoute la question, répond juste, écoute la phrase
  journal.length = 0; r = ouvrirAtelier('verbs', { lang });
  const question = texte(r.querySelector('.clinic-question')).replace('🔊', '').trim();
  const avant = await dits();
  repondre(r);
  return { question, avant, apres: await dits(90) };
}
for (const lang of ['fr', 'dr', 'ar', 'en', 'tr']) {
  await langue(lang);
  for (let i = 0; i < 7; i += 1) {
    const { question, avant, apres } = await reponse(lang); const tout = [...avant, ...apres];
    verifier(avant.length > 0, `A07-24 : question muette en ${lang} (${question})`);
    if (lang === 'fr') verifier(apres.some((d) => /^(Je|J’)/.test(d.texte)) && !apres.some((d) => /avec avec|^(Manger|Boire|Jouer|Mettre|Enlever|Toucher) /.test(d.texte)), `A07-25 : phrase dite différente (${JSON.stringify(apres)})`);
    if (['dr', 'ar'].includes(lang)) verifier(tout.every((d) => !FRANCAIS.test(d.voix) && DESSIN.test(d.texte)), `verbes : français entendu en ${lang} (${JSON.stringify(tout)})`);
    if (lang === 'dr') verifier(apres.some((d) => d.voix === 'dr' && /^كا/.test(d.texte)), `A07-25 : la phrase enregistrée doit rester (${JSON.stringify(apres)})`);
    if (lang === 'en') verifier(apres.some((d) => d.voix === 'téléphone en-GB' && d.texte.startsWith('I ')) && !/Je |Manger/.test(question), `A07-35 : ${question} / ${JSON.stringify(apres)}`);
  }
}
for (const lang of ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh']) {
  for (const v of ['eat', 'drink', 'play', 'put', 'takeoff', 'touch']) for (const n of [0, 1, 2]) verifier(complementAtelier(lang, v, n), `A07-35 : fin de phrase absente ${lang} ${v} ${n}`);
  verifier(['Chaussures', 'Casque', 'Docteur', 'Malade', 'Pain', 'Aide-moi', 'Fini'].every((m) => motAtelier(m, lang) !== m), `A07-35 : mot resté en français en ${lang}`);
}

// ---------- 4. OK Stop (A07-64, 68), douleur (A07-32, 33, 35), cartes d'urgence (A07-34, 35) ----------
await langue('fr'); journal.length = 0;
r = ouvrirAtelier('stop'); bouton(r, /Commencer/).click();
verifier(await jusque(() => r.querySelector('.clinic-chest').classList.contains('closed'), 3000), 'OK Stop : le coffre se ferme');
verifier(await jusque(() => journal.length > 0, 400), 'A07-68 : la fermeture n’est pas dite');
egal(journal[0]?.texte, 'Coffre fermé : on s’arrête.', 'A07-64 : texte envoyé à la voix');
for (const lang of ['dr', 'ar', 'en', 'fr']) {
  await langue(lang); journal.length = 0;
  r = ouvrirAtelier('pain', { lang });
  const zones = r.querySelectorAll('.clinic-card');
  verifier(!texte(r).includes('🫀'), 'A07-32 : le ventre montré par un cœur');
  zones[0].click(); await dits(); const forces = r.querySelectorAll('.clinic-face');
  for (const n of [0, 1, 2, 3, 4]) {
    r = ouvrirAtelier('pain', { lang }); r.querySelectorAll('.clinic-card')[0].click(); await dits();
    const face = r.querySelectorAll('.clinic-face')[n]; const ecrit = face.querySelector('small').textContent; face.click();
    const d = await dits(60); const son = d.map((x) => x.texte).join(' ');
    verifier(son.replace(/[.\s]+/g, ' ').includes(ecrit), `A07-33 (${lang}) : écrit « ${ecrit} », dit « ${son} »`);
    if (lang === 'dr') verifier(d.every((x) => x.voix === 'dr'), `douleur en darija : une vraie voix pour chaque mot (${JSON.stringify(d)})`);
    if (lang === 'en') verifier(d.every((x) => x.voix === 'téléphone en-GB') && !/J’ai mal|C’est/.test(son), `A07-35 : ${son}`);
  }
  verifier(forces.length === 5, 'cinq forces');
  r = ouvrirAtelier('urgent', { lang }); const liste = r.querySelectorAll('.clinic-urgent-card'); verifier(liste.length === 24, '24 cartes');
  journal.length = 0;
  for (const b of liste) {
    b.click(); const d = await dits(14); const ecrit = b.querySelector('.label').textContent;
    if (lang === 'ar') verifier(d[0]?.texte === ecrit, `A07-34 : écrit « ${ecrit} », dit « ${d[0]?.texte} »`);
    if (lang === 'en') verifier(d[0]?.voix === 'téléphone en-GB' && d[0].texte === ecrit, `A07-35 : urgence « ${ecrit} » / ${JSON.stringify(d)}`);
  }
}

// ---------- 5. Cahier de vie et ardoise (A07-28, 29, 30, 31, 37, 60, 61, 65, 71) ----------
// 11.07 (réponse 51 d'Aziz) : une page par jour. Chaque moment a sa ligne du jour, « repas:AAAA-MM-JJ », et non plus « repas ».
await langue('fr');
const repasDuJour = `repas:${util.dayKey()}`;
const urls = new Set(); URL.createObjectURL = () => { const u = `blob:${Math.random()}`; urls.add(u); return u; }; URL.revokeObjectURL = (u) => urls.delete(u);
const moment = (n = 0) => r.querySelectorAll('.clinic-life')[n];
const voix = (n = 0) => boutons(moment(n), /Ma voix|Enregistrement/)[0];
const cahier = async (options) => { r = ouvrirAtelier('life', options); await jusque(() => moment()); return r; };
const envoyerPhoto = (n, photo) => { const champ = moment(n).querySelector('input'); champ.files = [photo]; champ.onchange(); };
await cahier();
micro.taille = 0; voix().click(); await attendre(5); egal(voix().textContent, '⏺ Enregistrement… touche pour arrêter.', 'enregistrement commencé');
voix().click(); await attendre(20);
verifier(voix().textContent === '🎙️ Ma voix' && texte(r).includes('Rien entendu'), 'A07-29 : après un son vide, le bouton repart et le message le dit');
micro.taille = 5; micro.delai = 25; voix().click(); voix().click(); verifier(voix().disabled, 'A07-28 : bouton fermé pendant la demande'); voix(1).click(); await attendre(60);
egal(microsOuverts(), 1, 'A07-28 : un seul micro'); micro.delai = 0;
envoyerPhoto(0, new Blob(['photo'])); await attendre(30); voix().click(); await attendre(40);
let page = await db.getLifeBook(repasDuJour);
verifier(page?.photoBlob && page?.audioBlob?.size === 5, 'A07-71 : la photo ajoutée pendant l’enregistrement est perdue'); egal(microsOuverts(), 0, 'micro refermé');
envoyerPhoto(0, Object.assign(new Blob(['?']), { illisible: true })); await attendre(30);
verifier(texte(r).includes('Cette image n’a pas pu être lue'), 'A07-60 : photo illisible sans message');
verifier(getErrorLogSnapshot().some((e) => JSON.stringify(e).includes('life_photo_failed')), 'A07-60 : absente du journal');
const zone = moment().querySelector('textarea'); zone.value = 'des pâtes avec Mamie'; cadenas(false);
verifier(!r.querySelector('textarea') && !voix(), 'A07-37 : boutons de l’adulte encore là, cadenas fermé'); await attendre(30);
page = await db.getLifeBook(repasDuJour); egal(page.text, 'des pâtes avec Mamie', 'A07-37 : texte tapé juste avant de fermer');
verifier(page.photoBlob && page.audioBlob, 'A07-71 : le texte garde la photo et la voix'); verifier(texte(r).includes('des pâtes avec Mamie'), 'texte montré à l’enfant');
cadenas(true); await attendre(10); verifier(r.querySelector('textarea'), 'A07-37 : cadenas ouvert sur place, les boutons arrivent');
voix().click(); await attendre(5); cadenas(false); await attendre(30); egal(microsOuverts(), 0, 'A07-37 : micro ouvert après avoir fermé le cadenas');
cadenas(true); await attendre(10); voix().click(); closeClinic(); vue.replaceChildren(); await attendre(30); egal(microsOuverts(), 0, 'A07-28 : micro ouvert après avoir quitté');
egal(urls.size, 0, 'A07-61 : photos restées en mémoire');
putHook = (nom) => { if (nom === 'life_book') throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); };
await cahier(); envoyerPhoto(1, new Blob(['photo'])); await attendre(30); verifier(texte(r).includes('Pas enregistré. Réessayez.') && !texte(r).includes('Gardé'), 'mémoire pleine : jamais un faux « gardé »'); putHook = null;
for (const lang of ['dr', 'ar', 'en']) {
  await langue(lang); await cahier({ lang }); journal.length = 0; bouton(moment(), /🔊/).click();
  const d = await dits(80); verifier(d.length >= 2 && d.at(-1).texte.includes('pâtes'), `A07-30 : bouton muet en ${lang} (${JSON.stringify(d)})`);
}
await langue('fr'); r = ouvrirAtelier('draw'); const toile = r.querySelector('canvas'); toile.width = 900; toile.height = 620;
const doigt = (type, id, x, premier = false) => toile[`onpointer${type}`]({ pointerId: id, isPrimary: premier, clientX: x, clientY: 10 });
bouton(r, /Garder/).click(); await attendre(10); verifier(!(await db.getAllLifeBook()).some((x) => x.slot.startsWith('dessin')), 'ardoise vide : rien à garder');
doigt('down', 1, 10, true); doigt('move', 1, 12); traits.length = 0; doigt('down', 2, 90); doigt('move', 2, 91); doigt('move', 1, 14); doigt('up', 2, 91); doigt('move', 1, 15);
egal(traits.length, 2, 'A07-65 : le deuxième doigt trace'); doigt('up', 1, 15);
bouton(r, /Garder/).click(); await attendre(20); bouton(r, /Garder/).click(); await attendre(20); doigt('down', 1, 20, true); doigt('up', 1, 20); bouton(r, /Garder/).click(); await attendre(20);
egal((await db.getAllLifeBook()).filter((x) => x.slot.startsWith('dessin-')).length, 2, 'A07-31 : deux dessins gardés, sans doublon');
await db.putLifeBook({ slot: 'dessin', updatedAt: 1, photoBlob: new Blob(['ancien']) });
// 11.07 (réponse 51) : les dessins du jour sont sur la page du jour ; l'ancien, sans jour, est sur « Ancienne page ».
await cahier({ parent: false }); egal(moment(3)?.querySelectorAll('img').length, 2, 'A07-31 : les dessins du jour visibles dans le cahier');
bouton(r, /Page d’avant/).click(); await jusque(() => texte(r).includes('Ancienne page')); egal(moment(3)?.querySelectorAll('img').length, 1, 'A07-31 : l’ancien dessin aussi, sur sa page');
closeClinic(); vue.replaceChildren();

// ---------- 6. Cadenas parent (A07-03, 41, 42) ----------
const lock = new Faux('button'); lock.setAttribute('id', 'lock'); document.body.append(lock);
const etat = { parent: false, lang: 'fr' }; createParentLock({ state: etat, renderAll() {} }).setupLock();
const sur = (el, type, extra = {}) => el.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, isPrimary: true, ...extra }));
sur(lock, 'pointerdown'); sur(lock, 'pointerdown', { pointerId: 2, isPrimary: false }); await attendre(10); sur(lock, 'pointerup'); sur(lock, 'pointerup', { pointerId: 2 }); await attendre(220);
egal(etat.parent, false, 'A07-03 : deux doigts posés un instant ouvrent le mode adulte');
sur(lock, 'pointerdown'); await attendre(100); sur(lock, 'pointerup'); await attendre(120); egal(etat.parent, false, 'cadenas : 2 secondes ne suffisent pas');
sur(lock, 'pointerdown'); const feuille = document.getElementById('hold-sheet'); verifier(/Restez appuyé/.test(feuille.textContent), 'feuille en français');
await attendre(260); egal(etat.parent, true, 'cadenas : 3 secondes ouvrent'); sur(lock, 'pointerup'); lock.click(); egal(etat.parent, true, 'A07-41 : garder le doigt longtemps referme');
await attendre(120); avance += 2000; lock.click(); egal(etat.parent, false, 'cadenas : un toucher referme');
etat.lang = 'dr'; sur(lock, 'pointerdown'); verifier(/بقاو ضاغطين/.test(feuille.textContent), 'A07-42 : feuille restée en français'); sur(lock, 'pointerup');
sur(lock, 'keydown', { key: 'Enter' }); await attendre(200); egal(etat.parent, true, 'cadenas : Entrée gardée 3 secondes'); const rep = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Enter', repeat: true }); lock.dispatchEvent(rep); verifier(rep.defaultPrevented, 'A07-41 : la répétition d’Entrée referme');
{ // le démarrage d'un professionnel
  const { createProfileJourney } = await mod('modules/profile-journey.js'); const { ONBOARDING_KEY } = await mod('modules/onboarding.js');
  for (const [profil, depart, adulte] of [['ortho', 'cabinet', true], ['ecole', 'grille', false]]) {
    const app = { state: { parent: false, lang: 'fr' }, espaces: [], nav: { openScreen: (f) => vue.replaceChildren(f()), back() {} }, homeScreen() {}, renderAll() {}, openSpace(e) { this.espaces.push(e); }, setLang: async () => {} };
    await createProfileJourney(app).open(profil); vue.querySelector('[data-profile-lang="fr"]').click();
    vue.querySelector(`[data-dest="${depart}"]`).click(); vue.querySelector('[id="profile-next"]').click();
    const fin = vue.querySelector('[id="profile-finish"]'); fin.click(); await attendre(20);
    if (!adulte) { egal(app.state.parent, false, `départ ${depart} : reste en mode enfant`); verifier(app.espaces.length === 1, `départ ${depart} : un toucher suffit`); continue; }
    egal(app.state.parent, false, 'A07-03 : un simple toucher ouvre le mode adulte'); verifier(/Restez appuyé 3 secondes/.test(texte()), 'A07-03 : le geste est expliqué');
    sur(fin, 'pointerdown'); await attendre(200); sur(fin, 'pointerup'); await attendre(20);
    verifier(app.state.parent && app.espaces.length === 1 && (await db.getSetting(ONBOARDING_KEY)) === true, 'A07-03 : garder 3 secondes ouvre le cabinet');
  }
}
{ let n = 0; const b = new Faux('button'); document.body.append(b); appuiLong(b, { ouvrir: () => { n += 1; } }); sur(b, 'pointerdown'); sur(b, 'blur'); await attendre(200); egal(n, 0, 'cadenas : quitter le bouton arrête le geste'); }

// ---------- 7. Fiches et cabinet ----------
const jour = util.dayKey(); const J = (n) => util.addDays(jour, n);
const fiche = (code, day, autonomy, extra = {}) => suivi.normalizeFollowup({ kind: 'kalimati-followup', v: 1, code, day, ageBand: '4 à 6 ans', autonomy, totals: { trials: 20, scored: 20, plus: 10, prompt: 5, minus: 5, activeDays: 5, lastDay: day },
  goals: [{ id: 'B.3', status: 'progress', pct: 50, count: 8 }], days: [{ day, trials: 5, autonomy }], intervenants: [], environments: [], prompts: {}, routines: {}, abc: {}, ortho: {}, atec: null, ...extra });
const dossier = (code, label, snapshots) => ({ code, label, emoji: '🦊', createdDay: '2025-12-01', updatedDay: null, snapshots });
const rang = (avant, apres) => suivi.weatherBetween(fiche('KALI-AAAA', jour, apres), avant === null ? null : fiche('KALI-AAAA', J(-7), avant));
verifier(JSON.stringify(rang(80, 60)) !== JSON.stringify(rang(60, 60)), 'A07-16 : une baisse de 20 points change la météo');
egal(suivi.summaryOf(fiche('KALI-AAAA', jour, null)).autonomy, null, 'autonomie inconnue : jamais 0');
verifier(suivi.isFutureDay(J(5)) && !suivi.isFutureDay(jour), 'A07-57 : fiche datée du futur');
egal(suivi.latestCard({ snapshots: [fiche('KALI-AAAA', jour, 50), fiche('KALI-AAAA', J(40), 10)] }).day, jour, 'A07-57 : une fiche du futur déjà rangée ne cache pas la vraie dernière');
{ // A07-22 : un seul cabinet ; les dossiers rangés chez un autre enfant par une ancienne version sont ramenés, puis retirés de là
  globalThis.KalimatiStorage.setItem('kalimati-children', JSON.stringify([{ id: 'main', name: 'Un', emoji: '🙂' }, { id: 'c1234', name: 'Deux', emoji: '🙂' }]));
  fakeBase('kalimati-child-c1234').createObjectStore('followups', { keyPath: 'code' }); const chezDeux = bases.get('kalimati-child-c1234').stores.get('followups').rows;
  chezDeux.set('KALI-AAAA', dossier('KALI-AAAA', 'Coopération', [fiche('KALI-AAAA', J(-6), 55)])); chezDeux.set('KALI-EEEE', dossier('KALI-EEEE', 'Epsilon', []));
  await db.putFollowup(dossier('KALI-AAAA', 'Coopération', [fiche('KALI-AAAA', J(-5), 60)]));
  putHook = (nom) => { if (nom === 'followups') throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); };
  egal((await db.getAllFollowups()).length, 1, 'A07-22 : mémoire pleine, on lit quand même'); egal(chezDeux.size, 2, 'A07-22 : rien n’est retiré avant d’être écrit ailleurs'); putHook = null;
  const tous = await db.getAllFollowups(); egal(tous.map((x) => x.code).sort().join(), 'KALI-AAAA,KALI-EEEE', 'A07-22 : dossiers des autres enfants'); egal(chezDeux.size, 0, 'A07-22 : anciens dossiers rangés');
  egal(tous.find((x) => x.code === 'KALI-AAAA').snapshots.map((x) => x.day).join(), [J(-6), J(-5)].join(), 'A07-22 : fiches réunies, aucune perdue');
  await db.deleteFollowup('KALI-EEEE');
}
await db.putFollowup(dossier('KALI-BBBB', 'Beta', [fiche('KALI-BBBB', J(-8), 80), fiche('KALI-BBBB', jour, 60)]));
await db.putFollowup(dossier('KALI-DDDD', 'Delta', [fiche('KALI-DDDD', jour, null)]));
const { cabinetScreen } = await mod('modules/cabinet.js');
let cab; const cabinet = async () => { cab = cabinetScreen({ parent: true, onClose() {} }); vue.replaceChildren(cab); await jusque(() => cab.querySelector('.cab-patient, .cab-empty')); return cab; };
const lignes = () => cab.querySelectorAll('.cab-patient').map((b) => /KALI-\w{4}/.exec(b.textContent)?.[0]);
const ouvrir = (code) => cab.querySelectorAll('.cab-patient').find((b) => b.textContent.includes(code)).click();
const retour = () => cab.querySelectorAll('button').find((b) => b.getAttribute('aria-label') === 'Retour au cabinet').click();
await cabinet();
const cherche = cab.querySelector('[type="search"]'); cherche.value = 'cooperation'; cherche.oninput({ target: cherche }); await attendre(20);
egal(lignes().join(), 'KALI-AAAA', 'A07-73 : recherche sans accent'); ouvrir('AAAA'); verifier(/suivi depuis décembre 2025/.test(texte()), 'A07-75 : l’année du suivi');
retour(); egal(cab.querySelector('[type="search"]').value, 'cooperation', 'A07-05 : le champ garde la recherche'); egal(lignes().join(), 'KALI-AAAA', 'A07-05 : et la liste la suit');
await cabinet(); ouvrir('DDDD'); verifier(!/\b0\s?%/.test(texte(cab.querySelector('.cab-summary') || cab)) && texte().includes('—'), 'autonomie inconnue : « — », jamais 0 %'); retour();
ouvrir('AAAA'); bouton(cab, /Exporter la fiche/).click(); await attendre(5); retour(); ouvrir('BBBB'); verifier(!/export|Export.*prêt/.test(cab.querySelector('[role="status"]')?.textContent || ''), 'A07-06 : message d’un autre dossier'); retour();
ouvrir('AAAA'); bouton(cab, /Séances/).click(); cab.querySelector('[data-lotaa="fiche-import"]').click();
const coller = async (contenu) => { cab.querySelector('textarea').value = JSON.stringify(contenu); bouton(cab, /Importer le contenu collé/).click(); await attendre(30); };
await coller(fiche('KALI-CCCC', jour, 40)); verifier(/porte le code KALI-CCCC, pas KALI-AAAA/.test(texte()) && !(await db.getFollowup('KALI-CCCC')), 'A07-08 : fiche d’un autre code rangée sans demander');
bouton(cab, /Annuler/).click(); verifier(/n’a pas été ajoutée/.test(texte()), 'A07-08 : annuler'); await coller(fiche('KALI-CCCC', jour, 40)); bouton(cab, /Créer le dossier KALI-CCCC/).click();
verifier(await jusque(() => db.getFollowup('KALI-CCCC')), 'A07-08 : créer le dossier sur demande');
const { nextChildNumber } = await mod('modules/pro-backend.js'); egal(nextChildNumber([{ label: 'Enfant 1' }, { label: 'Enfant 3' }]), 4, 'A07-17 : numéro déjà donné');
const { sparkline } = await mod('modules/cabinet-charts.js'); egal(((sparkline([10, null, 20, null, 30]), dernierDessin).match(/<circle/g) || []).length, 4, 'A07-12 : un point par jour noté');

// ---------- 8. Plan de période (A07-23, 48, 49, 50, 51) ----------
const { planPanel } = await mod('modules/cabinet-plan-picker.js'); const { sendPlanButton, planImportBox } = await mod('modules/cabinet-plan.js'); const { normalizeBrief } = await mod('modules/brief-data.js');
const resume = normalizeBrief({ v: 1, focus: [{ goalId: 'B.3', freq: '1_jour', place: 'maison' }], pinned: [] });
const panneau = async () => { const s = planPanel({ code: 'KALI-AAAA', latest: { brief: resume, goals: [] } }); vue.replaceChildren(s); await attendre(20); s.querySelector('[data-lotaa="plan-toggle"]').click(); return s; };
let plan = await panneau(); egal(plan.querySelectorAll('.cab-plan-goal').length, 1, 'plan : objectif repris de la fiche');
plan.querySelector('[data-lotaa="plan-goal-remove"]').click(); plan.querySelector('.cab-plan-save').click(); await attendre(20); plan = await panneau();
egal(plan.querySelectorAll('.cab-plan-goal').length, 0, 'A07-23 : un plan vidé exprès se remplit de nouveau');
vue.replaceChildren(sendPlanButton({ code: 'KALI-AAAA', latest: null })); bouton(vue, /./).click(); await attendre(10); verifier(/Choisissez d’abord un objectif/.test(texte()), 'plan sans objectif : dit');
const boite = planImportBox({}); vue.replaceChildren(boite); const recu = boite.querySelector('input');
const recevoir = async (contenu, nom = 'plan.json') => { recu.files = [Object.assign(new Blob([typeof contenu === 'string' ? contenu : JSON.stringify(contenu)]), { name: nom })]; await recu.onchange({ target: recu }); await attendre(20); return texte(); };
const invalide = await recevoir('pas un plan'); const trop = await recevoir({ kind: 'kalimati-plan', v: 99, day: jour, focus: [], pinned: [] });
verifier(invalide !== trop && !/undefined/.test(invalide + trop), `A07-49 : un plan trop récent a le même message (${trop.slice(-120)})`);

// ---------- 9. Panneau parent (A07-43 à 47) et socle clinique (A07-38, 39, 69) ----------
document.body.append(Object.assign(new Faux('div'), {})); const barre = document.body.children.at(-1); barre.setAttribute('id', 'parent-bar');
const age = new Faux('span'); age.setAttribute('id', 'backup-age'); age.textContent = '⚠️ Jamais sauvegardé sur ce téléphone.'; barre.append(age);
const { setupParentHub } = await mod('modules/parent-hub.js'); const { profile } = await mod('modules/aba.js');
setupParentHub(); const resumeSauvegarde = barre.querySelectorAll('.hub-section').find((s) => s.dataset.hub === 'sauvegarde').querySelector('.hub-note').textContent;
egal(resumeSauvegarde, 'Jamais sauvegardé sur ce téléphone.', 'A07-46 : signe invisible devant le résumé');
profile.name = 'Test'; cadenas(true); verifier(/^Test · /.test(barre.querySelector('.hub-screen-sub').textContent), 'A07-43 : le prénom n’est pas suivi'); profile.name = '';
egal(barre.querySelector('.hub-back').getAttribute('aria-label'), 'Fermer les réglages', 'A07-44'); verifier(!/thème|autres enfants/.test(texte(barre)), 'A07-45 : réglage promis mais absent');
const { externalRequestCount, socleClinicScreen } = await mod('modules/socle-clinic-screen.js');
const requetes = (noms) => { performance.getEntriesByType = () => noms.map((name) => ({ name })); };
requetes(['capacitor://localhost/app.js', 'blob:x', 'https://api.arasaac.org/a']); egal(externalRequestCount().count, 1, 'A07-39 : fichiers de l’appli iPhone comptés comme des requêtes');
const socle = async () => { const s = socleClinicScreen({ back() {} }); vue.replaceChildren(s); await jusque(() => s.querySelectorAll('.socle-row').length === 4); return s.querySelectorAll('.socle-row').map((x) => texte(x)); };
requetes(Array.from({ length: 250 }, () => 'capacitor://localhost/a.js')); let etatSocle = await socle(); verifier(/non mesuré/.test(etatSocle[0]) && !/✓/.test(etatSocle[0]), `A07-39 : liste pleine (${etatSocle[0]})`);
requetes(['https://x.org/a', 'https://x.org/b']); logDiagnostic(LOG_TYPES.JS_RUNTIME, 'essai_grave', { sev: 'error', module: 'x.js' }); etatSocle = await socle();
verifier(!/✓/.test(etatSocle[0]) && /2/.test(etatSocle[0]), 'A07-39 : une coche alors que des requêtes sont parties'); verifier(/à signaler/.test(etatSocle[3]) && !/✓/.test(etatSocle[3]), `A07-38 : ${etatSocle[3]}`);
verifier(etatSocle[2].includes(`version ${db.DB_VERSION} `), 'A07-69 : version de la base');
verifier(/setResourceTimingBufferSize\(5000\)/.test(source('boot-guard.js')), 'A07-39 : boot-guard.js garde 5000 lignes');

// ---------- Fin ----------
egal(rejets.map((e) => e?.message).join(' | '), '', 'erreurs non attrapées');
if (erreurs.length) { console.error(`❌ Lot AL (A07) : ${erreurs.length} défaut(s) sur ${controles} contrôles`); erreurs.slice(0, 25).forEach((e) => console.error(`- ${e}`)); process.exit(1); }
console.log(`✅ Lot AL (A07) : ateliers, cahier de vie, cadenas, cabinet, plan, panneau parent et socle clinique (${controles} contrôles).`);
process.exit(0);
