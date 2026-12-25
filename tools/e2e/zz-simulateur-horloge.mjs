// Mesure seulement (jamais à fusionner) : où passent les secondes d'une réouverture, dans le Safari de l'iPhone simulé ? Une horloge dans la page et dans sw.js,
// sans aucune demande pendant l'ouverture ; tout est envoyé après l'accueil. 11.12, 11.13, et 11.13 modifiée (« essai »), tour à tour, sur la même machine.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ancienneVersion, ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';
const UDID = process.env.UDID; const SAFARI = 'com.apple.mobilesafari'; const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const TOURS = Number(process.env.TOURS || 8); const LENTS = Number(process.env.LENTS || 4); const DELAI = Number(process.env.DELAI || 100);
const simctl = (...args) => { try { return execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', timeout: 90000 }); } catch (e) { return `échec ${args[0]} ${String(e.message).slice(0, 80)}`; } };
const ouvrir = async (url) => { for (let i = 0; i < 6; i += 1) { if (!simctl('openurl', UDID, url).startsWith('échec')) return; await pause(8000); } };
const PAGE = `(function () {
  var id = Math.random().toString(36).slice(2, 5); var base = performance.timeOrigin || performance.timing.navigationStart; var evts = [['lue', Date.now() - base]]; var parti = false;
  var envoyer = function (texte) { for (var i = 0; i * 5000 < texte.length; i += 1) fetch('zz-note?' + id + '&' + i + '&' + encodeURIComponent(texte.slice(i * 5000, i * 5000 + 5000))).catch(function () {}); };
  document.addEventListener('DOMContentLoaded', function () { evts.push(['dcl', Date.now() - base]); });
  var fini = function (quoi) { if (parti) return; parti = true; evts.push([quoi, Date.now() - base]);
    setTimeout(function () { var n = performance.getEntriesByType('navigation')[0] || {}; var res = performance.getEntriesByType('resource').map(function (r) { return [Math.round(r.startTime), Math.round(r.responseEnd - r.startTime)]; });
      var corps = { id: id, base: base, vue: document.visibilityState, tenue: Boolean(navigator.serviceWorker && navigator.serviceWorker.controller), evts: evts, nav: ['workerStart', 'fetchStart', 'requestStart', 'responseStart', 'responseEnd'].map(function (k) { return k + ' ' + Math.round(n[k] || 0); }), res: res };
      var ctl = navigator.serviceWorker && navigator.serviceWorker.controller; if (!ctl) { envoyer(JSON.stringify(corps)); return; }
      var c = new MessageChannel(); var dit = false; c.port1.onmessage = function (e) { dit = true; corps.sw = e.data; envoyer(JSON.stringify(corps)); }; setTimeout(function () { if (!dit) envoyer(JSON.stringify(corps)); }, 3000); ctl.postMessage({ type: 'ZZ' }, [c.port2]); }, 2500); };
  var t = setInterval(function () { if (document.querySelector('.home-grid .tile-talk')) { clearInterval(t); fini('ACCUEIL'); } }, 50); setTimeout(function () { fini('RIEN'); }, 45000);
})();
`;
const mettre = (lire, ecrire, rel, avant, apres) => { const t = String(lire(rel)); if (!t.includes(avant)) throw new Error(`horloge impossible ${rel} ${avant.slice(0, 60)}`); ecrire(rel, t.replace(avant, () => apres)); };
const DEBUT = 'const zz0 = Date.now(); const zzE = []; const zzF = []; const zzVus = new Set();\n';
const FIN_COMMUNE = `
{ const vrai = CacheStorage.prototype.open; CacheStorage.prototype.open = function open(nom) { const t = Date.now(); const p = vrai.call(this, nom); if (!zzVus.has(nom)) { zzVus.add(nom); p.then(() => zzE.push(['ouvre ' + nom, t, Date.now() - t])); } return p; }; }
self.addEventListener('message', (e) => { if (e.data?.type === 'ZZ') e.ports[0].postMessage({ zz0, zz1, e: zzE, f: zzF }); });
`;
const FIN_113 = `
const zz1 = Date.now(); const zzChrono = (nom, f) => function chrono(...a) { const t = Date.now(); const r = f.apply(this, a); if (!zzVus.has(nom)) { zzVus.add(nom); Promise.resolve(r).then(() => zzE.push([nom, t, Date.now() - t])); } return r; };
nomDeCopie = zzChrono('nom', nomDeCopie); lireListe = zzChrono('liste', lireListe); copieUtilisable = zzChrono('copie', copieUtilisable); remplir = zzChrono('remplir', remplir); media = zzChrono('media 1', media);
{ const vrai = repondreSansAttendre; repondreSansAttendre = function r(event, request, url) { const t = Date.now(); const p = vrai(event, request, url); p.then((x) => zzF.push([request.mode === 'navigate' ? 'PAGE' : CODE.has(cheminDe(url.href)) ? cheminDe(url.href) : 'm:' + cheminDe(url.href), t, Date.now() - t, x ? 1 : 0])); return p; }; }
${FIN_COMMUNE}`;
const FIN_112 = `
const zz1 = Date.now(); self.addEventListener('fetch', (e) => { if (e.request.mode === 'navigate') zzE.push(['navigation', Date.now(), 0]); });
${FIN_COMMUNE}`;
const horloge = (fin) => (lire, ecrire) => { ecrire('boot-guard.js', PAGE + String(lire('boot-guard.js'))); ecrire('sw.js', DEBUT + String(lire('sw.js')) + fin); };
// L'essai : le code n'attend plus la grande liste des sons, et le rangement des sons commence 8 secondes après.
const essai = (lire, ecrire) => {
  mettre(lire, ecrire, 'sw.js', '  const liste = chemin === null ? null : await lireListe();\n  if (!liste) return null;', '  if (chemin === null) return null;\n  const liste = CODE.has(chemin) ? null : await lireListe();\n  if (!liste && !CODE.has(chemin)) return null;');
  mettre(lire, ecrire, 'sw.js', 'if (chemin === VOIX) event.waitUntil(remplir());', 'if (chemin === VOIX) event.waitUntil(delai(8000).then(() => remplir()));');
  mettre(lire, ecrire, 'sw.js', 'if (!entiere) event.waitUntil(reparer(liste));', 'if (!entiere) event.waitUntil(lireListe().then((l) => l && reparer(l)));');
  mettre(lire, ecrire, 'sw.js', 'copieLue = null; const refaite = reparer(liste);', 'copieLue = null; const refaite = lireListe().then((l) => l && reparer(l));');
  horloge(FIN_113)(lire, ecrire);
};
const ancien = publier('a', { source: ancienneVersion('e14fbbb', '/tmp/v-e14fbbb') }); const A = path.join(path.dirname(ancien), '.vercel-site-e2e-a2'); fs.cpSync(ancien, A, { recursive: true });
horloge(FIN_112)((rel) => fs.readFileSync(path.join(A, rel)), (rel, corps) => fs.writeFileSync(path.join(A, rel), corps));
const base = publier('b'); const B = versionSuivante(base, 'b2', '98.0', horloge(FIN_113)); const C = versionSuivante(base, 'b3', '98.1', essai);
if (process.env.SEC) { for (const d of [A, B, C]) execFileSync(process.execPath, ['--check', path.join(d, 'sw.js')]); console.log('horloges bien posées'); process.exit(0); }
const sites = [['11.12', await ouvrirSite(A)], ['11.13', await ouvrirSite(B)], ['essai', await ouvrirSite(C)]];
const lireNotes = (site) => { const par = {}; for (const d of site.demandes) if (d.chemin === 'zz-note') { const [id, i, ...t] = d.recherche.slice(1).split('&'); (par[id] ||= [])[Number(i)] = t.join('&'); } return Object.values(par).map((l) => { try { return JSON.parse(decodeURIComponent(l.join(''))); } catch { return null; } }).filter(Boolean); };
const med = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
function raconter(p) {
  const r = (t) => Math.round(t - p.base); const fin = p.evts.at(-1)[1]; const avant = p.res.filter(([t]) => t < fin);
  const s = [`${p.vue}${p.tenue ? '' : ' (non tenue)'}`, p.nav.join(' '), p.evts.map(([q, t]) => `${q} ${Math.round(t)}`).join(' '), `${avant.length} fichiers, médiane ${med(avant.map(([, d]) => d))} ms`];
  if (p.sw) { const f = p.sw.f.filter(([, t]) => r(t) < fin); const code = f.filter(([n]) => !n.startsWith('m:') && n !== 'PAGE'); const m = f.filter(([n]) => n.startsWith('m:')); const page = f.find(([n]) => n === 'PAGE');
    s.push(`SW né ${r(p.sw.zz0)} lu en ${p.sw.zz1 - p.sw.zz0}`); if (page) s.push(`page reçue par SW ${r(page[1])}, rendue en ${page[2]} (${page[3] ? 'copie' : 'site'})`);
    s.push(p.sw.e.map(([q, t, d]) => `${q} : à ${r(t)}, ${d} ms`).join(', '));
    if (code.length) s.push(`code : ${code.length}, premier à ${r(code[0][1])}, dernier rendu à ${Math.max(...code.map(([, t, d]) => r(t) + d))}, attente médiane ${med(code.map(([, , d]) => d))}, max ${Math.max(...code.map(([, , d]) => d))} (${[...code].sort((a, b) => b[2] - a[2]).slice(0, 4).map(([n, t, d]) => `${n} à ${r(t)} ${d}`).join(' ; ')})`);
    if (m.length) s.push(`sons et images : ${m.length}, premier à ${r(m[0][1])}, médiane ${med(m.map(([, , d]) => d))}, max ${Math.max(...m.map(([, , d]) => d))}`); }
  return s.join(' | ');
}
const essayer = async (nom, site, quoi, max) => {
  simctl('terminate', UDID, SAFARI); await pause(1500); site.zero(); const t = Date.now(); await ouvrir(`${site.url}/`); const ouvert = Date.now() - t;
  while (!lireNotes(site).some((p) => p.evts.at(-1)[0] === 'ACCUEIL' && p.vue === 'visible') && Date.now() - t < max) await pause(300);
  await pause(3000); const pages = lireNotes(site); const vue = pages.find((p) => p.vue === 'visible') || pages[0]; const duree = vue ? Math.round(vue.evts.at(-1)[1]) : -1;
  console.log(`HORLOGE ${nom} | ${quoi} | openurl ${ouvert} | page demandée ${vue ? Math.round(vue.base - t) : '?'} ms après | ACCUEIL ${duree} ms | ${pages.length} pages | ${site.demandes.filter((d) => d.chemin !== 'zz-note').length} demandes`);
  if (quoi !== 'installation') for (const p of pages) console.log(`HORLOGE   ${raconter(p)}`);
  return duree;
};
await ouvrir('http://127.0.0.1:9/'); await pause(20000); const temps = {};
for (const [nom, site] of sites) { await essayer(nom, site, 'installation', 120000); await site.compte({ calme: 15000, max: 260000 }); await essayer(nom, site, 'installation', 60000); await site.compte({ calme: 10000, max: 120000 }); }
const serie = async (nombre, suffixe, delai) => { for (const [, site] of sites) site.delai = delai; for (let n = 1; n <= nombre; n += 1) for (let k = 0; k < sites.length; k += 1) { const [nom, site] = sites[(k + n) % sites.length]; (temps[nom + suffixe] ||= []).push(await essayer(nom, site, `réouverture ${n}${suffixe}`, 60000)); } };
await serie(TOURS, '', 0); await serie(LENTS, ` (réseau à ${DELAI} ms par fichier)`, DELAI);
for (const [nom, l] of Object.entries(temps)) { const s = l.filter((x) => x >= 0).sort((a, b) => a - b); console.log(`HORLOGE bilan ${nom} : ${l.length - s.length} sans mesure sur ${l.length} | médiane ${s[s.length >> 1]} ms, de ${s[0]} à ${s.at(-1)} ms`); }
process.exit(0);
