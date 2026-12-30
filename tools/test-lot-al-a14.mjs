// test-lot-al-a14.mjs — Lot AL, groupe A14 : lettres, prénom, nombres, écriture, langage, orthophonie et journal ABC.
// Node seul, sans dépendance : une petite fausse page et une petite fausse mémoire de téléphone, écrites ici.
import assert from 'node:assert/strict';

const dodo = (ms = 0) => new Promise((r) => { setTimeout(r, ms); });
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
  before(...liste) { const p = this.parentElement; for (const x of liste) { const n = x instanceof Node ? x : texteDe(x); n.remove(); n.parentElement = p; p.children.splice(p.children.indexOf(this), 0, n); } }
  after(...liste) { const p = this.parentElement; const i = p.children.indexOf(this) + 1; liste.forEach((x, k) => { const n = x instanceof Node ? x : texteDe(x); n.remove(); n.parentElement = p; p.children.splice(i + k, 0, n); }); }
  replaceWith(...liste) { this.before(...liste); this.remove(); }
}
const texteDe = (x) => { const n = new Node(); n.texte = String(x); return n; };
class Element extends Node {
  constructor(tag = 'div') {
    super();
    this.tagName = String(tag).toUpperCase(); this.className = ''; this.attrs = {}; this.dataset = {}; this.value = ''; this.offsetWidth = 1;
    this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
    const mots = () => new Set(this.className.split(/\s+/).filter(Boolean)); const pose = (s) => { this.className = [...s].join(' '); };
    this.classList = { contains: (c) => mots().has(c), add: (...c) => pose(new Set([...mots(), ...c])), remove: (...c) => pose([...mots()].filter((x) => !c.includes(x))), toggle: (c, on = !mots().has(c)) => { const s = mots(); if (on) s.add(c); else s.delete(c); pose(s); return on; } };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (['value', 'disabled', 'hidden', 'type'].includes(k)) this[k] = k === 'value' || k === 'type' ? String(v) : true; if (k === 'checked') this.checked = true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  addEventListener() {} removeEventListener() {} scrollIntoView() {} focus() {} setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 340, height: 340, right: 340, bottom: 340 }; }
  get clientWidth() { return 340; }
  get options() { return tous(this).filter((x) => x.tagName === 'OPTION'); }
  querySelectorAll(sel) { return tous(this).filter((x) => sel.split(',').some((s) => egal(x, s.trim()))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { let n = this; while (n) { if (n instanceof Element && egal(n, sel)) return n; n = n.parentElement; } return null; }
  getContext() { this.dessin ||= toile(); return this.dessin; }
  click() { if (!this.disabled) return this.onclick?.({ target: this }); return undefined; }
}
const tous = (n) => n.children.flatMap((c) => [...(c instanceof Element ? [c] : []), ...tous(c)]);
const egal = (x, s) => { const [, tag, reste] = /^([a-z0-9]*)(.*)$/i.exec(s.split(' ').at(-1)); return (!tag || x.tagName === tag.toUpperCase()) && (reste.match(/\.[\w-]+/g) || []).every((c) => x.classList.contains(c.slice(1))); };
// Toile : garde les traits et les flèches. `encre` dit quels points la police du téléphone aurait noircis.
let encre = () => false;
const toile = () => {
  const vu = []; const base = { vu, measureText: () => ({ width: 100 }), getImageData: (x, y, w, ht) => { const data = new Uint8ClampedArray(w * ht * 4); for (let j = 0; j < ht; j += 1) for (let i = 0; i < w; i += 1) if (encre(i / w, j / ht)) data[(j * w + i) * 4 + 3] = 255; return { data }; } };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : (...a) => { vu.push([k, ...a]); }), set: () => true });
};
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('window', globalThis); def('Node', Node); def('Element', Element); def('HTMLElement', Element); def('DocumentFragment', class extends Node {}); def('Document', class {});
const body = new Element('body');
def('document', { body, documentElement: new Element('html'), head: new Element('head'), hidden: false, visibilityState: 'visible', createElement: (t) => new Element(t), createTextNode: texteDe, importNode: (n) => n, createTreeWalker: () => ({ nextNode: () => null }), createElementNS: (n, t) => new Element(t), addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null });
def('DOMParser', class { parseFromString() { const svg = new Element('svg'); svg.nodeName = 'svg'; return { documentElement: svg, querySelector: () => null }; } });
def('MutationObserver', class { observe() {} disconnect() {} takeRecords() { return []; } }); def('NodeFilter', {});
def('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
def('requestAnimationFrame', (f) => setTimeout(f, 0)); def('cancelAnimationFrame', clearTimeout); def('addEventListener', () => {}); def('dispatchEvent', () => {});
def('matchMedia', () => ({ matches: false, addEventListener() {} }));
def('Audio', class { play() { return Promise.reject(new Error('pas de son ici')); } pause() {} addEventListener() {} });
def('fetch', async () => { throw new Error('hors ligne'); });
def('navigator', { userAgent: 'essai', onLine: false, maxTouchPoints: 0 });

// ---------- Fausse mémoire du téléphone ----------
const magasins = {}; const panne = { put: false, delete: false, getAll: false };
def('IDBRequest', class { }); def('IDBKeyRange', {});
const magasin = (nom, tx) => {
  const m = magasins[nom] ||= new Map();
  const demande = (genre, action) => {
    if (panne[genre]) throw Object.assign(new Error('place insuffisante'), { name: 'QuotaExceededError' });
    const r = new IDBRequest(); tx.attente += 1;
    setTimeout(() => { r.result = structuredClone(action()); r.onsuccess?.({ target: r }); tx.attente -= 1; tx.finir(); }, 0);
    return r;
  };
  const lire = { get: (k) => demande('get', () => m.get(k)), getAll: () => demande('getAll', () => [...m.values()]), count: () => demande('get', () => m.size) };
  return { ...lire, index: () => lire, createIndex() {}, indexNames: { contains: () => true }, put: (v, k) => { const copie = structuredClone(v); return demande('put', () => { m.set(k ?? v.id ?? v.key, copie); return k; }); }, delete: (k) => demande('delete', () => { m.delete(k); }) };
};
const transaction = () => { const tx = { attente: 0, objectStore: (nom) => magasin(nom, tx), finir() { if (!tx.attente && !tx.fini) { tx.fini = true; setTimeout(() => tx.oncomplete?.(), 0); } } }; return tx; };
def('indexedDB', { open: () => { const r = new IDBRequest(); r.result = { objectStoreNames: { contains: () => true }, transaction, close() {} }; setTimeout(() => r.onsuccess?.(), 0); return r; } });

const M = (f) => import(`../modules/${f}.js`);
const db = await import('../db.js');
const { setActiveLang } = await M('section-i18n');
const { syncArabicScreen, arabicText } = await M('ecran-arabe');
const essais = () => db.getAllTrials();
const bouton = (el, texte) => tous(el).find((x) => x.tagName === 'BUTTON' && x.textContent.includes(texte));
const montrer = async (el) => { document.body.replaceChildren(el); await dodo(20); return el; };

// ---------- 1. Prénom et lettres (A14-02, A14-06, A14-01) ----------
const A = await M('ex-academic');
{
  const plat = (x) => x.normalize('NFD').replace(/[\u0300-\u036f\u064B-\u0655]/g, '').toUpperCase();
  for (const nom of ['INÈS', 'Inés', 'ZOÉ', 'LÉO', 'LÉÏLA', 'Lina Rose', 'YASMINE', 'أمين', 'آدم']) {
    const mots = nom.split(' ').map(plat);
    for (let stage = 1; stage <= 6; stage += 1) for (let k = 0; k < 40; k += 1) {
      const faux = A.nameDistractors(nom, stage, Math.random).map(plat);
      assert.ok(faux.length >= 2 && !faux.some((w) => w === plat(nom) || mots.includes(w)), `${nom} : un piège est le même prénom (${faux})`);
      assert.equal(new Set(faux).size, faux.length, `${nom} : pièges en double`);
    }
  }
  assert.deepEqual(A.lettersOf('Lina-Rose B'), [...'LinaRoseB']);
  assert.equal(A.lettersOf('عبد الله').join(''), 'عبدالله');
}

// A14-12 : « I » en modèle et « l » en choix ont la même forme. En même casse, les deux restent.
{
  const casses = (model, answer) => ({ model, answer }); const abc = [...'ABCILMT'];
  for (const [m, r] of [['upper', 'lower'], ['lower', 'upper']]) { assert.ok(!A.lettresPieges('I', abc, casses(m, r)).includes('L')); assert.ok(!A.lettresPieges('L', abc, casses(m, r)).includes('I')); assert.ok(A.lettresPieges('M', abc, casses(m, r)).includes('L')); }
  assert.ok(A.lettresPieges('I', abc, casses('upper', 'upper')).includes('L'));
  assert.ok(A.lettresPieges('I', abc, casses('upper', 'lower')).includes('I'), 'la bonne lettre reste');
}

// ---------- 2. Nombres : la bonne réponse n'a pas toujours le même rang (A14-04) ----------
for (const count of [4, 5, 6]) {
  for (const answer of [3, 7, 12, 19]) {
    const rangs = new Map();
    for (let k = 0; k < 600; k += 1) {
      const choix = A.numberChoices(answer, { count, near: A.nearDigits(answer, count) }).map((c) => Number(c.emoji));
      assert.equal(choix.length, count); assert.equal(new Set(choix).size, count); assert.ok(choix.every((x) => x >= 1 && x <= 20));
      const rang = [...choix].sort((a, b) => a - b).indexOf(answer); rangs.set(rang, (rangs.get(rang) || 0) + 1);
    }
    assert.ok(Math.max(...rangs.values()) < 600 * 0.6, `${answer} parmi ${count} : rang prévisible ${[...rangs]}`);
  }
}

// ---------- 3. Écriture ----------
const W = await M('ex-writing');
const angle = ([x1, y1], [x2, y2]) => Math.atan2(y2 - y1, x2 - x1);
const ecart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * (180 / Math.PI);
const ev = (x, y, pointerId = 1) => ({ clientX: x, clientY: y, pointerId });
const ouvrirPad = async (spec, tol) => { const pad = W.writingPad(spec, 1, tol); await montrer(pad.element); return pad; };
// Les traits du modèle, relus dans ce que la toile a dessiné (rail du niveau 1), et l'angle de chaque flèche.
const modele = (pad) => {
  const traits = []; const fleches = []; let ligne = null;
  for (const [k, ...a] of pad.element.getContext().vu) {
    if (k === 'clearRect') { traits.length = 0; fleches.length = 0; }
    if (k === 'moveTo') ligne = [a]; else if (k === 'lineTo') ligne?.push(a); else if (k === 'stroke' && ligne) { traits.push(ligne); ligne = null; } else if (k === 'rotate') fleches.push(a[0]);
  }
  return { traits, fleches };
};
const passer = (pad, points, id = 1) => { const c = pad.element; c.onpointerdown(ev(...points[0], id)); points.forEach((p) => c.onpointermove(ev(...p, id))); c.onpointerup(ev(...points.at(-1), id)); };
const fin = (trait) => trait.flatMap((p, i) => { if (!i) return [p]; const q = trait[i - 1]; const n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 4)); return Array.from({ length: n }, (_, k) => [q[0] + ((p[0] - q[0]) * (k + 1)) / n, q[1] + ((p[1] - q[1]) * (k + 1)) / n]); });
{
  // Flèche de départ : dans le sens du début du trait (A14-24). Le point du i et du j est trop petit pour avoir un sens.
  const modeles = [...Object.entries(W.SHAPES).map(([id, s]) => [id, { strokes: s.strokes }]), ...[...'abcdefghijklmnopqrstuvwxyz'].flatMap((l) => [[l, { word: l, preserveCase: true }], [l.toUpperCase(), { word: l.toUpperCase() }]])];
  assert.equal(modeles.length, 61);
  for (const [nom, spec] of modeles) {
    const { traits, fleches } = modele(await ouvrirPad(spec));
    assert.ok(traits.length && traits.length === fleches.length, `${nom} : une flèche par trait`);
    traits.forEach((t, i) => { const debut = fin(t).find((p) => Math.hypot(p[0] - t[0][0], p[1] - t[0][1]) > 9); if (debut) assert.ok(ecart(fleches[i], angle(t[0], debut)) < 25, `${nom} : flèche à ${Math.round(ecart(fleches[i], angle(t[0], debut)))}° du trait`); });
  }
  // b, d, p, q : la boucle touche la barre (A14-26).
  for (const l of 'bdpq') { const [un, deux] = W.LOWER_LETTERS[l]; const [barre, boucle] = un.length === 2 ? [un, deux] : [deux, un]; for (const bout of [boucle[0], boucle.at(-1)]) assert.ok(Math.abs(bout[0] - barre[0][0]) <= 0.02, `${l} : boucle loin de la barre`); }
}
{
  // Un bon tracé réussit, un simple trait ou un gribouillage non (A14-21).
  for (const [spec, tol] of [[{ word: 'ADAM' }], [{ word: 'MOHAMED' }], [{ word: 'ABDERRAHMANE' }], [{ word: 'lina', preserveCase: true }], [{ word: 'mohamed', preserveCase: true }], [{ strokes: W.SHAPES.rond.strokes }, 30]]) {
    const nom = spec.word || 'rond';
    const bon = await ouvrirPad(spec, tol); const { traits } = modele(bon); traits.forEach((t) => passer(bon, fin(t)));
    assert.ok(bon.score() >= 95, `${nom} bien tracé : ${bon.score()} %`);
    const tremble = await ouvrirPad(spec, tol); traits.forEach((t) => passer(tremble, fin(t).map(([x, y], i) => [x + (i % 2 ? 4 : -4), y + (i % 3 ? 3 : -3)])));
    assert.ok(tremble.score() >= 70, `${nom} tracé en tremblant : ${tremble.score()} %`);
    const xs = traits.flat().map((p) => p[0]); const ys = traits.flat().map((p) => p[1]); const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const trait = await ouvrirPad(spec, tol); passer(trait, fin([[x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]]));
    assert.ok(trait.score() < 70, `${nom} : un simple trait donne ${trait.score()} %`);
  }
  const case1 = [{ x: 0, y: 0, w: 100, h: 100, strokes: [[[0.5, 0], [0.5, 1]]] }]; assert.equal(W.heightShare(case1, [[50, 10], [50, 70]]), 1); assert.equal(W.heightShare(case1, [[0, 50], [100, 50]]), 0); assert.equal(W.heightShare([{ ...case1[0], strokes: W.SHAPES.h.strokes }], [[0, 50], [100, 50]]), 1);
  assert.equal(W.inkShare(100, 200), 1); assert.equal(W.inkShare(100, 500), 0.5); assert.equal(W.inkShare(0, 500), 1);
  assert.equal(W.strokeLength([[0, 0], [30, 0], [60, 0]]), 60); assert.equal(W.strokeLength([[0, 0], [3, 0], [0, 0], [3, 0]], 8), 0);
}
{
  // La paume (A14-23) et le toucher interrompu (A14-28).
  const spec = { strokes: W.SHAPES.h.strokes }; const [t] = modele(await ouvrirPad(spec)).traits; const pts = fin(t); const paume = [300, 320];
  const avant = await ouvrirPad(spec); avant.element.onpointerdown(ev(...paume, 9)); passer(avant, pts, 1); avant.element.onpointerup(ev(...paume, 9));
  assert.equal(avant.score(), 100, 'paume posée avant le doigt');
  const pendant = await ouvrirPad(spec); const c = pendant.element; c.onpointerdown(ev(...pts[0], 1)); pts.forEach((p, i) => { if (i === 20) c.onpointerdown(ev(...paume, 9)); c.onpointermove(ev(...paume, 9)); c.onpointermove(ev(...p, 1)); }); c.onpointerup(ev(...paume, 9)); c.onpointerup(ev(...pts.at(-1), 1));
  assert.equal(pendant.score(), 100, 'paume posée pendant le trait'); assert.equal(pendant.inkCount(), 1);
  const coupe = await ouvrirPad(spec); coupe.element.onpointerdown(ev(...pts[0], 1)); pts.forEach((p) => coupe.element.onpointermove(ev(...p, 1))); coupe.element.onpointercancel(ev(...pts.at(-1), 1));
  assert.equal(coupe.score(), 100, 'toucher interrompu par le téléphone : trait gardé');
}
{
  // Un tracé = un essai (A14-20) ; écriture en panne dite, et rejouable (A14-82).
  const el = await montrer(W.EXERCISES['S.1']()); const pad = tous(el).find((x) => x.tagName === 'CANVAS'); const verifier = bouton(el, 'Vérifier');
  const [t] = modele({ element: pad }).traits; const tracer = () => passer({ element: pad }, fin(t));
  verifier.click(); await dodo(30); assert.equal((await essais()).length, 0, 'rien tracé : rien noté');
  panne.put = true; tracer(); await verifier.click(); panne.put = false;
  assert.equal((await essais()).length, 0); assert.match(el.textContent, /n’a pas pu être noté/);
  verifier.click(); verifier.click(); await dodo(30); verifier.click(); await dodo(30);
  assert.deepEqual((await essais()).map((x) => [x.goalId, x.result]), [['S.1', 'prompt']], 'quatre touchers : un essai');
}
{
  // Mot que nos traits ne savent pas dessiner : la police sert de modèle ; sans modèle, rien n'est noté (A14-22).
  for (const w of ['محمد', 'ⵎⵓⵃ', '马', 'Œuf', 'Иван']) assert.equal(W.drawnByFont({ word: w }), true, w);
  for (const w of ['ADAM', 'Inès', 'Lina Rose', "N'Golo", 'Léïla']) assert.equal(W.drawnByFont({ word: w }), false, w);
  assert.equal(W.drawnByFont({ strokes: [] }), false);
  const avant = (await essais()).length; encre = () => false;
  const vide = await montrer(W.workshop({ goalId: 'S.3', plusFromLevel: 2, options: [{ id: 'prenom', label: 'Prénom', spec: () => ({ word: 'ⵎⵓⵃ' }) }] }));
  passer({ element: tous(vide).find((x) => x.tagName === 'CANVAS') }, [[20, 20], [200, 20]]); await bouton(vide, 'Vérifier').click();
  assert.equal((await essais()).length, avant); assert.match(vide.textContent, /La mesure n’est pas possible/);
  encre = (x, y) => Math.abs(y - 0.5) < 0.04 && x > 0.2 && x < 0.8;
  const police = await ouvrirPad({ word: 'ⵎⵓⵃ' }); assert.equal(police.hasModel(), true); encre = () => false;
}

// ---------- 4. Langage ----------
const V = await M('ex-verbal'); const { CATALOG } = await M('catalog'); const { VERBS, RHYMES, ASSOCIATIONS } = await M('content'); const { RHYMES_AR } = await M('contenu-arabe');
{
  // « le chien mange », « l'éléphant dort » : le bon petit mot pour chaque animal (A14-38).
  const mange = VERBS.find((v) => v.id === 'mange'); const animaux = CATALOG.filter((c) => c.emoji && ['ferme', 'sauvages'].includes(c.cat));
  assert.ok(animaux.length > 20);
  for (const a of animaux) assert.match(V.g1Phrase(a, mange), /^(?:(?:le|la|les) [^aeiouyéèêâîôû]|l['’][aeiouyhéèêâîôû])/i, a.fr);
  const phrases = animaux.map((a) => V.g1Phrase(a, mange)); for (const p of ['la vache mange', 'l’éléphant mange', 'l’étoile de mer mange', 'le lion mange']) assert.ok(phrases.includes(p), p);
}
const pasDeDouble = (nom) => {
  for (const [banque, items] of [['rimes', RHYMES], ['associations', ASSOCIATIONS], ['rimes arabes', RHYMES_AR]]) for (const bonne of items) for (let k = 0; k < 20; k += 1) {
    const vus = [bonne, ...V.autresImages(items, bonne, 2)];
    assert.equal(vus.length, 3, `${nom}, ${banque} : trois images`);
    assert.equal(new Set(vus.map((x) => x.emoji)).size, 3, `${nom}, ${banque}, ${bonne.end} : deux images pareilles`);
    assert.equal(new Set(vus.map((x) => arabicText(x.end))).size, 3, `${nom}, ${banque}, ${bonne.end} : deux fois le même mot`);
  }
};
pasDeDouble('fr'); // A14-36

// ---------- 5. Orthophonie : deux touchers = une note ; sans micro, pas de latence (A21-27, A14-80, A14-72) ----------
{
  const O = await M('ex-ortho'); const sorties = [];
  const ouvrir = async (lang) => { const el = await montrer(O.orthoScreen({ lang, onCleanup: (f) => sorties.push(f) })); bouton(el, 'Articulation').click(); await dodo(10); return el; };
  const el = await ouvrir('fr'); bouton(el, 'Autre mot').click(); const exact = bouton(el, '✅ Exact'); exact.click(); exact.click(); await dodo(60);
  const notes = await db.getAllOrthoLogs(); assert.equal(notes.length, 1, 'double toucher : une note'); assert.equal(notes[0].latencyMs, null); assert.equal(notes[0].protocol, 'dttc');
  panne.put = true; bouton(el, '✅ Exact').click(); await dodo(60); panne.put = false; assert.match(el.textContent, /n’a pas pu être noté/); assert.equal((await db.getAllOrthoLogs()).length, 1);
  assert.match((await ouvrir('dr')).textContent, /\/b\//); assert.doesNotMatch(document.body.textContent, /pas dans la liste/);
  for (const f of sorties) await f();
}

// ---------- 6. Journal ABC ----------
const J = await M('ex-abc');
{
  assert.equal(J.suggestFunction([], []), null); assert.equal(J.suggestFunction([], ['redirect']), null); // A14-53
  assert.equal(J.suggestFunction(['demand'], []), 'E'); assert.equal(J.suggestFunction(['demand'], ['tangible_given']), 'T');
  assert.equal(J.csvCell('=1+1'), `"'=1+1"`); assert.equal(J.csvCell('-refus'), `"'-refus"`); assert.equal(J.csvCell('a "b"; c'), '"a ""b""; c"'); assert.equal(J.csvCell(null), '""'); // A14-60
  const journal = async () => (await db.getAllAbcLogs()).sort((a, b) => a.ts - b.ts); const dernier = async () => (await journal()).at(-1);
  const el = await montrer(J.abcScreen({ back() {} })); const saisie = (type) => tous(el).find((x) => x.tagName === 'INPUT' && (type ? x.type === type : x.attrs.maxlength));
  const ecrire = (input, v) => { input.value = v; input.oninput?.({ target: input }); }; 
  // 11.19 : rien n'est coché d'avance. Chaque essai choisit d'abord ce qui s'est passé et l'intensité, comme l'adulte (tools/test-moment-difficile.mjs).
  const choisir = () => { bouton(el, 'Cris / pleurs').click(); bouton(el, '2 · Modéré').click(); }; const garder = async () => { choisir(); bouton(el, 'Enregistrer l’observation').click(); await dodo(850); };
  // A14-52, A14-53 : deux touchers = un épisode ; aucune cause cochée = aucune cause.
  choisir(); const ok = bouton(el, 'Enregistrer l’observation'); ok.click(); ok.click(); await dodo(850);
  assert.equal((await journal()).length, 1); assert.equal((await dernier()).fn, ''); assert.match(el.textContent, /Non précisée1 \(100 %\)/);
  // A14-51 : la durée écrite à la main gagne sur le chrono, entre 0 et 180 minutes.
  const vraie = Date.now; let avance = 0; Date.now = () => vraie() + avance;
  bouton(el, 'Démarrer chrono').click(); avance = 130000; bouton(el, 'Arrêter chrono').click(); assert.equal(saisie('number').value, '2'); avance = 0; ecrire(saisie('number'), '10'); await garder(); assert.equal((await dernier()).durationSec, 600);
  bouton(el, 'Démarrer chrono').click(); avance = 130000; const p = garder(); avance = 0; await p; assert.ok((await journal()).some((l) => l.durationSec === 130), 'chrono seul : à la seconde');
  Date.now = vraie; ecrire(saisie('number'), '-5'); await garder(); assert.ok((await journal()).every((l) => l.durationSec >= 0)); ecrire(saisie('number'), '999'); await garder(); assert.equal(Math.max(...(await journal()).map((l) => l.durationSec)), 10800);
  // A14-54 : l'observation suivante repart de zéro.
  for (const l of await journal()) await db.deleteAbcLog(l.id);
  bouton(el, 'Consigne / tâche').click(); bouton(el, 'Objet / activité').click(); bouton(el, 'A · Attention').click(); await garder(); await garder();
  assert.deepEqual((await journal()).map((l) => [l.fn, l.antecedents.length, l.consequences.length]), [['A', 1, 1], ['', 0, 0]]);
  // A14-55 : hier matin, puis « Modifier » le même épisode ; le brouillon en cours revient.
  for (const l of await journal()) await db.deleteAbcLog(l.id);
  const hier = new Date(Date.now() - 86400000); const jour = `${hier.getFullYear()}-${String(hier.getMonth() + 1).padStart(2, '0')}-${String(hier.getDate()).padStart(2, '0')}`;
  ecrire(saisie('datetime-local'), `${jour}T08:15`); saisie().value = 'à corriger'; await garder(); const un = await dernier(); assert.equal(un.day, jour); assert.equal(new Date(un.ts).getHours(), 8);
  await db.addAbcLog({ ...un, ts: un.ts + 7000, plus: 'gardé' }); saisie().value = 'brouillon'; bouton(el, '✏️ Modifier').click(); await dodo(10); assert.equal(saisie().value, 'à corriger'); saisie().value = 'corrigé'; await garder();
  const [apres, ...autres] = await journal(); assert.equal(autres.length, 0, 'même épisode'); assert.equal(apres.note, 'corrigé'); assert.equal(apres.id, un.id); assert.equal(saisie().value, 'brouillon');
  // A14-50 : écriture refusée = message, saisie gardée, puis réussite.
  panne.put = true; await garder(); assert.match(el.textContent, /Observation non enregistrée/); assert.doesNotMatch(el.textContent, /enregistrée ✅/); assert.equal(saisie().value, 'brouillon'); panne.put = false;
  await garder(); assert.equal((await dernier()).note, 'brouillon'); assert.match(el.textContent, /enregistrée ✅/);
  // A16-03 : deux touchers pour supprimer. Relecture R4 : trop vite (double toucher involontaire), rien n'est supprimé.
  const rm = bouton(el, 'Supprimer'); rm.click(); await dodo(20); rm.click(); await dodo(60); assert.equal((await journal()).length, 2); await dodo(600); rm.click(); await dodo(60); assert.equal((await journal()).length, 1);
}

// ---------- 6 bis. 11.19 : rien n'est coché d'avance ----------
// Un testeur simulé avait seulement touché « Enregistrer » : « Cris / pleurs intenses, Modéré, 0 s, Maison » était noté, et le psychologue le lisait.
{
  for (const l of await db.getAllAbcLogs()) await db.deleteAbcLog(l.id);
  const el = await montrer(J.abcScreen({ back() {} })); const saisie = (type) => tous(el).find((x) => x.tagName === 'INPUT' && (type ? x.type === type : x.attrs.maxlength));
  const coches = () => tous(el).filter((x) => x.classList.contains('abc-chip') && x.classList.contains('on')).map((x) => x.textContent);
  const manque = () => { const m = tous(el).find((x) => x.classList.contains('abc-manque')); return m.hidden ? '' : m.textContent; };
  const notes = () => db.getAllAbcLogs(); const enregistrer = async () => { bouton(el, 'Enregistrer l’observation').click(); await dodo(30); };
  assert.deepEqual(coches(), [], 'aucune réponse à l’ouverture'); assert.equal(saisie('number').value, '', 'aucune durée à l’ouverture'); assert.equal(manque(), '');
  // Ce qui manque est dit, rien n'est écrit, rien n'est effacé ; le bouton répond encore tout de suite.
  bouton(el, 'Consigne / tâche').click(); saisie().value = 'à table'; await enregistrer();
  assert.match(manque(), /ce qui s’est passé, puis l’intensité/); assert.equal((await notes()).length, 0); assert.equal(saisie().value, 'à table'); assert.ok(coches().some((t) => /Consigne/.test(t)));
  bouton(el, 'Fuite / quitter').click(); assert.match(manque(), /l’intensité, de 1 à 4/); await enregistrer(); assert.equal((await notes()).length, 0);
  bouton(el, '3 · Élevé').click(); assert.equal(manque(), '', 'le message part dès que tout est choisi'); await enregistrer(); await dodo(850);
  const [un, ...plus] = await notes(); assert.equal(plus.length, 0); assert.deepEqual([un.behavior, un.intensity, un.antecedents, un.note], ['elope', 3, ['demand'], 'à table']);
  assert.deepEqual([un.durationSec, un.replacement, un.place, un.intervenant], [0, '', '', ''], 'une réponse absente reste vide');
  assert.match(el.textContent, /Durée non notée/); assert.doesNotMatch(el.textContent, /Durée : 0 s|undefined|null/); assert.match(el.textContent, /—durée moyenne/); assert.match(el.textContent, /—remplacement CAA/);
  assert.deepEqual(coches(), [], 'l’observation suivante repart de zéro');
  // Le lieu et l'adulte choisis restent ; la durée moyenne et le remplacement ne comptent que les vraies réponses.
  bouton(el, 'Cris / pleurs').click(); bouton(el, '1 · Léger').click(); bouton(el, '« Aide-moi »').click(); bouton(el, 'École').click(); saisie('number').value = '4'; saisie('number').oninput(); await enregistrer(); await dodo(850);
  assert.equal(coches().length, 1); assert.match(coches()[0], /École/); assert.match(el.textContent, /4 mindurée moyenne/); assert.match(el.textContent, /100 %remplacement CAA/);
  // Une observation d'avant garde tout, même si on la rouvre et l'enregistre : ses réponses, et « Aucun utilisé » s'il était noté.
  const vieux = { id: 'vieux', ts: Date.now() - 1000, day: un.day, place: 'home', intervenant: 'parents', setting: [], antecedents: [], consequences: [], behavior: 'scream', intensity: 2, durationSec: 0, fn: '', replacement: 'none', note: '' };
  await db.addAbcLog(vieux); const autre = await montrer(J.abcScreen({ back() {} })); const ligne = tous(autre).find((x) => x.classList.contains('abc-history-row') && /2 · Modéré/.test(x.textContent)); bouton(ligne, '✏️ Modifier').click(); await dodo(10);
  bouton(autre, 'Enregistrer l’observation').click(); await dodo(850); const { updatedAt, ...relu } = (await notes()).find((l) => l.id === 'vieux'); assert.ok(updatedAt); assert.deepEqual(relu, vieux);
  // Le tableau du professionnel : une réponse absente n'est pas « 0 » ni « Aucun utilisé ».
  const lignes = []; const vraiBlob = globalThis.Blob; const vraieAdresse = URL.createObjectURL; def('Blob', class { constructor([t]) { lignes.push(...t.split('\n')); } }); URL.createObjectURL = () => 'blob:essai';
  await J.exportAbcCsv(); def('Blob', vraiBlob); URL.createObjectURL = vraieAdresse;
  const fuite = lignes.find((l) => /Fuite/.test(l)).split(';'); assert.deepEqual([fuite[2], fuite[3], fuite[8], fuite[11]], ['""', '""', '""', '""']);
}

// ---------- 7. En darija et en arabe ----------
for (const lang of ['ar', 'dr']) { setActiveLang(lang); await syncArabicScreen(lang); pasDeDouble(lang); for (const t of ['Non précisée', 'Échappement', 'Comment s’appelle ton frère ou ta sœur ?', 'La voix de ce téléphone ne permet pas ce jeu.']) assert.doesNotMatch(arabicText(t), /[A-Za-zÀ-ÿ]/, `${lang} : ${t}`); }

assert.deepEqual(rejets, [], 'aucune erreur perdue');
console.log('✅ Lot AL A14 — lettres, prénom, nombres, écriture, langage, orthophonie et journal ABC : notes justes, rien de perdu en silence');
process.exit(0);
