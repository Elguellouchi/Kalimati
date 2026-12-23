// Lot design H : contrastes de la bande Doux et échelle d'intensité ABC sans rouge.
// Contrôles statiques : couleur de texte explicite des boutons non « play », valeurs
// de INTENSITIES, fichier ex-abc retiré des exceptions rouges, version de l'application.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '../modules/version.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const has = (source, pattern, message) => assert.match(source, pattern, message);

const css = read('style.css');
const abc = read('modules/ex-abc.js');
const audit = read('tools/audit-zero-red.mjs');
const pkg = JSON.parse(read('package.json'));

// 1. Dans le thème Doux, le ✕ et les boutons de bande non « play » ont un texte lisible.
has(css, /:root\[data-theme="doux"\] #btn-clear,\s*:root\[data-theme="doux"\] \.strip-btn:not\(\.play\) \{\s*color: var\(--text\)/s,
  'les boutons de bande non « play » doivent prendre la couleur de texte du thème Doux');
// La règle du ✕ (couleur prune) vient d'abord ; celle qui la corrige doit venir après, sinon le ✕ redevient illisible.
const croixAt = css.indexOf(':root[data-theme="doux"] #btn-clear {');
const texteAt = css.search(/:root\[data-theme="doux"\] #btn-clear,\s*:root\[data-theme="doux"\] \.strip-btn:not\(\.play\) \{/);
assert.ok(croixAt >= 0 && texteAt > croixAt && texteAt < css.indexOf(':root[data-theme="doux"] .card {', croixAt),
  'la couleur de texte doit être posée après la règle du ✕ et avant les cartes');

// 2. L'échelle d'intensité garde quatre niveaux, leurs chiffres et leurs mots.
const intensityBlock = /export const INTENSITIES = \[([\s\S]*?)\n\];/.exec(abc);
assert.ok(intensityBlock, 'INTENSITIES doit rester un tableau lisible');
const intensities = intensityBlock[1];
for (const [id, word, color] of [
  [1, 'Léger', '#8BC34A'],
  [2, 'Modéré', '#FFB300'],
  [3, 'Élevé', '#8F5A1B'],
  [4, 'Danger', '#6F4F6E'],
]) {
  has(intensities, new RegExp(`id: ${id}, label: '${id} · ${word}', color: '${color}'`),
    `le niveau ${id} doit garder son chiffre, son mot et sa couleur ${color}`);
}

// 3. Plus aucune exception rouge pour ex-abc.js : l'audit doit rester à zéro.
assert.doesNotMatch(audit, /modules\/ex-abc\.js/, 'ex-abc.js ne doit plus être dans la liste autorisée');
has(audit, /Rouges non autorisés/, 'l’audit doit continuer à compter les rouges non autorisés');

// 4. La chaîne de tests inclut ce contrôle et la version suit.
has(pkg.scripts.test, /node tools\/test-design-h\.mjs/, 'package.json doit lancer test-design-h.mjs');
assert.equal(`v${pkg.version}`, APP_VERSION, 'package.json doit suivre la version de l’application');

console.log('✅ Lot design H : contraste de la bande Doux, intensités ABC sans rouge et version vérifiés.');
