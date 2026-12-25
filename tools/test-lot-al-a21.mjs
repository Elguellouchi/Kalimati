// test-lot-al-a21.mjs — Lot AL, groupe A21 : carnet du jour, objectifs de période, mode étude, lieux et scènes, parcours et dossier d'orthophonie.
// Node seul, sans dépendance : une petite fausse page et une petite fausse mémoire de téléphone, écrites ici.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const dodo = (ms = 30) => new Promise((r) => { setTimeout(r, ms); });
const rejets = [];
process.on('unhandledRejection', (e) => rejets.push(String(e?.stack || e)));

// ---------- Fausse page ----------
class Node {
  constructor() { this.children = []; this.parentElement = null; this.texte = ''; }
  get parentNode() { return this.parentElement; }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.body; }
  get textContent() { return this.texte + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { for (const c of this.children) c.parentElement = null; this.children = []; this.texte = String(v); }
  get childNodes() { return this.children; }
  get firstChild() { return this.children[0] || null; }
  append(...liste) { for (const x of liste) { const n = x instanceof Node ? x : texteDe(x); n.remove(); n.parentElement = this; this.children.push(n); } }
  prepend(...liste) { const avant = this.children; this.children = []; this.append(...liste); this.children.push(...avant); }
  appendChild(n) { this.append(n); return n; }
  remove() { if (!this.parentElement) return; this.parentElement.children = this.parentElement.children.filter((c) => c !== this); this.parentElement = null; }
  replaceChildren(...liste) { this.textContent = ''; this.append(...liste); }
  replaceWith(...liste) { const p = this.parentElement; if (!p) return; const i = p.children.indexOf(this); this.remove(); liste.forEach((n, k) => { n.remove(); n.parentElement = p; p.children.splice(i + k, 0, n); }); }
  contains(n) { for (let x = n; x; x = x.parentElement) if (x === this) return true; return false; }
}
const texteDe = (x) => { const n = new Node(); n.texte = String(x); return n; };
const ecouteurs = () => { const m = new Map(); return { addEventListener(t, f) { (m.get(t) || m.set(t, new Set()).get(t)).add(f); }, removeEventListener(t, f) { m.get(t)?.delete(f); }, dispatchEvent(e) { for (const f of [...(m.get(e.type) || [])]) f(e); return true; } }; };
class Element extends Node {
  constructor(tag = 'div') {
    super();
    Object.assign(this, ecouteurs(), { tagName: String(tag).toUpperCase(), className: '', attrs: {}, value: '' });
    this.dataset = new Proxy({}, { set: (t, k, v) => { t[k] = String(v); this.attrs[`data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`] = String(v); return true; }, get: (t, k) => t[k] });
    this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
    const mots = () => new Set(this.className.split(/\s+/).filter(Boolean)); const pose = (s) => { this.className = [...s].join(' '); };
    this.classList = { contains: (c) => mots().has(c), add: (...c) => pose(new Set([...mots(), ...c])), remove: (...c) => pose([...mots()].filter((x) => !c.includes(x))), toggle: (c, on = !mots().has(c)) => { const s = mots(); if (on) s.add(c); else s.delete(c); pose(s); return on; } };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') this.className = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-(\w)/g, (m, c) => c.toUpperCase())] = v; if (k === 'value') this.value = String(v); if (['disabled', 'hidden', 'checked'].includes(k)) this[k] = true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; if (['disabled', 'hidden', 'checked'].includes(k)) this[k] = false; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  scrollIntoView() {} focus() {} setPointerCapture() {}
  querySelectorAll(sel) { return tous(this).filter((x) => sel.split(',').some((s) => egal(x, s.trim()))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { for (let n = this; n; n = n.parentElement) if (n instanceof Element && egal(n, sel)) return n; return null; }
  click() { return this.disabled ? undefined : this.onclick?.({ target: this, preventDefault() {}, stopPropagation() {} }); }
}
const tous = (n) => n.children.flatMap((c) => [...(c instanceof Element ? [c] : []), ...tous(c)]);
const egal = (x, s) => {
  const [, tag, reste] = /^([a-z0-9]*)(.*)$/i.exec(s.split(' ').at(-1));
  return (!tag || x.tagName === tag.toUpperCase()) && (reste.match(/\.[\w-]+/g) || []).every((c) => x.classList.contains(c.slice(1)))
    && [...reste.matchAll(/\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]/g)].every(([, k, v]) => (v === undefined ? k in x.attrs : x.attrs[k] === v));
};
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('window', globalThis); def('Node', Node); def('Element', Element); def('HTMLElement', Element); def('DocumentFragment', class extends Node {}); def('Document', class {});
Object.assign(globalThis, ecouteurs());
const body = new Element('body'); body.className = 'parent'; // cadenas ouvert : une fenêtre d'adulte ne s'ouvre plus sans lui (11.11)
def('document', Object.assign(ecouteurs(), { body, documentElement: new Element('html'), head: new Element('head'), hidden: false, visibilityState: 'visible', activeElement: null, createElement: (t) => new Element(t), createElementNS: (n, t) => new Element(t), createTextNode: texteDe, importNode: (n) => n, createTreeWalker: () => ({ nextNode: () => null }), querySelector: (s) => body.querySelector(s), querySelectorAll: (s) => body.querySelectorAll(s), getElementById: () => null }));
def('DOMParser', class { parseFromString() { const svg = new Element('svg'); svg.nodeName = 'svg'; return { documentElement: svg, querySelector: () => null }; } });
def('MutationObserver', class { observe() {} disconnect() {} takeRecords() { return []; } }); def('NodeFilter', {});
def('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
def('requestAnimationFrame', (f) => setTimeout(f, 0)); def('cancelAnimationFrame', clearTimeout); def('matchMedia', () => ({ matches: false, addEventListener() {} }));
def('Audio', class { play() { return Promise.reject(new Error('pas de son ici')); } pause() {} addEventListener() {} });
let reseau = 0; let repondre = async () => { throw new Error('hors ligne'); }; def('fetch', (...a) => { reseau += 1; return repondre(...a); });
const VOIX = [{ name: 'En ligne', lang: 'fr-FR', localService: false, default: true }, { name: 'Du téléphone', lang: 'fr-FR', localService: true }, { name: 'Online', lang: 'en-US', localService: false }];
def('speechSynthesis', { getVoices: () => VOIX, speak() {}, cancel() {}, pause() {}, resume() {}, addEventListener() {} });
def('navigator', { userAgent: 'essai', onLine: false, maxTouchPoints: 0 });

// ---------- Fausse mémoire du téléphone : panne.get / panne.put = le réglage qui ne répond pas ----------
const magasins = {}; const panne = { get: '', put: '' };
def('IDBRequest', class {}); def('IDBKeyRange', {});
const magasin = (nom, tx) => {
  const m = magasins[nom] ||= new Map();
  const demande = (genre, cle, action) => {
    if (cle && panne[genre] === cle) throw Object.assign(new Error('panne'), { name: genre === 'put' ? 'QuotaExceededError' : 'UnknownError' });
    const r = new IDBRequest(); tx.attente += 1;
    setTimeout(() => { r.result = structuredClone(action()); r.onsuccess?.({ target: r }); tx.attente -= 1; tx.finir(); }, 0);
    return r;
  };
  const lire = { get: (k) => demande('get', k, () => m.get(k)), getAll: () => demande('getAll', '', () => [...m.values()]), count: () => demande('count', '', () => m.size) };
  return { ...lire, index: () => lire, createIndex() {}, indexNames: { contains: () => true }, put: (v, k) => { const copie = structuredClone(v); const cle = k ?? v?.id ?? v?.key; return demande('put', cle, () => { m.set(cle, copie); return cle; }); }, delete: (k) => demande('delete', k, () => { m.delete(k); }) };
};
def('indexedDB', { open: () => { const r = new IDBRequest(); r.result = { objectStoreNames: { contains: () => true }, close() {}, transaction: () => { const tx = { attente: 0, objectStore: (nom) => magasin(nom, tx), abort() { tx.fini = true; tx.onabort?.(); }, finir() { if (!tx.attente && !tx.fini) { tx.fini = true; setTimeout(() => tx.oncomplete?.(), 0); } } }; return tx; } }; setTimeout(() => r.onsuccess?.(), 0); return r; } });

const lireFichier = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const M = (f) => import(`../modules/${f}.js`);
const db = await import('../db.js');
const { dayKey, addDays } = await M('util');
const jour = dayKey();
const cartesDeBase = (await import('../data.js')).defaultCards();
const bouton = (el, texte) => el.querySelectorAll('button').find((b) => b.textContent.trim() === texte);
const echap = () => document.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {}, stopPropagation() {} });

// ---------- 1. Carnet : aucune note perdue (A21-01, 02, 07 à 12, 30) ----------
const C = await M('carnet');
{
  const note = (i) => ({ id: `n${i}`, day: addDays(jour, -(i % 300)), ts: i + 1, tag: 'ecole', who: 'parents', note: `mot ${i}`, updatedAt: i + 1 });
  const cinq = C.normalizeCarnet(Array.from({ length: 5000 }, (_, i) => note(i)));
  assert.equal(cinq.length, 5000, 'carnet : 5000 notes gardées');
  assert.equal(C.normalizeCarnet([{ ...note(1), day: '2026-02-31' }]).length, 0, '31 février refusé');
  const change = C.noteEntry([note(1)], 'n1', 'corrigé', { ts: 1 });
  assert.equal(change[0].note, 'corrigé'); assert.equal(change[0].ts, 2, 'heure de la note gardée'); assert.ok(change[0].updatedAt > 2, 'une heure de téléphone en retard ne fait pas perdre la correction');
  assert.equal(C.noteEntry([], 'n1', 'x', { ts: 1 }), null, 'note retirée ailleurs : on le sait');

  const UI = await M('carnet-ui');
  const liste = () => db.getSetting('carnetJour');
  const ouvrir = async () => { UI.openCarnetChooser({ lang: 'fr' }); await dodo(40); return document.querySelector('.carnet-overlay'); };
  await db.setSetting('carnetJour', Array.from({ length: 50 }, (_, i) => note(i)));
  let f = await ouvrir(); panne.get = 'carnetJour'; bouton(f, 'Repas').click(); await dodo(60);
  assert.ok(f.querySelector('[role=alert]').textContent, 'lecture ratée : un message'); panne.get = '';
  assert.equal((await liste()).length, 50, 'lecture ratée : les 50 notes sont gardées');
  panne.put = 'carnetJour'; bouton(f, 'Repas').click(); await dodo(60);
  assert.ok(f.querySelector('[role=alert]').textContent && !f.querySelector('.carnet-note-input'), 'écriture refusée : pas de « Noté »'); panne.put = '';
  const repas = bouton(f, 'Repas'); repas.click(); repas.click(); await dodo(60);
  assert.equal((await liste()).length, 51, 'double toucher : une seule note');
  f.querySelector('.carnet-note-input').value = 'mot en cours'; echap(); await dodo(60);
  assert.ok((await liste()).some((e) => e.note === 'mot en cours') && !f.isConnected, 'fenêtre fermée trop tôt : le mot tapé est gardé');
  const ecran = await UI.openCarnetScreen({ lang: 'fr' }); const reste = async () => (await liste()).filter((e) => !e.deleted).length; const depart = await reste();
  ecran.querySelector('.carnet-delete').click(); await dodo(60); ecran.querySelector('.carnet-delete').click(); await dodo(60);
  assert.equal(await reste(), depart - 1, 'double toucher sur « Supprimer » : une seule note retirée'); echap(); await dodo();
  UI.openCarnetChooser({}); UI.openCarnetChooser({}); await dodo(); assert.equal(document.querySelectorAll('.carnet-overlay').length, 1, 'une seule fenêtre'); echap(); await dodo();
}

// ---------- 2. Objectifs de période (A21-03, 17, 28, 29, A04-18) ----------
{
  const F = await M('focus-goals'); const FUI = await M('focus-goals-ui');
  const o = (goalId, updatedAt, plus = {}) => ({ goalId, freq: '1_jour', place: 'maison', since: '2026-10-01', updatedAt, ...plus });
  assert.deepEqual(F.activeFocus([o('A.1', 1), o('F.1', 9), o('F.2', 8), o('E.1', 7)]).map((x) => x.goalId).sort(), ['E.1', 'F.1', 'F.2'], 'les 3 plus récents restent');
  assert.equal(F.setFocus([o('F.1', 1)], { goalId: 'F.1', freq: '3_jour', place: 'maison', since: jour }, { ts: 5 }).find((x) => x.goalId === 'F.1').since, '2026-10-01', 'changer la fréquence garde la date de début');
  await db.setSetting('focusGoals', [o('F.1', 1), o('F.2', 2)]);
  panne.get = 'focusGoals'; let p = await FUI.openPeriodScreen({ lang: 'fr' });
  assert.ok(p.querySelector('[role=alert]').textContent && !p.querySelector('.period-add'), 'objectifs illisibles : dit, et rien à écraser'); panne.get = ''; echap(); await dodo();
  p = await FUI.openPeriodScreen({ lang: 'fr' }); p.querySelector('.period-remove').click(); await dodo(40); p.querySelector('.period-undo-btn').click(); await dodo(40);
  assert.equal(F.activeFocus(await db.getSetting('focusGoals')).length, 2, '« Annuler » remet l’objectif'); echap(); await dodo();
  for (const lang of ['fr', 'dr', 'ar']) assert.doesNotMatch(FUI.focusSentence(o('F.1', 1), lang, 'arabe'), /\{|undefined/, `phrase ${lang}`);
}

// ---------- 3. Mode étude : rien sur le réseau, et le refus d'enregistrer est dit (A21-19, 21) ----------
{
  const S = await M('study-mode'); const N = await M('network-policy');
  assert.equal((await S.setStudyMode(true)).saved, true); assert.ok(S.isStudyMode() && N.isForcedOffline(), 'mode étude : réseau coupé');
  panne.put = S.STUDY_MODE_KEY; assert.deepEqual(await S.setStudyMode(false), { enabled: false, saved: false }, 'refus d’enregistrer : rendu à l’écran'); panne.put = '';
  panne.get = S.STUDY_MODE_KEY; await S.loadStudyMode(); assert.ok(N.isForcedOffline(), 'réglage illisible : réseau coupé par prudence'); panne.get = '';
  await S.setStudyMode(true); const avant = reseau; const V = await M('voice-packs');
  def('navigator', { userAgent: 'essai', onLine: true, maxTouchPoints: 0 });
  const liste = { lang: 'zgh', version: 1, entries: Object.fromEntries(cartesDeBase.slice(0, 40).map((c) => [c.id, 'x'])) };
  await V.autoInstallAmazighVoicePack('zgh'); await V.downloadAmazighVoicePack('zgh', { index: liste }).catch(() => null); await dodo();
  assert.equal(reseau, avant, 'aucune voix téléchargée en mode étude');
  await S.setStudyMode(false); repondre = async () => { await S.setStudyMode(true); return { ok: true, blob: async () => new Blob(['son'], { type: 'audio/mpeg' }), json: async () => null }; };
  await V.downloadAmazighVoicePack('zgh', { index: liste }).catch(() => null);
  assert.ok(reseau - avant > 0 && reseau - avant <= 6, `mode étude allumé pendant l’arrivée des voix : on s’arrête (${reseau - avant} demandes sur 40)`);
  const T = await M('voix-telephone'); T.setPreferredVoice('fr', 'En ligne');
  assert.equal(T.pickVoice('fr').name, 'Du téléphone', 'mode étude : la voix du téléphone, pas celle en ligne'); assert.equal(T.pickVoice('en').name, 'Online', 'aucune autre voix : l’enfant n’est pas muet');
  def('navigator', { userAgent: 'essai', onLine: false, maxTouchPoints: 0 });
  await S.setStudyMode(false); assert.equal(N.isForcedOffline(), false);
}

// ---------- 4. Lieux, scènes et mots dessinés (A21-22, 23, 36, 37, 47) ----------
{
  const { setActiveLang, getActiveLang } = await M('section-i18n'); const { TITRES_LIEUX, MOTS_DESSINES } = await M('mots-lieux');
  const P = await M('place-boards'); const { EXPLORE_SCENES } = await M('scenes'); const L = await M('languages'); const { extraConcepts } = await M('text-to-picto');
  const depart = getActiveLang(); const lieux = [...P.PLACES, ...EXPLORE_SCENES];
  setActiveLang('fr'); const fr = lieux.map((x) => x.title); assert.equal(fr[0], 'Chez le dentiste');
  const dessines = new Set();
  for (const [liste, mots] of [[P.PLACES, (x) => x.words], [EXPLORE_SCENES, (x) => x.items.map((i) => i.word)]]) for (const x of liste) for (const i of P.boardItems({ words: mots(x) }, [], () => [])) if (i.card?.extra) dessines.add(i.card.id);
  const cartes = cartesDeBase; const nom = (c) => [c.fr];
  const sansCarte = new Set(P.PLACES.flatMap((x) => P.boardItems(x, cartes, nom)).concat(EXPLORE_SCENES.flatMap((s) => P.boardItems({ words: s.items.map((i) => i.word) }, cartes, nom))).filter((i) => i.card?.extra).map((i) => i.card.id));
  assert.ok(sansCarte.size >= 20 && dessines.size >= sansCarte.size);
  for (const lang of ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh']) {
    setActiveLang(lang);
    assert.deepEqual(lieux.map((x) => x.title), [...P.PLACES.map((x) => TITRES_LIEUX[lang][x.id]), ...EXPLORE_SCENES.map((x) => TITRES_LIEUX[lang][`scene:${x.id}`])]);
    assert.ok(lieux.every((x, i) => x.title && x.title !== fr[i]), `${lang} : titres des lieux`);
    for (const id of sansCarte) { const c = extraConcepts().find((x) => x.id === id); assert.ok(MOTS_DESSINES[lang][id], `${lang} : ${id}`); assert.equal(L.cardWord(c, lang), MOTS_DESSINES[lang][id]); assert.equal(L.cardSpeechText(c, lang), MOTS_DESSINES[lang][id]); }
  }
  setActiveLang(depart);
  const texte = Array.from({ length: 45 }, (_, i) => `mot${i}`).join(', ');
  assert.equal(P.boardItems({ text: texte }, [], () => []).length, P.BOARD_MAX_ITEMS); assert.equal(P.boardItems({ text: texte }, [], () => [], { limit: Infinity }).length, 45);
  const outils = lireFichier('modules/talk-tools.js'); assert.match(outils, /maxlength: BOARD_MAX_TEXT/); assert.match(outils, /const visual = cardVisual\(card\);/);

  const K = await M('clinic-i18n'); const { localeUi } = await M('locales');
  const espaces = lireFichier('modules/spaces.js');
  for (const lang of ['fr', 'dr', 'ar', 'en', 'nl', 'es']) { const n = K.nomsDesPortes(lang); assert.equal(n.jeux, localeUi('session', lang)); assert.ok(K.clinicT('clinicMoreInGames', lang).includes(n.jeux)); if (['fr', 'dr', 'ar', 'en'].includes(lang)) assert.ok(espaces.includes(`ateliers: '${n.ateliers}'`), `${lang} : nom du bouton Ateliers`); }
  assert.doesNotMatch(K.clinicT('localNote', 'fr'), /internet|téléphone/);

  const { CORE_MOTOR_PLAN_V1 } = await M('core-vocabulary-plan'); const G = await M('grid-layout');
  const places = G.assignPositions(cartes, 4); const parId = new Map((Array.isArray(places) ? places : places.cards).map((c) => [c.id, c]));
  for (const x of CORE_MOTOR_PLAN_V1) assert.deepEqual([x.gridRow, x.gridCol], [parId.get(x.id).gridRow, parId.get(x.id).gridCol], `place vraie : ${x.fr}`);
}

// ---------- 5. Parcours et dossier d'orthophonie (A21-14, 15, 43, 46) ----------
{
  const D = await M('ortho-path-data');
  const duree = (ms) => { let taille = 0; let t = 0; while (taille < 1 && t < 60000) { taille = D.nextBalloon(taille, 1, 0.1, ms / D.IMAGE_MS); t += ms; } return t; };
  assert.ok(Math.abs(duree(8) - duree(33)) < 100, `le ballon grandit à la même vitesse sur tous les téléphones (${duree(8)} / ${duree(33)} ms)`);
  const { stepDetail } = await M('ortho-journey-screen');
  assert.equal(stepDetail('done', 9), '9 réussites · étape terminée'); assert.match(stepDetail('now', 1), /^1 réussite sur 3$/); assert.match(stepDetail('next', 1), /déjà une réussite$/); assert.match(stepDetail('next', 4), /déjà 4 réussites$/);
  // Micro demandé deux fois, ou écran quitté avant la réponse : aucun micro ne reste ouvert (A21-04).
  const flux = []; const micro = () => { const t = { stop() { this.arrete = true; }, addEventListener() {} }; flux.push(t); return { getTracks: () => [t], getAudioTracks: () => [t], active: true }; };
  def('navigator', { userAgent: 'essai', onLine: false, maxTouchPoints: 0, mediaDevices: { getUserMedia: () => new Promise((r) => { setTimeout(() => r(micro()), 40); }) } });
  const noeud = () => new Proxy({}, { get: (t, k) => (k === 'getByteTimeDomainData' ? (d) => d.fill(128) : ['gain', 'frequency', 'Q'].includes(k) ? { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } : () => {}), set: () => true });
  def('AudioContext', class { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; } createAnalyser() { return noeud(); } createMediaStreamSource() { return noeud(); } createOscillator() { return noeud(); } createGain() { return noeud(); } createBiquadFilter() { return noeud(); } resume() { return Promise.resolve(); } close() { return Promise.resolve(); } });
  const { orthoPathWorkshop } = await M('ortho-path');
  for (const [cas, attente] of [['double toucher', 700], ['écran quitté avant la réponse', 5]]) {
    flux.length = 0; const fins = []; const root = orthoPathWorkshop({ lang: 'fr', onCleanup: (f) => fins.push(f) }); body.append(root); await dodo(80);
    const b = root.querySelectorAll('button').find((x) => x.textContent.includes('Souffler')); b.click(); b.click(); await dodo(attente); fins.forEach((f) => f()); root.remove(); await dodo(700);
    assert.equal(flux.filter((t) => !t.arrete).length, 0, `${cas} : micro refermé`); assert.ok(attente < 100 || flux.length === 1, `${cas} : un seul micro demandé (${flux.length})`);
  }
  const { latenceMesuree } = await M('ortho-report');
  const essai = { protocol: 'dttc', latencyMs: 900, recordingId: 'v1' };
  assert.ok(latenceMesuree(essai)); assert.ok(!latenceMesuree({ ...essai, recordingId: null }), 'sans micro : pas de latence'); assert.ok(!latenceMesuree({ ...essai, latencyMs: 40000 }));
}

// ---------- 6. Icônes et ciel de l'accueil (A21-24, 32) ----------
{
  const I = await M('ui-icons'); const manque = new Set(); const dessin = (f, n) => (['uiIcon', 'iconLabel'].includes(f) ? I.uiIcon(n) : I.appIconMarkup(n));
  for (const f of fs.readdirSync(new URL('../modules/', import.meta.url)).filter((x) => x.endsWith('.js'))) for (const [, g, n] of lireFichier(`modules/${f}`).matchAll(/\b(uiIcon|appIcon|appIconMarkup|iconLabel)\('([\w-]+)'/g)) if (!dessin(g, n)) manque.add(`${f}:${g}:${n}`);
  assert.deepEqual([...manque], [], 'icônes demandées mais absentes');
  const { skyWord } = await M('sky-banner');
  for (const lang of ['es', 'de', 'it', 'pt', 'nl', 'tr', 'zh']) for (const m of ['matin', 'nuit']) assert.ok(skyWord(m, lang) && !/^Bon/.test(skyWord(m, lang).replace(/^Bo(n dia|as)/, '')), `ciel ${lang} ${m}`);
  assert.ok(!skyWord('nuit', 'zgh'), 'amazigh : le dessin seul');
}

await dodo(50);
assert.deepEqual(rejets, [], 'aucune erreur perdue');
console.log('✅ Lot AL A21 : carnet, objectifs, mode étude, lieux et scènes, parcours, dossier et icônes vérifiés.');
process.exit(0);
