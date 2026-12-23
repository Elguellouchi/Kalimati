// Lot design A — contrat visuel de base.
// Vérifie : jetons « Papier & Jardin », zéro rouge, aucune secousse, coquille iPhone,
// et repères de temps conservés en mouvement réduit.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const css = read('style.css');

// 1. Contrat de jetons : un seul endroit définit les rôles.
assert.match(css, /:root\s*\{[^}]*--bg:\s*#F5F1E8/, 'fond papier');
assert.match(css, /:root\s*\{[^}]*--brand:\s*#1F6F5C/, 'vert pin conservé');
assert.match(css, /:root\s*\{[^}]*--danger:\s*var\(--plum\)/, 'danger = prune, jamais rouge');
assert.match(css, /:root\s*\{[^}]*--press-transform:\s*translateY\(1px\) scale\(\.985\)/, 'enfoncement unique');

// 2. L'enfoncement au toucher est unique et sans animation.
assert.ok((css.match(/var\(--press-transform\)/g) || []).length >= 10, 'au moins 10 appuis partagent la même transformation');
assert.equal(css.includes('@keyframes press'), false, 'plus d’animation « press »');
assert.match(css, /\.shake-soft\s*\{[^}]*animation:\s*none/, 'aucune secousse');
assert.equal(css.includes('@keyframes kid-nudge'), false, 'plus de secousse enfant');
assert.match(css, /\.search-flash\s*\{[^}]*box-shadow/, 'la recherche montre un contour fixe');
assert.equal(/\.search-flash\s*\{[^}]*animation/.test(css), false, 'la recherche ne clignote plus');

// 3. Coquille iPhone : 100svh, un seul retrait bas.
assert.match(css, /html,\s*body\s*\{[^}]*height:\s*100svh/, 'hauteur stable sur iPhone');
assert.equal(css.includes('100dvh'), false, 'pas de 100dvh');
const spacesRules = css.match(/\.spaces\s*\{[^}]*\}/g) || [];
assert.ok(spacesRules.length > 0);
for (const rule of spacesRules) {
  assert.equal(rule.includes('safe-area-inset-bottom'), false, 'la barre des espaces ne double pas le retrait bas');
}

// 4. Mouvement réduit : on coupe le décor, on garde les repères de temps.
// Seulement l'intérieur des blocs « mouvement réduit » : la suite de style.css nomme aussi ces repères et cacherait un oubli.
const blocs = [];
for (const { index } of css.matchAll(/@media \(prefers-reduced-motion: reduce\)\s*\{/g)) {
  let fin = css.indexOf('{', index) + 1;
  for (let ouvertes = 1; ouvertes > 0 && fin < css.length; fin += 1) ouvertes += { '{': 1, '}': -1 }[css[fin]] || 0;
  blocs.push(css.slice(index, fin));
}
assert.ok(blocs.length > 5, 'les blocs « mouvement réduit » doivent être retrouvés');
const reduced = blocs.join('\n');
for (const [timer, mouvement] of [['.hourglass-fill:not(.no-anim)', 'transition: transform var(--hourglass-s'], ['.bubble-fill', 'animation: bubble-drain var(--bubble-s'],
  ['.auto-next-bar > span', 'animation: auto-next-fill var(--t'], ['.lock.holding::after', 'animation: fill 3s'], ['.dwell-ring-bar', 'transition: width var(--dwell-ms']]) {
  const regle = reduced.slice(reduced.indexOf(`${timer} {`)).split('}')[0];
  assert.ok(reduced.includes(`${timer} {`) && regle.includes(mouvement) && regle.includes('!important'), `repère de temps conservé en mouvement réduit : ${timer}`);
}
const timerJs = read('modules/timer.js');
assert.match(timerJs, /--hourglass-s/, 'le sablier transmet sa durée');
const eyeJs = read('modules/eye-and-packs.js');
assert.match(eyeJs, /--dwell-ms/, 'le mode regard transmet sa durée');
assert.match(eyeJs, /prefers-reduced-motion: reduce[\s\S]{0,220}transition:\s*width var\(--dwell-ms/, 'l’anneau de regard reste animé en mouvement réduit');
for (const file of ['modules/ex-hygiene.js', 'modules/ex-autonomy.js', 'modules/ex-ortho.js']) {
  assert.match(read(file), /--bubble-s/, `la bulle de ${file} transmet sa durée`);
}

console.log('test-design-a : jetons, zéro secousse, coquille iPhone et repères de temps OK');
