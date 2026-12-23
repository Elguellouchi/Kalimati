// liste-arabe-classique.mjs — Lot AD : écrit la liste des textes passés en arabe classique (relecture d'Aziz).
// Lot AL (A23-38) : Aziz écrit ses corrections dans la dernière colonne de la feuille ; l'outil les reprend toutes. Avant, il
// réécrivait cette colonne vide.
// Usage : node tools/liste-arabe-classique.mjs            → dit ce qui changerait dans la feuille, n'écrit rien
//         node tools/liste-arabe-classique.mjs --ecrire   → met à jour docs/comptes-rendus/lot-AD-arabe-classique.md
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { lanceDirectement } from './lance-directement.mjs';
import * as rep from '../modules/arabe-repli.js';

const OUT = fileURLToPath(new URL('../docs/comptes-rendus/lot-AD-arabe-classique.md', import.meta.url));

/** Les corrections déjà écrites : « titre de la partie | texte français » → correction. */
export function lireCorrections(md) {
  const found = new Map();
  let part = '';
  for (const line of md.split(/\r?\n/)) {
    if (line.startsWith('## ')) { part = line.slice(3).trim(); continue; }
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 5 || cells[1] === 'Français' || /^-+$/.test(cells[1])) continue;
    const text = cells.slice(3, -1).filter(Boolean).join(' / '); // une barre « | » tapée dans la réponse ne la coupe pas
    if (text) found.set(`${part}|${cells[1]}`, text);
  }
  return found;
}

/** La feuille complète, avec les corrections reprises. Une correction dont le texte a disparu est gardée à la fin. */
export function feuille(corrections = new Map()) {
  const used = new Set();
  const table = (title, dict, note = '') => [`## ${title}`, note, '', '| Français | Arabe classique | Correction (darija ou autre) |', '| --- | --- | --- |',
    ...Object.entries(dict).map(([fr, ar]) => {
      const key = `${title}|${fr}`;
      const text = corrections.get(key);
      if (text) used.add(key);
      return `| ${fr} | ${ar} | ${text ? `${text} ` : ''}|`;
    }), ''].join('\n');
  const extra = Object.fromEntries(Object.entries(rep.PHRASES_AR).filter(([k]) => !(k in rep.STEPS_AR)));
  const parts = [
    '# Lot AD — textes passés en arabe classique (à relire par Aziz)',
    '',
    'Règle d\'Aziz (21/12/2026) : en mode darija, jamais de mélange avec le français. Darija fiable, sinon arabe classique.',
    'Ces textes n\'avaient pas de darija relue : ils sont en arabe classique. Écris ta darija dans la dernière colonne si tu la préfères.',
    'Les mots darija des jeux (ta colonne DODa) ne changent pas : ils se glissent dans ces consignes (ex. « وري: كاس خلف الصندوق »).',
    '',
    table('Étapes des séquences (routines, toilettes, habillage…)', rep.STEPS_AR, 'Au nom d\'action, sans genre : « أخذ الملعقة ». Les 9 étapes des toilettes gardent leur darija.'),
    table('Consignes « Montre-moi… » : catégories', rep.CAT_AR, 'Exemple : « وري لي شيئاً من الطبيعة ».'),
    table('Consignes « Montre-moi ce qui… » : fonctions', rep.FN_AR, 'Exemple : « وري لي ما يُستعمل للأكل ».'),
    table('Consignes « Montre-moi ce qu’on trouve… » : lieux', rep.PLACE_AR, 'Exemple : « وري لي ما نجده في المطبخ ».'),
    table('Couleurs dans les consignes', rep.COLOR_AR, 'Exemple : « وري لي فاكهة باللون الأحمر ».'),
    table('Prépositions (jeu « la boîte »)', rep.PREP_AR, 'Exemple : « وري: كاس فوق الصندوق ».'),
    table('Titres et boutons', extra),
    '## Phrases construites',
    '',
    '| Français | Arabe |',
    '| --- | --- |',
    '| Montre le petit chat sur fond vert | وري الصورة الصغيرة ذات الخلفية الخضراء لـ (mot darija) |',
    '| Remets les étapes de « … » dans l’ordre | رتّب خطوات « … » |',
    '| … terminé ! Bravo ! | …: برافو! |',
    '| Fermer (routines, coin calme, « Sur moi ») | سدي / سد (darija déjà dans l\'appli) |',
    '',
  ];
  const lost = [...corrections].filter(([key]) => !used.has(key));
  if (lost.length) parts.push('## Corrections dont le texte a changé ou disparu', '', '| Français | Arabe classique | Correction (darija ou autre) |', '| --- | --- | --- |',
    ...lost.map(([key, text]) => `| ${key.slice(key.indexOf('|') + 1)} | | ${text} |`), '');
  return parts.join('\n');
}

if (lanceDirectement(import.meta.url)) {
  const before = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  const corrections = lireCorrections(before);
  const after = feuille(corrections);
  const old = new Set(before.split(/\r?\n/));
  const changed = after.split('\n').filter((line) => !old.has(line));
  console.log(`${corrections.size} correction(s) d'Aziz reprises, ${changed.length} ligne(s) nouvelles ou changées.`);
  for (const line of changed.slice(0, 20)) console.log(`  ${line}`);
  if (!process.argv.includes('--ecrire')) console.log('Rien n’est écrit. Pour mettre la feuille à jour : --ecrire');
  else { writeFileSync(OUT, after); console.log(`liste écrite : ${OUT}`); }
}
