// L0-03b : tout petit serveur statique pour les tests, écrit avec node:http seul (aucune dépendance).
// Il imite GitHub Pages : mêmes types de contenu, pas de listing de dossier, introuvable hors du projet.
// Usage : node tools/serve.mjs   (port 4173, ou PORT=5199 pour tools/test-privacy-network.mjs)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const LOCAL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv.includes('--artifact') && !process.env.SERVE_ROOT) {
  const buildRoot = path.resolve(LOCAL_ROOT, '..', `${path.basename(LOCAL_ROOT)}-e2e`);
  fs.mkdirSync(buildRoot, { recursive: true });
  const build = spawnSync(process.execPath, [
    path.join(LOCAL_ROOT, 'tools', 'build-pages.mjs'),
    '--main', LOCAL_ROOT,
    '--essai', LOCAL_ROOT,
    '--out', '_site',
  ], { cwd: buildRoot, stdio: 'inherit' });
  if (build.error) throw build.error;
  if (build.status !== 0) process.exit(build.status ?? 1);
  process.env.SERVE_ROOT = path.join(buildRoot, '_site');
}
const ARTIFACT_ROOT = process.env.SERVE_ROOT;
const ROOT = ARTIFACT_ROOT ? path.resolve(ARTIFACT_ROOT) : LOCAL_ROOT;
const REAL_ROOT = fs.realpathSync(ROOT);
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

// Le type des .js est relevé sur le site publié (application/javascript; charset=utf-8).
// Un module refusé comme « texte » ne se charge pas : le test serait rouge pour une raison de serveur.
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/vnd.microsoft.icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8',
};

// no-store : un test ne doit jamais relire un fichier oublié en cache par le navigateur.
const HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

function resolve(urlPath) {
  let clean;
  try {
    clean = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  } catch {
    // Lot J bis : une URL mal encodée ne doit pas tuer le serveur de test.
    // Sans ce garde-fou, l'exception faisait tomber le serveur au milieu de la suite
    // et les tests suivants échouaient en « ERR_CONNECTION_REFUSED ».
    return null;
  }
  let file = path.normalize(path.join(ROOT, clean));
  if (!file.startsWith(ROOT + path.sep) && file !== ROOT) return null; // hors du projet : refusé
  if (clean.endsWith('/')) file = path.join(file, 'index.html');
  if (!path.extname(file) && !fs.existsSync(file)) file += '.html';
  return file;
}

// Lot AL (A23-40) : l'iPhone demande les sons par morceaux (en-tête Range), et le vrai site répond 206.
// Rend [début, fin], null si l'en-tête est absent ou d'une autre forme (tout le fichier part), 'refus' hors du fichier.
export function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) return Number(match[2]) ? [Math.max(0, size - Number(match[2])), size - 1] : 'refus';
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (match[2] && Number(match[2]) < start) return null;
  return start >= size ? 'refus' : [start, end];
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...HEADERS, Allow: 'GET, HEAD' });
    res.end();
    return;
  }
  let requestPath = req.url || '/';
  if (requestPath.split('?')[0] === '/essai') {
    const query = requestPath.includes('?') ? requestPath.slice(requestPath.indexOf('?')) : '';
    res.writeHead(302, { ...HEADERS, Location: `/essai/${query}` });
    res.end();
    return;
  }
  if (!ARTIFACT_ROOT && requestPath.startsWith('/essai/')) requestPath = requestPath.slice('/essai'.length);
  const file = resolve(requestPath);
  let realFile = null;
  if (file) {
    try { realFile = fs.realpathSync(file); } catch {}
  }
  const rel = realFile ? path.relative(REAL_ROOT, realFile) : '..';
  const contained = rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
  // Comme GitHub Pages : « /decouvrir » renvoie vers « /decouvrir/ », sinon les liens de la page sont faux.
  if (realFile && contained && !requestPath.split('?')[0].endsWith('/') && fs.statSync(realFile).isDirectory() && fs.existsSync(path.join(realFile, 'index.html'))) {
    const [folder, query] = (req.url || '/').split('?');
    res.writeHead(302, { ...HEADERS, Location: `/${folder.replace(/^\/+/, '')}/${query ? `?${query}` : ''}` });
    res.end();
    return;
  }
  if (!realFile || !contained || !fs.statSync(realFile).isFile()) {
    res.writeHead(404, { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><meta charset="utf-8"><title>404</title><p>Introuvable.</p>');
    return;
  }
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const whole = fs.readFileSync(file);
  const range = byteRange(req.headers.range, whole.length);
  if (range === 'refus') {
    res.writeHead(416, { ...HEADERS, 'Content-Range': `bytes */${whole.length}` });
    res.end();
    return;
  }
  const body = range ? whole.subarray(range[0], range[1] + 1) : whole;
  res.writeHead(range ? 206 : 200, {
    ...HEADERS, 'Content-Type': type, 'Content-Length': body.length, 'Accept-Ranges': 'bytes',
    ...(range ? { 'Content-Range': `bytes ${range[0]}-${range[1]}/${whole.length}` } : {}),
  });
  res.end(req.method === 'HEAD' ? undefined : body);
});

server.listen(PORT, HOST, () => {
  console.log(`serveur de test : http://${HOST}:${PORT} (racine ${ROOT})`);
});
