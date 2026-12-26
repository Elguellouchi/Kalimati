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
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES, DIRS, checkSite, isPublished, requireSource } from './site-files.mjs';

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
// Lot AL (A23-16) : chemin comparé avec « relative », pas avec « / » : Windows écrit « \ » et l'outil refusait toujours.
const rel = relative(ROOT, out);
if (isAbsolute(rel) || !/^\.vercel-site[^/\\]*$/.test(rel)) {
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
  return isPublished(source);
};

// Lot AL (A23-15) : un fichier ou un dossier absent arrête la publication, au lieu d'être sauté en silence.
await requireSource(ROOT);

await rm(out, { recursive: true, force: true });
const appDir = mode === 'production' ? out : resolve(out, 'essai');
await mkdir(appDir, { recursive: true });
for (const name of FILES) await cp(resolve(ROOT, name), resolve(appDir, name), { filter: noLinks });
for (const name of DIRS) await cp(resolve(ROOT, name), resolve(appDir, name), { recursive: true, filter: noLinks });
await normalizeTree(appDir);
const checked = await checkSite(appDir);
// Version légère (11.13) : les paquets se font en dernier, sur les fichiers tels qu'ils partent.
// Version de secours (11.14) : sans paquets, l'application redemande ses fichiers au site, comme en 11.12.
const paquets = null;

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

console.log(`Kalimati pour Vercel (${mode}) : ${out} — ${checked} fichiers hors ligne, sons et images vérifiés${paquets ? `, ${paquets.sons} sons identiques dans ${paquets.paquets} paquets (${paquets.empreinte})` : ', sans paquets'}`);
