// faux-cloudflare.mjs — sert un dossier exactement comme Cloudflare Pages, pour les essais. Aucune dépendance, aucun accès à internet.
// Règles recopiées de leur propre programme (outil officiel « wrangler » 4.177.0, relu le 26/12/2026), puis comparées à cet outil, fichier par fichier.
// Ce qui surprend chez eux, et que l'application doit supporter :
// - « /index.html » n'est pas servi : il renvoie vers « / ». Un navigateur refuse d'ouvrir une page gardée après un tel renvoi ;
// - un fichier absent reçoit la page d'accueil, comme si tout allait bien, tant qu'il n'y a pas de 404.html ;
// - un morceau de fichier (en-tête Range) n'existe pas : tout le fichier part, avec le code 200.
// Une ligne de réglage mal écrite est ignorée en silence chez eux. Ici, elle arrête l'essai.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream',
};
// Jamais publiés comme des fichiers : ce sont des réglages, ou des dossiers que Cloudflare saute.
export const PAS_PUBLIES = /^(?:_headers|_redirects|_routes\.json|_worker\.js|functions|\.wrangler)(?:\/|$)|(?:^|\/)(?:\.DS_Store|node_modules|\.git)(?:\/|$)/;

export function lireRenvois(texte) {
  const renvois = new Map();
  for (const brute of texte.split('\n')) {
    const ligne = brute.trim();
    if (!ligne || ligne.startsWith('#')) continue;
    const [de, vers, code = '302', ...reste] = ligne.split(/\s+/);
    if (!vers || reste.length || !/^\/[^*:]*$/.test(de) || !/^\/[^*:]*$/.test(vers) || !/^(?:200|30[12378])$/.test(code)) throw new Error(`_redirects, ligne refusée : ${ligne}`);
    if (de.endsWith('/') && /\/index(?:\.html)?$/.test(vers)) throw new Error(`_redirects, renvoi sans fin : ${ligne}`);
    if (renvois.has(de)) throw new Error(`_redirects, deux fois la même adresse : ${de}`);
    renvois.set(de, { vers, code: Number(code) });
  }
  return renvois;
}

export function lireEntetes(texte) {
  const regles = [];
  for (const brute of texte.split('\n')) {
    const ligne = brute.trim();
    if (!ligne || ligne.startsWith('#')) continue;
    if (ligne.length > 2000) throw new Error(`_headers, ligne trop longue : ${ligne.slice(0, 60)}`);
    if (/^(?:https:\/\/|\/)/.test(ligne)) {
      if (ligne.split('*').length > 2) throw new Error(`_headers, deux étoiles : ${ligne}`);
      const motif = ligne.split('*').map((bout) => bout.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/(?<=^https:\/\/|\.):\w+/g, '[^/.]+')).join('.*');
      regles.push({ adresse: ligne, avecHote: ligne.startsWith('https://'), motif: new RegExp(`^${motif}$`), poser: {}, retirer: [] });
      continue;
    }
    const regle = regles.at(-1);
    const [, nom, valeur] = /^([\w-]+):\s*(\S.*)$/.exec(ligne) || [];
    if (!regle || !(nom || ligne.startsWith('! '))) throw new Error(`_headers, ligne refusée : ${ligne}`);
    if (nom) regle.poser[nom.toLowerCase()] = regle.poser[nom.toLowerCase()] ? `${regle.poser[nom.toLowerCase()]}, ${valeur}` : valeur;
    else regle.retirer.push(ligne.slice(2).trim().toLowerCase());
  }
  if (regles.length > 100) throw new Error(`_headers : ${regles.length} règles, 100 au plus`);
  return regles;
}

const lister = (dossier, dans = '') => readdirSync(join(dossier, dans), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? lister(dossier, `${dans}${e.name}/`) : [`${dans}${e.name}`]));
export const fichiersPublies = (dossier) => lister(dossier).filter((nom) => !PAS_PUBLIES.test(nom));

// Rend une fonction : (adresse demandée, en-têtes de la demande) -> { code, entetes, corps }.
export function fauxCloudflare(dossier, { hote = 'app.kalimati.ma' } = {}) {
  const reglage = (nom) => (existsSync(join(dossier, nom)) ? readFileSync(join(dossier, nom), 'utf8') : '');
  const presents = new Set(fichiersPublies(dossier).map((nom) => `/${nom}`));
  const renvois = lireRenvois(reglage('_redirects')); const regles = lireEntetes(reglage('_headers'));

  function trouver(demandee, recherche, demande) {
    let chemin = demandee;
    const renvoi = renvois.get(chemin);
    if (renvoi && renvoi.code !== 200) return { code: renvoi.code, entetes: { location: `${renvoi.vers}${recherche}` } };
    if (renvoi) chemin = renvoi.vers;
    try { chemin = decodeURIComponent(chemin); } catch { /* adresse mal écrite : prise telle quelle, comme chez eux */ }
    const servir = (nom, code = 200) => {
      const corps = readFileSync(join(dossier, nom)); const type = TYPES[extname(nom)];
      if (!type) throw new Error(`type de fichier jamais comparé à Cloudflare : ${nom}`);
      if (code === 404) return { code, entetes: { 'content-type': type }, corps };
      const etag = `"${createHash('md5').update(corps).digest('hex')}"`; // chez eux, une autre empreinte ; même rôle
      if ([etag, `W/${etag}`].includes(demande['if-none-match'])) return { code: 304, entetes: {} };
      return { code: 200, entetes: { etag, 'content-type': type, ...(demande.range || demande.authorization ? {} : { 'cache-control': 'public, max-age=0, must-revalidate' }) }, corps };
    };
    const vers = (adresse) => ({ code: 308, entetes: { location: `${adresse.split('/').map(encodeURIComponent).join('/')}${recherche}` } });
    const absent = () => {
      for (let ici = chemin; ici;) { ici = ici.slice(0, ici.lastIndexOf('/')); if (presents.has(`${ici}/404.html`)) return servir(`${ici}/404.html`, 404); }
      return presents.has('/index.html') ? servir('/index.html') : { code: 404, entetes: {} };
    };
    if (chemin.endsWith('/')) {
      if (presents.has(`${chemin}index.html`)) return servir(`${chemin}index.html`);
      if (chemin.endsWith('/index/')) return vers(chemin.slice(0, -6));
      return presents.has(chemin.replace(/\/$/, '.html')) ? vers(chemin.slice(0, -1)) : absent();
    }
    if (presents.has(chemin)) {
      if (!chemin.endsWith('.html')) return servir(chemin);
      const court = chemin.slice(0, -5);
      if (court.endsWith('/index')) return vers(court.replace(/index$/, ''));
      return presents.has(court) || court === '/' ? servir(chemin) : vers(court);
    }
    if (chemin.endsWith('/index')) return vers(chemin.slice(0, -5));
    if (presents.has(`${chemin}.html`)) return servir(`${chemin}.html`);
    return presents.has(`${chemin}/index.html`) ? vers(`${chemin}/`) : absent();
  }

  return (adresse, demande = {}) => {
    const { pathname, search } = new URL(`https://${hote}${adresse}`);
    const reponse = trouver(pathname, search, demande);
    const entetes = { ...reponse.entetes, 'access-control-allow-origin': '*', 'referrer-policy': 'strict-origin-when-cross-origin', ...(reponse.entetes['content-type'] ? { 'x-content-type-options': 'nosniff' } : {}) };
    const poses = new Set();
    for (const { avecHote, motif, poser, retirer } of regles) {
      if (!motif.test(avecHote ? `https://${hote}${pathname}` : pathname)) continue;
      for (const nom of retirer) delete entetes[nom];
      for (const [nom, valeur] of Object.entries(poser)) { entetes[nom] = poses.has(nom) && entetes[nom] ? `${entetes[nom]}, ${valeur}` : valeur; poses.add(nom); }
    }
    if (reponse.code === 404) entetes['cache-control'] = 'no-store';
    return { code: reponse.code, entetes, corps: reponse.corps || Buffer.alloc(0) };
  };
}
