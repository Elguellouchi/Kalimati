// test-lot-al-a09.mjs — Lot AL, groupe A09 : outils de Parler, phrase en images, mots proposés, contacteurs, regard, écrans Jeux / Ma journée / Émotions.
// Node seul : une petite page, une petite mémoire et une petite voix factices. Chaque essai porte l'identifiant de l'erreur corrigée.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ok = (m) => console.log(`✅ ${m}`);
const dodo = (ms = 15) => new Promise((r) => { setTimeout(r, ms); });
const M = (f) => import(`../modules/${f}.js`);

// ---------- La page factice ----------
class Noeud {
  constructor(type) { this.nodeType = type; this.childNodes = []; this.parentNode = null; }
  get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === document.body; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get firstChild() { return this.childNodes[0] || null; }
  contains(n) { let x = n; while (x) { if (x === this) return true; x = x.parentNode; } return false; }
  append(...l) { for (const brut of l.flat(9)) { if (brut === null || brut === undefined || brut === false) continue; const n = brut instanceof Noeud ? brut : new Texte(brut); n.remove(); n.parentNode = this; this.childNodes.push(n); } }
  prepend(...l) { const avant = this.childNodes; this.childNodes = []; this.append(...l); this.childNodes.push(...avant); }
  appendChild(n) { this.append(n); return n; }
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
    this.tagName = String(tag).toUpperCase(); this.nodeName = this.tagName; this.attrs = {}; this.className = ''; this.dataset = {}; this.ecoute = {}; this.tabIndex = 0;
    this.style = { setProperty() {}, getPropertyValue: () => '' };
    const mots = () => this.className.split(/\s+/).filter(Boolean);
    this.classList = { contains: (c) => mots().includes(c), add: (...c) => { this.className = [...new Set([...mots(), ...c])].join(' '); }, remove: (...c) => { this.className = mots().filter((x) => !c.includes(x)).join(' '); }, toggle: (c, on = !mots().includes(c)) => { this.classList[on ? 'add' : 'remove'](c); return on; } };
  }
  get options() { return tous(this).filter((n) => n.tagName === 'OPTION'); }
  get selectedOptions() { return this.options.filter((o) => o.value === this.value); }
  get value() { return this.valeur ?? (this.tagName === 'SELECT' ? this.options[0]?.value ?? '' : ''); }
  set value(v) { this.valeur = String(v); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(v); if (['type', 'value', 'id', 'title'].includes(k)) this[k] = String(v); if (CASES.includes(k)) this[k] = true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.ecoute[t] ||= new Set()).add(f); } removeEventListener(t, f) { this.ecoute[t]?.delete(f); }
  getClientRects() { return this.hidden ? [] : [{ width: 10, height: 10 }]; } getBoundingClientRect() { return { left: 0, top: 0, width: 50, height: 50 }; }
  scrollIntoView() {} focus() { document.activeElement = this; } blur() { document.activeElement = null; }
  closest(sel) { let n = this; while (n) { if (n.nodeType === 1 && egal(n, sel)) return n; n = n.parentNode; } return null; }
  matches(sel) { return egal(this, sel); }
  querySelectorAll(sel) { return tous(this).filter((n) => egal(n, sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  click() { if (!this.disabled) partir(this, 'click'); }
  play() { this.joue = true; return Promise.resolve(); } pause() { this.joue = false; }
}
const tous = (n) => n.childNodes.flatMap((c) => (c.nodeType === 1 ? [c, ...tous(c)] : []));
const simple = (n, s) => { // « button.a[b="c"]:not(.d) », sans espace
  const pas = [...s.matchAll(/:not\(([^)]+)\)/g)].some((m) => egal(n, m[1])); const x = s.replace(/:not\([^)]+\)/g, '');
  const tag = /^[a-z][\w-]*/i.exec(x)?.[0]; const corps = x.replace(/\[[^\]]*\]/g, '');
  return !pas && (!tag || n.tagName === tag.toUpperCase()) && [...corps.matchAll(/\.([\w-]+)/g)].every((m) => n.classList.contains(m[1]))
    && [...corps.matchAll(/#([\w-]+)/g)].every((m) => n.attrs.id === m[1])
    && [...x.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every((m) => (CASES.includes(m[1]) ? Boolean(n[m[1]]) : (m[2] === undefined ? n.hasAttribute(m[1]) : n.getAttribute(m[1]) === m[2])));
};
const egal = (n, sel) => sel.split(',').some((s) => { const [dernier, ...avant] = s.trim().split(/\s*>\s*|\s+/).reverse(); let haut = n; return simple(n, dernier) && avant.every((a) => { haut = haut.parentElement; while (haut && !simple(haut, a)) haut = haut.parentElement; return Boolean(haut); }); });
// Un événement remonte de l'élément à la page.
const partir = (cible, type, plus = {}) => { const e = { type, target: cible, defaultPrevented: false, preventDefault() { e.defaultPrevented = true; }, stopPropagation() { e.arret = true; }, ...plus }; for (const f of touches[type] || []) if (f.capture) f(e); for (let n = cible; n && !e.arret; n = n.parentElement) { n[`on${type}`]?.(e); for (const f of n.ecoute?.[type] || []) f(e); } for (const f of touches[type] || []) if (!f.capture && !e.arret) f(e); return e; };
const poser = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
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
poser('DOMParser', class { parseFromString() { const svg = new Element('svg'); svg.nodeName = 'svg'; return { documentElement: svg, querySelector: () => null }; } });
poser('MutationObserver', class { observe() {} disconnect() {} });
poser('requestAnimationFrame', (f) => setTimeout(f, 0)); poser('cancelAnimationFrame', clearTimeout);
poser('getComputedStyle', () => ({ visibility: 'visible', getPropertyValue: () => '' })); poser('innerWidth', 400); poser('innerHeight', 800);
poser('CSS', { escape: String }); poser('matchMedia', () => ({ matches: false, addEventListener() {} }));
poser('window', globalThis); for (const [k, f] of Object.entries(brancher(fenetre))) poser(k, f);
poser('navigator', { userAgent: 'essai', onLine: false }); poser('fetch', async () => { throw new Error('hors ligne'); });
poser('localStorage', { getItem: () => null, setItem() {}, removeItem() {} }); poser('alert', () => {}); let imprime = 0; poser('print', () => { imprime += 1; });
let adresse = 0; const rendues = []; URL.createObjectURL = () => `blob:${adresse += 1}`; URL.revokeObjectURL = (u) => rendues.push(u);
poser('createImageBitmap', async () => ({ width: 10, height: 10 }));
Element.prototype.getContext = () => ({ drawImage() {}, fillRect() {}, getImageData: () => ({ data: new Uint8ClampedArray(64 * 48 * 4).fill(120) }) }); Element.prototype.toBlob = (f) => f(new Blob(['x'], { type: 'image/jpeg' }));

// La voix factice : chaque phrase dure 60 ms ; « dites » garde ce qui a commencé et ce qui a été coupé.
const dites = []; let enCours = null; const finirVoix = (quoi) => { if (!enCours) return; const { u, t } = enCours; clearTimeout(t); enCours = null; voix.speaking = false; if (quoi) dites.push({ ev: quoi, text: u.text }); u.onend?.(); };
const voix = { speaking: false, pending: false, getVoices: () => [{ lang: 'fr-FR', name: 'F' }, { lang: 'ar-MA', name: 'A' }, { lang: 'en-GB', name: 'E' }], addEventListener() {}, resume() {}, cancel: () => finirVoix('coupé'),
  speak(u) { if (!String(u.text).trim()) return; voix.speaking = true; dites.push({ ev: 'dit', text: u.text, lang: u.lang, anneau: document.querySelector('.scan-focus') }); enCours = { u, t: setTimeout(() => finirVoix(), 60) }; u.onstart?.(); } };
poser('speechSynthesis', voix); poser('SpeechSynthesisUtterance', class { constructor(t) { this.text = t; } });
const mots = () => dites.filter((x) => x.ev === 'dit').map((x) => x.text);

// ---------- La mémoire factice du téléphone ----------
const magasins = {}; let pleine = false;
class DemandeBase {}
poser('IDBRequest', DemandeBase);
const demande = (tx, action) => { const r = new DemandeBase(); tx.attente += 1; setTimeout(() => { if (tx.fini) return; r.result = action(); r.onsuccess?.({ target: r }); tx.attente -= 1; if (!tx.attente) setTimeout(() => { if (!tx.fini && !tx.attente) { tx.fini = true; tx.oncomplete?.(); } }, 0); }, 0); return r; };
const magasin = (nom, tx) => {
  const m = magasins[nom] ||= new Map();
  const lu = { get: (k) => demande(tx, () => m.get(k)), getAll: () => demande(tx, () => [...m.values()]), getAllKeys: () => demande(tx, () => [...m.keys()]), count: () => demande(tx, () => m.size) };
  return { ...lu, index: () => lu, createIndex() {}, indexNames: { contains: () => true }, delete: (k) => demande(tx, () => { m.delete(k); }),
    put: (v, k) => { if (pleine) throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); return demande(tx, () => { m.set(k ?? v.key ?? v.id, v); return k; }); } };
};
poser('indexedDB', { open: () => { const r = {}; r.result = { objectStoreNames: { contains: () => true }, close() {}, transaction: () => { const tx = { attente: 0, objectStore: (nom) => magasin(nom, tx), abort() { if (tx.fini) return; tx.fini = true; setTimeout(() => tx.onabort?.(), 0); } }; return tx; } }; setTimeout(() => r.onsuccess?.(), 0); return r; } });
const regle = (k) => magasins.settings?.get(k);
const garder = (k, v) => { (magasins.settings ||= new Map()).set(k, v); };

const { defaultCards } = await import('../data.js');
const { stopSpeaking } = await import('../speech.js');
const { setActiveLang } = await M('section-i18n'); const L = await M('languages');
const vue = document.createElement('div'); vue.setAttribute('id', 'view'); document.body.append(vue);
const bouton = (t, dans = vue) => dans.querySelectorAll('button').find((b) => b.textContent.includes(t));
const messages = () => vue.querySelectorAll('.note').filter((n) => n.getAttribute('aria-live') || n.getAttribute('role') === 'status').map((n) => n.textContent).filter(Boolean).join(' | ');
const ecrire = (i, v) => { i.value = v; partir(i, 'input'); };

// ---------- 1. Phrase en images (text-to-picto.js) ----------
{
  const P = await M('text-to-picto'); const cartes = defaultCards();
  const index = P.buildIndex([...cartes, ...P.extraConcepts()], (c) => (c.extra ? [c.fr, ...c.alt] : [c.fr, c.dr, c.ar]));
  const images = (t) => P.matchPictos(t, index).map((i) => (i.card ? i.card.fr : `(${i.text})`)).join(' ');
  assert.equal(images('On va à la maison'), 'aller Maison'); assert.equal(images('Je mange la pomme'), 'Manger Pomme'); assert.equal(images('Non, la pomme'), 'Non Pomme'); assert.equal(images('La'), 'Non', 'le mot seul reste la carte Non');
  ok('A09-01 — « la » n’est plus la carte « Non »');
  assert.equal(images('On ne va pas à l’école'), 'aller Non École'); assert.equal(images('Il n’y a pas de chips'), 'Non Chips'); assert.equal(images('Je veux du pain'), 'Je veux Pain'); assert.equal(images("S'il te plaît"), "S'il te plaît"); assert.doesNotMatch(images('Je fais un pas'), /Non/); assert.doesNotMatch(images('Encore plus de pain'), /Non/);
  const avecRefus = P.buildIndex([...cartes, { id: 'x', fr: 'Je ne veux pas' }], (c) => [c.fr]); assert.deepEqual(P.matchPictos('Je ne veux pas', avecRefus).map((i) => i.card.id), ['x'], 'une carte de quatre mots est trouvée');
  ok('A09-02 — la négation se voit ; les cartes de plusieurs mots sont trouvées');
  assert.equal(images('pain,lait,eau'), 'Pain Lait Eau'); assert.equal(images('médecin/dentiste'), 'médecin dentiste'); assert.equal(images('Pain, lait et eau.'), 'Pain Lait Eau');
  assert.equal(images('un oeuf'), 'Œuf'); assert.equal(images('Nous mangeons du pain'), 'Manger Pain');
  assert.deepEqual(P.matchPictos("Aujourd'hui, grand-mère", index).map((i) => i.text), ["Aujourd'hui", 'grand-mère'], 'le mot tapé reste entier');
  assert.ok(!P.extraConcepts({ excludedWords: ['Médicament / Sirop'] }).some((c) => c.fr === 'médicament')); assert.ok(P.extraConcepts().some((c) => c.fr === 'médicament' || c.alt?.includes('médicament')));
  ok('A09-18, A09-58, A09-59, A09-60, A09-61 — virgules, « oeuf », « mangeons », mots masqués, mots entiers');
}

// ---------- 2. Mots proposés et toucher adapté (aac-plus.js) ----------
{
  const A = await M('aac-plus'); const T = await M('tap-engine');
  const suite = Array.from({ length: 41 }, (_, i) => ({ id: `m${i}`, fr: `Mot ${i}` })); const veux = { id: 'veux', fr: 'Je veux' };
  await A.loadAacPlus(); for (const c of suite.slice(0, 40)) { A.learnTap('veux', c); A.learnTap('veux', c); } for (let i = 0; i < 3; i += 1) A.learnTap('veux', suite[40]);
  assert.equal(A.suggestionsFor([{ card: veux }], [veux, ...suite], 1)[0].id, 'm40');
  await dodo(1000); garder('aacHistory', { uni: { ancien: 9 }, bi: {} }); A.learnTap(null, suite[0]); await dodo(1000); assert.equal(regle('aacHistory').uni.ancien, 9, 'un mot revenu d’une synchro n’est pas effacé'); assert.equal(regle('aacHistory').uni.m0, 1);
  ok('A09-32, A09-04 — le 41e mot s’apprend ; la mémoire du téléphone n’est jamais réécrite en entier');
  garder('touch', { repeatMs: 1200, steadyHand: true }); await A.loadAacPlus();
  assert.equal(T.acceptTap({ key: 'a', movedPx: 40 }), false); assert.equal(T.acceptTap({ key: 'a' }), true, 'le bon toucher après un tremblement'); assert.equal(T.acceptTap({ key: 'b' }), false, 'la pause demandée est gardée');
  garder('touch', {}); await A.loadAacPlus();
  vue.replaceChildren(A.touchSettingsBox()); const [coche] = vue.querySelectorAll('input'); pleine = true; coche.checked = true; partir(coche, 'change'); await dodo(60); assert.match(messages(), /Pas enregistré/); pleine = false; partir(coche, 'change'); await dodo(60); assert.equal(messages(), ''); assert.equal(regle('touch').confirmClear, true);
  ok('A09-33, A09-62 — un toucher tremblé ne bloque pas le suivant ; un réglage refusé se dit');
}

// ---------- 3. Outils adulte de Parler (talk-tools.js) ----------
{
  const { createTalkTools } = await M('talk-tools'); const { h } = await M('util'); const { syncArabicScreen } = await M('ecran-arabe');
  const state = { cards: defaultCards(), cat: 'base', lang: 'fr', twin: null, parent: true, strip: [], place: null, placeBoards: [], scenes: [], videos: [], talkMode: 'coach', intent: null, onlyReviewed: false, space: 'talk' };
  let dessin = () => {}; let dessins = 0; const label = (c, l = state.lang) => L.cardWord(c, l);
  const carte = (c, { className = '' } = {}) => h('button', { type: 'button', class: `card ${className}` }, label(c));
  const outils = createTalkTools({ state, label, cardElement: carte, cardVisual: () => h('i', {}), onCardTap() {}, renderAll: () => { dessins += 1; dessin(); }, renderView: () => { dessins += 1; stopSpeaking(); dessin(); }, renderMorphSlot() {}, saveCards: async () => { throw new Error('refus'); } });
  const boite = (nom) => { dessin = () => vue.replaceChildren(outils[nom]()); dessin(); };
  const champs = () => vue.querySelectorAll('input'); const redire = () => dessin();

  boite('placeEditorBox'); ecrire(champs()[0], 'Mamie'); ecrire(vue.querySelector('textarea'), 'pain, eau, xyz'); assert.match(messages(), /Images trouvées : 2\. Sans image : xyz\./);
  state.cards = state.cards.map((c) => (c.fr === 'Pain' ? { ...c, hidden: true } : c)); redire(); assert.equal(champs()[0].value, 'Mamie', 'le brouillon reste'); assert.equal(vue.querySelector('textarea').value, 'pain, eau, xyz'); assert.match(messages(), /Images trouvées : 1\. Sans image : pain, xyz\./); state.cards = defaultCards();
  ok('A09-38, A09-41 — l’aperçu compte ce que l’enfant verra ; le tableau préparé n’est pas perdu');
  pleine = true; bouton('Enregistrer').click(); await dodo(80); pleine = false; assert.match(messages(), /Pas enregistré/); assert.equal(state.placeBoards.length, 0); assert.equal(champs()[0].value, 'Mamie');
  bouton('Enregistrer').click(); bouton('Enregistrer').click(); await dodo(80); assert.match(messages(), /Tableau enregistré ✔/); assert.equal(regle('placeBoards').length, 1);
  garder('placeBoards', Array.from({ length: 20 }, (_, i) => ({ id: `e${i}`, title: `T${i}`, text: 'pain' }))); ecrire(champs()[0], 'De trop'); ecrire(vue.querySelector('textarea'), 'eau'); bouton('Enregistrer').click(); await dodo(80);
  assert.match(messages(), /Déjà 20 tableaux/); assert.equal(regle('placeBoards').length, 20); assert.ok(!regle('placeBoards').some((b) => b.title === 'De trop')); assert.equal(state.placeBoards.length, 20);
  ok('A09-09, A09-10, A09-16 — tableau refusé ou de trop : dit, jamais « enregistré » ; deux touchers = un seul tableau');
  redire(); const poubelle = vue.querySelector('li').querySelector('button'); poubelle.click(); poubelle.click(); await dodo(20); assert.equal(regle('placeBoards').length, 20); await dodo(620); poubelle.click(); await dodo(80); assert.equal(regle('placeBoards').length, 19); assert.match(messages(), /Tableau supprimé/);
  ok('A08-37 — supprimer demande deux touchers séparés');

  const image = async () => { const f = champs()[1]; f.files = [new File(['x'], 'a.jpg', { type: 'image/jpeg' })]; await f.onchange(); }; const cases = () => vue.querySelectorAll('.scene-edit-cell').map((c) => c.textContent);
  const mettre = (i, mot) => { vue.querySelectorAll('.scene-edit-cell')[i].click(); ecrire(champs()[2], mot); bouton('Mettre').click(); };
  boite('sceneEditorBox'); ecrire(champs()[0], 'Cuisine'); await image(); mettre(8, 'Pain'); mettre(0, 'Eau'); const taille = vue.querySelector('select'); taille.value = '4'; taille.onchange(); assert.deepEqual(cases(), ['Eau', '2', '3', 'Pain']); redire(); assert.deepEqual(cases(), ['Eau', '2', '3', 'Pain']);
  const S = await M('scenes'); assert.deepEqual(S.deplacerMots({ 0: 'a', 1: 'b', 8: 'c' }, 9, 4), { cells: { 0: 'a', 1: 'b', 3: 'c' }, retires: [] }); assert.deepEqual(S.deplacerMots({ 7: 'a', 8: 'b' }, 9, 4), { cells: { 3: 'a' }, retires: ['b'] }); assert.deepEqual(S.deplacerMots({ 3: 'a' }, 4, 9).cells, { 8: 'a' });
  ok('A09-39 — changer le nombre de cases garde chaque mot sur son endroit de la photo');
  const avantPhotos = [...magasins.settings.keys()].filter((k) => k.startsWith('sceneImage:')).length; pleine = true; bouton('Enregistrer la scène').click(); await dodo(80); pleine = false; assert.match(messages(), /n’a pas pu être enregistrée/); assert.deepEqual(cases(), ['Eau', '2', '3', 'Pain']); assert.equal(state.scenes.length, 0);
  dessins = 0; bouton('Enregistrer la scène').click(); await dodo(80); assert.equal(dessins, 1); assert.equal(state.scenes.length, 1); assert.ok(vue.firstChild.open); assert.match(messages(), /Scène enregistrée ✔/); const id = state.scenes[0].id; assert.ok(regle(`sceneImage:${id}`)); assert.equal([...magasins.settings.keys()].filter((k) => k.startsWith('sceneImage:')).length, avantPhotos + 1);
  garder('visualScenes', Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, title: 'S', size: 9, cells: { 0: 'Pain' } }))); state.scenes = S.cleanScenes(regle('visualScenes')); redire(); ecrire(champs()[0], 'De trop'); await image(); mettre(0, 'Pain'); bouton('Enregistrer la scène').click(); await dodo(80); assert.match(messages(), /Déjà 12 scènes/); assert.equal([...magasins.settings.keys()].filter((k) => k.startsWith('sceneImage:')).length, avantPhotos + 1, 'pas de photo gardée pour rien');
  garder('visualScenes', [{ id, title: 'Cuisine', size: 4, cells: { 0: 'Eau' } }]); state.scenes = S.cleanScenes(regle('visualScenes')); redire(); const avantRendues = rendues.length; const enlever = vue.querySelector('li').querySelector('button'); enlever.click(); await dodo(620); enlever.click(); await dodo(80); assert.equal(regle(`sceneImage:${id}`), null); assert.equal(rendues.length, avantRendues + 1);
  ok('A09-11, A09-40 — scène refusée : la boîte et la saisie restent ; scène supprimée : sa photo quitte la mémoire');

  boite('videoEditorBox'); ecrire(champs()[0], 'Mains'); champs()[2].files = [new File(['v'], 'v.mp4', { type: 'video/mp4' })]; partir(champs()[2], 'change'); redire(); assert.match(messages(), /v\.mp4/); bouton('Enregistrer la vidéo').click(); bouton('Enregistrer la vidéo').click(); await dodo(100); assert.equal(regle('modelVideos').length, 1);
  state.parent = false; dessin = () => { const g = h('div', { class: 'grid' }); const tete = state.place ? outils.placeBoardView(g, carte) : null; vue.replaceChildren(...[tete, g].filter(Boolean)); };
  state.place = `video:${state.videos[0].id}`; dessin(); const film = vue.querySelector('video'); vue.querySelectorAll('.place-btn')[1].click(); await dodo(60); assert.ok(!film.joue, 'vidéo quittée'); state.place = `video:${state.videos[0].id}`; dessin(); await dodo(60); assert.ok(vue.querySelector('video').joue);
  ok('A09-15, A09-16 — vidéo quittée trop vite : silence ; deux touchers = une seule vidéo');
  for (const p of ['express-x', 'scene:x', 'explore:x', 'video:x']) { state.place = p; dessin(); assert.equal(state.place, 'pick'); assert.equal(vue.querySelector('.grid').className, 'grid place-grid'); }
  state.place = 'intent'; dessin(); assert.equal(state.place, null); assert.equal(vue.querySelector('.grid').className, 'grid');
  state.place = 'pick'; dessin(); assert.equal(vue.querySelector('.place-head').getAttribute('data-scan-last'), '1'); dites.length = 0; vue.querySelector('.place-tile').click(); await dodo(300); assert.deepEqual(dites.map((x) => [x.ev, x.text]), [['dit', 'Chez le dentiste']]);
  ok('A09-12, A09-13 — le nom du lieu s’entend ; un lieu supprimé rend la liste des lieux, pas une grille abîmée');

  state.parent = true; state.place = null; boite('textToPictoBox'); const phrase = async (t) => { ecrire(vue.querySelector('textarea'), t); await dodo(200); dites.length = 0; };
  await phrase('Je veux boire du lait'); redire(); assert.equal(vue.querySelector('textarea').value, 'Je veux boire du lait'); bouton('Écouter').click(); await dodo(20); vue.querySelector('.picto-line').querySelectorAll('button')[2].click(); assert.equal(vue.querySelectorAll('.speaking').length, 0); await dodo(700); assert.deepEqual(mots(), ['Je veux', 'Lait']);
  dites.length = 0; bouton('Écouter').click(); await dodo(20); stopSpeaking(); await dodo(300); assert.deepEqual(mots(), ['Je veux'], 'écran quitté : la suite n’est pas dite');
  state.lang = 'en'; setActiveLang('en'); redire(); await phrase('hôpital'); vue.querySelector('.picto-extra').click(); await dodo(100); assert.deepEqual(dites.map((x) => [x.text, x.lang]), [['hôpital', 'fr-FR']]);
  state.lang = 'dr'; setActiveLang('dr'); await syncArabicScreen('dr'); redire(); await phrase("Aujourd'hui, il va chez le médecin"); for (const x of vue.querySelectorAll('.picto-extra')) assert.match(x.textContent, /[\u0600-\u06FF]/); await syncArabicScreen('fr'); state.lang = 'fr'; setActiveLang('fr');
  ok('A01-14, A09-17, A09-42, A09-61 — phrase gardée ; un toucher arrête la lecture ; mot français en voix française, en arabe en darija');

  boite('twinBox'); const [un, deux] = vue.querySelectorAll('select'); un.value = 'ar'; deux.value = 'en'; pleine = true; bouton('Changer').click(); await dodo(60); pleine = false; assert.equal(state.twin, null); assert.match(messages(), /Pas enregistré/); bouton('Changer').click(); await dodo(60); assert.deepEqual(state.twin, { a: 'ar', b: 'en' }); assert.deepEqual(regle('twinLang'), { a: 'ar', b: 'en' });
  boite('motorPlanBox'); bouton('Palier 1').click(); await dodo(40); assert.match(messages(), /Pas enregistré/);
  ok('A09-43, A09-62 — « Changer les deux langues » les allume ; un palier refusé se dit');
  boite('keyringBox'); state.cards = [...defaultCards().map((c) => (c.cat === 'lieux' ? { ...c, hidden: true } : c)), ...Array.from({ length: 31 }, (_, i) => ({ id: `z${i}`, fr: `Mot ${i}`, dr: 'Khobz', ar: 'خبز', cat: 'manger', gram: 'noun' }))];
  const choix = vue.querySelector('select'); choix.value = 'cat:lieux'; bouton('Imprimer').click(); assert.match(messages(), /Aucune carte/); choix.value = 'cat:manger'; bouton('Imprimer').click(); await dodo(320); bouton('Imprimer').click(); await dodo(320); assert.match(messages(), /Cartes imprimées : 24 sur \d\d\./); assert.equal(imprime, 2); assert.equal(document.querySelectorAll('.keyring-sheet').length, 1); assert.equal(document.querySelectorAll('.keyring-card').at(-1).querySelector('small').textContent, 'خبز');
  document.querySelector('.print-area').remove(); ok('A09-36, A09-44, A09-45 — porte-clés : feuille vide ou coupée dite, une seule feuille, darija dans l’écriture choisie');
}

// ---------- 4. Contacteurs (switch-scan.js, switch-scan-ui.js) et regard (eye-and-packs.js) ----------
{
  const { setupSwitchScan } = await M('switch-scan-ui'); const cartes = defaultCards(); const state = { lang: 'fr', parent: false, cards: cartes }; const barre = document.createElement('div'); barre.setAttribute('id', 'parent-bar'); document.body.append(barre);
  const touche = (repeat = false) => { const e = { type: 'keydown', key: ' ', code: 'Space', repeat, target: document.body, defaultPrevented: false, preventDefault() { e.defaultPrevented = true; }, stopPropagation() {} }; dispatchEvent(e); return e; };
  let n = 0; const grille = document.createElement('div'); grille.setAttribute('data-scan-scope', 'talk'); grille.setAttribute('data-scan-label', 'Mes mots');
  for (const id of ['c-base-je-veux', 'c-base-encore', 'c-base-fini']) { const c = cartes.find((x) => x.id === id); const b = document.createElement('button'); b.setAttribute('data-card-id', id); b.setAttribute('aria-label', `${c.fr} · ${c.ar}`); b.onclick = () => { n += 1; }; grille.append(b); } vue.replaceChildren(grille);
  const moteur = setupSwitchScan({ state }); await dodo(30); assert.equal(moteur.isActive(), false);
  garder('switchScan', { enabled: true, switches: 1, delayMs: 1200, sound: true }); dites.length = 0; document.dispatchEvent({ type: 'kalimati-data-updated' }); await dodo(700); assert.equal(moteur.isActive(), true, 'relu après un partage'); assert.deepEqual(mots(), ['Mes mots', 'Je veux'], 'une seule langue');
  assert.ok(dites[1].anneau === grille.children[0]); for (let i = 0; i < 20; i += 1) assert.ok(touche(i > 0).defaultPrevented); assert.equal(n, 1);
  ok('A09-07, A09-23, A09-24 — contacteur tenu = un seul choix ; le nom dit est celui de l’image entourée ; réglage relu après un partage');
  const dessus = document.createElement('div'); dessus.setAttribute('role', 'dialog'); let ferme = 0; const x = document.createElement('button'); x.onclick = () => { ferme += 1; dessus.remove(); }; dessus.append(x); document.body.append(dessus); touche(); assert.equal(n, 1, 'carte cachée jamais choisie'); await dodo(1500); touche(); assert.equal(ferme, 1); assert.equal(n, 1);
  state.parent = true; stopSpeaking(); dites.length = 0; moteur.refresh(); await dodo(60); assert.deepEqual(mots(), []); state.parent = false; moteur.stop(); barre.remove();
  ok('A09-22, A09-50 — fenêtre par-dessus : le contacteur la referme, sans rien choisir derrière ; mode parent : silence');

  const E = await M('eye-and-packs'); garder('eyeTrackingConfig', { dwellMs: 500 }); await E.loadEyeTracking(); await E.loadEyeTracking(); n = 0; const [a, b] = grille.children; const img = document.createElement('img'); a.append(img);
  const survol = (vers, de = null, type = 'mouse') => { if (de) partir(de, 'pointerout', { relatedTarget: vers, pointerType: type }); if (vers) partir(vers, 'pointerover', { pointerType: type }); };
  survol(img); await dodo(560); survol(a, img); await dodo(560); assert.equal(n, 1, 'regard resté sur la carte'); survol(b, a, 'touch'); await dodo(560); assert.equal(n, 1, 'le doigt ne compte pas'); survol(b); await dodo(560); assert.equal(n, 2);
  document.body.classList.add('parent'); survol(a, b); await dodo(560); assert.equal(n, 2); document.body.classList.remove('parent'); vue.append(Object.assign(document.createElement('button'), { className: 'section-tile', onclick: () => { n += 10; } })); const tuile = vue.childNodes.at(-1); survol(tuile, a); await dodo(560); assert.equal(n, 12); const neuve = Object.assign(document.createElement('button'), { onclick: tuile.onclick }); tuile.replaceWith(neuve); survol(neuve); await dodo(560); assert.equal(n, 12, 'écran redessiné sous le regard'); neuve.remove();
  ok('A09-06, A09-19, A09-46, A09-47 — un regard = un choix ; pas au doigt, pas en mode parent ; les tuiles aussi');
  let ouverts = 0; let fermes = 0; navigator.mediaDevices = { getUserMedia: async () => { await dodo(20); ouverts += 1; return { getTracks: () => [{ stop() { fermes += 1; }, addEventListener() {} }] }; } };
  const p = E.startHeadTrackingCamera(); E.stopHeadTrackingCamera(); assert.equal(await p, false); assert.deepEqual([ouverts, fermes], [1, 1]); await Promise.all([E.startHeadTrackingCamera(), E.startHeadTrackingCamera()]); E.stopHeadTrackingCamera(); assert.equal(ouverts, fermes);
  const lecture = Element.prototype.play; Element.prototype.play = async () => { throw new Error('refus'); }; await assert.rejects(E.startHeadTrackingCamera()); assert.equal(ouverts, fermes); Element.prototype.play = lecture;
  ok('A09-05 — la caméra de suivi de tête se referme toujours');
  vue.replaceChildren(E.eyeTrackingAndPacksBox()); await dodo(60); const camera = vue.querySelectorAll('input[type="checkbox"]')[1]; const donner = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async () => { throw Object.assign(new Error('non'), { name: 'NotAllowedError' }); };
  garder('eyeTrackingConfig', { dwellMs: 0 }); document.dispatchEvent({ type: 'kalimati-data-updated' }); await dodo(40); camera.checked = true; partir(camera, 'change'); await dodo(80); assert.equal(camera.checked, false); assert.deepEqual([regle('eyeTrackingConfig').headCamera, regle('eyeTrackingConfig').dwellMs], [false, 0]); assert.match(messages(), /pas autorisée/);
  navigator.mediaDevices.getUserMedia = donner; camera.checked = true; partir(camera, 'change'); await dodo(120); assert.deepEqual([regle('eyeTrackingConfig').headCamera, regle('eyeTrackingConfig').dwellMs], [true, 1200]); E.stopHeadTrackingCamera();
  ok('A09-20 — le réglage gardé dit ce qui s’est vraiment passé avec la caméra');
  const autre = vue.querySelectorAll('button').filter((x) => /📥 Installer/.test(x.textContent)).at(-1); const ecrit = autre.textContent; pleine = true; autre.click(); await dodo(300); pleine = false;
  assert.equal(autre.textContent, ecrit); assert.ok(!autre.disabled); assert.match(messages(), /⚠️/); assert.ok(!(regle('installedThematicPacks') || []).length);
  ok('A09-48 — installation ratée : le bouton reprend son texte, l’échec est dit');
  const { THEMATIC_PACKS } = E; const cible = THEMATIC_PACKS[0]; const { getAllCards } = await import('../db.js'); const deja = { id: 'famille', fr: cible.cards[0].fr, cat: 'lieux', gram: 'noun' }; (magasins.cards ||= new Map()).set('famille', deja); bouton('Installer').click(); await dodo(300);
  assert.match(messages(), /installé : \d+ nouvelles cartes.*laissés tels quels : 1\./); assert.equal((await getAllCards()).filter((c) => c.fr === deja.fr).length, 1); assert.match(vue.textContent, /arrivent avec leurs émojis/); assert.doesNotMatch(vue.textContent, /Téléchargement des pictogrammes/);
  ok('A09-34, A09-35, A09-49 — pack installé : message gardé, pas de mot en double, pas d’images promises hors « Mode équipe »');
}

// ---------- 5. Écrans Jeux, Ma journée, Émotions (spaces.js) ----------
{
  const { createNavigator, REGISTRY } = await M('spaces'); const aba = await M('aba'); const niveaux = await M('levels'); const { arabicText } = await M('ecran-arabe'); const { nomsDesPortes } = await M('clinic-i18n'); const { h } = await M('util');
  await aba.loadContext(); await niveaux.loadLevels(); let accueil = 0; const state = { lang: 'fr', parent: false, cards: defaultCards(), onlyReviewed: false, space: 'session' }; const nav = createNavigator({ container: vue, state, goHome: () => { accueil += 1; vue.replaceChildren(h('p', {}, 'accueil')); } });
  nav.openScreen(() => h('p', {}, 'journal')); nav.back(); assert.equal(accueil, 1); nav.openScreen(() => h('p', {}, 'un')); nav.pushScreen(() => h('p', {}, 'deux')); nav.back(); assert.equal(vue.textContent, 'un');
  let nettoye = 0; nav.openScreen(() => { throw new Error('technique'); }, () => h('p', {}, 'avant')); assert.match(vue.textContent, /Cet écran n’a pas pu s’ouvrir\. Réessayez/); assert.doesNotMatch(vue.textContent, /technique/); vue.querySelector('.kid-back').click(); assert.equal(vue.textContent, 'avant');
  nav.openScreen(async () => { await dodo(20); throw new Error('x'); }, () => h('p', {}, 'avant')); await dodo(60); assert.ok(vue.querySelector('.kid-back')); assert.match(vue.textContent, /n’a pas pu s’ouvrir/);
  ok('A09-28, A09-57 — « Retour » marche toujours ; un écran en panne garde sa flèche et une phrase entière');
  const vrai = REGISTRY['B.1']; REGISTRY['B.1'] = (ctx) => { ctx.onCleanup(() => { nettoye += 1; }); return h('p', {}, 'jeu'); }; nav.openGoal('B.1', () => h('p', {}, 'liste')); nav.back(); await dodo(120); assert.equal(vue.textContent, 'liste'); assert.equal(nettoye, 0, 'jamais démarré');
  nav.openGoal('B.1', () => h('p', {}, 'liste')); await dodo(120); assert.match(vue.textContent, /jeu/); document.dispatchEvent({ type: 'kalimati-session-fini', detail: { goalId: 'B.1' } }); assert.equal(vue.textContent, 'liste'); assert.equal(nettoye, 1); assert.equal(touches['kalimati-session-fini'].size, 1, 'un seul écouteur : celui de l’écran affiché');
  REGISTRY['B.1'] = () => { throw new Error('technique'); }; nav.openGoal('B.1'); await dodo(120); assert.doesNotMatch(vue.textContent, /technique/); REGISTRY['B.1'] = vrai;
  ok('A09-27, A18-17, A09-56 — jeu quitté pendant son chargement : il ne démarre pas ; « Fini » ramène à la liste ; panne sans message technique');
  let montages = 0; REGISTRY['B.1'] = () => { montages += 1; return h('p', {}, `jeu ${montages}`); }; nav.openGoal('B.1'); await dodo(120); assert.equal(montages, 1); while (niveaux.levelOf('B.1').currentLevel < 2) await aba.recordTrial('B.1', 'plus', { item: `t${montages}` });
  assert.equal(montages, 1, 'le jeu reste là pendant le bravo'); assert.match(vue.querySelector('.level-chip').textContent, new RegExp(`Niveau ${niveaux.levelOf('B.1').currentLevel}$`)); await dodo(4200); assert.equal(montages, 2, 'puis le nouveau niveau arrive'); REGISTRY['B.1'] = vrai;
  ok('A09-25, A09-52 — montée de niveau : le mot et le bravo finissent d’abord ; la puce suit');
  nav.openSession(); vue.querySelectorAll('.kid-tile')[0].click(); await dodo(120); for (const sous of vue.querySelectorAll('.goal-sub')) { const m = /(\d+) réussites sur (\d+)/.exec(sous.textContent); if (m) assert.ok(Number(m[1]) <= Number(m[2]), sous.textContent); }
  ok('A09-26 — la liste ne dit plus « 12 réussites sur 5 »');
  const { TEXTES_JEUX_MONDE } = await M('textes-jeux-monde'); const source = lire('modules/spaces.js'); const cles = [...source.slice(source.indexOf('  fr: {'), source.indexOf('  en: {')).matchAll(/(\w+): '((?:[^'\\]|\\.)*)'/g)].map((m) => [m[1], m[2]]); assert.ok(cles.length > 30);
  assert.deepEqual(Object.keys(TEXTES_JEUX_MONDE).sort(), ['de', 'es', 'it', 'nl', 'pt', 'tr', 'zh']); for (const [lang, t] of Object.entries(TEXTES_JEUX_MONDE)) { assert.deepEqual(Object.keys(t).sort(), cles.map(([k]) => k).sort(), lang); for (const [k, fr] of cles) { assert.deepEqual(t[k].match(/\{\w+\}/g)?.sort(), fr.match(/\{\w+\}/g)?.sort(), `${lang}.${k}`); } assert.equal(t.ateliers, nomsDesPortes(lang).ateliers, `${lang} : même nom que le bouton`); }
  for (const lang of ['es', 'zh', 'en']) { state.lang = lang; setActiveLang(lang); nav.openSession(); assert.doesNotMatch(vue.textContent, /Je regarde|J’imite|Mon parcours/); assert.equal(vue.querySelector('.voice-path'), null, '11.07 (réponse 56) : tuile cachée à l’enfant'); state.parent = true; nav.openSession(); vue.querySelector('.voice-path').click(); assert.doesNotMatch(vue.querySelector('h2').textContent, /Orthophonie/); state.parent = false; } state.lang = 'fr'; setActiveLang('fr');
  ok('A09-53, A09-54 — Jeux, Ma journée et Émotions dans les sept autres langues');
  state.parent = true; document.dispatchEvent({ type: 'kalimati-parent', detail: {} }); state.space = 'emotions'; nav.openGallery(); assert.ok(vue.querySelectorAll('.gallery-tile').length > 50); state.parent = false; document.dispatchEvent({ type: 'kalimati-parent', detail: {} }); assert.equal(vue.querySelectorAll('.gallery-tile').length, 0);
  ok('A09-29 — cadenas refermé : les photos de la famille ne sont plus modifiables');
  state.parent = true; nav.openEmotions(); vue.querySelector('.parent-emotions').querySelectorAll('.section-tile')[0].click(); for (let i = 0; i < 5; i += 1) await aba.recordTrial('X.1', 'plus', { item: 'spontanee', meta: { source: 'bouton' } }); await dodo(40); assert.ok(!regle('friendsAlbum')?.unlocked?.includes('hmama'));
  /* 11.07 (réponse 49) : 5 réussites, plus 3 */ const vus = new Set(); for (let essai = 0; vus.size < 5 && essai < 10; essai += 1) { for (const t of vue.querySelectorAll('.face-tile')) t.click(); vus.add(vue.querySelector('.face-tile.right')); await dodo(60); if (vus.size === 4) assert.ok(!regle('friendsAlbum')?.unlocked?.includes('hmama'), 'pas avant la cinquième'); if (vus.size < 5) await dodo(2600); } assert.ok(regle('friendsAlbum')?.unlocked?.includes('hmama')); nav.leave();
  ok('A09-31 — Hmama se gagne après cinq visages trouvés (réponse 49), pas avec le bouton « Toilettes »');
  for (const adulte of [true, false]) { // une histoire lue jusqu'au bout : par l'adulte, puis par l'enfant
    state.parent = true; document.dispatchEvent({ type: 'kalimati-parent', detail: {} }); nav.openEmotions(); vue.querySelectorAll('button').find((x) => /📖/.test(x.textContent)).click(); await dodo(200);
    state.parent = adulte; document.dispatchEvent({ type: 'kalimati-parent', detail: {} }); await dodo(200); vue.querySelector('.section-tile').click(); await dodo(60); assert.ok(vue.querySelector('.story-page'), 'histoire ouverte');
    for (let i = 0; i < 30 && vue.querySelector('.story-page'); i += 1) vue.querySelectorAll('button').filter((x) => /primary/.test(x.className)).at(-1).click(); await dodo(60); nav.leave();
    assert.equal(Boolean(regle('friendsAlbum')?.unlocked?.includes('bouma')), !adulte, adulte ? 'lue par l’adulte' : 'lue par l’enfant');
  }
  ok('A15-51 — l’autocollant de Bouma se gagne quand l’enfant lit, pas quand l’adulte lit');
  const T = await M('twin-language'); assert.equal(T.normalizeTwin({ a: 'xx', b: 'dr' }), null); assert.deepEqual(T.normalizeTwin({ a: 'ar', b: 'en' }), { a: 'ar', b: 'en' }); assert.equal(arabicText('Pas enregistré. Réessayez.', 'ar') === 'Pas enregistré. Réessayez.', false);
  ok('A09-63 — un code de langue inconnu annule les deux langues');
}
for (const f of ['garder-reglage', 'textes-jeux-monde']) assert.ok(lire('sw.js').includes(`./modules/${f}.js`), `${f}.js doit marcher hors ligne`);
console.log('test-lot-al-a09 : OK');
process.exit(0);
