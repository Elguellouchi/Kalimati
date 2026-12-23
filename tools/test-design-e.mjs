// Lot design E : progrès lisibles et cabinet pseudonymisé.
// Contrôles statiques : dénominateurs, période, graphique étiqueté, squelette,
// recherche et tri locaux, identité collante, impression sans surnom.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '../modules/version.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const has = (source, pattern, message) => assert.match(source, pattern, message);
const lacks = (source, pattern, message) => assert.doesNotMatch(source, pattern, message);

const dashboard = read('modules/dashboard.js');
const cabinet = read('modules/cabinet.js');
const css = read('style.css');
const pkg = JSON.parse(read('package.json'));

// 1. Un dénominateur partout et une période visible.
has(dashboard, /\$\{formatNumber\(started, lang\)\}\/\$\{formatNumber\(goals\.length, lang\)\}/,
  'le nombre d’objectifs en cours doit garder son dénominateur');
has(dashboard, /kpi-period/, 'chaque bloc KPI doit afficher sa période');
has(dashboard, /Depuis le début du suivi · essais du jour/, 'la période du PEI doit être écrite'); // Lot AL (A16-37) : le compte part du début, pas du trimestre
has(dashboard, /Depuis le début du suivi · niveau actuel/, 'la période ABLLS-R doit être écrite');
has(dashboard, /Période : essais du jour, courbe sur 7 jours, objectifs depuis le début du suivi\./,
  'l’écran Progrès doit annoncer sa période');
has(dashboard, /status-legend/, 'une légende d’état toujours visible est attendue');
has(dashboard, /✅ Atteint/, 'la légende doit associer une icône et un mot');

// 2. Graphique en barres étiquetées, squelette et état vide.
has(dashboard, /function progressSkeleton/, 'un squelette de chargement est attendu');
has(dashboard, /'aria-busy': 'true'/, 'le squelette doit exposer aria-busy');
has(dashboard, /const hasData = byDay\.some/, 'le graphique doit distinguer une semaine vide');
has(dashboard, /Aucun essai noté sur les 7 derniers jours\./, 'l’état vide du graphique doit être écrit');
has(dashboard, /<title>\$\{d\.label\} : \$\{value\}<\/title>/, 'chaque barre doit porter une étiquette accessible');
has(dashboard, /Maximum : \$\{maxTotal\}/, 'le graphique doit afficher son maximum');
has(dashboard, /Le nombre au-dessus de la barre indique les essais du jour et le taux d’autonomie\./,
  'la légende du graphique doit expliquer les étiquettes');
has(css, /\.sk-pulse/, 'le style du squelette doit exister');
has(css, /prefers-reduced-motion[^}]*\.sk-pulse/s, 'le squelette doit respecter le mouvement réduit');

// 3. Cabinet : recherche et tri locaux, sans requête supplémentaire.
has(cabinet, /let hubQuery = '';/, 'la recherche du cabinet doit garder son état local');
has(cabinet, /let hubSort = 'recent';/, 'le tri du cabinet doit garder son état local');
has(cabinet, /type: 'search'/, 'le cabinet doit proposer un champ de recherche');
has(cabinet, /Chercher un code, un objectif/, 'le champ de recherche doit dire ce qu’il cherche');
has(cabinet, /'À revoir d’abord'/, 'le tri « à revoir » doit exister');
has(cabinet, /'Code du dossier'/, 'le tri par code doit exister');
has(cabinet, /h\('label', \{ class: 'cab-sort' \}, h\('span', \{\}, 'Trier'\), sort\)/, 'le tri doit rester à côté des pastilles de filtre');
has(cabinet, /chip\('review', `⏱ À revoir · \$\{reviewCount\}`\)/, 'la pastille « À revoir » doit compter les dossiers');
has(cabinet, /chip\('ok', `✓ À jour · \$\{okCount\}`\)/, 'la pastille « À jour » doit compter les dossiers');
has(cabinet, /row\.record\.code\.toLowerCase\(\)\.includes\(query\)/, 'la recherche doit filtrer les codes en mémoire');
// Lot AL (A07-73) : sans accents ni majuscules des deux côtés (« eleve » trouve « Élève »).
has(cabinet, /plat\(row\.record\.label\)\.includes\(query\)/, 'la recherche doit filtrer les surnoms en mémoire');
// Lot K : la temporisation remet aussi la liste à 50 lignes avant de repeindre.
has(cabinet, /setTimeout\(\(\) => \{ hubQuery = search\.value; hubVisible = 50; paintList\(\); \}, 120\)/,
  'la recherche doit être temporisée avant de repeindre la liste');
has(cabinet, /Aucun dossier ne correspond à cette recherche\./, 'un état vide de recherche est attendu');
lacks(cabinet, /\bfetch\s*\(|XMLHttpRequest|navigator\.sendBeacon/, 'le cabinet ne doit jamais appeler le réseau');

// 4. Identité collante et fiche pseudonymisée.
has(cabinet, /cab-id cab-id-sticky/, 'l’identité du dossier doit être collante');
has(css, /\.cab-id-sticky \{ position: sticky/, 'le style collant de l’identité doit exister');
has(cabinet, /`Fiche de suivi · \$\{single\.code\}`/, 'la fiche imprimée doit porter le code, pas le surnom');
lacks(cabinet, /`Fiche de suivi · \$\{single\.label\}`/, 'la fiche imprimée ne doit jamais contenir le surnom local');
has(cabinet, /h\('td', \{\}, row\.code\)/, 'le bilan collectif imprimé doit afficher le code');
lacks(cabinet, /h\('td', \{\}, row\.label\)/, 'le bilan collectif imprimé ne doit pas afficher le surnom local');
has(cabinet, /l'impression ne porte que le code pseudonymisé/, 'la raison de l’impression pseudonymisée doit être écrite');
// Toute la fonction d'impression : le surnom ne doit y passer sous aucune forme (« 🦊 surnom », titre de la feuille, nom du fichier…).
const impression = cabinet.slice(cabinet.indexOf('  function printReport('), cabinet.indexOf('\n  }\n', cabinet.indexOf('  function printReport(')));
has(impression, /imprimerFeuille\(area/, 'la fonction d’impression doit être retrouvée en entier');
lacks(impression, /\blabel\b|\.emoji\b/, 'aucune feuille imprimée ne doit contenir le surnom ni l’image du dossier');

// 5. La chaîne de tests inclut ce contrôle.
has(pkg.scripts.test, /node tools\/test-design-e\.mjs/, 'package.json doit lancer test-design-e.mjs');
assert.equal(`v${pkg.version}`, APP_VERSION, 'package.json doit suivre la version de l’application');

console.log('✅ Lot design E : dénominateurs, période, graphique étiqueté, squelette et cabinet pseudonymisé vérifiés.');
