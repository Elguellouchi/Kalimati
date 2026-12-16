// ex-visual.js — Section B : performance visuelle (matching, puzzle, modèle 3D, associations, tri) + C.4 qui partage les paires.
// v10.87 (Lot Q) : difficulté par étape (modèle caché, distracteurs proches, tri voisin, pièces 4 à 20).
// Dépendances : util.js, speech.js, aba.js, widgets.js, content.js, visuals.js, catalog.js, levels.js, lot-q.js.
// API exportée : trialLoop, buildPuzzle, EXERCISES.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux et les tests Node du Lot Q.
// Section B : performance visuelle (matching, puzzle, modèle 3D, associations, tri) + C.4 qui partage les paires.
import { h, btn, pick, sample, shuffle } from './util.js';
import { speak } from '../speech.js';
import { ratingPanel } from './aba.js';
import { rateFromOutcome, outcomeFromErrors } from './auto-rating.js';
import { choiceBoard, sorter, bigCard, praise, autoNext } from './widgets.js';
import { PAIRS } from './content.js';
import { FUNCTIONS, GROUPS } from './catalog.js';
import { B1_OBJECTS } from './visuals.js';
import { levelOf, levelParams, nextTrialRandom, rSample } from './levels.js';
import { pickCloseDistractors, modelMemory } from './lot-q.js';
import { tx, getActiveLang } from './section-i18n.js';

// v10.74 (lot design D) : les consignes suivent la langue de l'enfant.
const L = (key, vars) => tx(key, getActiveLang(), vars);

// Boucle d'essais : render(next) construit un essai ; next() passe au suivant.
export function trialLoop(render) {
  const root = h('div', { class: 'trial' });
  const next = () => root.replaceChildren(render(next));
  next();
  return root;
}

const nextButton = (next) => autoNext(next); // v10.43 : passage automatique

// B.1 : associer deux représentations différentes du MÊME objet.
// Hors ligne, seules les deux illustrations historiques existent (a = réaliste, b = pictogramme) :
// l'étape choisit donc le modèle et la réponse dans ces deux styles, avec distracteurs proches
// et modèle caché à partir de l'étape 4 (L Q-01, L Q-02, L Q-10).
const B1_FAMILY = { pomme: 'cuisine', tasse: 'cuisine', chaise: 'maison', chaussure: 'vetements', chien: 'animaux', ballon: 'jouets' };
function b1() {
  return trialLoop((next) => {
    const p = levelParams(levelOf('B.1').currentLevel);
    const stage = p.stage;
    const rand = nextTrialRandom('B.1');
    const object = pick(B1_OBJECTS);
    const modelStyle = stage <= 2 ? 'a' : 'b';
    const answerStyle = modelStyle === 'a' ? 'b' : 'a';
    const want = Math.max(2, Math.min(B1_OBJECTS.length, p.choices));
    const distractors = pickCloseDistractors(B1_OBJECTS, {
      count: Math.min(want - 1, B1_OBJECTS.length - 1), correct: object,
      key: (o) => o.id, family: (o) => B1_FAMILY[o.id], stage, rand,
    });
    const others = distractors.map((o) => ({ vkey: o[modelStyle === 'a' ? 'b' : 'a'], targetId: o.id, correct: false }));
    const after = h('div', { class: 'row center' });
    let boardEl = null;
    const modelCard = bigCard('', '', 'model-card', object[modelStyle]);
    const memory = stage >= 4 ? modelMemory({
      stage, model: modelCard, onReveal: () => { if (boardEl) boardEl.markHelped(); },
    }) : null;
    const board = choiceBoard({
      gameId: 'B.1',
      targetId: object.id,
      choices: [{ vkey: object[answerStyle], targetId: object.id, correct: true }, ...others], cols: 4, praise: object.fr,
      onAnswer: (first, choice, outcome) => {
        if (memory) memory.cleanup();
        rateFromOutcome('B.1', outcome, { item: object.id, meta: { model: modelStyle === 'a' ? 'realiste' : 'pictogramme', stage } });
        after.replaceChildren(nextButton(next));
      },
    });
    boardEl = board;
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, `${L('exFindSame')} :`, btn('🔊', () => speak(L('exFindSame'), { lang: getActiveLang() }), 'ghost tiny')),
      memory ? memory.element : modelCard,
      board,
      after);
  });
}

// B.2 : puzzle découpé sur <canvas> en 4, 6, 9, 12, 16 ou 20 pièces selon l'étape, aimantation à 24 px.
const SNAP = 24;
const SCENES = ['🐱', '🐶', '🐢', '🏠', '🚗', '🦁', '🌷', '🐘'];

function sceneCanvas(source, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d');
  if (source instanceof ImageBitmap) {
    const scale = Math.max(width / source.width, height / source.height);
    const w = source.width * scale; const hgt = source.height * scale;
    g.drawImage(source, (width - w) / 2, (height - hgt) / 2, w, hgt);
  } else {
    const grad = g.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#CDEFEA'); grad.addColorStop(1, '#FFF3D6');
    g.fillStyle = grad; g.fillRect(0, 0, width, height);
    g.font = `${Math.round(height * 0.7)}px system-ui, "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(source, width / 2, height / 2 + height * 0.04);
  }
  return canvas;
}

// Grilles possibles : 4 (2×2), 6 (2×3), 8 (2×4), 9 (3×3), 12 (3×4), 16 (4×4), 20 (4×5) pièces.
const GRIDS = { 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3], 12: [3, 4], 16: [4, 4], 20: [4, 5] };

export function buildPuzzle(area, source, pieces, onDone) {
  const askedPieces = Number(pieces) || 6;
  const safePieces = GRIDS[askedPieces] ? askedPieces : 6;
  const [rows, cols] = GRIDS[safePieces];
  const width = Math.min(area.clientWidth || 360, 480) - 8;
  const height = Math.round(width * (rows === 3 ? 0.8 : (rows >= 4 ? 0.78 : 0.62)));
  const pw = width / cols; const ph = height / rows;
  const image = sceneCanvas(source, width, height);
  const frame = h('div', { class: 'puzzle-frame', style: { width: `${width}px`, height: `${height}px`, left: '4px', top: '4px' } });
  area.style.height = `${height + rows * (ph + 6) + 40}px`;
  area.replaceChildren(frame);
  let placed = 0;
  const slots = shuffle(Array.from({ length: safePieces }, (_, i) => i));
  for (let i = 0; i < safePieces; i += 1) {
    const r = Math.floor(i / cols); const c = i % cols;
    const piece = document.createElement('canvas');
    piece.width = Math.round(pw); piece.height = Math.round(ph);
    piece.getContext('2d').drawImage(image, c * pw, r * ph, pw, ph, 0, 0, pw, ph);
    piece.className = 'puzzle-piece';
    const target = { x: 4 + c * pw, y: 4 + r * ph };
    const slot = slots[i];
    const trayCols = cols;
    let x = 4 + (slot % trayCols) * ((width - pw) / Math.max(1, trayCols - 1));
    let y = height + 20 + Math.floor(slot / trayCols) * (ph + 6);
    piece.style.left = `${x}px`; piece.style.top = `${y}px`;
    piece.style.width = `${pw}px`; piece.style.height = `${ph}px`;
    let grab = null;
    piece.onpointerdown = (e) => {
      if (piece.classList.contains('locked')) return;
      grab = { id: e.pointerId, dx: e.clientX - x, dy: e.clientY - y };
      piece.setPointerCapture(e.pointerId); piece.classList.add('dragging');
    };
    piece.onpointermove = (e) => {
      if (!grab || e.pointerId !== grab.id) return;
      x = e.clientX - grab.dx; y = e.clientY - grab.dy;
      piece.style.left = `${x}px`; piece.style.top = `${y}px`;
    };
    piece.onpointerup = (e) => {
      if (!grab || e.pointerId !== grab.id) return;
      grab = null; piece.classList.remove('dragging');
      if (Math.hypot(x - target.x, y - target.y) <= SNAP) {
        x = target.x; y = target.y;
        piece.style.left = `${x}px`; piece.style.top = `${y}px`;
        piece.classList.add('locked');
        placed += 1;
        if (placed === safePieces) onDone();
      }
    };
    piece.style.touchAction = 'none';
    area.append(piece);
  }
}

function b2(ctx) {
  const area = h('div', { class: 'puzzle-area' });
  const modelBox = h('div', { class: 'stack' });
  const result = h('div', { class: 'stack' });
  // === [DEBUT MODIF v10.9-lot-A : Pépite 2 — Exclure les cartes masquées] ===
  const photos = (ctx.cards || []).filter((c) => !c.hidden && c.photo && !String(c.photo.type).includes('gif'));
  // === [FIN MODIF v10.9-lot-A] ===
  const sourceSelect = h('select', {}, SCENES.map((s) => h('option', { value: `e:${s}` }, `${s} Image`)),
    photos.map((c) => h('option', { value: `p:${c.id}` }, `📷 ${c.fr}`)));
  let memory = null;
  const start = async () => {
    if (memory) memory.cleanup();
    result.replaceChildren();
    modelBox.replaceChildren();
    const p = levelParams(levelOf('B.2').currentLevel);
    const stage = p.stage;
    const pieces = p.pieces;
    const value = sourceSelect.value;
    let source = value.slice(2);
    if (value.startsWith('p:')) {
      const card = photos.find((c) => c.id === source);
      source = await createImageBitmap(card.photo);
    }
    let replayed = false;
    const preview = sceneCanvas(source, 220, 150);
    preview.className = 'puzzle-model';
    memory = stage >= 4 ? modelMemory({ stage, model: preview, onReveal: () => { replayed = true; } }) : null;
    modelBox.append(memory ? memory.element : preview);
    buildPuzzle(area, source, pieces, () => {
      speak('Bravo, le puzzle est fini !');
      const alone = h('input', { type: 'checkbox', checked: true });
      result.replaceChildren(praise('Puzzle terminé !'),
        h('label', { class: 'check' }, alone, ' Réalisé seul, sans aide physique'),
        btn('Enregistrer cet essai', async (e) => {
          e.target.disabled = true;
          await rateFromOutcome('B.2', { erred: false, helped: !alone.checked || replayed, prompt: replayed ? 'aide-visuelle' : 'physique' }, { item: `${pieces}p`, meta: { pieces, game: 'puzzle', stage } });
          e.target.textContent = 'Enregistré ✅';
        }, 'primary'));
    });
  };
  requestAnimationFrame(start);
  return h('div', { class: 'stack' }, h('div', { class: 'row center' }, sourceSelect, btn('🔀 Nouveau puzzle', start, 'primary')), modelBox, area, result);
}

// B.3 : modèle 2D à reproduire avec de vrais cubes. Étape 5+ : le modèle se cache (L Q-12).
const CUBE_COLORS = [['#E57373', 'rouge'], ['#64B5F6', 'bleu'], ['#FFD54F', 'jaune'], ['#81C784', 'vert']];
const SHAPES = [['●', 'rond'], ['▲', 'triangle'], ['■', 'carré']];

function b3() {
  const stage = h('div', { class: 'model-stage' });
  let current = '';
  let memory = null;
  let replayed = false;
  const replaceModel = (el, levelStage) => {
    if (memory) memory.cleanup();
    memory = levelStage >= 5 ? modelMemory({ stage: levelStage, model: el, onReveal: () => { replayed = true; } }) : null;
    stage.replaceChildren(memory ? memory.element : el);
  };
  const levelStage = () => levelParams(levelOf('B.3').currentLevel).stage;
  const tower = () => {
    replayed = false;
    const n = 3 + Math.floor(Math.random() * 2);
    const cubes = Array.from({ length: n }, () => pick(CUBE_COLORS));
    current = `tour:${cubes.map((c) => c[1]).join('-')}`;
    replaceModel(h('div', { class: 'tower' }, [...cubes].reverse().map(([color]) => h('div', { class: 'cube', style: { background: color } }))), levelStage());
  };
  const shapes = () => {
    replayed = false;
    const seq = Array.from({ length: 4 }, () => [pick(SHAPES), pick(CUBE_COLORS)]);
    current = `formes:${seq.map(([s, c]) => `${s[1]}-${c[1]}`).join('/')}`;
    replaceModel(h('div', { class: 'shape-seq' }, seq.map(([[glyph], [color]]) => h('span', { style: { color } }, glyph))), levelStage());
  };
  tower();
  return h('div', { class: 'stack' },
    h('p', { class: 'ask' }, L('exCopyCubes')),
    stage,
    h('div', { class: 'row center' }, btn('🧱 Nouvelle tour', tower, 'ghost'), btn('🔺 Suite de formes', shapes, 'ghost')),
    ratingPanel('B.3', { item: () => current, labels: { plus: 'Fidèle ✅', minus: 'Non fidèle 🌱' }, autoHelp: () => replayed }));
}

// B.4 (visuel) et C.4 (réceptif, avec consigne vocale) : « ce qui va avec ».
function pairsExercise(goalId, spoken) {
  return () => trialLoop((next) => {
    const p = levelParams(levelOf(goalId).currentLevel);
    const stage = p.stage;
    const rand = nextTrialRandom(goalId);
    const pair = pick(PAIRS);
    const othersPool = PAIRS.filter((x) => x.id !== pair.id && x.b.fr !== pair.b.fr && x.b.emoji !== pair.b.emoji);
    const want = Math.max(2, Math.min(8, p.choices));
    const picked = pickCloseDistractors(othersPool, {
      count: want - 1, correct: pair, key: (x) => x.id, family: (x) => x.fam, stage, rand,
    });
    const others = picked.map((x) => ({ emoji: x.b.emoji, label: x.b.fr, targetId: x.id, correct: false }));
    const after = h('div', { class: 'row center' });
    const ask = spoken ? L('exShowGoesWith', { word: pair.a.fr }) : L('exWhatGoesWith');
    if (spoken) setTimeout(() => speak(ask, { lang: getActiveLang() }), 300);
    const spokenHidden = spoken && stage >= 4;
    let boardEl = null;
    const modelCard = stage < 4 || !spoken ? bigCard(pair.a.emoji, pair.a.fr) : null;
    const memory = !spoken && stage >= 4 && modelCard ? modelMemory({
      stage, model: modelCard, onReveal: () => { if (boardEl) boardEl.markHelped(); },
    }) : null;
    const board = choiceBoard({
      gameId: goalId,
      targetId: pair.id,
      choices: [{ emoji: pair.b.emoji, label: pair.b.fr, targetId: pair.id, correct: true }, ...others], cols: 3,
      onAnswer: (first, choice, outcome) => {
        if (memory) memory.cleanup();
        rateFromOutcome(goalId, outcome, { item: pair.id, meta: { stage } });
        after.replaceChildren(nextButton(next));
      },
    });
    boardEl = board;
    return h('div', { class: 'stack' },
      spokenHidden
        ? h('p', { class: 'ask' }, btn('🔊', () => speak(ask, { lang: getActiveLang() }), 'ghost tiny'))
        : h('p', { class: 'ask' }, ask, spoken ? btn('🔊', () => speak(ask, { lang: getActiveLang() }), 'ghost tiny') : null),
      spokenHidden ? null : (memory ? memory.element : modelCard),
      board,
      after);
  });
}

// B.5 et B.6 : tri. Un objet bien rangé du premier coup = réussite autonome.
// L Q-14 : boîtes 2,3,3,4,4,5 ; objets par boîte 2,3,3,4,4,4 ; boîtes voisines dès l'étape 3.
const FUNCTION_ORDER = ['manger', 'boire', 'cuire', 'couper', 'écrire', 'peindre', 'laver', 'brosser', 'coiffer', 'essuyer', 'dormir', 's’asseoir', 'ouvrir', 'ranger', 'jouer', 'rouler', 'voler', 'naviguer', 'nager'];
function orderedGroups(useFunctions) {
  if (!useFunctions) return GROUPS;
  const map = new Map(FUNCTIONS.map((f) => [f.id, f]));
  const ordered = FUNCTION_ORDER.map((id) => map.get(id)).filter(Boolean);
  for (const f of FUNCTIONS) if (!ordered.includes(f)) ordered.push(f);
  return ordered;
}
function pickSortGroups(useFunctions, stage, boxes, perBox, rand) {
  const base = orderedGroups(useFunctions);
  const withEnough = base.filter((g) => g.items && g.items.length >= perBox);
  const pool = withEnough.length >= boxes ? withEnough : base.filter((g) => g.items && g.items.length >= 2);
  if (pool.length <= boxes) return pool;
  if (stage <= 2) {
    // Étapes 1-2 : boîtes éloignées dans la liste.
    const step = pool.length / boxes;
    return Array.from({ length: boxes }, (_, i) => pool[Math.min(pool.length - 1, Math.floor(i * step + (step > 1 ? Math.floor(rand() * Math.max(1, step - 1)) : 0)))]);
  }
  // Étape 3+ : fenêtre de boîtes voisines (fruits/légumes, ferme/sauvages…).
  const start = Math.floor(rand() * pool.length);
  return Array.from({ length: boxes }, (_, i) => pool[(start + i) % pool.length]);
}
function sortExercise(goalId, useFunctions) {
  return () => trialLoop((next) => {
    const p = levelParams(levelOf(goalId).currentLevel);
    const stage = p.stage;
    const rand = nextTrialRandom(goalId);
    const tries = new Map();
    const groups = pickSortGroups(useFunctions, stage, p.boxes, p.perBox, rand);
    const perBox = Math.max(1, Math.min(p.perBox, 4));
    const items = groups.flatMap((g) => rSample(rand, g.items, perBox).map((it) => ({ ...it, bin: g.id })));
    const after = h('div', { class: 'row center' });
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, L('exSortBoxes')),
      sorter({
        bins: groups.map((g) => ({ id: g.id, emoji: g.emoji || (g.items[0] && g.items[0].emoji) || '📦', fr: g.label || g.fr })),
        items,
        onPlace: (correct, item) => {
          const key = item.emoji;
          if (!correct) { tries.set(key, true); return; }
          rateFromOutcome(goalId, outcomeFromErrors(tries.get(key) ? 1 : 0), { item: item.bin, meta: { object: item.fr, game: 'tri', stage } });
        },
        onDone: () => { speak('Bravo, tout est rangé !'); after.replaceChildren(praise('Tout est rangé !'), autoNext(next, { delay: 2500 })); },
      }),
      after);
  });
}

export const EXERCISES = {
  'B.1': b1, 'B.2': b2, 'B.3': b3,
  'B.4': pairsExercise('B.4', false),
  'B.5': sortExercise('B.5', true),
  'B.6': sortExercise('B.6', false),
  'C.4': pairsExercise('C.4', true),
};
