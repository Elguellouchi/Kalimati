// Lot design D — cotation réservée à l'adulte, choix 96 px / 2 × 2, consignes traduites,
// planning non modifiable par l'enfant. Contrôles statiques et petites vérifications de tx().
// Aucune logique clinique, aucun lexique, aucune voix, aucune donnée n'est modifiée.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

for (const name of ['Element', 'DocumentFragment', 'Document', 'HTMLElement']) if (!globalThis[name]) globalThis[name] = class {};
if (!globalThis.navigator) globalThis.navigator = { userAgent: 'node' };
if (!globalThis.window) globalThis.window = globalThis;
if (!globalThis.localStorage) globalThis.localStorage = { getItem: () => null, setItem: () => {} };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const has = (rel, pattern, message) => assert.match(read(rel), pattern, message);
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

// --- 1. La cotation est hors de la vue enfant --------------------------------------
has('modules/aba.js', /class: 'rating rating-adult'/, 'le panneau de cotation doit porter la classe rating-adult');
has('style.css', /body:not\(\.parent\) \.rating-adult \{ display: none !important; \}/,
  'la cotation doit être masquée tant que le mode parent est fermé');
has('style.css', /\.rating \{ background: var\(--surface\)/, 'le style de cotation existant doit rester');

// --- 2. Choix : 96 px et deux colonnes sous 430 px ---------------------------------
has('style.css', /\.choices \.choice \{ min-height: 96px; \}/, 'un choix doit mesurer au moins 96 px');
has('style.css', /@media \(max-width: 430px\) \{\s*\.choices \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/,
  'sous 430 px, les choix passent sur deux colonnes');
has('style.css', /\.choices > \.choice:only-of-type \{ grid-column: 1 \/ -1; \}/,
  'un choix seul doit occuper toute la ligne');
has('modules/widgets.js', /matchMedia\('\(max-width: 430px\)'\)\.matches/, 'le moteur de choix doit connaître la largeur du téléphone');
has('modules/widgets.js', /const maxCols = narrow \? 2 : 4;/, 'le moteur de choix doit plafonner à deux colonnes sur téléphone');
has('modules/widgets.js', /Math\.min\(Number\(cols\) \|\| 2, selectedChoices\.length, maxCols\)/,
  'le nombre de colonnes doit tenir compte du plafond');

// --- 3. Les consignes passent par tx() ---------------------------------------------
for (const file of ['modules/ex-academic.js', 'modules/ex-visual.js', 'modules/ex-receptive.js', 'modules/ex-imitation.js']) {
  has(file, /import \{ tx, getActiveLang \} from '\.\/section-i18n\.js';/, `${file} doit importer tx()`);
  has(file, /const L = \(key, vars\) => tx\(key, getActiveLang\(\), vars\);/, `${file} doit traduire avec tx()`);
}

// Anciennes phrases françaises codées en dur, désormais remplacées par des clés.
const REMOVED = [
  ['modules/ex-academic.js', /Quelle est cette lettre/],
  ['modules/ex-academic.js', /Quelle lettre fait ce son/],
  ['modules/ex-academic.js', /Montre ton prénom/],
  ['modules/ex-academic.js', /Copie sous le modèle/],
  ['modules/ex-academic.js', /L’enfant pointe chaque lettre/],
  ['modules/ex-visual.js', /Trouve le même/],
  ['modules/ex-visual.js', /Fais pareil avec tes vrais cubes/],
  ['modules/ex-visual.js', /Qu’est-ce qui va avec/],
  ['modules/ex-visual.js', /Range chaque image dans la bonne boîte/],
  ['modules/ex-receptive.js', /Touche d'abord/],
  ['modules/ex-receptive.js', /On réessaie ensemble/],
  ['modules/ex-receptive.js', /Dans le bon ordre/],
  ['modules/ex-imitation.js', /Le miroir montre l’enfant/],
  ['modules/ex-imitation.js', /Montrer la séquence/],
  ['modules/ex-imitation.js', /Écouter le modèle/],
  ['modules/ex-imitation.js', /Écouter la phrase/],
];
// Les deux apostrophes (' et ’) comptent pareil : une phrase recopiée avec l'autre passait sans être vue.
const droites = (texte) => texte.replace(/’/g, "'");
for (const [file, pattern] of REMOVED) assert.doesNotMatch(droites(read(file)), new RegExp(droites(pattern.source)), `${file} ne doit plus coder en dur : ${pattern}`);

const i18n = read('modules/section-i18n.js');
for (const marker of ['const EX_UI_FR =', 'const EX_UI_DR_LATIN =', 'const EX_UI_DR_ARABE =', 'const EX_UI_AR =']) {
  assert.ok(i18n.includes(marker), `section-i18n.js doit contenir ${marker}`);
}
has('modules/section-i18n.js', /\(extra && extra\[key\]\) \|\| \(t && t\.ui\[key\]\) \|\| EX_UI_FR\[key\]/,
  'tx() doit lire les consignes locales avant le français général');

// Vérification réelle de tx(), sans réseau ni navigateur.
const { tx } = await load('modules/section-i18n.js');
const { setDarijaScript } = await load('modules/languages.js');
assert.equal(tx('exHowMany', 'fr'), 'Combien ?', 'la consigne française doit être disponible');
assert.equal(tx('exTouchFirstThen', 'fr', { first: 'A', second: 'B' }), 'Touche d’abord A, puis touche B',
  'les variables {…} doivent être remplacées');
setDarijaScript('latin');
assert.equal(tx('exHowMany', 'dr'), 'Ch7al ?', 'la darija latine doit être disponible');
assert.match(tx('exTouchFirstThen', 'dr', { first: 'A', second: 'B' }), /A.*B/, 'la darija doit garder les variables');
setDarijaScript('arabe');
assert.match(tx('exHowMany', 'dr'), /شحال/, 'la darija arabe doit être disponible');
assert.match(tx('exHowMany', 'ar'), /كم/, 'l’arabe standard doit être disponible');
setDarijaScript('arabe');

// --- 4. Planning : autonomie et « Rétablir » restent à l'adulte --------------------
has('modules/ex-schedule.js', /function autonomyBar\(\) \{\s*if \(!ctx\.isParent\(\)\) return null;/,
  'la barre autonomie doit disparaître pour l’enfant');
has('modules/ex-schedule.js', /annulled \? \(ctx\.isParent\(\)\s*\? h\('button', \{ type: 'button', class: 'sched-check', 'aria-label': L\('restoreStep'\)/,
  'le bouton Rétablir doit être réservé au mode parent');
has('modules/ex-schedule.js', /h\('span', \{ class: 'sched-check locked', 'aria-hidden': 'true' \}, '🔒'\)/,
  'en mode enfant, l’étape annulée montre un cadenas inactif');
has('modules/ex-schedule.js', /ctx\.isParent\(\) \? parentTools\(routine\) : null/, 'les outils de routine restent à l’adulte');
has('modules/ex-schedule.js', /if \(!ctx\.isParent\(\)\) \{ view = 'child'; return childView\(\); \}/,
  'l’éditeur de routine doit se refermer pour l’enfant');
// Lot L (L3-c) : l'enfant peut décocher sans bruit une étape touchée par erreur, puis la recocher.
// Avant : `else if (ctx.isParent()) uncheck(step)`. Après : `else uncheck(step)`.
has('modules/ex-schedule.js', /if \(!isDone\) check\(step\); else uncheck\(step\)/, 'décocher une étape : enfant et adulte');
has('style.css', /\.sched-row\.annulled \.sched-check\.locked \{[^}]*border-style: dashed/,
  'le cadenas doit être visible mais clairement inactif');

// --- 5. Sablier et voix du planning --------------------------------------------------
// Lot AL (T05) : ces lignes relisaient le texte de deux autres tests ; elles lisent maintenant l'application elle-même.
has('modules/ex-schedule.js', /const showNumbers = getTimerShowNumbers\(\);/, 'le sablier des routines doit suivre l’option parentale');
has('modules/ex-schedule.js', /clock\.hidden = !view\.showClock;/, 'le sablier des routines doit masquer les chiffres par défaut');
// Lot L (L3-b) : la voix dit « Fini » (avant : « Bravo ! Maintenant : … »).
has('modules/ex-schedule.js', /speak\(`Fini ! Maintenant : \$\{next\.fr\}`\)/, 'la voix de routine annonce l’étape suivante');
for (const nom of ['clinical-mode', 'lot4-qualite']) has('package.json', new RegExp(`node tools/test-${nom}\\.mjs`), `test-${nom} doit rester dans npm test`);

// --- 6. Chaîne de tests ------------------------------------------------------------
has('package.json', /test-design-d\.mjs/, 'le test du lot D doit entrer dans npm test');

// --- 7. Aucun rouge ajouté ----------------------------------------------------------
const added = `${read('modules/aba.js')}\n${read('modules/widgets.js')}\n${read('modules/ex-academic.js')}\n${read('modules/ex-visual.js')}\n${read('modules/ex-receptive.js')}\n${read('modules/ex-imitation.js')}\n${read('modules/ex-schedule.js')}\n${i18n}\n${read('style.css')}`;
const reds = added.match(/#(?:FF0000|F00|E53935|D32F2F|C62828|B71C1C|EF4444|DC2626)\b/gi) || [];
assert.deepEqual(reds, [], 'aucun rouge pur ne doit être ajouté');

console.log('✅ Lot design D : cotation adulte, choix 96 px / 2 × 2, consignes traduites et planning protégé vérifiés.');
