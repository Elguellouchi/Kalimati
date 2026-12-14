// Lot M : thème « Sapin & Miel », repris du site public de Kalimati.
// Contrôles sans navigateur :
// 1. La feuille css/lot-m-site.css existe, est chargée par index.html (en dernier) et mise en cache par sw.js.
// 2. Aucun rouge, et chaque couleur est expliquée dans docs/design/palette.md.
// 3. Les couples texte / fond principaux gardent un contraste d'au moins 4,5:1.
// 4. Aucune animation ajoutée ; le mouvement réduit est respecté.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const FILE = 'css/lot-m-site.css';

// ---------- 1. Fichier, ordre de chargement, cache hors ligne ----------
assert.ok(fs.existsSync(path.join(ROOT, FILE)), `${FILE} doit exister`);
const html = read('index.html');
const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
assert.equal(links.at(-1), FILE, `${FILE} doit être la dernière feuille chargée`);
assert.match(read('sw.js'), /'\.\/css\/lot-m-site\.css'/, `${FILE} doit être dans le précache de sw.js`);
const css = read(FILE);

// ---------- 2. Zéro rouge + palette expliquée ----------
const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255);
const hsl = (hex) => {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  return { h, s: (d ? d / (1 - Math.abs(2 * l - 1)) : 0) * 100, l: l * 100 };
};
const palette = read('docs/design/palette.md').toLowerCase();
const hexes = css.match(/#[0-9a-fA-F]{6}\b/g) || [];
assert.ok(hexes.length > 10, 'le thème doit déclarer ses couleurs');
for (const hex of hexes) {
  const { h, s, l } = hsl(hex);
  assert.ok(!((h <= 18 || h >= 340) && s > 22 && l > 18 && l < 88), `${FILE} ne doit pas contenir de rouge (${hex})`);
  assert.ok(palette.includes(hex.toLowerCase()), `${hex} doit être expliqué dans docs/design/palette.md`);
}

// ---------- 3. Contrastes ----------
const lum = (hex) => {
  const [r, g, b] = rgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const PAIRS = [
  ['#183E35', '#F7F8F2', 'encre sapin sur crème'],
  ['#183E35', '#FCFCF7', 'encre sapin sur papier'],
  ['#4F5E57', '#F7F8F2', 'encre douce sur crème'],
  ['#4F5E57', '#FCFCF7', 'encre douce sur papier'],
  ['#F7F8F2', '#183E35', 'texte crème sur pastille sapin'],
  ['#183E35', '#E7B954', 'sapin sur bouton miel'],
  ['#5C4613', '#F5E9C8', 'encre miel sur miel pâle'],
  ['#183E35', '#E3ECE4', 'tuile Parler'],
  ['#1E3D44', '#E1EAEA', 'tuile Ma journée'],
  ['#5A4626', '#EFE8DA', 'tuile Émotions'],
  ['#F1F2EA', '#14211D', 'sombre : texte sur fond'],
  ['#B8C2BA', '#1C2B26', 'sombre : encre douce sur carte'],
  ['#10201A', '#A8DCCB', 'sombre : texte sur pastille'],
  ['#F1DCA6', '#3A3325', 'sombre : tuile Jeux'],
  ['#D3E2EA', '#22303A', 'sombre : tuile Ma journée'],
  ['#EBDCC6', '#33291F', 'sombre : tuile Émotions'],
];
for (const [fg, bg, name] of PAIRS) {
  assert.ok(css.includes(fg) && css.includes(bg), `${name} : les deux couleurs doivent être dans le thème`);
  assert.ok(ratio(fg, bg) >= 4.5, `${name} : contraste ${ratio(fg, bg).toFixed(2)} < 4,5`);
}
// Le contour de focus se voit sur le crème (≥ 3:1).
assert.ok(ratio('#9B700D', '#F7F8F2') >= 3, 'le contour de focus doit se voir sur le crème');

// ---------- 4. Aucun mouvement ajouté ----------
assert.doesNotMatch(css, /@keyframes|animation\s*:/, 'le thème ne doit ajouter aucune animation');
assert.match(css, /prefers-reduced-motion: reduce/, 'le thème respecte le mouvement réduit du téléphone');
assert.match(css, /motion-reduced/, 'le thème respecte le réglage « mouvement réduit »');
// Seul le thème Doux change : les autres thèmes gardent leurs couleurs.
assert.doesNotMatch(css, /data-theme="(scolaire|simple|contraste)"/, 'les thèmes Scolaire, Simple et Contraste ne sont pas touchés');

console.log('✅ Lot M : thème Sapin & Miel chargé en dernier, mis en cache, zéro rouge, palette expliquée, contrastes ≥ 4,5:1, aucun mouvement.');
