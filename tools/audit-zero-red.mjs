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
  ['modules/ex-abc.js', 'nuancier des couleurs à nommer'],
  ['modules/ex-next.js', 'nuancier des couleurs à nommer'],
  ['modules/ex-autonomy.js', 'nuancier des couleurs à nommer'],
  ['modules/ex-online.js', 'nuancier des couleurs à nommer'],
  ['modules/ex-visual.js', 'nuancier des couleurs à nommer'],
]);

function hexToHsl(hex) {
  const m = hex.replace('#', '');
  const r = parseInt(m.slice(0, 2), 16) / 255;
  const g = parseInt(m.slice(2, 4), 16) / 255;
  const b = parseInt(m.slice(4, 6), 16) / 255;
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

const files = [
  'style.css',
  'app.js',
  'index.html',
  ...readdirSync(path.join(root, 'modules')).filter((f) => f.endsWith('.js')).map((f) => `modules/${f}`),
];

let problems = 0;
let checked = 0;
const content = new Map();

for (const file of files) {
  const txt = read(file);
  const hexes = txt.match(/#[0-9a-fA-F]{6}\b/g) || [];
  for (const hex of hexes) {
    checked += 1;
    const { h, s, l } = hexToHsl(hex);
    const red = (h <= 18 || h >= 340) && s > 22 && l > 18 && l < 88;
    if (!red) continue;
    if (CONTENT_FILES.has(file)) {
      content.set(file, (content.get(file) || 0) + 1);
      continue;
    }
    problems += 1;
    console.log(`ROUGE ${file} ${hex} h=${h.toFixed(1)} s=${s.toFixed(0)} l=${l.toFixed(0)}`);
  }
}

console.log(`\n${checked} couleurs hexadécimales analysées dans ${files.length} fichiers.`);
if (content.size) {
  console.log('Couleurs de contenu autorisées (objets, couleurs nommées, teints) :');
  for (const [file, count] of content) console.log(`  ${file} : ${count} — ${CONTENT_FILES.get(file)}`);
}
console.log(`Rouges non autorisés : ${problems}`);
process.exit(problems ? 1 : 0);
