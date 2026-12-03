// Lot 12 (LI18n-02/03/04) : sens de lecture, CSS droite à gauche et police tifinagh.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { htmlDirFor, setDarijaScript } from '../modules/languages.js';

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
const darijaAt = app.indexOf('setDarijaScript(isDarijaScript(savedDarijaScript)');
assert.ok(darijaAt !== -1);
assert.ok(app.indexOf('applyLangDir();', darijaAt) > darijaAt, 'le sens de lecture est reposé après le choix darija');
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
assert.match(css, /\.calm-btn \{[^}]*inset-inline-end: 12px/, '.calm-btn mobile suit le sens de lecture');
assert.match(css, /\.home-tile \{[^}]*border-end-end-radius: 18px/, 'le coin replié des tuiles suit le sens de lecture');
assert.match(css, /\.home-tile::after \{[^}]*inset-inline-end: 0/, 'le coin replié suit le sens de lecture');

// 5. Police tifinagh prête, dans la chaîne de repli du body.
assert.match(css, /@font-face\s*\{[^}]*font-family:\s*"Noto Sans Tifinagh"[^}]*unicode-range:\s*U\+2D30-2D7F/, 'police tifinagh avec unicode-range');
assert.match(css, /\nbody \{[^}]*font-family:[^;]*"Noto Sans Tifinagh"/, 'Noto Sans Tifinagh dans la chaîne du body');

// 6. La page part en français, puis change au démarrage.
assert.match(read('index.html'), /<html lang="fr">/);
assert.match(app, /applyLangDir\(\)/);

console.log('test-i18n-rtl : sens de lecture, CSS logique et police tifinagh OK');
