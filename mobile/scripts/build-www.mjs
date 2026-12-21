// mobile/scripts/build-www.mjs — Lot V : copie l'application web dans mobile/www pour la coque Capacitor.
// La liste des fichiers et dossiers vient de tools/site-files.mjs, sinon tools/build-pages.mjs (même liste que le site publié) :
// rien n'est réécrit, rien n'est minifié. Les fichiers restent ceux de la branche courante.
// Aucune requête réseau. Lancement : `npm run build:www` dans mobile/.
import { cp, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const OUT = resolve(HERE, '..', 'www');

export async function webFileLists() {
  // Lot Vercel : la liste vit dans tools/site-files.mjs quand il existe (partagée par Pages et Vercel).
  const shared = await readFile(join(ROOT, 'tools', 'site-files.mjs'), 'utf8').catch(() => null);
  const where = shared ? 'tools/site-files.mjs' : 'tools/build-pages.mjs';
  const source = shared || await readFile(join(ROOT, 'tools', 'build-pages.mjs'), 'utf8');
  const list = (name) => {
    const match = new RegExp(`const ${name} = \\[([^\\]]*)\\]`).exec(source);
    if (!match) throw new Error(`liste ${name} introuvable dans ${where}`);
    return [...match[1].matchAll(/'([^']+)'/g)].map((item) => item[1]);
  };
  return { files: list('FILES'), dirs: list('DIRS') };
}

export async function buildWww() {
  const { files, dirs } = await webFileLists();
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  for (const file of files) await cp(join(ROOT, file), join(OUT, file));
  for (const dir of dirs) {
    const from = join(ROOT, dir);
    if ((await stat(from).catch(() => null))?.isDirectory()) await cp(from, join(OUT, dir), { recursive: true });
  }
  return { files: files.length, dirs: dirs.length, out: OUT };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await buildWww();
  console.log(`✅ www prêt : ${result.files} fichiers et ${result.dirs} dossiers copiés dans ${result.out}`);
}
