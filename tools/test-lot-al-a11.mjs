// test-lot-al-a11.mjs — Lot AL, groupe A11 : images des mots, photos de la famille, plateau de choix, tri, glisser-déposer, sablier, pause, contenus.
// Node seul, sans dépendance : une petite fausse page et une petite fausse mémoire de téléphone, écrites ici (comme test-lot-al-a14.mjs).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dodo = (ms = 0) => new Promise((r) => { setTimeout(r, ms); });
const rejets = [];
process.on('unhandledRejection', (e) => rejets.push(String(e?.stack || e)));
const ok = (texte) => console.log(`✅ ${texte}`);

// ---------- Fausse page ----------
class Node {
  constructor() { this.children = []; this.parentElement = null; this.texte = ''; }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.body; }
  get textContent() { return this.texte + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children.forEach((c) => { c.parentElement = null; }); this.children = []; this.texte = String(v); }
  get childNodes() { return this.children; }
  get firstChild() { return this.children[0] || null; }
  append(...liste) { for (const x of liste) { const n = x instanceof Node ? x : texteDe(x); n.remove(); n.parentElement = this; this.children.push(n); } }
  appendChild(n) { this.append(n); return n; }
  remove() { if (!this.parentElement) return; this.parentElement.children = this.parentElement.children.filter((c) => c !== this); this.parentElement = null; }
  replaceChildren(...liste) { this.textContent = ''; this.append(...liste.filter((x) => x !== null && x !== undefined && x !== false)); }
  replaceWith(n) { const p = this.parentElement; if (!p) return; n.remove(); n.parentElement = p; p.children.splice(p.children.indexOf(this), 1, n); this.parentElement = null; }
  get outerHTML() { return this.texte; }
}
const texteDe = (x) => { const n = new Node(); n.texte = String(x); return n; };
class Element extends Node {
  constructor(tag = 'div') {
    super();
    this.tagName = String(tag).toUpperCase(); this.nodeName = tag; this.className = ''; this.attrs = {}; this.dataset = {}; this.value = ''; this.offsetWidth = 1; this.ecouteurs = {};
    this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
    const mots = () => new Set(this.className.split(/\s+/).filter(Boolean)); const pose = (s) => { this.className = [...s].join(' '); };
    this.classList = { contains: (c) => mots().has(c), add: (...c) => pose(new Set([...mots(), ...c])), remove: (...c) => pose([...mots()].filter((x) => !c.includes(x))), toggle: (c, on = !mots().has(c)) => { const s = mots(); if (on) s.add(c); else s.delete(c); pose(s); return on; } };
    if (tag === 'video') { this.muted = false; this.paused = true; }
  }
  setAttribute(k, v) { if (k === 'class') { this.className = String(v); return; } this.attrs[k] = String(v); if (['value', 'disabled', 'hidden', 'type', 'src'].includes(k)) this[k] = ['value', 'type', 'src'].includes(k) ? String(v) : true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  get outerHTML() { return `<${this.tagName} class="${this.className}"${this.attributes.map((a) => ` ${a.name}="${a.value}"`).join('')}${Object.entries(this.dataset).map(([k, v]) => ` data-${k.toLowerCase()}="${v}"`).join('')}>${this.texte}${this.children.map((c) => c.outerHTML).join('')}</${this.tagName}>`; }
  addEventListener(type, fn) { (this.ecouteurs[type] ||= new Set()).add(fn); }
  removeEventListener(type, fn) { this.ecouteurs[type]?.delete(fn); }
  emettre(type, plus = {}) { [...(this.ecouteurs[type] || [])].forEach((fn) => fn({ type, pointerId: 1, button: 0, clientX: 0, clientY: 0, ...plus })); }
  setPointerCapture() {} focus() {} scrollIntoView() {} showModal() { this.open = true; } close() { this.open = false; } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; }
  load() { this.duration = 3; setTimeout(() => this.onloadedmetadata?.(), 0); }
  getBoundingClientRect() { return this.rect || { left: 0, top: 0, width: 0, height: 0, right: -1, bottom: -1 }; }
  querySelectorAll(sel) { return tous(this).filter((x) => sel.split(',').some((s) => egal(x, s.trim()))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { let n = this; while (n) { if (sel.split(',').some((s) => egal(n, s.trim()))) return n; n = n.parentElement; } return null; }
  click() { if (!this.disabled) return this.onclick?.({ target: this, currentTarget: this, stopPropagation() {}, preventDefault() {} }); return undefined; }
}
const tous = (n) => n.children.flatMap((c) => [...(c instanceof Element ? [c] : []), ...tous(c)]);
const egal = (x, s) => {
  const [, tag, reste] = /^([a-z0-9*]*)(.*)$/i.exec(s.split(' ').at(-1));
  const donnee = (n) => n.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase());
  return (!tag || tag === '*' || x.tagName === tag.toUpperCase()) && (reste.match(/\.[\w-]+/g) || []).every((c) => x.classList.contains(c.slice(1)))
    && (reste.match(/#[\w-]+/g) || []).every((c) => (x.id || x.attrs.id) === c.slice(1)) && (reste.match(/\[data-[\w-]+\]/g) || []).every((c) => donnee(c.slice(1, -1)) in x.dataset);
};
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
const ecouteursFenetre = {};
def('window', globalThis); def('Node', Node); def('Element', Element); def('HTMLElement', Element); def('DocumentFragment', class extends Node {}); def('Document', class {});
const body = new Element('body');
const evenements = [];
def('document', { body, documentElement: new Element('html'), head: new Element('head'), hidden: false, visibilityState: 'visible', createElement: (t) => new Element(t), createTextNode: texteDe, importNode: (n) => n, createDocumentFragment: () => new DocumentFragment(),
  createTreeWalker: () => ({ nextNode: () => null }), createElementNS: (n, t) => new Element(t), addEventListener() {}, removeEventListener() {}, dispatchEvent: (e) => { evenements.push(e); return true; },
  querySelector: (s) => body.querySelector(s), querySelectorAll: (s) => body.querySelectorAll(s), getElementById: (id) => body.querySelector(`#${id}`) });
// Un dessin : seules ses classes comptent ici (le secteur du sablier).
def('DOMParser', class { parseFromString(texte) { const svg = new Element('svg'); for (const [, c] of texte.matchAll(/class="([^"]*)"/g)) { const p = new Element('path'); p.className = c; svg.append(p); } svg.setAttribute('d', texte.length > 60 ? texte.slice(0, 4000) : texte); return { documentElement: svg, querySelector: () => null }; } });
def('MutationObserver', class { observe() {} disconnect() {} takeRecords() { return []; } }); def('NodeFilter', {});
def('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
def('requestAnimationFrame', (f) => setTimeout(f, 4)); def('cancelAnimationFrame', clearTimeout); def('getComputedStyle', () => ({ transform: 'scaleX(0.5)' }));
def('addEventListener', (type, fn) => { (ecouteursFenetre[type] ||= new Set()).add(fn); }); def('removeEventListener', (type, fn) => { ecouteursFenetre[type]?.delete(fn); }); def('dispatchEvent', () => true);
def('matchMedia', () => ({ matches: false, addEventListener() {} }));
def('Audio', class { play() { return Promise.reject(new Error('pas de son ici')); } pause() {} addEventListener() {} });
const alertes = []; def('alert', (texte) => alertes.push(texte));
const verrous = { pris: 0, rendus: 0 };
def('navigator', { userAgent: 'essai', onLine: true, maxTouchPoints: 0, wakeLock: { request: async () => { verrous.pris += 1; return { release: async () => { verrous.rendus += 1; }, addEventListener() {} }; } } });
const absentes = new Set(); // listes d'images que le « réseau » ne rend pas
def('fetch', async (url) => {
  const rel = String(url).replace(/^\.\//, '');
  if (absentes.has(rel) || !/^assets\/.*index\.json$/.test(rel)) throw new Error('hors ligne');
  return new Response(fs.readFileSync(path.join(ROOT, rel)));
});
const adresses = new Set(); let numero = 0; // photos et vidéos ouvertes en mémoire
URL.createObjectURL = (blob) => { if (!(blob instanceof Blob)) throw new TypeError('pas un fichier'); numero += 1; const u = `blob:${numero}`; adresses.add(u); return u; };
URL.revokeObjectURL = (u) => adresses.delete(u);

// ---------- Fausse mémoire du téléphone ----------
const magasins = {}; const panne = { put: false, delete: false, getAll: false, get: false };
def('IDBRequest', class { }); def('IDBKeyRange', {});
const magasin = (nom, tx) => {
  const m = magasins[nom] ||= new Map();
  const demande = (genre, action) => {
    if (panne[genre] === true || panne[genre] === nom) throw Object.assign(new Error('place insuffisante'), { name: 'QuotaExceededError' });
    const r = new IDBRequest(); tx.attente += 1;
    setTimeout(() => { r.result = structuredClone(action()); r.onsuccess?.({ target: r }); tx.attente -= 1; tx.finir(); }, 0);
    return r;
  };
  const lire = { get: (k) => demande('get', () => m.get(k)), getAll: (k) => demande('getAll', () => [...m.values()].filter((x) => k === undefined || x.key === k)) };
  return { ...lire, index: () => lire, createIndex() {}, indexNames: { contains: () => true }, put: (v, k) => { const copie = structuredClone(v); return demande('put', () => { m.set(k ?? v.id ?? v.key, copie); return k; }); }, delete: (k) => demande('delete', () => { m.delete(k); }) };
};
const transaction = () => { const tx = { attente: 0, abort() { tx.onabort?.(); }, objectStore: (nom) => magasin(nom, tx), finir() { if (!tx.attente && !tx.fini) { tx.fini = true; setTimeout(() => tx.oncomplete?.(), 0); } } }; return tx; };
def('indexedDB', { open: () => { const r = new IDBRequest(); r.result = { objectStoreNames: { contains: () => true }, transaction, close() {} }; setTimeout(() => r.onsuccess?.(), 0); return r; } });

const M = (f) => import(`../modules/${f}.js`);
const db = await import('../db.js');
const { setActiveLang } = await M('section-i18n');
const V = await M('visuals');
const W = await M('widgets');
const photo = (texte = 'x') => new Blob([texte], { type: 'image/png' });
const bouton = (el, texte) => tous(el).find((x) => x.tagName === 'BUTTON' && x.textContent.includes(texte));
const montrer = (...els) => { document.body.replaceChildren(...els); };
const srcDe = (el) => el.querySelector('img')?.getAttribute('src') || '';

// ---------- 1. Une photo par mot, en lettres arabes aussi (A11-23, A15-11) ----------
{
  for (const [mot, cle] of [['pomme', 'obj:pomme'], ['Œuf à la coque !', 'obj:uf-a-la-coque'], ['Pâte à modeler', 'obj:pate-a-modeler']]) assert.equal(V.cleDuMot(mot), cle, 'les clés des mots français ne changent pas');
  const { CATALOG } = await M('catalog'); const C = await M('content'); const AR = await M('contenu-arabe');
  await (await M('texte-arabe')).loadArabicTexts(); const { arabicText } = await M('ecran-arabe');
  const parCle = new Map();
  for (const lang of ['dr', 'ar']) {
    setActiveLang(lang);
    for (const mot of [...AR.ECHO_WORDS_AR.map((w) => w.fr), ...C.VERBS.map(AR.verbLabel), ...CATALOG.map((c) => arabicText(c.fr, lang))]) {
      const cle = V.keyFor({ emoji: '🍎', label: mot });
      assert.match(cle, /^[\w:.-]{6,80}$/, `« ${mot} » : clé acceptée par la sauvegarde (${cle})`);
      const nu = mot.normalize('NFD').replace(/[\p{M}\u0640]/gu, '').replace(/\s+/g, ' ').trim();
      assert.equal(parCle.get(cle) ?? nu, nu, `« ${mot} » et « ${parCle.get(cle)} » ont la même clé`);
      parCle.set(cle, nu);
    }
  }
  setActiveLang('fr');
  assert.ok(parCle.size > 400);
  const long = 'كيغسل يديه بالصابون قبل ما ياكل وكيمسحهم بالفوطة ';
  assert.notEqual(V.cleDuMot(`${long}1 أ`.replace('1 ', '')), V.cleDuMot(`${long}ب`), 'deux longues phrases ne se confondent pas');
  assert.equal(V.keyFor({ emoji: '🍎', label: '!!' }), 'emo:1f34e', 'sans mot : la clé de l’émoji');
  const { cleActivite } = await M('schedule-day');
  const cles = ['Dessin animé', 'رسوم متحركة', 'لعب', '⭐', '🧩'].map(cleActivite);
  assert.ok(new Set(cles).size === cles.length && cles.every((c) => /^[\w:.-]{10,80}$/.test(c)), 'une photo par activité de la journée, gardée dans la sauvegarde');

  await V.setVisual(V.cleDuMot('تفاحة'), photo());
  const [pomme, banane] = ['تفاحة', 'بنان'].map((fr) => V.renderVisual({ emoji: '🍎', fr }));
  assert.match(srcDe(pomme), /^blob:/, 'la photo est sur son mot');
  assert.doesNotMatch(srcDe(banane), /^blob:/, 'et pas sur les autres');
  ok('A11-23, A15-11 : une photo posée sur un mot arabe ne change que ce mot');
}

// ---------- 2. Aucune photo déjà choisie n'est perdue (A11-23, A11-24, A11-26, A06-52) ----------
{
  setActiveLang('dr');
  const AR = await M('contenu-arabe'); const { VERBS } = await M('content');
  const verbe = VERBS.find((v) => v.id === 'mange') || VERBS[0]; const mot = AR.verbLabel(verbe);
  magasins.visual_overrides.clear();
  await db.putVisualOverride('obj:', photo('ancienne'), { source: 'camera', label: mot }); // ancienne clé, commune à tous les mots arabes
  await db.putVisualOverride('person:maman', photo('maman'));
  magasins.visual_overrides.set('casse', { key: 'casse', blob: null, meta: {} });
  await V.loadVisuals();
  assert.ok(V.hasPhoto(V.cleDuMot(mot)), 'l’ancienne photo revient sur le mot où elle a été posée');
  assert.ok(!V.hasPhoto(V.cleDuMot('بنان')) && !V.hasPhoto('casse') && V.hasPhoto('person:maman'));
  assert.equal(await (await V.photoGardee(V.cleDuMot(mot))).blob.text(), 'ancienne', 'et reste lisible pour être recopiée');
  (await M('ex-emotions')).photoGallery();
  await dodo(150);
  assert.ok(V.hasPhoto(`verb:${verbe.id}`), 'A11-24 : la photo d’un verbe arabe passe dans les jeux de verbes');
  assert.ok(magasins.visual_overrides.has('obj:'), 'rien n’est effacé');
  setActiveLang('fr');

  // La base ne répond pas : les photos restent à l'écran.
  montrer(V.renderVisual({ vkey: 'person:maman', label: 'Maman' }));
  panne.getAll = 'visual_overrides';
  await V.loadVisuals();
  panne.getAll = false;
  assert.ok(V.hasPhoto('person:maman') && adresses.has(srcDe(document.body)), 'A11-26 : une lecture ratée ne fait pas disparaître les photos');
  await V.loadVisuals();
  assert.ok(adresses.has(srcDe(document.body)), 'après une relecture, l’image à l’écran a une adresse valable');

  // Une photo posée pendant la lecture n'est pas oubliée.
  const lecture = V.loadVisuals();
  await V.setVisual('obj:doudou', photo('doudou'));
  await lecture;
  assert.ok(V.hasPhoto('obj:doudou'));

  // « Revenir à l'image par défaut » : la photo ne revient pas au prochain démarrage.
  await V.clearVisual(V.cleDuMot(mot));
  await V.loadVisuals();
  assert.ok(!V.hasPhoto(V.cleDuMot(mot)));

  // La sauvegarde garde le mot de l'ancienne photo.
  const { parseBackup } = await import('../backup.js');
  const lu = await parseBackup({ format: 'kalimati-backup-v5', cards: [], visuals: [{ key: 'obj:', meta: { source: 'camera', label: mot }, data: 'data:image/png;base64,iVBORw0KGgo=' }] });
  assert.equal(lu.visuals[0]?.meta.label, mot, 'une sauvegarde restaurée retrouve le mot de la photo');
  ok('A11-23, A11-26, A06-52 : anciennes photos relues à leur place, base muette ou photo vide sans dégât');
}

// ---------- 3. Listes d'images, style, fenêtre photo (A11-31 à A11-34, A11-19) ----------
{
  const neuf = await import('../modules/visuals.js?listes'); // une seconde copie, sans liste reçue
  absentes.add('assets/emoji/index.json');
  await neuf.loadVisuals();
  await neuf.setVisualStyle('openmoji');
  assert.equal(neuf.freePicture('🍑', 'abricot'), null, 'liste absente : l’émoji du téléphone');
  absentes.clear();
  [...ecouteursFenetre.online].forEach((fn) => fn());
  await dodo(60);
  assert.match(String(neuf.freePicture('🍑', 'abricot')), /assets\/emoji\/.+\.svg$/, 'A11-32 : la liste manquante est redemandée au retour du réseau');

  await V.setVisualStyle('mulberry');
  const { PAIRS } = await M('content');
  const image = (emoji, mot) => { const src = V.freePicture(emoji, mot); if (src) assert.ok(fs.existsSync(path.join(ROOT, src)), src); return src || ''; };
  assert.doesNotMatch(image('📄', 'feuille'), /leaf/, 'A11-19 : la feuille du stylo est une feuille de papier');
  assert.match(image('🍃', 'feuille'), /leaf/);
  assert.doesNotMatch(image('🎾', 'balle'), /ball_beach/);
  assert.match(image('🟩', 'tableau noir'), /blackboard/);
  for (const p of PAIRS) assert.ok(!['glace', 'tableau'].includes(p.b.fr), 'A11-19 : pas de mot à deux sens dans les paires');

  const sansCle = new Element('span'); sansCle.className = 'visual'; sansCle.append('dessin du jeu');
  montrer(sansCle, V.renderVisual({ emoji: '🍑', fr: 'abricot' }));
  await V.setVisualStyle('openmoji');
  assert.match(srcDe(document.body), /assets\/emoji\//, 'A11-31 : le style change même avec une image de jeu à l’écran');
  assert.equal(sansCle.textContent, 'dessin du jeu', 'et l’image du jeu n’est pas touchée');
  await V.setVisualStyle('mulberry');

  const case_ = V.renderVisual({ emoji: '🍑', fr: 'abricot' });
  montrer(case_);
  let arrete = 0;
  case_.querySelector('.photo-btn').onkeydown({ key: 'a', stopPropagation() { arrete += 1; }, preventDefault() {} });
  assert.equal(document.getElementById('photo-picker'), null);
  case_.querySelector('.photo-btn').onkeydown({ key: 'Enter', stopPropagation() { arrete += 1; }, preventDefault() {} });
  const fenetre = document.getElementById('photo-picker');
  assert.ok(fenetre?.open && arrete === 1, 'A11-34 : le bouton 📷 s’ouvre au clavier');
  await V.setVisual('obj:abricot', photo());
  V.openPhotoPickerModal('obj:abricot', 'abricot');
  panne.delete = 'visual_overrides';
  await bouton(fenetre, 'Revenir à l’image').onclick();
  panne.delete = false;
  assert.match(fenetre.textContent, /n’a pas pu être retirée/, 'A11-33 : une image non retirée se dit');
  assert.ok(fenetre.open && V.hasPhoto('obj:abricot'));
  await V.clearVisual('obj:abricot');
  ok('A11-19, 31, 32, 33, 34 : listes redemandées, style changé partout, 📷 au clavier, échec annoncé');
}

// ---------- 4. C.2 en ligne : une seule bonne réponse (A11-03, A11-05, A11-20, A11-21, A10-32) ----------
{
  const { CATALOG } = await M('catalog');
  const mot = (fr) => CATALOG.find((c) => c.fr === fr);
  const couleurs = { langue: 'rouge', 'bulles de savon': 'bleu', pilote: '', tramway: 'gris', crabe: '', 'poisson rouge': '', coussin: '' };
  for (const [fr, c] of Object.entries(couleurs)) assert.equal(mot(fr).color, c, `A11-20 : ${fr}`);
  for (const fr of ['lit', 'oreiller', 'armoire']) assert.equal(mot(fr).place, 'chambre');
  for (const fr of ['four', 'réfrigérateur']) assert.equal(mot(fr).place, 'cuisine');
  for (const fr of ['dauphin', 'baleine', 'requin']) assert.notEqual(mot(fr).place, 'savane', 'A10-32 : pas de dauphin dans la savane');
  const L = await M('levels'); const { ONLINE_EXERCISES } = await M('ex-online');
  // Ce qui répond à la question, écrit ici une seconde fois, avec des mots simples (et non la fonction du jeu).
  const MANGE = ['fruits', 'legumes', 'repas'];
  const VOLE = ['oiseau', 'perroquet', 'canard', 'oie', 'papillon', 'abeille', 'coccinelle', 'avion', 'hélicoptère', 'fusée', 'mouche'];
  const NAGE = ['poisson', 'poisson rouge', 'canard', 'dauphin', 'baleine', 'requin', 'pieuvre', 'crabe', 'tortue', 'grenouille', 'crocodile'];
  const juste = (phrase, c) => {
    const [, ask, couleur] = /^(.*?)(?: de couleur (\S+))?$/.exec(phrase);
    if (couleur && c.color && c.color !== couleur) return false;
    if (/quelque chose$/.test(ask)) return true; // « quelque chose de couleur bleu »
    if (/quelque chose à manger/.test(ask)) return MANGE.includes(c.cat);
    if (/ne se mange pas/.test(ask)) return !MANGE.includes(c.cat);
    if (/vole/.test(ask)) return VOLE.includes(c.fr);
    if (/nage/.test(ask)) return NAGE.includes(c.fr);
    if (/objet de la maison/.test(ask)) return ['maison', 'cuisine', 'hygiene'].includes(c.cat);
    if (/dans la maison/.test(ask)) return ['maison', 'cuisine', 'chambre', 'salle de bain'].includes(c.place);
    if (/dans la chambre/.test(ask)) return c.place === 'chambre' || ['lit', 'armoire', 'oreiller'].includes(c.fr);
    if (/animal sauvage|savane/.test(ask)) return c.cat === 'sauvages';
    return false;
  };
  W.setLevelChoiceProvider((g) => { const l = L.levelOf(g).currentLevel; return { level: l, choices: L.levelParams(l).choices }; });
  const vues = new Set(); let total = 0;
  for (const niveau of [1, 60, 200, 400, 600, 900]) {
    L.setLevel('C.2', niveau);
    for (let i = 0; i < 60; i += 1) {
      const jeu = ONLINE_EXERCISES['C.2']({ onCleanup() {} });
      const ask = jeu.querySelector('.ask').textContent.replace('🔊', '');
      jeu.querySelector('.choices').triggerHintNow();
      const cases = jeu.querySelectorAll('.choice');
      assert.ok(cases.length >= 2, `${ask} : au moins deux images`);
      for (const c of cases) {
        const concept = CATALOG.find((x) => x.id === c.querySelector('.concept-visual')?.dataset.concept);
        if (c.classList.contains('choice-hint')) { if (/à manger/.test(ask)) assert.notEqual(concept.fn, 'boire', `${ask} : ${concept.fr} se boit`); } else assert.ok(!juste(ask, concept), `« ${ask} » : ${concept.fr} (niveau ${niveau}) répond aussi`);
      }
      vues.add(ask.replace(/ de couleur .*/, ' de couleur')); total += 1;
      W.stopAllChoiceTimers();
    }
  }
  W.setLevelChoiceProvider(null);
  ok(`A11-03, 05, 20, 21, A10-32 : ${total} questions de C.2 (${vues.size} sortes), aucune deuxième bonne réponse comptée fausse`);
}

// ---------- 5. Tri et glisser-déposer (A11-01, A11-10, A11-11, A11-12, A11-22, A11-35) ----------
{
  const { draggable } = await M('drag');
  const el = new Element('button'); const vus = [];
  const retirer = draggable(el, { onMove: () => vus.push('bouge'), onDrop: ({ moved }) => { vus.push(moved ? 'glissé' : 'touché'); return true; } });
  const geste = (type, x, plus = {}) => el.emettre(type, { clientX: x, ...plus });
  geste('pointerdown', 0); geste('pointermove', 3); geste('pointerup', 3);
  assert.deepEqual(vus.splice(0), ['touché'], 'A11-12 : un doigt qui tremble touche');
  geste('pointerdown', 0); geste('pointermove', 30); geste('pointerup', 30);
  assert.deepEqual(vus.splice(0), ['bouge', 'glissé']);
  geste('pointerdown', 0); geste('pointermove', 30); geste('pointercancel', 30);
  assert.deepEqual(vus.splice(0), ['bouge'], 'A11-11 : un geste coupé par le téléphone n’est pas une réponse');
  assert.ok(el.style.transform === '' && !el.classList.contains('dragging'));
  geste('pointerdown', 0, { button: 2 }); geste('pointermove', 30);
  assert.deepEqual(vus.splice(0), [], 'A11-35 : le bouton droit ne déplace rien');
  el.setPointerCapture = () => { throw new Error('refusé'); };
  geste('pointerdown', 0); geste('pointermove', 30); geste('pointerup', 30);
  geste('pointerdown', 0); geste('pointermove', 30); geste('pointerup', 30);
  assert.equal(vus.splice(0).filter((x) => x === 'glissé').length, 2, 'A11-35 : une capture refusée ne bloque pas l’image');
  retirer(); geste('pointerdown', 0); geste('pointerup', 30);
  assert.deepEqual(vus, []);

  const notes = []; let fins = 0;
  const jeu = W.sorter({ bins: [{ id: 'fruits', emoji: '🍎', fr: 'Fruits' }, { id: 'vehicules', emoji: '🚗', fr: 'Véhicules' }, { id: 'tag-ciel', emoji: '☁️', fr: 'Dans le ciel' }],
    items: [{ emoji: '🍌', fr: 'banane', bin: 'fruits' }, { emoji: '🚌', fr: 'bus', bin: 'vehicules' }, { emoji: '✈️', fr: 'avion', bin: 'vehicules' }], onPlace: (c, item) => notes.push(`${item.fr}:${c}`), onDone: () => { fins += 1; } });
  montrer(jeu);
  const [fruits, vehicules, ciel] = jeu.querySelectorAll('.bin');
  fruits.rect = { left: 0, top: 0, right: 50, bottom: 50 };
  const image = (emoji) => jeu.querySelectorAll('.sort-item').find((x) => x.outerHTML.includes(emoji) || x.querySelector('.visual')?.dataset.emoji === emoji);
  const banane = image('🍌');
  banane.click(); vehicules.click();
  assert.ok(banane.classList.contains('selected'));
  fruits.click();
  assert.deepEqual(notes.splice(0), ['banane:false', 'banane:true'], 'A11-10 : après une mauvaise boîte, la bonne répond');
  for (let i = 0; i < 3; i += 1) { banane.emettre('pointerdown', { clientX: 10, clientY: 10 }); banane.emettre('pointerup', { clientX: 10, clientY: 10 }); banane.click(); fruits.click(); }
  assert.deepEqual(notes, [], 'A11-01 : retoucher une image rangée ne note rien');
  assert.equal(fins, 0);
  image('✈️').click(); ciel.click();
  assert.deepEqual(notes.splice(0), ['avion:true'], 'A11-22 : l’avion est juste dans le ciel comme dans les véhicules');
  image('🚌').click(); ciel.click(); vehicules.click();
  assert.deepEqual(notes, ['bus:false', 'bus:true']);
  assert.equal(fins, 1, 'la fin est annoncée une fois, quand tout est rangé');
  ok('A11-01, 10, 11, 12, 22, 35 : tri et glisser-déposer');
}

// ---------- 6. Sablier et pause (A11-06, A11-13, A11-49, C01-14) ----------
{
  const { visualTimer, hourglass } = await M('timer'); const { setPause, isPaused } = await M('pause');
  const zone = new Element('div'); zone.id = 'view'; const boutonPause = new Element('button'); boutonPause.id = 'pause';
  montrer(zone, boutonPause);
  const fins = [];
  const vrai = Date.now; let decalage = 0; Date.now = () => vrai() + decalage; // l'écran s'éteint : l'heure avance, pas les images
  const t = visualTimer({ minutes: 1, choices: [1], onEnd: (s) => fins.push(s) });
  zone.append(t.element);
  bouton(t.element, '').click(); await dodo(20);
  assert.ok(t.isRunning() && verrous.pris === 1, 'A11-49 : l’écran reste allumé');
  decalage += 40000; await dodo(20);
  assert.ok(t.elapsed() >= 40 && t.elapsed() < 41, 'A11-49 : le temps passé écran éteint compte');
  setPause(true); await dodo(10); const avant = t.elapsed();
  decalage += 30000; await dodo(20);
  assert.ok(Math.abs(t.elapsed() - avant) < 0.2 && !fins.length, 'A11-13 : la pause arrête le sablier');
  setPause(false); await dodo(20);
  assert.ok(t.elapsed() < avant + 1);
  decalage += 25000; await dodo(20);
  assert.deepEqual(fins.splice(0), [60]); assert.equal(verrous.rendus, 1);

  const quitte = visualTimer({ minutes: 1, choices: [1], onEnd: (s) => fins.push(s) });
  zone.append(quitte.element); bouton(quitte.element, '').click(); await dodo(10);
  const petit = hourglass(0.03, () => fins.push('petit')); zone.append(petit.element); petit.run();
  zone.replaceChildren(); decalage += 90000; await dodo(60);
  assert.deepEqual(fins, [], 'A11-06 : jeu fermé, aucun sablier ne finit');
  assert.equal(quitte.isRunning(), false);

  const petit2 = hourglass(0.06, () => fins.push('petit')); zone.append(petit2.element); petit2.run();
  setPause(true); await dodo(100); assert.deepEqual(fins, []);
  let suivants = 0; const fete = W.autoNext(() => { suivants += 1; }, { delay: 10 }); zone.append(fete);
  await dodo(60); assert.equal(suivants, 0, 'A11-13 : la question suivante attend la reprise');
  const choix = new Element('button'); zone.append(choix); let bloque = 0;
  [...ecouteursFenetre.click].forEach((fn) => fn({ target: choix, stopImmediatePropagation() { bloque += 1; }, preventDefault() {} }));
  [...ecouteursFenetre.click].forEach((fn) => fn({ target: boutonPause, stopImmediatePropagation() { bloque += 1; }, preventDefault() {} }));
  assert.equal(bloque, 1, 'A11-13 : contacteur et regard ne valident rien pendant la pause ; le bouton « Reprendre » marche');
  assert.match(boutonPause.textContent, /Reprendre/); setActiveLang('en'); setPause(true); assert.doesNotMatch(boutonPause.textContent, /Reprendre/, 'A11-46'); setActiveLang('fr');
  setPause(false); await dodo(200);
  assert.ok(!isPaused() && suivants === 1 && fins.join() === 'petit', 'tout reprend après « Reprendre »');
  decalage = 0; Date.now = vrai;
  ok('A11-06, 13, 46, 49 : sablier à l’heure, arrêté par la pause, muet quand le jeu est fermé');
}

// ---------- 7. Plateau de choix (A11-08, A11-09, A11-14, A11-28, A11-38, A11-50) ----------
{
  const CT = await M('choice-trial');
  W.setHintDelaySec(0);
  const plateau = (o) => { let fin; const b = W.choiceBoard({ demoDelayMs: 20, demoDurationMs: 30, onAnswer: (f, c, out) => { fin = out; }, ...o }); return { b, fin: () => fin, bonne: () => { b.triggerHintNow(); return b.querySelectorAll('.choice').find((x) => x.classList.contains('choice-hint')); } }; };
  const image = (c) => c.querySelector('.label')?.textContent;
  // Aide « sans erreur » : 35 %, puis 65 %, puis 100 %, avec la démonstration.
  const attendu = [['avec_aide', 0.35], ['avec_aide', 0.65], ['premier_coup', 1]];
  for (const [statut, opacite] of attendu) {
    CT.setHelpTypeFor('Z.1', 'sans-erreur', { persist: false });
    const p = plateau({ gameId: 'Z.1', targetId: 'a', choices: [{ label: 'a', emoji: '🍎', correct: true }, { label: 'b', emoji: '🍌' }] });
    montrer(p.b); W.markGameDemoSeen('Z.1', { persist: false }); p.b.replayDemo(); await dodo(420);
    const [a, b] = ['a', 'b'].map((l) => p.b.querySelectorAll('.choice').find((x) => image(x) === l));
    assert.equal(Number(b.style.opacity), opacite); a.click();
    assert.equal(p.fin().status, statut, `A11-09 : pièges à ${opacite * 100} % avec démonstration`);
  }
  // Démonstration « vue » seulement quand elle est montrée.
  const p2 = plateau({ gameId: 'Z.2', choices: [{ label: 'a', emoji: '🍎', correct: true }, { label: 'b', emoji: '🍌' }] });
  assert.equal(W.hasSeenGameDemo('Z.2'), false); p2.b.querySelectorAll('.choice').find((x) => image(x) === 'a').click(); await dodo(60);
  assert.equal(W.hasSeenGameDemo('Z.2'), false, 'A11-50 : jamais montrée, donc à montrer encore');
  assert.equal(p2.fin().status, 'premier_coup');
  // Mémoire du jeu abîmée.
  magasins.settings.set('lotAGameStats', { 'Z.3': { currentChoices: 3 }, 'Z.4': 'abîmé', 'Z.9': { scores: [1], streak: 1 } }); await W.loadLotASettings();
  for (const g of ['Z.3', 'Z.4']) { const p = plateau({ gameId: g, choices: [{ label: 'a', emoji: '🍎', correct: true }, { label: 'b', emoji: '🍌' }] }); p.b.querySelectorAll('.choice').find((x) => image(x) === 'a').click(); assert.equal(p.fin()?.firstTry, true, `A11-38 : ${g}`); }
  await dodo(60);
  assert.deepEqual(magasins.settings.get('lotAGameStats')['Z.9'].scores, [1], 'A10-03 : la ligne des autres jeux n’est pas réécrite');
  // Deux images identiques : pêche et abricot avec les émojis du téléphone.
  const fruits = ['pêche', 'abricot', 'banane', 'poire']; const emo = ['🍑', '🍑', '🍌', '🍐'];
  await V.setVisualStyle('system');
  const p3 = plateau({ gameId: 'Z.5', targetCount: 3, choices: fruits.map((f, i) => ({ correct: !i, targetId: f, word: f, render: () => V.renderVisual({ emoji: emo[i], fr: f }, { button: false }) })) });
  assert.deepEqual(p3.b.querySelectorAll('.visual').map((x) => x.dataset.word).sort(), ['banane', 'peche', 'poire'], 'A11-28 : pas deux fois la même pêche');
  await V.setVisualStyle('mulberry');
  const p4 = plateau({ gameId: 'Z.5', targetCount: 3, choices: fruits.map((f, i) => ({ correct: !i, targetId: f, word: f, render: () => V.renderVisual({ emoji: emo[i], fr: f }, { button: false }) })) });
  assert.equal(p4.b.querySelectorAll('.visual').filter((x) => x.dataset.word === 'abricot').length, 1, 'avec deux vrais dessins, l’abricot reste');
  // La fête de cet essai, pas celle d'avant.
  globalThis.__kaliCelebration = { type: 'none', confetti: 0 };
  assert.ok(!W.autoNext(() => {}, { celebration: { type: 'full', confetti: 18 } }).classList.contains('auto-next-none'));
  assert.equal(globalThis.__kaliCelebration, null, 'A11-14 : une fête non montrée ne sert pas au jeu suivant');
  // « Toujours 4 » dès le niveau 1.
  W.setLevelChoiceProvider(() => ({ level: 1, choices: 2 }));
  for (const [reglage, n] of [['auto', 2], [2, 2], [3, 3], [4, 4]]) { W.setFixedChoiceCount(reglage); assert.equal(W.getGameChoiceCount('Z.6', { availableCount: 6 }), n, `A11-08 : réglage ${reglage}`); }
  W.setFixedChoiceCount('auto'); W.setLevelChoiceProvider(null); W.stopAllChoiceTimers();
  ok('A11-08, 09, 14, 28, 38, 50 : plateau de choix');
}

// ---------- 8. Vidéo modèle (A11-07, A11-27, A11-39) ----------
{
  montrer(); adresses.clear();
  const film = (n) => Object.assign(new Blob([n], { type: 'video/mp4' }), { name: `${n}.mp4` });
  const cle = 'model:essai';
  await db.putRecording({ id: 'r1', key: cle, ts: 1, kind: 'model', blob: film('ancienne') });
  const v = W.videoModel('essai', '👏', { canEdit: true }); montrer(v); await dodo(60);
  const video = v.querySelector('video');
  assert.ok(video.muted && video.defaultMuted, 'A11-27 : le modèle est muet'); assert.equal(adresses.size, 1);
  const filmer = async (fichier) => { const input = v.querySelector('input'); input.files = [fichier]; await input.onchange(); await dodo(40); };
  panne.put = 'recordings'; await filmer(film('nouvelle')); panne.put = false;
  assert.deepEqual((await db.getRecordingsOf(cle)).map((r) => r.id), ['r1'], 'A11-07 : téléphone plein, l’ancienne vidéo reste');
  assert.match(alertes.at(-1) || '', /L’ancienne est gardée/);
  await filmer(film('nouvelle'));
  const gardees = await db.getRecordingsOf(cle);
  assert.ok(gardees.length === 1 && gardees[0].id !== 'r1' && await gardees[0].blob.text() === 'nouvelle');
  assert.equal(adresses.size, 1, 'A11-39 : l’adresse de l’ancienne vidéo est rendue');
  W.stopAllChoiceTimers(); assert.equal(adresses.size, 0, 'A11-39 : et la dernière quand le jeu se ferme');
  panne.getAll = 'recordings'; W.videoModel('essai', '👏'); await dodo(20); panne.getAll = false;
  ok('A11-07, 27, 39 : la nouvelle vidéo est écrite avant d’effacer l’ancienne, muette, sans garder de mémoire');
}

// ---------- 9. Contenus (A11-15, 17, 40, 43, 44, 45) et petits textes (A11-46) ----------
{
  const C = await M('content'); const { pickCloseDistractors } = await M('lot-q');
  const ids = C.ECHO_WORDS.map((w) => w.id);
  assert.equal(new Set(ids).size, ids.length, 'A11-43 : aucun mot deux fois');
  assert.ok(C.ECHO_WORDS.filter((w) => w.syllables.length === 3).length >= 24, 'A11-15 : des mots de 3 syllabes');
  for (const pair of C.PAIRS) for (let i = 0; i < 5; i += 1) {
    const autres = pickCloseDistractors(C.PAIRS, { count: 7, correct: pair, key: (x) => x.id, family: () => 'x', stage: 1 + i, rand: Math.random });
    assert.ok(autres.length && !autres.some((x) => x.a.fr === pair.a.fr), `A11-17 : ${pair.a.fr} a deux bonnes réponses`);
  }
  const veux = C.ECHO_PHRASES.filter((p) => p.id.startsWith('veux-')).map((p) => p.words[1][1]);
  for (const mot of ['pain', 'eau', 'pomme']) assert.ok(veux.includes(mot), `A11-40 : « Je veux » + ${mot}`);
  const sons = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'voix/index.json'))).dr));
  const { arabicText } = await M('ecran-arabe');
  for (const mot of veux) assert.ok(sons.has(arabicText(mot, 'dr')), `« ${mot} » a sa voix enregistrée en darija`);
  const { MORE_GESTURES } = await M('content-plus'); const images = MORE_GESTURES.map((g) => g.emoji);
  assert.equal(new Set(images).size, images.length, 'A11-44 : un geste, une image'); assert.ok(!images.includes('🙌'));
  const calin = C.SITUATIONS.find((s) => s.id === 'calin'); assert.match(calin.who, /câlin/, 'A11-45');
  const { TEXTES_JEUX, texteJeu } = await M('jeux-langues');
  for (const [fr, t] of Object.entries(TEXTES_JEUX)) { assert.equal(texteJeu(fr, 'fr'), fr); for (const l of ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh']) assert.ok(t[l] && t[l] !== fr, `A11-46 : ${fr} en ${l}`); }
  ok('A11-15, 17, 40, 43, 44, 45, 46 : contenus et petits textes');
}

await dodo(20);
assert.deepEqual(rejets, [], 'aucune erreur perdue');
console.log('test-lot-al-a11 : OK');
process.exit(0);
