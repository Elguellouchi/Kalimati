// site-qui-demenage.mjs — une seule adresse locale, servie tour à tour par chaque hébergeur, comme app.kalimati.ma pendant le déménagement :
// Vercel, Vercel arrêté (503 partout), aucune réponse (certificat pas encore prêt), puis Cloudflare Pages. Pour les essais ; ne parle jamais aux vrais sites.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fauxCloudflare } from '../faux-cloudflare.mjs';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const lancer = (outil, args, options) => { const fait = spawnSync(outil, args, { encoding: 'utf8', ...options }); if (fait.status !== 0) throw new Error(`${outil} ${args.join(' ')} : ${fait.stderr || fait.error}`); };

// Le site publié chez Cloudflare par cette branche, fabriqué par la commande donnée à Cloudflare.
export function publierCloudflare(nom) {
  lancer(process.execPath, ['tools/build-cloudflare.mjs', '--out', `.vercel-site-${nom}`], { cwd: RACINE, env: { ...process.env, CF_PAGES: '1', CF_PAGES_BRANCH: 'site-cloudflare' } });
  return path.join(RACINE, `.vercel-site-${nom}`);
}
// Une version déjà en ligne chez Vercel, reprise dans l'historique du dépôt, dans un dossier à part.
export function publierVercel(commit, dossier) {
  fs.mkdirSync(dossier, { recursive: true });
  lancer('git', ['-C', RACINE, 'archive', '-o', path.join(dossier, 'v.tar'), commit]);
  lancer('tar', ['-xf', path.join(dossier, 'v.tar'), '-C', dossier]);
  lancer(process.execPath, ['tools/build-vercel.mjs', '--mode', 'production'], { cwd: dossier });
  return path.join(dossier, '.vercel-site');
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream',
};
// Vercel : /index.html est servi tel quel, un morceau de son (Range) est rendu, un fichier absent donne une vraie erreur.
export function vercel(dossier) {
  const { headers } = JSON.parse(fs.readFileSync(path.join(path.dirname(dossier), 'vercel.json'), 'utf8'));
  return (adresse, demande) => {
    const { pathname, searchParams } = new URL(`https://site${adresse}`);
    const fichier = path.join(dossier, path.normalize(decodeURIComponent(pathname)), pathname.endsWith('/') ? 'index.html' : '');
    if (!fichier.startsWith(dossier) || !fs.existsSync(fichier) || !fs.statSync(fichier).isFile()) return { code: 404, entetes: { 'content-type': 'text/plain' }, corps: Buffer.from('NOT_FOUND') };
    const corps = fs.readFileSync(fichier); const etag = `"${createHash('md5').update(`vercel ${corps.length}`).update(corps).digest('hex')}"`;
    const regles = headers.filter(({ source, has = [] }) => new RegExp(`^${source}$`).test(pathname) && has.every(({ key }) => searchParams.has(key))).flatMap((regle) => regle.headers.map(({ key, value }) => [key.toLowerCase(), value]));
    const entetes = { 'cache-control': 'public, max-age=0, must-revalidate', ...Object.fromEntries(regles), 'content-type': TYPES[path.extname(fichier)], etag, 'accept-ranges': 'bytes' };
    if (demande['if-none-match'] === etag) return { code: 304, entetes, corps: Buffer.alloc(0) };
    const [, debut, bout] = /^bytes=(\d+)-(\d*)$/.exec(demande.range || '') || [];
    if (!debut) return { code: 200, entetes, corps };
    const fin = bout ? Math.min(Number(bout), corps.length - 1) : corps.length - 1;
    return { code: 206, entetes: { ...entetes, 'content-range': `bytes ${debut}-${fin}/${corps.length}` }, corps: corps.subarray(Number(debut), fin + 1) };
  };
}
export const cloudflare = (dossier) => fauxCloudflare(dossier);
export const arrete = () => ({ code: 503, entetes: { 'content-type': 'text/plain; charset=utf-8', 'x-vercel-error': 'DEPLOYMENT_PAUSED' }, corps: Buffer.from('This deployment is temporarily paused') });
export const muet = () => null; // la connexion se coupe : pas de réseau, ou certificat pas encore prêt

export async function ouvrirAdresse(hebergeur) {
  const site = { hebergeur, demandes: [] };
  const serveur = http.createServer((req, res) => {
    const reponse = site.hebergeur(req.url, req.headers);
    site.demandes.push({ adresse: req.url, code: reponse?.code || 0, plage: req.headers.range || '' });
    if (!reponse) { res.destroy(); return; }
    res.writeHead(reponse.code, { ...reponse.entetes, ...(reponse.code === 304 ? {} : { 'content-length': reponse.corps.length }) });
    res.end(req.method === 'HEAD' || reponse.code === 304 ? undefined : reponse.corps);
  });
  await new Promise((r) => { serveur.listen(0, '127.0.0.1', r); });
  site.url = `http://127.0.0.1:${serveur.address().port}`;
  site.fermer = () => new Promise((r) => { serveur.closeAllConnections?.(); serveur.close(r); });
  // Attend que plus rien ne soit demandé pendant `calme` ms.
  site.repos = async (calme = 2500, max = 150_000) => {
    const debut = Date.now(); let vu = -1; let stable = debut;
    while (Date.now() - debut < max && Date.now() - stable < calme) {
      if (site.demandes.length !== vu) { vu = site.demandes.length; stable = Date.now(); }
      await new Promise((r) => { setTimeout(r, 200); });
    }
    return site.demandes.length;
  };
  return site;
}
