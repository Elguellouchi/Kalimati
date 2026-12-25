// Mesure seulement (jamais à fusionner) : dans le Safari de l'iPhone simulé, le premier accès à la mémoire hors ligne prend 2 à 4 secondes après un démarrage de Safari.
// De quoi dépend-il ? Six petits sites inventés, chacun avec une mémoire d'une forme différente, rouverts tour à tour. Rien de Kalimati ici.
import { execFileSync } from 'node:child_process';
import http from 'node:http';
const UDID = process.env.UDID; const SAFARI = 'com.apple.mobilesafari'; const pause = (ms) => new Promise((r) => { setTimeout(r, ms); }); const TOURS = Number(process.env.TOURS || 7);
const simctl = (...args) => { try { return execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', timeout: 90000 }); } catch (e) { return `échec ${args[0]} ${String(e.message).slice(0, 80)}`; } };
const ouvrir = async (url) => { for (let i = 0; i < 6; i += 1) { if (!simctl('openurl', UDID, url).startsWith('échec')) return; await pause(8000); } };
const FORMES = {
  'une armoire, 1 fichier': { armoires: { code: [1, 10_000] } },
  'une armoire, 400 fichiers': { armoires: { code: [400, 10_000] } },
  'une armoire, 4 900 fichiers (comme la 11.12)': { armoires: { code: [4900, 10_000] } },
  'deux armoires, 400 et 4 500 fichiers (comme la 11.13)': { armoires: { code: [400, 10_000], medias: [4500, 10_000] } },
  'deux armoires, 400 fichiers et 45 paquets de 1 Mo': { armoires: { code: [400, 10_000], medias: [45, 1_000_000] } },
  'comme la 11.13, une seconde plus tard': { armoires: { code: [400, 10_000], medias: [4500, 10_000] }, tard: 1000 },
};
const SW = (forme) => `const ne = Date.now(); const FORME = ${JSON.stringify(forme)};
const note = (q) => fetch('/note?' + encodeURIComponent(JSON.stringify(q))).catch(() => {});
self.addEventListener('install', (e) => e.waitUntil((async () => { for (const [nom, [n, taille]] of Object.entries(FORME.armoires)) { const a = await caches.open(nom); let i = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (i < n) { const k = i; i += 1; const o = new Uint8Array(taille); crypto.getRandomValues(o.subarray(0, 1000)); await a.put('/f' + k, new Response(o, { headers: { 'Content-Type': 'application/octet-stream' } })); } })); } await note({ rempli: true }); self.skipWaiting(); })()));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => { if (e.request.mode !== 'navigate') return; e.respondWith((async () => {
  const recu = Date.now(); if (FORME.tard) await new Promise((r) => setTimeout(r, FORME.tard));
  const t0 = Date.now(); await caches.has('absente'); const t1 = Date.now(); const a = await caches.open('code'); const t2 = Date.now(); await (await a.match('/f0')).arrayBuffer(); const t3 = Date.now(); const cles = (await a.keys()).length; const t4 = Date.now();
  let medias = null; if (FORME.armoires.medias) { const m = await caches.open('medias'); await (await m.match('/f1')).arrayBuffer(); medias = Date.now() - t4; }
  note({ ne, recu, premier: t1 - t0, ouvrir: t2 - t1, lire: t3 - t2, cles: t4 - t3, combien: cles, medias });
  return new Response('<!doctype html><meta charset=utf-8><title>essai</title><h1>rouvert</h1>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } }); })()); });`;
const sites = [];
for (const [nom, forme] of Object.entries(FORMES)) {
  const site = { nom, notes: [], temps: [] };
  const serveur = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); const rendre = (type, corps) => { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' }); res.end(corps); };
    if (u.pathname === '/note') { site.notes.push({ quand: Date.now(), ...JSON.parse(decodeURIComponent(u.search.slice(1))) }); rendre('text/plain', 'ok'); return; }
    if (u.pathname === '/sw.js') { rendre('application/javascript', SW(forme)); return; }
    rendre('text/html; charset=utf-8', "<!doctype html><meta charset=utf-8><title>essai</title><h1>installation</h1><script>navigator.serviceWorker.register('/sw.js')</script>");
  });
  await new Promise((r) => { serveur.listen(0, '127.0.0.1', r); }); site.url = `http://127.0.0.1:${serveur.address().port}/`; sites.push(site);
}
if (process.env.SEC) { for (const f of Object.values(FORMES)) new Function(SW(f)); console.log('prêt'); process.exit(0); }
await ouvrir('http://127.0.0.1:9/'); await pause(20000);
for (const s of sites) { const t = Date.now(); await ouvrir(s.url); while (!s.notes.some((n) => n.rempli) && Date.now() - t < 240000) await pause(300); console.log(`ARMOIRES ${s.nom} | rempli en ${Date.now() - t} ms`); await pause(4000); }
const med = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
for (let n = 0; n < TOURS; n += 1) for (let k = 0; k < sites.length; k += 1) {
  const s = sites[(k + n) % sites.length]; simctl('terminate', UDID, SAFARI); await pause(1500); s.notes.length = 0; const t = Date.now(); await ouvrir(s.url);
  while (!s.notes.length && Date.now() - t < 60000) await pause(200); const x = s.notes[0]; await pause(2500); if (!x) { console.log(`ARMOIRES ${s.nom} | rien`); continue; }
  s.temps.push(x); console.log(`ARMOIRES ${s.nom} | ${n + 1} | né à ${x.ne - t} | premier accès ${x.premier} | ouvrir ${x.ouvrir} | lire ${x.lire} | clés ${x.cles} (${x.combien}) | médias ${x.medias}`);
}
for (const s of sites) if (s.temps.length) console.log(`ARMOIRES bilan ${s.nom} : ${s.temps.length} fois | premier accès médiane ${med(s.temps.map((x) => x.premier))} (${Math.min(...s.temps.map((x) => x.premier))} à ${Math.max(...s.temps.map((x) => x.premier))}) | ouvrir ${med(s.temps.map((x) => x.ouvrir))} | lire ${med(s.temps.map((x) => x.lire))} | clés ${med(s.temps.map((x) => x.cles))} | médias ${med(s.temps.map((x) => x.medias ?? 0))}`);
process.exit(0);
