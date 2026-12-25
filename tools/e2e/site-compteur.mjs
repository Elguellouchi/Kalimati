// site-compteur.mjs — version légère (11.13) : un petit site d'essai qui COMPTE chaque demande, comme Vercel (une réponse « inchangé », 304, compte aussi).
// Il sert un dossier publié (tools/build-vercel.mjs), peut passer d'une version à l'autre, couper le réseau au milieu d'un fichier ou ralentir.
// Aucune dépendance. Ne parle jamais au vrai site : les essais en ligne sont interdits (offre gratuite de Vercel).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fairePaquets } from '../paquets.mjs';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8', '.bin': 'application/octet-stream',
};

// Fabrique le dossier publié d'une version, comme Vercel. `source` : un dossier du dépôt (le nôtre, ou une ancienne version extraite de git).
export function publier(nom, { source = RACINE, mode = 'production' } = {}) {
  const sortie = `.vercel-site-e2e-${nom}`;
  const fait = spawnSync(process.execPath, [path.join(source, 'tools/build-vercel.mjs'), '--out', sortie, '--mode', mode], { cwd: source, encoding: 'utf8' });
  if (fait.status !== 0) throw new Error(`publication ${nom} : ${fait.stderr}`);
  return path.join(source, sortie);
}

// La version d'après : le même site publié, avec un autre numéro et les fichiers changés par `change(lire, ecrire)`.
export function versionSuivante(dossier, nom, point, change = () => {}) {
  const sortie = path.join(path.dirname(dossier), `.vercel-site-e2e-${nom}`);
  fs.rmSync(sortie, { recursive: true, force: true });
  fs.cpSync(dossier, sortie, { recursive: true });
  const lire = (rel) => fs.readFileSync(path.join(sortie, rel));
  const ecrire = (rel, corps) => fs.writeFileSync(path.join(sortie, rel), corps);
  const remplacer = (rel, ...paires) => ecrire(rel, paires.reduce((texte, [avant, apres]) => texte.replace(avant, apres), lire(rel).toString('utf8')));
  const tiret = `v${point.replaceAll('.', '-')}`;
  remplacer('sw.js', [/const EMPREINTE = '[^']*'/, "const EMPREINTE = ''"], [/const CACHE_VERSION = '[^']*'/, `const CACHE_VERSION = '${tiret}'`]);
  remplacer('modules/demarrage.js', ['const GROUPE = true;', 'const GROUPE = false;']);
  remplacer('modules/version.js', [/v\d+\.\d+(?=')/, `v${point}`], [/kalimati-v[\d-]+/, `kalimati-${tiret}`], [/kalimati-essai-v[\d-]+/, `kalimati-essai-${tiret}`]);
  remplacer('index.html', [/(name="kalimati-version" content=")[^"]+/, `$1v${point}`]);
  change(lire, ecrire);
  if (!fairePaquets(sortie)) throw new Error('version suivante : paquets non faits');
  return sortie;
}

// Une ancienne version du dépôt, dans un dossier à part.
export function ancienneVersion(commit, dossier) {
  if (!fs.existsSync(path.join(dossier, 'sw.js'))) {
    fs.mkdirSync(dossier, { recursive: true });
    const archive = path.join(dossier, 'v.tar');
    for (const [outil, args] of [['git', ['-C', RACINE, 'archive', '-o', archive, commit]], ['tar', ['-xf', archive, '-C', dossier]]]) {
      const fait = spawnSync(outil, args, { encoding: 'utf8' });
      if (fait.status !== 0) throw new Error(`${outil} ${commit} : ${fait.stderr}`);
    }
    fs.rmSync(archive);
  }
  return dossier;
}

// Les en-têtes de vercel.json de la version servie : le navigateur garde, ou redemande, comme sur le vrai site.
const regles = new Map();
function reglesDe(dossier, adresse) {
  if (!regles.has(dossier)) regles.set(dossier, JSON.parse(fs.readFileSync(path.join(path.dirname(dossier), 'vercel.json'), 'utf8')).headers.map(({ source, has = [], headers }) => [new RegExp(`^${source}$`), has, headers]));
  return Object.fromEntries(regles.get(dossier).filter(([source, has]) => source.test(adresse.pathname) && has.every(({ key }) => adresse.searchParams.has(key))).flatMap(([, , headers]) => headers.map(({ key, value }) => [key, value])));
}

export async function ouvrirSite(dossier, { port = 0, hote = '127.0.0.1' } = {}) {
  const site = { dossier, demandes: [], panne: null, delai: 0 };
  const serveur = http.createServer(async (req, res) => {
    const adresse = new URL(req.url, 'http://site');
    let chemin = decodeURIComponent(adresse.pathname);
    if (chemin.endsWith('/')) chemin += 'index.html';
    const fichier = path.join(site.dossier, path.normalize(chemin));
    const ligne = { chemin: chemin.slice(1), recherche: adresse.search, code: 0, octets: 0, plage: req.headers.range || '', quand: Date.now() };
    site.demandes.push(ligne);
    if (site.delai) await new Promise((r) => { setTimeout(r, site.delai); });
    const panne = site.panne?.(ligne);
    if (panne === 'coupe') { res.destroy(); return; }
    if (typeof panne === 'number') { ligne.code = panne; res.writeHead(panne); res.end('panne'); return; }
    if (!fichier.startsWith(site.dossier) || !fs.existsSync(fichier) || !fs.statSync(fichier).isFile()) { ligne.code = 404; res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('absent'); return; }
    const corps = fs.readFileSync(fichier);
    const etag = `"${createHash('md5').update(corps).digest('hex')}"`;
    const entetes = { 'Content-Type': TYPES[path.extname(fichier)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate', ...reglesDe(site.dossier, adresse), ETag: etag, 'Accept-Ranges': 'bytes' };
    if (req.headers['if-none-match'] === etag) { ligne.code = 304; res.writeHead(304, entetes); res.end(); return; }
    const plage = /^bytes=(\d+)-(\d*)$/.exec(ligne.plage);
    if (plage) {
      const fin = plage[2] ? Math.min(Number(plage[2]), corps.length - 1) : corps.length - 1;
      const part = corps.subarray(Number(plage[1]), fin + 1);
      ligne.code = 206; ligne.octets = part.length;
      res.writeHead(206, { ...entetes, 'Content-Length': part.length, 'Content-Range': `bytes ${plage[1]}-${fin}/${corps.length}` });
      res.end(part); return;
    }
    ligne.code = 200; ligne.octets = corps.length;
    res.writeHead(200, { ...entetes, 'Content-Length': corps.length });
    if (panne === 'moitie') { ligne.octets = corps.length >> 1; res.write(corps.subarray(0, corps.length >> 1), () => { setTimeout(() => res.destroy(), 20); }); return; }
    res.end(corps);
  });
  await new Promise((r) => { serveur.listen(port, hote, r); });
  site.url = `http://${hote}:${serveur.address().port}`;
  site.zero = () => { site.demandes = []; };
  site.fermer = () => new Promise((r) => { serveur.closeAllConnections?.(); serveur.close(r); });
  // Attend que plus rien ne soit demandé pendant `calme` ms, puis rend le compte par sorte.
  site.compte = async ({ calme = 4000, max = 110000 } = {}) => {
    const debut = Date.now(); let vu = -1; let stable = Date.now();
    while (Date.now() - debut < max && Date.now() - stable < calme) {
      if (site.demandes.length !== vu) { vu = site.demandes.length; stable = Date.now(); }
      await new Promise((r) => { setTimeout(r, 200); });
    }
    const sortes = {};
    const sorte = ({ chemin }) => (/^paquets\//.test(chemin) ? 'paquets' : /^voix\/\w+\/.*mp3$/.test(chemin) ? 'sons' : /^assets\/(mulberry|emoji|kalimati)\/.*svg$/.test(chemin) ? 'images' : /\.js$/.test(chemin) ? 'js' : /\.css$/.test(chemin) ? 'css' : 'autres');
    for (const d of site.demandes) sortes[sorte(d)] = (sortes[sorte(d)] || 0) + 1;
    return { total: site.demandes.length, megas: Math.round(site.demandes.reduce((s, d) => s + d.octets, 0) / 1e5) / 10, secondes: Math.round((stable - debut) / 1000), ...sortes };
  };
  return site;
}
