#!/usr/bin/env node
/**
 * Tests Node du Lot P (v10.86) : des niveaux qui changent vraiment (moteur).
 * 1. Les choix par palier : 2, 3, 4, 5→6, 6→7, 8 images.
 * 2. preparePlayableChoices avec 6 images, et cartes masquées retirées.
 * 3. Règle des 8 essais bornée autour du niveau (±1) et toujours entre 2 et 8.
 * 4. Montée rapide : +10 niveaux, deux fois de suite = palier suivant, aide = +1,
 *    filet de sécurité (3 essais non autonomes sur 5), réglage coupé = +1.
 * 5. Ancien réglage « levels » sans cleanRun chargé sans erreur.
 * 6. Jeux qui suivent le niveau (ex-next, ex-online en ligne seulement).
 * 7. Au changement de niveau, la règle des 8 essais repart du nombre d'images du niveau.
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// ---------- Environnement DOM minimal pour importer widgets.js sous Node ----------
class FakeNode {
  constructor(tag = 'div') {
    this.tagName = String(tag).toUpperCase();
    this.className = '';
    this.style = { setProperty(key, value) { this[key] = String(value); } };
    this.dataset = {};
    this.attributes = new Map();
    this.children = [];
    this.parentElement = null;
    this.textContent = '';
    this.innerHTML = '';
    this.hidden = false;
    this.disabled = false;
    this.onclick = null;
    this.onchange = null;
    const self = this;
    this.classList = {
      _set() { return new Set(String(self.className || '').split(/\s+/).filter(Boolean)); },
      _sync(s) { self.className = Array.from(s).join(' '); },
      add(...cls) { const s = this._set(); cls.filter(Boolean).forEach((c) => s.add(c)); this._sync(s); },
      remove(...cls) { const s = this._set(); cls.forEach((c) => s.delete(c)); this._sync(s); },
      toggle(c, force) { const s = this._set(); const on = force !== undefined ? Boolean(force) : !s.has(c); if (on) s.add(c); else s.delete(c); this._sync(s); return on; },
      contains(c) { return this._set().has(c); },
    };
  }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
    if (k === 'class') this.className = String(v);
  }
  getAttribute(k) { return this.attributes.get(k) ?? null; }
  append(...nodes) {
    for (const n of nodes) {
      if (n === null || n === undefined || n === false) continue;
      const child = n instanceof FakeNode ? n : new FakeNode('#text');
      if (!(n instanceof FakeNode)) child.textContent = String(n);
      child.parentElement = this;
      this.children.push(child);
    }
  }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
    this.parentElement = null;
  }
  matchesSelector(sel) {
    const parts = sel.trim().split('.');
    const tagPart = parts[0];
    const reqClasses = parts.slice(1).filter(Boolean);
    if (tagPart && tagPart.toUpperCase() !== this.tagName) return false;
    return reqClasses.every((c) => this.classList.contains(c));
  }
  querySelectorAll(selector) {
    const groups = selector.split(',').map((s) => s.trim()).filter(Boolean);
    const out = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (child.tagName !== '#TEXT') {
          if (groups.some((g) => child.matchesSelector(g))) out.push(child);
          visit(child);
        }
      }
    };
    visit(this);
    return out;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

let reducedMotionFlag = false;
globalThis.Node = FakeNode;
globalThis.Element = FakeNode;
globalThis.DocumentFragment = class DocumentFragment {};
globalThis.Document = class Document {};
globalThis.CustomEvent = class CustomEvent {
  constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
};
Object.defineProperty(globalThis, 'navigator', {
  value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', onLine: false },
  configurable: true,
  writable: true,
});
globalThis.document = {
  body: new FakeNode('body'),
  documentElement: new FakeNode('html'),
  createElement: (tag) => new FakeNode(tag),
  createTextNode: (txt) => {
    const n = new FakeNode('#text');
    n.textContent = String(txt);
    return n;
  },
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
  querySelector: () => null,
};
globalThis.window = {
  matchMedia: (q) => ({
    matches: q.includes('prefers-reduced-motion') ? reducedMotionFlag : q.includes('max-width: 430px') ? false : false,
  }),
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
};

async function main() {
  const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
  const engine = await load('modules/level-engine.js');
  const widgets = await load('modules/widgets.js');

  let passed = 0;
  const check = async (name, fn) => {
    await fn();
    passed += 1;
    console.log(`✅ ${name}`);
  };

  await check('L P-02 : levelParams donne 2, 3, 4, 5→6, 6→7, 8 images selon le palier', () => {
    assert.equal(engine.levelParams(1).choices, 2);
    assert.equal(engine.levelParams(50).choices, 2);
    assert.equal(engine.levelParams(51).choices, 3);
    assert.equal(engine.levelParams(150).choices, 3);
    assert.equal(engine.levelParams(151).choices, 4);
    assert.equal(engine.levelParams(300).choices, 4);
    assert.equal(engine.levelParams(301).choices, 5);
    assert.equal(engine.levelParams(500).choices, 6);
    assert.equal(engine.levelParams(501).choices, 6);
    assert.equal(engine.levelParams(750).choices, 7);
    assert.equal(engine.levelParams(751).choices, 8);
    assert.equal(engine.levelParams(1000).choices, 8);
    for (let l = 1; l <= 1000; l += 1) {
      const n = engine.levelParams(l).choices;
      assert.ok(n >= 2 && n <= 8, `Niveau ${l} : ${n} choix hors de 2..8`);
    }
  });

  await check('L P-02 : preparePlayableChoices garde 6 images (bonne incluse) et retire 2 cartes masquées', () => {
    const choices = [
      { id: 'a', label: 'A', correct: true },
      { id: 'b', label: 'B', correct: false },
      { id: 'c', label: 'C', correct: false },
      { id: 'd', label: 'D', correct: false },
      { id: 'e', label: 'E', correct: false },
      { id: 'f', label: 'F', correct: false },
    ];
    const all = widgets.preparePlayableChoices(choices, { targetCount: 6 });
    assert.equal(all.length, 6, '6 images doivent être proposées');
    assert.ok(all.some((c) => c.correct), 'la bonne réponse doit rester présente');
    const masked = choices.map((c) => ({ ...c }));
    masked[3].hidden = true;
    masked[4].hidden = true;
    const filtered = widgets.preparePlayableChoices(masked, { targetCount: 6 });
    assert.equal(filtered.length, 4, '2 cartes masquées sur 6 donnent 4 images');
    assert.ok(filtered.some((c) => c.correct), 'la bonne réponse reste présente après masquage');
    assert.ok(!filtered.some((c) => c.id === 'd' || c.id === 'e'), 'aucune carte masquée ne doit revenir');
  });

  await check('L P-02 : la règle des 8 essais reste entre niveau − 1 et niveau + 1, toujours entre 2 et 8', () => {
    const allOne = Array(8).fill(1);
    const allZero = Array(8).fill(0);
    const mixed = [1, 1, 1, 1, 'avec_aide', 'avec_aide', 0, 0];
    for (let levelChoices = 2; levelChoices <= 8; levelChoices += 1) {
      const min = Math.max(2, levelChoices - 1);
      const max = Math.min(8, levelChoices + 1);
      for (const recentScores of [allOne, allZero, mixed, []]) {
        for (let currentChoices = 1; currentChoices <= 8; currentChoices += 1) {
          const got = widgets.computeAdaptiveChoiceCount({ recentScores, currentChoices, fixedChoices: 'auto', levelChoices });
          assert.ok(got >= min && got <= max, `Niveau ${levelChoices}, essais ${JSON.stringify(recentScores)}, départ ${currentChoices} : ${got} hors ${min}..${max}`);
          assert.ok(got >= 2 && got <= 8, `Résultat ${got} hors de 2..8`);
        }
      }
    }
    widgets.setFixedChoiceCount('auto');
    assert.equal(widgets.computeAdaptiveChoiceCount({ recentScores: allOne, currentChoices: 6, fixedChoices: 'auto', levelChoices: 6 }), 7);
    assert.equal(widgets.computeAdaptiveChoiceCount({ recentScores: allZero, currentChoices: 6, fixedChoices: 'auto', levelChoices: 6 }), 5);
    assert.equal(widgets.computeAdaptiveChoiceCount({ recentScores: allZero, currentChoices: 2, fixedChoices: 'auto', levelChoices: 2 }), 2);
    assert.equal(widgets.computeAdaptiveChoiceCount({ recentScores: allOne, currentChoices: 8, fixedChoices: 'auto', levelChoices: 8 }), 8);
    // « Toujours N » reste prioritaire sur le niveau.
    widgets.setFixedChoiceCount(3);
    assert.equal(widgets.computeAdaptiveChoiceCount({ recentScores: allZero, currentChoices: 2, fixedChoices: 3, levelChoices: 6 }), 3);
    assert.equal(widgets.getFixedChoiceCount(), 3);
    widgets.setFixedChoiceCount('auto');
  });

  await check('L P-04 : 5 réussites seules consécutives = +10 niveaux', () => {
    let state = engine.defaultLevelState();
    let outcome = null;
    for (let i = 0; i < 5; i += 1) {
      outcome = engine.applyLevelTrial(state, 'plus', { fastClimb: true });
      state = outcome.state;
    }
    assert.equal(outcome.event, 'levelup');
    assert.equal(outcome.fast, true);
    assert.equal(state.currentLevel, 11, '5 réussites propres au niveau 1 donnent le niveau 11');
    assert.equal(state.starsInLevel, 0);
    assert.equal(state.cleanRun, 0);
    assert.ok(state.safety && state.safety.active, 'le filet de sécurité surveille les 5 premiers essais');
    assert.equal(state.safety.fromLevel, 1);
  });

  await check('L P-04 : deux montées rapides de suite = début du palier suivant (51)', () => {
    let state = engine.defaultLevelState();
    for (let i = 0; i < 5; i += 1) ({ state } = engine.applyLevelTrial(state, 'plus', { fastClimb: true }));
    assert.equal(state.currentLevel, 11);
    let outcome = null;
    for (let i = 0; i < 5; i += 1) {
      outcome = engine.applyLevelTrial(state, 'plus', { fastClimb: true });
      state = outcome.state;
    }
    assert.equal(outcome.event, 'levelup');
    assert.equal(outcome.fast, true);
    assert.equal(state.currentLevel, 51, 'deux montées rapides de suite mènent au début du palier suivant');
    assert.equal(state.fastStreak, 0);
  });

  await check('L P-04 : une aide au milieu des 5 réussites donne +1 seulement', () => {
    let state = engine.defaultLevelState();
    const sequence = ['plus', 'plus', 'prompt', 'plus', 'plus', 'plus'];
    let outcome = null;
    for (const result of sequence) {
      outcome = engine.applyLevelTrial(state, result, { fastClimb: true });
      state = outcome.state;
    }
    assert.equal(outcome.event, 'levelup');
    assert.equal(outcome.fast, false);
    assert.equal(state.currentLevel, 2, 'une aide remet la série propre à zéro : seulement +1');
  });

  await check('L P-04 : 3 essais non autonomes sur les 5 premiers après montée rapide = retour au niveau d’avant', () => {
    let state = engine.defaultLevelState();
    for (let i = 0; i < 5; i += 1) ({ state } = engine.applyLevelTrial(state, 'plus', { fastClimb: true }));
    assert.equal(state.currentLevel, 11);
    let outcome = engine.applyLevelTrial(state, 'minus', { fastClimb: true });
    state = outcome.state;
    assert.notEqual(outcome.event, 'return');
    outcome = engine.applyLevelTrial(state, 'plus', { fastClimb: true });
    state = outcome.state;
    assert.notEqual(outcome.event, 'return');
    outcome = engine.applyLevelTrial(state, 'minus', { fastClimb: true });
    state = outcome.state;
    assert.notEqual(outcome.event, 'return');
    outcome = engine.applyLevelTrial(state, 'prompt', { fastClimb: true });
    state = outcome.state;
    assert.equal(outcome.event, 'return');
    assert.equal(state.currentLevel, 1, 'retour au niveau d’avant la montée rapide');
    assert.equal(state.returnedTo, 1);
    assert.equal(state.maxUnlocked, 11, 'le niveau déjà atteint reste mémorisé');
    assert.equal(state.safety, null);
    assert.equal(state.fastStreak, 0);
  });

  await check('L P-04 : fenêtre de sécurité terminée avec 2 essais non autonomes = pas de retour', () => {
    let state = engine.defaultLevelState();
    for (let i = 0; i < 5; i += 1) ({ state } = engine.applyLevelTrial(state, 'plus', { fastClimb: true }));
    for (const result of ['plus', 'plus', 'prompt', 'prompt', 'plus']) ({ state } = engine.applyLevelTrial(state, result, { fastClimb: true }));
    assert.equal(state.currentLevel, 11);
    assert.equal(state.safety, null);
  });

  await check('L P-04 : réglage « Montée rapide » coupé = +1 niveau', () => {
    let state = engine.defaultLevelState();
    let outcome = null;
    for (let i = 0; i < 5; i += 1) {
      outcome = engine.applyLevelTrial(state, 'plus', { fastClimb: false });
      state = outcome.state;
    }
    assert.equal(outcome.event, 'levelup');
    assert.equal(outcome.fast, false);
    assert.equal(state.currentLevel, 2);
    assert.equal(state.safety, null);
    assert.equal(state.fastStreak, 0);
  });

  await check('L P-04 : ancien réglage levels sans cleanRun chargé sans erreur et complété par défaut', () => {
    const old = { currentLevel: 42, maxUnlocked: 60, starsInLevel: 3, totalCompleted: 7, attempts: 2 };
    const normalized = engine.normalizeLevelState(old);
    assert.equal(normalized.currentLevel, 42);
    assert.equal(normalized.maxUnlocked, 60);
    assert.equal(normalized.starsInLevel, 3);
    assert.equal(normalized.totalCompleted, 7);
    assert.equal(normalized.cleanRun, 0);
    assert.equal(normalized.fastStreak, 0);
    assert.equal(normalized.safety, null);
    assert.equal(normalized.returnedTo, null);
    assert.equal(normalized.attempts, 2, 'les champs inconnus sont conservés');
    const fresh = engine.normalizeLevelState(undefined);
    assert.equal(fresh.currentLevel, 1);
    const after = engine.applyLevelTrial(normalized, 'plus', { fastClimb: true });
    assert.equal(after.state.starsInLevel, 4);
    assert.equal(after.state.currentLevel, 42);
  });

  await check('L P-05 / L Q-04 : jeux qui suivent le niveau (ex-next toujours, jeux du Lot Q partout)', () => {
    assert.equal(engine.followsLevel('B.8', true), true);
    assert.equal(engine.followsLevel('B.8', false), true);
    assert.equal(engine.followsLevel('Q.7', false), true);
    assert.equal(engine.followsLevel('B.4', true), true);
    assert.equal(engine.followsLevel('B.4', false), true, 'L Q-04 : la version hors ligne de B.4 suit le niveau');
    assert.equal(engine.followsLevel('T.3', true), true);
    assert.equal(engine.followsLevel('T.3', false), true, 'L Q-04 : la version hors ligne de T.3 suit le niveau');
    assert.equal(engine.followsLevel('C.1', true), false);
    assert.equal(engine.followsLevel('H.2', false), true, 'L Q-21 : H.2 hors ligne suit le niveau');
    assert.equal(engine.followsLevel('T.1', false), true, 'L Q-21 : T.1 hors ligne suit le niveau');
    assert.equal(engine.followsLevel('A.1', false), false);
    assert.equal(engine.LEVEL_FOLLOW_ONLINE_IDS.length, 15);
    // Lot AL (A10-24) : 24 jeux annonçaient un niveau alors que leur contenu ne change jamais : 63 → 39.
    assert.equal(engine.LEVEL_FOLLOW_NEXT_IDS.length, 39);
    assert.equal(engine.followsLevel('A.4', true), false, 'A.4 : contenu fixe, la barre le dit');
    assert.equal(engine.followsLevel(null, true), false);
  });

  await check('L P-02 : au changement de niveau, la règle des 8 essais repart du nombre d’images du niveau', () => {
    widgets.resetGameStats();
    widgets.setFixedChoiceCount('auto');
    let ctx = { level: 1, choices: 2 };
    widgets.setLevelChoiceProvider(() => ctx);
    try {
      for (let i = 0; i < 8; i += 1) widgets.recordGameTrialScore('lotp-game', { firstTry: true, score: 1 }, { initialChoices: 2, persist: false });
      let stat = widgets.getGameStats('lotp-game');
      assert.equal(stat.currentChoices, 3, 'après 8 réussites au niveau 1 (2 images), la règle monte à 3');
      assert.equal(stat.level, 1);
      ctx = { level: 5, choices: 6 };
      const count = widgets.getGameChoiceCount('lotp-game', { availableCount: 10 });
      assert.equal(count, 6, 'au niveau 5, le départ est le nombre d’images du niveau (6)');
      stat = widgets.getGameStats('lotp-game');
      assert.equal(stat.currentChoices, 6);
      assert.equal(stat.level, 5);
      assert.deepEqual(stat.windowScores, [], 'la fenêtre des 8 essais repart à zéro');
      assert.equal(stat.scores.length, 8, 'l’historique des scores reste conservé');
    } finally {
      widgets.setLevelChoiceProvider(null);
      widgets.setFixedChoiceCount('auto');
      widgets.resetGameStats();
    }
  });

  console.log(`✅ Lot P : ${passed} contrôles Node réussis.`);
}

main().catch((error) => {
  console.error('❌ Échec test-lot-p :', error);
  process.exit(1);
});
