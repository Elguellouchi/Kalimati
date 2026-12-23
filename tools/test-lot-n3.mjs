#!/usr/bin/env node
/**
 * Lot N3 — trois ateliers notés seuls (miroir D.1, aimants syllabes Q.3, écriture tolérante S.1 et S.2).
 * Vérifie :
 *  1. Les fonctions pures du lot (miroir, syllabes, forme, aide qui s'efface, résultat d'écriture).
 *  2. Le miroir ne capture rien : aucune image ne sort du flux, la caméra est coupée proprement.
 *  3. Chaque atelier écrit un seul essai par rateFromOutcome, avec le bon objectif.
 *  4. L'écran « Ateliers » est branché dans l'écran « Jeux », précaché une fois, et npm test le lance.
 *  5. Aucune table, aucun réseau, aucune couleur rouge, aucune propriété CSS gauche/droite en dur.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

const {
  MIRROR_GOAL, SYLLABLE_GOAL, HELP_LEVELS,
  mirrorTrial, syllableOutcome, goalForShape, fadeAfterSuccess, guideOpacity, writingOutcome,
} = await import(pathToFileURL(path.join(ROOT, 'modules/ateliers-n3-logic.js')).href);

// 1. Fonctions pures, sans navigateur ni base.
{
  assert.equal(MIRROR_GOAL, 'D.1', 'le miroir note l’objectif D.1');
  assert.equal(SYLLABLE_GOAL, 'Q.3', 'les aimants notent l’objectif Q.3');

  const seul = mirrorTrial(false);
  assert.deepEqual([seul.erred, seul.helped, seul.prompt], [false, false, null], 'miroir sans aide : réussite autonome');
  const aide = mirrorTrial(true);
  assert.deepEqual([aide.erred, aide.helped, aide.prompt], [false, true, 'adulte'], 'miroir avec aide : réussite aidée');

  const propre = syllableOutcome(0);
  assert.deepEqual([propre.erred, propre.helped, propre.errors], [false, false, 0], 'mot sans erreur : réussite propre');
  const avecErreurs = syllableOutcome(2);
  assert.deepEqual([avecErreurs.erred, avecErreurs.errors], [true, 2], 'mot avec erreurs : non réussi, erreurs comptées');
  assert.equal(syllableOutcome(-3).erred, false, 'un compteur négatif ne fabrique pas une erreur');

  assert.equal(goalForShape('h'), 'S.1', 'trait horizontal : S.1');
  assert.equal(goalForShape('v'), 'S.1', 'trait vertical : S.1');
  assert.equal(goalForShape('rond'), 'S.2', 'rond : S.2');
  assert.equal(goalForShape('demi'), 'S.2', 'demi-cercle : S.2');
  assert.equal(goalForShape('inconnu'), 'S.1', 'forme inconnue : on reste sur S.1');

  assert.equal(fadeAfterSuccess(1, 1), 2, 'une réussite fait passer du rail aux pointillés');
  assert.equal(fadeAfterSuccess(2, 1), 3, 'deuxième réussite : repères pâles');
  assert.equal(fadeAfterSuccess(3, 1), 3, 'l’aide ne disparaît jamais complètement d’un coup');
  assert.equal(fadeAfterSuccess(1, 0), 1, 'sans réussite, l’aide ne bouge pas');
  assert.equal(fadeAfterSuccess(9, 9), HELP_LEVELS, 'le niveau d’aide reste borné');
  assert.equal(fadeAfterSuccess('x', 'y'), 1, 'entrée invalide : niveau 1, sans plantage');

  assert.ok(guideOpacity(1, 0) > guideOpacity(2, 0), 'le rail est plus visible que les pointillés');
  assert.ok(guideOpacity(2, 0) > guideOpacity(3, 0), 'les pointillés sont plus visibles que les repères');
  assert.ok(guideOpacity(1, 3) < guideOpacity(1, 0), 'l’aide s’efface après les réussites');
  assert.ok(guideOpacity(3, 99) >= 0.2, 'un reste d’aide est toujours visible');

  assert.deepEqual(writingOutcome({ ok: false, helpLevel: 1 }), { erred: true, helped: false, errors: 1 }, 'tracé raté : erreur, jamais bloquant');
  assert.equal(writingOutcome({ ok: true, helpLevel: 1 }).helped, true, 'tracé réussi avec rail : réussi avec aide');
  assert.equal(writingOutcome({ ok: true, helpLevel: 2 }).helped, true, 'tracé réussi avec pointillés : réussi avec aide');
  const autonome = writingOutcome({ ok: true, helpLevel: 3 });
  assert.deepEqual([autonome.erred, autonome.helped], [false, false], 'tracé réussi avec repères seuls : autonome');
}

// 2. Le miroir montre, ne garde rien, ne reconnaît rien.
const miroir = read('modules/atelier-miroir.js');
assert.match(miroir, /from '\.\/auto-rating\.js'/, 'le miroir importe rateFromOutcome');
assert.equal((miroir.match(/rateFromOutcome\(/g) || []).length, 1, 'le miroir écrit un seul essai par appui');
// Lot AL (A15-08) : la caméra passe par capteurs.js, qui la referme même si l'écran est quitté pendant la demande.
const capteurs = read('modules/capteurs.js');
assert.match(miroir, /camera\.ouvrir\(\{ video: \{ facingMode: 'user' \}, audio: false \}\)/, 'caméra frontale, sans micro');
assert.match(miroir, /camera\.fermer\(\)/, 'le miroir referme sa caméra');
assert.match(capteurs, /stream\?\.getTracks\(\)\.forEach/, 'le flux est bien parcouru pour être coupé');
assert.match(capteurs, /track\.stop\(\)/, 'chaque piste du flux est arrêtée');
assert.match(miroir, /visibilitychange/, 'l’onglet en arrière-plan coupe la caméra');
assert.match(miroir, /ctx\.onCleanup/, 'la fermeture de l’écran passe par ctx.onCleanup');
assert.match(miroir, /removeEventListener\('visibilitychange'/, 'l’écouteur est retiré au nettoyage');
for (const interdit of ['toBlob', 'toDataURL', 'captureVideoFrame', 'setVisual', 'addRecording', 'drawImage', 'MediaRecorder', 'recordings']) {
  assert.doesNotMatch(miroir, new RegExp(interdit), `le miroir ne fait jamais ${interdit}`);
}
assert.doesNotMatch(miroir, /<canvas|createElement\('canvas'\)/, 'le miroir ne dessine pas le flux dans un canvas');
assert.match(miroir, /ne reconnaît pas le visage/, 'le texte adulte dit que l’application ne reconnaît pas le visage');
assert.match(miroir, /C’est l’enfant qui appuie/, 'le texte adulte dit que c’est l’enfant qui déclare l’essai');

// 3. Les deux autres ateliers passent aussi par la cotation automatique, une fois chacun.
const syllabes = read('modules/atelier-syllabes.js');
assert.match(syllabes, /from '\.\/content\.js'/, 'les mots viennent du catalogue existant');
assert.match(syllabes, /from '\.\/drag\.js'/, 'les aimants utilisent le glisser existant');
assert.equal((syllabes.match(/rateFromOutcome\(/g) || []).length, 1, 'les aimants écrivent un seul essai par mot');
assert.match(syllabes, /rateFromOutcome\(SYLLABLE_GOAL, syllableOutcome\(errors\)/, 'le résultat vient du compteur d’erreurs');
assert.match(syllabes, /WORDS_PER_LENGTH = 24/, 'la liste de mots est bornée');
assert.match(syllabes, /slice\(0, WORDS_PER_LENGTH\)/, 'aucun chargement de tout le catalogue');

const ecriture = read('modules/atelier-ecriture.js');
assert.match(ecriture, /from '\.\/ex-writing\.js'/, 'l’écriture réutilise le moteur existant');
assert.match(ecriture, /SHAPES, writingPad/, 'SHAPES et writingPad sont importés, pas réécrits');
assert.equal((ecriture.match(/rateFromOutcome\(/g) || []).length, 1, 'l’écriture écrit un seul essai par tracé');
assert.match(ecriture, /goalForShape\(shapeId\)/, 'l’objectif dépend de la forme tracée');
assert.match(ecriture, /WIDE_TOLERANCE = (\d+)/, 'la tolérance est une constante nommée');
const tolerance = Number(ecriture.match(/WIDE_TOLERANCE = (\d+)/)[1]);
assert.ok(tolerance >= 34, `la tolérance est large (${tolerance} px, au moins 34)`);
assert.match(ecriture, /writingPad\(\{ strokes: SHAPES\[shapeId\]\.strokes \}, helpLevel, WIDE_TOLERANCE/, 'le pad reçoit la tolérance large');
assert.match(ecriture, /guideOpacity\(helpLevel, successes\)/, 'l’aide s’efface selon les réussites');

// 4. Écran « Ateliers », accès depuis « Jeux », précache, version et chaîne de tests.
const hub = read('modules/ateliers-n3.js');
assert.match(hub, /export function ateliersScreen\(/, 'ateliersScreen est exporté');
for (const atelier of ['mirrorWorkshop', 'syllablesWorkshop', 'writingWorkshop']) {
  assert.match(hub, new RegExp(atelier), `l’écran propose ${atelier}`);
}
assert.match(hub, /onCleanup: \(fn\) => local\.push\(fn\)/, 'chaque atelier reçoit son propre nettoyage');
assert.match(hub, /ctx\.onCleanup\(closeCurrent\)/, 'quitter l’écran coupe aussi la caméra');

const spaces = read('modules/spaces.js');
assert.match(spaces, /import \{ ateliersScreen \} from '\.\/ateliers-n3\.js'/, 'spaces.js importe l’écran des ateliers');
assert.match(spaces, /const ateliersHome = \(\) => \{/, 'l’écran des ateliers a son entrée');
assert.match(spaces, /ateliers-entry/, 'la tuile « Ateliers » est ajoutée sous les six activités');
for (const key of ['ateliers:', 'ateliersSub:']) {
  assert.ok((spaces.match(new RegExp(key, 'g')) || []).length >= 3, `les textes ${key} existent en français, anglais et arabe`);
}

assert.match(read('index.html'), /<link rel="stylesheet" href="css\/lot-n-ateliers\.css">/, 'la feuille de styles du lot est chargée');
const sw = read('sw.js');
for (const file of ['css/lot-n-ateliers.css', 'modules/ateliers-n3.js', 'modules/ateliers-n3-logic.js', 'modules/atelier-miroir.js', 'modules/atelier-syllabes.js', 'modules/atelier-ecriture.js']) {
  assert.equal((sw.match(new RegExp(`\\./${file.replace(/[./]/g, '\\$&')}\\b`, 'g')) || []).length, 1, `${file} est précaché une seule fois`);
}
assert.match(JSON.parse(read('package.json')).scripts.test, /node tools\/test-lot-n3\.mjs/, 'npm test lance tools/test-lot-n3.mjs');

// Aucune nouvelle table, aucun réseau dans les fichiers du lot.
const LOT = ['modules/ateliers-n3.js', 'modules/ateliers-n3-logic.js', 'modules/atelier-miroir.js', 'modules/atelier-syllabes.js', 'modules/atelier-ecriture.js'];
for (const file of LOT) {
  const source = read(file);
  assert.doesNotMatch(source, /createObjectStore|deleteObjectStore|indexedDB|DB_VERSION/, `${file} : aucune table créée`);
  assert.doesNotMatch(source, /\bfetch\(/, `${file} : aucun appel réseau`);
  assert.doesNotMatch(source, /https?:\/\//, `${file} : aucune adresse internet`);
}
assert.match(read('db.js'), /const DB_VERSION = 13;/, 'DB_VERSION reste 13');

// 5. La feuille de styles reste douce : pas de rouge, pas de gauche/droite en dur, mouvement réduit respecté.
const css = read('css/lot-n-ateliers.css');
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
assert.doesNotMatch(css, /(margin|padding|border)-(left|right)\s*:/, 'aucune marge ou bordure gauche/droite en dur (RTL)');
assert.doesNotMatch(css, /(^|[{;\s])(left|right)\s*:/, 'aucun décalage gauche/droite en dur (RTL), même écrit sur une seule ligne');

// Les trois fichiers d'atelier existent réellement à côté du hub.
for (const file of LOT) assert.ok(exists(file), `${file} existe`);

console.log('✅ Lot N3 : miroir sans capture, syllabes bornées, écriture tolérante ; un essai noté par atelier, accès depuis « Jeux », précache et tests branchés.');
