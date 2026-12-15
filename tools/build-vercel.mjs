// build-vercel.mjs — prépare le dossier publié sur Vercel (lot Vercel, aperçu).
// Lancé par Vercel (voir vercel.json). Aucune dépendance, aucune requête réseau.
//
// Règles :
// - on publie seulement les fichiers de l'application (même liste que GitHub Pages, site-files.mjs) ;
//   jamais docs/, supabase/, tools/, les journaux .log ni AGENTS.md ;
// - aperçu (VERCEL_ENV différent de « production ») : l'appli est rangée sous /essai/.
//   Elle se comporte alors comme la version d'essai : clés « essai- » séparées,
//   Espace Pro et synchronisation serveur refusés. Un aperçu ne peut donc rien écrire
//   sur le serveur Supabase des familles. La racine renvoie vers /essai/ ;
// - production (seulement après le « oui » d'Aziz pour basculer) : l'appli est à la racine.
//
// Usage : node tools/build-vercel.mjs [--out .vercel-site] [--mode preview|production]
import { cp, lstat, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES, DIRS, REQUIRED } from './site-files.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEXT_FILE = /\.(?:html?|js|mjs|css|json|webmanifest|svg|xml|txt|csv)$/i;

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  const value = process.argv[index + 1];
  return index >= 0 && value && !value.startsWith('--') ? value : fallback;
}

const mode = option('mode', process.env.VERCEL_ENV === 'production' ? 'production' : 'preview');
if (!['preview', 'production'].includes(mode)) throw new Error(`mode inconnu : ${mode}`);
const out = resolve(ROOT, option('out', '.vercel-site'));
if (!out.startsWith(`${ROOT}/`) || !/[/\\]\.vercel-site[^/\\]*$/.test(out)) {
  throw new Error('la sortie doit être un dossier .vercel-site* dans le dépôt');
}

async function normalizeTree(target) {
  const info = await stat(target);
  if (info.isDirectory()) {
    for (const entry of await readdir(target)) await normalizeTree(resolve(target, entry));
  } else if (TEXT_FILE.test(target)) {
    const content = await readFile(target, 'utf8');
    if (content.includes('\r\n')) await writeFile(target, content.replace(/\r\n/g, '\n'));
  }
}

const noLinks = async (source) => {
  if ((await lstat(source)).isSymbolicLink()) throw new Error(`lien refusé : ${source}`);
  return true;
};

for (const name of REQUIRED) {
  const info = await stat(resolve(ROOT, name)).catch(() => null);
  if (!info?.isFile()) throw new Error(`${name} absent`);
}

await rm(out, { recursive: true, force: true });
const appDir = mode === 'production' ? out : resolve(out, 'essai');
await mkdir(appDir, { recursive: true });
for (const name of FILES) {
  const from = resolve(ROOT, name);
  if (await stat(from).catch(() => null)) await cp(from, resolve(appDir, name), { filter: noLinks });
}
for (const name of DIRS) {
  const from = resolve(ROOT, name);
  if (await stat(from).catch(() => null)) await cp(from, resolve(appDir, name), { recursive: true, filter: noLinks });
}
await normalizeTree(appDir);

if (mode === 'preview') {
  // Page d'accueil de l'aperçu : renvoie vers /essai/ (aucun script, aucune requête externe).
  await writeFile(resolve(out, 'index.html'), `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
  <meta http-equiv="refresh" content="0; url=./essai/">
  <meta name="robots" content="noindex">
  <title>Kalimati — aperçu</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 2rem;">
  <p>Aperçu de Kalimati : <a href="./essai/">ouvrir l’application d’essai</a>.</p>
</body>
</html>
`);
}

console.log(`Kalimati pour Vercel (${mode}) : ${out}`);
