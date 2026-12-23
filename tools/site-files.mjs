// site-files.mjs — liste unique des fichiers publiés de l'application.
// Partagée par tools/build-pages.mjs (GitHub Pages), tools/build-vercel.mjs (Vercel) et mobile/scripts/build-www.mjs
// (applications), pour que tous publient exactement les mêmes fichiers
// (jamais docs/, supabase/, tools/, journaux .log ni AGENTS.md).
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

export const FILES = ['index.html', 'boot-guard.js', 'theme-boot.js', 'style.css', 'app.js', 'db.js', 'data.js', 'speech.js', 'media.js', 'editor.js', 'backup.js', 'manifest.webmanifest', 'sw.js'];
// Lot I (v10.79) : les feuilles css/lot-i-*.css complètent style.css ; sans elles,
// l'artefact publié et les tests Playwright servaient la coque sans le nouveau design.
// Lot AL (A23-17) : « locales » n'y est plus. L'application lit modules/locales-data.js, jamais locales/*.json.
export const DIRS = ['assets', 'contenu', 'css', 'decouvrir', 'icons', 'modules', 'voix'];
// Lot AL (A23-15) : tout est obligatoire. Un fichier absent arrête la publication au lieu d'être sauté en silence.
export const REQUIRED = FILES;

// Rapports de fabrication des voix amazighes : utiles dans le dépôt, inutiles dans le téléphone (A23-17).
export const isPublished = (path) => !/(?:^|[\\/])amz-[a-z]+-rapport\.json$/.test(path);

const isKind = async (path, kind) => {
  const info = await stat(path).catch(() => null);
  return Boolean(info && (kind === 'dir' ? info.isDirectory() : info.isFile()));
};

// Avant de copier : le dossier source est-il complet ?
export async function requireSource(root, { files = FILES, dirs = DIRS } = {}) {
  for (const name of files) if (!(await isKind(resolve(root, name)))) throw new Error(`${name} absent de ${root}`);
  for (const name of dirs) if (!(await isKind(resolve(root, name), 'dir'))) throw new Error(`dossier ${name} absent de ${root}`);
}

// Après la copie : tout ce que l'application demande hors ligne (sw.js), chaque son et chaque image annoncés sont là.
// Rend le nombre de fichiers vérifiés ; une liste vide est une erreur, pas une réussite.
export async function checkSite(dir) {
  const worker = await readFile(resolve(dir, 'sw.js'), 'utf8');
  const wanted = new Set([...worker.matchAll(/'\.\/([^'?$]+)(?:\?[^']*)?'/g)].map((match) => match[1]).filter((name) => !name.endsWith('/')));
  if (!wanted.size) throw new Error(`aucun fichier hors ligne lu dans sw.js (${dir})`);
  const offline = wanted.size;
  const voices = JSON.parse(await readFile(resolve(dir, 'voix/index.json'), 'utf8'));
  for (const lang of ['fr', 'dr']) for (const id of Object.keys(voices[lang] || {})) wanted.add(`voix/${lang}/${id}.mp3`);
  if (wanted.size === offline) throw new Error(`aucune voix dans voix/index.json (${dir})`);
  const pictures = JSON.parse(await readFile(resolve(dir, 'assets/manifest.json'), 'utf8'));
  for (const list of Object.values(pictures)) if (Array.isArray(list)) for (const name of list) wanted.add(`assets/${name}`);
  const missing = [];
  for (const name of wanted) if (!(await isKind(resolve(dir, name)))) missing.push(name);
  if (missing.length) throw new Error(`${missing.length} fichier(s) annoncé(s) mais absent(s) : ${missing.slice(0, 5).join(', ')}`);
  return wanted.size;
}
