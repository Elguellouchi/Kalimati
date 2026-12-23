// Audit « zéro rouge » de la production Kalimati (lot design A).
// Usage : node tools/audit-zero-red.mjs
//
// Rouge « perçu » : teinte 0–18° ou 340–360°, saturation > 22 %, luminosité 18–88.
// Le rouge est interdit partout : interface, thèmes, messages, exercices.
// Seules exceptions : les couleurs qui REPRÉSENTENT un objet ou une couleur nommée
// (une pomme rouge, la couleur « rouge » à apprendre, des joues). Elles sont listées
// fichier par fichier ci-dessous, avec leur raison, et restent visibles dans le rapport.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

// Fichiers de contenu : leurs couleurs décrivent un objet ou enseignent une couleur.
const CONTENT_FILES = new Map([
  ['modules/visuals.js', 'pictogrammes (pomme, ballon, chaussure) et teints du visage'],
  ['modules/friends.js', 'teints et vêtements des personnages'],
  ['modules/nour.js', 'joues du personnage Nour'],
  ['modules/clinique.js', 'nuancier des couleurs à nommer'],
  ['modules/ex-next.js', 'nuancier des couleurs à nommer'],
  ['modules/ex-autonomy.js', 'nuancier des couleurs à nommer'],
  ['modules/ex-online.js', 'nuancier des couleurs à nommer'],
  ['modules/ex-visual.js', 'nuancier des couleurs à nommer'],
]);

function rgbToHsl(red, green, blue) {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return { h, s: s * 100, l: l * 100 };
}

// Lot AL (A23-24) : le contrôle ne lisait que style.css, app.js, index.html et modules/, et seulement #RRVVBB. Il lit
// maintenant toutes les feuilles et tous les programmes livrés, et toutes les façons d'écrire une couleur.
const list = (dir, re) => readdirSync(path.join(root, dir)).filter((f) => re.test(f)).map((f) => (dir === '.' ? f : `${dir}/${f}`));
const files = [
  ...list('.', /\.(?:js|css|html)$/),
  ...list('css', /\.css$/),
  ...list('modules', /\.js$/),
  ...list('decouvrir', /\.(?:html|css)$/),
  'decouvrir/ar/index.html',
  'manifest.webmanifest',
];

// Un nom de couleur ne compte que dans un style (« color: red », fill="red") : 'red' est aussi le nom d'une zone des émotions.
const NOM_ROUGE = /(?<=(?:color|background|fill|stroke|border|shadow|outline)[\w-]*['"]?\s*[:=]\s*['"]?(?:[^;'"{}\n]*\s)?)(?:red|darkred|firebrick|crimson|indianred|tomato|orangered)(?![\w-])/;
const COULEUR = new RegExp(`#[0-9a-fA-F]{3,8}(?![\\w-])|rgba?\\([^)]*\\)|hsla?\\([^)]*\\)|${NOM_ROUGE.source}`, 'gi');

/** La couleur écrite, en teinte, saturation et luminosité. null : ce n'est pas une couleur (« #abc12 », variable…). */
function toHsl(text) {
  if (text.startsWith('#')) {
    const hex = text.slice(1);
    if (![3, 4, 6, 8].includes(hex.length)) return null;
    const full = hex.length < 6 ? [...hex.slice(0, 3)].map((c) => c + c).join('') : hex;
    return rgbToHsl(...[0, 2, 4].map((k) => parseInt(full.slice(k, k + 2), 16)));
  }
  const n = (text.match(/-?[\d.]+%?/g) || []).map((v) => (v.endsWith('%') && /^rgb/i.test(text) ? parseFloat(v) * 2.55 : parseFloat(v)));
  if (/^rgb/i.test(text)) return n.length >= 3 ? rgbToHsl(...n) : null;
  if (/^hsl/i.test(text)) return n.length >= 3 ? { h: ((n[0] % 360) + 360) % 360, s: n[1], l: n[2] } : null;
  return { h: 0, s: 100, l: 50 };
}

let problems = 0;
let checked = 0;
const content = new Map();

for (const file of files) {
  for (const text of read(file).match(COULEUR) || []) {
    const hsl = toHsl(text);
    if (!hsl) continue;
    checked += 1;
    const { h, s, l } = hsl;
    const red = (h <= 18 || h >= 340) && s > 22 && l > 18 && l < 88;
    if (!red) continue;
    if (CONTENT_FILES.has(file)) {
      content.set(file, (content.get(file) || 0) + 1);
      continue;
    }
    problems += 1;
    console.log(`ROUGE ${file} ${text} h=${h.toFixed(1)} s=${s.toFixed(0)} l=${l.toFixed(0)}`);
  }
}
if (checked < 500) { console.error(`${checked} couleurs lues seulement : le contrôle n'a presque rien vu.`); process.exit(1); }

console.log(`\n${checked} couleurs analysées dans ${files.length} fichiers.`);
if (content.size) {
  console.log('Couleurs de contenu autorisées (objets, couleurs nommées, teints) :');
  for (const [file, count] of content) console.log(`  ${file} : ${count} — ${CONTENT_FILES.get(file)}`);
}
console.log(`Rouges non autorisés : ${problems}`);
process.exit(problems ? 1 : 0);
