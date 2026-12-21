// puzzle-scene.js — Lot AD : image d'un puzzle (dessin emoji ou photo) et ses pièces.
// Sur iPhone (WebKit de l'appli), un emoji écrit sur un <canvas> peut rester invisible : dans le build 1098.7,
// les pièces du puzzle sortaient vides (seul le dégradé de fond était peint), alors que l'aperçu, fait en SVG
// dans la page, s'affichait. Le dessin emoji passe donc par la page (SVG) pour l'image et pour chaque pièce.
// Une photo (ImageBitmap) reste découpée sur <canvas> : drawImage d'une image marche partout.
// Dépendances : aucune.
// API exportée : isBitmap, sceneNode, pieceNode.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ad.mjs (L AD-09), tools/e2e/lot-q-niveaux-exercices.spec.mjs (nombre de pièces).
const SVG_NS = 'http://www.w3.org/2000/svg';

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

// Dessin emoji : dégradé doux et emoji au centre, en SVG dans la page (jamais sur un canvas).
function emojiScene(emoji, width, height) {
  const box = document.createElement('div');
  box.className = 'puzzle-scene';
  Object.assign(box.style, {
    width: `${width}px`, height: `${height}px`, position: 'relative', overflow: 'hidden',
    background: 'linear-gradient(#CDEFEA, #FFF3D6)',
  });
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(width)); svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.style.display = 'block';
  const text = document.createElementNS(SVG_NS, 'text');
  text.setAttribute('x', String(width / 2));
  text.setAttribute('y', String(height / 2 + height * 0.04));
  text.setAttribute('font-size', String(Math.round(height * 0.7)));
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('dominant-baseline', 'central');
  text.textContent = emoji;
  svg.append(text);
  box.append(svg);
  return box;
}

// Image entière du puzzle (aperçu, modèle) : canvas pour une photo, SVG pour un emoji.
export function sceneNode(source, width, height) {
  return isBitmap(source) ? photoCanvas(source, width, height) : emojiScene(String(source || '❔'), width, height);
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
  const inner = emojiScene(String(source || '❔'), width, height);
  Object.assign(inner.style, { position: 'absolute', left: `${-c * pw}px`, top: `${-r * ph}px`, pointerEvents: 'none' });
  piece.append(inner);
  return piece;
}
