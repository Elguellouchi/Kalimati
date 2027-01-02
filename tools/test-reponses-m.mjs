#!/usr/bin/env node
// test-reponses-m.mjs — 11.07, réponses d'Aziz 36, 37, 39, 40, 42, 44, 46, 47, 48, 49 et 50 : moteur des jeux, objectifs, progrès.
// Node seul, sans dépendance : une petite fausse page, une fausse mémoire de téléphone et une fausse voix (les mêmes que test-lot-al-a12.mjs).
// Un contrôle par réponse : les vrais jeux sont ouverts et touchés, les vraies règles calculées. Chacun échoue sur la version d'avant.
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
const db = await import('../db.js');
const speech = await import('../speech.js');
const { setActiveLang } = await M('section-i18n');
const { syncArabicScreen, arabicText } = await M('ecran-arabe');
const { addDays, dayKey, weekKey } = await M('util');
const W = await M('widgets');
const L = await M('levels');
const aba = await M('aba');
const ct = await M('choice-trial');
const { GOALS, goalById } = await M('goals');
const { evaluate } = await M('progress');
const J = dayKey();

const langue = async (l) => { setActiveLang(l); await syncArabicScreen(l); };
const essais = async (id) => (await db.getAllTrials()).filter((t) => t.goalId === id).sort((a, b) => a.ts - b.ts);
const bouton = (el, re) => tous(el).find((x) => x.tagName === 'BUTTON' && re.test(x.textContent));
const EXERCICES = {};
for (const [f, nom] of [['ex-verbal', 'EXERCISES'], ['ex-coop', 'EXERCISES'], ['ex-next', 'NEXT_EXERCISES'], ['ex-online', 'ONLINE_EXERCISES']]) Object.assign(EXERCICES, (await M(f))[nom]);
let nettoyages = [];
const quitter = async () => { W.stopAllChoiceTimers(); nettoyages.forEach((f) => f()); nettoyages = []; speech.stopSpeaking(); document.body.replaceChildren(); avance += 1000; await dodo(5); };
function ouvrir(id, { niveau = null } = {}) {
  if (niveau) L.setLevel(id, niveau);
  W.setActiveGameId(id); W.markGameDemoSeen(id, { persist: false });
  const el = EXERCICES[id]({ parent: true, goalId: id, onCleanup: (f) => nettoyages.push(f), state: {} });
  document.body.replaceChildren(el);
  return el;
}
let rang = 0;
const T = (goalId, jour, result, plus = {}) => { rang += 1; const d = new Date(`${addDays(J, -jour)}T09:00:00`); return { id: `m${rang}`, goalId, day: addDays(J, -jour), week: weekKey(d), ts: d.getTime() + rang, result, prompt: null, item: 'x', intervenant: 'parents', environment: 'home', reinforcer: null, ...plus, meta: { engine: 'R1', kind: 'target', ...(plus.meta || {}) } }; };
const serie = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const note = (id, siens, tousLesEssais = siens) => evaluate(goalById(id), siens, tousLesEssais);
const vider = () => { Object.values(magasins).forEach((m) => m.clear()); ct.resetChoiceTrialCache(); };
const mettre = (liste) => { magasins.trials ||= new Map(); liste.forEach((t) => magasins.trials.set(t.id, t)); };

let vus = 0; const rates = [];
async function check(nom, fn) {
  try { await fn(); vus += 1; console.log(`✅ ${nom}`); } catch (error) { rates.push(nom); console.log(`❌ ${nom}\n   ${String(error?.message || error).split('\n').slice(0, 14).join('\n   ')}`); }
  await quitter();
}
await langue('fr');
await L.loadLevels();

// ---------- 36 : l'étape suivante refusée ----------
await check('Réponse 36 : étape suivante refusée → l’enfant va au dernier niveau de son étape, et y reste jusqu’à l’étape suivante', async () => {
  const monter = async (n, day) => { for (let i = 0; i < n; i += 1) { await aba.recordTrial('B.1', 'plus', { item: `m${day}-${i % 6}` }); if (L.levelOf('B.1').currentLevel !== 45) return; } };
  L.setLevel('B.1', 45);
  await monter(40, 1); // un seul jour : la porte de l'étape (2 jours) refuse le niveau 55
  assert.equal(L.levelOf('B.1').currentLevel, 50, 'dernier niveau de l’étape 1');
  for (let i = 0; i < 12; i += 1) await aba.recordTrial('B.1', 'plus', { item: `m1-${i % 6}` });
  assert.equal(L.levelOf('B.1').currentLevel, 50, 'pas plus loin tant qu’il manque un jour');
  // Trop dur : trois essais sans réussite seule juste après la montée ramènent au niveau d'avant.
  L.setLevel('B.4', 45); while (L.levelOf('B.4').currentLevel === 45) await aba.recordTrial('B.4', 'plus', { item: 'a' });
  for (let i = 0; i < 3; i += 1) await aba.recordTrial('B.4', 'minus', { item: 'a' });
  assert.equal(L.levelOf('B.4').currentLevel, 45, 'le filet de sécurité marche encore');
});

// ---------- 37 : 12 images à la fois ----------
await check('Réponse 37 : grand catalogue, 12 images à la fois, une nouvelle quand une est apprise ; un petit jeu ne change pas', async () => {
  vider();
  const { planNextTrial, applyTrial, defaultTrialState } = await M('trial-engine');
  const jouer = (vivier, jours, reussite, depart = defaultTrialState()) => {
    let etat = depart; let graine = 7; const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
    const vues = new Set(); let max = 0; let reglage = 0; let essaisFaits = 0; const entrees = [];
    for (let j = 0; j < jours; j += 1) for (let i = 0; i < 12; i += 1) {
      const jour = addDays('2026-01-05', j);
      const plan = planNextTrial(etat, vivier, { rand: hasard, day: jour }); etat = plan.state;
      const t = etat.targets[plan.targetId];
      if (plan.kind === 'target' && !vues.has(plan.targetId)) entrees.push({ apprises: Object.values(etat.targets).filter((x) => x.acquired).length });
      if (plan.kind === 'target') vues.add(plan.targetId);
      if (t && t.presentations >= 4) reglage += 1; // l'enfant reçoit l'aide au délai choisi par l'adulte
      essaisFaits += 1;
      etat = applyTrial(etat, { targetId: plan.targetId, result: hasard() < reussite ? 'plus' : 'prompt', day: jour, kind: plan.kind, stage: 1 }).state;
      max = Math.max(max, Object.values(etat.targets).filter((x) => !x.acquired).length);
    }
    return { etat, vues, max, reglage: reglage / essaisFaits, entrees };
  };
  const grand = serie(167, (i) => `mot${i}`);
  const a = jouer(grand, 60, 0.75);
  assert.ok(a.max <= 12, `jamais plus de 12 images en cours d’apprentissage : ${a.max}`);
  a.entrees.forEach((e, i) => assert.ok(i < 12 || e.apprises >= i - 11, `image nouvelle n° ${i + 1} avec ${e.apprises} apprises`));
  assert.ok(a.vues.size > 40, `et l’enfant avance : ${a.vues.size} images travaillées`);
  assert.ok(a.reglage > 0.5, `le délai d’aide de l’adulte sert enfin : ${Math.round(a.reglage * 100)} % des essais (26 % avant)`);
  const zero = jouer(grand, 10, 0); assert.equal(zero.vues.size, 12, 'sans rien apprendre, aucune image nouvelle n’arrive');
  assert.equal(jouer(serie(20, (i) => `p${i}`), 5, 0).vues.size, 20, 'un petit jeu montre toutes ses images, comme avant');
});
await check('Réponse 37 : un enfant déjà avancé continue ses images, même si seule la liste de ses essais est connue', async () => {
  vider();
  const { planNextTrial, applyTrial, defaultTrialState } = await M('trial-engine');
  const grand = serie(167, (i) => `mot${i}`);
  const essai = (item, jour, result) => T('B.13', jour, result, { item });
  const passe = [...serie(30, (i) => [9, 8, 7].map((j) => essai(`mot${i}`, j, 'plus'))).flat(), ...serie(20, (i) => essai(`mot${40 + i}`, 6, i % 2 ? 'plus' : 'minus')), ...serie(4, (i) => essai(`mot${60 + i}`, 5, 'plus')), ...serie(4, (i) => essai(`mot${60 + i}`, 4, 'plus'))];
  const montre = (etat) => { let s = etat; const vues = []; for (let i = 0; i < 40; i += 1) { const p = planNextTrial(s, grand, { rand: Math.random, day: J }); s = p.state; vues.push([p.kind, p.targetId]); } return vues; };
  const verifier = (vues, d) => {
    const cibles = new Set(vues.filter(([k]) => k === 'target').map(([, id]) => id));
    assert.equal(cibles.size, 12, d); for (const id of cibles) { const n = Number(id.slice(3)); assert.ok(n >= 40 && n < 64, `${d} : ${id} n’était pas en cours`); }
    for (let i = 60; i < 64; i += 1) assert.ok(cibles.has(`mot${i}`), `${d} : mot${i}, presque appris, passe d’abord`);
    for (const [k, id] of vues.filter(([x]) => x !== 'target')) assert.ok(k === 'warmup' || Number(id.slice(3)) < 30, `${d} : ${k} garde les images apprises (${id})`);
  };
  // la mémoire de la 11.06, sans groupe : rien n'est recalculé
  let etat = defaultTrialState(); passe.forEach((t) => { etat = applyTrial(etat, { targetId: t.item, result: t.result, day: t.day, kind: 'target', stage: 1 }).state; }); delete etat.actives;
  const avant = JSON.stringify(etat.targets); verifier(montre(etat), 'mémoire gardée'); assert.equal(JSON.stringify(etat.targets), avant, 'aucun compteur changé');
  // aucune mémoire (autre téléphone, essais d'avant) : les essais enregistrés suffisent, et restent tels quels
  mettre(passe); const copie = JSON.stringify([...magasins.trials.values()]);
  await ct.loadTrialState('B.13'); verifier(montre(ct.getTrialState('B.13')), 'essais seuls');
  assert.equal(JSON.stringify([...magasins.trials.values()]), copie, 'aucun essai modifié');
  // le groupe est gardé d'un jour à l'autre
  for (let i = 0; i < 6; i += 1) ct.pickTarget('B.13', grand, Math.random); await dodo(30); // les premières sont un contrôle et l'échauffement
  const gardees = magasins.settings.get('trialState:B.13').actives; assert.equal(gardees.length, 12);
  ct.resetChoiceTrialCache(); await ct.loadTrialState('B.13'); assert.deepEqual(ct.getTrialState('B.13').actives, gardees);
});
await check('Réponse 37 : dans les vrais jeux (B.10, G.1, G.4, T.3, T.4, E.4), les mêmes images reviennent', async () => {
  vider();
  const images = async (id, n, lire, niveau) => { const vues = new Set(); L.setLevel(id, niveau); for (let i = 0; i < n; i += 1) { vues.add(lire(ouvrir(id))); if (i % 10 === 9) await quitter(); } await quitter(); return vues.size; };
  const image = (el) => tous(el).find((x) => x.dataset.concept)?.dataset.concept || el.textContent;
  assert.ok(await images('G.4', 60, image, 160) <= 12, 'G.4');
  assert.ok(await images('T.4', 60, image, 160) <= 12, 'T.4');
  assert.ok(await images('T.3', 60, image, 160) <= 12, 'T.3');
  assert.ok(await images('E.4', 60, (el) => el.querySelectorAll('.pill').map((x) => x.textContent).join(''), 160) <= 12, 'E.4');
  L.setLevel('B.10', 160); for (let i = 0; i < 60; i += 1) { ouvrir('B.10'); if (i % 10 === 9) await quitter(); }
  assert.equal(ct.getTrialState('B.10').actives?.length, 12, 'B.10 : 12 questions');
  // G.1 : un tour = 15 images, et le tour suivant reprend les mêmes
  L.setLevel('G.1', 160);
  // 02/01/2027 (partie 2) : « Pas de mot » est une note de l'adulte, caché à l'enfant ; il ouvre le cadenas pour noter.
  document.body.classList.add('parent');
  const tour = async () => { const el = ouvrir('G.1'); const vues = []; for (let i = 0; i < 15; i += 1) { vues.push(image(el)); avance += 2000; bouton(el, /Pas de mot/).click(); assert.ok(await jusque(() => (i < 14 ? new RegExp(`Image ${i + 2}/15`).test(el.textContent) : bouton(el, /Recommencer/)), 3000), `image ${i + 2}`); } await quitter(); return vues.sort(); };
  const premier = await tour(); assert.equal(new Set(premier).size, 15); assert.deepEqual(await tour(), premier);
  document.body.classList.remove('parent');
});

// ---------- 39 : le rond vert ----------
await check('Réponse 39 : le ✓ vert est sur la bonne image seulement ; la mauvaise n’a ni croix, ni rouge, ni ✓', async () => {
  W.setActiveGameId('B.1'); W.markGameDemoSeen('B.1', { persist: false });
  const choix = ['pomme', 'banane', 'poire'].map((id, i) => ({ correct: i === 0, targetId: id, word: id, render: () => { const e = document.createElement('i'); e.dataset.mot = id; return e; } }));
  const plateau = W.choiceBoard({ gameId: 'B.1', targetId: 'pomme', choices: choix, cols: 3, onAnswer() {} });
  document.body.replaceChildren(plateau); await dodo(5); avance += 5000;
  const de = (mot) => plateau.querySelectorAll('.choice').find((b) => tous(b).some((x) => x.dataset.mot === mot));
  for (const mot of ['banane', 'poire']) { de(mot).click(); avance += 1000; }
  await dodo(10);
  for (const mot of ['banane', 'poire']) { const b = de(mot); assert.ok(!b.querySelector('.check-dot'), `${mot} : pas de ✓`); assert.notEqual(b.getAttribute('aria-pressed'), 'true', `${mot} : pas de bord vert`); assert.doesNotMatch(`${b.className} ${b.textContent}`, /wrong|error|bad|✗|✖|❌/); }
  de('pomme').click(); await dodo(10);
  assert.equal(de('pomme').querySelectorAll('.check-dot').length, 1, 'un ✓ sur la bonne'); assert.equal(plateau.querySelectorAll('.check-dot').length, 1);
});

// ---------- 40 : séances courtes ----------
await check('Réponse 40 : séance courte sans rupture = « faite » ; la deuxième séance du même écran est enregistrée aussi', async () => {
  vider(); document.body.className = 'parent'; // partie 2 : ces notes sont à l'adulte, cadenas ouvert (fermé : tools/test-partie-2-b2.mjs)
  const duree = (e, min) => { e.querySelector('.timer').querySelector('select').value = String(min); }; // la fausse page ne lit pas l'option choisie
  const el = ouvrir('A.1'); duree(el, 10); const minuteur = el.querySelector('.timer').querySelector('.btn');
  const seance = async (n, { ruptures = 0, minutes = 5 } = {}) => {
    minuteur.click(); await dodo(4); for (let i = 0; i < ruptures; i += 1) bouton(el, /Rupture/).click(); avance += minutes * 60000; bouton(el, /Terminer/).click();
    assert.ok(await jusque(async () => (await essais('A.1')).length === n, 1500), `séance ${n} enregistrée`); await dodo(20); return (await essais('A.1'))[n - 1];
  };
  const courte = await seance(1); assert.deepEqual([courte.result, courte.meta.valid, courte.meta.faite, courte.meta.ruptures], ['log', false, true, 0]); assert.match(el.textContent, /Séance faite/);
  bouton(el, /Terminer/).click(); await dodo(30); assert.equal((await essais('A.1')).length, 1, 'un deuxième toucher ne note pas deux fois la même séance');
  const rompue = await seance(2, { ruptures: 2 }); assert.deepEqual([rompue.result, rompue.meta.ruptures], ['minus', 2]);
  minuteur.click(); await dodo(2); assert.equal(el.querySelector('.counter-value').textContent, '0', 'la nouvelle séance repart de zéro');
  assert.ok(await jusque(async () => (await essais('A.1')).length === 3, 3000), 'sablier jusqu’au bout'); const longue = (await essais('A.1'))[2]; assert.deepEqual([longue.result, longue.meta.valid, longue.meta.ruptures], ['plus', true, 0]);
  // ni réussie ni ratée : une séance courte ne casse pas la suite des séances réussies, et se lit sur l'objectif
  const suite = [T('A.1', 4, 'plus'), T('A.1', 3, 'plus'), T('A.1', 2, 'log', { meta: { minutes: 5, faite: true } }), T('A.1', 1, 'plus'), T('A.1', 0, 'plus')];
  assert.equal(note('A.1', suite).status, 'done'); assert.match(note('A.1', suite).detail, /séances courtes faites : 1/);
  // A.4, la même règle et la même deuxième séance
  await quitter(); const a4 = ouvrir('A.4'); duree(a4, 3); const m4 = a4.querySelector('.timer').querySelector('.btn');
  for (const n of [1, 2]) { m4.click(); await dodo(2); avance += 100000; bouton(a4, /sans aide/).click(); assert.ok(await jusque(async () => (await essais('A.4')).length === n, 1500), `A.4 séance ${n}`); await dodo(20); }
  assert.ok((await essais('A.4')).every((t) => t.result === 'log' || t.result === 'plus'));
  document.body.className = '';
});

// ---------- 42 : « Je choisis l'image » ----------
await check('Réponse 42 : « Je choisis l’image », erreur au premier essai = « non réussi » ; bonne image tout de suite = « avec aide »', async () => {
  vider();
  for (const [erreur, attendu] of [[true, 'minus'], [false, 'prompt']]) {
    const el = ouvrir('H.3'); await dodo(5); bouton(el, /Je choisis/).click(); await dodo(10); avance += 5000;
    const avant = (await essais('H.3')).length; const { ASSOCIATIONS } = await M('content'); const texte = el.querySelector('.adult-text').textContent;
    const bonne = ASSOCIATIONS.find((x) => texte.includes(arabicText(x.end)) && texte.includes(arabicText(x.start)));
    const cartes = el.querySelectorAll('.choice'); const estBonne = (b) => b.textContent.includes(bonne.end) || tous(b).some((x) => Object.values(x.dataset).includes(bonne.id));
    assert.equal(cartes.filter(estBonne).length, 1, 'une seule bonne image');
    if (erreur) { cartes.find((b) => !estBonne(b)).click(); avance += 1500; }
    cartes.find(estBonne).click();
    assert.ok(await jusque(async () => (await essais('H.3')).length === avant + 1, 2000), 'essai écrit'); const t = (await essais('H.3')).at(-1);
    assert.equal(t.result, attendu); await quitter();
  }
});

// ---------- 44 : imiter des gestes ----------
await check('Réponse 44 : D.1, seuls comptent les essais notés par l’adulte (ou corrigés par lui)', () => {
  const seul = serie(5, () => T('D.1', 0, 'plus', { meta: { auto: true, atelier: 'miroir' } }));
  const n = note('D.1', seul); assert.notEqual(n.status, 'done', 'cinq touchers de l’enfant ne suffisent plus'); assert.match(n.detail, /enfant seul, pas comptés : 5/);
  assert.equal(note('D.1', [...seul, ...serie(5, () => T('D.1', 0, 'plus'))]).status, 'done', 'notés par l’adulte');
  assert.equal(note('D.1', serie(5, () => T('D.1', 0, 'plus', { meta: { auto: true, corrige: true } }))).status, 'done', 'vus et corrigés par l’adulte');
});

// ---------- 46 : deux lieux ----------
await check('Réponse 46 : « 5 compétences », chaque jeu réussi dans deux lieux, sur les 4 dernières semaines', () => {
  const jeux = ['B.1', 'B.2', 'C.1', 'C.2', 'D.2']; const dans = (lieu, jour, liste = jeux) => liste.map((id) => T(id, jour, 'plus', { environment: lieu }));
  for (const [id, ici, ailleurs] of [['P.1', 'home', 'school'], ['P.2', 'school', 'clinic']]) {
    assert.notEqual(note(id, [], dans(ici, 2)).status, 'done', `${id} : un seul lieu ne suffit pas`);
    assert.equal(note(id, [], [...dans(ici, 2), ...dans(ailleurs, 20)]).status, 'done', `${id} : deux lieux`);
    assert.notEqual(note(id, [], [...dans(ici, 2), ...dans(ailleurs, 30)]).status, 'done', `${id} : il y a plus de 4 semaines`);
    assert.notEqual(note(id, [], [...dans(ici, 2), ...dans(ailleurs, 2, jeux.slice(1))]).status, 'done', `${id} : quatre seulement`);
  }
});

// ---------- 47 : les durées promises ----------
await check('Réponse 47 : 8 jours différents pour « 2 semaines », 4 pour « 4 séances » et « 4 matins », deux lieux pour G.3', () => {
  const reussites = (id, jours, parJour) => serie(jours, (j) => serie(parJour, () => T(id, j, 'plus', { reinforcer: 'bulles' }))).flat();
  const promesses = GOALS.filter((g) => /2 semaines|^4 séances|^4 matins/.test(g.criterion) && !['weekly', 'daily', 'reinforcers', 'sessions'].includes(g.rule.type));
  assert.ok(promesses.length >= 10, promesses.map((g) => g.id).join(' '));
  for (const g of promesses) {
    const jours = /2 semaines/.test(g.criterion) ? 8 : 4;
    assert.notEqual(note(g.id, reussites(g.id, 1, 30)).status, 'done', `${g.id} : trente réussites le même jour`);
    assert.notEqual(note(g.id, reussites(g.id, jours - 1, 5)).status, 'done', `${g.id} : ${jours - 1} jours`);
    assert.equal(note(g.id, reussites(g.id, jours, 5)).status, 'done', `${g.id} : ${jours} jours`);
    assert.match(g.criterion, new RegExp(`${jours} jours différents|4 matins`), `${g.id} : le texte le dit`);
  }
  const forts = ['chatouilles', 'highfive', 'chanson', 'figurine', 'bulles', 'ballon']; const { length } = forts;
  const a2 = (jours) => serie(jours, (j) => forts.flatMap((r) => serie(Math.ceil(5 / jours) + 1, () => T('B.1', j, 'plus', { reinforcer: r })))).flat();
  assert.equal(length, 6); assert.notEqual(note('A.2', [], a2(1)).status, 'done', 'A.2 : un seul jour'); assert.equal(note('A.2', [], a2(8)).status, 'done', 'A.2 : 8 jours');
  const g3 = (lieux) => serie(8, (i) => T('G.3', 0, 'plus', { item: `i${i}`, meta: { place: lieux[i % lieux.length] } }));
  assert.notEqual(note('G.3', g3(['home'])).status, 'done', 'G.3 : la maison seule'); assert.equal(note('G.3', g3(['home', 'school'])).status, 'done', 'G.3 : maison et classe');
});

// ---------- 48 : la date gardée ----------
await check('Réponse 48 : « Atteint le … » reste, avec « à consolider » ; ce qui était atteint avant la mise à jour le reste avec sa date', async () => {
  vider();
  const { evaluateAll, statusText } = await M('spaces'); const { marquerDepart, chercherAtteints, ATTEINTS_KEY } = await M('objectifs-atteints');
  // Avant la mise à jour : N.2 atteint en un seul jour (règle de la 11.06), V.2 atteint puis perdu… puis un jour de plus.
  // 31/12/2026 : l'exemple « perdu » était F.3. F.3 ne se perd plus (se taire n'est pas une erreur, test-securite-enfant.mjs) ; V.2 a la même forme de règle.
  const avant = [...serie(10, () => T('N.2', 6, 'plus')), ...serie(10, () => T('V.2', 9, 'plus')), ...serie(10, () => T('V.2', 8, 'minus'))];
  mettre(avant); await marquerDepart(); const copie = JSON.stringify([...magasins.trials.values()]);
  let r = (await evaluateAll()).results; const le = (j) => addDays(J, -j);
  assert.deepEqual([r.get('N.2').status, r.get('N.2').day, Boolean(r.get('N.2').aConsolider)], ['done', le(6), false], 'atteint avec l’ancienne règle : il le reste');
  assert.match(statusText(r.get('N.2')), new RegExp(`Atteint le ${le(6).split('-').reverse().join('/')}$`));
  assert.deepEqual([r.get('V.2').status, r.get('V.2').day, r.get('V.2').aConsolider], ['done', le(9), true], 'perdu : à consolider, avec sa date'); assert.match(statusText(r.get('V.2')), /Atteint le .* · à consolider/); assert.ok(r.get('V.2').pct < 100);
  assert.equal(JSON.stringify([...magasins.trials.values()]), copie, 'aucun essai modifié');
  // Après la mise à jour : la nouvelle règle seule donne une nouvelle date.
  mettre(serie(5, () => T('U.1', 0, 'plus')).map((t) => ({ ...t, ts: Date.now() + 1000 }))); r = (await evaluateAll()).results; assert.equal(r.get('U.1').status, 'progress', 'cinq réussites le même jour');
  // La date ne bouge plus, même si l'enfant rate, ou si l'objectif est regardé un autre jour.
  mettre(serie(10, () => ({ ...T('N.2', 0, 'minus'), ts: Date.now() + 2000 }))); r = (await evaluateAll()).results;
  assert.deepEqual([r.get('N.2').status, r.get('N.2').day, r.get('N.2').aConsolider], ['done', le(6), true]);
  const garde = magasins.settings.get(ATTEINTS_KEY); assert.equal(garde.atteints['N.2'].jour, le(6)); assert.equal(chercherAtteints(garde, [...magasins.trials.values()]), null, 'rien à réécrire');
  // Deux téléphones : la date la plus ancienne gagne, rien ne se perd.
  const { fusionnerAtteints } = await M('donnees-famille'); const uni = fusionnerAtteints(garde, { ...garde, atteints: { 'N.2': { jour: le(3) }, 'X.4': { jour: le(1) } } }); assert.deepEqual([uni.atteints['N.2'].jour, uni.atteints['X.4'].jour, uni.atteints['V.2'].jour], [le(6), le(1), le(9)]);
  // Les mêmes mots en arabe, sans français.
  await langue('ar'); assert.doesNotMatch(arabicText('✅ Atteint le 24/10/2026 · à consolider'), /[A-Za-zÀ-ÿ]/); await langue('fr');
});
await check('Réponse 48 : la fiche du cabinet et le résumé disent la même date', async () => {
  const { normalizeFollowup, goalStateText } = await M('followup-schema'); const { buildFollowupCard } = await M('followup'); const { evaluateAll } = await M('spaces');
  const r = (await evaluateAll()).results; const carte = normalizeFollowup(JSON.parse(JSON.stringify(await buildFollowupCard()))); const n2 = carte.goals.find((g) => g.id === 'N.2');
  assert.deepEqual([n2.day, n2.consolider], [r.get('N.2').day, true]); assert.equal(goalStateText(n2), `Atteint le ${n2.day.split('-').reverse().join('/')} · à consolider`);
});

// ---------- 49 : l'autocollant de l'ami ----------
await check('Réponse 49 : l’autocollant de l’ami après 5 réussites, notées par l’adulte ou mesurées par le jeu', async () => {
  vider(); const { createNavigator, REGISTRY } = await M('spaces'); const { defaultCards } = await import('../data.js'); const { h } = await M('util');
  const vue = h('div', { id: 'view' }); document.body.replaceChildren(vue); navigator.onLine = false; const vrai = REGISTRY['G.2']; REGISTRY['G.2'] = () => h('p', {}, 'jeu');
  const nav = createNavigator({ container: vue, state: { lang: 'fr', parent: false, cards: defaultCards(), onlyReviewed: false, space: 'session' }, goHome() {} });
  nav.openGoal('G.2', () => h('p', {}, 'liste')); assert.ok(await jusque(() => /jeu/.test(vue.textContent), 3000));
  const gagne = () => (magasins.settings.get('friendsAlbum')?.unlocked || []).length > 0;
  for (const meta of [{}, { auto: true }, {}, { auto: true }]) await aba.recordTrial('G.2', 'plus', { item: 'court', meta });
  await aba.recordTrial('G.2', 'prompt', { item: 'court' }); await dodo(40); assert.equal(gagne(), false, 'pas après 4 réussites et une aide');
  await aba.recordTrial('G.2', 'plus', { item: 'mange' }); assert.ok(await jusque(gagne, 1500), 'à la cinquième');
  nav.leave(); REGISTRY['G.2'] = vrai; navigator.onLine = true;
});

// ---------- 50 : les nouvelles images ----------
await check('Réponse 50 : « 80 % » ne compte que les nouvelles images, comme les étoiles et les graphiques', async () => {
  const jour = (j, connues, plus, moins) => [...serie(connues, (i) => T('B.4', j, 'plus', { item: `connue${i}`, meta: { kind: 'review' } })), ...serie(plus, (i) => T('B.4', j, 'plus', { item: `p${i}` })), ...serie(moins, (i) => T('B.4', j, 'minus', { item: `p${i}` }))];
  const flatte = [0, 1, 2].flatMap((j) => jour(j, 20, 5, 5)); // 83 % avec les images déjà vues, 50 % sans elles
  assert.notEqual(note('B.4', flatte).status, 'done', 'les révisions ne font plus réussir l’objectif');
  const vraies = [0, 1, 2].flatMap((j) => jour(j, 3, 10, 2)); assert.equal(note('B.4', vraies).status, 'done');
  const penalise = [0, 1, 2].flatMap((j) => [...serie(6, () => T('B.4', j, 'minus', { meta: { kind: 'probe-maintien' } })), ...jour(j, 0, 10, 1)]); assert.equal(note('B.4', penalise).status, 'done', 'un contrôle raté ne fait pas rater');
  const { goalChartData } = await M('goal-charts'); const barre = goalChartData(flatte, 'B.4', { days: 7 }).days.find((d) => d.day === J); assert.deepEqual([barre.plus, barre.minus, barre.revues], [5, 5, 20], 'le graphique compte pareil, et dit les images déjà vues à part');
  const etoiles = L.levelOf('B.6').starsInLevel; await aba.recordTrial('B.6', 'plus', { item: 'x', meta: { kind: 'review' } }); assert.equal(L.levelOf('B.6').starsInLevel, etoiles, 'les étoiles aussi');
});

// ---------- Règles communes ----------
await check('Les nouvelles phrases existent en arabe, sans français ; les nouveaux fichiers marchent hors ligne et restent sous 800 lignes', async () => {
  for (const g of GOALS) for (const lang of ['ar', 'dr']) { await langue(lang); assert.doesNotMatch(arabicText(g.criterion).replace(/PECS|ATEC/g, ''), /[A-Za-zÀ-ÿ]{3,}/, `${g.id} (${lang}) : ${arabicText(g.criterion)}`); }
  await langue('fr'); const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of ['groupe-actif', 'essais-comptes', 'objectifs-atteints', 'regles-1106']) { assert.ok(sw.includes(`./modules/${f}.js`), f); assert.ok(fs.readFileSync(path.join(ROOT, `modules/${f}.js`), 'utf8').split('\n').length <= 800); }
});

assert.deepEqual(rejets, [], 'aucune erreur en arrière-plan');
if (rates.length) { console.log(`\ntest-reponses-m : ${rates.length} contrôle(s) raté(s) sur ${rates.length + vus}`); process.exit(1); }
console.log(`\ntest-reponses-m : ${vus} contrôles réussis`);
process.exit(0);
