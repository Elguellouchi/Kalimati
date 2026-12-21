// ex-next.js — Prochains niveaux ABLLS-R : un jeu par objectif, même moteur et même notation que le PEI.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : ex-hygiene.js, util.js, speech.js, media.js, aba.js, widgets.js, timer.js, ex-visual.js…
// API exportée : NEXT_EXERCISES.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
import { hygieneHubScreen } from './ex-hygiene.js';
// Prochains niveaux ABLLS-R (62 objectifs, A.4 → Z.4) : un jeu par objectif, même moteur et même notation que le PEI.
// Trois types de jeu : choisir (choiceGame), mettre dans l'ordre (orderGame), activité guidée notée par l'adulte (coachGame).
// Les images viennent du catalogue (pictogrammes / photos en ligne, dessins hors ligne) : aucun appel réseau n'est obligatoire.
import { h, btn, escapeHtml, svgNode } from './util.js';
import { speak, sayWordIn, recognizeSpeech, canRecognizeSpeech, SPEECH_CLOUD_NOTE } from '../speech.js';
import { playClap } from '../media.js';
import { recordTrial, ratingPanel, firstName, sisterName, people } from './aba.js';
import { rateFromOutcome, outcomeFromErrors } from './auto-rating.js';
import { choiceBoard, sequenceBoard, tokenBoard, praise, bigCard, autoNext } from './widgets.js';
import { visualTimer, hourglass } from './timer.js';
import { trialLoop, buildPuzzle } from './ex-visual.js';
import { workshop, SHAPES, LOWER_LETTERS } from './ex-writing.js';
import { levelOf, levelParams, nextTrialRandom, rPick, rSample, rShuffle, rInt } from './levels.js';
import { effectiveChoices } from './level-engine.js';
import { CATALOG, GROUPS, conceptsForLevel, slug } from './catalog.js';
import { conceptVisual, emojiSvg, prefetch } from './online-bank.js';
import { EMOTIONS, renderVisual } from './visuals.js';
import { VERBS, SITUATIONS, SEQUENCES, GESTURE_SEQUENCE } from './content.js';
import { exTx, exInstruction, exPraise } from './ex-i18n.js';
import { getActiveLang } from './section-i18n.js';
import { getTrialState, pickTarget } from './choice-trial.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// ---------- Outils communs ----------
const P = (goalId) => {
  const l = levelOf(goalId).currentLevel;
  const base = levelParams(l);
  return { ...base, choices: effectiveChoices(l, base.choices) };
};
const pool = (goalId, filter) => conceptsForLevel(P(goalId).catalogShare, filter);
// choicesN : nombre de choix du niveau, borné par min/max (max 8 par défaut).
// choicesWant : images à fournir au plateau, nombre du niveau + 1 de marge (plafonné à 8) pour la règle des 8 essais.
const choicesN = (goalId, min = 2, max = 8) => Math.max(min, Math.min(max, P(goalId).choices));
const choicesWant = (goalId) => Math.min(8, P(goalId).choices + 1);
const emojiTile = (emoji, variant = 0) => { const s = h('span', { class: 'visual concept-visual' }); s.append(svgNode(emojiSvg(emoji, variant))); return s; };
const pic = (c, style = 'picto') => conceptVisual(c, { style });
const say = (text) => setTimeout(() => speak(text), 300);
const askLine = (text) => h('p', { class: 'ask' }, text, btn('🔊', () => speak(text), 'ghost tiny'));
const nextBtn = (next) => autoNext(next); // v10.43 : passage automatique
const retryBtn = (next) => btn('➜ ' + exTx('Essai suivant', getActiveLang()), next, 'primary'); // après une erreur, l'adulte aide puis continue
const items = (n, emoji) => h('div', { class: 'object-group' }, Array.from({ length: n }, () => h('span', {}, emoji)));
// Lot S (L S-06) : lit la cible décidée par le moteur (pickTarget) ; repli sur l'ancien tirage, jamais « _ ».
function engineTarget(goalId, ids, rand, fallback) {
  try {
    const res = pickTarget(goalId, ids, rand);
    const raw = res && typeof res === 'object' ? res.targetId : res;
    const id = raw !== null && raw !== undefined ? String(raw).trim() : '';
    const kind = res && typeof res === 'object' && res.kind ? String(res.kind) : 'target';
    if (id && id !== '_' && ids.includes(id)) return { id, kind, picked: true };
  } catch (e) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_cible_moteur_illisible', { module: 'modules/ex-next.js', sev: 'warn' });
  }
  const fb = typeof fallback === 'function' ? fallback() : fallback;
  const fid = fb !== null && fb !== undefined ? String(fb).trim() : '';
  return { id: fid && fid !== '_' ? fid : null, kind: 'target', picked: false };
}
// Lot S (L S-13) : tour déterministe pour les consignes et félicitations traduites.
const turnFor = (goalId) => { try { return Math.max(0, Math.round(Number(getTrialState(goalId).trialCount) || 0)); } catch (e) { return 0; } };
// Cible du moteur puis liste [cible, ...autres] de taille want, prête pour le plateau.
const pickSet = (pick, rand, list, idOf, want, fallback) => {
  const ids = list.map(idOf);
  const pk = pick(ids, fallback || (() => idOf(rPick(rand, list))));
  const target = list.find((x) => idOf(x) === pk.id) || rPick(rand, list);
  return { target, set: [target, ...rSample(rand, list.filter((x) => x !== target), Math.max(0, want - 1))], kind: pk.kind };
};
// Choisir la bonne image. make(rand, p) → { ask, top?, choices: [{ correct, render | emoji | label }], item, cols? }
function choiceGame(goalId, make) {
  return () => trialLoop((next) => {
    const p = P(goalId);
    const rand = nextTrialRandom(goalId);
    const pick = (ids, fallback) => engineTarget(goalId, ids.map(String), rand, fallback);
    const t = make(rand, p, pick);
    const lang = getActiveLang();
    const turn = turnFor(goalId);
    const ask = t.ask ? exInstruction(t.ask, lang, { stage: p.stage, turn }) : '';
    const praiseTxt = exPraise(t.praise || 'Bravo !', lang, { stage: p.stage, turn });
    const target = t.target !== undefined && t.target !== null ? String(t.target)
      : (t.item !== undefined && t.item !== null ? String(t.item) : null);
    const correctChoice = (t.choices || []).find((c) => c && c.correct) || null; // L S-09 : mot cible après le bravo (jeu ou bon choix).
    const choices = (t.choices || []).map((c) => (c && c.correct && c.targetId === undefined && target ? { ...c, targetId: target } : c));
    if (ask) say(ask);
    const after = h('div', { class: 'row center' });
    return h('div', { class: 'stack' }, ask ? askLine(ask) : null, t.top || null,
      h('div', { class: t.wrap || '' }, choiceBoard({ gameId: goalId, targetId: target, targetWord: t.word || (correctChoice && (correctChoice.word || correctChoice.label || correctChoice.fr || correctChoice.spoken)) || null, choices, cols: t.cols || Math.min(4, t.choices.length), praise: praiseTxt, onAnswer: (first, choice, outcome) => {
        rateFromOutcome(goalId, outcome, { item: t.item, meta: { level: p.level, stage: p.stage, ...(target ? { target } : {}), ...(t.form ? { form: t.form } : {}) } });
        after.replaceChildren(nextBtn(next));
      } })), after);
  });
}

// Toucher les images dans le bon ordre. make → { ask, steps: [{ render | emoji, label }], item }
function orderGame(goalId, make) {
  return () => trialLoop((next) => {
    const p = P(goalId);
    const rand = nextTrialRandom(goalId);
    const t = make(rand, p);
    let index = 0;
    let errors = 0;
    const after = h('div', { class: 'row center' });
    const slots = h('div', { class: 'order-slots' }, t.steps.map((_, i) => h('span', { class: 'order-slot' }, String(i + 1))));
    const lang = getActiveLang();
    const ask = t.ask ? exInstruction(t.ask, lang, { stage: p.stage, turn: turnFor(goalId) }) : '';
    if (ask) say(ask);
    const buttons = rShuffle(rand, t.steps.map((s, i) => ({ s, i }))).map(({ s, i }) => {
      const el = h('button', { type: 'button', class: 'choice' }, s.render ? s.render() : emojiTile(s.emoji, s.variant || 0), s.label ? h('span', { class: 'label' }, s.label) : null);
      el.onclick = () => {
        if (el.classList.contains('right')) return;
        if (i !== index) { errors += 1; el.classList.add('wiggle-soft'); setTimeout(() => el.classList.remove('wiggle-soft'), 400); return; }
        el.classList.add('right');
        slots.children[index].classList.add('on');
        index += 1;
        if (s.label) sayWordIn(s.label, getActiveLang()); // Lot AD
        if (index === t.steps.length) {
          playClap();
          rateFromOutcome(goalId, outcomeFromErrors(errors), { item: t.item, meta: { level: p.level, game: 'ordre', ...(t.item !== undefined && t.item !== null ? { target: String(t.item) } : {}) } });
          after.replaceChildren(praise(exPraise('Bravo !', getActiveLang(), { stage: p.stage, turn: turnFor(goalId) })), nextBtn(next));
        }
      };
      return el;
    });
    return h('div', { class: 'stack' }, ask ? askLine(ask) : null, slots,
      h('div', { class: 'choices', style: { '--cols': Math.min(4, t.steps.length) } }, buttons), after);
  });
}

// Activité réelle guidée : un support visuel varié selon le niveau, et l'adulte note.
function coachGame(goalId, make) {
  return () => {
    const stage = h('div', { class: 'stack' });
    const draw = () => {
      const p = P(goalId);
      const t = make(nextTrialRandom(goalId), p);
      const lang = getActiveLang();
      const ask = t.ask ? exInstruction(t.ask, lang, { stage: p.stage, turn: turnFor(goalId) }) : '';
      if (ask) say(ask);
      stage.replaceChildren(ask ? askLine(ask) : null, ...[].concat(t.body || []),
        t.expected ? h('details', {}, h('summary', {}, exTx('Réponse attendue (pour l’adulte)', getActiveLang())), h('p', { class: 'adult-text' }, t.expected)) : null,
        ratingPanel(goalId, { item: t.item, meta: { level: p.level }, labels: t.labels || {}, onRated: () => setTimeout(draw, 400) }),
        btn(exTx('🔀 Autre exemple', getActiveLang()), draw, 'ghost tiny'));
    };
    draw();
    return stage;
  };
}

// Montrer une séquence de cartes qui s'éclairent l'une après l'autre (gestes, mots).
function showSequence(cards, rate = 0.85) {
  const row = h('div', { class: 'gesture-strip' }, cards.map(([emoji, text], i) => h('div', { class: 'gesture' }, h('span', { class: 'step-num' }, String(i + 1)), emojiTile(emoji), h('span', { class: 'label' }, text))));
  const play = async () => {
    const cells = [...row.children];
    for (let i = 0; i < cells.length; i += 1) {
      cells.forEach((c) => c.classList.remove('lit'));
      cells[i].classList.add('lit');
      await speak(cards[i][1], { rate });
    }
    cells.forEach((c) => c.classList.remove('lit'));
  };
  return [row, btn('▶ Montrer', play, 'primary')];
}

// ---------- A : coopération ----------
const a4 = () => {
  let saved = false;
  const out = h('p', { class: 'note' });
  const finish = (ok) => {
    if (saved) return 'Déjà enregistré.';
    saved = true;
    timer.stop();
    recordTrial('A.4', ok ? 'plus' : 'minus', { meta: { minutes: Math.round(timer.elapsed() / 6) / 10, valid: ok } });
    return ok ? 'Séance valide enregistrée ✅' : 'Séance enregistrée.';
  };
  const timer = visualTimer({ minutes: 3, choices: [3, 4, 5], onEnd: () => { out.textContent = finish(true); } });
  return h('div', { class: 'stack' }, h('p', { class: 'note' }, 'L’adulte s’éloigne. L’enfant travaille seule jusqu’à la fin du sablier.'), timer.element,
    h('div', { class: 'row center' }, btn('✅ Restée autonome', () => { out.textContent = finish(true); }, 'rate-plus'), btn('🌱 A eu besoin de l’adulte', () => { out.textContent = finish(false); }, 'rate-minus')), out);
};

const a5 = coachGame('A.5', (rand, p) => {
  const count = Math.min(10, 5 + Math.floor(p.level / 150));
  return { item: `${count}-jetons`, ask: `On gagne ${count} étoiles, puis la récompense !`, body: [tokenBoard({ count }).element], labels: { plus: 'A attendu sa récompense ✅' } };
});

const ACTIVITY_CARDS = [['🧸', 'Jeu'], ['🪑', 'Table'], ['🧩', 'Puzzle'], ['🖍️', 'Dessin'], ['📖', 'Livre'], ['🍽️', 'Repas'], ['🛁', 'Bain'], ['🌳', 'Dehors']];
const a6 = coachGame('A.6', (rand) => {
  const [first, then, other] = rSample(rand, ACTIVITY_CARDS, 3);
  const board = h('div', { class: 'first-then' });
  const draw = (a, b) => board.replaceChildren(h('div', { class: 'ft-cell' }, h('span', { class: 'ft-title' }, 'D’abord'), bigCard(a[0], a[1])), h('div', { class: 'ft-arrow' }, '➜'), h('div', { class: 'ft-cell' }, h('span', { class: 'ft-title' }, 'Ensuite'), bigCard(b[0], b[1])));
  draw(first, then);
  const change = btn('🔄 Changement !', () => { draw(first, other); speak(`Changement : ensuite, ${other[1]}`); }, 'ghost');
  return { item: `${first[1]}>${other[1]}`, body: [board, change], labels: { plus: 'A accepté le changement ✅', minus: 'Opposition 🌱' } };
});

const a7 = coachGame('A.7', () => ({ item: 'apres-erreur', body: [bigCard('🙂', 'On se trompe, ce n’est pas grave. On recommence !')],
  expected: 'Après une erreur, l’enfant continue la tâche sans cri ni refus.', labels: { plus: 'A continué calmement ✅' } }));

// ---------- B : performance visuelle ----------
const sizedEmoji = (emoji, scale) => { const s = h('span', { class: 'visual concept-visual' }); s.append(svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><text x="100" y="108" font-size="${Math.round(160 * scale)}" text-anchor="middle" dominant-baseline="middle">${escapeHtml(emoji)}</text></svg>`)); return s; };
const b7 = orderGame('B.7', (rand, p) => {
  const n = Math.min(5, 3 + Math.floor(p.level / 300));
  const c = rPick(rand, pool('B.7'));
  return { ask: 'Du plus petit au plus grand', item: c.id, steps: Array.from({ length: n }, (_, i) => ({ render: () => sizedEmoji(c.emoji, 0.3 + (0.7 * i) / (n - 1)) })) };
});

const b8 = choiceGame('B.8', (rand, p, pick) => {
  const patterns = p.level <= 150 ? ['ABAB'] : (p.level <= 500 ? ['ABAB', 'AABB'] : ['ABAB', 'AABB', 'ABC', 'ABBA']);
  const pattern = rPick(rand, patterns);
  const poolB8 = pool('B.8');
  // L S-06 : le symbole manquant vient du moteur ; on construit la suite autour de lui.
  const len = pattern === 'ABC' ? 8 : 7;
  const slotIdx = pattern.charCodeAt((len - 1) % pattern.length) - 65;
  const missing = pickSet(pick, rand, poolB8, (c) => c.id, 1).target;
  const othersPool = poolB8.filter((c) => c !== missing);
  const symbols = [null, null, null];
  symbols[slotIdx] = missing;
  const fill = rShuffle(rand, othersPool);
  [0, 1, 2].filter((i) => i !== slotIdx).forEach((i, k) => { symbols[i] = fill[k] || missing; });
  // Si le vivier est minuscule, on réutilise le symbole disponible plutôt que de laisser un trou.
  const unit = [...pattern].map((ch) => symbols[ch.charCodeAt(0) - 65] || symbols[0]);
  const line = [...unit, ...unit, ...unit].slice(0, len);
  const want = choicesWant('B.8');
  const extraNeed = Math.max(0, want - 1 - (symbols.length - 1));
  const others = symbols.filter((s) => s !== missing)
    .concat(rSample(rand, poolB8.filter((c) => !symbols.includes(c)), extraNeed))
    .slice(0, want - 1);
  return { ask: 'Qu’est-ce qui vient après ?', item: missing.id, word: missing.fr,
    top: h('div', { class: 'pattern-row' }, line.slice(0, -1).map((c) => emojiTile(c.emoji)), h('span', { class: 'mystery' }, '❓')),
    choices: [missing, ...others].map((c) => ({ correct: c === missing, render: () => emojiTile(c.emoji) })) };
});

const b9 = () => trialLoop((next) => {
  const p = P('B.9');
  const rand = nextTrialRandom('B.9');
  const k = Math.min(3, 1 + Math.floor(p.level / 250));
  // Jeu de mémoire (pas choiceBoard) : le nombre d'images du plateau reste borné à 6 comme avant.
  const all = rSample(rand, pool('B.9'), k + Math.max(2, choicesN('B.9', 2, 6) - 1));
  const shown = all.slice(0, k);
  const stage = h('div', { class: 'stack' });
  const glass = hourglass(3, () => {
    let found = 0; let errors = 0;
    const after = h('div', { class: 'row center' });
    stage.replaceChildren(askLine(k > 1 ? (getActiveLang() === 'fr' ? `Retrouve les ${k} images` : exTx('Retrouve les images', getActiveLang())) : exTx('Retrouve l’image', getActiveLang())),
      h('div', { class: 'choices', style: { '--cols': 3 } }, rShuffle(rand, all).map((c) => h('button', { type: 'button', class: 'choice', onclick: (e) => {
        if (e.currentTarget.classList.contains('right') || found === k) return;
        if (!shown.includes(c)) { errors += 1; e.currentTarget.classList.add('faded'); return; }
        e.currentTarget.classList.add('right'); found += 1;
        if (found === k) { playClap(); rateFromOutcome('B.9', outcomeFromErrors(errors), { item: `${k}`, meta: { level: p.level, game: 'memoire' } }); after.replaceChildren(nextBtn(next)); }
      } }, emojiTile(c.emoji)))), after);
  });
  stage.append(askLine(exTx('Regarde bien…', getActiveLang())), h('div', { class: 'pattern-row' }, shown.map((c) => emojiTile(c.emoji))), glass.element);
  setTimeout(() => glass.run(), 50);
  return stage;
});

const b10 = choiceGame('B.10', (rand, p, pick) => {
  const groups = GROUPS.filter((g) => g.items.length >= 5);
  const [g1, g2] = rSample(rand, groups, 2);
  const same = rSample(rand, g1.items, choicesWant('B.10') - 1);
  const outside = g2.items.filter((c) => !g1.items.includes(c));
  const oddPool = outside.length ? outside : CATALOG.filter((c) => !g1.items.includes(c));
  // L S-06 : le moteur choisit l'intrus (clé « groupe/intrus » comme item enregistré).
  const pickedOdd = pick(oddPool.map((c) => `${g1.id}/${c.id}`), () => `${g1.id}/${rPick(rand, oddPool).id}`);
  const odd = oddPool.find((c) => `${g1.id}/${c.id}` === pickedOdd.id) || rPick(rand, oddPool);
  return { ask: 'Trouve l’intrus', item: `${g1.id}/${odd.id}`, word: odd.fr,
    choices: [odd, ...same].map((c) => ({ correct: c === odd, render: () => pic(c) })) };
});

const NATURAL = [[['🥚', 'œuf'], ['🐣', 'poussin'], ['🐔', 'poule']], [['🌱', 'graine'], ['🌿', 'pousse'], ['🌻', 'fleur']], [['🥣', 'préparer'], ['🍰', 'gâteau'], ['😋', 'manger']], [['😴', 'dormir'], ['⏰', 'réveil'], ['🥐', 'petit-déjeuner']], [['🍎', 'pomme entière'], ['🔪', 'couper'], ['🍽️', 'manger']]];
const b11 = orderGame('B.11', (rand, p) => {
  const routines = Object.values(SEQUENCES).filter((s) => s.length >= 3);
  const steps = p.level <= 150 || rand() < 0.4 ? rPick(rand, NATURAL) : rPick(rand, routines).slice(0, Math.min(4, 3 + Math.floor(p.level / 400)));
  return { ask: 'Remets dans l’ordre : avant, pendant, après', item: steps.map((s) => s[1]).join('>'), steps: steps.map(([emoji, label]) => ({ emoji, label })) };
});

const MATRIX_SHAPES = [['●', 'rond'], ['▲', 'triangle'], ['■', 'carré'], ['★', 'étoile']];
const MATRIX_COLORS = [['#E57373', 'rouge'], ['#64B5F6', 'bleu'], ['#FFD54F', 'jaune'], ['#81C784', 'vert']];
const shapeTile = ([glyph], [color]) => h('span', { class: 'shape-tile', style: { color } }, glyph);
const b12 = choiceGame('B.12', (rand, p, pick) => {
  const n = p.level <= 300 ? 2 : 3;
  // L S-06 : le moteur choisit la case manquante (clé « forme-couleur ») ; la grille se construit autour.
  const combos = MATRIX_SHAPES.flatMap((s) => MATRIX_COLORS.map((col) => ({ s, col, id: `${s[1]}-${col[1]}` })));
  const answer = pickSet(pick, rand, combos, (x) => x.id, 1).target;
  const shapes = rSample(rand, MATRIX_SHAPES, n);
  const colors = rSample(rand, MATRIX_COLORS, n);
  if (!shapes.includes(answer.s)) shapes[rInt(rand, 0, n - 1)] = answer.s;
  if (!colors.includes(answer.col)) colors[rInt(rand, 0, n - 1)] = answer.col;
  const r = shapes.indexOf(answer.s); const c = colors.indexOf(answer.col);
  const grid = h('div', { class: 'matrix-grid', style: { '--n': n } }, shapes.flatMap((s, i) => colors.map((col, j) => (i === r && j === c ? h('span', { class: 'mystery' }, '❓') : shapeTile(s, col)))));
  const wrong = rShuffle(rand, combos.filter((x) => x !== answer)).slice(0, choicesWant('B.12') - 1);
  return { ask: 'Qu’est-ce qui manque ?', item: answer.id, word: `${answer.s[1]} ${answer.col[1]}`, top: grid,
    choices: [answer, ...wrong].map(({ s, col }) => ({ correct: s === answer.s && col === answer.col, render: () => shapeTile(s, col) })) };
});

const b13 = choiceGame('B.13', (rand, p, pick) => {
  const allB13 = pool('B.13', (c) => !['formes', 'lieux', 'corps'].includes(c.cat));
  const { target, set } = pickSet(pick, rand, allB13, (c) => c.id, choicesWant('B.13'));
  const shadow = h('div', { class: 'big-card model-card silhouette' }, emojiTile(target.emoji));
  return { ask: 'À qui est cette ombre ?', item: target.id, word: target.fr, top: shadow, choices: set.map((c) => ({ correct: c === target, render: () => emojiTile(c.emoji) })) };
});

const b14 = () => {
  const area = h('div', { class: 'puzzle-area no-guide' });
  const result = h('div', { class: 'stack' });
  const start = () => {
    result.replaceChildren();
    const p = P('B.14');
    const c = rPick(nextTrialRandom('B.14'), pool('B.14', (x) => ['ferme', 'sauvages', 'vehicules', 'fruits'].includes(x.cat)));
    buildPuzzle(area, c.emoji, p.level <= 300 ? 9 : 12, () => {
      const alone = h('input', { type: 'checkbox', checked: true });
      result.replaceChildren(praise('Puzzle terminé !'), h('label', { class: 'check' }, alone, ' Réalisé seule, sans aide'),
        btn('Enregistrer et puzzle suivant', async () => { await rateFromOutcome('B.14', { erred: false, helped: !alone.checked, prompt: 'physique' }, { item: c.id, meta: { game: 'puzzle' } }); start(); }, 'primary'));
    });
  };
  requestAnimationFrame(start);
  return h('div', { class: 'stack' }, area, result);
};

// ---------- C : langage réceptif ----------
const TINTS = [['rose', 0], ['vert', 1]];
const tintedEmoji = (emoji, scale, variant) => { const s = h('span', { class: 'visual concept-visual' }); const bg = ['#FDE7EF', '#E3F4EF'][variant]; s.append(svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="34" fill="${bg}"/><text x="100" y="108" font-size="${Math.round(130 * scale)}" text-anchor="middle" dominant-baseline="middle">${escapeHtml(emoji)}</text></svg>`)); return s; };
const c5 = choiceGame('C.5', (rand, p, pick) => {
  const c = rPick(rand, pool('C.5', (x) => !['formes', 'lieux'].includes(x.cat)));
  const two = p.level > 300;
  // C.5 : 2 tailles, puis 2 tailles × 2 fonds au-delà du niveau 300, donc 2 puis 4 images au plus.
  const sizes = [['grand', 1], ['petit', 0.45]];
  const options = two ? sizes.flatMap(([s, k]) => TINTS.map(([t, v]) => ({ s, k, t, v }))) : sizes.map(([s, k]) => ({ s, k, t: '', v: 0 }));
  // L S-06 : le moteur choisit l'image-cible (taille + fond, clé identique à l'item enregistré).
  const optId = (o) => `${o.s}${o.t}`;
  const target = pickSet(pick, rand, options, optId, 1).target;
  const ask = `Montre le ${target.s} ${c.fr}${two ? ` sur fond ${target.t}` : ''}`;
  return { ask, word: c.fr, item: optId(target), choices: rShuffle(rand, options).map((o) => ({ correct: o === target, render: () => tintedEmoji(c.emoji, o.k, o.v) })) };
});

const PREPS = ['sur', 'sous', 'dans', 'devant', 'derrière'];
function prepScene(emoji, prep) {
  const box = '<rect x="50" y="95" width="100" height="70" rx="10" fill="#C8A26B" stroke="#8D6E63" stroke-width="4"/>';
  const obj = (x, y, s = 60) => `<text x="${x}" y="${y}" font-size="${s}" text-anchor="middle" dominant-baseline="middle">${escapeHtml(emoji)}</text>`;
  const svg = {
    sur: box + obj(100, 65),
    sous: '<rect x="40" y="40" width="120" height="16" rx="6" fill="#C8A26B"/><rect x="48" y="56" width="10" height="110" fill="#A1887F"/><rect x="142" y="56" width="10" height="110" fill="#A1887F"/>' + obj(100, 130, 54),
    dans: '<rect x="50" y="95" width="100" height="70" rx="10" fill="#E6CFA8" stroke="#8D6E63" stroke-width="4"/>' + obj(100, 118, 46) + '<rect x="50" y="135" width="100" height="30" rx="6" fill="#C8A26B"/>',
    devant: box + obj(100, 160, 64),
    derrière: obj(150, 85, 56) + box,
  }[prep];
  const el = h('span', { class: 'visual concept-visual' });
  el.append(svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="30" fill="#F3F7F6"/>${svg}</svg>`));
  return el;
}
const c6 = choiceGame('C.6', (rand, p, pick) => {
  const c = rPick(rand, pool('C.6', (x) => ['ferme', 'jouets', 'fruits'].includes(x.cat)));
  const preps = PREPS.slice(0, p.level <= 150 ? 3 : 5);
  // L S-06 : le moteur choisit la préposition-cible.
  const target = pickSet(pick, rand, preps, (x) => x, 1).target;
  // C.6 : 5 prépositions au plus (3 avant le niveau 151), donc 5 images au plus.
  const want = Math.min(preps.length, choicesWant('C.6'));
  const shown = [target, ...rSample(rand, preps.filter((x) => x !== target), want - 1)];
  return { ask: `Montre : ${c.fr} ${target} la boîte`, item: target, word: target, choices: shown.map((x) => ({ correct: x === target, render: () => prepScene(c.emoji, x) })) };
});

const c7 = choiceGame('C.7', (rand, p, pick) => {
  const want = choicesWant('C.7');
  // L S-06 : le moteur choisit le groupe-cible (item enregistré = identifiant du groupe).
  const eligible = GROUPS.filter((x) => x.items.length >= Math.max(5, want - 1));
  const g = pickSet(pick, rand, eligible, (x) => x.id, 1).target;
  const odd = rPick(rand, CATALOG.filter((c) => !g.items.includes(c) && c.cat !== 'formes'));
  const same = rSample(rand, g.items, want - 1);
  return { ask: `Montre celui qui n’est PAS : ${g.label.toLowerCase()}`, item: g.id, word: odd.fr, choices: [odd, ...same].map((c) => ({ correct: c === odd, render: () => pic(c) })) };
});

const c8 = () => trialLoop((next) => {
  const p = P('C.8');
  const rand = nextTrialRandom('C.8');
  const objects = rSample(rand, pool('C.8', (c) => !['lieux', 'formes'].includes(c.cat)), p.level <= 300 ? 4 : 6);
  const targets = rSample(rand, objects, 3);
  const ask = exTx(`Touche « ${targets[0].fr} », puis « ${targets[1].fr} », puis « ${targets[2].fr} »`, getActiveLang());
  const order = [];
  const after = h('div', { class: 'stack' });
  say(ask);
  return h('div', { class: 'stack' }, askLine(ask), h('div', { class: 'choices', style: { '--cols': 3 } }, objects.map((o) => h('button', { type: 'button', class: 'choice', onclick: (e) => {
    if (order.length >= 3) return;
    order.push(o); e.currentTarget.classList.add('picked'); e.currentTarget.dataset.order = String(order.length);
    if (order.length < 3) return;
    const ok = targets.every((t, i) => order[i] === t);
    rateFromOutcome('C.8', outcomeFromErrors(ok ? 0 : 1), { item: targets.map((t) => t.id).join('>'), meta: { level: p.level } });
    if (ok) playClap();
    after.replaceChildren(ok ? praise('Bravo !') : h('p', { class: 'note' }, 'On réessaie ensemble.'), ok ? nextBtn(next) : retryBtn(next));
  } }, pic(o)))), after);
});

const c9 = choiceGame('C.9', (rand, p, pick) => {
  // L S-06 : le moteur choisit le verbe-cible.
  const { target: verb, set } = pickSet(pick, rand, VERBS, (v) => v.id, choicesWant('C.9'));
  return { ask: `Qui ${verb.fr} ?`, item: verb.id, word: verb.fr, choices: set.map((v) => ({ correct: v === verb, render: () => emojiTile(v.emoji) })) };
});

const PRONOUNS = [['il', '👦'], ['elle', '👧'], ['ils', '👦👦'], ['elles', '👧👧']];
const c10 = choiceGame('C.10', (rand, p, pick) => {
  const verb = rPick(rand, VERBS.slice(0, 20));
  // C.10 : 4 pronoms seulement, donc 4 images au plus.
  // L S-06 : le moteur choisit le pronom-cible.
  const { target, set } = pickSet(pick, rand, PRONOUNS, (x) => x[0], Math.min(PRONOUNS.length, choicesWant('C.10')));
  const tile = ([, who]) => h('span', { class: 'pronoun-tile' }, who, h('small', {}, verb.emoji));
  return { ask: `Montre : ${target[0]} ${verb.fr}`, item: target[0], word: `${target[0]} ${verb.fr}`, choices: set.map((x) => ({ correct: x === target, render: () => tile(x) })) };
});

// ---------- D, E : imitation ----------
const d4 = coachGame('D.4', (rand) => {
  const seq = rSample(rand, GESTURE_SEQUENCE, 4);
  return { item: seq.map((g) => g.id).join('>'), ask: 'Regarde, puis fais pareil', body: showSequence(seq.map((g) => [g.emoji, g.fr])), labels: { plus: 'Les 4 gestes dans l’ordre ✅' } };
});
const FACES = ['content', 'triste', 'colere', 'peur'];
const d5 = coachGame('D.5', (rand) => {
  const e = EMOTIONS.find((x) => x.id === rPick(rand, FACES));
  return { item: e.id, ask: `Fais comme moi : ${e.fr}`, body: [h('div', { class: 'big-card' }, renderVisual({ vkey: e.vkey, label: e.fr }))], labels: { plus: 'Expression imitée ✅' } };
});
const OBJECT_ACTIONS = [['🥄', 'Tourner la cuillère dans le bol'], ['🥁', 'Taper sur le tambour'], ['🧸', 'Faire un câlin à la peluche'], ['🚗', 'Faire rouler la voiture'], ['🧱', 'Poser un cube sur un autre'], ['📖', 'Ouvrir le livre'], ['🎩', 'Mettre le chapeau'], ['🔔', 'Secouer la clochette']];
const d6 = coachGame('D.6', (rand) => {
  const pair = rSample(rand, OBJECT_ACTIONS, 2);
  const [row, show] = showSequence(pair);
  const hide = btn('⏳ Cacher et attendre 5 s', () => { row.style.visibility = 'hidden'; setTimeout(() => speak('À toi !'), 5000); }, 'ghost');
  return { item: pair.map((a) => a[1]).join('>'), ask: 'Regarde ce que je fais avec les objets', body: [row, show, hide], labels: { plus: 'Les 2 actions, plus tard ✅' } };
});
const longWords = () => CATALOG.filter((c) => !c.fr.includes(' ') && c.syllables.length >= 3 && c.syllables.length <= 4);
const e4 = coachGame('E.4', (rand) => {
  const w = rPick(rand, longWords());
  const pills = h('div', { class: 'syllables' }, emojiTile(w.emoji), w.syllables.map((s) => h('span', { class: 'pill' }, s)));
  const model = btn('🔊 Écouter', async () => { for (const s of w.syllables) await speak(s, { rate: 0.7 }); speak(w.fr); }, 'primary');
  const status = h('span', { class: 'note' });
  const autoMic = canRecognizeSpeech() ? btn('🎙️ Parler (auto)', async (e) => {
    e.target.disabled = true; status.textContent = 'J’écoute…';
    const res = await recognizeSpeech({ expected: w.fr, lang: 'fr' });
    e.target.disabled = false;
    if (res.match) { playClap(); speak(`Bravo ! ${w.fr}`); status.textContent = `Entendu : « ${res.transcript} » ✅`; rateFromOutcome('E.4', { erred: false, helped: false }, { item: w.id, meta: { autoSpeech: res.transcript, micro: true } }); }
    else status.textContent = res.transcript ? `Entendu : « ${res.transcript} » (à valider par l’adulte)` : 'Pas bien entendu — réessaie ou notez ci-dessous.';
  }, 'ghost') : null;
  return { item: w.id, body: [pills, h('div', { class: 'row center' }, model, autoMic), status, autoMic ? h('p', { class: 'note' }, SPEECH_CLOUD_NOTE) : null], labels: { plus: 'Répété clairement ✅', prompt: 'Approximatif 👉' } };
});
const LONG_PHRASES = () => CATALOG.filter((c) => ['fruits', 'repas', 'jouets'].includes(c.cat)).slice(0, 30).flatMap((c) => [
  { id: `veux-${c.id}`, words: ['Je', 'veux', 'manger', 'une', c.fr], emoji: c.emoji },
  { id: `joue-${c.id}`, words: ['Je', 'joue', 'avec', 'le', c.fr], emoji: c.emoji },
]);
const e5 = coachGame('E.5', (rand, p) => {
  const ph = rPick(rand, LONG_PHRASES());
  const words = p.level <= 300 ? ph.words.slice(1) : ph.words;
  return { item: ph.id, body: [emojiTile(ph.emoji), ...showSequence(words.map((w) => ['💬', w]))], labels: { plus: 'Phrase répétée ✅' } };
});
const VOICES = [['🤫', 'Voix douce', { rate: 0.8 }], ['📢', 'Voix forte', { rate: 0.85 }], ['🐢', 'Voix lente', { rate: 0.5 }], ['🐇', 'Voix rapide', { rate: 1.3 }]];
const e6 = coachGame('E.6', (rand) => {
  const [emoji, text, opts] = rPick(rand, VOICES);
  return { item: text, body: [bigCard(emoji, text), btn('🔊 Exemple', () => speak(`${text}. Bonjour !`, opts), 'primary')], ask: `Dis « Bonjour » avec une ${text.toLowerCase()}`, labels: { plus: 'Voix adaptée ✅' } };
});

// ---------- F : demandes ----------
const f4 = coachGame('F.4', (rand) => {
  const c = rPick(rand, pool('F.4', (x) => ['repas', 'fruits', 'jouets'].includes(x.cat)));
  return { item: c.id, body: showSequence([['🙋', 'Je veux'], [c.emoji, c.fr], ['🙏', 's’il te plaît']]), expected: `« Je veux ${c.fr}, s’il te plaît »`, labels: { plus: 'Demande complète ✅' } };
});
const OBSTACLES = [['🍾', 'La bouteille est fermée'], ['📦', 'La boîte ne s’ouvre pas'], ['🧸', 'La peluche est trop haute'], ['👟', 'Le lacet est défait'], ['🧥', 'La fermeture est coincée'], ['🧃', 'La paille ne rentre pas']];
const f5 = coachGame('F.5', (rand) => {
  const [emoji, text] = rPick(rand, OBSTACLES);
  return { item: text, body: [bigCard(emoji, text), h('button', { type: 'button', class: 'big-card social-card', onclick: () => speak('Aide-moi, s’il te plaît') }, h('span', { class: 'emoji' }, '🤝'), h('span', { class: 'label' }, 'Aide-moi'))], labels: { plus: 'A demandé de l’aide ✅' } };
});
const f6 = coachGame('F.6', (rand) => {
  const c = rPick(rand, pool('F.6', (x) => ['legumes', 'repas'].includes(x.cat)));
  return { item: c.id, ask: `Tu veux ${c.fr} ?`, body: [bigCard(c.emoji, c.fr), h('div', { class: 'row center' },
    btn('🙅 Non merci', () => speak('Non merci'), 'rate-minus'), btn('⏳ Attends', () => speak('Attends'), 'rate-prompt'))], labels: { plus: 'Refus poli ou « Attends » ✅' } };
});
const f7 = coachGame('F.7', (rand) => {
  const c = rPick(rand, pool('F.7'));
  const box = h('button', { type: 'button', class: 'big-card mystery-box' }, h('span', { class: 'emoji' }, '🎁'));
  box.onclick = () => { box.replaceChildren(pic(c, 'best'), h('span', { class: 'label' }, c.fr)); speak(`C’est ${c.fr}`); };
  return { item: c.id, body: [box, btn('❓ C’est quoi ?', () => speak('C’est quoi ?'), 'primary')], expected: 'L’enfant demande « C’est quoi ? » avant qu’on ouvre le cadeau.', labels: { plus: 'A posé la question ✅' } };
});

// ---------- G, H : dénomination et intraverbal ----------
const g4 = coachGame('G.4', (rand) => {
  const c = rPick(rand, pool('G.4', (x) => x.color && !['formes', 'corps'].includes(x.cat)));
  return { item: c.id, body: [h('div', { class: 'big-card' }, pic(c, 'best'))], expected: `« ${c.fr} ${c.color} »`, labels: { plus: 'Nom + couleur ✅' } };
});
const PARTS = [['🐶', 'chien', 'la tête, la queue, les pattes, les oreilles'], ['🐱', 'chat', 'les moustaches, la queue, les pattes'], ['🚗', 'voiture', 'les roues, les portes, le volant'], ['🐟', 'poisson', 'les nageoires, la queue'], ['🌳', 'arbre', 'le tronc, les branches, les feuilles'], ['🪑', 'chaise', 'le dossier, les pieds'], ['🐘', 'éléphant', 'la trompe, les oreilles'], ['🐦', 'oiseau', 'le bec, les ailes, les plumes'], ['🏠', 'maison', 'le toit, la porte, les fenêtres'], ['🧒', 'enfant', 'la tête, les bras, les jambes']];
const g5 = coachGame('G.5', (rand) => { const [emoji, name, parts] = rPick(rand, PARTS); return { item: name, body: [bigCard(emoji, name)], ask: `Montre et dis les parties : ${name}`, expected: parts, labels: { plus: 'Parties nommées ✅' } }; });
const g6 = coachGame('G.6', (rand) => {
  const g = rPick(rand, GROUPS.filter((x) => x.items.length >= 4));
  return { item: g.id, ask: 'Comment on appelle tout ça ?', body: [h('div', { class: 'choices', style: { '--cols': 4 } }, rSample(rand, g.items, 4).map((c) => h('div', { class: 'choice' }, pic(c))))], expected: g.label, labels: { plus: 'Catégorie dite ✅' } };
});
const G7_ACTIONS = [['mange', '🍎', 'une pomme'], ['boit', '🥛', 'du lait'], ['lit', '📖', 'un livre'], ['lance', '⚽', 'le ballon'], ['coupe', '✂️', 'le papier'], ['lave', '🧼', 'ses mains'], ['dessine', '🖍️', 'une fleur'], ['porte', '🎒', 'le sac']];
const g7 = coachGame('G.7', (rand) => {
  const who = rPick(rand, [['👨', 'Papa'], ['👩', 'Maman'], ['👧', sisterName()], ['🧒', firstName()]]);
  const [verb, emoji, obj] = rPick(rand, G7_ACTIONS);
  return { item: `${who[1]}-${verb}`, body: [h('div', { class: 'pattern-row big' }, h('span', {}, who[0]), h('span', {}, emoji))], ask: 'Qu’est-ce qui se passe ?', expected: `« ${who[1]} ${verb} ${obj} »`, labels: { plus: 'Qui + fait + quoi ✅' } };
});
const WH_WHERE = [['Où on dort ?', '🛏️', 'lit'], ['Où on se lave ?', '🛁', 'baignoire'], ['Où on fait les courses ?', '🛒', 'supermarché'], ['Où vivent les poissons ?', '🌊', 'mer'], ['Où on met les habits ?', '🚪', 'armoire'], ['Qui conduit le bus ?', '🧑‍✈️', 'chauffeur'], ['Qui s’occupe des malades ?', '🧑‍⚕️', 'docteur'], ['Qui éteint le feu ?', '🧑‍🚒', 'pompier'], ['Qui fait le pain ?', '🥖', 'boulanger'], ['Qui travaille à l’école ?', '👩‍🏫', 'maîtresse']];
const WH_WHEN = [['Quand est-ce qu’on dort ?', '🌙', 'la nuit'], ['Quand prend-on le petit-déjeuner ?', '🌅', 'le matin'], ['Quand met-on un manteau ?', '❄️', 'quand il fait froid'], ['Pourquoi prend-on un parapluie ?', '🌧️', 'parce qu’il pleut'], ['Pourquoi on mange ?', '😋', 'parce qu’on a faim'], ['Pourquoi on boit ?', '🥵', 'parce qu’on a soif'], ['Pourquoi va-t-on au lit ?', '🥱', 'parce qu’on est fatigué'], ['Pourquoi se lave-t-on les mains ?', '🦠', 'parce qu’elles sont sales']];
const whGame = (goalId, list) => choiceGame(goalId, (rand, p, pick) => {
  // L S-06 : le moteur choisit la réponse-cible (item enregistré = libellé de la réponse).
  const { target: first, set } = pickSet(pick, rand, list, (x) => x[2], Math.min(list.length, choicesWant(goalId)));
  return { ask: first[0], item: first[2], choices: set.map(([, emoji, label]) => ({ correct: label === first[2], label, render: () => emojiTile(emoji) })) };
});
const h6 = coachGame('H.6', (rand) => {
  const g = rPick(rand, GROUPS.filter((x) => x.items.length >= 6 && !x.id.startsWith('tag')));
  const slots = h('div', { class: 'pattern-row' }, [0, 1, 2].map(() => {
    const b = h('button', { type: 'button', class: 'choice slot-btn' }, h('span', { class: 'mystery' }, '❓'));
    b.onclick = () => { b.replaceChildren(h('span', { class: 'emoji' }, '⭐')); playClap(); };
    return b;
  }));
  return { item: g.id, ask: `Dis-moi 3 mots : ${g.label.toLowerCase()}`, body: [slots, h('p', { class: 'note' }, 'Touchez une case à chaque mot dit.')], expected: rSample(rand, g.items, 6).map((c) => c.fr).join(', '), labels: { plus: '3 mots cités ✅' } };
});
const OPPOSITES = [['🔥', 'chaud', '🧊', 'froid'], ['🐘', 'grand', '🐭', 'petit'], ['🚪', 'ouvert', '🔒', 'fermé'], ['☀️', 'jour', '🌙', 'nuit'], ['😊', 'content', '😢', 'triste'], ['⬆️', 'haut', '⬇️', 'bas'], ['🐇', 'rapide', '🐢', 'lent'], ['💡', 'allumé', '🌑', 'éteint'], ['🧼', 'propre', '🟫', 'sale'], ['🍽️', 'plein', '🥣', 'vide']];
const h7 = choiceGame('H.7', (rand, p, pick) => {
  // L S-06 : le moteur choisit le mot-cible (premier mot de la paire, comme item enregistré).
  const { target: first, set } = pickSet(pick, rand, OPPOSITES, (x) => x[1], Math.min(OPPOSITES.length, choicesWant('H.7')));
  const [e, w, oe, ow] = first;
  return { ask: `Le contraire de « ${w} », c’est…`, item: w, top: bigCard(e, w), choices: [{ correct: true, label: ow, render: () => emojiTile(oe) }, ...set.slice(1).map(([, , xe, xw]) => ({ correct: false, label: xw, render: () => emojiTile(xe) }))] };
});

// ---------- K, L, M, N, P ----------
const PLAYS = { 'Le docteur': [['🩺', 'Écouter le cœur'], ['🌡️', 'Prendre la température'], ['🩹', 'Mettre un pansement'], ['💊', 'Donner le médicament']], 'La cuisine': [['🥕', 'Couper les légumes'], ['🍲', 'Mettre dans la casserole'], ['🥄', 'Tourner'], ['🍽️', 'Servir la poupée']], 'L’école': [['🎒', 'Poser le cartable'], ['✏️', 'Écrire'], ['📖', 'Lire une histoire'], ['👏', 'Dire bravo']] };
const k2 = coachGame('K.2', (rand) => { const name = rPick(rand, Object.keys(PLAYS)); return { item: name, ask: `On joue : ${name}`, body: [sequenceBoard(PLAYS[name]).element], labels: { plus: 'Toutes les étapes, seule ✅' } }; });
function memoryGame(rand, pairs) {
  const deck = rShuffle(rand, pairs.flatMap((c) => [c, c]));
  let open = [];
  let found = 0;
  const out = h('div');
  const grid = h('div', { class: 'choices memory', style: { '--cols': 4 } }, deck.map((c) => {
    const card = h('button', { type: 'button', class: 'choice memory-card', dataset: { id: c.id } }, h('span', { class: 'emoji' }, '❔'));
    card.onclick = () => {
      if (open.length === 2 || card.classList.contains('right') || open.includes(card)) return;
      card.replaceChildren(h('span', { class: 'emoji' }, c.emoji));
      open.push(card);
      if (open.length < 2) return;
      const [a, b] = open;
      if (a.dataset.id === b.dataset.id) {
        a.classList.add('right'); b.classList.add('right'); open = []; found += 1;
        if (found === pairs.length) { playClap(); out.replaceChildren(praise('Bravo, tout est trouvé !')); }
        return;
      }
      setTimeout(() => { [a, b].forEach((x) => x.replaceChildren(h('span', { class: 'emoji' }, '❔'))); open = []; }, 1100);
    };
    return card;
  }));
  return [grid, out];
}
const k3 = coachGame('K.3', (rand, p) => ({ item: 'memory', ask: 'Memory : chacun son tour !', body: memoryGame(rand, rSample(rand, pool('K.3', (c) => c.emoji), Math.min(8, 3 + Math.floor(p.level / 150)))), labels: { plus: 'A respecté les règles et les tours ✅' } }));
const l4 = choiceGame('L.4', (rand, p, pick) => {
  // L S-06 : le moteur choisit la situation-cible (item enregistré).
  const s = pickSet(pick, rand, SITUATIONS, (x) => x.id, 1).target;
  const who = rPick(rand, [sisterName(), 'Papa', 'Maman']);
  const target = EMOTIONS.find((e) => e.id === s.emotion) || rPick(rand, EMOTIONS);
  const others = rSample(rand, EMOTIONS.filter((e) => e !== target), Math.min(EMOTIONS.length, choicesWant('L.4')) - 1);
  const text = s.text.replace('{sister}', sisterName()).replace('{name}', who);
  return { ask: `${text}. Comment se sent ${who} ?`, item: s.id, top: bigCard(s.scene, ''), choices: [target, ...others].map((e) => ({ correct: e === target, label: e.fr, render: () => renderVisual({ vkey: e.vkey }, { button: false }) })) };
});
const l5 = coachGame('L.5', (rand) => {
  const partner = rPick(rand, people()).name;
  let n = 0;
  const dots = h('div', { class: 'exchanges' });
  const draw = () => dots.replaceChildren(...[1, 2, 3, 4, 5].map((i) => h('span', { class: `dot${i <= n ? ' on' : ''}` }, String(i))));
  draw();
  return { item: partner, ask: `On partage avec ${partner}, chacun son tour`, body: [dots, btn('🔄 Un échange de plus', () => { n = Math.min(5, n + 1); draw(); speak(n === 5 ? 'Bravo, cinq échanges !' : String(n)); }, 'primary')], labels: { plus: '5 échanges réussis ✅' } };
});
const l6 = coachGame('L.6', (rand) => {
  const q = rPick(rand, [`${sisterName()} demande : « Tu veux jouer ? »`, 'Papa demande : « Tu as faim ? »', 'Maman demande : « Tu veux de l’eau ? »', `${sisterName()} demande : « C’est quoi ton jouet ? »`, 'Papa demande : « Tu es fatiguée ? »', 'Maman demande : « On va dehors ? »']);
  return { item: q, ask: q, body: [h('div', { class: 'row center' }, btn('👍 Oui', () => speak('Oui'), 'rate-plus'), btn('👎 Non', () => speak('Non'), 'rate-minus'))], labels: { plus: 'A répondu ✅' } };
});
const m4 = () => {
  const out = h('div');
  const timer = visualTimer({ minutes: 10, choices: [5, 8, 10], onEnd: () => out.replaceChildren(ratingPanel('M.4', { item: 'groupe-10min', labels: { plus: 'Attentive 10 minutes ✅' } })) });
  return h('div', { class: 'stack' }, timer.element, out, h('details', {}, h('summary', {}, 'Noter sans le sablier'), ratingPanel('M.4', { item: 'groupe-10min' })));
};
const n4 = coachGame('N.4', () => ({ item: 'ranger', body: [sequenceBoard([['🖍️', 'Ranger les crayons'], ['👝', 'Fermer la trousse'], ['📓', 'Ranger le cahier'], ['🎒', 'Tout mettre dans le sac']]).element], labels: { plus: 'A tout rangé seule ✅' } }));
const p4 = choiceGame('P.4', (rand, p, pick) => {
  // L S-06 : le moteur choisit la cible ; sonde de généralisation = modèle en picto au lieu de la photo.
  const allP4 = pool('P.4', (c) => c.cat !== 'formes');
  const { target, set, kind } = pickSet(pick, rand, allP4, (c) => c.id, choicesWant('P.4'));
  prefetch(set);
  const modelStyle = kind === 'probe-generalisation' ? 'picto' : 'photo';
  return { ask: 'Trouve le même en dessin', item: target.id, word: target.fr, form: modelStyle, top: h('div', { class: 'big-card model-card' }, pic(target, modelStyle)), choices: set.map((c) => ({ correct: c === target, render: () => conceptVisual(c, { style: 'drawing', variant: 2 }) })) };
});

// ---------- Q, R, S, T : académique ----------
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const q4 = choiceGame('Q.4', (rand, p, pick) => {
  const letters = p.level <= 150 ? 'AEIOUMLPST'.split('') : ABC;
  // L S-06 : le moteur choisit la lettre-cible.
  const { target: letter, set } = pickSet(pick, rand, letters, (l) => l, Math.min(letters.length, choicesWant('Q.4')));
  return { ask: `Trouve la petite lettre de ${letter}`, item: letter, word: letter, wrap: 'letters', top: h('div', { class: 'letter-card' }, letter), choices: set.map((l) => ({ correct: l === letter, emoji: l.toLowerCase() })) };
});
const SYLLABLES = ['AR', 'AL', 'OR', 'IL', 'UR', 'AS', 'OS', 'MAR', 'SOL', 'PAR', 'LIR', 'MOR', 'SAL', 'POL', 'RAS', 'MUR', 'BOL', 'SAC', 'LAC', 'PIC'];
const q5 = choiceGame('Q.5', (rand, p, pick) => {
  const list = p.level <= 300 ? SYLLABLES.slice(0, 7) : SYLLABLES;
  // L S-06 : le moteur choisit la syllabe-cible.
  const { target: syl, set } = pickSet(pick, rand, list, (x) => x, Math.min(list.length, choicesWant('Q.5')));
  return { ask: `Montre « ${syl.toLowerCase()} »`, item: syl, word: syl, wrap: 'words', choices: set.map((s) => ({ correct: s === syl, emoji: s })) };
});
const q6 = choiceGame('Q.6', (rand, p, pick) => {
  const maxLen = p.level <= 150 ? 4 : 7;
  // L S-06 : le moteur choisit le mot-cible (image attendue).
  const poolQ6 = pool('Q.6', (c) => /^[a-zà-ÿœ]+$/i.test(c.fr) && c.fr.length <= maxLen);
  const { target, set } = pickSet(pick, rand, poolQ6, (c) => c.id, choicesWant('Q.6'));
  return { item: target.id, word: target.fr, top: h('div', { class: 'model-word' }, target.fr.toUpperCase()), ask: 'Quelle image va avec ce mot ?', choices: set.map((c) => ({ correct: c === target, render: () => pic(c) })) };
});
const SENTENCES = [['Le chat dort', '🐱', '😴'], ['Le chien mange', '🐶', '🍖'], ['Papa lit', '👨', '📖'], ['Maman boit', '👩', '🥛'], ['La fille court', '👧', '🏃'], ['Le bébé pleure', '👶', '😭'], ['Le poisson nage', '🐟', '🌊'], ['L’oiseau vole', '🐦', '☁️']];
const q7 = choiceGame('Q.7', (rand, p, pick) => {
  // L S-06 : le moteur choisit la phrase-cible (item enregistré = texte de la phrase).
  const { target: first, set } = pickSet(pick, rand, SENTENCES, (x) => x[0], Math.min(SENTENCES.length, choicesWant('Q.7')));
  return { item: first[0], word: first[0], top: h('div', { class: 'model-word small' }, first[0].toUpperCase()), ask: 'Lis la phrase et montre l’image', choices: set.map(([text, a, b]) => ({ correct: text === first[0], render: () => h('span', { class: 'pronoun-tile' }, a, h('small', {}, b)) })) };
});
const thingFor = (goalId, rand) => rPick(rand, pool(goalId, (c) => ['fruits', 'jouets', 'ferme', 'legumes'].includes(c.cat))).emoji;
const r4 = coachGame('R.4', (rand, p) => {
  const n = rInt(rand, 6, Math.min(20, Math.max(8, p.maxCount)));
  const emoji = thingFor('R.4', rand);
  let counted = 0;
  const mat = h('div', { class: 'count-mat' }, Array.from({ length: n }, () => {
    const el = h('button', { type: 'button', class: 'count-token' }, emoji);
    el.onclick = () => { if (el.classList.contains('counted')) return; counted += 1; el.classList.add('counted'); el.append(h('span', { class: 'count-badge' }, String(counted))); speak(String(counted)); };
    return el;
  }));
  return { item: String(n), ask: 'Compte en touchant chaque objet', body: [mat], expected: String(n), labels: { plus: 'Compté juste ✅' } };
});
const r5 = choiceGame('R.5', (rand, p, pick) => {
  // R.5 : comparaison de 2 groupes seulement (2 images), le niveau règle le mode et la taille des groupes.
  const max = Math.min(10, Math.max(5, p.maxCount));
  // L S-06 : le moteur choisit le mode-cible (item enregistré).
  const mode = pickSet(pick, rand, p.level <= 150 ? ['plus', 'moins'] : ['plus', 'moins', 'autant'], (x) => x, 1).target;
  const emoji = thingFor('R.5', rand);
  const a = rInt(rand, 1, max);
  if (mode === 'autant') {
    const other = a === max ? a - 1 : a + 1;
    return { ask: 'Montre le groupe qui en a autant', item: 'autant', top: items(a, emoji), choices: [[a, true], [other, false]].map(([n, ok]) => ({ correct: ok, render: () => items(n, emoji) })) };
  }
  let b = rInt(rand, 1, max);
  while (b === a) b = rInt(rand, 1, max);
  const ok = (x, y) => (mode === 'plus' ? x > y : x < y);
  return { ask: `Où y en a-t-il le ${mode} ?`, item: mode, choices: [[a, ok(a, b)], [b, ok(b, a)]].map(([n, good]) => ({ correct: good, render: () => items(n, emoji) })) };
});
const mathGame = (goalId, minus) => choiceGame(goalId, (rand, p, pick) => {
  const max = Math.min(10, Math.max(4, p.maxCount));
  const emoji = thingFor(goalId, rand);
  // L S-06 : le moteur choisit le résultat-cible ; on tire une opération qui donne ce résultat.
  const minTotal = minus ? 1 : 3;
  const maxTotal = minus ? max - 1 : max;
  const totals = []; for (let x = minTotal; x <= maxTotal; x += 1) totals.push(String(x));
  const fbTotal = String(rInt(rand, minTotal, Math.max(minTotal, maxTotal)));
  const pickedM = pick(totals, () => fbTotal);
  const total = totals.includes(pickedM.id) ? Number(pickedM.id) : Number(fbTotal);
  const a = minus ? total + rInt(rand, 1, Math.max(1, max - total)) : rInt(rand, 2, Math.max(2, total - 1));
  const b = minus ? a - total : total - a;
  const top = minus
    ? h('div', { class: 'object-group' }, Array.from({ length: a }, (_, i) => h('span', { class: i >= a - b ? 'crossed' : '' }, emoji)))
    : h('div', { class: 'addition' }, items(a, emoji), h('span', { class: 'op' }, '+'), items(b, emoji));
  // R.6 / R.7 : 4 nombres proches au plus, donc 5 images au plus.
  const others = rSample(rand, [total - 2, total - 1, total + 1, total + 2].filter((x) => x >= 0 && x <= 20), choicesWant(goalId) - 1);
  return { ask: minus ? `${a} moins ${b}, combien il en reste ?` : `${a} plus ${b}, combien en tout ?`, item: `${a}${minus ? '-' : '+'}${b}`, target: String(total), word: String(total), top, wrap: 'letters', choices: [total, ...others].map((x) => ({ correct: x === total, emoji: String(x) })) };
});
const r8 = choiceGame('R.8', (rand, p, pick) => {
  const max = Math.min(20, Math.max(10, p.maxCount));
  const missing = Number(pick(Array.from({ length: max - 3 }, (_, i) => String(i + 2)), () => String(rInt(rand, 2, max - 2))).id); // L S-06 : nombre manquant choisi par le moteur
  const hole = Math.max(1, Math.min(3, missing - 1)), start = missing - hole;
  const seq = [start, start + 1, start + 2, start + 3, start + 4];
  // R.8 : 4 nombres proches au plus, donc 5 images au plus.
  const others = rSample(rand, [seq[hole] - 2, seq[hole] + 2, seq[hole] + 3, seq[hole] - 3].filter((x) => x > 0), choicesWant('R.8') - 1);
  return { ask: 'Quel nombre manque ?', item: String(seq[hole]), word: String(seq[hole]), wrap: 'letters', top: h('div', { class: 'pattern-row number-line' }, seq.map((n, i) => h('span', { class: 'num' }, i === hole ? '❓' : String(n)))), choices: [seq[hole], ...others].map((x) => ({ correct: x === seq[hole], emoji: String(x) })) };
});
const shapeOptions = (ids) => ids.map((id) => ({ id, label: SHAPES[id].label, spec: () => ({ strokes: SHAPES[id].strokes }) }));
const lowerOptions = Object.keys(LOWER_LETTERS).map((ch) => ({
  id: `min-${ch}`,
  label: `🔤 Lettre minuscule « ${ch} »`,
  spec: () => ({ word: ch, preserveCase: true }),
}));
const s4 = () => workshop({
  goalId: 'S.4',
  options: [
    ...shapeOptions(['zigzag', 'creneaux', 'boucles']),
    ...lowerOptions,
    { id: 'prenom-min', label: `✏️ ${firstName().toLowerCase()} (minuscules)`, spec: () => ({ word: firstName().toLowerCase(), preserveCase: true }) },
  ],
  plusFromLevel: 2,
});
const s5 = () => {
  const baseWords = [firstName(), sisterName(), 'Papa', 'Maman', ...CATALOG.filter((c) => /^[a-z]{4,6}$/.test(c.fr)).slice(0, 20).map((c) => c.fr)];
  const options = [
    ...baseWords.map((w) => ({ id: `maj-${slug(w)}`, label: `${w.toUpperCase()} (MAJ)`, spec: () => ({ word: w.toUpperCase() }) })),
    ...baseWords.slice(0, 12).map((w) => ({ id: `min-${slug(w)}`, label: `${w.toLowerCase()} (min)`, spec: () => ({ word: w.toLowerCase(), preserveCase: true }) })),
  ];
  return workshop({ goalId: 'S.5', options, plusFromLevel: 2 });
};
const t4 = coachGame('T.4', (rand, p) => {
  const maxLen = p.level <= 150 ? 4 : 6;
  const c = rPick(rand, pool('T.4', (x) => /^[a-z]+$/.test(x.fr) && x.fr.length >= 3 && x.fr.length <= maxLen));
  const word = c.fr.toUpperCase();
  let filled = 0;
  const slots = [...word].map(() => h('span', { class: 'slot' }, ''));
  const tiles = rShuffle(rand, [...word]).map((letter) => {
    const t = h('button', { type: 'button', class: 'magnet' }, letter);
    t.onclick = () => {
      if (letter !== word[filled]) { t.classList.add('wiggle-soft'); setTimeout(() => t.classList.remove('wiggle-soft'), 400); return; }
      slots[filled].textContent = letter; slots[filled].classList.add('on'); t.style.visibility = 'hidden'; filled += 1;
      if (filled === word.length) { playClap(); speak(c.fr); }
    };
    return t;
  });
  return { item: c.id, ask: `Écris le mot : ${c.fr}`, body: [h('div', { class: 'big-card' }, pic(c, 'best')), h('div', { class: 'slots' }, slots), h('div', { class: 'magnet-row' }, tiles)], labels: { plus: 'Mot reconstitué seule ✅' } };
});

// ---------- U à Z : autonomie et motricité ----------
const WEATHER = [['☀️', 'Il fait chaud', ['👕', '🩳', '🧢'], ['🧥', '🧤']], ['❄️', 'Il fait froid', ['🧥', '🧤', '🧣'], ['🩳', '🩴']], ['🌧️', 'Il pleut', ['☂️', '👢', '🧥'], ['🩴', '🕶️']]];
const u4 = choiceGame('U.4', (rand, p, pick) => {
  // U.4 : 2 mauvais choix par météo, donc 3 images au plus.
  const pw = pick(WEATHER.map((w) => w[1]), () => rPick(rand, WEATHER)[1]);
  const [emoji, text, good, bad] = WEATHER.find((w) => w[1] === pw.id) || rPick(rand, WEATHER);
  const right = rPick(rand, good);
  return { ask: `${text}. Qu’est-ce qu’on met ?`, item: text, word: right[1], top: bigCard(emoji, text), choices: [{ correct: true, render: () => emojiTile(right) }, ...rSample(rand, bad, 2).map((b) => ({ correct: false, render: () => emojiTile(b) }))] };
});
const v4 = () => {
  const order = ['🍽️', '🥛', '🥄', '🍴'];
  const seats = [['👨', 'Papa'], ['👩', 'Maman'], ['👧', sisterName()], ['🧒', firstName()]];
  const out = h('div');
  const plates = [];
  const table = h('div', { class: 'family-table' }, seats.map(([face, name]) => {
    const plate = h('div', { class: 'object-group' });
    plates.push(plate);
    return h('button', { type: 'button', class: 'family-seat seat-btn', onclick: () => {
      if (plate.children.length >= order.length) return;
      plate.append(h('span', {}, order[plate.children.length]));
      if (plate.children.length === order.length) speak(`La place de ${name} est prête`);
      if (plates.every((g) => g.children.length === order.length)) { playClap(); out.replaceChildren(praise('La table est mise !')); }
    } }, h('span', { class: 'emoji' }, face), h('span', {}, name), plate);
  }));
  return h('div', { class: 'stack' }, h('p', { class: 'ask' }, 'On met la table : assiette, verre, cuillère, fourchette'), table, out, ratingPanel('V.4', { item: 'table', labels: { plus: 'Table mise seule ✅' } }));
};
const W4 = { Matin: [['⏰', 'Se lever'], ['🚽', 'Toilettes'], ['🧼', 'Se laver'], ['👕', 'S’habiller'], ['🥣', 'Petit-déjeuner'], ['🪥', 'Brosser les dents']], Soir: [['🛁', 'Bain'], ['👚', 'Pyjama'], ['🪥', 'Brosser les dents'], ['📖', 'Histoire'], ['😴', 'Dormir']] };
const w4 = (ctx) => hygieneHubScreen(ctx);
const x4 = () => {
  const status = h('p', { class: 'note' }, 'Touchez à chaque fois qu’elle va seule aux toilettes, sans qu’on le lui rappelle.');
  return h('div', { class: 'stack' }, bigCard('🚽', 'Toute seule, sans rappel'), status,
    btn('🌟 Y est allée seule, sans rappel', async () => { await recordTrial('X.4', 'plus', { item: 'seule' }); status.textContent = 'Noté ✅'; playClap(); }, 'primary wide'),
    btn('Avec un rappel de l’adulte', async () => { await recordTrial('X.4', 'prompt', { item: 'rappel' }); status.textContent = 'Noté.'; }, 'ghost'));
};
const y4 = coachGame('Y.4', () => ({ item: 'parcours-5', body: [sequenceBoard([['🦩', 'Cloche-pied'], ['⭕', 'Sauter dans les cerceaux'], ['🤸', 'Rouler'], ['🪵', 'Marcher en équilibre'], ['🏀', 'Lancer dans le panier']]).element], labels: { plus: 'Parcours complet seule ✅' } }));
const z4 = () => workshop({ goalId: 'Z.4', options: shapeOptions(['vague', 'rond', 'boucles']), plusFromLevel: 3, tolerance: 13 });

// B.15 (inspiré de MITA) : Synthèse mentale multi-critères (combiner simultanément forme + couleur + taille + orientation)
const b15 = choiceGame('B.15', (rand, p, pick) => {
  const shapes = [['●', 'rond'], ['▲', 'triangle'], ['■', 'carré'], ['★', 'étoile']];
  const colors = [['#E53935', 'rouge'], ['#1E88E5', 'bleu'], ['#43A047', 'vert'], ['#FB8C00', 'orange']];
  const sizes = [[1, 'grand'], [0.55, 'petit']];
  const flips = [[0, 'droit'], [180, 'à l’envers']];
  const useFlip = p.level > 250;
  const flipsList = useFlip ? flips : [flips[0]];
  // L S-06 : le moteur choisit la combinaison-cible (item = identifiant de la combinaison).
  const combos = [];
  for (const s of shapes) for (const c of colors) for (const z of sizes) for (const f of flipsList) combos.push({ s, c, z, f, id: `${z[1]}-${s[1]}-${c[1]}-${f[1]}` });
  const pickedId = pick(combos.map((o) => o.id), () => { const rr = [rPick(rand, shapes), rPick(rand, colors), rPick(rand, sizes), useFlip ? rPick(rand, flips) : flips[0]]; return `${rr[2][1]}-${rr[0][1]}-${rr[1][1]}-${rr[3][1]}`; }).id;
  const chosen = combos.find((o) => o.id === pickedId) || rPick(rand, combos);
  const [s0, c0, z0, f0] = [chosen.s, chosen.c, chosen.z, chosen.f];
  const renderCombo = ([glyph], [col], [scale], [deg]) => {
    const el = h('span', { class: 'visual concept-visual' });
    const fz = Math.round(92 * scale);
    el.append(svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="28" fill="#F8FAF9"/><g transform="translate(100,100) rotate(${deg})"><text x="0" y="6" font-size="${fz}" fill="${col}" text-anchor="middle" dominant-baseline="middle">${escapeHtml(glyph)}</text></g></svg>`));
    return el;
  };

  const target = { s: s0, c: c0, z: z0, f: f0, ok: true };
  // Distracteurs proches : classés par nombre d'attributs qui changent (un seul attribut d'abord).
  // 4 formes × 4 couleurs × 2 tailles × 2 orientations : le vivier permet jusqu'à 8 images.
  const all = [];
  for (const s of shapes) for (const c of colors) for (const z of sizes) for (const f of flipsList) {
    if (s === s0 && c === c0 && z === z0 && f === f0) continue;
    const diff = (s !== s0 ? 1 : 0) + (c !== c0 ? 1 : 0) + (z !== z0 ? 1 : 0) + (f !== f0 ? 1 : 0);
    all.push({ s, c, z, f, ok: false, diff });
  }
  const near = rShuffle(rand, all).sort((a, b) => a.diff - b.diff).slice(0, choicesWant('B.15') - 1);

  const ask = `Montre le ${z0[1]} ${s0[1]} ${c0[1]}${useFlip && f0[0] ? ' à l’envers' : ''}`;
  return {
    ask,
    item: `${z0[1]}-${s0[1]}-${c0[1]}-${f0[1]}`, word: `${z0[1]} ${s0[1]} ${c0[1]}${useFlip && f0[0] ? ' à l’envers' : ''}`,
    choices: rShuffle(rand, [target, ...near]).map((o) => ({ correct: o.ok, render: () => renderCombo(o.s, o.c, o.z, o.f) })),
  };
});

export const NEXT_EXERCISES = {
  'A.4': a4, 'A.5': a5, 'A.6': a6, 'A.7': a7,
  'B.7': b7, 'B.8': b8, 'B.9': b9, 'B.10': b10, 'B.11': b11, 'B.12': b12, 'B.13': b13, 'B.14': b14, 'B.15': b15,
  'C.5': c5, 'C.6': c6, 'C.7': c7, 'C.8': c8, 'C.9': c9, 'C.10': c10,
  'D.4': d4, 'D.5': d5, 'D.6': d6, 'E.4': e4, 'E.5': e5, 'E.6': e6,
  'F.4': f4, 'F.5': f5, 'F.6': f6, 'F.7': f7,
  'G.4': g4, 'G.5': g5, 'G.6': g6, 'G.7': g7, 'H.4': whGame('H.4', WH_WHERE), 'H.5': whGame('H.5', WH_WHEN), 'H.6': h6, 'H.7': h7,
  'K.2': k2, 'K.3': k3, 'L.4': l4, 'L.5': l5, 'L.6': l6, 'M.4': m4, 'N.4': n4, 'P.4': p4,
  'Q.4': q4, 'Q.5': q5, 'Q.6': q6, 'Q.7': q7, 'R.4': r4, 'R.5': r5, 'R.6': mathGame('R.6', false), 'R.7': mathGame('R.7', true), 'R.8': r8,
  'S.4': s4, 'S.5': s5, 'T.4': t4,
  'U.4': u4, 'V.4': v4, 'W.4': w4, 'X.4': x4, 'Y.4': y4, 'Z.4': z4,
};
