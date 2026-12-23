#!/usr/bin/env node
/**
 * Lot N4 — démonstration muette au premier lancement des trois ateliers (miroir, syllabes, écriture)
 * et consigne adulte lue en français et en darija.
 *
 * Vérifie :
 *  1. Les fichiers du lot existent, sont précachés une seule fois et la feuille de styles est liée.
 *  2. La démonstration passe par l'infrastructure existante (hasSeenGameDemo / markGameDemoSeen),
 *     avec les trois clés « atelier:… », sans nouvelle table ni nouvelle clé de réglage.
 *  3. La démonstration ne parle pas, n'écrit aucun essai, n'ouvre jamais la caméra et dure ~2,5 s.
 *  4. Mouvement réduit géré, surbrillance fixe, jamais bloquante.
 *  5. Bouton 🔊 présent, consignes françaises ET darija dans les trois ateliers (note honnête du miroir comprise).
 *  6. DB_VERSION reste 13, aucun réseau, aucune couleur rouge, aucune position gauche/droite en dur.
 *  7. La chaîne npm test lance ce fichier avant l'audit « zéro rouge » ; le test e2e est fourni sans .only/.skip.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const DEMO_MODULE = 'modules/atelier-demo.js';
const DEMO_CSS = 'css/lot-n4-ateliers.css';
const ATELIERS = [
  { id: 'miroir', file: 'modules/atelier-miroir.js', root: '.mirror-atelier' },
  { id: 'syllabes', file: 'modules/atelier-syllabes.js', root: '.syllable-atelier' },
  { id: 'ecriture', file: 'modules/atelier-ecriture.js', root: '.writing-atelier' },
];

// ---------- 1. Fichiers, précache et feuille de styles ----------
for (const file of [DEMO_MODULE, DEMO_CSS]) assert.ok(exists(file), `${file} doit exister`);

const sw = read('sw.js');
for (const file of [DEMO_MODULE, DEMO_CSS]) {
  const hits = (sw.match(new RegExp(`'\\./${escapeRe(file)}'`, 'g')) || []).length;
  assert.equal(hits, 1, `${file} doit être précaché une seule fois (trouvé ${hits})`);
}
const indexHtml = read('index.html');
assert.equal((indexHtml.match(new RegExp(escapeRe(DEMO_CSS), 'g')) || []).length, 1, 'index.html doit lier la feuille du lot une seule fois');

// ---------- 2. Démos branchées sur la mémoire des jeux (aucune nouvelle table) ----------
const demo = read(DEMO_MODULE);
assert.match(demo, /from '\.\/widgets\.js'/, 'la démo réutilise widgets.js, pas une nouvelle mémoire');
assert.match(demo, /hasSeenGameDemo\(/, 'la démo lit hasSeenGameDemo');
assert.match(demo, /markGameDemoSeen\(/, 'la démo écrit avec markGameDemoSeen');
for (const atelier of ATELIERS) {
  assert.match(demo, new RegExp(`'atelier:${atelier.id}'`), `la clé atelier:${atelier.id} existe`);
}
assert.match(demo, /export const ATELIER_DEMO_KEYS/, 'les clés sont nommées et exportées');
assert.doesNotMatch(demo, /createObjectStore|deleteObjectStore|indexedDB|DB_VERSION/, 'aucune table touchée par la démo');
assert.doesNotMatch(demo, /setSetting\(/, 'aucune nouvelle clé de réglage : markGameDemoSeen écrit lotADemosSeen');
assert.match(read('modules/widgets.js'), /enregistrerJeu\('lotADemosSeen'/, 'la mémoire des démos reste settings.lotADemosSeen');
assert.equal(fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => /^atelier-demo/.test(f)).length, 1, 'un seul fichier de démonstration');

// ---------- 3. Démonstration : muette, sans essai, sans caméra, bornée ----------
assert.match(demo, /DEMO_DURATION_MS/, 'la durée vient de la constante partagée (environ 2,5 s)');
assert.doesNotMatch(demo, /setTimeout\([^,]+,\s*\d{4,}\)/, 'aucune durée en dur plus longue que la constante');
assert.doesNotMatch(demo, /getUserMedia|mediaDevices|srcObject/, 'la démo n’ouvre jamais la caméra');
assert.doesNotMatch(demo, /from '\.\.\/media\.js'/, 'la démo n’importe pas le module média');
assert.doesNotMatch(demo, /rateFromOutcome|recordTrial|addTrial/, 'la démo n’écrit aucun essai et ne cote rien');
assert.doesNotMatch(demo, /\bfetch\(/, 'aucun appel réseau dans la démo');
assert.doesNotMatch(demo, /https?:\/\//, 'aucune adresse internet dans la démo');
// Le doigt est décoratif : il ne doit jamais intercepter le toucher de l'enfant.
assert.match(read(DEMO_CSS), /\.n4-demo-hand\s*\{[^}]*pointer-events: none/, 'le doigt de la démo laisse passer le toucher');
assert.match(read(DEMO_CSS), /\.n4-demo-target::after\s*\{[^}]*pointer-events: none/, 'l’anneau de la démo laisse passer le toucher');

// La démonstration ne s'invite qu'une fois : marquage avant lecture, puis un seul point d'appel par atelier.
assert.match(demo, /if \(key && !seen\) \{[\s\S]*markGameDemoSeen\(key\)/, 'la démo est marquée comme vue dès le premier affichage');
for (const atelier of ATELIERS) {
  const source = read(atelier.file);
  assert.equal((source.match(/startAtelierDemo\(/g) || []).length, 1, `${atelier.file} lance la démo une seule fois`);
  assert.match(source, new RegExp(`startAtelierDemo\\(\\{ atelierId: '${atelier.id}'`), `${atelier.file} déclare l’atelier ${atelier.id}`);
}
// Le miroir garde une seule ouverture de caméra (le bouton « Ouvrir le miroir ») : la démo n'en ajoute pas.
// Lot AL (A15-08) : l'ouverture passe par capteurs.js ; getUserMedia n'est plus cité que pour savoir si la caméra existe.
const miroir = read('modules/atelier-miroir.js');
assert.equal((miroir.match(/camera\.ouvrir\(/g) || []).length, 1, 'le miroir ouvre la caméra à un seul endroit');
assert.equal((miroir.match(/getUserMedia/g) || []).length, 1, 'le miroir ne demande jamais la caméra autrement');
assert.match(miroir, /ctx\.onCleanup/, 'le miroir coupe toujours sa caméra à la fermeture');

// ---------- 4. Mouvement réduit et relecture adulte ----------
assert.match(demo, /isReducedMotion\(\)/, 'la démo respecte isReducedMotion');
assert.match(demo, /n4-demo-static/, 'le mode statique de la démo existe');
assert.match(demo, /n4-demo-hand-static/, 'le doigt sait rester fixe');
assert.match(demo, /'aria-label': 'Revoir la démonstration muette de l’atelier'/, 'le bouton « Revoir » a un aria-label');
assert.match(demo, /↻ Revoir la démonstration/, 'le bouton « Revoir la démonstration » est visible à l’adulte');
assert.match(demo, /onclick:/, 'le bouton « Revoir » répond au clavier comme au doigt (bouton natif)');
for (const atelier of ATELIERS) {
  assert.match(read(atelier.file), /replay: \(\) => demo\.replay\(\)/, `${atelier.file} branche le bouton « Revoir » sur la démo`);
}

// ---------- 5. Bouton 🔊 et consignes français + darija dans les trois ateliers ----------
assert.match(demo, /🔊 Écouter la consigne/, 'le bouton d’écoute porte le texte attendu');
assert.match(demo, /lang: arabic \? 'ar' : 'fr'/, 'la consigne est lue en arabe en darija, en français sinon');
assert.match(demo, /speak\(/, 'la consigne est réellement lue par speech.js');
assert.match(demo, /dir: 'rtl'/, 'la darija s’affiche de droite à gauche par son contenu');
assert.match(demo, /catch \{[\s\S]*caught_consigne_non_lue/, 'une erreur de lecture est écrite au journal');
assert.match(demo, /caught_demo_atelier_non_affichee/, 'une démo impossible est écrite au journal');

const consignesSrc = demo.slice(demo.indexOf('export const CONSIGNES'), demo.indexOf('function noteIncident'));
assert.ok(consignesSrc.length > 0, 'le bloc CONSIGNES est trouvé');
for (const atelier of ATELIERS) {
  const block = consignesSrc.match(new RegExp(`${atelier.id}: \\{\\s*fr: '([^']+)',\\s*dr: '([^']+)'`));
  assert.ok(block, `la consigne ${atelier.id} a un texte français et un texte darija`);
  assert.match(block[1], /[A-Za-zÀ-ÿ]/, `la consigne ${atelier.id} est en français lisible`);
  assert.match(block[2], /[\u0600-\u06FF]/, `la consigne ${atelier.id} est en lettres arabes`);
  assert.match(read(atelier.file), /atelierConsigneRow\(/, `${atelier.file} affiche la consigne adulte avec son bouton`);
}
// La vraie fonction : le texte dit suit la langue, et un atelier inconnu ne plante pas.
const { atelierConsigne, CONSIGNES, ATELIER_DEMO_KEYS } = await import(new URL('../modules/atelier-demo.js', import.meta.url).href);
assert.deepEqual(Object.keys(CONSIGNES).sort(), ATELIERS.map((a) => a.id).sort(), 'une consigne par atelier');
assert.deepEqual(ATELIER_DEMO_KEYS, Object.fromEntries(ATELIERS.map((a) => [a.id, `atelier:${a.id}`])), 'une clé de démonstration par atelier');
for (const { id } of ATELIERS) {
  assert.equal(atelierConsigne(id, 'fr').text, CONSIGNES[id].fr, `${id} : français lu en français`);
  assert.equal(atelierConsigne(id, 'dr').text, CONSIGNES[id].dr, `${id} : darija lue en darija`);
  assert.doesNotMatch(CONSIGNES[id].dr, /[A-Za-zÀ-ÿ]/, `${id} : aucun mot français dans la darija`);
}

// La note honnête du miroir est couverte : elle est lue, en français et en darija.
assert.match(miroir, /NOTE_ADULTE_DR/, 'la note honnête du miroir existe aussi en darija');
assert.match(miroir, /ne reconnaît pas le visage/, 'la note honnête du miroir reste affichée');
assert.equal((miroir.match(/atelierConsigneRow\(/g) || []).length, 3, 'le miroir propose trois consignes lisibles (haut, limite, caméra)');

// Textes interdits, dans les nouveaux fichiers et les fichiers touchés.
const TOUCHED = [DEMO_MODULE, ...ATELIERS.map((a) => a.file), 'modules/ateliers-n3.js'];
for (const file of TOUCHED) {
  const source = read(file);
  for (const interdit of ['validé médicalement', 'soigne', 'thérapie']) {
    assert.doesNotMatch(source, new RegExp(interdit, 'i'), `${file} ne dit jamais « ${interdit} »`);
  }
  // « diagnostic » au sens médical : le journal technique logDiagnostic reste autorisé (majuscule).
  assert.doesNotMatch(source, /\bdiagnostic\b/, `${file} ne parle jamais de diagnostic`);
  assert.doesNotMatch(source, /\bfetch\(/, `${file} : aucun appel réseau`);
  assert.doesNotMatch(source, /https?:\/\//, `${file} : aucune adresse internet`);
  assert.doesNotMatch(source, /createObjectStore|deleteObjectStore/, `${file} : aucune table créée`);
}

// ---------- 6. Base et version inchangées ----------
assert.match(read('db.js'), /const DB_VERSION = 13;/, 'DB_VERSION reste 13');
const db = read('db.js');
for (const table of ['atelier_demos', 'lot_n4', 'demos']) {
  assert.doesNotMatch(db, new RegExp(table), `aucune table ${table} n’est ajoutée`);
}
assert.match(read('modules/version.js'), /APP_VERSION = '[^']+'/, 'la version de l’application reste gérée par modules/version.js');

// ---------- 7. Chaîne de tests et test e2e fourni ----------
const scripts = JSON.parse(read('package.json')).scripts.test;
assert.match(scripts, /node tools\/test-lot-n4\.mjs/, 'npm test lance tools/test-lot-n4.mjs');
assert.ok(
  scripts.indexOf('node tools/test-lot-n4.mjs') < scripts.indexOf('node tools/audit-zero-red.mjs'),
  'tools/test-lot-n4.mjs passe avant node tools/audit-zero-red.mjs',
);

const spec = 'tools/e2e/lot-n4.spec.mjs';
assert.ok(exists(spec), `${spec} est fourni`);
const specSource = read(spec);
assert.doesNotMatch(specSource, /\.only\(/, 'aucun .only dans le test e2e');
assert.doesNotMatch(specSource, /\.skip\(/, 'aucun .skip dans le test e2e');
for (const atelier of ATELIERS) assert.match(specSource, new RegExp(`'${atelier.id}'`), `le test e2e couvre l’atelier ${atelier.id}`);
assert.match(specSource, /getTrialsOf/, 'le test e2e vérifie qu’aucun essai n’est écrit pendant la démo');
assert.match(specSource, /Revoir la démonstration/, 'le test e2e vérifie le bouton « Revoir »');
assert.match(specSource, /Écouter la consigne/, 'le test e2e vérifie le bouton 🔊 des trois ateliers');
assert.match(specSource, /import \{ SANS_CACHES, disableOfflineCache \} from '\.\/support\.mjs'/, 'le test e2e suit le modèle du lot N3');

// La feuille de styles reste douce : aucun rouge, aucune position en dur, mouvement réduit respecté.
const css = read(DEMO_CSS);
const hexToHsl = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  const l = (max + min) / 2; const d = max - min;
  if (!d) return [0, 0, Math.round(l * 100)];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)];
};
for (const [hex] of css.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
  const [h, s, l] = hexToHsl(hex);
  const rouge = (h <= 18 || h >= 340) && s > 22 && l >= 18 && l <= 88;
  assert.equal(rouge, false, `${hex} n’est pas un rouge interdit`);
}
assert.match(css, /prefers-reduced-motion: reduce/, 'le mouvement réduit du système est respecté');
assert.match(css, /html\.motion-reduced/, 'le réglage « mouvement réduit » de l’application est respecté');
assert.match(css, /44px/, 'les cibles tactiles font au moins 44 px');
assert.doesNotMatch(css, /(margin|padding|border|inset)-(left|right)\s*:/, 'aucune marge ou bordure gauche/droite en dur (RTL)');
assert.doesNotMatch(css, /(^|[{;\s])(left|right)\s*:/, 'aucun décalage gauche/droite en dur (RTL), même écrit sur une seule ligne');
assert.doesNotMatch(css, /animation:[^;]*infinite/, 'aucune animation sans fin (pas de clignotement)');

console.log('✅ Lot N4 : démonstration muette une seule fois par atelier (mémoire de widgets.js), jamais la caméra, jamais un essai ; consignes français + darija lues sur les trois ateliers ; DB_VERSION 13 et aucun réseau.');
