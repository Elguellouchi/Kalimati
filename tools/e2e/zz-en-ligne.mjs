// Contrôle (jamais à fusionner) : le vrai site chez Cloudflare, sur son adresse provisoire, comparé fichier par fichier à celui fabriqué ici.
import http from 'node:http';
import fs from 'node:fs';
import { fichiersPublies, fauxCloudflare } from '../faux-cloudflare.mjs';
import { publierCloudflare } from './site-qui-demenage.mjs';
const BASE = fs.readFileSync(new URL('./zz-adresse.txt', import.meta.url), 'utf8').trim(); const { host } = new URL(BASE);
if (!/^https:\/\/(app\.kalimati\.ma|kalimati-app-bvc\.pages\.dev)$/.test(BASE)) throw new Error(`adresse refusée : ${BASE}`);
const dossier = publierCloudflare('zz-ligne'); const faux = fauxCloudflare(dossier, { hote: host });
const lire = async (chemin, headers = {}) => { for (let i = 0; ; i += 1) try { const r = await fetch(BASE + chemin, { redirect: 'manual', headers }); return { code: r.status, entetes: Object.fromEntries(r.headers), corps: Buffer.from(await r.arrayBuffer()) }; } catch (e) { if (i > 3) throw e; await new Promise((f) => { setTimeout(f, 1500); }); } };
const NOMS = ['content-type', 'cache-control', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'cross-origin-opener-policy', 'permissions-policy', 'strict-transport-security', 'x-robots-tag', 'location'];
const fichiers = fichiersPublies(dossier).map((n) => `/${n.split('/').map(encodeURIComponent).join('/')}`);
const autres = ['/', '/?invite=x', '/index.html?a=1', '/index', '/404', '/404.html', '/absent', '/absent/', '/_headers', '/_redirects', '/essai', '/essai/', '/decouvrir', '/decouvrir/', '/decouvrir/ar', '/decouvrir/ar/', '/voix', '/voix/dr/absent.mp3', '/voix/dr/absent.mp3?h=00000000', '/assets/emoji/absent.svg', '/modules/absent.js', '/voix/index.json?v=v11.18', '/paquets/', '/paquets/absent.bin'];
let ecarts = 0; let octets = 0; const suite = [...fichiers, ...autres]; const total = suite.length; const debut = Date.now(); const codes = {};
const un = async (chemin) => {
  const v = await lire(chemin); if (v.entetes.server !== 'cloudflare' || Object.keys(v.entetes).some((k) => /vercel/.test(k))) { console.log('LIGNE ARRÊT : une réponse ne vient pas de Cloudflare', chemin); process.exit(1); } const f = faux(chemin); octets += v.corps.length; codes[v.code] = (codes[v.code] || 0) + 1;
  const diff = NOMS.filter((n) => (v.entetes[n] || '') !== (f.entetes[n] || '')); const corps = v.code < 300 && !v.corps.equals(f.corps);
  if (v.code !== f.code || diff.length || corps) { ecarts += 1; if (ecarts <= 30) console.log(`LIGNE écart ${chemin} | code ${v.code}, prévu ${f.code} |${corps ? ' CONTENU DIFFÉRENT |' : ''} ${diff.map((n) => `${n} : « ${v.entetes[n] || ''} », prévu « ${f.entetes[n] || ''} »`).join(' ; ')}`); }
};
await Promise.all(Array.from({ length: 12 }, async () => { while (suite.length) await un(suite.shift()); }));
console.log(`LIGNE ${host} : ${total} adresses comparées en ${Math.round((Date.now() - debut) / 1000)} s, ${Math.round(octets / 1e6)} Mo, codes ${JSON.stringify(codes)}, ${ecarts} écart(s)`);
const page = await lire('/'); console.log('LIGNE version :', /name="kalimati-version" content="([^"]+)"/.exec(page.corps)?.[1], '| script ajouté :', /cloudflareinsights|cdn-cgi/.test(page.corps) ? 'OUI' : 'aucun', '| en-têtes :', JSON.stringify(page.entetes));
const son = fichiers.find((f) => /^\/voix\/dr\/.*mp3$/.test(f)); const m = await lire(son, { range: 'bytes=0-1' }); console.log('LIGNE morceau de son (bytes=0-1) :', m.code, m.corps.length, 'octets', m.entetes['content-range'] || 'sans content-range');
const e = (await lire('/app.js')).entetes.etag; console.log('LIGNE « inchangé », /app.js :', (await lire('/app.js', { 'if-none-match': e })).code, e);
for (const c of ['/', '/index.html', '/voix/dr/absent.mp3', '/sw.js']) { const x = await lire(c); console.log('LIGNE réglage', c, ':', x.code, '|', x.entetes['content-type'], '| cache-control', x.entetes['cache-control'], '| renvoi', x.entetes.location || 'aucun'); }
await new Promise((ok) => { http.get(`http://${host}/`, (r) => { console.log('LIGNE sans « s » (http) :', r.statusCode, r.headers.location || 'AUCUN RENVOI'); r.resume(); ok(); }).on('error', (x) => { console.log('LIGNE http :', x.message); ok(); }); });
process.exit(ecarts ? 1 : 0);
