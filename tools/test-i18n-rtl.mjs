// Lot 12 (LI18n-02/03/04) : sens de lecture, CSS droite à gauche et police tifinagh.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { htmlDirFor, htmlLangFor, setDarijaScript } from '../modules/languages.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const css = read('style.css');

// 1. Bascule du sens de lecture (arabe + darija en lettres arabes).
assert.equal(htmlDirFor('ar'), 'rtl', 'arabe = droite à gauche');
assert.equal(htmlDirFor('dr', 'arabe'), 'rtl', 'darija arabe = droite à gauche');
assert.equal(htmlDirFor('dr', 'latin'), 'ltr', 'darija latine = gauche à droite');
assert.equal(htmlDirFor('fr'), 'ltr');
assert.equal(htmlDirFor('en'), 'ltr');
assert.equal(htmlDirFor('zh'), 'ltr');
setDarijaScript('arabe');
assert.equal(htmlDirFor('dr'), 'rtl', 'le réglage courant est lu par défaut');
setDarijaScript('latin');
assert.equal(htmlDirFor('dr'), 'ltr');
setDarijaScript('arabe');

// 2. L'application utilise bien la règle commune, avant tout rendu.
const backupUi = read('modules/backup-ui.js');
assert.match(backupUi, /document\.documentElement\.dir = htmlDirFor\(state\.lang\)/, 'applyLangDir doit suivre htmlDirFor');
const app = read('app.js');
// Lot AL (A01-05) : la lecture des réglages est sortie d'app.js ; elle sert à l'ouverture et après une synchro.
const relecture = read('modules/relecture.js');
const darijaAt = relecture.indexOf('setDarijaScript(isDarijaScript(saved.darijaScript)');
assert.ok(darijaAt !== -1);
assert.ok(relecture.indexOf('app.applyLangDir();', darijaAt) > darijaAt, 'le sens de lecture est reposé après le choix darija');
assert.equal((app.match(/applySavedSettings\(app,/g) || []).length, 2, 'à l’ouverture et après une relecture des données');
assert.match(app, /kalimati-darija-script[\s\S]{0,160}applyLangDir\(\)/, 'changer l’écriture darija met à jour le sens de lecture');

// 3. Les règles RTL existent, sans html[dir="rtl"] trop fort.
assert.ok(css.includes('[dir="rtl"]'), 'bloc RTL présent');
assert.equal(css.includes('html[dir="rtl"]'), false, 'pas de html[dir="rtl"]');
assert.ok(css.includes('[dir="rtl"] .toilet b'));
assert.ok(css.includes('[dir="rtl"] .step-num'));

// 4. Les positions asymétriques suivent le sens de lecture (propriétés logiques).
const rule = (selector) => {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `règle absente : ${selector}`);
  return css.slice(start, css.indexOf('}', start) + 1);
};
assert.ok(rule('.skip-link').includes('inset-inline-start'), '.skip-link suit le sens de lecture');
assert.ok(rule('.video-close-btn').includes('inset-inline-end'), '.video-close-btn suit le sens de lecture');
// Lot AL (C01-26) : le bouton Calme ne flotte plus, il est rangé dans la barre du haut (css/lot-i-coque.css). Aucune règle ne
// doit le replacer à gauche ou à droite « en dur ».
assert.equal(/\.calm-btn\b[^{}]*\{[^}]*(?<![-\w])(?:left|right|margin-left|margin-right):/.test(css + read('css/lot-i-coque.css')), false, '.calm-btn suit le sens de lecture');
assert.match(read('css/lot-i-coque.css'), /:root \.top #calm[^{}]*\{[^}]*position: static/, 'le bouton Calme reste dans la barre du haut');
assert.match(css, /\.home-tile \{[^}]*border-end-end-radius: 18px/, 'le coin replié des tuiles suit le sens de lecture');
assert.match(css, /\.home-tile::after \{[^}]*inset-inline-end: 0/, 'le coin replié suit le sens de lecture');

// 5. Police tifinagh prête, dans la chaîne de repli du body.
assert.match(css, /@font-face\s*\{[^}]*font-family:\s*"Noto Sans Tifinagh"[^}]*unicode-range:\s*U\+2D30-2D7F/, 'police tifinagh avec unicode-range');
assert.match(css, /\nbody \{[^}]*font-family:[^;]*"Noto Sans Tifinagh"/, 'Noto Sans Tifinagh dans la chaîne du body');

// 6. La page part en français, puis change au démarrage.
assert.match(read('index.html'), /<html lang="fr">/);
assert.match(app, /applyLangDir\(\)/);

// 7. v10.70 (lot design A) : trois corrections arabes, chacune vérifiée ici.
// 7a. Le code de langue suit l'écriture réellement affichée (arabizi = ar-Latn).
assert.equal(htmlLangFor('dr', 'latin'), 'ar-Latn', 'darija latine = ar-Latn, jamais ar-MA');
assert.equal(htmlLangFor('dr', 'arabe'), 'ar-MA', 'darija arabe = ar-MA');
assert.equal(htmlLangFor('fr'), 'fr-FR');
assert.match(backupUi, /document\.documentElement\.lang = htmlLangFor\(state\.lang\)/, 'la page prend la langue calculée');
assert.match(backupUi, /lang: htmlLangFor\(l\.code\)/, 'chaque bouton de langue prend la langue calculée');
// 7b. Le sous-libellé jumeau de la carte laisse le navigateur choisir son sens.
assert.match(app, /class: 'twin-label', dir: 'auto'/, 'twin-label en dir="auto"');
// 7c. L'accueil guidé pose le sens de lecture sur son conteneur.
const onboarding = read('modules/onboarding.js');
assert.match(onboarding, /import \{[^}]*\bhtmlDirFor\b[^}]*\} from '\.\/languages\.js'/, 'onboarding.js importe htmlDirFor');
assert.match(onboarding, /class: 'onboarding-root', dir: htmlDirFor\(chosenLang\)/, 'conteneur d’accueil guidé avec le bon sens');
assert.match(onboarding, /mount\.setAttribute\('dir', htmlDirFor\(chosenLang\)\)/, 'le sens est reposé à chaque étape');

console.log('test-i18n-rtl : sens de lecture, CSS logique et police tifinagh OK');
