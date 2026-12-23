#!/usr/bin/env node
/**
 * Suite de tests automatisés — Kalimati v10.9 (Lot A : Pépites 1, 2, 3 + 27 et 28 en partie)
 * Exécutable sous Node sans navigateur :
 *  1. Délai d'aide avant l'erreur (3 / 5 / 8 s / off), estompage progressif, notation « avec aide » sans étoile 1er coup.
 *  2. Cartes jouables : exclusion stricte des cartes masquées (card.hidden === true).
 *  3. Nombre de choix réduit si pas assez de cartes (et repli propre si toutes masquées : jamais d'écran vide).
 *  4. Mode calme : playBeep et playClap coupés (0 son), voix conservée, classe calm-mode (fond crème, sans confettis).
 *  5. Règle 65 % / 80 % sur les 8 derniers essais du jeu (bornée 2..8, demi-réussite 0,5 si aidé, blocage parent).
 *  6. Démonstration muette de 2,5 s jouée une seule fois au 1er lancement de chaque jeu, rejouable via « ? », respect de prefers-reduced-motion.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// ---------- Environnement DOM minimal pour tester choiceBoard sous Node sans navigateur ----------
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
      _set() {
        return new Set(String(self.className || '').split(/\s+/).filter(Boolean));
      },
      _sync(s) {
        self.className = Array.from(s).join(' ');
      },
      add(...cls) {
        const s = this._set();
        cls.filter(Boolean).forEach((c) => s.add(c));
        this._sync(s);
      },
      remove(...cls) {
        const s = this._set();
        cls.forEach((c) => s.delete(c));
        this._sync(s);
      },
      toggle(c, force) {
        const s = this._set();
        const shouldHave = force !== undefined ? Boolean(force) : !s.has(c);
        if (shouldHave) s.add(c);
        else s.delete(c);
        this._sync(s);
        return shouldHave;
      },
      contains(c) {
        return this._set().has(c);
      },
    };
  }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
    if (k === 'class') this.className = String(v);
  }
  getAttribute(k) {
    return this.attributes.get(k) ?? null;
  }
  append(...nodes) {
    for (const n of nodes) {
      if (n === null || n === undefined || n === false) continue;
      const child = n instanceof FakeNode ? n : new FakeNode('#text');
      if (!(n instanceof FakeNode)) child.textContent = String(n);
      child.parentElement = this;
      this.children.push(child);
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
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
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

let reducedMotionFlag = false;
globalThis.Node = FakeNode;
// v10.9 (Claude) : util.js protège Element/DocumentFragment/Document.prototype au chargement.
globalThis.Element = FakeNode;
globalThis.DocumentFragment = class DocumentFragment {};
globalThis.Document = class Document {};
globalThis.CustomEvent = class CustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
};
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', onLine: false }, configurable: true, writable: true });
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
    matches: q.includes('prefers-reduced-motion') ? reducedMotionFlag : false,
  }),
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Attend un état, sans durée fixe : sur un ordinateur chargé, une attente courte tombait à côté de la démonstration.
async function attendre(vrai, quoi, max = 3000) {
  const fin = Date.now() + max;
  while (!vrai()) {
    if (Date.now() > fin) assert.fail(`${quoi} : rien au bout de ${max} ms`);
    await sleep(5);
  }
}

async function main() {
  const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
  const media = await load('media.js');
  const widgets = await load('modules/widgets.js');
  const catalog = await load('modules/catalog.js');

  let passed = 0;
  const check = async (name, fn) => {
    await fn();
    passed += 1;
    console.log(`✅ ${name}`);
  };

  // 1. Pépite 1 : Délai d'aide avant l'erreur (3/5/8s/off), estompage progressif, notation « avec aide »
  await check('Pépite 1 : Délai d’aide réglable (3 / 5 / 8 s / pas d’aide) et estompage progressif selon les réussites', () => {
    widgets.setHintDelaySec(5);
    assert.equal(widgets.getHintDelaySec(), 5);
    assert.equal(widgets.computeHintDelayMs({ baseSec: 5, recentScores: [] }), 5000);
    assert.equal(widgets.computeHintDelayMs({ baseSec: 3, recentScores: [] }), 3000);
    assert.equal(widgets.computeHintDelayMs({ baseSec: 8, recentScores: [] }), 8000);
    assert.equal(widgets.computeHintDelayMs({ baseSec: 0, recentScores: [1, 1, 1] }), 0);
    assert.equal(widgets.computeHintDelayMs({ baseSec: 'off', recentScores: [1, 1] }), 0);

    // Estompage : l'aide arrive plus tard quand l'enfant réussit souvent en autonomie
    const delayAfter2 = widgets.computeHintDelayMs({ baseSec: 5, recentScores: [1, 1] });
    const delayAfter6 = widgets.computeHintDelayMs({ baseSec: 5, recentScores: [1, 1, 1, 1, 1, 1] });
    assert.ok(delayAfter2 > 5000, `Attendu > 5000 ms après 2 réussites, reçu ${delayAfter2}`);
    assert.ok(delayAfter6 > delayAfter2, `Attendu délai plus long après 6 réussites (${delayAfter6} > ${delayAfter2})`);
  });

  await check('Pépite 1 : Aide avant l’erreur dans choiceBoard -> réussite notée « avec aide » (firstTry=false, score=0,5)', async () => {
    widgets.resetGameDemos();
    widgets.resetGameStats();
    widgets.markGameDemoSeen('test-hint-game'); // on teste l'aide après la 1re démo
    widgets.setFixedChoiceCount('auto');

    let recordedFirstTry = null;
    let recordedMeta = null;
    const board = widgets.choiceBoard({
      gameId: 'test-hint-game',
      cols: 2,
      choices: [
        { id: 'c1', label: 'Pomme', emoji: '🍎', correct: true },
        { id: 'c2', label: 'Banane', emoji: '🍌', correct: false },
      ],
      onAnswer: (firstTry, _choice, meta) => {
        recordedFirstTry = firstTry;
        recordedMeta = meta;
      },
    });

    // On déclenche l'aide avant l'erreur (sans aucune erreur préalable)
    board.triggerHintNow();
    const btns = board.querySelectorAll('.choice');
    const rightBtn = btns.find((b) => b.classList.contains('choice-hint'));
    assert.ok(rightBtn, 'La bonne carte doit grossir doucement (.choice-hint) quand l’aide se déclenche');
    assert.ok(rightBtn.querySelector('.choice-hand-hint'), 'La petite main 👆 doit apparaître sur la bonne carte');

    // L'enfant touche la bonne carte après l'aide
    rightBtn.onclick();
    assert.equal(recordedFirstTry, false, 'Une réussite avec aide ne doit PAS donner d’étoile premier coup (firstTry=false)');
    assert.equal(recordedMeta.helped, true);
    assert.equal(recordedMeta.erred, false);
    assert.equal(recordedMeta.status, 'avec_aide');
    assert.equal(recordedMeta.score, 0.5, 'Une réussite avec aide doit compter comme demi-réussite (0,5)');
  });

  // 2. Pépite 2 : Cartes jouables sans les cartes masquées
  await check('Pépite 2 : Filtrage strict des cartes masquées (!card.hidden) dans Parler et les jeux', () => {
    const cards = [
      { id: 'c-manger-pomme', fr: 'Pomme', cat: 'manger', hidden: false },
      { id: 'c-manger-cravate', fr: 'Cravate', cat: 'vetements', hidden: true },
      { id: 'c-manger-banane', fr: 'Banane', cat: 'manger', hidden: false },
      { id: 'c-boire-eau', fr: 'Eau', cat: 'boire', hidden: true },
    ];
    const visible = widgets.setPlayableCards(cards);
    assert.equal(visible.length, 2);
    assert.deepEqual(visible.map((c) => c.id), ['c-manger-pomme', 'c-manger-banane']);
    assert.equal(catalog.isConceptHidden({ fr: 'Eau' }), true);
    assert.equal(catalog.isConceptHidden({ fr: 'Pomme' }), false);
  });

  await check('Pépite 2 : seuls les mots relus cliniquement passent en mode enfant (décision Aziz 05/12)', () => {
    const cards = [
      { id: 'w-test-brouillon', fr: 'Marqueur brouillon', cat: 'test', hidden: false, lexicon: { owned: true, status: 'brouillon', relecteurFr: '', relecteurDr: '', dateRevision: '', secondVoice: '' } },
      { id: 'w-test-langue', fr: 'Marqueur langue', cat: 'test', hidden: false, lexicon: { owned: true, status: 'relu-langue', relecteurFr: '', relecteurDr: 'DD', dateRevision: '', secondVoice: '' } },
      { id: 'w-test-clinique', fr: 'Marqueur clinique', cat: 'test', hidden: false, lexicon: { owned: true, status: 'relu-clinique', relecteurFr: 'AA', relecteurDr: 'DD', dateRevision: '2026-12-01', secondVoice: 'BB' } },
    ];
    // Même avec « Afficher les contenus non relus », un mot non relu cliniquement reste caché.
    assert.deepEqual(widgets.setPlayableCards(cards, { onlyReviewed: true }).map((card) => card.id), ['w-test-clinique']);
    assert.deepEqual(widgets.setPlayableCards(cards).map((card) => card.id), ['w-test-clinique']);
    // Lot AL (A06-02) : la carte reste cachée, mais son mot ne disparaît plus des jeux (230 des 304 mots illustrés partaient).
    assert.equal(widgets.isChoiceHidden({ id: 'w-test-brouillon', fr: 'Marqueur brouillon' }), true);
    assert.equal(catalog.isConceptHidden({ fr: 'Marqueur brouillon' }), false);
    assert.equal(catalog.isConceptHidden({ fr: 'Marqueur langue' }), false);
    assert.equal(widgets.isChoiceHidden({ label: 'Marqueur brouillon' }), false);
    assert.deepEqual(widgets.setPlayableCards(cards, { parent: true, onlyReviewed: true }).map((card) => card.id), ['w-test-brouillon', 'w-test-langue', 'w-test-clinique']);
    widgets.setPlayableCards([]);
  });

  // 3. Pépite 2 : Nombre de choix réduit si pas assez de cartes, jamais d'écran vide
  await check('Pépite 2 : Nombre de choix réduit automatiquement si pas assez de cartes, jamais d’écran vide', () => {
    widgets.setPlayableCards([]);
    widgets.setFixedChoiceCount(4); // même si 4 choix sont demandés

    // Cas A : seulement 2 cartes non masquées sur 4
    const twoPlayable = widgets.preparePlayableChoices([
      { id: 'a', label: 'A', correct: true, hidden: false },
      { id: 'b', label: 'B', correct: false, hidden: false },
      { id: 'c', label: 'C', correct: false, hidden: true },
      { id: 'd', label: 'D', correct: false, hidden: true },
    ], { targetCount: 4 });
    assert.equal(twoPlayable.length, 2, 'Doit réduire à 2 choix quand seules 2 cartes sont non masquées');

    // Cas B : toutes les cartes d'une catégorie sont masquées -> jamais d'écran vide (repli 1 choix)
    const allHidden = widgets.preparePlayableChoices([
      { id: 'a', label: 'A', correct: true, hidden: true },
      { id: 'b', label: 'B', correct: false, hidden: true },
    ], { targetCount: 3 });
    assert.ok(allHidden.length >= 1, 'Ne doit jamais produire un écran vide même si toutes les cartes sont masquées');
    assert.equal(allHidden[0].correct, true);
    widgets.setFixedChoiceCount('auto');
  });

  // 4. Pépite 3 : Mode calme muet (coupe playBeep/playClap, garde la voix, fond crème, sans confettis)
  await check('Pépite 3 : Mode calme coupe playBeep et playClap, applique body.calm-mode et garde la voix', () => {
    widgets.setCalmMode(false);
    media.resetSoundPlayedCount();
    media.playBeep();
    media.playClap();
    assert.equal(media.getSoundPlayedCount(), 4, 'Hors mode calme, playBeep (1) + playClap (3) jouent 4 notes');

    widgets.setCalmMode(true);
    assert.equal(widgets.isCalmMode(), true);
    assert.equal(globalThis.document.body.classList.contains('calm-mode'), true);
    media.resetSoundPlayedCount();
    const beepRes = media.playBeep();
    const clapRes = media.playClap();
    assert.equal(beepRes, false);
    assert.equal(clapRes, false);
    assert.equal(media.getSoundPlayedCount(), 0, 'En mode calme, aucun petit son ne doit être joué');
    // La voix ne dépend pas du mode calme, et la feuille de style pose le fond et retire les confettis.
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'speech.js'), 'utf8'), /calmMode|calm-mode|isCalm/i, 'la voix ne doit jamais être coupée par le mode calme');
    const style = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
    assert.match(style, /body\.calm-mode \{ background: var\(--cream/, 'fond crème en mode calme');
    assert.match(style, /body\.calm-mode \.auto-next-confetti \{ display: none; \}/, 'pas de confettis en mode calme');
    widgets.setCalmMode(false);
  });

  // 5. Pépite 27 : Règle 65 % / 80 % sur les 8 derniers essais (2..8 choix, demi-réussite 0,5, verrouillage parent)
  // Lot P (v10.86) : le plafond général passe de 4 à 8 choix ; autour d'un niveau, la règle reste bornée à ±1.
  await check('Pépite 27 : Adaptation du nombre de choix (2..8) selon la moyenne 65 % / 80 % des 8 derniers essais et demi-réussite (0,5)', () => {
    widgets.resetGameStats();
    widgets.setFixedChoiceCount('auto');

    // > 80 % sur 8 essais (7 réussites autonomes = 87,5 %) : +1 choix (2 -> 3)
    assert.equal(
      widgets.computeAdaptiveChoiceCount({
        currentChoices: 2,
        recentScores: [1, 1, 1, 1, 1, 1, 1, 0],
        fixedChoices: 'auto',
      }),
      3,
    );

    // 6 réussites autonomes + 2 réussites « avec aide » (0,5) = 7 / 8 = 87,5 % (> 80 %) : +1 choix (3 -> 4)
    assert.equal(
      widgets.computeAdaptiveChoiceCount({
        currentChoices: 3,
        recentScores: [1, 1, 1, 1, 1, 1, 'avec_aide', 'avec_aide'],
        fixedChoices: 'auto',
      }),
      4,
    );

    // Lot P (v10.86) : sans niveau, le plafond général est 8 ; à 100 % sur 8 essais, 4 -> 5.
    // Avant le Lot P, cette attente était 4 (plafond général à 4 choix).
    assert.equal(
      widgets.computeAdaptiveChoiceCount({
        currentChoices: 4,
        recentScores: [1, 1, 1, 1, 1, 1, 1, 1],
        fixedChoices: 'auto',
      }),
      5,
    );

    // Entre 65 % et 80 % (6 / 8 = 75 %) : nombre de choix stable (reste à 3)
    assert.equal(
      widgets.computeAdaptiveChoiceCount({
        currentChoices: 3,
        recentScores: [1, 1, 1, 1, 1, 1, 0, 0],
        fixedChoices: 'auto',
      }),
      3,
    );

    // < 65 % (8 réussites « avec aide » = 8 * 0,5 / 8 = 50 % < 65 %) : -1 choix (3 -> 2)
    assert.equal(
      widgets.computeAdaptiveChoiceCount({
        currentChoices: 3,
        recentScores: Array(8).fill({ helped: true, erred: false }),
        fixedChoices: 'auto',
      }),
      2,
    );

    // Plancher à 2 choix minimum même à 0 %
    assert.equal(
      widgets.computeAdaptiveChoiceCount({
        currentChoices: 2,
        recentScores: [0, 0, 0, 0, 0, 0, 0, 0],
        fixedChoices: 'auto',
      }),
      2,
    );

    // Verrouillage par le parent (bloque à 2, 3 ou 4)
    widgets.setFixedChoiceCount(3);
    assert.equal(
      widgets.computeAdaptiveChoiceCount({
        currentChoices: 2,
        recentScores: [0, 0, 0, 0, 0, 0, 0, 0],
      }),
      3,
    );
    widgets.setFixedChoiceCount('auto');
  });

  // 6. Pépite 28 : Démo muette de 2,5 s jouée une seule fois par jeu + bouton '?' + prefers-reduced-motion
  await check('Pépite 28 : Démonstration muette de 2,5 s jouée une seule fois au 1er lancement, rejouable via « ? » et fixe avec prefers-reduced-motion', async () => {
    widgets.resetGameDemos();
    widgets.resetGameStats();
    widgets.setReducedMotionForTest(false);
    assert.equal(widgets.DEMO_DURATION_MS, 2500, 'la démonstration dure 2,5 s dans l’application (raccourcie ici)');
    media.resetSoundPlayedCount();

    const makeChoices = () => [
      { id: 'c1', label: 'Chat', emoji: '🐱', correct: true },
      { id: 'c2', label: 'Chien', emoji: '🐶', correct: false },
    ];

    assert.equal(widgets.hasSeenGameDemo('game-demo-1'), false);
    const board1 = widgets.choiceBoard({
      gameId: 'game-demo-1',
      choices: makeChoices(),
      demoDurationMs: 400,
      demoDelayMs: 40,
    });
    // Lot AL (A11-50) : depuis que la démo attend 3 s, elle est « vue » quand la main se montre. Avant, un enfant qui touchait
    // tout de suite ou quittait le jeu ne la voyait jamais.
    assert.equal(widgets.hasSeenGameDemo('game-demo-1'), false, 'La démo n’est pas « vue » avant d’être montrée');
    // Lot AD : la démo attend que l'enfant ait eu le temps d'essayer (3 s par défaut, 40 ms ici).
    assert.equal(board1.querySelector('.choice-demo'), null, 'La démo ne montre pas la réponse dès l’ouverture');
    await attendre(() => board1.querySelector('.choice-demo'), 'Démonstration au 1er lancement');

    const demoCard1 = board1.querySelector('.choice-demo');
    assert.ok(demoCard1, 'Au 1er lancement, la bonne carte doit afficher la démonstration muette (.choice-demo)');
    assert.equal(widgets.hasSeenGameDemo('game-demo-1'), true, 'Le jeu est marqué comme ayant vu la démo dès qu’elle se montre');
    const hand1 = demoCard1.querySelector('.choice-hand-hint.demo-hand');
    assert.ok(hand1, 'La petite main 👆 de démonstration doit être présente au 1er lancement');
    assert.ok(hand1.classList.contains('choice-hand-moving'), 'Sans réduction des animations, la main bouge doucement');

    await attendre(() => !board1.querySelector('.choice-demo'), 'Fin de la démonstration muette');
    assert.equal(board1.querySelector('.choice-hand-hint'), null, 'La petite main s’efface avec la démonstration');
    assert.equal(media.getSoundPlayedCount(), 0, 'La démonstration est muette');

    // 2e lancement du même jeu : la démo ne doit PAS se rejouer toute seule
    const board2 = widgets.choiceBoard({
      gameId: 'game-demo-1',
      choices: makeChoices(),
      demoDurationMs: 2000,
      demoDelayMs: 10, // sans ce délai court, la démo n'aurait commencé qu'après 3 s : le contrôle passait toujours
    });
    await sleep(80);
    assert.equal(board2.querySelector('.choice-demo'), null, 'La démo ne doit être jouée automatiquement qu’une seule fois par jeu');

    // Lot AL (T02-07) : l'adulte a choisi « Pas d'aide » → la main ne vient pas non plus au premier lancement ; « ? » reste possible.
    const boardSansAide = widgets.choiceBoard({ gameId: 'game-demo-sans-aide', choices: makeChoices(), demoDurationMs: 400, demoDelayMs: 10, hintDelaySec: 0 });
    await sleep(80);
    assert.equal(boardSansAide.querySelector('.choice-demo'), null, '« Pas d’aide » : aucune démonstration au premier lancement');
    assert.equal(widgets.hasSeenGameDemo('game-demo-sans-aide'), false, '« Pas d’aide » : la démonstration n’est pas comptée comme vue');

    // Le bouton « ? » (mode parent) rejoue la démo à la demande, et respecte prefers-reduced-motion (image fixe)
    widgets.setReducedMotionForTest(true);
    const replayBtn = board2.querySelector('.choice-demo-btn');
    assert.ok(replayBtn, 'Le bouton parent « ? » doit exister pour rejouer la démo');
    assert.ok(replayBtn.getAttribute('aria-label'), 'Le bouton « ? » doit avoir un aria-label explicite');
    replayBtn.onclick();

    const demoCard2 = board2.querySelector('.choice-demo');
    assert.ok(demoCard2, 'Le bouton « ? » doit relancer la démonstration muette');
    const hand2 = demoCard2.querySelector('.choice-hand-hint.demo-hand');
    assert.ok(hand2.classList.contains('choice-hand-static'), 'Avec prefers-reduced-motion, la main doit être une image fixe (.choice-hand-static)');

    widgets.setReducedMotionForTest(null);
    widgets.stopAllChoiceTimers();
  });

  // 7. Vérification statique des interdits absolus (aucun chiffre non vérifié 75 % / CNRS / 87 % / 2,3 fois ; les couleurs : audit-zero-red.mjs)
  await check('Conformité stricte : aucun chiffre interdit (« 75 % », « CNRS », « 87 % », « 2,3 fois ») dans les fichiers livrés, ni croix rouge ni buzzer dans les jeux', () => {
    // Les commentaires sont retirés : media.js y écrit « jamais de buzzer ».
    const code = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/(^|\s)\/\/.*$/gm, '');
    for (const rel of ['media.js', 'modules/widgets.js']) assert.doesNotMatch(code(rel), /❌|✖|❎|buzzer/i, `${rel} : jamais de signe ni de son d’échec`);
    // Tous les fichiers livrés : la règle vaut pour chaque écran, et les textes ont changé de fichier depuis le Lot A.
    const liste = (dossier, fin) => fs.readdirSync(path.join(ROOT, dossier)).filter((nom) => fin.test(nom)).map((nom) => path.join(dossier, nom));
    const filesToCheck = [...liste('.', /\.(?:js|css|html)$/), ...liste('modules', /\.js$/), ...liste('css', /\.css$/), ...liste('decouvrir', /\.(?:html|css)$/)];
    assert.ok(filesToCheck.length > 100 && filesToCheck.includes(path.join('modules', 'widgets.js')), 'les fichiers livrés doivent être retrouvés');
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const isCss = rel.endsWith(".css");
      const pattern = isCss ? /\bCNRS\b|87\s*%|2[.,]3\s*fois|1\s*sur\s*68/i : /75\s*%|\bCNRS\b|87\s*%|2[.,]3\s*fois|1\s*sur\s*68/i;
      assert.equal(pattern.test(content), false, `Chiffre non vérifié interdit trouvé dans ${rel}`);
    }
  });

  console.log(`\n🎉 Tous les tests du Lot A (v10.9) ont réussi (${passed}/${passed}).`);
}

main().catch((err) => {
  console.error('❌ Échec test-lot-a :', err);
  process.exit(1);
});
