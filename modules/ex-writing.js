// ex-writing.js — Section S (+ copie de T.2) : atelier d'écriture sur <canvas> à 3 niveaux et calcul de précision du tracé.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, speech.js, aba.js, widgets.js, trace-sound.js, error-log.js, ex-i18n.js, consigne-dite.js.
// API exportée : traceScore, writingPad, workshop, copyCanvas, SHAPES, LOWER_LETTERS, EXERCISES.
// État partagé : sonCoupe, la case « Son du tracé » décochée par l'adulte (en mémoire seulement).
// Journal erreurs : essai non enregistré (JS_RUNTIME).
// Tests : tools/test-lot-al-a14.mjs et les e2e généraux.
// Section S (+ copie de T.2) : atelier d'écriture sur <canvas> à 3 niveaux et calcul de précision du tracé.
// Niveau 1 : rail guidé avec flèches · Niveau 2 : pointillés · Niveau 3 : points repères seuls.
import { h, btn, wordDir } from './util.js';
import { speak } from '../speech.js';
import { childName } from './aba.js';
import { rateFromOutcome } from './auto-rating.js';
import { praise } from './widgets.js';
import { humStart, humMove, humStop, sayLetter } from './trace-sound.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { exTx } from './ex-i18n.js';
import { getActiveLang } from './section-i18n.js';
import { consigneDuJeu } from './consigne-dite.js';

const TOLERANCE = 20;
const WIDE_TOLERANCE = 30; // couloir large pour les courbes (tolérance à la dyspraxie fine)
const PASS_SCORE = 70;
// Lot AL (A14-21) : au-delà de cette longueur (en fois le modèle), ce n'est plus un tracé mais un gribouillage.
const MAX_INK = 2.5;
// Modèle dessiné par la police : tolérance et épaisseur du trait, en part de la taille des lettres.
const FONT_TOLERANCE = 0.1;
const FONT_PEN = 0.09;

function arc(cx, cy, rx, ry, from, to, n = 24) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
}

// Lettres capitales en traits (coordonnées 0..1 dans la case).
const LETTERS = {
  A: [[[0.1, 1], [0.5, 0], [0.9, 1]], [[0.28, 0.6], [0.72, 0.6]]],
  B: [[[0.15, 1], [0.15, 0], [0.6, 0], [0.8, 0.12], [0.8, 0.36], [0.6, 0.48], [0.15, 0.48]], [[0.6, 0.48], [0.85, 0.62], [0.85, 0.86], [0.65, 1], [0.15, 1]]],
  C: [arc(0.55, 0.5, 0.4, 0.5, -45, -315)],
  D: [[[0.15, 0], [0.15, 1]], arc(0.15, 0.5, 0.7, 0.5, -90, 90)],
  E: [[[0.85, 0], [0.15, 0], [0.15, 1], [0.85, 1]], [[0.15, 0.5], [0.7, 0.5]]],
  F: [[[0.85, 0], [0.15, 0], [0.15, 1]], [[0.15, 0.5], [0.7, 0.5]]],
  G: [arc(0.55, 0.5, 0.4, 0.5, -45, -360), [[0.55, 0.55], [0.92, 0.55], [0.92, 0.85]]],
  H: [[[0.15, 0], [0.15, 1]], [[0.85, 0], [0.85, 1]], [[0.15, 0.5], [0.85, 0.5]]],
  I: [[[0.5, 0], [0.5, 1]]],
  J: [[[0.75, 0], [0.75, 0.7], ...arc(0.5, 0.7, 0.25, 0.3, 0, 180).slice(1)]],
  K: [[[0.15, 0], [0.15, 1]], [[0.85, 0], [0.15, 0.55]], [[0.35, 0.42], [0.85, 1]]],
  L: [[[0.15, 0], [0.15, 1], [0.85, 1]]],
  M: [[[0.1, 1], [0.1, 0], [0.5, 0.6], [0.9, 0], [0.9, 1]]],
  N: [[[0.15, 1], [0.15, 0], [0.85, 1], [0.85, 0]]],
  O: [arc(0.5, 0.5, 0.38, 0.5, -90, -450, 32)],
  P: [[[0.15, 1], [0.15, 0], [0.6, 0], [0.8, 0.13], [0.8, 0.37], [0.6, 0.5], [0.15, 0.5]]],
  Q: [arc(0.5, 0.5, 0.38, 0.5, -90, -450, 32), [[0.6, 0.7], [0.9, 1]]],
  R: [[[0.15, 1], [0.15, 0], [0.6, 0], [0.8, 0.13], [0.8, 0.37], [0.6, 0.5], [0.15, 0.5]], [[0.45, 0.5], [0.85, 1]]],
  S: [[[0.82, 0.12], [0.6, 0], [0.35, 0], [0.15, 0.15], [0.2, 0.38], [0.5, 0.5], [0.8, 0.62], [0.85, 0.85], [0.65, 1], [0.35, 1], [0.15, 0.88]]],
  T: [[[0.1, 0], [0.9, 0]], [[0.5, 0], [0.5, 1]]],
  U: [[[0.15, 0], [0.15, 0.65], ...arc(0.5, 0.65, 0.35, 0.35, 180, 0).slice(1), [0.85, 0]]],
  V: [[[0.1, 0], [0.5, 1], [0.9, 0]]],
  W: [[[0.05, 0], [0.28, 1], [0.5, 0.4], [0.72, 1], [0.95, 0]]],
  X: [[[0.15, 0], [0.85, 1]], [[0.85, 0], [0.15, 1]]],
  Y: [[[0.1, 0], [0.5, 0.5], [0.9, 0]], [[0.5, 0.5], [0.5, 1]]],
  Z: [[[0.15, 0], [0.85, 0], [0.15, 1], [0.85, 1]]],
};

export const SHAPES = {
  h: { label: '➖ Trait horizontal', strokes: [[[0.1, 0.5], [0.9, 0.5]]] },
  v: { label: '│ Trait vertical', strokes: [[[0.5, 0.1], [0.5, 0.9]]] },
  rond: { label: '⭕ Rond', strokes: [arc(0.5, 0.5, 0.38, 0.38, -90, -450, 40)] },
  zigzag: { label: '⚡ Zigzag', strokes: [[[0.05, 0.7], [0.2, 0.3], [0.35, 0.7], [0.5, 0.3], [0.65, 0.7], [0.8, 0.3], [0.95, 0.7]]] },
  creneaux: { label: '🏰 Créneaux', strokes: [[[0.05, 0.7], [0.05, 0.35], [0.25, 0.35], [0.25, 0.7], [0.45, 0.7], [0.45, 0.35], [0.65, 0.35], [0.65, 0.7], [0.85, 0.7], [0.85, 0.35], [0.95, 0.35]]] },
  boucles: { label: '➰ Boucles', strokes: [Array.from({ length: 97 }, (_, i) => { const t = (i / 96) * 4 * 2 * Math.PI; return [0.1 + (0.8 * i) / 96 + 0.07 * Math.cos(t + Math.PI), 0.55 - 0.18 * Math.abs(Math.sin(t / 2)) + 0.05 * Math.sin(t)]; })] },
  demi: { label: '🌈 Pont (demi-cercle)', strokes: [arc(0.5, 0.65, 0.38, 0.38, 180, 360, 24)] },
  vague: { label: '🌊 Vagues', strokes: [Array.from({ length: 49 }, (_, i) => [0.06 + (0.88 * i) / 48, 0.5 + 0.2 * Math.sin((i / 48) * 4 * Math.PI)])] },
  spirale: { label: '🐌 Spirale', strokes: [Array.from({ length: 73 }, (_, i) => { const t = i / 72; const r = 0.05 + 0.36 * t; const a = t * 5 * Math.PI; return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]; })] },
};


// v7 (Aegon) : 26 lettres minuscules (a–z) en tracés normalisés (zone médiane 0.35..0.82, hampes 0.05, jambages 0.98).
// Lot AL (A14-26) : la boucle de b, d, p et q touche la barre ; les ronds de a, d, g et q tournent comme c et o (sens de l'école).
export const LOWER_LETTERS = {
  a: [arc(0.46, 0.58, 0.28, 0.22, 0, -360, 28), [[0.74, 0.36], [0.74, 0.82]]],
  b: [[[0.24, 0.06], [0.24, 0.82]], arc(0.24, 0.58, 0.52, 0.22, -90, 90, 24)],
  c: [arc(0.56, 0.58, 0.3, 0.22, -45, -315, 24)],
  d: [arc(0.74, 0.58, 0.52, 0.22, -90, -270, 24), [[0.74, 0.06], [0.74, 0.82]]],
  e: [[[0.22, 0.56], [0.78, 0.56]], arc(0.5, 0.58, 0.28, 0.22, 0, -310, 28)],
  f: [...[arc(0.58, 0.22, 0.18, 0.16, 0, -180, 16)], [[0.4, 0.22], [0.4, 0.82]], [[0.22, 0.44], [0.64, 0.44]]],
  g: [arc(0.48, 0.56, 0.26, 0.2, 0, -360, 26), [[0.74, 0.36], [0.74, 0.82], ...arc(0.48, 0.82, 0.26, 0.16, 0, 160, 16).slice(1)]],
  h: [[[0.24, 0.06], [0.24, 0.82]], [[0.24, 0.52], ...arc(0.5, 0.52, 0.26, 0.16, 180, 360, 16).slice(1), [0.76, 0.82]]],
  i: [[[0.5, 0.36], [0.5, 0.82]], arc(0.5, 0.2, 0.04, 0.04, 0, 360, 10)],
  j: [[[0.56, 0.36], [0.56, 0.82], ...arc(0.38, 0.82, 0.18, 0.15, 0, 160, 14).slice(1)], arc(0.56, 0.2, 0.04, 0.04, 0, 360, 10)],
  k: [[[0.26, 0.06], [0.26, 0.82]], [[0.72, 0.38], [0.26, 0.6]], [[0.42, 0.52], [0.76, 0.82]]],
  l: [[[0.48, 0.06], [0.48, 0.74], [0.62, 0.82]]],
  m: [[[0.14, 0.36], [0.14, 0.82]], [[0.14, 0.5], ...arc(0.32, 0.5, 0.18, 0.14, 180, 360, 14).slice(1), [0.5, 0.82]], [[0.5, 0.5], ...arc(0.68, 0.5, 0.18, 0.14, 180, 360, 14).slice(1), [0.86, 0.82]]],
  n: [[[0.24, 0.36], [0.24, 0.82]], [[0.24, 0.52], ...arc(0.5, 0.52, 0.26, 0.16, 180, 360, 16).slice(1), [0.76, 0.82]]],
  o: [arc(0.5, 0.58, 0.28, 0.22, -90, -450, 28)],
  p: [[[0.24, 0.36], [0.24, 0.96]], arc(0.24, 0.58, 0.52, 0.22, -90, 90, 24)],
  q: [arc(0.74, 0.58, 0.52, 0.22, -90, -270, 24), [[0.74, 0.36], [0.74, 0.96]]],
  r: [[[0.28, 0.36], [0.28, 0.82]], [[0.28, 0.52], ...arc(0.52, 0.52, 0.24, 0.16, 180, 320, 14).slice(1)]],
  s: [[[0.72, 0.42], [0.52, 0.36], [0.3, 0.42], [0.32, 0.54], [0.68, 0.62], [0.7, 0.76], [0.48, 0.82], [0.26, 0.76]]],
  t: [[[0.48, 0.14], [0.48, 0.78], [0.66, 0.82]], [[0.26, 0.38], [0.7, 0.38]]],
  u: [[[0.24, 0.36], [0.24, 0.66], ...arc(0.5, 0.66, 0.26, 0.16, 180, 0, 16).slice(1), [0.76, 0.36], [0.76, 0.82]]],
  v: [[[0.2, 0.36], [0.5, 0.82], [0.8, 0.36]]],
  w: [[[0.1, 0.36], [0.3, 0.82], [0.5, 0.5], [0.7, 0.82], [0.9, 0.36]]],
  x: [[[0.22, 0.36], [0.78, 0.82]], [[0.78, 0.36], [0.22, 0.82]]],
  y: [[[0.22, 0.36], [0.5, 0.76]], [[0.78, 0.36], [0.32, 0.96]]],
  z: [[[0.22, 0.38], [0.78, 0.38], [0.22, 0.82], [0.78, 0.82]]],
};

const cleanWord = (word, preserveCase = false) => {
  const norm = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return preserveCase ? norm.replace(/[^A-Za-z]/g, '') : norm.toUpperCase().replace(/[^A-Z]/g, '');
};

function densify(polyline, step = 4) {
  const out = [];
  for (let i = 0; i < polyline.length - 1; i += 1) {
    const [x1, y1] = polyline[i]; const [x2, y2] = polyline[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / step));
    for (let k = 0; k < n; k += 1) out.push([x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n]);
  }
  out.push(polyline[polyline.length - 1]);
  return out;
}

function layout(spec, width) {
  if (spec.word) {
    const preserve = Boolean(spec.preserveCase || /^[a-z]+$/.test(spec.word));
    const letters = [...cleanWord(spec.word, preserve)];
    const bw = Math.min(110, (width - 20) / Math.max(1, letters.length));
    const bh = bw * 1.25;
    const left = (width - letters.length * bw) / 2;
    const boxes = letters.map((letter, i) => ({
      x: left + i * bw, y: 14, w: bw, h: bh, letter,
      strokes: LOWER_LETTERS[letter] || LETTERS[letter.toUpperCase()] || [],
    }));
    return { height: bh + 28, boxes };
  }
  const size = Math.min(width - 20, 300);
  return { height: size + 20, boxes: [{ x: (width - size) / 2, y: 10, w: size, h: size, strokes: spec.strokes }] };
}

// Lot AE : lettres et mots arabes. Les lettres s'attachent : le modèle est le vrai mot écrit par la police
// du téléphone, et la précision compare le doigt aux points de ce modèle (même seuil que les autres tracés).
// Lot AL (A14-22) : même chemin pour toute lettre que nos traits ne savent pas dessiner (tifinagh, chinois, cyrillique, œ…) :
// avant, le modèle était vide et chaque essai était noté « non réussi ».
const letterCount = (word) => (String(word).normalize('NFC').match(/\p{L}/gu) || []).length;
export const drawnByFont = (spec) => Boolean(spec.word && letterCount(spec.word) && letterCount(spec.word) !== cleanWord(spec.word, true).length);
const FONT = (size) => `400 ${Math.round(size)}px "Noto Naskh Arabic", "Geeza Pro", "Noto Sans Arabic", Tahoma, sans-serif`;
function arabicModel(word, width) {
  let size = Math.min(150, (width - 30) / Math.max(1, word.length * 0.5));
  const plan = document.createElement('canvas');
  const g = plan.getContext('2d', { willReadFrequently: true });
  g.font = FONT(size);
  const wide = g.measureText(word).width;
  if (wide > width - 20) size *= (width - 20) / wide; // un idéogramme est deux fois plus large qu'une lettre arabe
  const height = Math.round(size * 1.7);
  const font = FONT(size);
  plan.width = width; plan.height = height;
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = wordDir(word);
  g.fillText(word, width / 2, height / 2);
  const data = g.getImageData(0, 0, width, height).data;
  const points = [];
  for (let y = 0; y < height; y += 6) for (let x = 0; x < width; x += 6) if (data[(y * width + x) * 4 + 3] > 120) points.push([x, y]);
  return { height, font, points, size };
}
function drawArabicGuide(g, word, model, width, level) {
  g.save();
  g.font = model.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = wordDir(word);
  if (level === 1) { g.fillStyle = 'rgba(79,195,184,.45)'; g.fillText(word, width / 2, model.height / 2); }
  else if (level === 2) { g.strokeStyle = 'rgba(94,107,102,.8)'; g.lineWidth = 2; g.setLineDash([3, 6]); g.strokeText(word, width / 2, model.height / 2); }
  else { g.fillStyle = 'rgba(67,160,71,.6)'; model.points.filter((_, i) => i % 9 === 0).forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }); }
  g.restore();
}

// Convertit les traits unitaires de chaque case en pixels (marge de 15 %).
function targetStrokes(boxes) {
  return boxes.flatMap((b) => b.strokes.map((stroke) => stroke.map(([u, v]) => [b.x + b.w * (0.15 + 0.7 * u), b.y + b.h * (0.1 + 0.8 * v)])));
}

function drawArrow(g, [x1, y1], [x2, y2]) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  g.save(); g.translate(x1, y1); g.rotate(a);
  g.fillStyle = '#1F6F5C';
  g.beginPath(); g.moveTo(14, 0); g.lineTo(2, -7); g.lineTo(2, 7); g.closePath(); g.fill();
  g.restore();
}

// Lot AL (A14-24) : la flèche de départ suit le début du trait (avant : le quatrième point, donc après le virage du E).
export const arrowTarget = (stroke) => stroke.find(([x, y]) => Math.hypot(x - stroke[0][0], y - stroke[0][1]) > 6) || stroke[1] || stroke[0];

function drawGuides(g, strokes, level, tolerance) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const stroke of strokes) {
    if (level === 1) {
      g.strokeStyle = 'rgba(79,195,184,.35)'; g.lineWidth = tolerance * 2 - 6; g.setLineDash([]);
      g.beginPath(); stroke.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      drawArrow(g, stroke[0], arrowTarget(stroke));
    }
    if (level === 2) {
      g.strokeStyle = 'rgba(94,107,102,.7)'; g.lineWidth = 4; g.setLineDash([2, 10]);
      g.beginPath(); stroke.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      g.setLineDash([]);
    }
    g.fillStyle = 'rgba(67,160,71,.25)';
    g.beginPath(); g.arc(stroke[0][0], stroke[0][1], 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#43A047';
    g.beginPath(); g.arc(stroke[0][0], stroke[0][1], 8, 0, Math.PI * 2); g.fill();
    const end = stroke[stroke.length - 1];
    // Étoile dessinée au trait : un émoji peut manquer sur un canvas (iPhone), l'arrivée doit toujours se voir.
    g.fillStyle = '#F2B705'; g.beginPath();
    for (let i = 0; i < 10; i += 1) { const r = i % 2 ? 5 : 12; const a = (Math.PI * i) / 5 - Math.PI / 2; g.lineTo(end[0] + r * Math.cos(a), end[1] + r * Math.sin(a)); }
    g.closePath(); g.fill();
  }
}

const nearest = (point, points) => points.reduce((best, p) => Math.min(best, Math.hypot(p[0] - point[0], p[1] - point[1])), Infinity);

// Précision = part du tracé proche du modèle ; couverture = part du modèle parcourue. Score = le plus faible des deux.
export function traceScore(target, user, tolerance = TOLERANCE) {
  if (!user.length || !target.length) return 0;
  const precision = user.filter((p) => nearest(p, target) <= tolerance).length / user.length;
  const coverage = target.filter((p) => nearest(p, user) <= tolerance).length / target.length;
  return Math.round(100 * Math.min(precision, coverage));
}

// Lot AL (A14-21) : longueur utile d'un tracé, mesurée par pas de `step` pixels : une main qui tremble n'allonge pas son trait.
export function strokeLength(stroke, step = 1) {
  let total = 0;
  let last = stroke[0];
  for (const p of stroke) {
    const d = Math.hypot(p[0] - last[0], p[1] - last[1]);
    if (d >= step) { total += d; last = p; }
  }
  return total;
}
// Part gardée de la note : 1 jusqu'à MAX_INK fois la longueur du modèle, puis elle baisse (gribouillage).
export const inkShare = (model, ink) => (model > 0 && ink > MAX_INK * model ? (MAX_INK * model) / ink : 1);
// Part des lettres où le doigt est monté et descendu d'au moins la moitié de la hauteur du modèle : un trait tout droit
// couvrait « adam » à 92 %, parce que les minuscules sont basses. Un modèle plat (trait horizontal) ne compte pas.
export function heightShare(boxes, points) {
  const span = (ys) => (ys.length ? Math.max(...ys) - Math.min(...ys) : 0);
  const tall = boxes.map((b) => ({ b, want: span(b.strokes.flat().map(([, v]) => v)) * 0.8 * b.h })).filter(({ b, want }) => want > 0.15 * b.h);
  const followed = tall.filter(({ b, want }) => span(points.filter(([x]) => x >= b.x && x <= b.x + b.w).map(([, y]) => y)) >= want / 2);
  return tall.length ? followed.length / tall.length : 1;
}

// spec : { strokes } pour une forme, ou { word } pour copier un mot.
export function writingPad(spec, level, tolerance = TOLERANCE, { sound = () => false } = {}) {
  const canvas = h('canvas', { class: 'write-pad' });
  const user = [];
  let strokes = [];
  let boxes = [];
  let lastLetterBox = -1;
  let target = [];
  let current = null;
  let ready = false;
  let arabic = null; // modèle dessiné par la police (arabe, tifinagh, chinois…)
  let padWidth = 340;
  let tol = tolerance;
  let modelLength = 0;
  let finger = null; // Lot AL (A14-23) : le doigt qui écrit ; la paume et les autres doigts ne comptent pas
  let lastMove = 0;
  let inkCount = 0;
  let watch = 0;
  const setup = () => {
    const width = Math.min(canvas.parentElement ? canvas.parentElement.clientWidth : 340, 560) || 340;
    padWidth = width;
    arabic = drawnByFont(spec) ? arabicModel(spec.word, Math.round(width)) : null;
    const laid = arabic ? { height: arabic.height, boxes: [] } : layout(spec, width);
    const { height } = laid;
    boxes = laid.boxes;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr; canvas.height = height * dpr;
    canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    strokes = targetStrokes(boxes);
    target = arabic ? arabic.points : strokes.flatMap((s) => densify(s));
    // Lot AL (A14-21) : la tolérance suit la taille des lettres. Fixe, elle acceptait un simple trait pour un long prénom.
    if (arabic) tol = Math.max(8, Math.min(tolerance, arabic.size * FONT_TOLERANCE));
    else tol = boxes[0]?.letter ? Math.max(8, Math.min(tolerance, boxes[0].w * 0.25)) : tolerance;
    modelLength = arabic ? (target.length * 36) / (arabic.size * FONT_PEN) : strokes.reduce((sum, s) => sum + strokeLength(s), 0);
    ready = true;
    redraw();
  };
  const redraw = () => {
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (arabic) drawArabicGuide(g, spec.word, arabic, padWidth, level); else drawGuides(g, strokes, level, tol);
    g.strokeStyle = '#1F6F5C'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
    for (const line of [...user, current].filter(Boolean)) {
      g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    }
  };
  const point = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.style.touchAction = 'none';
  // v10.38 : son du tracé (hauteur selon le doigt) et son de la lettre à l'entrée dans chaque lettre.
  const soundAt = ([x, y], start) => {
    if (!sound()) return;
    if (arabic) { // Lot AL (A03-27) : une lettre seule est dite aussi quand la police la dessine
      humMove(y / arabic.height);
      if (start && letterCount(spec.word) === 1) sayLetter(spec.word);
      return;
    }
    const i = boxes.findIndex((b) => x >= b.x && x <= b.x + b.w);
    const box = boxes[i];
    if (box) humMove((y - box.y) / box.h);
    if (box && box.letter && (start || i !== lastLetterBox)) { lastLetterBox = i; sayLetter(box.letter); }
  };
  // Lot N3 : sur iPhone (WebKit), setPointerCapture peut être refusé. Le tracé doit marcher
  // quand même : sans cela, l'enfant dessine à l'écran et rien n'est enregistré.
  // Lot AL (A14-28) : un toucher interrompu par le téléphone garde le trait déjà fait, comme un doigt levé.
  const endStroke = () => {
    clearInterval(watch); watch = 0;
    if (current) { user.push(current); inkCount += 1; }
    current = null; finger = null; humStop(); redraw();
  };
  const now = () => performance.now();
  canvas.onpointerdown = (e) => {
    if (!ready) setup();
    if (finger !== null && current) {
      // Un deuxième appui pendant le trait : la paume, on l'ignore. Sauf si le premier appui n'a pas bougé (c'était lui
      // la paume), ou s'il ne donne plus signe de vie depuis 1,5 s (doigt levé sans que le téléphone le dise).
      const still = strokeLength(current, 8) === 0;
      if (e.pointerId !== finger && !still && now() - lastMove < 1500) return;
      if (e.pointerId !== finger && still) current = null; else endStroke();
    }
    try { canvas.setPointerCapture(e.pointerId); } catch (error) { void error; /* WebKit : capture refusée, le tracé continue */ }
    finger = e.pointerId;
    lastMove = now();
    current = [point(e)];
    if (sound()) { humStart(); soundAt(current[0], true); }
    // Lot AL (A14-27) : écran quitté le doigt posé, le son s'arrête avec la zone de dessin.
    clearInterval(watch);
    watch = setInterval(() => { if (!canvas.isConnected) { clearInterval(watch); humStop(); } }, 200);
  };
  canvas.onpointermove = (e) => { if (!current || e.pointerId !== finger) return; lastMove = now(); const pt = point(e); current.push(pt); soundAt(pt, false); redraw(); };
  canvas.onpointerup = (e) => { if (e.pointerId === finger) endStroke(); };
  canvas.onpointercancel = canvas.onpointerup;
  requestAnimationFrame(setup);
  return {
    element: canvas,
    clear: () => { user.length = 0; redraw(); },
    score: () => {
      const points = user.flatMap((s) => densify(s.length > 1 ? s : [s[0], s[0]]));
      return Math.round(traceScore(target, points, tol)
        * inkShare(modelLength, user.reduce((sum, s) => sum + strokeLength(s, 2 * tol), 0))
        * (0.3 + 0.7 * heightShare(boxes, points)));
    },
    hasInk: () => user.length > 0,
    // Lot AL (A14-20) : nombre de traits posés depuis l'ouverture (« Effacer » ne le remet pas à zéro).
    // Même nombre qu'à la dernière vérification = même tracé, donc pas un nouvel essai.
    inkCount: () => inkCount,
    hasModel: () => target.length > 0,
  };
}

const NOT_SAVED = 'L’essai n’a pas pu être noté. On réessaie.';
// 11.07 (réponse 2) : la consigne des jeux d'écriture (S.1 à S.5, Z.4), la même pour les traits, les lettres et les mots.
const CONSIGNE = 'Suis le trait avec ton doigt.';
let sonCoupe = false; // case « Son du tracé » décochée par l'adulte : gardée quand le niveau monte, et la consigne ne part plus seule
const NO_MODEL = 'La mesure n’est pas possible pour ce mot sur ce téléphone. L’adulte regarde le tracé.';
// Écran d'écriture : choix du modèle, du niveau, puis vérification.
export function workshop({ goalId, options, plusFromLevel, tolerance = TOLERANCE }) {
  let option = options[0];
  let level = 1;
  const holder = h('div', { class: 'pad-holder' });
  const result = h('div');
  const model = h('div', { class: 'model-word', translate: 'no' });
  let pad = null;
  let checked = 0; // traits déjà vérifiés
  let passed = false;
  const soundBox = h('input', { type: 'checkbox', checked: !sonCoupe, 'aria-label': 'Son pendant le tracé', onchange: (e) => { sonCoupe = !e.target.checked; } });
  const ecrire = consigneDuJeu({ muet: () => !soundBox.checked });
  const build = () => {
    pad = writingPad(option.spec(), level, tolerance, { sound: () => soundBox.checked });
    holder.replaceChildren(pad.element);
    result.replaceChildren();
    checked = 0; passed = false;
    // Lot AL (A14-25) : le grand modèle suit le mot choisi.
    const word = option.spec().word || '';
    model.textContent = word; model.hidden = !word; model.dir = wordDir(word);
  };
  const check = async () => {
    if (!pad?.hasInk()) { result.replaceChildren(h('p', { class: 'note' }, 'Trace d’abord avec le doigt.')); return; }
    // Lot AL (A14-20) : un tracé = un essai, quel que soit le nombre de touchers sur « Vérifier ».
    if (passed || pad.inkCount() === checked) return;
    checked = pad.inkCount();
    const used = pad;
    const again = btn('✏️ Nouveau tracé', build, 'primary');
    if (!pad.hasModel()) { result.replaceChildren(h('p', { class: 'note' }, NO_MODEL), again); return; } // A14-22 : rien à mesurer, rien à noter
    const score = pad.score();
    const ok = score >= PASS_SCORE;
    passed = ok;
    // L'enfant a sa réponse tout de suite, avant l'écriture dans la mémoire du téléphone.
    if (ok) speak('Bravo, beau tracé !');
    result.replaceChildren(ok ? praise(`Précision ${score} %`) : h('p', { class: 'note' }, `Précision ${score} %. On recommence doucement.`), again);
    if (!goalId) return;
    // Lot N1 : le tracé est mesuré par le canvas, sans geste de l'adulte.
    // Un palier encore guidé (rail, pointillés) compte comme une aide visuelle.
    const outcome = ok
      ? { erred: false, helped: level < plusFromLevel, prompt: 'aide-visuelle' }
      : { erred: true, helped: false, errors: 1 };
    try {
      await rateFromOutcome(goalId, outcome, { item: option.id, meta: { level, precision: score, outil: 'atelier-ecriture' } });
    } catch {
      // Lot AL (A14-82) : l'adulte sait que l'essai manque ; « Vérifier » peut l'enregistrer à nouveau.
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_ecriture_essai_non_ecrit', { module: 'modules/ex-writing.js', sev: 'error' });
      if (pad === used) { checked = 0; passed = false; again.before(h('p', { class: 'note note-warn', role: 'status' }, NOT_SAVED)); }
    }
  };
  const optionSelect = h('select', { onchange: (e) => { option = options[e.target.selectedIndex] || options[0]; build(); } }, options.map((o) => h('option', { value: o.id }, o.label)));
  const levelSelect = h('select', { onchange: (e) => { level = Number(e.target.value); build(); } },
    h('option', { value: 1 }, '1. Rail guidé avec flèches'), h('option', { value: 2 }, '2. Pointillés'), h('option', { value: 3 }, '3. Points repères seuls'));
  requestAnimationFrame(build);
  return h('div', { class: 'stack' },
    goalId ? ecrire(exTx(CONSIGNE, getActiveLang())) : null, // T.2 a déjà sa consigne : le mot à écrire
    h('div', { class: 'row center wrap' }, optionSelect, levelSelect, h('label', { class: 'check' }, soundBox, ' 🔊 Son du tracé')),
    model,
    holder,
    h('div', { class: 'row center' }, btn('🧽 Effacer', () => { pad?.clear(); passed = false; result.replaceChildren(); }, 'ghost'), btn('✔ Vérifier', check, 'primary')),
    result);
}

const shapeOption = (id) => ({ id, label: SHAPES[id].label, spec: () => ({ strokes: SHAPES[id].strokes }) });

// Utilisé aussi par T.2 (copie sous modèle, sans cotation automatique).
export function copyCanvas(word) {
  return workshop({ goalId: null, options: [{ id: 'mot', label: word, spec: () => ({ word }) }], plusFromLevel: 2 });
}

export const EXERCISES = {
  'S.1': () => workshop({ goalId: 'S.1', options: [shapeOption('h'), shapeOption('v')], plusFromLevel: 3 }),
  'S.2': () => workshop({ goalId: 'S.2', options: [shapeOption('rond'), shapeOption('demi'), shapeOption('vague'), shapeOption('spirale')], plusFromLevel: 2, tolerance: WIDE_TOLERANCE }),
  'S.3': () => workshop({ goalId: 'S.3', options: [{ id: 'prenom', label: 'Prénom', spec: () => ({ word: childName() }) }], plusFromLevel: 2 }),
};
