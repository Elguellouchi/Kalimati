// liste-arabe-classique.mjs — Lot AD : écrit la liste des textes passés en arabe classique (relecture d'Aziz).
// Usage : node tools/liste-arabe-classique.mjs → docs/comptes-rendus/lot-AD-arabe-classique.md
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as rep from '../modules/arabe-repli.js';

const OUT = fileURLToPath(new URL('../docs/comptes-rendus/lot-AD-arabe-classique.md', import.meta.url));
const table = (title, dict, note = '') => [`## ${title}`, note, '', '| Français | Arabe classique | Correction (darija ou autre) |', '| --- | --- | --- |',
  ...Object.entries(dict).map(([fr, ar]) => `| ${fr} | ${ar} | |`), ''].filter((l) => l !== null).join('\n');
const extra = Object.fromEntries(Object.entries(rep.PHRASES_AR).filter(([k]) => !(k in rep.STEPS_AR)));
const md = [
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
].join('\n');
writeFileSync(OUT, md);
console.log(`liste écrite : ${OUT}`);
