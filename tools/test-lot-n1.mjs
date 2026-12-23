#!/usr/bin/env node
/**
 * Lot N1 — cotation automatique des essais.
 * Vérifie :
 *  1. cotationFromOutcome : réussite seule, aide avant erreur, erreur, erreur + aide.
 *  2. Les jeux ne notent plus à la main avec « first ? 'plus' : 'prompt' ».
 *  3. La cotation manuelle de l'adulte (ratingPanel, plus/prompt/minus, annuler) reste là,
 *     avec trois boutons de correction (seul / avec aide / non réussi) et un repère « auto ».
 *  4. Le nouveau module est précaché, la chaîne npm test le lance, et aucune table n'est créée.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const moduleFiles = () => fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js'));

const { OUTCOME_STATUS, cotationFromOutcome, outcomeFromErrors } = await import(pathToFileURL(path.join(ROOT, 'modules/auto-rating.js')).href);

// 1. Les quatre cas de cotation, sans base ni navigateur.
{
  const autonome = cotationFromOutcome({ firstTry: true, helped: false, erred: false, status: OUTCOME_STATUS.PREMIER });
  assert.equal(autonome.result, 'plus', 'réussite sans aide : résultat « plus »');
  assert.equal(autonome.prompt, null, 'réussite sans aide : aucune aide notée');
  assert.equal(autonome.meta.auto, true, 'la cotation automatique se reconnaît à meta.auto');
  assert.equal(autonome.meta.score, 1, 'réussite sans aide : score 1');
  assert.equal(autonome.meta.status, OUTCOME_STATUS.PREMIER, 'statut « premier_coup »');

  const aide = cotationFromOutcome({ firstTry: false, helped: true, erred: false, status: OUTCOME_STATUS.AIDE });
  assert.equal(aide.result, 'prompt', 'aide affichée avant la réussite : résultat « prompt »');
  assert.equal(aide.prompt, 'aide-visuelle', 'aide par défaut : aide-visuelle');
  assert.equal(aide.meta.score, 0.5, 'réussite avec aide : score 0,5');

  const erreur = cotationFromOutcome({ firstTry: false, helped: false, erred: true, errors: 2, status: OUTCOME_STATUS.ERREUR });
  assert.equal(erreur.result, 'minus', 'erreur : résultat « minus »');
  assert.equal(erreur.prompt, null, 'erreur : aucune aide notée');
  assert.equal(erreur.meta.erred, true, 'erreur : meta.erred = true');
  assert.equal(erreur.meta.errors, 2, 'erreur : le nombre d\u2019erreurs est gardé');
  assert.equal(erreur.meta.score, 0, 'erreur : score 0');

  const erreurEtAide = cotationFromOutcome({ helped: true, erred: true });
  assert.equal(erreurEtAide.result, 'minus', 'aide puis erreur : une seule ligne, « minus »');
  assert.equal(erreurEtAide.meta.erred, true, 'aide puis erreur : l\u2019erreur reste visible');

  assert.equal(cotationFromOutcome({}).result, 'plus', 'objet vide : pas d\u2019erreur inventée');

  const sansErreur = outcomeFromErrors(0);
  assert.deepEqual([sansErreur.erred, sansErreur.helped, sansErreur.errors], [false, false, 0], 'outcomeFromErrors(0) : réussite propre');
  const avecErreur = outcomeFromErrors(3);
  assert.deepEqual([avecErreur.erred, avecErreur.errors], [true, 3], 'outcomeFromErrors(3) : erreur comptée');
}

// 2. Plus aucun jeu ne fabrique un « plus » ou un « prompt » à partir du seul booléen « first ».
for (const file of moduleFiles()) {
  const source = read(`modules/${file}`);
  assert.doesNotMatch(source, /first\s*\?\s*'plus'\s*:\s*'prompt'/, `${file} : la cotation passe par auto-rating.js`);
}

// Les deux seules notes « autonomie » laissées à la main sont celles de l'adulte (planning).
const schedule = read('modules/ex-schedule.js');
const manualPlusPrompt = [...schedule.matchAll(/[^\n]*\?\s*'plus'\s*:\s*'prompt'[^\n]*/g)].map((m) => m[0].trim());
assert.equal(manualPlusPrompt.length, 2, 'seules la barre d\u2019autonomie et la file d\u2019attente gardent « plus / prompt »');
for (const line of manualPlusPrompt) {
  assert.match(line, /autonomy/i, `ligne manuelle documentée : ${line}`);
}

// 3. Les jeux notés en choiceBoard passent bien par rateFromOutcome (un appel par essai de jeu).
const AUTO_RATED = {
  'ex-academic.js': { calls: 4, goals: ['Q.1', 'Q.2', 'R.2', 'T.1'] },
  'ex-visual.js': { calls: 4, goals: ['B.1', 'B.2'] },
  'ex-receptive.js': { calls: 2, goals: ['C.2', 'C.3'] },
  'ex-online.js': { calls: 8, goals: ['B.1', 'B.2', 'C.2', 'C.3', 'Q.1', 'R.2'] },
  'ex-next.js': { calls: 4, goals: ['B.9', 'B.14', 'C.8', 'E.4'] },
  'jeux-outils.js': { calls: 2, goals: [] }, // Lot AL (A12) : choiceGame et orderGame, sortis de ex-next.js
  'ex-hygiene.js': { calls: 2, goals: [] },
  'ex-autonomy.js': { calls: 2, goals: ['X.2'] }, // Lot AL (A13-32) : le puzzle ET « Étape suivante ? » sont notés
  'ex-social.js': { calls: 2, goals: ['L.1'] },
  'ex-verbal.js': { calls: 1, goals: ['F.3'] },
  'ex-imitation.js': { calls: 1, goals: ['E.1'] },
  'ex-writing.js': { calls: 1, goals: [] },
  'ex-schedule.js': { calls: 1, goals: ['W.4'] },
};
for (const [file, { calls, goals }] of Object.entries(AUTO_RATED)) {
  const source = read(`modules/${file}`);
  assert.match(source, /from '\.\/auto-rating\.js'/, `${file} : importe la cotation automatique`);
  assert.equal((source.match(/rateFromOutcome\(/g) || []).length, calls, `${file} : ${calls} cotation(s) automatique(s)`);
  for (const goal of goals) assert.match(source, new RegExp(`rateFromOutcome\\('${goal.replace('.', '\\.')}'`), `${file} : cote ${goal} automatiquement`);
}

// Un nouveau jeu noté tout seul doit entrer dans la liste ci-dessus : sinon personne ne vérifie ce qu'il note.
const AILLEURS = ['auto-rating.js', 'atelier-ecriture.js', 'atelier-miroir.js', 'atelier-syllabes.js']; // la règle elle-même, et les trois ateliers vus par test-lot-n3
assert.deepEqual(moduleFiles().filter((file) => read(`modules/${file}`).includes('rateFromOutcome(')).sort(), [...Object.keys(AUTO_RATED), ...AILLEURS].sort(), 'tous les fichiers qui notent un essai sont contrôlés');

// 4. La cotation manuelle de l'adulte reste intacte et prioritaire.
const aba = read('modules/aba.js');
assert.match(aba, /export function ratingPanel\(/, 'ratingPanel existe toujours');
for (const label of ['Autonome', 'Guidé', 'Pas encore']) assert.match(aba, new RegExp(label), `le bouton ${label} reste dans le panneau`);
assert.match(aba, /Annuler la dernière note/, 'l\u2019annulation de la dernière note reste');
// Lot O (réponse Aziz) : trois petits boutons de correction, un toucher chacun, sans rotation.
assert.match(aba, /'aria-label': 'Corriger le dernier essai'/, 'le groupe de correction est nommé pour les lecteurs d\u2019écran');
for (const [label, cls] of [['Seul', 'plus'], ['Avec aide', 'prompt'], ['Non réussi', 'minus']]) {
  assert.match(aba, new RegExp(`btn\\('${label}', \\(\\) => fixResult\\('${cls}'\\)`), `le bouton « ${label} » corrige directement en ${cls}`);
}
assert.equal((aba.match(/n1-fix-/g) || []).length, 3, 'exactement trois boutons de correction, un par résultat');
assert.doesNotMatch(aba, /NEXT_RESULT/, 'la correction ne fait plus tourner le résultat');
assert.match(aba, /corrige: true/, 'une correction est marquée meta.corrige');
const dashboard = read('modules/dashboard.js');
assert.match(dashboard, /t\.meta\.auto === true/, 'Progrès compte les essais venus des ateliers via meta.auto');
assert.match(dashboard, /class: 'auto-mark'/, 'Progrès pose un repère « auto » discret');
assert.match(read('style.css'), /\.goal-title \.auto-mark\s*\{/, 'le repère auto reste discret (petite taille)');
assert.match(aba, /skipOutcome = false/, 'recordTrial accepte l\u2019option explicite de cotation déjà faite');
assert.match(aba, /const outcome = skipOutcome \? null : consumeLastChoiceOutcome\(goalId\);/, 'sans option, recordTrial relit l\u2019aide comme avant');

// 5. Fichier servi au navigateur : précaché une seule fois.
const sw = read('sw.js');
assert.equal((sw.match(/\.\/modules\/auto-rating\.js/g) || []).length, 1, 'auto-rating.js est précaché une seule fois');

// 6. Aucune nouvelle table : DB_VERSION inchangée, aucun createObjectStore ajouté par le lot.
assert.match(read('db.js'), /const DB_VERSION = 13;/, 'DB_VERSION reste 13');
const autoRating = read('modules/auto-rating.js');
assert.doesNotMatch(autoRating, /createObjectStore|deleteObjectStore|indexedDB/, 'aucune table créée par la cotation automatique');

// 7. Le test est branché dans la chaîne npm test.
const pkg = JSON.parse(read('package.json'));
assert.match(pkg.scripts.test, /node tools\/test-lot-n1\.mjs/, 'npm test lance tools/test-lot-n1.mjs');

console.log('✅ Lot N1 : cotation automatique (plus / avec aide / non réussi), cotation manuelle intacte, aucune nouvelle table.');
