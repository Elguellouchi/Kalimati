// Lot design F : états transverses (fatal, vide, erreur, secours) et coquille honnête.
// Contrôles statiques : aucun écran blanc possible, écran fatal dans la coque,
// sortie du voile de thème, grille vide expliquée, bandeau de secours avec « Réessayer ».
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '../modules/version.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const has = (source, pattern, message) => assert.match(source, pattern, message);
const lacks = (source, pattern, message) => assert.doesNotMatch(source, pattern, message);

const themeBoot = read('theme-boot.js');
const bootGuard = read('boot-guard.js');
const app = read('app.js');
const views = read('modules/views.js');
const dbFallback = read('modules/db-fallback.js');
const errorLog = read('modules/error-log.js');
const css = read('style.css');
const sw = read('sw.js');
const index = read('index.html');
const pkg = JSON.parse(read('package.json'));

// 1. Le voile de thème ne peut plus rester sur l'écran (Safari iPhone endormi).
has(themeBoot, /function revealShell\(\)/, 'theme-boot doit savoir retirer le voile');
has(themeBoot, /clearTimeout\(revealTimer\)/, 'la fin de détection doit annuler le filet');
has(themeBoot, /setTimeout\(revealShell, 1500\)/, 'le voile doit tomber après 1,5 s au plus');
const finishBlock = themeBoot.slice(themeBoot.indexOf('function finish'), themeBoot.indexOf('window.KalimatiThemeBoot'));
const voileAt = finishBlock.indexOf('revealShell();');
assert.ok(voileAt >= 0 && voileAt < finishBlock.indexOf('storage.setItem'),
  'le voile doit tomber AVANT l’écriture du réglage (stockage plein compris)');
has(themeBoot, /try \{ storage\.setItem\('kalimati-theme', value\); \} catch/,
  'un stockage indisponible ne doit pas casser l’affichage');
has(bootGuard, /classList\.remove\('theme-pending'\)/, 'le filet de démarrage doit aussi retirer le voile');

// 2. L'écran fatal reste dans la coque, jamais une page nue.
has(app, /class: 'fatal-screen'/, 'l’écran fatal doit avoir sa carte');
has(app, /is-fatal/, 'le mode fatal doit masquer les commandes mortes');
has(app, /view\.replaceChildren\(panel\)/, 'le message fatal doit s’afficher dans la vue de la coque');
lacks(app, /document\.body\.replaceChildren\(message/, 'la coque ne doit plus être vidée');
has(app, /app_init_failed/, 'l’échec de démarrage doit entrer dans le journal (sans donnée d’enfant)');
has(app, /Kalimati n’a pas pu s’ouvrir/, 'le message fatal doit rester calme et lisible');
has(app, /vos cartes et vos photos restent dans le téléphone/, 'le message fatal doit rassurer sans effacer');

// 3. Une grille sans carte n'est plus un écran vide.
has(views, /class: 'grid-empty'/, 'la grille vide doit afficher un état explicite');
// Lot AL (A08-53) : ces deux textes sont dans parler-textes.js, avec leurs traductions ; la vue les demande par leur clé.
const textesParler = read('modules/parler-textes.js');
has(views, /texteParler\('videTitre', state\.lang\)/, 'l’état vide doit montrer son titre');
has(views, /texteParler\('videAide', state\.lang\)/, 'l’état vide doit montrer son issue');
has(textesParler, /Pas encore d’images ici/, 'l’état vide doit être écrit simplement');
has(textesParler, /Un adulte peut ajouter des cartes depuis le mode parent/, 'l’état vide doit donner une issue');
// Maquette X04 (lot J) : l'état vide se déclenche sur l'absence de carte visible, et le parent
// garde toujours une porte « Ajouter » (petite carte ou bouton de l'état vide).
has(views, /const noVisibleCards = !placeView && !boardCards\.some\(visibleFor\)/,
  'l’état vide doit viser l’absence de carte visible');
has(views, /if \(state\.parent && !noVisibleCards\)[\s\S]{0,220}class: 'card add'/,
  'le bouton Ajouter du parent doit rester présent quand des cartes existent');
has(views, /if \(state\.parent\)[\s\S]{0,200}＋ Ajouter une carte/,
  'l’état vide du parent doit proposer d’ajouter une carte');
has(css, /\.grid-empty \{[^}]*grid-column: 1 \/ -1/s, 'la carte vide doit occuper toute la grille');

// 4. Le mode secours reste doux et propose « Réessayer ».
has(dbFallback, /h\('span', \{\}, FALLBACK_BANNER_TEXT\)/, 'le texte du mode secours doit rester inchangé');
has(dbFallback, /🔄 Réessayer/, 'le bandeau de secours doit proposer de réessayer');
has(dbFallback, /role: 'status'/, 'le bandeau de secours reste une information, jamais une alerte');
lacks(dbFallback, /role: 'alert'/, 'aucune alerte dans le mode secours');
has(css, /\.fallback-banner \{[^}]*background: var\(--amber-fill\)/s, 'le bandeau doit rester ambre, jamais rouge');

// 5. Le journal d'erreurs annonce ses changements aux lecteurs d'écran.
has(errorLog, /role: 'status', 'aria-live': 'polite'/, 'le statut du journal doit être annoncé doucement');
has(errorLog, /Aucun incident enregistré sur ce téléphone\./, 'l’état vide du journal doit rester écrit');

// 6. Les médias manquants hors ligne renvoient une vraie erreur 503 (jamais la page d'accueil).
has(sw, /status: 503/, 'le Service Worker doit garder les réponses 503 réelles');
const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(index)?.[1].split(/;\s*/) || [];
assert.ok(csp.includes("script-src 'self'"), 'la CSP stricte ne doit pas changer : aucun autre programme que ceux du site');
assert.ok(csp.includes("object-src 'none'"), 'object-src doit rester interdit');

// 7. La chaîne de tests inclut ce contrôle et la version suit.
has(pkg.scripts.test, /node tools\/test-design-f\.mjs/, 'package.json doit lancer test-design-f.mjs');
assert.equal(`v${pkg.version}`, APP_VERSION, 'package.json doit suivre la version de l’application');

console.log('✅ Lot design F : écran fatal dans la coque, voile de thème borné, grille vide expliquée et mode secours vérifiés.');
