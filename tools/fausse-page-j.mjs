// fausse-page-j.mjs — petite fausse page, fausse mémoire et faux lecteurs, pour tools/test-reponses-j.mjs (même modèle que test-lot-al-a13.mjs).
// Node seul, sans dépendance. Le journal garde ce qui est vraiment dit : un son enregistré (voix « dr » ou « fr ») ou la voix du téléphone.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = process.env.RACINE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------- Temps rapide : 20 fois plus vite ----------
const [vraiTimeout, vraiInterval] = [setTimeout, setInterval];
globalThis.setTimeout = (f, ms = 0, ...a) => vraiTimeout(f, ms / 20, ...a);
globalThis.setInterval = (f, ms = 0, ...a) => vraiInterval(f, ms / 20, ...a);
// Une seule heure d'essai : « Date.now() » et « new Date() » avancent ensemble. Avant, seule la première avançait : lancé le soir, un essai qui écrit une note
// « aujourd'hui » la datait de demain, et il devenait rouge selon l'heure de la journée (vu le 01/01/2027 à 17 h 43). L'essai commence toujours à 6 heures.
const VraieDate = globalThis.Date; const vraieHeure = VraieDate.now; let avance = new VraieDate().setHours(6, 0, 0, 0) - vraieHeure(); let parcouru = 0;
globalThis.Date = new Proxy(VraieDate, { construct: (cible, valeurs, neuf) => Reflect.construct(cible, valeurs.length ? valeurs : [cible.now()], neuf) });
Date.now = () => vraieHeure() + avance; const chrono = performance.now.bind(performance); performance.now = () => chrono() + parcouru;
export const avancerHeure = (ms) => { avance += ms; parcouru += ms; }; export const heureAvancee = () => parcouru; // un doigt ne touche pas l'image dans la demi-seconde où elle arrive
const DUREE_MS = 2; // un faux son dure 2 ms
export const attendre = (ms) => new Promise((ok) => { vraiTimeout(ok, ms); });
export const jusque = async (test, ms = 2500) => { for (const fin = Date.now() + ms; Date.now() < fin;) { if (await test()) return true; await attendre(2); } return false; };

// ---------- Fausse page ----------
const camel = (k) => k.replace(/-(\w)/g, (_, c) => c.toUpperCase());
class Faux extends EventTarget {
  constructor(tag) { super(); this.tagName = String(tag).toUpperCase(); this.nodeName = this.tagName; this.childNodes = []; this.parentElement = null; this.attrs = new Map(); this.dataset = {}; this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } }; this.className = ''; this.texte = ''; this.valeur = null; this.disabled = false; this.hidden = false; this.open = false; }
  get children() { return this.childNodes.filter((c) => c.tagName !== '#TEXT'); }
  get firstChild() { return this.childNodes[0] || null; }
  get parentNode() { return this.parentElement; }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return [document, document.body, document.documentElement].includes(n); }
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
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'class') this.className = String(v); else if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = String(v); else if (k === 'value') this.value = String(v); else if (k === 'checked') this.checked = true; }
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
  scrollIntoView() {}
  getContext() { return new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' ? (x, y, w, ht) => ({ data: new Uint8ClampedArray(w * ht * 4) }) : () => ({ addColorStop() {} })), set: () => true }); }
  focus() {}
  click() { if (this.disabled) return; const e = { target: this, preventDefault() {}, stopPropagation() { this.stop = true; } }; for (let n = this; n && !e.stop; n = n.parentElement) { n.onclick?.(e); n.dispatchEvent(new Event('click')); } }
  showModal() { this.open = true; }
  close() { if (!this.open) return; this.open = false; this.dispatchEvent(new Event('close')); }
}
const poser = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
for (const k of ['Node', 'Element', 'HTMLElement']) poser(k, Faux);
poser('DocumentFragment', class {}); poser('Document', class {});
const doc = new Faux('#document');
Object.assign(doc, { createElement: (t) => new Faux(t), createElementNS: (_, t) => new Faux(t), createTextNode: (t) => { const n = new Faux('#text'); n.texte = String(t); return n; }, importNode: (n) => n, getElementById: () => null, createTreeWalker: () => ({ nextNode: () => null }), hidden: false, visibilityState: 'visible' });
poser('MutationObserver', class { observe() {} disconnect() {} takeRecords() { return []; } }); poser('NodeFilter', {}); poser('getComputedStyle', () => ({ transform: 'none' }));
for (const k of ['ResizeObserver', 'IntersectionObserver']) poser(k, class { observe() {} unobserve() {} disconnect() {} });
poser('document', doc);
doc.documentElement = new Faux('html'); doc.body = new Faux('body'); doc.documentElement.append(doc.body); doc.append(doc.documentElement);
poser('DOMParser', class { parseFromString(texte) {
  const svg = new Faux('svg'); svg.dessin = texte; // un dessin : seules ses formes nommées (class="…") existent
  for (const [, tag, cls] of texte.matchAll(/<(\w+)[^>]*? class="([^"]+)"/g)) { const f = new Faux(tag); f.className = cls; svg.append(f); }
  return { querySelector: () => null, documentElement: svg, body: new Faux('body') };
} });
poser('navigator', { userAgent: 'Node', onLine: true, maxTouchPoints: 0 });
poser('window', globalThis); poser('CSS', { escape: (s) => String(s) }); poser('location', { href: 'http://localhost/', search: '', hash: '' });
const cible = new EventTarget(); for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent']) poser(k, cible[k].bind(cible));
poser('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
poser('requestAnimationFrame', (f) => vraiTimeout(() => f(performance.now()), 1)); poser('cancelAnimationFrame', clearTimeout);
const memoire = new Map(); poser('localStorage', { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, String(v)), removeItem: (k) => memoire.delete(k) });

// ---------- Fausse base ----------
poser('IDBRequest', class {});
export const tables = new Map();
let refuser = false; // vrai = la mémoire du téléphone est pleine
const table = (nom, mode) => {
  if (!tables.has(nom)) tables.set(nom, new Map());
  const t = tables.get(nom); const req = (result) => { const r = Object.assign(new IDBRequest(), { result }); queueMicrotask(() => r.onsuccess?.({ target: r })); return r; };
  const ecrire = (f) => { if (refuser) throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); assert.equal(mode, 'readwrite'); return req(f()); };
  const copie = (x) => (x && typeof x === 'object' ? { ...x } : x);
  return { put: (v, k) => ecrire(() => { t.set(k ?? v.id ?? v.key, copie(v)); }), add: (v, k) => ecrire(() => { t.set(k ?? v.id ?? v.key, copie(v)); }), delete: (k) => ecrire(() => { t.delete(k); }), clear: () => ecrire(() => t.clear()),
    get: (k) => req(copie(t.get(k))), getAll: () => req([...t.values()].map(copie)), getAllKeys: () => req([...t.keys()]), count: () => req(t.size), index: (champ) => ({ getAll: (v) => req([...t.values()].filter((x) => x[champ] === v).map(copie)) }) };
};
poser('indexedDB', { open: () => { const r = { result: { objectStoreNames: { contains: () => true }, close() {}, transaction: (nom, mode) => {
  let annulee = false; const tr = { objectStore: (n) => table(n, mode), abort() { annulee = true; } }; vraiTimeout(() => (annulee ? tr.onabort?.() : tr.oncomplete?.()), 0); return tr;
} } }; vraiTimeout(() => r.onsuccess(), 0); return r; } });

// ---------- Faux lecteurs : le journal garde ce qui est vraiment dit ----------
export const journal = [];
const enCours = new Set(); // ce qui parle en ce moment : un son qui part par-dessus un autre porte « dessus »
// SONS_EN_PLUS = {"dr":{"id":"texte"}} : des sons qui n'existent pas encore, comme s'ils venaient d'arriver.
export const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'voix/index.json'), 'utf8'));
const enPlus = JSON.parse(process.env.SONS_EN_PLUS || '{}');
for (const [l, sons] of Object.entries(enPlus)) for (const [id, texte] of Object.entries(sons)) { if (texte) index[l][id] = texte; else delete index[l][id]; } // null : comme si ce son n'était pas là
const lus = new Map();
poser('Audio', class {
  constructor(src = '') { this.src = src; this.paused = true; this.duration = 0.02; }
  addEventListener() {} removeEventListener() {} load() {} removeAttribute() { this.src = ''; }
  play() {
    this.paused = false;
    const m = /voix\/(\w+)\/([^?/]+)\.mp3/.exec(this.src);
    if (m && !lus.has(this.src)) lus.set(this.src, Boolean(enPlus[m[1]]?.[decodeURIComponent(m[2])]) || fs.existsSync(path.join(ROOT, 'voix', m[1], `${decodeURIComponent(m[2])}.mp3`)));
    if (m && !lus.get(this.src)) return Promise.reject(Object.assign(new Error('absent'), { name: 'NotSupportedError' }));
    return Promise.resolve().then(() => {
      if (this.paused) throw Object.assign(new Error('coupé'), { name: 'AbortError' });
      journal.push(m ? { voix: m[1], id: decodeURIComponent(m[2]), texte: index[m[1]][decodeURIComponent(m[2])], volume: this.volume } : { voix: 'famille', texte: this.src });
      journal.at(-1).dessus = [...enCours].some((x) => x !== this); enCours.add(this);
      this.onplaying?.(); vraiTimeout(() => { enCours.delete(this); if (!this.paused) { this.paused = true; this.onended?.(); } }, DUREE_MS);
    });
  }
  pause() { this.paused = true; enCours.delete(this); }
});
poser('SpeechSynthesisUtterance', class { constructor(t) { this.text = t; } });
let parle = null;
poser('speechSynthesis', { speaking: false, pending: false, addEventListener() {}, resume() {}, cancel() { const u = parle; parle = null; enCours.delete(u); u?.onerror?.({ error: 'canceled' }); },
  getVoices: () => ['fr-FR', 'ar-SA', 'en-GB', 'es-ES'].map((lang) => ({ name: lang, lang, localService: true })),
  speak(u) { parle = u; journal.push({ voix: `téléphone ${u.lang}`, texte: u.text, volume: u.volume, dessus: enCours.size > 0 }); enCours.add(u); u.onstart?.(); vraiTimeout(() => { enCours.delete(u); if (parle === u) { parle = null; u.onend?.(); } }, DUREE_MS); } });
URL.createObjectURL = (b) => `blob:${b.nom || 'x'}`; URL.revokeObjectURL = () => {};
poser('fetch', async (url) => { const f = path.join(ROOT, decodeURIComponent(String(url).split('?')[0].replace(/^\.\//, ''))); if (f.endsWith('voix/index.json')) return new Response(JSON.stringify(index)); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 }); });
export const rejets = []; process.on('unhandledRejection', (e) => rejets.push(e));
