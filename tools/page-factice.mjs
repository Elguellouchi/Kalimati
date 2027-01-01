// page-factice.mjs — une petite page, une petite voix et une petite mémoire de téléphone, pour essayer les vrais écrans dans Node.
// La même page que tools/test-lot-al-a09.mjs, plus de quoi ouvrir la vraie application (app.js et index.html). Utilisé par tools/test-reponses-p.mjs.
import { readFileSync } from 'node:fs';

const RACINE = new URL('../', import.meta.url);
export const lire = (p) => readFileSync(new URL(p, RACINE), 'utf8');
export const dodo = (ms = 15) => new Promise((r) => { setTimeout(r, ms); });

// ---------- La page factice ----------
class Noeud {
  constructor(type) { this.nodeType = type; this.childNodes = []; this.parentNode = null; }
  get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === document.body; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get firstChild() { return this.childNodes[0] || null; }
  contains(n) { let x = n; while (x) { if (x === this) return true; x = x.parentNode; } return false; }
  append(...l) { for (const brut of l.flat(9)) { if (brut === null || brut === undefined || brut === false) continue; const n = brut instanceof Noeud ? brut : new Texte(brut); if (n.nodeType === 11) { this.append(...n.childNodes); continue; } n.remove(); n.parentNode = this; this.childNodes.push(n); } }
  prepend(...l) { const avant = this.childNodes; this.childNodes = []; this.append(...l); this.childNodes.push(...avant); }
  appendChild(n) { this.append(n); return n; }
  insertBefore(n, avant) { n.remove(); n.parentNode = this; const i = avant ? this.childNodes.indexOf(avant) : -1; this.childNodes.splice(i < 0 ? this.childNodes.length : i, 0, n); return n; }
  before(...l) { for (const n of l) this.parentNode.insertBefore(n, this); }
  after(...l) { const suivant = this.nextSibling; for (const n of l) this.parentNode.insertBefore(n, suivant); }
  get nextSibling() { const l = this.parentNode?.childNodes || []; return l[l.indexOf(this) + 1] || null; }
  get nextElementSibling() { const l = this.parentNode?.children || []; return l[l.indexOf(this) + 1] || null; }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { const l = this.children; return l[l.length - 1] || null; }
  get childElementCount() { return this.children.length; }
  replaceChildren(...l) { for (const n of [...this.childNodes]) n.remove(); this.append(...l); }
  replaceWith(n) { const p = this.parentNode; if (!p) return; const i = p.childNodes.indexOf(this); this.parentNode = null; n.remove?.(); n.parentNode = p; p.childNodes[i] = n; }
  remove() { if (!this.parentNode) return; this.parentNode.childNodes = this.parentNode.childNodes.filter((n) => n !== this); this.parentNode = null; }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(t) { this.replaceChildren(new Texte(t)); }
}
class Texte extends Noeud {
  constructor(t) { super(3); this.nodeValue = String(t); }
  get textContent() { return this.nodeValue; }
}
const CASES = ['checked', 'disabled', 'open', 'hidden'];
class Element extends Noeud {
  constructor(tag) {
    super(1);
    this.tagName = String(tag).toUpperCase(); this.nodeName = this.tagName; this.attrs = {}; this.className = ''; this.dataset = {}; this.ecoute = {}; this.descente = {}; this.tabIndex = 0;
    this.style = { setProperty() {}, getPropertyValue: () => '' };
    const mots = () => this.className.split(/\s+/).filter(Boolean);
    this.classList = { contains: (c) => mots().includes(c), add: (...c) => { this.className = [...new Set([...mots(), ...c])].join(' '); }, remove: (...c) => { this.className = mots().filter((x) => !c.includes(x)).join(' '); }, toggle: (c, on = !mots().includes(c)) => { this.classList[on ? 'add' : 'remove'](c); return on; } };
  }
  get id() { return this.attrs.id || ''; } set id(v) { this.attrs.id = String(v); }
  get options() { return tous(this).filter((n) => n.tagName === 'OPTION'); }
  get selectedOptions() { return this.options.filter((o) => o.value === this.value); }
  get value() { return this.valeur ?? (this.tagName === 'SELECT' ? (this.options.find((o) => 'selected' in o.attrs) || this.options[0])?.value ?? '' : this.tagName === 'TEXTAREA' || this.tagName === 'OPTION' ? this.textContent : ''); }
  set value(v) { this.valeur = String(v); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(v); if (['type', 'value', 'id', 'title'].includes(k)) this[k] = String(v); if (CASES.includes(k)) this[k] = true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f, c) { const table = c === true || c?.capture ? this.descente : this.ecoute; (table[t] ||= new Set()).add(f); } removeEventListener(t, f) { this.ecoute[t]?.delete(f); this.descente[t]?.delete(f); }
  getClientRects() { return this.hidden ? [] : [{ width: 10, height: 10 }]; } getBoundingClientRect() { return { left: 0, top: 0, width: 50, height: 50 }; }
  scrollIntoView() {} focus() { document.activeElement = this; } blur() { document.activeElement = null; }
  closest(sel) { let n = this; while (n) { if (n.nodeType === 1 && egal(n, sel)) return n; n = n.parentNode; } return null; }
  matches(sel) { return egal(this, sel); }
  querySelectorAll(sel) { return tous(this).filter((n) => egal(n, sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  click() { if (!this.disabled) partir(this, 'click'); }
  showModal() { this.open = true; } close() { this.open = false; partir(this, 'close'); }
  play() { this.joue = true; return Promise.resolve(); } pause() { this.joue = false; }
}
const tous = (n) => n.childNodes.flatMap((c) => (c.nodeType === 1 ? [c, ...tous(c)] : []));
const attribut = (n, k) => n.getAttribute(k) ?? (k.startsWith('data-') ? n.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] ?? null : null);
const simple = (n, s) => { // « button.a[b="c"]:not(.d) », sans espace
  const pas = [...s.matchAll(/:not\(([^)]+)\)/g)].some((m) => egal(n, m[1])); const x = s.replace(/:not\([^)]+\)/g, '');
  const tag = /^[a-z][\w-]*/i.exec(x)?.[0]; const corps = x.replace(/\[[^\]]*\]/g, '');
  return !pas && (!tag || n.tagName === tag.toUpperCase()) && [...corps.matchAll(/\.([\w-]+)/g)].every((m) => n.classList.contains(m[1]))
    && [...corps.matchAll(/#([\w-]+)/g)].every((m) => n.attrs.id === m[1])
    && [...x.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every((m) => (CASES.includes(m[1]) ? Boolean(n[m[1]]) : (m[2] === undefined ? attribut(n, m[1]) !== null : attribut(n, m[1]) === m[2])));
};
const egal = (n, sel) => sel.split(',').some((s) => { const [dernier, ...avant] = s.trim().split(/\s*>\s*|\s+/).reverse(); let haut = n; return simple(n, dernier) && avant.every((a) => { haut = haut.parentElement; while (haut && !simple(haut, a)) haut = haut.parentElement; return Boolean(haut); }); });
// Un événement descend de la page à l'élément, puis remonte.
export const partir = (cible, type, plus = {}) => { const e = { type, target: cible, defaultPrevented: false, preventDefault() { e.defaultPrevented = true; }, stopPropagation() { e.arret = true; }, stopImmediatePropagation() { e.arret = true; e.fini = true; }, ...plus }; for (const f of touches[type] || []) if (f.capture) f(e); const chemin = []; for (let n = cible; n; n = n.parentElement) chemin.unshift(n); for (const n of chemin) { if (e.arret) break; for (const f of n.descente?.[type] || []) if (!e.fini) f(e); } for (let n = cible; n && !e.arret; n = n.parentElement) { n[`on${type}`]?.(e); for (const f of n.ecoute?.[type] || []) f(e); } for (const f of touches[type] || []) if (!f.capture && !e.arret) f(e); return e; };
export const poser = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
const touches = {}; const fenetre = {};
const brancher = (table) => ({ addEventListener(t, f, c) { if (c === true || c?.capture) f.capture = true; (table[t] ||= new Set()).add(f); }, removeEventListener(t, f) { table[t]?.delete(f); }, dispatchEvent(e) { for (const f of [...(table[e.type] || [])]) f(e); return true; } });
poser('Node', Noeud); poser('Element', Element); poser('HTMLElement', Element); poser('NodeFilter', { SHOW_TEXT: 4, SHOW_ELEMENT: 1 });
poser('document', {
  body: new Element('body'), head: new Element('head'), documentElement: new Element('html'), hidden: false, visibilityState: 'visible', activeElement: null, title: '',
  createElement: (t) => new Element(t), createTextNode: (t) => new Texte(t), createElementNS: (_, t) => new Element(t), importNode: (n) => n, createDocumentFragment: () => new Noeud(11),
  createTreeWalker(racine) { const l = []; const voir = (n) => { for (const c of n.childNodes) { l.push(c); voir(c); } }; voir(racine); let i = -1; return { currentNode: racine, nextNode() { i += 1; this.currentNode = l[i] || this.currentNode; return l[i] || null; } }; },
  getElementById: (id) => tous(document.body).find((n) => n.attrs.id === id) || null,
  querySelector: (s) => document.body.querySelector(s), querySelectorAll: (s) => document.body.querySelectorAll(s), elementFromPoint: () => null, ...brancher(touches),
});
poser('DOMParser', class {
  parseFromString(texte, type) {
    if (type !== 'text/html') { const svg = new Element('svg'); svg.nodeName = 'svg'; return { documentElement: svg, querySelector: () => null }; }
    const body = new Element('body'); monter(texte, body); return { body };
  }
});
poser('MutationObserver', class { observe() {} disconnect() {} });
poser('requestAnimationFrame', (f) => setTimeout(f, 0)); poser('cancelAnimationFrame', clearTimeout);
poser('getComputedStyle', () => ({ visibility: 'visible', getPropertyValue: () => '' })); poser('innerWidth', 400); poser('innerHeight', 800);
poser('CSS', { escape: String }); poser('matchMedia', () => ({ matches: false, addEventListener() {} }));
poser('window', globalThis); for (const [k, f] of Object.entries(brancher(fenetre))) poser(k, f);
poser('navigator', { userAgent: 'essai', onLine: false }); poser('fetch', async () => { throw new Error('hors ligne'); });
poser('localStorage', { getItem: () => null, setItem() {}, removeItem() {} }); poser('alert', () => {}); poser('print', () => {});
let adresse = 0; URL.createObjectURL = () => `blob:${adresse += 1}`; URL.revokeObjectURL = () => {};
poser('createImageBitmap', async () => ({ width: 10, height: 10 }));
Element.prototype.getContext = () => ({ drawImage() {}, fillRect() {}, getImageData: () => ({ data: new Uint8ClampedArray(64 * 48 * 4).fill(120) }) }); Element.prototype.toBlob = (f) => f(new Blob(['x'], { type: 'image/jpeg' }));

// Ce que l'enfant entend, dans l'ordre : { par: 'téléphone', texte, lang } ou { par: 'son', texte, fichier } (texte écrit dans voix/index.json).
export const entendu = [];
const sons = JSON.parse(lire('voix/index.json'));
const texteDuSon = (adresse) => { const m = /voix\/(fr|dr)\/([^?]+)\.mp3/.exec(adresse); return m ? sons[m[1]]?.[m[2]] ?? `(${m[2]})` : `(${adresse})`; };
let enCours = null;
const finir = () => { if (!enCours) return; const { u, t } = enCours; clearTimeout(t); enCours = null; voix.speaking = false; u.onend?.(); };
const voix = {
  speaking: false, pending: false, addEventListener() {}, resume() {}, cancel: finir, getVoices: () => [{ lang: 'fr-FR', name: 'F' }, { lang: 'ar-MA', name: 'A' }, { lang: 'en-GB', name: 'E' }],
  speak(u) { if (/\p{L}/u.test(u.text)) entendu.push({ par: 'téléphone', texte: String(u.text), lang: u.lang }); voix.speaking = true; enCours = { u, t: setTimeout(finir, 5) }; u.onstart?.(); },
};
poser('speechSynthesis', voix); poser('SpeechSynthesisUtterance', class { constructor(t) { this.text = t; } });
poser('Audio', class {
  constructor(src = '') { this.src = src; this.paused = true; this.currentTime = 0; this.duration = 0.005; this.playbackRate = 1; this.readyState = 4; }
  addEventListener() {} removeEventListener() {} load() {} removeAttribute() { this.src = ''; } pause() { this.paused = true; }
  play() { this.paused = false; if (/voix\//.test(this.src) && !this.muted) entendu.push({ par: 'son', texte: texteDuSon(this.src), fichier: this.src }); if (/^blob:/.test(this.src)) entendu.push({ par: 'parent', texte: this.src }); setTimeout(() => { this.onplaying?.(); setTimeout(() => { if (!this.paused) { this.paused = true; this.onended?.(); } }, 5); }, 0); return Promise.resolve(); }
});

// ---------- La mémoire factice du téléphone ----------
// Une écriture refusée (téléphone plein) annule toute la transaction, comme dans un vrai navigateur : ce qu'elle avait déjà écrit est défait.
export const magasins = {};
class DemandeBase {}
poser('IDBRequest', DemandeBase);
const demande = (tx, action) => { const r = new DemandeBase(); tx.attente += 1; setTimeout(() => { if (tx.fini) return; try { r.result = action(); } catch (e) { tx.fini = true; for (const f of (tx.defaire || []).reverse()) f(); tx.error = e; r.error = e; r.onerror?.({ target: r }); tx.onabort?.(); return; } r.onsuccess?.({ target: r }); tx.attente -= 1; if (!tx.attente) setTimeout(() => { if (!tx.fini && !tx.attente) { tx.fini = true; tx.oncomplete?.(); } }, 0); }, 0); return r; };
const magasin = (nom, tx) => {
  const m = magasins[nom] ||= new Map();
  const lu = { get: (k) => demande(tx, () => m.get(k)), getAll: () => demande(tx, () => [...m.values()]), getAllKeys: () => demande(tx, () => [...m.keys()]), count: () => demande(tx, () => m.size) };
  // Une fiche après l'autre : `continue` redemande la suivante.
  const openCursor = () => { const cles = [...m.keys()]; const r = new DemandeBase(); let i = -1; const suite = () => { const d = demande(tx, () => { i += 1; return i < cles.length ? { key: cles[i], value: m.get(cles[i]), continue: suite } : null; }); d.onsuccess = () => { r.result = d.result; r.onsuccess?.({ target: r }); }; }; suite(); return r; };
  return { ...lu, openCursor, index: () => lu, createIndex() {}, indexNames: { contains: () => true }, delete: (k) => demande(tx, () => { m.delete(k); }),
    put: (v, k) => { return demande(tx, () => { const cle = k ?? v.key ?? v.id; const [avait, avant] = [m.has(cle), m.get(cle)]; m.set(cle, v); (tx.defaire ||= []).push(() => (avait ? Map.prototype.set.call(m, cle, avant) : m.delete(cle))); return k; }); } };
};
poser('indexedDB', { open: () => { const r = {}; r.result = { objectStoreNames: { contains: () => true }, close() {}, transaction: () => { const tx = { attente: 0, objectStore: (nom) => magasin(nom, tx), abort() { if (tx.fini) return; tx.fini = true; setTimeout(() => tx.onabort?.(), 0); } }; return tx; } }; setTimeout(() => r.onsuccess?.(), 0); return r; } });
export const regle = (k) => magasins.settings?.get(k);
export const garder = (k, v) => { (magasins.settings ||= new Map()).set(k, v); };

// ---------- Le micro ----------
export const micro = { taille: 4000 };
navigator.mediaDevices = { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) };
poser('MediaRecorder', class {
  constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; }
  start() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['v'.repeat(micro.taille)], { type: 'audio/webm' }) }); this.onstop?.(); }
});
poser('FileReader', class { readAsDataURL(b) { b.arrayBuffer().then((x) => { this.result = `data:${b.type || 'application/octet-stream'};base64,${Buffer.from(x).toString('base64')}`; this.onload?.({ target: this }); this.onloadend?.(); }); } });

// ---------- La vraie application ----------
export const bouton = (texte, dans = document.body) => dans.querySelectorAll('button').find((b) => b.textContent.includes(texte));
const clair = (t) => String(t).replace(/&#39;|&#039;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, '\u00A0').replace(/&amp;/g, '&');
function monter(html, racine) {
  const pile = [racine]; const seules = new Set(['br', 'img', 'input', 'meta', 'link', 'hr', 'source']);
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/g)) {
    if (m[1]) { if (pile.length > 1) pile.pop(); continue; }
    if (m[4]?.trim()) pile[pile.length - 1].append(document.createTextNode(clair(m[4])));
    if (!m[2]) continue;
    const el = document.createElement(m[2]);
    for (const a of (m[3] || '').matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) if (a[1] === 'class') el.className = a[2] || ''; else el.setAttribute(a[1], clair(a[2] ?? ''));
    pile[pile.length - 1].append(el);
    if (!seules.has(m[2]) && !m[0].endsWith('/>')) pile.push(el);
  }
}
export const remplaces = new Map(); // chemin → texte rendu à la place du fichier
// Ouvre app.js sur la page d'index.html, avec les fichiers du dépôt. Rend { state, renderAll, openSpace… }, l'objet partagé des écrans.
export async function ouvrirLApplication(reglages = {}) {
  for (const [k, v] of Object.entries({ onboardingDone: true, profile: { name: 'Enfant' }, ...reglages })) garder(k, v);
  const html = lire('index.html');
  monter(html.slice(html.indexOf('>', html.indexOf('<body')) + 1, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, ''), document.body);
  poser('location', { href: 'http://localhost/', search: '', hash: '', pathname: '/', hostname: 'localhost', origin: 'http://localhost', protocol: 'http:', reload() {}, ...(globalThis.adresseDuTest || {}) });
  poser('history', { replaceState() {}, pushState() {}, state: null });
  poser('fetch', async (u) => {
    const p = String(u?.url || u).replace(/^https?:\/\/localhost\//, '').replace(/^\.?\//, '').split('?')[0];
    if (remplaces.has(p)) return new Response(remplaces.get(p));
    try { return new Response(readFileSync(new URL(p, RACINE))); } catch { return new Response('', { status: 404 }); }
  });
  for (const f of ['modules/storage.js', 'theme-boot.js']) new Function(lire(f))(); // les deux petits scripts lus avant l'application
  let app = null; const assign = Object.assign;
  Object.assign = (cible, ...plus) => { if (plus[0]?.tappableCard && plus[0]?.cardElement) app = cible; return assign(cible, ...plus); };
  await import('../app.js');
  Object.assign = assign;
  for (let i = 0; i < 400 && document.documentElement.dataset.kalimatiStarted !== '1'; i += 1) await dodo(20);
  if (document.body.classList.contains('is-fatal') || !app) throw new Error('l’application ne s’est pas ouverte');
  await dodo(100);
  if ((await import('../modules/db-fallback.js')).isFallbackMode()) throw new Error('l’application s’est ouverte en mode secours');
  return app;
}
