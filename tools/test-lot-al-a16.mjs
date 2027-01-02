// test-lot-al-a16.mjs — Lot AL, groupe A16 : tableau de bord, règles des objectifs, courbes, panneau de notes, bilan inspiré de l'ATEC.
// Node seul, sans dépendance : une petite fausse page et une petite fausse mémoire de téléphone, écrites ici.
// Chaque chiffre attendu se vérifie à la main ; le calcul est écrit à côté.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const dodo = (ms = 0) => new Promise((r) => { setTimeout(r, ms); });

// ---------- Fausse page ----------
class Node {
  constructor() { this.children = []; this.parentElement = null; this.texte = ''; }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.body; }
  get textContent() { return this.texte + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children.forEach((c) => { c.parentElement = null; }); this.children = []; this.texte = String(v); }
  get childNodes() { return this.children; }
  get firstChild() { return this.children[0] || null; }
  append(...liste) { for (const x of liste) { const n = x instanceof Node ? x : texteDe(x); n.remove(); n.parentElement = this; this.children.push(n); } }
  remove() { if (!this.parentElement) return; this.parentElement.children = this.parentElement.children.filter((c) => c !== this); this.parentElement = null; }
  replaceChildren(...liste) { this.textContent = ''; this.append(...liste); }
}
const texteDe = (x) => { const n = new Node(); n.texte = String(x); return n; };
const cliques = [];
class Element extends Node {
  constructor(tag = 'div') {
    super(); this.tagName = String(tag).toUpperCase(); this.className = ''; this.attrs = {}; this.dataset = {}; this.value = '';
    this.style = { setProperty() {}, removeProperty() {} };
    const mots = () => new Set(this.className.split(/\s+/).filter(Boolean)); const pose = (s) => { this.className = [...s].join(' '); };
    this.classList = { contains: (c) => mots().has(c), add: (...c) => pose(new Set([...mots(), ...c])), remove: (...c) => pose([...mots()].filter((x) => !c.includes(x))), toggle: (c, on = !mots().has(c)) => { const s = mots(); if (on) s.add(c); else s.delete(c); pose(s); return on; } };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'disabled' || k === 'hidden') this[k] = true; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  get attributes() { return []; }
  addEventListener() {} removeEventListener() {} scrollIntoView() {} focus() {}
  querySelectorAll() { return []; } querySelector() { return null; } closest() { return null; }
  click() { cliques.push(this); if (!this.disabled) return this.onclick?.({ target: this }); return undefined; }
}
const tous = (n) => n.children.flatMap((c) => [...(c instanceof Element ? [c] : []), ...tous(c)]);
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('window', globalThis); def('Node', Node); def('Element', Element); def('HTMLElement', Element); def('DocumentFragment', class extends Node {}); def('Document', class {});
def('document', { body: new Element('body'), documentElement: new Element('html'), head: new Element('head'), hidden: false, visibilityState: 'visible', createElement: (t) => new Element(t), createTextNode: texteDe, importNode: (n) => n, createDocumentFragment: () => new Element('g'), createTreeWalker: () => ({ nextNode: () => null }), createElementNS: (n, t) => new Element(t), addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null });
def('DOMParser', class { parseFromString() { const svg = new Element('svg'); svg.nodeName = 'svg'; return { documentElement: svg, querySelector: () => null }; } });
def('MutationObserver', class { observe() {} disconnect() {} takeRecords() { return []; } }); def('NodeFilter', {});
def('localStorage', { getItem: () => null, setItem() {}, removeItem() {} }); def('sessionStorage', globalThis.localStorage);
def('requestAnimationFrame', (f) => setTimeout(f, 0)); def('cancelAnimationFrame', clearTimeout); def('addEventListener', () => {}); def('removeEventListener', () => {}); def('dispatchEvent', () => {});
def('matchMedia', () => ({ matches: false, addEventListener() {} }));
def('Audio', class { play() { return Promise.reject(new Error('pas de son ici')); } pause() {} addEventListener() {} });
def('fetch', async () => { throw new Error('hors ligne'); });
def('navigator', { userAgent: 'essai', onLine: false, maxTouchPoints: 0 });
const fichiers = [];
URL.createObjectURL = (b) => { fichiers.push(b); return 'blob:essai'; }; URL.revokeObjectURL = () => {};
// Horloge des gestes : avancée à la main, pour les doubles touchers.
let gestes = 1e6; def('performance', { now: () => gestes });
const attendre = (ms) => { gestes += ms; };

// ---------- Fausse mémoire du téléphone ----------
const magasins = {}; const panne = { put: false, delete: false };
def('IDBRequest', class { }); def('IDBKeyRange', {});
const magasin = (nom, tx) => {
  const m = magasins[nom] ||= new Map();
  const demande = (genre, action) => {
    if (panne[genre]) throw Object.assign(new Error('place insuffisante'), { name: 'QuotaExceededError' });
    const r = new IDBRequest(); tx.attente += 1;
    setTimeout(() => { r.result = structuredClone(action()); r.onsuccess?.({ target: r }); tx.attente -= 1; tx.finir(); }, 0);
    return r;
  };
  const tout = { get: (k) => demande('get', () => m.get(k)), getAll: () => demande('getAll', () => [...m.values()]), count: () => demande('get', () => m.size) };
  const par = (champ) => ({ ...tout, getAll: (k) => demande('getAll', () => [...m.values()].filter((v) => k === undefined || v[champ] === k)) });
  return { ...tout, index: par, createIndex() {}, indexNames: { contains: () => true }, put: (v, k) => { const copie = structuredClone(v); return demande('put', () => { m.set(k ?? v.id ?? v.key, copie); return k; }); }, delete: (k) => demande('delete', () => { m.delete(k); }) };
};
const transaction = () => { const tx = { attente: 0, abort() {}, objectStore: (nom) => magasin(nom, tx), finir() { if (!tx.attente && !tx.fini) { tx.fini = true; setTimeout(() => tx.oncomplete?.(), 0); } } }; return tx; };
def('indexedDB', { open: () => { const r = new IDBRequest(); r.result = { objectStoreNames: { contains: () => true }, transaction, close() {} }; setTimeout(() => r.onsuccess?.(), 0); return r; } });

const M = (f) => import(`../modules/${f}.js`);
const db = await import('../db.js');
const { dayKey, addDays } = await M('util');
const { GOALS, goalById } = await M('goals');
const pr = await M('progress');
const aba = await M('aba');
const atec = await M('atec');
const gc = await M('goal-charts');
const gr = await M('goal-report');
const chiffres = await M('progres-chiffres');
const { arabicText } = await M('ecran-arabe');

let reussis = 0; const rates = [];
async function check(nom, fn) {
  try { await fn(); reussis += 1; console.log(`✓ ${nom}`); } catch (e) { rates.push(nom); console.log(`✗ ${nom}\n   ${String(e && e.message).split('\n').slice(0, 7).join('\n   ')}`); }
  panne.put = false; panne.delete = false;
}
const J = dayKey(); // aujourd'hui
const il = (n) => addDays(J, -n); // il y a n jours
let numero = 0;
const T = (goalId, day, result, plus = {}) => { numero += 1; return { id: `t${numero}`, goalId, day, ts: Date.parse(`${day}T08:00:00`) + numero, result, item: `m${numero}`, intervenant: 'parents', environment: 'home', meta: {}, ...plus }; };
const serie = (goalId, day, plus, autres = 0, item = (i) => `m${i}`) => [...Array(plus).keys(), ...Array(autres).keys()].map((i, k) => T(goalId, day, k < plus ? 'plus' : 'minus', { item: item(k) }));
const note = (id, liste, tousLes = liste) => { const { status, pct, detail } = pr.evaluate(goalById(id), liste, tousLes); return { status, pct, detail }; };

// ---------- Règles des objectifs (progress.js) ----------
await check('A16-05/06 : G.1, 12 images sur 3 jours → 33 %, 67 %, atteint ; un essai le lendemain ne casse rien', () => {
  const jour = (n) => serie('G.1', il(n), 12);
  assert.equal(note('G.1', jour(4)).pct, 33); // 1 séance sur 3
  assert.equal(note('G.1', [...jour(4), ...jour(3)]).pct, 67); // 2 séances sur 3
  const trois = [...jour(4), ...jour(3), ...jour(2)];
  assert.deepEqual([note('G.1', trois).status, note('G.1', trois).pct], ['done', 100]);
  const lendemain = note('G.1', [...trois, T('G.1', J, 'minus')]);
  assert.equal(lendemain.status, 'done');
  assert.equal(lendemain.detail, 'Séance en cours : 0/1 réussies (but 12/15) · 3/3 séances réussies');
});
await check('A16-09 : G.1, 12 images réussies et 60 ratées dans la journée → 17 % de réussite, pas une séance gagnée', () => {
  const r = note('G.1', [0, 1, 2].flatMap((n) => serie('G.1', il(n), 12, 60)));
  assert.equal(r.status, 'progress');
  assert.equal(r.pct, 7); // 12/72 = 16,7 % ; divisé par le but 80 % = 20,8 % d'une séance ; sur 3 séances = 7 %
});
await check('A16-08 : G.2, 8 verbes sûrs sur 45 essayés → 8/45, pas « 80 % »', () => {
  const r = note('G.2', serie('G.2', J, 8, 37));
  assert.deepEqual([r.status, r.pct], ['progress', 22]); // 8/45 = 17,8 % ; divisé par 80 % = 22 %
  assert.match(r.detail, /^8\/45 réussis/);
  assert.equal(note('G.2', serie('G.2', J, 8, 2)).status, 'done'); // 8/10 = 80 %
});
await check('A16-14 : L.2, deux semaines de suite comptent aussi au Nouvel An', () => {
  for (const [a, b] of [['2020-12-28', '2021-01-04'], ['2024-12-30', '2025-01-06'], ['2025-12-29', '2026-01-05']]) {
    assert.equal(note('L.2', [...serie('L.2', a, 3), ...serie('L.2', b, 3)]).status, 'done', `${a} puis ${b}`);
  }
  assert.equal(note('L.2', [...serie('L.2', '2025-12-29', 3), ...serie('L.2', '2026-01-12', 3)]).pct, 50, 'une semaine vide au milieu : 1 sur 2');
});
await check('A16-06/07 : « 100 % » seulement quand tout est rempli', () => {
  assert.deepEqual([note('B.3', serie('B.3', J, 4)).status, note('B.3', serie('B.3', J, 4)).pct], ['progress', 80]); // 4 essais faits sur 5
  const k = note('K.1', serie('K.1', J, 3)); // 3 réussites de suite, mais 1 jour sur 2
  assert.deepEqual([k.status, k.pct, k.detail], ['progress', 50, '3/3 réussites de suite · 1/2 jours']);
  for (const g of GOALS) { const r = note(g.id, serie(g.id, J, 1)); assert.ok(r.status === 'done' || r.pct < 100, `${g.id} : ${r.pct} %`); }
});
await check('A16-13 : C.1, une réussite sur chacune des 50 consignes avance déjà la barre', () => {
  const cent = [...serie('C.1', il(1), 50), ...serie('C.1', J, 50)];
  assert.equal(note('C.1', cent).pct, 20); // 10 consignes à 2 essais sur les 10 demandés
  assert.equal(note('C.1', [...Array(10).keys()].flatMap((c) => serie('C.1', J, 8, 2, () => `c${c}`))).status, 'done');
});
await check('A16-12 : P.1 avance avec les autres jeux → « en cours », jamais « à commencer »', () => {
  const autres = ['B.1', 'B.2', 'C.1', 'C.2'].map((id) => T(id, J, 'plus'));
  // 11.07 (réponse 46) : réussies à la maison seulement, elles attendent un deuxième lieu ; réussies aussi à l'école, elles comptent.
  assert.deepEqual(note('P.1', [], autres), { status: 'progress', pct: 1, detail: '0/5 compétences réussies dans deux lieux · 4 à réussir aussi ailleurs' });
  assert.deepEqual(note('P.1', [], [...autres, ...autres.map((t) => ({ ...t, environment: 'school' }))]), { status: 'progress', pct: 80, detail: '4/5 compétences réussies dans deux lieux' });
  assert.equal(note('P.1', [], []).status, 'todo');
});
await check('A06-50, A21-12 : P.3, l’orthophoniste est une vraie personne qui note ; sans essai « — », jamais 0 %', () => {
  const de = (who, plus, moins = 0) => serie('B.1', J, plus, moins).map((t) => ({ ...t, intervenant: who }));
  assert.ok(aba.INTERVENANTS.some((w) => w.id === 'ortho'));
  assert.deepEqual([note('P.3', [], de('parents', 4)).status, note('P.3', [], de('parents', 4)).detail], ['todo', '👩‍⚕️ — · 👨‍👧 100 % (4) · 👩‍🏫 — · 🗣️ —']);
  assert.equal(note('P.3', [], [...de('parents', 5), ...de('ortho', 4, 1)]).pct, 67); // 2 personnes sur 3
  assert.equal(note('P.3', [], [...de('parents', 5), ...de('teacher', 5), ...de('ortho', 4, 1)]).status, 'done');
  assert.equal(pr.matrix(de('parents', 1))[0].cells.length, 4);
  const avec = pr.matrix([...de('parents', 3, 1), ...de('doctor', 1, 1)]).find((r) => r.env.id === 'home').cells;
  assert.deepEqual(avec.map((c) => [c.who.id, c.n, c.pct]), [['psy', 0, 0], ['parents', 4, 75], ['teacher', 0, 0], ['ortho', 0, 0], ['autre', 2, 50]]);
});
await check('A15-22 : E.3, relire un seul son sur trois ne valide pas les autres', () => {
  const relu = (phoneme) => T('E.3', J, 'log', { meta: { validated: true, phoneme } });
  const essais = [T('E.3', J, 'plus'), T('E.3', J, 'minus')].map((t) => ({ ...t, meta: {} }));
  const un = pr.evaluate(goalById('E.3'), [relu('t'), relu('t')].map((t) => ({ ...t, result: 'plus' })), []);
  assert.equal(un.status, 'progress'); assert.match(un.detail, /^1\/3 sons relus/);
  const trois = pr.evaluate(goalById('E.3'), ['t', 'd', 'k'].map((p) => ({ ...relu(p), result: 'plus' })), []);
  assert.equal(trois.status, 'done');
  assert.equal(pr.evaluate(goalById('E.3'), essais, []).pct, 50); // 1 « net » sur 2
});
await check('A16-15 : accidents, hausse et semaine vide dites avec les bons mots', () => {
  const lundi = (d) => addDays(d, 1 - (new Date(`${d}T12:00:00`).getDay() || 7));
  const X = (day, kind) => T('X.3', day, 'log', { meta: { kind } });
  const avant = lundi(il(7));
  const phrase = (liste) => pr.accidentSentence(pr.accidentStats(liste));
  assert.equal(phrase([X(avant, 'accident'), X(J, 'accident'), X(J, 'accident')]), 'Semaine 1 : 1.0 accident/jour · cette semaine : 2.0 · hausse 100 %');
  assert.equal(phrase([X(avant, 'accident'), X(avant, 'accident'), X(J, 'accident')]), 'Semaine 1 : 2.0 accident/jour · cette semaine : 1.0 · baisse 50 %');
  assert.match(phrase([X(avant, 'pipi'), X(J, 'pipi')]), /^Semaine 1 : aucun accident/);
  assert.match(phrase([X('2026-01-05', 'accident'), X('2026-02-02', 'accident')]), /dernière semaine notée/);
  assert.doesNotMatch(phrase([X(avant, 'accident'), X(J, 'accident'), X(J, 'accident')]), /-\d/);
});

// ---------- Tableau de bord (progres-chiffres.js) ----------
const dit = (day, mots) => ({ source: 'enfant', day, wordIds: Array.from({ length: mots }, (_, i) => `w${i}`) });
await check('A16-34/35/33 : 3 jours × 3 phrases × 4 mots = 36 mots ; pas de points pour les jours à venir ; un jour muet compte', () => {
  const mercredi = '2026-12-23';
  const logs = ['2026-12-21', '2026-12-22', '2026-12-23'].flatMap((d) => [dit(d, 4), dit(d, 4), dit(d, 4)]);
  const s = chiffres.semaineDesMots([...logs, dit('2026-12-14', 40), dit('2026-12-20', 7), { source: 'parent', day: mercredi, wordIds: ['x'] }], mercredi);
  assert.deepEqual([s.mots, s.avant, s.jours, s.parJour, s.recul], [36, 40, 3, [12, 12, 12], 7]); // dimanche 20 n'est pas encore comparé
  assert.equal(chiffres.semaineDesMots([dit('2026-12-17', 1)], mercredi).recul, 7, 'premier mot il y a 6 jours, un seul jour parlé');
  assert.equal(chiffres.semaineDesMots([dit('2026-12-22', 1)], mercredi).recul, 2);
  assert.equal(chiffres.semaineDesMots([], mercredi).recul, 0);
});
await check('A16-36/37 : vrai maximum (2, pas 5), et 4 essais dans la semaine font 0,6 par jour, pas 1 ni 0', () => {
  const s = chiffres.septJours([T('B.1', J, 'plus'), T('B.1', J, 'prompt'), T('B.1', il(6), 'minus'), T('B.1', il(7), 'plus'), T('X.3', J, 'log')], J);
  assert.equal(s.maximum, 2);
  assert.deepEqual([s.jours[0].total, s.jours[6].total, s.jours[6].rate], [1, 2, 50]);
  assert.equal(chiffres.moyenneParJour(4), 0.6); // 4/7 = 0,57
  assert.equal(chiffres.moyenneParJour(3), 0.4); // 3/7 = 0,43
});

// ---------- Courbes et conseils ----------
await check('A16-42 : un réglage ancien n’est pas dessiné le premier jour de la courbe ; les noms techniques sont écrits en clair', () => {
  const change = (day) => ({ day, name: 'nombre-images', value: '3', ts: 1 });
  const svg = (changes) => gc.goalChartSvg(gc.goalChartData([T('B.1', J, 'plus')], 'B.1', { days: 14, today: J, switchLog: changes }));
  assert.ok(!svg([change(il(40))]).includes('changement «'), 'vieux de 40 jours : hors de la courbe');
  const trait = (jour) => gc.goalChartSvg(gc.goalChartData([T('B.1', il(jour), 'plus', { meta: { engine: 'R1' } }), T('B.1', J, 'plus', { meta: { engine: 'R1' } })], 'B.1', { days: 14, today: J })).includes('nouveau calcul');
  assert.deepEqual([trait(40), trait(3)], [false, true]);
  assert.ok(svg([change(il(2))]).includes('Toujours 3'), 'il y a 2 jours : dessiné');
  assert.equal(gc.switchValueLabel('aide-visuelle', 5), '5 secondes');
  assert.match(gr.formatSwitchEntry({ ts: Date.now(), day: J, name: 'aide-B.1', value: 'moins-images' }), /Moins d’images/);
});
await check('A16-44 : les conseils ne se contredisent jamais (66 mélanges de 10 essais, jour difficile ou non)', () => {
  for (let plus = 0; plus <= 10; plus += 1) for (let aide = 0; aide <= 10 - plus; aide += 1) for (const hardDay of [false, true]) {
    const essais = Array.from({ length: 10 }, (_, i) => T('B.1', il(1), i < plus ? 'plus' : i < plus + aide ? 'prompt' : 'minus', { ts: 1000 + i, meta: { kind: 'target' } }));
    const tips = gc.decisionTips(essais, { goalId: 'B.1', hardDay }); const texte = tips.join(' ');
    const cas = `${plus} seul, ${aide} avec aide, jour difficile ${hardDay} : ${texte}`;
    assert.ok(tips.length >= 1, cas);
    assert.ok(!(/niveau suivant est possible/.test(texte) && /même niveau/.test(texte)), cas);
    assert.ok(!(/aider plus tôt/.test(texte) && /un peu plus tard/.test(texte)), cas);
    assert.deepEqual(gc.decisionTips([...essais].reverse(), { goalId: 'B.1', hardDay }), tips, 'l’ordre de lecture ne change pas le conseil');
  }
  assert.match(gc.decisionTips([T('B.1', J, 'plus', { meta: { hardDay: true } })], { goalId: 'B.1' }).join(' '), /Seulement des essais de journée difficile/);
});
await check('A16-41 : les objectifs les plus travaillés viennent des 14 derniers jours', () => {
  const liste = [...serie('A.1', il(60), 30), ...serie('H.2', il(1), 3), ...serie('C.1', J, 2)];
  const ids = gr.topGoals(liste, J).map((x) => (typeof x === 'string' ? x : x.id || x.goalId || x[0]));
  assert.deepEqual(ids, ['H.2', 'C.1']);
});

// ---------- Panneau de notes (aba.js) ----------
const essaisDe = async (id) => (await db.getAllTrials()).filter((t) => t.goalId === id).sort((a, b) => a.ts - b.ts);
const boutonDe = (el, texte) => tous(el).find((x) => x.tagName === 'BUTTON' && x.textContent.includes(texte));
// 02/01/2027 (partie 2) : c'est l'adulte qui note, cadenas ouvert. Fermé, le panneau est caché et n'écrit rien (voir tools/test-partie-2-b1.mjs).
const panneau = async (id, options) => { document.body.classList.add('parent'); const p = aba.ratingPanel(id, options); document.body.replaceChildren(p); await dodo(30); return p; };
const toucher = async (el, texte) => { await boutonDe(el, texte).click(); await dodo(30); };
const parClasse = (el, c) => tous(el).find((x) => x.classList.contains(c));
await check('A16-22 : un double toucher = un seul essai ; deux touchers séparés = deux ; chaque annulation en retire un', async () => {
  const p = await panneau('D.2');
  attendre(1000); parClasse(p, 'rate-plus').click(); attendre(120); parClasse(p, 'rate-plus').click(); await dodo(60);
  assert.equal((await essaisDe('D.2')).length, 1);
  attendre(1000); await parClasse(p, 'rate-minus').click(); await dodo(30);
  assert.equal((await essaisDe('D.2')).length, 2);
  assert.match(parClasse(p, 'tally').textContent, /2 essais · 1 ✅ \(50 %\)/);
  attendre(1000); await toucher(p, 'Annuler'); assert.equal((await essaisDe('D.2')).length, 1);
  attendre(1000); await toucher(p, 'Annuler'); assert.equal((await essaisDe('D.2')).length, 0);
});
await check('A16-02 : « corriger » touche le dernier essai, même noté par le jeu après une première correction', async () => {
  const p = await panneau('D.3');
  attendre(1000); await parClasse(p, 'rate-minus').click(); await dodo(30);
  await toucher(p, 'Avec aide');
  await dodo(5); await aba.recordTrial('D.3', 'minus', { item: 'jeu', meta: { auto: true } }); await dodo(30);
  assert.match(parClasse(p, 'tally').textContent, /2 essais/, 'le compteur suit aussi les essais du jeu');
  await boutonDe(parClasse(p, 'n1-fix'), 'Seul').click(); await dodo(30);
  const [premier, second] = await essaisDe('D.3');
  assert.deepEqual([premier.result, second.result, second.item, second.meta.auto, second.meta.corrige], ['prompt', 'plus', 'jeu', true, true]);
  assert.ok(second.updatedAt >= second.ts, 'date de la correction gardée pour la synchro');
});
await check('A16-20 : écriture refusée → l’adulte le lit, rien n’est compté et le jeu ne continue pas', async () => {
  let suite = 0; const p = await panneau('D.4', { onRated: () => { suite += 1; } });
  panne.put = true; attendre(1000); await parClasse(p, 'rate-plus').click(); await dodo(40);
  assert.match(p.textContent, /L’essai n’a pas pu être noté\. Réessayez\./);
  assert.equal(suite, 0); panne.put = false;
  assert.equal((await essaisDe('D.4')).length, 0);
  attendre(1000); await parClasse(p, 'rate-plus').click(); await dodo(40);
  assert.equal(suite, 1);
  p.remove(); attendre(1000); await parClasse(p, 'rate-plus').click(); await dodo(40);
  assert.equal(suite, 1, 'A14-05 : panneau parti de l’écran, le jeu ne repose pas de question');
  assert.equal((await essaisDe('D.4')).length, 2, 'mais l’essai est bien écrit');
});
await check('A16-23 : une réussite corrigée ne garde pas « avec aide » dans ses détails', async () => {
  const essai = await aba.recordTrial('D.5', 'prompt', { item: 'x', prompt: 'aide-visuelle', meta: { aide: 'avec_aide', score: 0.5, helpType: 'main', auto: true } });
  await aba.corrigerEssai(essai, 'plus', {}, { prompt: null });
  const [garde] = await essaisDe('D.5');
  assert.equal(garde.result, 'plus'); assert.equal(garde.prompt, null);
  assert.notEqual(garde.meta.aide, 'avec_aide'); assert.notEqual(garde.meta.score, 0.5);
  assert.equal(garde.meta.avant.aide, 'avec_aide', 'l’ancien détail reste lisible à part, rien n’est perdu');
});
await check('A16-25 : « de Youssef », « de Yasmine », « d’Amine », « de Rayan »', () => {
  const avant = aba.profile.name;
  assert.deepEqual(['Youssef', 'Yasmine', 'Amine', 'Rayan'].map((n) => { aba.profile.name = n; return aba.ofName(); }), ['de Youssef', 'de Yasmine', "d'Amine", 'de Rayan']);
  aba.profile.name = avant;
});
await check('A06-08 : l’ancien nom de la psychologue est repris ; effacé par le parent, il ne revient pas', async () => {
  await db.setSetting('profile', { name: '', psy: '' }); await db.setSetting('therapistName', 'Orthophoniste');
  await aba.loadContext(); assert.equal(aba.profile.psy, '');
  await db.setSetting('therapistName', 'Madame Test');
  await aba.loadContext(); assert.equal(aba.profile.psy, 'Madame Test');
  await aba.saveProfile({ psy: '' }); await aba.loadContext(); assert.equal(aba.profile.psy, '');
});

// ---------- Bilan inspiré de l'ATEC ----------
const nav = { back() {} };
const ouvrir = async () => { const e = atec.atecScreen(nav); document.body.replaceChildren(e); await dodo(60); return e; };
const questions = (e) => tous(e).filter((x) => x.classList.contains('atec-q')).map((q) => tous(q).filter((x) => x.classList.contains('abc-chip')));
const enregistrer = async (e) => { await boutonDe(e, 'Enregistrer ce bilan').click(); await dodo(60); };
const bilans = async () => (await db.getSetting('atec_history')) || [];
await check('A16-01 : questionnaire vide refusé ; 77 premières réponses touchées = le total compté à la main', async () => {
  const vides = atec.atecVides();
  assert.equal(atec.atecManquantes(vides), 77); assert.equal(atec.atecScores(vides).total, 0);
  const e = await ouvrir(); await enregistrer(e);
  assert.match(e.textContent, /Il reste 77 questions sans réponse/); assert.equal((await bilans()).length, 0);
  let main = 0;
  questions(e).forEach((puces, i) => { const k = i % puces.length; puces[k].click(); });
  for (const sec of atec.ATEC_SECTIONS) sec.items.forEach((_, i) => { main += sec.options[(atec.ATEC_SECTIONS.slice(0, atec.ATEC_SECTIONS.indexOf(sec)).reduce((n, s) => n + s.items.length, 0) + i) % sec.options.length][0]; });
  await enregistrer(e);
  const [b] = await bilans();
  assert.equal(b.total, main); assert.equal(b.total, Object.values(b.scores).reduce((a, x) => a + x, 0));
  assert.match(e.textContent, /Bilan enregistré ✅/);
  await enregistrer(e); assert.equal((await bilans()).length, 1, 'A16-27 : un deuxième toucher n’en crée pas un autre');
});
await check('A16-27 : un autre bilan le même jour demande avant de remplacer', async () => {
  const e = await ouvrir(); questions(e).forEach((puces) => puces[0].click());
  const avant = (await bilans())[0].id;
  attendre(1000); await enregistrer(e); assert.equal((await bilans())[0].id, avant); assert.match(e.textContent, /existe déjà aujourd’hui/);
  await dodo(650); attendre(1000); await enregistrer(e);
  const apres = await bilans(); assert.equal(apres.length, 1); assert.notEqual(apres[0].id, avant);
});
await check('A16-30 : dix réponses, on quitte, on revient : elles sont là', async () => {
  let e = await ouvrir(); questions(e).slice(0, 10).forEach((puces) => puces[1].click()); await dodo(40);
  e = await ouvrir();
  assert.match(e.textContent, /Réponses : 10 \/ 77/); assert.match(e.textContent, /vos réponses sont gardées/);
  assert.equal(questions(e)[0][1].getAttribute('aria-pressed'), 'true');
});
await check('A16-03/29/31 : supprimer un bilan n’efface que lui, dans les deux copies ; un bilan sans détail s’affiche « — »', async () => {
  const a = { total: 90, day: '2026-03-01', ts: Date.parse('2026-03-01'), scores: { speech: 14, social: 20, sensory: 18, behavior: 38 } };
  const b = { total: 70, day: '2026-06-01' }; const c = { total: 60, day: '2026-09-01', id: 'c', scores: {} };
  await db.setSetting('atec_history', [a, b, c]); await db.setSetting('atecHistory', [a, b, c]);
  const e = await ouvrir(); assert.match(e.textContent, /2026-06-01 · Score total : 70 \/ 179/); assert.match(e.textContent, /Parole : —\/28/);
  const poubelle = tous(e).filter((x) => x.tagName === 'BUTTON' && x.textContent === '🗑️')[1]; // du plus récent au plus ancien : 2e = juin
  poubelle.click(); await dodo(20); assert.equal((await bilans()).length, 3, 'un seul toucher n’efface rien');
  await dodo(650); attendre(1000); poubelle.click(); await dodo(80);
  assert.deepEqual((await bilans()).map((x) => x.total), [90, 60]); assert.deepEqual((await db.getSetting('atecHistory')).map((x) => x.total), [90, 60]);
});
await check('A16-32 : la courbe suit les dates : 1 mois puis 11 mois ne sont pas à égale distance', () => {
  const p = atec.atecPoints([['2025-01-01', 100], ['2025-02-01', 90], ['2026-01-01', 50]].map(([day, total]) => ({ day, total, ts: Date.parse(day) })));
  assert.equal(p[0].x, 36); assert.equal(p[2].x, 500);
  assert.ok(Math.abs((p[1].x - 36) / 464 - 31 / 365) < 0.001, '31 jours sur 365');
  assert.equal(p[2].label, '01/26');
});
await check('A16-32 (fichier) : une date piégée ne devient pas une formule dans le tableau', async () => {
  await db.setSetting('atec_history', [{ total: 12, day: '=1+1', ts: 5, scores: { speech: 1 } }]);
  const e = await ouvrir(); await boutonDe(e, 'Exporter CSV').click(); await dodo(40);
  const texte = await fichiers.at(-1).text(); const ligne = texte.trim().split('\n')[1];
  assert.ok(!/(^|;)"?=/.test(ligne), ligne);
});

// ---------- Textes ----------
await check('Aucun mot médical ni prénom dans mes textes ; les nouvelles phrases existent en arabe', async () => {
  for (const f of ['atec', 'dashboard', 'dashboard-voix', 'progres-chiffres', 'goal-report', 'goal-charts', 'progress']) {
    const code = fs.readFileSync(new URL(`../modules/${f}.js`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\b(soigne|diagnosti(c|que)\b(?!s?\w)|thérapie|validé médicalement)/i, f);
    assert.ok(code.split('\n').length <= 800, `${f} trop long`);
  }
  const table = fs.readFileSync(new URL('../modules/textes-ar-10.js', import.meta.url), 'utf8');
  for (const phrase of ["L'essai n'a pas pu être noté. Réessayez.", 'Bilan enregistré ✅', '{0}/{1} jours', '🗣️ Orthophoniste']) assert.ok(table.includes(`["${phrase}"`), phrase);
  assert.equal(typeof arabicText('Bonjour', 'fr'), 'string');
});

console.log(rates.length ? `❌ ${rates.length} essai(s) raté(s) sur ${reussis + rates.length}` : `✅ Lot AL A16 : ${reussis} essais réussis`);
process.exit(rates.length ? 1 : 0);
