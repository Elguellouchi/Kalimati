// generer-mots-jeux-dr.mjs — Lot AD : fabrique modules/game-words-dr.js depuis le lexique de Kalimati.
// Les jeux (« Trouve le même », etc.) tirent des mots français du catalogue. En darija, ils doivent
// afficher et dire le mot darija. On reprend seulement les mots du lexique existant (aucun mot inventé).
// Usage : node tools/generer-mots-jeux-dr.mjs        → réécrit le fichier
//         node tools/generer-mots-jeux-dr.mjs --check → vérifie que le fichier est à jour (tests)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LEXIQUE } from '../modules/lexique-data.js';
import { normWord } from '../modules/word-key.js';
import { lanceDirectement } from './lance-directement.mjs';

const OUT = fileURLToPath(new URL('../modules/game-words-dr.js', import.meta.url));
const CORRECTIONS = fileURLToPath(new URL('../lexique/darija-jeux-corrections.csv', import.meta.url));

// Lot AD : mots choisis par Aziz (locuteur natif) dans la feuille comparée au DODa.
// Fichier lexique/darija-jeux-corrections.csv : fr,dr_ar,dr_lat,source. Ils passent avant le lexique.
export function readCorrections(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  // Lot AL (A23-29) : Excel en français enregistre avec « ; ». Avant, tous les mots d'Aziz étaient alors ignorés sans un mot.
  if (lines[0]?.trim() !== 'fr,dr_ar,dr_lat,source') throw new Error('darija-jeux-corrections.csv : première ligne attendue « fr,dr_ar,dr_lat,source » (la feuille doit être séparée par des virgules, pas des points-virgules).');
  return lines.slice(1).map((line, index) => {
    if (line.split(',').length !== 4) throw new Error(`darija-jeux-corrections.csv, ligne ${index + 2} : 4 colonnes attendues, ${line.split(',').length} lues.`);
    const [fr = '', ar = '', lat = '', source = ''] = line.split(',');
    return { fr: fr.trim(), drAr: ar.trim(), drLat: lat.trim(), source: source.trim() };
  }).filter((c) => c.fr && c.drAr);
}
export const loadCorrections = () => readCorrections(readFileSync(CORRECTIONS, 'utf8'));

export function buildMap(words, corrections = []) {
  const exact = new Map();
  for (const c of corrections) {
    const key = normWord(c.fr);
    if (key) exact.set(key, [c.drAr, c.drLat || '']);
  }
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
// Fabriqué par tools/generer-mots-jeux-dr.mjs : d'abord les mots choisis par Aziz
// (lexique/darija-jeux-corrections.csv), puis modules/lexique-words-*.js (statut « brouillon »). Clé : mot français normalisé (minuscules, sans accent).
// Valeur : [écriture arabe, écriture latine].
export const GAME_WORDS_DR = ${JSON.stringify(map)};
`;
}

if (lanceDirectement(import.meta.url)) {
  const text = renderModule(buildMap(LEXIQUE.words, loadCorrections()));
  if (process.argv.includes('--check')) {
    const current = readFileSync(OUT, 'utf8');
    if (current !== text) { console.error('modules/game-words-dr.js n’est pas à jour : lancer node tools/generer-mots-jeux-dr.mjs'); process.exit(1); }
    console.log('game-words-dr.js à jour');
  } else {
    writeFileSync(OUT, text);
    console.log(`game-words-dr.js : ${Object.keys(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))).length} mots`);
  }
}
