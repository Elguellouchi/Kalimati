#!/usr/bin/env node
/**
 * Tests Node du Lot Q (v10.87) : « Une vraie difficulté dans chaque exercice ».
 * 1. Paramètres de difficulté par étape (grille, pièces, boîtes, objets, étapes, comptage).
 * 2. Listes « suit le niveau » : les jeux du Lot Q suivent partout (L Q-04), C.1 non.
 * 3. Correction L Q-05 : à l'étape 6, deux montées rapides de suite donnent +10, pas 1000.
 * 4. Distracteurs proches selon l'étape (L Q-01).
 * 5. Modèle caché (L Q-02) : 5 s, 3 s, 2 s ; bouton « 👀 Revoir » ; aucune animation.
 * 6. Aide plus tardive (L Q-03) : +2 s étape 4, +4 s étape 5, rien à l'étape 6 ou si « Pas d'aide ».
 * 7. Lettres et sons proches, casses des lettres (L Q-18, L Q-21).
 * 8. Données : familles des paires (L Q-13), sons proches ajoutés (L Q-21).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// Environnement DOM minimal pour importer lot-q.js et content.js sous Node.
class FakeClassList {
  constructor(el) { this.el = el; this.set = new Set(); }
  _sync() { this.el.className = Array.from(this.set).join(' '); }
  add(...cls) { cls.filter(Boolean).forEach((c) => this.set.add(c)); this._sync(); }
  remove(...cls) { cls.forEach((c) => this.set.delete(c)); this._sync(); }
  toggle(c, force) {
    const on = force !== undefined ? Boolean(force) : !this.set.has(c);
    if (on) this.set.add(c); else this.set.delete(c);
    this._sync();
    return on;
  }
  contains(c) { return this.set.has(c); }
}
class FakeNode {
  constructor(tag = 'div') {
    this.tagName = String(tag).toUpperCase();
    this.className = '';
    this.classList = new FakeClassList(this);
    this.style = { setProperty(k, v) { this[k] = String(v); } };
    this.dataset = {};
    this.attributes = new Map();
    this.children = [];
    this.parentElement = null;
    this.textContent = '';
    this.innerHTML = '';
    this.hidden = false;
    this.disabled = false;
    this.listeners = new Map();
  }
  setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'class') this.className = String(v); }
  getAttribute(k) { return this.attributes.get(k) ?? null; }
  append(...nodes) {
    for (const n of nodes) {
      if (n === null || n === undefined || n === false) continue;
      if (n instanceof FakeNode) { n.parentElement = this; this.children.push(n); }
    }
  }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }
  click() {
    const list = this.listeners.get('click') || [];
    for (const fn of list) fn({ preventDefault() {}, target: this });
  }
  remove() { this.parentElement = null; }
}

globalThis.Node = FakeNode;
globalThis.Element = FakeNode;
globalThis.DocumentFragment = class DocumentFragment {};
globalThis.Document = class Document {};
globalThis.CustomEvent = class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } };
Object.defineProperty(globalThis, 'navigator', {
  value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', onLine: false },
  configurable: true,
  writable: true,
});
globalThis.document = {
  body: new FakeNode('body'),
  documentElement: new FakeNode('html'),
  createElement: (tag) => new FakeNode(tag),
  createTextNode: (txt) => { const n = new FakeNode('#text'); n.textContent = String(txt); return n; },
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
  querySelector: () => null,
};
globalThis.window = {
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
};

async function main() {
  const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
  const engine = await load('modules/level-engine.js');
  const q = await load('modules/lot-q.js');
  const content = await load('modules/content.js');

  let passed = 0;
  const check = async (name, fn) => {
    await fn();
    passed += 1;
    console.log(`✅ ${name}`);
  };

  await check('L Q-01/10/11/14/15/16/19 : les paramètres changent par étape (1, 51, 151, 301, 501, 751)', () => {
    const levels = [1, 51, 151, 301, 501, 751];
    const params = levels.map((l) => engine.levelParams(l));
    assert.deepEqual(params.map((p) => p.stage), [1, 2, 3, 4, 5, 6]);
    // Forme historique de stageOf inchangée.
    assert.deepEqual(Object.keys(engine.stageOf(501)).sort(), ['index', 'name', 'start', 'upTo']);
    // Pièces de puzzle : 4, 6, 9, 12, 16, 20.
    assert.deepEqual(params.map((p) => p.pieces), [4, 6, 9, 12, 16, 20]);
    // Boîtes du tri : 2, 3, 3, 4, 4, 5.
    assert.deepEqual(params.map((p) => p.boxes), [2, 3, 3, 4, 4, 5]);
    // Objets par boîte : 2, 3, 3, 4, 4, 4.
    assert.deepEqual(params.map((p) => p.perBox), [2, 3, 3, 4, 4, 4]);
    // Étapes de consigne C.3 : 2, 2, 2, 3, 3, 4.
    assert.deepEqual(params.map((p) => p.steps), [2, 2, 2, 3, 3, 4]);
    assert.deepEqual(params.map((p) => p.commandSteps), [2, 2, 2, 3, 3, 4]);
    // Comptage maximum : 3, 5, 7, 10, 15, 20.
    assert.deepEqual(params.map((p) => p.maxCount), [3, 5, 7, 10, 15, 20]);
    // Critères C.2 : 1, 1, 1, 1, 2, 2.
    assert.deepEqual(params.map((p) => p.criteria), [1, 1, 1, 1, 2, 2]);
    // Taille de grille inchangée : 4, 4, 6, 6, 8, 8.
    assert.deepEqual(params.map((p) => p.gridSize), [4, 4, 6, 6, 8, 8]);
    // Le nombre d'images reste dans 2..8 partout.
    for (let l = 1; l <= 1000; l += 1) {
      const p = engine.levelParams(l);
      assert.ok(p.choices >= 2 && p.choices <= 8, `Niveau ${l} : ${p.choices} images`);
      assert.ok(p.pieces >= 4 && p.pieces <= 20, `Niveau ${l} : ${p.pieces} pièces`);
    }
  });

  await check('L Q-04 : listes (15 et 39, Lot AL), jeux du Lot Q suivent partout, C.1 non', () => {
    assert.equal(engine.LEVEL_FOLLOW_ONLINE_IDS.length, 15);
    // Lot AL (A10-24) : ces 24 jeux ont un contenu fixe ; la barre n'annonce plus qu'ils suivent le niveau.
    const fixes = ['A.4', 'A.6', 'A.7', 'D.4', 'D.5', 'D.6', 'E.4', 'E.6', 'F.5', 'G.5', 'G.6', 'G.7', 'H.6', 'K.2', 'L.5', 'L.6', 'M.4', 'N.4', 'S.4', 'S.5', 'V.4', 'X.4', 'Y.4', 'Z.4'];
    assert.equal(engine.LEVEL_FOLLOW_NEXT_IDS.length, 63 - fixes.length);
    for (const id of fixes) assert.equal(engine.followsLevel(id, true), false, `${id} : contenu fixe`);
    const expectedAlways = ['B.1', 'B.2', 'B.3', 'B.4', 'B.5', 'B.6', 'C.2', 'C.3', 'C.4', 'G.1', 'Q.1', 'R.1', 'R.2', 'T.1', 'T.2', 'T.3', 'Q.2', 'Q.3', 'R.3', 'H.2', 'H.3'];
    assert.deepEqual(engine.LEVEL_FOLLOW_ALWAYS_IDS, expectedAlways);
    for (const id of expectedAlways) {
      assert.equal(engine.followsLevel(id, true), true, `${id} doit suivre le niveau en ligne`);
      assert.equal(engine.followsLevel(id, false), true, `${id} doit suivre le niveau hors ligne`);
    }
    assert.equal(engine.followsLevel('C.1', true), false);
    assert.equal(engine.followsLevel('C.1', false), false);
    assert.equal(engine.followsLevel('A.1', false), false);
    assert.equal(engine.followsLevel(null, false), false);
  });

  await check('L Q-05 : étape 6, deux montées rapides de suite = +10 (771), pas un saut à 1000', () => {
    const start = { currentLevel: 751, maxUnlocked: 751, starsInLevel: 4, cleanRun: 4, fastStreak: 0, safety: null, returnedTo: null };
    const first = engine.applyLevelTrial(start, 'plus');
    assert.equal(first.event, 'levelup');
    assert.equal(first.next, 761, 'première montée rapide : 751 → 761');
    assert.equal(first.fast, true);
    // Les 4 premiers essais du niveau 761 donnent des étoiles, le 5e termine le niveau.
    let state = first.state;
    for (let i = 0; i < 4; i += 1) {
      const r = engine.applyLevelTrial(state, 'plus');
      assert.equal(r.event, 'star', `essai ${i + 1} après 761 : étoile`);
      state = r.state;
    }
    const second = engine.applyLevelTrial(state, 'plus');
    assert.equal(second.event, 'levelup');
    assert.equal(second.next, 771, 'deuxième montée rapide : 761 → 771 (+10), jamais 1000');
    assert.notEqual(second.next, 1000);
    // Une montée rapide simple à 995 reste bornée à 1000.
    const high = { currentLevel: 995, maxUnlocked: 995, starsInLevel: 4, cleanRun: 4, fastStreak: 0, safety: null, returnedTo: null };
    assert.equal(engine.applyLevelTrial(high, 'plus').next, 1000);
    // Fin de l'étape 5 : deux montées rapides sautent bien au début de l'étape 6 (751).
    const s5 = { currentLevel: 690, maxUnlocked: 690, starsInLevel: 4, cleanRun: 4, fastStreak: 0, safety: null, returnedTo: null };
    const a = engine.applyLevelTrial(s5, 'plus');
    assert.equal(a.next, 700, 'première montée rapide à l’étape 5 : +10');
    let s5state = a.state;
    for (let i = 0; i < 4; i += 1) s5state = engine.applyLevelTrial(s5state, 'plus').state;
    const b = engine.applyLevelTrial(s5state, 'plus');
    assert.equal(b.next, 751, 'deuxième montée rapide à l’étape 5 : saut au début de l’étape 6');
  });

  await check('L Q-01 : distracteurs proches selon l’étape (loin, 1 proche, moitié, tous proches)', () => {
    const correct = { id: 'correct', fam: 'A' };
    const close = [1, 2, 3, 4].map((i) => ({ id: `c${i}`, fam: 'A' }));
    const far = [1, 2, 3, 4].map((i) => ({ id: `f${i}`, fam: 'B' }));
    const pool = [correct, ...close, ...far];
    const opts = { count: 4, correct, family: (x) => x.fam, rand: () => 0.42 };
    const countClose = (list) => list.filter((x) => x.fam === 'A').length;
    const s2 = q.pickCloseDistractors(pool, { ...opts, stage: 2 });
    assert.equal(s2.length, 4);
    assert.equal(countClose(s2), 0, 'étape 2 : aucun proche quand il y a assez de loin');
    const s3 = q.pickCloseDistractors(pool, { ...opts, stage: 3 });
    assert.equal(s3.length, 4);
    assert.equal(countClose(s3), 1, 'étape 3 : 1 seul proche quand il y a assez de loin');
    const s4 = q.pickCloseDistractors(pool, { ...opts, stage: 4 });
    assert.equal(s4.length, 4);
    assert.equal(countClose(s4), 2, 'étape 4 : la moitié (2 sur 4) de proches');
    const s5 = q.pickCloseDistractors(pool, { ...opts, stage: 5 });
    assert.equal(s5.length, 4);
    assert.equal(countClose(s5), 4, 'étape 5 : tous proches quand il y en a assez');
    const s6 = q.pickCloseDistractors(pool, { ...opts, stage: 6 });
    assert.equal(countClose(s6), 4, 'étape 6 : tous proches');
    // La bonne réponse est de la même famille que les proches : sans cette ligne, un piège qui la répète compterait comme un proche.
    [s2, s3, s4, s5, s6].forEach((list, i) => {
      assert.ok(!list.some((x) => x.id === 'correct'), `étape ${i + 2} : la bonne réponse n'est jamais un piège`);
      assert.equal(new Set(list.map((x) => x.id)).size, 4, `étape ${i + 2} : aucun piège en double`);
    });
    // Pas assez de proches : on complète avec des loin, sans doublon ni bonne réponse.
    const few = [correct, close[0], close[1], ...far];
    const fallback = q.pickCloseDistractors(few, { ...opts, stage: 6, count: 4 });
    assert.equal(fallback.length, 4);
    assert.equal(countClose(fallback), 2, 'seulement 2 proches disponibles');
    assert.ok(!fallback.some((x) => x.id === 'correct'));
    assert.equal(new Set(fallback.map((x) => x.id)).size, 4);
  });

  await check('L Q-02 : modèle caché 5 s / 3 s / 2 s, bouton Revoir marque l’aide, aucune animation', () => {
    assert.equal(q.modelHideDelayMs(1), 0);
    assert.equal(q.modelHideDelayMs(3), 0);
    assert.equal(q.modelHideDelayMs(4), 5000);
    assert.equal(q.modelHideDelayMs(5), 3000);
    assert.equal(q.modelHideDelayMs(6), 2000);

    const realSetTimeout = globalThis.setTimeout;
    const realClearTimeout = globalThis.clearTimeout;
    let timers = [];
    let nextId = 1;
    globalThis.setTimeout = (fn, ms) => { const id = nextId++; timers.push({ id, fn, ms, cleared: false }); return id; };
    globalThis.clearTimeout = (id) => { const t = timers.find((x) => x.id === id); if (t) t.cleared = true; };
    const runTimers = () => { const due = timers.filter((t) => !t.cleared); timers = []; due.forEach((t) => t.fn()); };
    try {
      const model = new FakeNode('div');
      let reveals = 0;
      const mem = q.modelMemory({ stage: 4, model, onReveal: () => { reveals += 1; } });
      assert.equal(mem.delay, 5000);
      assert.equal(mem.isHidden(), false, 'le modèle est visible au départ');
      assert.equal(mem.button.hidden, true, 'Revoir caché pendant que le modèle est visible');
      assert.equal(timers.length, 1);
      assert.equal(timers[0].ms, 5000);
      runTimers();
      assert.equal(mem.isHidden(), true, 'le modèle disparaît après 5 s');
      assert.equal(mem.button.hidden, false, 'le bouton Revoir apparaît');
      assert.ok(model.classList.contains('model-hidden'));
      assert.equal(model.hidden, true, 'le modèle lui-même est caché, pas seulement noté caché');
      mem.button.click();
      assert.equal(reveals, 1, 'Revoir rappelle onReveal (aide)');
      assert.equal(mem.wasRevealed(), true);
      assert.equal(mem.isHidden(), false);
      assert.equal(model.hidden, false, 'Revoir montre de nouveau le modèle');
      // Revoir replanifie une disparition, sans animation.
      assert.equal(timers.length, 1);
      assert.equal(timers[0].ms, 5000);
      mem.cleanup();
      assert.equal(timers[0].cleared, true, 'cleanup annule la minuterie');

      const model2 = new FakeNode('div');
      const mem5 = q.modelMemory({ stage: 5, model: model2 });
      assert.equal(mem5.delay, 3000);
      mem5.cleanup();
      const model3 = new FakeNode('div');
      const mem6 = q.modelMemory({ stage: 6, model: model3 });
      assert.equal(mem6.delay, 2000);
      mem6.cleanup();
      const model4 = new FakeNode('div');
      const mem1 = q.modelMemory({ stage: 1, model: model4 });
      assert.equal(mem1.delay, 0);
      assert.equal(mem1.isHidden(), false);
      assert.equal(mem1.button.hidden, true);
      mem1.cleanup();
      const modelHidden = new FakeNode('div');
      const memH = q.modelMemory({ stage: 5, model: modelHidden, startHidden: true });
      assert.equal(memH.isHidden(), true);
      assert.equal(memH.button.hidden, false);
      memH.cleanup();
      // « Aucune animation » : le modèle disparaît d'un coup (display: none), et le cadre n'a ni animation ni transition.
      const regles = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8').match(/\.model-(?:hidden|memory)[^{]*\{[^}]*\}/g) || [];
      assert.ok(regles.some((r) => /^\.model-hidden\s*\{\s*display:\s*none/.test(r)), 'style.css cache le modèle');
      assert.ok(regles.every((r) => !/animation|transition/.test(r)), 'aucune animation sur le modèle caché');
    } finally {
      globalThis.setTimeout = realSetTimeout;
      globalThis.clearTimeout = realClearTimeout;
    }
  });

  await check('L Q-03 : aide +2 s étape 4, +4 s étape 5, aucune à l’étape 6, « Pas d’aide » reste 0', () => {
    assert.equal(q.helpDelayBonusMs(1), 0);
    assert.equal(q.helpDelayBonusMs(3), 0);
    assert.equal(q.helpDelayBonusMs(4), 2000);
    assert.equal(q.helpDelayBonusMs(5), 4000);
    assert.equal(q.helpDelayBonusMs(6), 0);
    assert.equal(q.autoHelpAllowed(1), true);
    assert.equal(q.autoHelpAllowed(5), true);
    assert.equal(q.autoHelpAllowed(6), false);
    assert.equal(q.applyStageHelpDelay(5000, 1), 5000);
    assert.equal(q.applyStageHelpDelay(5000, 3), 5000);
    assert.equal(q.applyStageHelpDelay(5000, 4), 7000);
    assert.equal(q.applyStageHelpDelay(5000, 5), 9000);
    assert.equal(q.applyStageHelpDelay(5000, 6), 0);
    assert.equal(q.applyStageHelpDelay(0, 4), 0, 'Pas d’aide reste sans aide');
    assert.equal(q.applyStageHelpDelay(0, 1), 0);
  });

  await check('L Q-18 : lettres proches (b/d/p/q, m/n, e/f, o/q) et casses selon l’étape', () => {
    assert.deepEqual(q.confusableLetters('B').sort(), ['D', 'P', 'Q']);
    assert.deepEqual(q.confusableLetters('d').sort(), ['B', 'P', 'Q']);
    assert.deepEqual(q.confusableLetters('m'), ['N']);
    assert.deepEqual(q.confusableLetters('E'), ['F']);
    assert.deepEqual(q.confusableLetters('o'), ['Q']);
    assert.deepEqual(q.confusableLetters('Z'), []);
    assert.deepEqual(q.letterCasing(1), { model: 'upper', answer: 'upper' });
    assert.deepEqual(q.letterCasing(3), { model: 'upper', answer: 'upper' });
    assert.deepEqual(q.letterCasing(4), { model: 'lower', answer: 'lower' });
    assert.deepEqual(q.letterCasing(5, () => 0.1), { model: 'lower', answer: 'upper' });
    assert.deepEqual(q.letterCasing(6, () => 0.9), { model: 'upper', answer: 'lower' });
    assert.equal(q.applyCase('b', 'upper'), 'B');
    assert.equal(q.applyCase('B', 'lower'), 'b');
  });

  await check('L Q-21 : sons proches (b/p, d/t, f/v, m/n) et sons ajoutés au contenu', () => {
    assert.deepEqual(q.confusableSounds('B'), ['P']);
    assert.deepEqual(q.confusableSounds('p'), ['B']);
    assert.deepEqual(q.confusableSounds('D'), ['T']);
    assert.deepEqual(q.confusableSounds('T'), ['D']);
    assert.deepEqual(q.confusableSounds('F'), ['V']);
    assert.deepEqual(q.confusableSounds('v'), ['F']);
    assert.deepEqual(q.confusableSounds('M'), ['N']);
    assert.deepEqual(q.confusableSounds('N'), ['M']);
    assert.deepEqual(q.confusableSounds('S'), []);
    const ids = content.SOUNDS.map((s) => String(s.id).toLowerCase());
    for (const id of ['b', 'p', 'd', 't', 'f', 'v', 'm', 'n']) {
      assert.ok(ids.includes(id), `son ${id} présent dans SOUNDS`);
    }
  });

  // Générateur déterministe pour tirer 200 sons sans dépendre du hasard du téléphone.
  const prng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const baseSounds = ['a', 'm', 's', 'i', 'r'];

  await check('Q.2 : niveaux 1 et 51, 200 essais tirés restent sur a, m, s, i ou r', () => {
    for (const level of [1, 51]) {
      const stage = engine.levelParams(level).stage;
      assert.ok(stage === 1 || stage === 2, `niveau ${level} : étape 1 ou 2`);
      const rand = prng(level * 7919);
      const seen = new Set();
      for (let i = 0; i < 200; i += 1) {
        const sound = q.soundForStage(rand, stage, content.SOUNDS);
        assert.ok(sound, `niveau ${level}, essai ${i + 1} : un son est tiré`);
        const id = String(sound.id).toLowerCase();
        assert.ok(baseSounds.includes(id), `niveau ${level}, essai ${i + 1} : son ${id} hors des 5 sons d’origine`);
        seen.add(id);
      }
      assert.ok(seen.size >= 2, `niveau ${level} : plusieurs sons d’origine sont tirés`);
    }
  });

  await check('Q.2 : niveau 151 (étape 3), au moins un essai sur 200 tire un son ajouté', () => {
    const level = 151;
    const stage = engine.levelParams(level).stage;
    assert.equal(stage, 3);
    assert.equal(q.soundPoolForStage(stage, content.SOUNDS).length, 12);
    const rand = prng(level * 7919);
    const added = new Set();
    for (let i = 0; i < 200; i += 1) {
      const sound = q.soundForStage(rand, stage, content.SOUNDS);
      const id = String(sound.id).toLowerCase();
      if (!baseSounds.includes(id)) added.add(id);
    }
    assert.ok(added.size >= 1, 'au moins un son ajouté (b, p, d, t, f, v, n) est tiré à l’étape 3');
  });

  await check('Q.2 : aucun son de SOUNDS ne répète la consonne b, p, d ou t dans son say', () => {
    for (const sound of content.SOUNDS) {
      const letter = String(sound.letter || sound.id || '').toUpperCase();
      const say = String(sound.say || '').toLowerCase();
      if (['B', 'P', 'D', 'T'].includes(letter)) {
        assert.ok(!new RegExp(`^${letter.toLowerCase()}+$`).test(say), `son ${sound.id} : say « ${sound.say} » répète la lettre`);
      }
    }
    const byId = new Map(content.SOUNDS.map((s) => [String(s.id).toLowerCase(), s]));
    for (const [id, say] of [['b', 'be'], ['p', 'pe'], ['d', 'de'], ['t', 'te']]) {
      assert.equal(String(byId.get(id).say).toLowerCase(), say, `le son ${id} se dit « ${say} »`);
    }
    for (const [id, say] of [['f', 'fff'], ['v', 'vvv'], ['n', 'nnn']]) {
      assert.equal(String(byId.get(id).say).toLowerCase(), say, `le son ${id} reste tenu « ${say} »`);
    }
  });

  await check('L Q-13 : chaque paire de PAIRS a une famille (80 paires, aucune nouvelle paire)', () => {
    assert.equal(content.PAIRS.length, 80);
    for (const pair of content.PAIRS) {
      assert.equal(typeof pair.fam, 'string');
      // content.js met « quotidien » quand la famille a été oubliée : c'est ce repli qu'il faut refuser.
      assert.ok(pair.fam && pair.fam !== 'quotidien', `paire ${pair.id} sans famille`);
    }
    assert.equal(new Set(content.PAIRS.map((p) => p.id)).size, 80, 'aucun nom de paire en double');
  });

  console.log(`\n${passed} vérifications Lot Q réussies.`);
}

main().catch((err) => {
  console.error('❌ Test Lot Q échoué :', err && err.stack ? err.stack : err);
  process.exit(1);
});
