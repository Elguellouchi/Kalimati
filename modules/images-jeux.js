// images-jeux.js — Lot AE : la même image libre partout, y compris dans les dessins des jeux.
// Avant, les jeux écrivaient l'emoji du téléphone (⭐ pour « étoile de mer ») au lieu du pictogramme choisi pour le mot.
// Dépendances : util.js, visuals.js.
// API exportée : asPicture, drawMark, gameSvg, gameTile.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ae.mjs.
import { h, escapeHtml, svgNode } from './util.js';
import { freePicture } from './visuals.js';

// Accepte un emoji seul ou un mot du catalogue ({ emoji, fr }). `mot` : le mot du catalogue quand `fr` porte déjà sa traduction.
export const asPicture = (item) => (item && typeof item === 'object' ? { emoji: item.emoji || '❔', word: item.mot || item.fr || item.label || '' } : { emoji: String(item || '❔'), word: '' });

// Dessin centré en (x, y) dans un SVG : le pictogramme, sinon l'emoji. `size` = taille de l'emoji équivalent.
export function drawMark(item, x, y, size) {
  const { emoji, word } = asPicture(item);
  const src = freePicture(emoji, word);
  if (!src) return `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" dominant-baseline="central">${escapeHtml(emoji)}</text>`;
  const side = Math.round(size * 1.35); // les pictogrammes ont une marge que les emojis n'ont pas
  return `<image href="${escapeHtml(src)}" x="${x - side / 2}" y="${y - side / 2}" width="${side}" height="${side}" data-emoji="${escapeHtml(emoji)}" data-size="${size}"/>`;
}

// Image absente (hors ligne, fichier manquant) : l'emoji reprend sa place, jamais une case vide.
export function gameSvg(markup) {
  const node = svgNode(markup);
  node.querySelectorAll('image[data-emoji]').forEach((img) => {
    img.addEventListener('error', () => {
      const half = Number(img.getAttribute('width')) / 2;
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      Object.entries({ x: Number(img.getAttribute('x')) + half, y: Number(img.getAttribute('y')) + half, 'font-size': img.dataset.size, 'text-anchor': 'middle', 'dominant-baseline': 'central' })
        .forEach(([k, v]) => text.setAttribute(k, String(v)));
      text.textContent = img.dataset.emoji;
      img.replaceWith(text);
    }, { once: true });
  });
  return node;
}

// Case de jeu : fond (ou aucun) + dessin.
export function gameTile(item, { bg = '', size = 120, x = 100, y = 100, cls = '' } = {}) {
  const box = h('span', { class: `visual concept-visual ${cls}`.trim() });
  box.append(gameSvg(`<svg viewBox="0 0 200 200" aria-hidden="true">${bg ? `<rect width="200" height="200" rx="34" fill="${bg}"/>` : ''}${drawMark(item, x, y, size)}</svg>`));
  return box;
}
