// Mesure seulement (jamais à fusionner) : rouvrir l'application dans le Safari du simulateur, 11.12 et 11.13 tour à tour, sur la même machine. L'accueil arrive-t-il, et quand ?
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ancienneVersion, ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';
const UDID = process.env.UDID; const SAFARI = 'com.apple.mobilesafari'; const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const simctl = (...args) => { try { return execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', timeout: 90000 }); } catch (e) { return `échec ${args[0]} ${String(e.message).slice(0, 80)}`; } };
const ouvrir = async (url) => { for (let i = 0; i < 6; i += 1) { if (!simctl('openurl', UDID, url).startsWith('échec')) return; await pause(8000); } };
const temoins = (leger) => (lire, ecrire) => {
  const mettre = (rel, avant, apres) => { const t = String(lire(rel)); if (!t.includes(avant)) throw new Error(`témoin impossible ${rel} ${avant}`); ecrire(rel, t.replace(avant, () => apres)); };
  mettre('boot-guard.js', '(function () {', `var zzN = function (q) { fetch('zz-note?' + encodeURIComponent('PAGE ' + Math.round(performance.now()) + ' ms ' + q)).catch(function () {}); };
zzN('lue, tenue=' + Boolean(navigator.serviceWorker && navigator.serviceWorker.controller)); var zzB = false;
var zzT = setInterval(function () { if (!zzB && document.getElementById('boot-help')) { zzB = true; zzN('« Réessayer » montré'); } if (document.querySelector('.home-grid .tile-talk')) { zzN('ACCUEIL'); clearInterval(zzT); } }, 100);
(function () {`);
  mettre('sw.js', "self.addEventListener('fetch', (event) => {", `const zzD = Date.now(); const zz = (q) => { fetch('zz-note?' + encodeURIComponent('SW ' + (Date.now() - zzD) + ' ms ' + q)).catch(() => {}); };
zz('réveillé'); let zzF = 0; self.addEventListener('fetch', (e) => { zzF += 1; if (e.request.mode === 'navigate') zz('page demandée'); else if ([1, 2, 50, 150, 250].includes(zzF)) zz('fichier n° ' + zzF); });
self.addEventListener('fetch', (event) => {`);
  if (leger) mettre('sw.js', '  if (premier === \'trop tard\') {', "  if (page) zz('page : ' + (premier === 'trop tard' ? 'trop tard' : premier ? 'copie' : 'rien'));\n  if (premier === 'trop tard') zz('trop tard ' + chemin);\n  if (premier === 'trop tard') {");
};
const ancien = publier('a', { source: ancienneVersion('e14fbbb', '/tmp/v-e14fbbb') }); const A = path.join(path.dirname(ancien), '.vercel-site-e2e-a2'); fs.cpSync(ancien, A, { recursive: true });
temoins(false)((rel) => fs.readFileSync(path.join(A, rel)), (rel, corps) => fs.writeFileSync(path.join(A, rel), corps));
const B = versionSuivante(publier('b'), 'b2', '98.0', temoins(true));
const note = (d) => (d.chemin === 'zz-note' ? decodeURIComponent(d.recherche.slice(1)) : ''); const sites = [['11.12', await ouvrirSite(A)], ['11.13', await ouvrirSite(B)]];
const essayer = async (nom, site, quoi, max) => {
  simctl('terminate', UDID, SAFARI); await pause(1500); site.zero(); const t = Date.now(); await ouvrir(`${site.url}/`); const ouvert = Date.now() - t;
  const la = () => site.demandes.find((d) => note(d).endsWith('ACCUEIL')); while (!la() && Date.now() - t < max) await pause(200);
  const debut = site.demandes[0]?.quand || t; const vu = la(); const suite = () => site.demandes.filter((d) => note(d) || /^(index\.html|sw\.js|app\.js)$/.test(d.chemin)).map((d) => `${d.quand - debut} ${note(d) || `(site) ${d.chemin}`}`).join(' ; ').slice(0, 1400);
  await pause(4000); console.log(`ROUVRIR ${nom} | ${quoi} | openurl ${ouvert} ms | ${vu ? `accueil en ${vu.quand - debut} ms` : `RIEN en ${max / 1000} s`} | ${site.demandes.filter((d) => !note(d)).length} demandes${!vu || vu.quand - debut > 15000 ? ` | ${suite()}` : ''}`);
  if (vu || quoi === 'installation') return vu ? vu.quand - debut : -1;
  simctl('io', UDID, 'screenshot', `/tmp/images/${nom}-${quoi.replace(/\W+/g, '-')}.png`); const u = Date.now(); while (!la() && Date.now() - u < 60000) await pause(500); console.log(`ROUVRIR   ${nom} ensuite : ${la() ? `accueil en ${la().quand - debut} ms` : 'toujours rien'} | ${suite()}`); return -1;
};
fs.mkdirSync('/tmp/images', { recursive: true }); await ouvrir('http://127.0.0.1:9/'); await pause(20000); const temps = { 11.12: [], 11.13: [] };
for (const [nom, site] of sites) { await essayer(nom, site, 'installation', 120000); await site.compte({ calme: 15000, max: 260000 }); await essayer(nom, site, 'deuxième installation', 60000); await site.compte({ calme: 12000, max: 120000 }); }
for (let n = 1; n <= 14; n += 1) for (const [nom, site] of n % 2 ? sites : [...sites].reverse()) temps[nom].push(await essayer(nom, site, `réouverture ${n}`, 60000));
for (const [nom, l] of Object.entries(temps)) { const s = l.filter((x) => x >= 0).sort((a, b) => a - b); console.log(`ROUVRIR bilan ${nom} : ${l.length - s.length} sans accueil sur ${l.length} | médiane ${s[s.length >> 1]} ms, max ${s.at(-1)} ms`); }
for (const f of fs.readdirSync('/tmp/images').filter((x) => x.endsWith('.png')).sort().slice(0, 6)) { const petit = `/tmp/images/${f}.jpg`; execFileSync('sips', ['-Z', '420', '-s', 'format', 'jpeg', '-s', 'formatOptions', '45', `/tmp/images/${f}`, '--out', petit], { stdio: 'ignore' }); const b = fs.readFileSync(petit).toString('base64'); console.log(`IMAGE ${f} ${b.length}`); for (let i = 0; i < b.length; i += 4000) console.log(`IMG:${b.slice(i, i + 4000)}`); }
process.exit(0);
