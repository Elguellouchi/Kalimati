// generer-mots-jeux-dr.mjs — Lot AD : fabrique modules/game-words-dr.js depuis le lexique de Kalimati.
// Les jeux (« Trouve le même », etc.) tirent des mots français du catalogue. En darija, ils doivent
// afficher et dire le mot darija. On reprend seulement les mots du lexique existant (aucun mot inventé).
// Usage : node tools/generer-mots-jeux-dr.mjs        → réécrit le fichier
//         node tools/generer-mots-jeux-dr.mjs --check → vérifie que le fichier est à jour (tests)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LEXIQUE } from '../modules/lexique-data.js';
import { normWord } from '../modules/word-key.js';

const OUT = fileURLToPath(new URL('../modules/game-words-dr.js', import.meta.url));

export function buildMap(words) {
  const exact = new Map();
  for (const w of words) {
    if (!w || !w.fr || !w.drAr) continue;
    const key = normWord(w.fr);
    if (key && !exact.has(key)) exact.set(key, [w.drAr, w.drLat || '']);
  }
  // Clé sans précision entre parenthèses (« orange (couleur) » → « orange ») seulement si
  // aucun mot simple ne porte déjà ce nom : le fruit « Orange » garde « ليمون ».
  for (const w of words) {
    if (!w || !w.fr || !w.drAr || !/\(/.test(w.fr)) continue;
    const base = normWord(w.fr.replace(/\s*\(.*\)\s*$/, ''));
    if (base && !exact.has(base)) exact.set(base, [w.drAr, w.drLat || '']);
  }
  return Object.fromEntries([...exact].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

export function renderModule(map) {
  return `// game-words-dr.js — Lot AD : mots darija des jeux, tirés du lexique (NE PAS MODIFIER À LA MAIN).
// Fabriqué par tools/generer-mots-jeux-dr.mjs depuis modules/lexique-words-*.js (statut « brouillon »,
// relecture darija par un locuteur natif à prévoir). Clé : mot français normalisé (minuscules, sans accent).
// Valeur : [écriture arabe, écriture latine].
export const GAME_WORDS_DR = ${JSON.stringify(map)};
`;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const text = renderModule(buildMap(LEXIQUE.words));
  if (process.argv.includes('--check')) {
    const current = readFileSync(OUT, 'utf8');
    if (current !== text) { console.error('modules/game-words-dr.js n’est pas à jour : lancer node tools/generer-mots-jeux-dr.mjs'); process.exit(1); }
    console.log('game-words-dr.js à jour');
  } else {
    writeFileSync(OUT, text);
    console.log(`game-words-dr.js : ${Object.keys(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))).length} mots`);
  }
}
