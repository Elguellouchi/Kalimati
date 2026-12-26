// Contrôle (jamais à fusionner) : le vrai Safari d'iPhone (simulateur d'Apple). Installé depuis Vercel, Vercel arrêté, sans réponse, puis Cloudflare.
// Et sans service worker : un son que Cloudflare refuse de découper en morceaux se lit-il quand même ?
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
import { arrete, cloudflare, muet, ouvrirAdresse, publierCloudflare, publierVercel, vercel } from './site-qui-demenage.mjs';
const UDID = process.env.UDID; const SAFARI = 'com.apple.mobilesafari'; const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const simctl = (...args) => { try { return execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', timeout: 90000 }); } catch (e) { return `échec ${args[0]} ${String(e.message).slice(0, 80)}`; } };
const ouvrir = async (url) => { for (let i = 0; i < 6; i += 1) { if (!simctl('openurl', UDID, url).startsWith('échec')) return; await pause(8000); } };
const TEMOIN = `(function () { var dire = function (q) { fetch('/zz-note?' + encodeURIComponent(q)).catch(function () {}); }; var t0 = Date.now();
var t = setInterval(function () { if (!document.querySelector('.home-grid .tile-talk')) return; clearInterval(t); dire('ACCUEIL ' + (Date.now() - t0) + ' ms');
(async function () { var r = { chemin: location.pathname, version: document.querySelector('meta[name="kalimati-version"]').content, tenue: !!(navigator.serviceWorker && navigator.serviceWorker.controller) };
try { var db = await import('/db.js'); if (location.search === '?zz=remplir') { var m = (await db.getAllCards())[0]; await db.putCard(Object.assign({}, m, { id: 'zz-famille', fr: 'Carte de la famille', photo: null, audios: {}, hidden: false })); await db.setSetting('emojiSkinTone', '4'); }
r.carte = ((await db.getAllCards()).find(function (c) { return c.id === 'zz-famille'; }) || {}).fr || 'absente'; r.teinte = await db.getSetting('emojiSkinTone');
r.copies = {}; for (var n of await caches.keys()) r.copies[n] = (await (await caches.open(n)).keys()).length;
var h = (await (await fetch('/voix/index.json?v=' + r.version)).json()).h; var id = Object.keys(h)[3]; var u = '/voix/dr/' + id + '.mp3?h=' + h[id]; var x = await fetch(u, { headers: { Range: 'bytes=0-1' } }); r.morceau = x.status + ' ' + x.headers.get('content-range');
r.duree = await new Promise(function (ok) { var s = new Audio(u); s.preload = 'auto'; s.onloadedmetadata = function () { ok(s.duration); }; s.onerror = function () { ok('erreur ' + (s.error && s.error.code)); }; s.load(); setTimeout(function () { ok('rien'); }, 8000); });
var pages = 0; for (var n2 of await caches.keys()) { var c = await caches.open(n2); for (var k of await c.keys()) if (/\\.(mp3|svg)/.test(k.url)) { var g = await c.match(k); if (/html/.test(g.headers.get('content-type') || '')) pages += 1; } } r.pagesALaPlaceDeSons = pages;
} catch (e) { r.erreur = String(e); } dire('ETAT ' + JSON.stringify(r)); })(); }, 100); })();\n`;
const SON = `<!doctype html><meta charset="utf-8"><title>son</title><p id="p">…</p><script>(async () => { const r = { tenue: !!(navigator.serviceWorker && navigator.serviceWorker.controller) }; const h = (await (await fetch('/voix/index.json')).json()).h; r.sons = {};
for (const id of Object.keys(h).filter((_, i) => i % 900 === 3)) { const u = '/voix/dr/' + id + '.mp3?h=' + h[id]; const m = await new Promise((ok) => { const s = new Audio(u); s.preload = 'auto'; const t = Date.now(); s.oncanplaythrough = () => ok(s.duration.toFixed(2) + ' s, prêt en ' + (Date.now() - t) + ' ms'); s.onerror = () => ok('ERREUR ' + (s.error && s.error.code)); s.load(); setTimeout(() => ok('RIEN, état ' + s.readyState + ' durée ' + s.duration), 9000); });
const d = await fetch(u).then((x) => x.arrayBuffer()).then((o) => new (window.AudioContext || window.webkitAudioContext)().decodeAudioData(o)).then((b) => b.duration.toFixed(2) + ' s', (e) => 'ERREUR ' + e); r.sons[id] = { lecteur: m, decode: d }; }
document.getElementById('p').textContent = JSON.stringify(r); fetch('/zz-note?' + encodeURIComponent('SON ' + JSON.stringify(r))); })();</script>`;
const A = publierVercel('e14fbbb', '/tmp/zz-avant'); const B = publierCloudflare('zz-apres');
for (const d of [A, B]) { fs.writeFileSync(path.join(d, 'boot-guard.js'), TEMOIN + fs.readFileSync(path.join(d, 'boot-guard.js'), 'utf8')); fs.writeFileSync(path.join(d, 'zz-son.html'), SON); }
const notes = []; const avecNotes = (h) => (adresse, demande) => { if (!adresse.startsWith('/zz-note?')) return h(adresse, demande); notes.push(decodeURIComponent(adresse.slice(9))); return { code: 200, entetes: { 'content-type': 'text/plain', 'cache-control': 'no-store' }, corps: Buffer.from('ok') }; };
const attendre = async (debut, max) => { const t = Date.now(); while (!notes.some((n) => n.startsWith(debut)) && Date.now() - t < max) await pause(300); return notes.find((n) => n.startsWith(debut)) || `${debut} : RIEN en ${max / 1000} s`; };
fs.mkdirSync('/tmp/images', { recursive: true }); await ouvrir('http://127.0.0.1:9/'); await pause(20000);
for (const [nom, h] of [['Vercel', vercel(A)], ['Cloudflare', cloudflare(B)]]) { const s = await ouvrirAdresse(avecNotes(h)); notes.length = 0; await ouvrir(`${s.url}/zz-son.html`); console.log(`IPHONE sans service worker, ${nom} | ${await attendre('SON', 90000)}`); console.log(`IPHONE   morceaux demandés : ${JSON.stringify([...new Set(s.demandes.filter((d) => d.plage).map((d) => `${d.plage} → ${d.code}`))].slice(0, 8))}`); await s.fermer(); }
const site = await ouvrirAdresse(avecNotes(vercel(A))); let n = 0;
const etape = async (quoi, h, chemin = '/', calme = 4000) => {
  simctl('terminate', UDID, SAFARI); await pause(2000); site.hebergeur = avecNotes(h); site.demandes = []; notes.length = 0; await ouvrir(`${site.url}${chemin}`);
  const accueil = await attendre('ACCUEIL', 90000); const etat = await attendre('ETAT', 60000); await site.repos(calme, 260000); n += 1;
  const reels = site.demandes.filter((d) => !d.adresse.startsWith('/zz-')); const codes = {}; for (const d of reels) codes[d.code] = (codes[d.code] || 0) + 1;
  console.log(`IPHONE ${n} | ${quoi} ${chemin} | ${accueil} | ${reels.length} demandes ${JSON.stringify(codes)} | ${etat}`);
  if (/RIEN/.test(accueil + etat)) simctl('io', UDID, 'screenshot', `/tmp/images/${n}.png`);
};
await etape('installée depuis Vercel', vercel(A), '/?zz=remplir', 15000); await etape('rouverte, Vercel', vercel(A), '/', 12000);
await etape('Vercel arrêté', arrete); await etape('Vercel arrêté', arrete, '/index.html'); await etape('aucune réponse', muet);
await etape('Cloudflare', cloudflare(B), '/', 12000); await etape('Cloudflare', cloudflare(B), '/', 12000); await etape('Cloudflare', cloudflare(B), '/index.html', 8000); await etape('Cloudflare', cloudflare(B), '/', 8000);
await etape('sans internet ensuite', muet); await etape('sans internet ensuite', muet, '/index.html'); await site.fermer();
const neuf = await ouvrirAdresse(() => null); site.url = neuf.url; site.hebergeur = null; Object.defineProperty(site, 'hebergeur', { set(h) { neuf.hebergeur = h; }, get() { return neuf.hebergeur; } }); Object.defineProperty(site, 'demandes', { set(d) { neuf.demandes = d; }, get() { return neuf.demandes; } }); site.repos = neuf.repos;
await etape('neuf, Cloudflare', cloudflare(B), '/?zz=remplir', 15000); await etape('neuf, Cloudflare', cloudflare(B), '/', 12000); await etape('neuf, sans internet', muet); await etape('neuf, sans internet', muet, '/index.html');
for (const f of fs.readdirSync('/tmp/images').slice(0, 5)) { const petit = `/tmp/images/${f}.jpg`; execFileSync('sips', ['-Z', '420', '-s', 'format', 'jpeg', '-s', 'formatOptions', '45', `/tmp/images/${f}`, '--out', petit], { stdio: 'ignore' }); const b = fs.readFileSync(petit).toString('base64'); console.log(`IMAGE ${f} ${b.length}`); for (let i = 0; i < b.length; i += 4000) console.log(`IMG:${b.slice(i, i + 4000)}`); }
process.exit(0);
