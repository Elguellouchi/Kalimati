// Contrôle (jamais à fusionner) : qui répond à cette adresse, vu de cette machine ? Si c'est encore Vercel, tout s'arrête ici, avant la moindre demande au site.
import fs from 'node:fs'; import dns from 'node:dns/promises'; import http from 'node:http'; import tls from 'node:tls';
const { host } = new URL(fs.readFileSync(new URL('./zz-adresse.txt', import.meta.url), 'utf8').trim());
const nom = await dns.resolveCname(host).catch((e) => [e.code]); const ips = await dns.lookup(host, { all: true }).then((l) => l.map((x) => x.address)); console.log(`LIGNE ${host} → ${nom.join(', ')} → ${ips.join(', ')}`);
// Cloudflare publie ses plages : 172.64.0.0/13, 188.114.96.0/20, 104.16.0.0/13, 2606:4700::/32. Vercel : 76.76.21.x, 216.198.79.x, 64.29.17.x, 66.33.60.x.
const cloudflare = (ip) => /^(172\.(6[4-9]|7[01])\.|188\.114\.(9[6-9]|10\d|11[01])\.|104\.(1[6-9]|2[0-7])\.|162\.15[89]\.|2606:4700:|2a06:98c1:)/i.test(ip);
if (/vercel/i.test(nom.join()) || !ips.every(cloudflare)) { console.log('LIGNE ARRÊT : cette machine reçoit encore Vercel, ou une adresse inconnue. Aucune demande envoyée au site.'); process.exit(1); }
await new Promise((ok, non) => { const s = tls.connect({ host, port: 443, servername: host }, () => { const c = s.getPeerCertificate(); console.log(`LIGNE certificat : ${s.authorized ? 'valable' : `REFUSÉ ${s.authorizationError}`} | pour ${c.subjectaltname} | donné par ${c.issuer.O} ${c.issuer.CN} | du ${c.valid_from} au ${c.valid_to} | ${s.getProtocol()}`); s.end(); (s.authorized ? ok : non)(); }); s.on('error', non); });
const r = await fetch(`https://${host}/`, { redirect: 'manual' }); const e = Object.fromEntries(r.headers); await r.arrayBuffer();
console.log(`LIGNE qui répond : server « ${e.server} », cf-ray « ${e['cf-ray'] || 'AUCUN'} », marque de Vercel : ${Object.keys(e).filter((k) => /vercel/.test(k)).join(', ') || 'aucune'}, code ${r.status}`);
if (e.server !== 'cloudflare' || Object.keys(e).some((k) => /vercel/.test(k))) { console.log('LIGNE ARRÊT : la réponse ne vient pas de Cloudflare.'); process.exit(1); }
for (const chemin of ['/', '/index.html', '/voix/index.json?v=1']) await new Promise((ok) => { http.get(`http://${host}${chemin}`, (x) => { console.log(`LIGNE http://${host}${chemin} :`, x.statusCode, x.headers.location || 'AUCUN RENVOI'); x.resume(); ok(); }).on('error', (x) => { console.log('LIGNE http :', x.message); ok(); }); });
process.exit(0);
