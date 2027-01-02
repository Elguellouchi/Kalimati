#!/usr/bin/env node
// test-lot-al-a12.mjs — Lot AL, groupe A12 : jeux du catalogue (en ligne, hors ligne, prochains niveaux) et séances.
// Node seul, sans dépendance : une petite fausse page, une fausse mémoire de téléphone et une fausse voix, écrites ici.
// Les jeux sont vraiment ouverts, touchés et quittés ; chaque contrôle porte l'identifiant de l'erreur corrigée.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enAttente } from './consignes-en-attente.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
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
const db = await import('../db.js');
const speech = await import('../speech.js');
const { setActiveLang } = await M('section-i18n');
const { syncArabicScreen, arabicText } = await M('ecran-arabe');
const W = await M('widgets');
const L = await M('levels');
const { profile } = await M('aba');
const { CATALOG, GROUPS, setHiddenConceptSlugs } = await M('catalog');
const { COMMANDS, FUNCTION_QUESTIONS, PAIRS } = await M('content');
const { NEXT_EXERCISES } = await M('ex-next');
const { ONLINE_EXERCISES } = await M('ex-online');
const { EXERCISES: HORS_LIGNE, c2Choices } = await M('ex-receptive');
const { EXERCISES: SEANCES } = await M('ex-coop');
const O = await M('jeux-outils');
const { s5Options } = await M('ex-next-ecole');
const { exTx } = await M('ex-i18n');
const { noteDe } = await M('texte-dit');

const langue = async (l) => { setActiveLang(l); await syncArabicScreen(l); };
const essais = async (id) => (await db.getAllTrials()).filter((t) => t.goalId === id).sort((a, b) => a.ts - b.ts);
const bouton = (el, re) => tous(el).find((x) => x.tagName === 'BUTTON' && re.test(x.textContent));
const concepts = (el) => tous(el).filter((x) => x.dataset.concept).map((x) => CATALOG.find((c) => c.id === x.dataset.concept)).filter(Boolean);
const titre = (el) => (el.querySelector('.ask')?.textContent || '').replace('🔊', '').trim();
let nettoyages = [];
const quitter = async () => { W.stopAllChoiceTimers(); nettoyages.forEach((f) => f()); nettoyages = []; speech.stopSpeaking(); document.body.replaceChildren(); avance += 1000; await dodo(5); };
function ouvrir(id, { niveau = null, enLigne = true, parent = true } = {}) {
  if (niveau) L.setLevel(id, niveau);
  W.setActiveGameId(id); W.markGameDemoSeen(id, { persist: false });
  const jeu = (enLigne && ONLINE_EXERCISES[id]) || HORS_LIGNE[id] || SEANCES[id] || NEXT_EXERCISES[id];
  const el = jeu({ parent, goalId: id, onCleanup: (f) => nettoyages.push(f), state: {} });
  document.body.replaceChildren(el);
  return el;
}
// Ouvre un jeu `n` fois à partir de chaque niveau (un niveau = un autre tirage) et donne chaque écran à `voir`.
async function parcourir(id, niveaux, n, voir, options = {}) {
  for (const niveau of niveaux) for (let i = 0; i < n; i += 1) { const el = ouvrir(id, { ...options, niveau: Math.min(1000, niveau + i) }); voir(el, niveau); if (i % 10 === 9) await quitter(); }
  await quitter();
}
let vus = 0;
async function check(nom, fn) { await fn(); await quitter(); vus += 1; console.log(`✅ ${nom}`); }
await langue('fr');
await L.loadLevels();

// ---------- Fichiers ----------
await check('Découpage : chaque nouveau fichier et tout ce qu’il importe sont gardés pour le mode hors ligne, sous 800 lignes', () => {
  const liste = source('sw.js');
  for (const f of ['ex-next', 'ex-next-ecole', 'ex-online', 'ex-online-mots', 'jeux-outils', 'ex-receptive', 'ex-coop']) {
    const code = source(`modules/${f}.js`);
    assert.ok(liste.includes(`'./modules/${f}.js'`), `${f} absent de sw.js`);
    assert.ok(code.split('\n').length <= 800, `${f} : trop long`);
    for (const [, de] of code.matchAll(/from '([^']+)'/g)) { const rel = path.posix.join('modules', de); assert.ok(liste.includes(`'./${rel}'`), `${f} importe ${rel}, absent de sw.js`); }
  }
});

// ---------- Une seule bonne réponse ----------
await check('A10-07, A11-04, A12-92, A12-32 : C.2 hors ligne, aucune autre image juste, et autant d’images qu’en ligne', async () => {
  const cat = (...c) => (m) => c.includes(m.cat);
  const JUSTE = { fruit: cat('fruits'), animal: (m) => cat('ferme', 'sauvages')(m) || m.tag === 'insecte' || ['poisson', 'escargot', 'araignee'].includes(m.id), vetement: cat('vetements'), vehicule: cat('vehicules'), boire: (m) => m.fn === 'boire', dormir: (m) => m.fn === 'dormir', ecrire: (m) => m.fn === 'écrire', manger: (m) => m.fn === 'manger' };
  for (const q of FUNCTION_QUESTIONS) for (const stage of [1, 2, 3, 4, 5, 6]) for (let choices = 2; choices <= 7; choices += 1) for (let i = 0; i < 12; i += 1) {
    const images = c2Choices(q, { stage, choices });
    assert.equal(images[0], q.answer); assert.equal(new Set(images).size, images.length); assert.equal(images.length, choices + 1, `${q.id} étape ${stage}`);
    for (const e of images.slice(1)) assert.ok(!CATALOG.some((m) => m.emoji === e && JUSTE[q.id](m)), `« ${q.ask} » : ${e} est juste aussi`);
  }
  setHiddenConceptSlugs(CATALOG.filter((c) => c.emoji === '🥕').map((c) => c.fr));
  for (let i = 0; i < 80; i += 1) assert.ok(!c2Choices(FUNCTION_QUESTIONS.find((q) => q.id === 'fruit'), { stage: 6, choices: 7 }).includes('🥕'), 'mot masqué montré');
  setHiddenConceptSlugs([]);
  const el = ouvrir('C.2', { niveau: 1, enLigne: false }); const posee = FUNCTION_QUESTIONS.find((q) => q.ask === titre(el));
  avance += 1000; // les touchers des 400 premières millisecondes sont ignorés
  el.querySelectorAll('button.choice').find((x) => tous(x).some((y) => y.dataset.emoji === posee.answer)).click();
  assert.ok(await jusque(async () => (await essais('C.2')).length), 'essai non écrit');
  assert.ok(CATALOG.some((c) => c.id === magasins.trials.values().next().value.item), 'la réponse porte le nom du mot, comme en ligne');
});
await check('A12-01 : B.15, jamais deux images au même dessin', async () => {
  let boards = 0;
  await parcourir('B.15', [251, 501, 900], 60, (el) => {
    const dessins = tous(el).filter((x) => x.tagName === 'SVG' && /rotate\(/.test(x.dessin)).map((x) => (/[●■]/.test(x.dessin) ? x.dessin.replace('rotate(180)', 'rotate(0)') : x.dessin));
    assert.ok(dessins.length >= 2); assert.equal(new Set(dessins).size, dessins.length); boards += 1;
  });
  assert.equal(boards, 180);
});
await check('A12-11 : C.7, « ce qui n’est pas à manger » n’attend jamais un fruit, un légume ou une boisson', async () => {
  const manger = new Set(['fruits', 'legumes', 'repas']); let vus = 0; const groupes = new Set();
  await parcourir('C.7', [1, 151, 301, 501, 900], 120, (el) => {
    const t = titre(el); groupes.add(t); const c = concepts(el);
    if (!/manger/.test(t)) return;
    vus += 1; assert.equal(c.filter((x) => !manger.has(x.cat)).length, 1, `${t} : ${c.map((x) => x.fr).join(', ')}`);
  });
  assert.ok(vus >= 5 && groupes.size >= 10, `${vus} plateaux « à manger », ${groupes.size} consignes`);
});
await check('A12-20 : en français, « la grande étoile verte » et « de couleur verte » ; les autres langues gardent leur consigne', async () => {
  const phrases = [];
  await parcourir('B.15', [151, 501, 900], 60, (el) => phrases.push(titre(el)));
  await parcourir('C.2', [51, 301, 700], 80, (el) => phrases.push(titre(el)));
  assert.ok(phrases.some((p) => /étoile (?:verte|bleue)/.test(p)) && phrases.some((p) => / de couleur /.test(p)), 'des étoiles et des couleurs ont été demandées');
  for (const p of phrases) assert.doesNotMatch(p, /(?:^| )le (?:grand|petit)e? étoile|(?:grand|petit) étoile|étoile (?:vert|bleu)(?!e)|de couleur (?:vert|bleu|blanc|noir|violet|gris)$/, p);
  for (const p of phrases) assert.doesNotMatch(p, /la (?:grand|petit)e? (?:rond|triangle|carré)|(?:rond|triangle|carré) (?:verte|bleue)/, p);
});
await check('A12-02 : C.10 en français, seulement des verbes où « il » et « ils » s’entendent', async () => {
  await parcourir('C.10', [1, 151, 1000], 40, (el) => assert.match(titre(el), /^Montre : (?:ils? (?:boit|boivent|dort|dorment|lit|lisent|écrit|écrivent)|elles? (?:boit|boivent|dort|dorment|lit|lisent|écrit|écrivent))$/));
});
await check('A12-12 : B.10, un intrus et un seul', async () => {
  const { repondAussi } = await M('lot-q');
  await parcourir('B.10', [1, 151, 900], 60, (el) => {
    const c = concepts(el); const parCat = Map.groupBy(c, (x) => x.cat); const seuls = [...parCat.values()].filter((l) => l.length === 1);
    assert.ok(c.length >= 3 && parCat.size === 2 && seuls.length === 1, c.map((x) => x.fr).join(', '));
    const odd = seuls[0][0]; const famille = c.find((x) => x !== odd).cat;
    assert.ok(!repondAussi(famille, odd), `${odd.fr} va aussi dans ${famille}`);
    assert.ok(!c.some((x) => x !== odd && GROUPS.some((g) => g.items.includes(x) && g.items.includes(odd))), c.map((x) => x.fr).join(', '));
  });
});
await check('A12-13, A11-28 : K.3 et les plateaux d’images, jamais deux mots au même dessin', async () => {
  await parcourir('K.3', [1, 300, 900], 40, (el) => { const m = [...new Set(tous(el).filter((x) => x.dataset.id).map((x) => x.dataset.id))].map((id) => CATALOG.find((c) => c.id === id).emoji); assert.equal(new Set(m).size, m.length); });
  assert.deepEqual(O.imagesUniques([{ emoji: '👗', fr: 'robe' }, { emoji: '👗', fr: 'jupe' }, { emoji: '🍎', fr: 'pomme' }]).map((c) => c.fr), ['robe', 'pomme']);
});
await check('A10-35, A11-17, A15-03 : B.4 et C.4, une seule image va avec le départ, et jamais deux fois le même mot écrit', async () => {
  for (const l of ['fr', 'ar']) {
    await langue(l);
    for (const id of ['B.4', 'C.4']) await parcourir(id, [1, 400, 1000], 30, (el) => {
      const mots = el.querySelectorAll('button.choice').map((b) => b.querySelector('.label').textContent);
      const depart = el.querySelector('.model-card')?.querySelector('.label').textContent;
      const justes = PAIRS.filter((p) => p.a.fr === depart).map((p) => p.b.fr);
      if (depart) assert.equal(mots.filter((m) => justes.includes(m)).length, 1, `${depart} : ${mots}`);
      const ecrits = mots.map((m) => arabicText(m, l)); assert.equal(new Set(ecrits).size, ecrits.length, ecrits.join(', '));
    });
  }
  await langue('fr');
});
await check('A12-34 : C.2 en ligne, une image de couleur inconnue n’est jamais un piège de couleur', async () => {
  let vues = 0; const niveaux = [151, 301, 501, 751];
  await parcourir('C.2', niveaux, 60, (el) => {
    const t = titre(el); if (!/de couleur/.test(t)) return;
    vues += 1; const c = concepts(el); const large = /quelque chose de couleur/.test(t);
    for (const x of c) assert.ok(x.color || (!large && !t.includes(x.catLabel)), `« ${t} » : ${x.fr}`);
  });
  assert.ok(vues > 40, `${vues} questions de couleur`);
});
await check('A12-26 : jeux « dans l’ordre », les images ne sont pas déjà rangées', async () => {
  await parcourir('B.7', [1, 900], 80, (el) => { const t = tous(el).filter((x) => x.tagName === 'SVG').map((x) => Number(/width="(\d+)"/.exec(x.dessin)?.[1] || /font-size="(\d+)"/.exec(x.dessin)?.[1] || 0)); assert.ok(t.length >= 3); if (new Set(t).size > 1) assert.notDeepEqual(t, [...t].sort((a, b) => a - b)); });
});

// ---------- Un toucher = un essai ----------
await check('A12-04 : la même image touchée deux fois ne compte qu’une fois (C.3 en ligne et hors ligne, C.8)', async () => {
  for (const [id, enLigne] of [['C.3', true], ['C.3', false], ['C.8', true]]) {
    const avant = (await essais(id)).length;
    const el = ouvrir(id, { niveau: 1, enLigne }); const [a] = el.querySelectorAll('button.choice');
    a.click(); a.click(); a.click(); await dodo(30);
    assert.equal(a.dataset.order, '1'); assert.equal((await essais(id)).length, avant, `${id} : essai raté noté`);
    await quitter();
  }
});
await check('A12-08 : puzzle fini, un essai même touché deux fois ; mémoire pleine, les boutons reviennent', async () => {
  const notes = []; let suites = 0; let rate = false;
  const rangee = (await M('widgets-jeux')).seulOuAide(async (aide) => { await dodo(2); if (rate) throw new Error('plein'); notes.push(aide); }, () => { suites += 1; });
  document.body.replaceChildren(rangee); const seul = bouton(rangee, /Sans aide/); const aide = bouton(rangee, /Avec aide/);
  rate = true; seul.click(); await dodo(10); assert.deepEqual([seul.disabled, aide.disabled], [false, false]); assert.match(rangee.textContent, /pas pu/); assert.equal(suites, 0);
  rate = false; aide.click(); aide.click(); seul.click(); await dodo(10); assert.deepEqual([notes, suites], [[true], 1]);
});
// 11.19 : « Réalisé sans aide » était coché d'avance. Aucune réponse n'est donnée avant l'adulte, dans aucun des trois puzzles.
await check('11.19 : aucun puzzle ne dit « sans aide » tout seul', async () => {
  for (const f of ['ex-next', 'ex-online', 'ex-visual']) { const code = source(`modules/${f}.js`); assert.doesNotMatch(code, /type: 'checkbox', checked: true/, f); assert.match(code, /seulOuAide\(\((?:helped|aide)\) =>/, f); }
});
await check('A12-17 : E.4, le micro note une fois ; jeu quitté pendant l’écoute, rien n’est noté ni dit', async () => {
  const reseau = await M('network-policy'); reseau.setTeamMode?.(true); speech.setCloudSpeechAllowed(true);
  let micro = null; def('SpeechRecognition', class { start() { micro = this; } stop() { this.coupe = true; } });
  assert.ok(speech.canRecognizeSpeech(), 'reconnaissance de la voix permise dans cet essai');
  const entendre = (mot) => micro.onresult({ results: [Object.assign([{ transcript: mot }], { isFinal: true })] });
  let el = ouvrir('E.4'); let mot = concepts(el)[0]?.fr || el.querySelectorAll('.pill').map((x) => x.textContent).join('');
  bouton(el, /Parler/).click(); await dodo(5); entendre(mot); await dodo(30);
  assert.equal((await essais('E.4')).length, 1); assert.ok(!el.querySelector('.rate-plus'), 'l’adulte ne peut pas noter le même mot une deuxième fois');
  await quitter();
  el = ouvrir('E.4'); mot = el.querySelectorAll('.pill').map((x) => x.textContent).join('');
  bouton(el, /Parler/).click(); await dodo(5); const ecoute = micro; await quitter(); dits.length = 0;
  assert.ok(ecoute.coupe, 'micro coupé à la sortie'); entendre(mot); await dodo(40);
  assert.equal((await essais('E.4')).length, 1); assert.deepEqual(dits, []);
  el = ouvrir('E.4'); mot = el.querySelectorAll('.pill').map((x) => x.textContent).join('');
  bouton(el, /Parler/).click(); await dodo(5); document.body.classList.add('parent'); /* partie 2 : l'adulte ouvre le cadenas pour noter */ el.querySelector('.rate-plus').click(); document.body.classList.remove('parent'); assert.ok(await jusque(async () => (await essais('E.4')).length === 2)); entendre(mot); await dodo(60);
  assert.equal((await essais('E.4')).length, 2, 'noté par l’adulte pendant l’écoute : pas de deuxième essai');
});

await check('A16-22 : A.2, un double toucher sur un renforçateur ne compte qu’un choix', async () => {
  const el = ouvrir('A.2'); const [a, b] = el.querySelectorAll('button.choice');
  a.click(); await jusque(async () => (await essais('A.2')).length); await dodo(10); a.click(); await dodo(15); assert.equal((await essais('A.2')).length, 1);
  b.click(); await jusque(async () => (await essais('A.2')).length >= 2); await dodo(15); avance += 1000; b.click(); await jusque(async () => (await essais('A.2')).length >= 3); await dodo(15); assert.equal((await essais('A.2')).length, 3, 'choisir encore, plus tard, compte');
});

// ---------- Séances et sabliers ----------
await check('A12-15, A12-93, A11-06 : A.4 et A.1, rien sans le sablier, rien après la sortie', async () => {
  document.body.className = 'parent'; // partie 2 : ces notes sont à l'adulte, cadenas ouvert (fermé : tools/test-partie-2-b2.mjs)
  let el = ouvrir('A.4'); bouton(el, /sans aide/).click(); await dodo(10);
  assert.equal((await essais('A.4')).length, 0, 'réussite à 0 minute');
  for (const id of ['A.4', 'A.1', 'M.4']) { el = ouvrir(id); el.querySelector('.timer').querySelector('.btn').click(); await dodo(4); await quitter(); dits.length = 0; await dodo(250); assert.equal((await essais(id)).length, 0, `${id} noté après la sortie`); assert.deepEqual(dits, []); }
  el = ouvrir('A.4'); el.querySelector('.timer').querySelector('.btn').click();
  assert.ok(await jusque(async () => (await essais('A.4')).length === 1, 5000), 'séance entière non notée');
  const [seance] = await essais('A.4'); assert.deepEqual([seance.result, seance.meta.valid, seance.meta.minutes], ['plus', true, 3]);
  document.body.className = '';
});
await check('A12-14, A11-22, A15-01 : B.5 et B.6, rien n’est noté avant la fin du tri ; jeu quitté, ce qui est rangé est gardé', async () => {
  const { repondAussi } = await M('lot-q');
  const ranger = (el) => { const pile = el.querySelector('.pile'); const [im] = pile.querySelectorAll('.sort-item'); if (!im) return false; for (const b of el.querySelectorAll('.bin')) { if (im.parentElement !== pile) break; im.click(); b.onclick?.(); } return true; };
  for (const id of ['B.5', 'B.6']) {
    await parcourir(id, [1, 60, 800], 25, (el, niveau) => {
      const boites = el.querySelectorAll('.bin').map((b) => b.dataset.id); assert.ok(boites.length >= (niveau >= 800 ? 5 : 2), `${id} niveau ${niveau} : ${boites}`);
      const c = concepts(el.querySelector('.pile')); assert.equal(new Set(c.map((x) => x.emoji)).size, c.length, 'même dessin dans deux boîtes');
      if (id === 'B.6') for (const x of c) assert.equal(boites.filter((b) => GROUPS.find((g) => g.id === b).items.includes(x) || repondAussi(b, x)).length, 1, `${x.fr} : ${boites}`);
    });
    const avant = (await essais(id)).length;
    let el = ouvrir(id, { niveau: 60 }); const total = el.querySelectorAll('.sort-item').length;
    ranger(el); ranger(el); await dodo(20); assert.equal((await essais(id)).length, avant, 'essai écrit au milieu du tri');
    document.visibilityState = 'hidden'; surPage.visibilitychange.forEach((f) => f()); document.visibilityState = 'visible';
    assert.ok(await jusque(async () => (await essais(id)).length === avant + 2), 'application en arrière-plan : essais perdus');
    ranger(el); await quitter(); assert.ok(await jusque(async () => (await essais(id)).length === avant + 3), 'jeu quitté : essai perdu');
    el = ouvrir(id, { niveau: 60 }); while (ranger(el)); await jusque(async () => (await essais(id)).length >= avant + 3 + total);
    await dodo(30); assert.equal((await essais(id)).length, avant + 3 + total, `${id} : un essai par objet`);
    await quitter();
  }
});

// ---------- Langue et mots ----------
await check('A12-05, A12-31 : S.5, un nom d’exercice par mot dans chaque langue, sans aucun prénom', async () => {
  Object.assign(profile, { name: 'Zorglub', sister: 'Zorgette' });
  for (const l of ['fr', 'ar', 'dr']) {
    await langue(l); const options = s5Options(); const ids = options.map((o) => o.id);
    assert.ok(ids.length > 20); assert.equal(new Set(ids).size, ids.length, l); assert.ok(!ids.some((i) => /^(?:maj|min)-$/.test(i) || /zorg/i.test(i)), l);
    assert.equal(options[0].spec().word, 'ZORGLUB', 'le prénom reste à tracer');
  }
  await langue('fr');
  Object.assign(profile, { name: '', sister: '' });
  assert.ok(!s5Options().some((o) => /\s/.test(o.spec().word)), '« MON ENFANT » n’est pas un mot à copier');
});
await check('A12-31 : aucun prénom dans les résultats de G.7, L.5, L.6, T.2 et T.3', async () => {
  Object.assign(profile, { name: 'Zorglub', sister: 'Zorgette' });
  for (const id of ['G.7', 'L.5', 'L.6', 'T.2', 'T.3']) for (let i = 0; i < 14; i += 1) { const avant = (await essais(id)).length; const el = ouvrir(id, { niveau: 1 }); document.body.classList.add('parent'); el.querySelectorAll('.rate-plus').at(-1).click(); document.body.classList.remove('parent'); assert.ok(await jusque(async () => (await essais(id)).length > avant), id); await quitter(); }
  for (const id of ['G.7', 'L.5', 'L.6', 'T.2', 'T.3']) { const items = (await essais(id)).map((t) => JSON.stringify([t.item, t.meta?.target])); assert.ok(items.length >= 14 && !items.some((x) => /zorg/i.test(x)), `${id} : ${items}`); }
  Object.assign(profile, { name: '', sister: '' });
});
await check('A12-09, A10-36 : T.2 et T.3 en arabe, la hamza reste sur sa lettre', async () => {
  await langue('ar'); let hamzas = 0;
  for (const id of ['T.2', 'T.3']) await parcourir(id, [60, 300, 900], 40, (el) => { const lettres = el.querySelectorAll(id === 'T.2' ? '.magnet' : '.letter-card').map((x) => x.textContent); assert.ok(lettres.length >= 3); for (const x of lettres) assert.match(x, /^\p{L}$/u, `« ${x} »`); if (lettres.some((x) => /[أإآؤئ]/.test(x))) hamzas += 1; });
  assert.ok(hamzas > 10, `${hamzas} mots avec une hamza sur sa lettre`);
  await langue('fr');
});
await check('A14-01 : T.3, les deux « P » de PAPA sont justes, dans l’ordre qu’on veut', async () => {
  for (let i = 0; i < 12; i += 1) {
    const el = ouvrir('T.3', { niveau: 1 }); const cartes = el.querySelectorAll('.letter-card');
    if (cartes.map((c) => c.textContent).join('') !== 'PAPA') continue;
    for (const k of [2, 3, 0, 1]) cartes[k].click();
    assert.ok(cartes.every((c) => c.classList.contains('lit'))); return;
  }
  assert.fail('PAPA jamais proposé');
});
await check('A12-19 : E.5 en français garde « Je » à tous les niveaux', async () => {
  await parcourir('E.5', [1, 300, 700], 15, (el) => assert.match(el.querySelectorAll('.gesture').map((g) => g.querySelector('.label').textContent).join(' '), /^Je (?:veux manger|joue avec) /));
});
await check('A03-29, A19 : C.3 hors ligne, la phrase en darija est celle du jeu en ligne (enregistrée, ou en attente de son son) ; les autres langues sont entières', async () => {
  await speech.loadDefaultVoices(); await langue('dr');
  await parcourir('C.3', [1, 400], 25, (el) => { const t = titre(el); assert.ok(!/[A-Za-zÀ-ÿ]/.test(t), t); assert.ok(speech.aSaVoix(t) || enAttente(t), `sans son : ${t}`); }, { enLigne: false }); // 11.07 (réponse 24) : « نقيسو » attend son enregistrement
  await langue('fr'); await parcourir('C.3', [400], 5, (el) => assert.match(titre(el), /^Montre d’abord \S+ \S+, puis montre \S+ \S+, puis montre \S+ \S+$/), { enLigne: false });
  await langue('en'); await parcourir('C.3', [1, 400], 5, (el) => { assert.match(titre(el), /^First touch .+, then touch /); assert.equal(noteDe(titre(el))?.lang, 'en', 'lue par la voix anglaise'); }, { enLigne: false });
  await langue('fr');
});
await check('A12-28 : C.1, la phrase de chaque consigne est seule dans son texte, donc traduite en entier', async () => {
  const el = ouvrir('C.1'); const options = tous(el).filter((x) => x.tagName === 'OPTION'); assert.equal(options.length, COMMANDS.length);
  options.forEach((o, i) => { assert.equal(o.children.length, 2); assert.equal(o.children[1].textContent, COMMANDS[i].fr); });
  for (const l of ['dr', 'ar']) { await langue(l); for (const c of COMMANDS) assert.ok(!/[A-Za-zÀ-ÿ]{2}/.test(arabicText(c.fr, l)), c.fr); }
  await langue('fr');
});
await check('A16-13 : C.1 reste sur les 10 premières consignes pas encore acquises', async () => {
  const premieres = new Set(COMMANDS.slice(0, 10).map((c) => c.id));
  for (let i = 0; i < 10; i += 1) for (const c of COMMANDS.slice(0, 2)) await db.addTrial({ id: `c1-${c.id}-${i}`, goalId: 'C.1', item: c.id, result: 'plus', ts: 1000 + i, day: '2026-01-01', meta: {} });
  const attendues = new Set(COMMANDS.slice(2, 12).map((c) => c.id)); const lues = new Set();
  for (let i = 0; i < 40; i += 1) { const el = ouvrir('C.1'); const choix = () => tous(el).find((x) => x.tagName === 'SELECT')?.value; await dodo(6); await jusque(() => attendues.has(choix()), 500); lues.add(choix()); await quitter(); }
  assert.ok(lues.size >= 6 && [...lues].every((x) => attendues.has(x)), [...lues].filter((x) => !attendues.has(x)).join(', ')); assert.ok([...premieres].slice(0, 2).every((x) => !lues.has(x)));
});

// ---------- Mots masqués ----------
await check('A12-10 : un mot masqué par le parent ne revient dans aucun jeu', async () => {
  setHiddenConceptSlugs(['cochon', 'éléphant', 'chien']);
  for (const id of ['B.6', 'B.10', 'C.7', 'G.6', 'G.1', 'E.4', 'B.1', 'C.8']) await parcourir(id, [160, 700], 40, (el) => { const c = concepts(el).map((x) => x.id); assert.ok(!c.some((x) => ['cochon', 'elephant', 'chien'].includes(x)), `${id} : ${c}`); });
  await parcourir('E.4', [1], 60, (el) => assert.notEqual(el.querySelectorAll('.pill').map((x) => x.textContent).join(''), 'éléphant'));
  setHiddenConceptSlugs([]);
});
await check('A12-29 : presque tous les mots masqués, aucun jeu ne plante et chacun garde au moins deux images', async () => {
  for (const visibles of [0, 2, 6]) {
    setHiddenConceptSlugs(CATALOG.slice(visibles).map((c) => c.fr));
    for (const id of [...Object.keys(NEXT_EXERCISES), ...Object.keys(ONLINE_EXERCISES)]) for (const niveau of [1, 900]) { const el = ouvrir(id, { niveau }); if (/^(?:B\.1|B\.4|B\.1[035]|C\.[4-9]|C\.10|Q\.6|P\.4)$/.test(id)) assert.ok(el.querySelectorAll('button.choice').length >= 2, `${id} niveau ${niveau}`); }
    await quitter();
  }
  setHiddenConceptSlugs([]);
});

// ---------- Déroulement ----------
await check('A12-25 : D.6, « Montrer » remontre les actions ; « À toi ! » n’est pas dit après la sortie', async () => {
  const el = ouvrir('D.6'); await dodo(30); const ligne = el.querySelector('.gesture-strip');
  bouton(el, /Cacher/).click(); assert.equal(ligne.style.visibility, 'hidden'); bouton(el, /Montrer/).click(); assert.equal(ligne.style.visibility, '');
  bouton(el, /Cacher/).click(); await quitter(); dits.length = 0; await dodo(300); assert.ok(!dits.includes('À toi !'), dits.join());
});
await check('A03-09, A12-90, A12-91 : jeu quitté aussitôt, sa consigne n’est pas dite dans le suivant', async () => {
  dits.length = 0; ouvrir('C.7', { niveau: 1 }); assert.ok(await jusque(() => dits.some((t) => /^Montre celui/.test(t))), 'jeu gardé ouvert : la consigne est dite'); await quitter();
  dits.length = 0;
  for (const id of [...Object.keys(NEXT_EXERCISES), ...Object.keys(ONLINE_EXERCISES)]) { ouvrir(id, { niveau: 1 }); await quitter(); }
  for (const id of ['C.1', 'C.2', 'C.3']) { ouvrir(id, { niveau: 1, enLigne: false }); await quitter(); }
  await dodo(60); assert.deepEqual(dits, []);
  for (const f of ['ex-next', 'ex-next-ecole', 'ex-online', 'ex-online-mots', 'jeux-outils', 'ex-receptive', 'ex-coop']) assert.ok(!/setTimeout\([^;]*\bspeak\(/.test(source(`modules/${f}.js`)), f);
});
await check('A12-18, A12-22, A12-06 : l’image montrée est celle du mot (E.4, R.1, modèle du puzzle)', () => {
  assert.match(source('modules/ex-next.js'), /class: 'syllables' \}, emojiTile\(w\)/);
  assert.match(source('modules/ex-online.js'), /emojiTile\(isOther \? other : thing\)/);
  assert.match(source('modules/ex-online.js'), /let source = concept;/);
  assert.ok(!/fetchWithTimeout/.test(source('modules/ex-online.js')), 'A12-07 : une image gardée ne se relit pas par le réseau');
});
await check('A12-30 : les boutons parlent d’une fille comme d’un garçon, et sont traduits', async () => {
  for (const t of ['✅ A travaillé sans aide', '10 minutes d’attention ✅']) for (const l of ['ar', 'dr']) { await langue(l); assert.ok(!/[A-Za-zÀ-ÿ]{2}/.test(arabicText(t, l)), `${l} : ${arabicText(t, l)}`); }
  await langue('fr'); assert.ok(!/Restée autonome|Attentive 10/.test(source('modules/ex-next.js')));
});
assert.ok(exTx('Bravo !', 'fr')); assert.deepEqual(rejets, [], rejets.join('\n'));
console.log(`Lot AL, A12 : ${vus} contrôles, tout est bon.`);
process.exit(0);
