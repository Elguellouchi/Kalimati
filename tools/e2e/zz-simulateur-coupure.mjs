// Mesure seulement (branche de contrôle, jamais à fusionner) : le vrai Safari du simulateur d'iPhone d'Apple, sur un site local qui compte.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ancienneVersion, ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';
const UDID = process.env.UDID; const SAFARI = 'com.apple.mobilesafari';
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const simctl = (...args) => { try { return execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', timeout: 90000 }); } catch (e) { return `échec ${args[0]} ${String(e.message).slice(0, 80)}`; } };
const ouvrir = async (url) => { for (let i = 0; i < 6; i += 1) { if (!simctl('openurl', UDID, url).startsWith('échec')) return; await pause(8000); } };
const A = publier('a', { source: ancienneVersion('e14fbbb', '/tmp/v-e14fbbb') }); const B = publier('b');
const C = versionSuivante(B, 'c', '99.1', (lire, ecrire) => ecrire('css/lot-i-coque.css', `${lire('css/lot-i-coque.css')}\n/* changé */`));
const ETAT = `<!doctype html><meta charset="utf-8"><title>état</title><p id="p">lecture…</p><script>
(async () => { const r = { ua: navigator.userAgent.replace(/.*(Version\\/[\\d.]+).*/, '$1'), sur: isSecureContext, sw: 'serviceWorker' in navigator, tient: !!(navigator.serviceWorker && navigator.serviceWorker.controller) };
 try { const hex = async (o) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', o)), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 8);
  const noms = await caches.keys(); r.copies = {}; for (const n of noms) r.copies[n] = (await (await caches.open(n)).keys()).length;
  const index = await (await fetch('voix/index.json')).json(); let bons = 0; const mauvais = []; const tous = [['fr', 'hf'], ['dr', 'h']].flatMap(([l, h]) => Object.entries(index[h]).map(([id, e]) => [l, id, e]));
  if (await caches.has('kalimati-medias')) { const m = await caches.open('kalimati-medias'); await Promise.all(Array.from({ length: 8 }, async () => { while (tous.length) { const [l, id, e] = tous.pop(); const g = await m.match('voix/' + l + '/' + id + '.mp3?h=' + e); if (g && await hex(await g.arrayBuffer()) === e) bons += 1; else mauvais.push(id); } })); r.bons = bons; r.mauvais = mauvais.length; r.lesquels = mauvais.slice(0, 3); }
  const [id, e] = Object.entries(index.h)[0]; const u = 'voix/dr/' + id + '.mp3?h=' + e;
  const x = await fetch(u, { headers: { Range: 'bytes=0-1' } }); r.morceau = x.status + ' ' + x.headers.get('content-range');
  r.duree = await new Promise((ok) => { const s = new Audio(u); s.preload = 'metadata'; s.onloadedmetadata = () => ok(s.duration); s.onerror = () => ok('erreur'); s.load(); setTimeout(() => ok('rien'), 8000); });
  r.place = (await navigator.storage.estimate()).usage;
 } catch (x) { r.erreur = String(x); } document.getElementById('p').textContent = JSON.stringify(r); fetch('zz-rapport?' + encodeURIComponent(JSON.stringify(r))); })();
</script>`;
for (const d of [A, B, C]) fs.writeFileSync(path.join(d, 'zz-etat.html'), ETAT);
fs.mkdirSync('/tmp/images', { recursive: true });
async function parcours(titre, etapes) {
  const site = await ouvrirSite(A); let n = 0;
  for (const [quoi, dossier] of etapes) {
    simctl('terminate', UDID, SAFARI); await pause(1500); site.dossier = dossier; site.zero(); n += 1;
    const t = Date.now(); await ouvrir(`${site.url}/`); while (!site.demandes.length && Date.now() - t < 60000) await pause(300);
    const c = await site.compte({ calme: 9000, max: 200000 });
    console.log(`MESURE Safari du simulateur | ${titre} | ${quoi} | ${c.total} demandes | ${JSON.stringify(c)}`);
    if (c.total < 140) console.log('   ', site.demandes.map((d) => d.chemin + d.recherche).join(' ').slice(0, 2500));
    simctl('io', UDID, 'screenshot', `/tmp/images/${titre.replace(/\W+/g, '-')}-${n}.png`);
  }
  site.zero(); await ouvrir(`${site.url}/zz-etat.html`);
  for (let i = 0; i < 60 && !site.demandes.some((d) => d.chemin === 'zz-rapport'); i += 1) await pause(1000);
  console.log('ÉTAT', titre, decodeURIComponent(site.demandes.find((d) => d.chemin === 'zz-rapport')?.recherche || 'aucun rapport'));
  await site.fermer();
}
await ouvrir('http://127.0.0.1:9/'); await pause(20000);
// Réseau coupé en pleine installation, puis réseau normal.
const site = await ouvrirSite(B); let vus = 0; const coupe = ({ chemin }) => (/^paquets\/(code|sons)-/.test(chemin) && (vus += 1) > 6 ? (vus % 2 ? 'coupe' : 'moitie') : null);
for (let tour = 1; tour <= 2; tour += 1) for (const [quoi, panne] of tour === 1 ? [['réseau coupé', coupe], ['réseau revenu', null], ['ensuite', null], ['ensuite', null]] : []) {
  simctl('terminate', UDID, SAFARI); await pause(1500); site.panne = panne; site.zero(); const t = Date.now(); await ouvrir(`${site.url}/`); while (!site.demandes.length && Date.now() - t < 60000) await pause(300);
  const c = await site.compte({ calme: 12000, max: 200000 }); console.log(`COUPURE Safari du simulateur | ${quoi} | ${c.total} demandes | ${JSON.stringify(c)}`);
}
site.zero(); await ouvrir(`${site.url}/zz-etat.html`); for (let i = 0; i < 60 && !site.demandes.some((d) => d.chemin === 'zz-rapport'); i += 1) await pause(1000);
console.log('ÉTAT après coupure', decodeURIComponent(site.demandes.find((d) => d.chemin === 'zz-rapport')?.recherche || 'aucun rapport'));
process.exit(0);
