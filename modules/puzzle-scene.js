// puzzle-scene.js — Lot AD : image d'un puzzle (dessin emoji ou photo) et ses pièces.
// Sur iPhone (WebKit de l'appli), un emoji écrit sur un <canvas> peut rester invisible : dans le build 1098.7,
// les pièces du puzzle sortaient vides (seul le dégradé de fond était peint), alors que l'aperçu, fait en SVG
// dans la page, s'affichait. Le dessin emoji passe donc par la page (SVG) pour l'image et pour chaque pièce.
// Une photo (ImageBitmap) reste découpée sur <canvas> : drawImage d'une image marche partout.
// Dépendances : images-jeux.js.
// API exportée : isBitmap, sceneNode, pieceNode.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ad.mjs (L AD-09), tools/e2e/lot-q-niveaux-exercices.spec.mjs (nombre de pièces).
import { drawMark, gameSvg } from './images-jeux.js';

export const isBitmap = (source) => typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap;

function photoCanvas(bitmap, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d');
  const scale = Math.max(width / bitmap.width, height / bitmap.height);
  const w = bitmap.width * scale; const hgt = bitmap.height * scale;
  g.drawImage(bitmap, (width - w) / 2, (height - hgt) / 2, w, hgt);
  return canvas;
}

// Dessin (pictogramme du mot, sinon emoji) : dégradé doux et emoji au centre, en SVG dans la page (jamais sur un canvas).
// Lot AE : un paysage simple derrière le dessin ; chaque pièce a un détail à elle (avant, plusieurs pièces étaient vides).
function paysage(w, h) {
  const n = (v) => Math.round(v * 10) / 10;
  const c = (x, y, r, fill) => `<circle cx="${n(x * w)}" cy="${n(y * h)}" r="${n(r * h)}" fill="${fill}"/>`;
  const fleur = (x, y, fill) => `${[[0, -1], [1, 0], [0, 1], [-1, 0]].map(([a, b]) => `<circle cx="${n(x * w + a * h * 0.028)}" cy="${n(y * h + b * h * 0.028)}" r="${n(h * 0.024)}" fill="${fill}"/>`).join('')}${c(x, y, 0.018, '#FFD54F')}`;
  return `${c(0.13, 0.17, 0.1, '#FFD54F')}${c(0.8, 0.17, 0.07, '#fff')}${c(0.87, 0.13, 0.09, '#fff')}${c(0.93, 0.18, 0.065, '#fff')}${c(0.45, 0.09, 0.045, '#fff')}${c(0.5, 0.07, 0.06, '#fff')}
    <path d="M0 ${n(h * 0.62)} Q ${n(w * 0.2)} ${n(h * 0.44)} ${n(w * 0.42)} ${n(h * 0.62)} T ${w} ${n(h * 0.5)} V ${h} H 0 Z" fill="#B9DFA6"/>
    <path d="M0 ${n(h * 0.8)} Q ${n(w * 0.5)} ${n(h * 0.68)} ${w} ${n(h * 0.84)} V ${h} H 0 Z" fill="#8CC57A"/>
    ${fleur(0.1, 0.88, '#F48FB1')}${fleur(0.24, 0.94, '#fff')}${fleur(0.78, 0.94, '#90CAF9')}${fleur(0.91, 0.9, '#FFCC80')}${fleur(0.5, 0.95, '#CE93D8')}${c(0.06, 0.6, 0.05, '#5FA35A')}${c(0.94, 0.5, 0.06, '#5FA35A')}`;
}

function emojiScene(emoji, width, height) {
  const box = document.createElement('div');
  box.className = 'puzzle-scene';
  Object.assign(box.style, {
    width: `${width}px`, height: `${height}px`, position: 'relative', overflow: 'hidden',
    background: 'linear-gradient(#CDEFEA, #FFF3D6)',
  });
  const svg = gameSvg(`<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${paysage(width, height)}${drawMark(emoji, width / 2, height * 0.52, Math.round(Math.min(width * 0.72, height * 0.86)))}</svg>`);
  svg.style.display = 'block';
  box.append(svg);
  return box;
}

// Image entière du puzzle (aperçu, modèle) : canvas pour une photo, SVG pour un emoji.
export function sceneNode(source, width, height) {
  return isBitmap(source) ? photoCanvas(source, width, height) : emojiScene(source || '❔', width, height);
}

// Une pièce : la part (colonne c, ligne r) de l'image width × height. scene = sceneNode(source, width, height).
export function pieceNode(source, scene, { c, r, pw, ph, width, height }) {
  if (isBitmap(source)) {
    const piece = document.createElement('canvas');
    piece.width = Math.round(pw); piece.height = Math.round(ph);
    piece.getContext('2d').drawImage(scene, c * pw, r * ph, pw, ph, 0, 0, pw, ph);
    return piece;
  }
  const piece = document.createElement('div');
  piece.style.overflow = 'hidden';
  const inner = emojiScene(source || '❔', width, height);
  Object.assign(inner.style, { position: 'absolute', left: `${-c * pw}px`, top: `${-r * ph}px`, pointerEvents: 'none' });
  piece.append(inner);
  return piece;
}
