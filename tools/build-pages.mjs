import { access, cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

// Lot Vercel : la liste des fichiers publiés vit dans site-files.mjs (partagée avec build-vercel.mjs).
import { FILES, DIRS, checkSite, isPublished, requireSource } from './site-files.mjs';
import { fairePaquets } from './paquets.mjs';
const TEXT_FILE = /\.(?:html?|js|mjs|css|json|webmanifest|svg|xml|txt|csv)$/i;

function option(name) {
  const index = process.argv.indexOf(`--${name}`);
  const value = process.argv[index + 1];
  if (index < 0 || !value || value.startsWith('--')) throw new Error(`--${name} manquant`);
  return value;
}

const inside = (parent, child) => {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
};
const exists = async (target) => access(target).then(() => true).catch(() => false);

async function normalizeText(target) {
  if (!TEXT_FILE.test(target)) return;
  const content = await readFile(target, 'utf8');
  if (content.includes('\r\n')) await writeFile(target, content.replace(/\r\n/g, '\n'));
}

async function normalizeTree(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = resolve(directory, entry.name);
    if (entry.isDirectory()) await normalizeTree(target);
    else await normalizeText(target);
  }
}

async function copyAllowed(from, to, recursive = false) {
  await cp(from, to, {
    recursive,
    filter: async (source) => {
      if ((await lstat(source)).isSymbolicLink()) throw new Error(`lien refusé : ${source}`);
      return isPublished(source);
    },
  });
  if (recursive) await normalizeTree(to);
  else await normalizeText(to);
}

// Lot AL (A23-15) : chaque branche est contrôlée avec SA propre liste. Un fichier ajouté dans essai et pas encore dans
// main ne bloque donc pas la publication, mais un fichier manquant dans l'une des deux, si.
async function listsOf(source) {
  const own = resolve(source, 'tools', 'site-files.mjs');
  if (!(await exists(own))) return { files: FILES, dirs: DIRS };
  const module = await import(pathToFileURL(own).href);
  return { files: module.FILES, dirs: module.DIRS };
}

const cwd = await realpath(process.cwd());
const main = await realpath(resolve(option('main')));
const essai = await realpath(resolve(option('essai')));
const out = resolve(cwd, option('out'));
if (!['_site', '_pages-site'].includes(basename(out))) throw new Error('la sortie doit se terminer par _site ou _pages-site');
if ((await lstat(out).catch(() => null))?.isSymbolicLink()) throw new Error('la sortie ne peut pas être un lien');
for (const source of [main, essai]) {
  if (inside(source, out) || inside(out, source)) throw new Error('la sortie et les sources doivent être des dossiers séparés');
}
const lists = new Map();
for (const source of new Set([main, essai])) {
  lists.set(source, await listsOf(source));
  await requireSource(source, lists.get(source));
}

const staging = await mkdtemp(resolve(cwd, `${basename(out)}.tmp-`));
const backup = `${staging}.old`;
let backedUp = false;
try {
  for (const [source, destination] of [[main, staging], [essai, resolve(staging, 'essai')]]) {
    const { files, dirs } = lists.get(source);
    await mkdir(destination, { recursive: true });
    for (const name of files) await copyAllowed(resolve(source, name), resolve(destination, name));
    for (const name of dirs) await copyAllowed(resolve(source, name), resolve(destination, name), true);
    await checkSite(destination);
    fairePaquets(destination); // version légère (11.13) ; une ancienne branche, sans EMPREINTE dans sw.js, est publiée telle quelle
  }
  await writeFile(resolve(staging, '.nojekyll'), '');
  if (await exists(out)) {
    await rename(out, backup);
    backedUp = true;
  }
  await rename(staging, out);
} catch (error) {
  let restoreError = null;
  if (backedUp) {
    try { await rename(backup, out); } catch (caught) { restoreError = caught; }
  }
  await rm(staging, { recursive: true, force: true });
  if (restoreError) throw new AggregateError([error, restoreError], 'échec du remplacement et de la restauration de l’artefact');
  throw error;
}
if (backedUp) await rm(backup, { recursive: true, force: true });
console.log(`Artefact Pages combiné : ${out}`);
