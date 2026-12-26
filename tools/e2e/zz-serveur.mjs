// Répétition (jamais à fusionner) : Cloudflare imité sur cette machine. Il sert la 11.12, puis la 11.13 dès que /tmp/zz-bascule existe.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { fauxCloudflare } from '../faux-cloudflare.mjs'; import { publierCloudflare, RACINE } from './site-qui-demenage.mjs';
const vieux = '/tmp/zz-1112'; fs.mkdirSync(vieux, { recursive: true }); execFileSync('git', ['-C', RACINE, 'archive', '-o', '/tmp/zz-1112.tar', 'dde4aa2527e554cbf48b5177f21b7363b2d772de']); execFileSync('tar', ['-xf', '/tmp/zz-1112.tar', '-C', vieux]);
execFileSync(process.execPath, ['tools/build-cloudflare.mjs'], { cwd: vieux, env: { ...process.env, CF_PAGES: '1', CF_PAGES_BRANCH: 'site-cloudflare' }, stdio: 'inherit' });
const A = fauxCloudflare(path.join(vieux, '.vercel-site-cloudflare'), { hote: '127.0.0.1' }); const B = fauxCloudflare(publierCloudflare('zz-serveur'), { hote: '127.0.0.1' });
http.createServer((q, s) => { const r = (fs.existsSync('/tmp/zz-bascule') ? B : A)(q.url, q.headers); s.writeHead(r.code, { ...r.entetes, server: 'cloudflare', ...(r.code === 304 ? {} : { 'content-length': r.corps.length }) }); s.end(q.method === 'HEAD' || r.code === 304 ? undefined : r.corps); }).listen(8899, '127.0.0.1', () => console.log('PRÊT'));
