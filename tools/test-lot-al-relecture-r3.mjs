#!/usr/bin/env node
// test-lot-al-relecture-r3.mjs — Lot AL, relecture R3 : jeux, niveaux, routines, histoires et navigation.
// Node seul, sans dépendance : une petite fausse page, une fausse mémoire de téléphone et une fausse voix, écrites ici
// (les mêmes que test-lot-al-a12.mjs). Chaque contrôle porte l'identifiant du défaut corrigé.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vraiTimeout = setTimeout;
const VITE = 20; // le temps des jeux passe 20 fois plus vite
globalThis.setTimeout = (f, ms = 0, ...a) => vraiTimeout(f, ms / VITE, ...a);
const chrono = performance.now.bind(performance);
const dodo = (ms = 0) => new Promise((r) => { vraiTimeout(r, ms); });
const jusque = async (test, ms = 3000) => { for (const fin = chrono() + ms; chrono() < fin;) { if (await test()) return true; await dodo(3); } return false; };
const rejets = [];
process.on('unhandledRejection', (e) => rejets.push(String(e?.stack || e)));

// ---------- Fausse page ----------
class Node {
  constructor() { this.children = []; this.parentElement = null; this.texte = ''; }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.body; }
  get textContent() { return this.texte + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children.forEach((c) => { c.parentElement = null; }); this.children = []; this.texte = String(v); }
  get childNodes() { return this.children; }
  get firstChild() { return this.children[0] || null; }
  append(...liste) { for (const x of liste) { const n = x instanceof Node ? x : texteDe(x); n.remove(); n.parentElement = this; this.children.push(n); } }
  prepend(...liste) { const avant = this.children; this.children = []; this.append(...liste); this.children.push(...avant); }
  appendChild(n) { this.append(n); return n; }
  remove() { if (!this.parentElement) return; this.parentElement.children = this.parentElement.children.filter((c) => c !== this); this.parentElement = null; }
  replaceChildren(...liste) { this.textContent = ''; this.append(...liste); }
  before(...liste) { const p = this.parentElement; if (p) for (const x of liste) { const n = x instanceof Node ? x : texteDe(x); n.remove(); n.parentElement = p; p.children.splice(p.children.indexOf(this), 0, n); } }
  after(...liste) { const p = this.parentElement; if (!p) return; const i = p.children.indexOf(this) + 1; liste.forEach((x, k) => { const n = x instanceof Node ? x : texteDe(x); n.remove(); n.parentElement = p; p.children.splice(i + k, 0, n); }); }
  replaceWith(...liste) { this.before(...liste); this.remove(); }
  contains(n) { for (let x = n; x; x = x.parentElement) if (x === this) return true; return false; }
}
const texteDe = (x) => { const n = new Node(); n.texte = String(x); return n; };
class Element extends Node {
  constructor(tag = 'div') {
    super();
    this.tagName = String(tag).toUpperCase(); this.nodeName = String(tag); this.className = ''; this.attrs = {}; this.dataset = {}; this.value = ''; this.offsetWidth = 1;
    this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
    const mots = () => new Set(this.className.split(/\s+/).filter(Boolean)); const pose = (s) => { this.className = [...s].join(' '); };
    this.classList = { contains: (c) => mots().has(c), add: (...c) => pose(new Set([...mots(), ...c])), remove: (...c) => pose([...mots()].filter((x) => !c.includes(x))), toggle: (c, on = !mots().has(c)) => { const s = mots(); if (on) s.add(c); else s.delete(c); pose(s); return on; } };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (['value', 'disabled', 'hidden', 'type'].includes(k)) this[k] = k === 'value' || k === 'type' ? String(v) : true; if (k === 'checked') this.checked = true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  addEventListener(nom, f) { if (nom === 'click') (this.clics ||= []).push(f); } removeEventListener() {} scrollIntoView() {} focus() {} setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 340, height: 340, right: 340, bottom: 340 }; }
  get clientWidth() { return 340; }
  querySelectorAll(sel) { return tous(this).filter((x) => sel.split(',').some((s) => egal(x, s.trim()))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { let n = this; while (n) { if (n instanceof Element && sel.split(',').some((s) => egal(n, s.trim()))) return n; n = n.parentElement; } return null; }
  getContext() { return new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 100 }) : k === 'getImageData' ? (x, y, w, ht) => ({ data: new Uint8ClampedArray(w * ht * 4) }) : () => {}), set: () => true }); }
  click() { if (this.disabled) return undefined; const e = { target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} }; for (let n = this.parentElement; n; n = n.parentElement) (n.clics || []).forEach((f) => f(e)); const r = this.onclick?.(e); (this.clics || []).forEach((f) => f(e)); return r; }
}
const tous = (n) => n.children.flatMap((c) => [...(c instanceof Element ? [c] : []), ...tous(c)]);
const egal = (x, s) => { const [, tag, reste] = /^([a-z0-9]*)(.*)$/i.exec(s.split(' ').at(-1)); return (!tag || x.tagName === tag.toUpperCase()) && (reste.match(/\.[\w-]+/g) || []).every((c) => x.classList.contains(c.slice(1))); };
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('window', globalThis); def('Node', Node); def('Element', Element); def('HTMLElement', Element); def('DocumentFragment', class extends Node {}); def('Document', class {});
const surPage = {}; // écouteurs posés sur la page (application mise en arrière-plan)
def('document', { body: new Element('body'), documentElement: new Element('html'), head: new Element('head'), hidden: false, visibilityState: 'visible', createElement: (t) => new Element(t), createTextNode: texteDe, importNode: (n) => n, createTreeWalker: () => ({ nextNode: () => null }), createElementNS: (n, t) => new Element(t), addEventListener(k, f) { (surPage[k] ||= new Set()).add(f); }, removeEventListener(k, f) { surPage[k]?.delete(f); }, dispatchEvent() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null });
def('DOMParser', class { parseFromString(texte) { const svg = new Element('svg'); svg.dessin = texte; for (const [, tag, cls] of texte.matchAll(/<(\w+)[^>]*? class="([^"]+)"/g)) { const f = new Element(tag); f.className = cls; svg.append(f); } return { documentElement: svg, querySelector: () => null }; } });
def('MutationObserver', class { observe() {} disconnect() {} takeRecords() { return []; } }); def('NodeFilter', {}); def('CustomEvent', class { constructor(type, o = {}) { this.type = type; this.detail = o.detail; } });
def('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
let avance = 0; const vraieHeure = Date.now; Date.now = () => vraieHeure() + avance; performance.now = () => chrono() + avance; // l'horloge du téléphone avance de dix secondes par image
def('requestAnimationFrame', (f) => vraiTimeout(() => { avance += 10000; f(avance); }, 0)); def('cancelAnimationFrame', clearTimeout); def('addEventListener', () => {}); def('removeEventListener', () => {}); def('dispatchEvent', () => {});
def('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); def('getComputedStyle', () => ({ transform: 'none' }));
def('Audio', class { play() { return Promise.reject(new Error('pas de son ici')); } pause() {} addEventListener() {} });
def('fetch', async (url) => { const f = path.join(ROOT, String(url).split('?')[0]); if (!/voix\/index\.json$/.test(f)) throw new Error('hors ligne'); return { ok: true, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) }; });
def('navigator', { userAgent: 'essai', onLine: true, maxTouchPoints: 0 });
const dits = [];
def('SpeechSynthesisUtterance', class { constructor(t) { this.text = t; } });
def('speechSynthesis', { speaking: false, pending: false, cancel() {}, resume() {}, getVoices: () => [{ lang: 'fr-FR', name: 'f' }, { lang: 'ar-MA', name: 'a' }, { lang: 'en-US', name: 'e' }], addEventListener() {}, speak(u) { dits.push(u.text); vraiTimeout(() => { u.onstart?.(); u.onend?.(); }, 1); } });

// ---------- Fausse mémoire du téléphone ----------
const magasins = {}; const panne = { put: false };
def('IDBRequest', class { }); def('IDBKeyRange', {});
const magasin = (nom, tx) => {
  const m = magasins[nom] ||= new Map();
  const demande = (genre, action) => {
    if (panne[genre]) throw Object.assign(new Error('place insuffisante'), { name: 'QuotaExceededError' });
    const r = new IDBRequest(); tx.attente += 1;
    vraiTimeout(() => { r.result = structuredClone(action()); r.onsuccess?.({ target: r }); tx.attente -= 1; tx.finir(); }, 0);
    return r;
  };
  const lire = { get: (k) => demande('get', () => m.get(k)), getAll: (k) => demande('getAll', () => [...m.values()].filter((x) => k === undefined || x.goalId === k)), count: () => demande('get', () => m.size) };
  return { ...lire, index: () => lire, createIndex() {}, indexNames: { contains: () => true }, put: (v, k) => { const copie = structuredClone(v); return demande('put', () => { m.set(k ?? v.id ?? v.key, copie); return k; }); }, delete: (k) => demande('delete', () => { m.delete(k); }) };
};
const transaction = () => { const tx = { attente: 0, objectStore: (nom) => magasin(nom, tx), finir() { if (!tx.attente && !tx.fini) { tx.fini = true; vraiTimeout(() => tx.oncomplete?.(), 0); } } }; return tx; };
def('indexedDB', { open: () => { const r = new IDBRequest(); r.result = { objectStoreNames: { contains: () => true }, transaction, close() {} }; vraiTimeout(() => r.onsuccess?.(), 0); return r; } });

// ---------- L'application ----------
const M = (f) => import(`../modules/${f}.js`);
const speech = await import('../speech.js');
const { defaultCards } = await import('../data.js');
const { setActiveLang } = await M('section-i18n');
const { syncArabicScreen } = await M('ecran-arabe');
const W = await M('widgets');
const L = await M('levels');
const aba = await M('aba');
const { h } = await M('util');
const { CATALOG, setHiddenConceptSlugs, isConceptHidden } = await M('catalog');
const { SEQUENCES, PAIRS } = await M('content');
const { NEXT_EXERCISES } = await M('ex-next');
const { EXERCISES: VISUEL } = await M('ex-visual');
const { EXERCISES: VERBAL } = await M('ex-verbal');
const { HYGIENE_ROUTINES } = await M('ex-hygiene');
const { exTx } = await M('ex-i18n');
const { pickCloseDistractors, modelMemory } = await M('lot-q');
const { B1_OBJECTS } = await M('visuals');
const { poserPause } = await M('temps-pause');
const { createNavigator, REGISTRY } = await M('spaces');
const { storiesView } = await M('stories');

const langue = async (l) => { setActiveLang(l); await syncArabicScreen(l); };
const bouton = (el, re) => tous(el).find((x) => x.tagName === 'BUTTON' && re.test(x.textContent));
let nettoyages = [];
const quitter = async () => { W.stopAllChoiceTimers(); nettoyages.forEach((f) => f()); nettoyages = []; speech.stopSpeaking(); document.body.replaceChildren(); avance += 1000; await dodo(3); };
const contexte = (id) => ({ parent: true, goalId: id, lang: 'fr', onCleanup: (f) => nettoyages.push(f), state: {} });
function ouvrir(jeux, id, niveau) {
  L.setLevel(id, niveau); W.setActiveGameId(id); W.markGameDemoSeen(id, { persist: false });
  const el = jeux[id](contexte(id)); document.body.replaceChildren(el); return el;
}
// Masque `part` mots sur dix du catalogue et des paires, toujours les mêmes.
const masquer = (part, autres = []) => setHiddenConceptSlugs([...CATALOG.filter((c, i) => i % 10 < part).map((c) => c.fr), ...autres]);
const images = (el) => el.querySelectorAll('button.choice').map((b) => b.querySelector('.label')?.textContent || '');
let vus = 0;
async function check(nom, fn) { await fn(); setHiddenConceptSlugs([]); poserPause(false); await quitter(); vus += 1; console.log(`✅ ${nom}`); }
await langue('fr');
await aba.loadContext();
await L.loadLevels();

await check('R3-01 : B.1 sans internet, toujours des pièges à côté de la bonne image ; B.4, un même départ reste exclu', async () => {
  for (const stage of [1, 2, 3, 4, 5, 6]) for (const correct of B1_OBJECTS) {
    const pris = pickCloseDistractors(B1_OBJECTS, { count: 3, correct, key: (o) => o.id, family: () => 'x', stage });
    assert.equal(pris.length, 3, `${correct.id} étape ${stage}`); assert.ok(!pris.includes(correct));
  }
  for (const niveau of [1, 51, 151, 301, 501, 751]) { const el = ouvrir(VISUEL, 'B.1', niveau); assert.ok(el.querySelectorAll('button.choice').length >= 2, `niveau ${niveau} : une seule image`); await quitter(); }
  const double = PAIRS.find((p) => PAIRS.some((q) => q !== p && q.a.fr === p.a.fr));
  for (let i = 0; i < 40; i += 1) assert.ok(!pickCloseDistractors(PAIRS, { count: 6, correct: double, key: (x) => x.id, family: (x) => x.fam, stage: 5 }).some((q) => q.a.fr === double.a.fr));
});

await check('R3-02 : montée de niveau pendant la pause de l’adulte, le nouveau jeu attend « Reprendre »', async () => {
  const vue = h('div'); let montages = 0; const vrai = REGISTRY['B.1'];
  REGISTRY['B.1'] = () => { montages += 1; return h('p', {}, `jeu ${montages}`); };
  const app = { container: vue, state: { lang: 'fr', parent: false, cards: defaultCards(), onlyReviewed: false, space: 'session' }, goHome() {}, renderAll() {}, renderAllTalk() {} };
  document.body.replaceChildren(vue); L.setLevel('B.1', 1); navigator.onLine = false;
  const nav = createNavigator(app); nav.openGoal('B.1', () => h('p', {}, 'liste'));
  assert.ok(await jusque(() => montages === 1), `jeu non ouvert : ${vue.textContent}`);
  for (let n = 0; n < 40 && L.levelOf('B.1').currentLevel === 1; n += 1) await aba.recordTrial('B.1', 'plus', { item: `mot${n}` });
  assert.ok(L.levelOf('B.1').currentLevel > 1, 'pas de montée de niveau');
  poserPause(true); await dodo(400); assert.equal(montages, 1, 'jeu relancé derrière l’écran « Pause »');
  poserPause(false); assert.ok(await jusque(() => montages === 2), 'jeu non relancé après la pause');
  nav.back(); REGISTRY['B.1'] = vrai; navigator.onLine = true;
});

await check('R3-03 : R.5, « le moins » reste « le moins » en darija et en arabe', async () => {
  await langue('ar'); // les textes arabes sont chargés, comme sur l'écran de l'enfant : « moins » y est déjà traduit
  assert.equal(exTx('Où y en a-t-il le moins ?', 'ar'), 'أين يوجد عدد أقل؟'); assert.equal(exTx('Où y en a-t-il le plus ?', 'ar'), 'أين يوجد عدد أكبر؟');
  await langue('dr'); assert.match(exTx('Où y en a-t-il le moins ?', 'dr'), /9ell|قل/); assert.match(exTx('Où y en a-t-il le plus ?', 'dr'), /kter|كتر/);
  await langue('fr');
});

await check('R3-04 : C.7, G.6, H.6, H.4 et H.5 s’ouvrent même quand presque tous les mots sont masqués', async () => {
  for (const part of [5, 8, 9]) for (const id of ['C.7', 'G.6', 'H.6', 'H.4', 'H.5']) for (const niveau of [1, 301, 751]) {
    masquer(part); const el = ouvrir(NEXT_EXERCISES, id, niveau);
    assert.ok(el.querySelectorAll('.choice').length >= 2, `${id} niveau ${niveau}, ${part} mots sur dix masqués`); await quitter();
  }
});

await check('R3-05 : un mot masqué par la famille n’est ni demandé ni proposé (H.4, B.4 et C.4 sans internet, H.2 et H.3)', async () => {
  for (const l of ['fr', 'ar']) {
    await langue(l); masquer(3, ['boulanger', 'docteur', 'savon', 'brosse']);
    for (const [jeux, id] of [[NEXT_EXERCISES, 'H.4'], [VISUEL, 'B.4'], [VISUEL, 'C.4'], [VERBAL, 'H.2'], [VERBAL, 'H.3']]) for (let i = 0; i < 25; i += 1) {
      const el = ouvrir(jeux, id, 1 + i * 30); if (jeux === VERBAL) { el.querySelector('.seg').querySelectorAll('button')[1].click(); await dodo(1); }
      const mots = images(el); assert.ok(mots.length >= 2, `${id} : ${mots.length} image`);
      if (l === 'fr') for (const mot of mots) assert.ok(!isConceptHidden({ fr: mot }), `${id} montre « ${mot} », masqué`);
      await quitter();
    }
  }
  await langue('fr');
});

await check('R3-06 : routine des dents, on rince avec de l’eau, pas avec un verre de lait', () => {
  const etapes = [...Object.values(SEQUENCES).flat().map(([emoji, fr]) => [emoji, fr]), ...HYGIENE_ROUTINES.flatMap((r) => r.steps.map((s) => [s.emoji, s.fr]))];
  const rincer = etapes.filter(([, fr]) => /^Rincer la bouche/.test(fr)); assert.equal(rincer.length, 2);
  for (const [emoji, fr] of rincer) assert.equal(emoji, '💧', fr);
});

await check('R3-07 : le modèle à retenir ne se cache pas derrière l’écran « Pause »', async () => {
  const model = h('div', {}, 'mot'); const m = modelMemory({ stage: 6, model }); document.body.replaceChildren(m.element);
  await dodo(5); poserPause(true); await dodo(250); assert.ok(!model.classList.contains('model-hidden'), 'caché pendant la pause');
  poserPause(false); assert.ok(await jusque(() => model.classList.contains('model-hidden')), 'jamais caché après la pause'); m.cleanup();
});

await check('R3-08 : histoire, la voix enregistrée est dite dès qu’on touche la page après « Terminé »', async () => {
  const piste = { stop() {}, addEventListener() {}, readyState: 'live' };
  navigator.mediaDevices = { getUserMedia: async () => ({ getTracks: () => [piste], getAudioTracks: () => [piste] }) };
  def('MediaRecorder', class { static isTypeSupported() { return true; } constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; } addEventListener(k, f) { this[`on${k}`] = f; } removeEventListener() {} start() { this.state = 'recording'; } stop() { this.state = 'inactive'; vraiTimeout(() => { this.ondataavailable?.({ data: new Blob(['x'.repeat(4000)], { type: 'audio/webm' }) }); this.onstop?.({}); }, 2); } });
  const lus = []; URL.createObjectURL = () => 'blob:voix'; URL.revokeObjectURL = () => {};
  def('Audio', class { constructor(src) { this.src = src; } play() { lus.push(this.src); vraiTimeout(() => { this.onplaying?.(); this.onended?.(); }, 1); return Promise.resolve(); } pause() {} addEventListener() {} removeAttribute() {} load() {} });
  const el = storiesView({ lang: () => 'fr', isParent: () => true, onCleanup: (f) => nettoyages.push(f) }); document.body.replaceChildren(el);
  assert.ok(await jusque(() => el.querySelector('.section-tile')), 'liste vide');
  el.querySelector('.section-tile').click(); bouton(el, /Modifier/).click(); bouton(el, /Enregistrer ma voix/).click();
  assert.ok(await jusque(() => bouton(el, /Arrêter/)), 'pas d’enregistrement');
  bouton(el, /Terminé/).click(); await dodo(40); dits.length = 0; lus.length = 0;
  el.querySelector('.story-page').click(); await dodo(40);
  assert.deepEqual(dits, [], 'la voix du téléphone parle à la place de celle du parent'); assert.ok(lus.includes('blob:voix'), 'voix du parent non lue');
});

assert.deepEqual(rejets, []);
console.log(`\n${vus} vérifications de la relecture R3 réussies.`);
process.exit(0);
