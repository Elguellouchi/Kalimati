// images-lexique.mjs — Lot AN : fabrique assets/images-mots.json et complète assets/manifest.json (images gardées hors ligne)
// à partir de lexique/images-lexique.csv. Usage : node tools/images-lexique.mjs [--verifier]
// Colonnes : wordId ; fr ; fichier (dans assets/) ; emoji (celui qui dit juste ce mot, sinon vide) ; origine ; avis ; note.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const lire = (p) => readFileSync(new URL(p, root), 'utf8');
const DOSSIERS = ['mulberry', 'emoji', 'kalimati'];

export function lireCsv(texte) {
  const lignes = []; let ligne = ['']; let cite = false;
  for (let i = 0; i < texte.length; i += 1) {
    const c = texte[i];
    if (cite) { if (c === '"' && texte[i + 1] === '"') { ligne[ligne.length - 1] += '"'; i += 1; } else if (c === '"') cite = false; else ligne[ligne.length - 1] += c; }
    else if (c === '"') cite = true;
    else if (c === ';') ligne.push('');
    else if (c === '\n') { lignes.push(ligne); ligne = ['']; } else if (c !== '\r') ligne[ligne.length - 1] += c;
  }
  if (ligne.length > 1) lignes.push(ligne);
  const [entete, ...reste] = lignes;
  return reste.map((l) => Object.fromEntries(entete.map((nom, i) => [nom, l[i] || ''])));
}

export function fabriquer() {
  const mots = lireCsv(lire('lexique/images-lexique.csv'));
  const liste = {};
  for (const { wordId, fichier, emoji } of mots) {
    const cle = wordId.slice(2);
    if (Object.hasOwn(liste, cle)) throw new Error(`${wordId} : écrit deux fois`);
    if (!DOSSIERS.includes(fichier.split('/')[0]) || !existsSync(new URL(`assets/${fichier}`, root))) throw new Error(`${wordId} : dessin absent (${fichier})`);
    liste[cle] = emoji ? `${fichier}|${emoji}` : fichier;
  }
  const manifeste = JSON.parse(lire('assets/manifest.json'));
  for (const dossier of DOSSIERS) {
    const deja = new Set(manifeste[dossier]);
    manifeste[dossier] = [...manifeste[dossier], ...[...new Set(mots.map((m) => m.fichier))].filter((f) => f.startsWith(`${dossier}/`) && !deja.has(f)).sort()];
  }
  return { mots, images: `${JSON.stringify(liste, null, 0).replaceAll('","', '",\n"').replace('{"', '{\n"').replace(/"}$/, '"\n}')}\n`, manifeste: `${JSON.stringify(manifeste, null, 0).replaceAll('","', '",\n"').replaceAll('":["', '": [\n"').replaceAll('"],"', '"\n],\n"').replace('{"', '{\n"').replace(/"]}$/, '"\n]\n}')}\n` };
}

if (process.argv[1]?.endsWith('images-lexique.mjs')) {
  const { mots, images, manifeste } = fabriquer();
  if (process.argv.includes('--verifier')) {
    if (lire('assets/images-mots.json') !== images || lire('assets/manifest.json') !== manifeste) { console.error('assets/images-mots.json ou assets/manifest.json : relancer node tools/images-lexique.mjs'); process.exit(1); }
  } else {
    writeFileSync(new URL('assets/images-mots.json', root), images);
    writeFileSync(new URL('assets/manifest.json', root), manifeste);
  }
  console.log(`${mots.length} mots, ${new Set(mots.map((m) => m.fichier)).size} dessins`);
}
