// Mesure seulement (jamais à fusionner) : une nouvelle version est prête, on ferme l'application et on la rouvre aussitôt. La page arrive-t-elle toujours ?
import { expect, test, webkit } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ancienneVersion, ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';
const TOURS = 10; let versions;
const tracer = (lire, ecrire) => {
  const mettre = (avant, apres) => { const t = String(lire('sw.js')); if (!t.includes(avant)) throw new Error(`trace impossible ${avant}`); ecrire('sw.js', t.replace(avant, () => apres)); };
  if (String(lire('sw.js')).includes('zz-note')) return;
  mettre("self.addEventListener('activate', (event) => {", `const zzId = Math.random().toString(36).slice(2, 6); const zz = (q) => { fetch('zz-note?' + encodeURIComponent('SW ' + zzId + ' ' + CACHE_VERSION + ' ' + q)).catch(() => {}); };
zz('réveillé'); let zzVus = 0;
let zzRendus = 0; let zzMemoire = 'pas demandée'; { const vrai = FetchEvent.prototype.respondWith; FetchEvent.prototype.respondWith = function r(p) { zzVus += 1; Promise.resolve(p).then(() => { zzRendus += 1; }, () => {}); return vrai.call(this, p); }; }
self.addEventListener('activate', (event) => {
  zz('activate reçu'); for (const ms of [50, 200, 500, 1000, 2000, 4000, 8500, 13000, 20000]) setTimeout(() => zz('battement ' + ms + ' : ' + zzVus + ' reçus, ' + zzRendus + ' rendus, mémoire ' + zzMemoire), ms);
  setTimeout(() => { const t = Date.now(); zzMemoire = 'demandée'; caches.keys().then(() => { zzMemoire = 'répond en ' + (Date.now() - t); }, (x) => { zzMemoire = 'refuse ' + x; }); }, 400);`);
  if (process.env.VERSION === '11.12') mettre("      .then(() => self.clients.claim()),", "      .then(() => self.clients.claim()).then(() => zz('claim fini'), (e) => zz('claim raté ' + e)),");
  else if (process.env.VERSION === 'sans-attendre') mettre("event.waitUntil(self.clients.claim()); remplir();", "self.clients.claim().then(() => zz('claim fini'), (e) => zz('claim raté ' + e)); remplir();");
  else mettre("event.waitUntil(self.clients.claim()); remplir();", "event.waitUntil(self.clients.claim().then(() => zz('claim fini'), (e) => zz('claim raté ' + e))); remplir();");
};
test.beforeAll(({}, info) => { info.setTimeout(400_000); const p = process.pid; const vieille = process.env.VERSION === '11.12';
  const base = vieille ? publier(`f-${p}`, { source: ancienneVersion('e14fbbb', `/tmp/v-e14fbbb-${p}`) }) : publier(`f-${p}`); versions = [base];
  for (let n = 1; n <= TOURS; n += 1) versions.push(vieille ? ancienneSuivante(base, `f${n}-${p}`, `90.${n + 9}`) : versionSuivante(base, `f${n}-${p}`, `90.${n + 9}`, tracer)); });
// La même chose pour une 11.12, sans paquets.
function ancienneSuivante(base, nom, point) {
  const sortie = path.join(path.dirname(base), `.vercel-site-e2e-${nom}`); fs.cpSync(base, sortie, { recursive: true });
  const lire = (rel) => fs.readFileSync(path.join(sortie, rel)); const ecrire = (rel, corps) => fs.writeFileSync(path.join(sortie, rel), corps); const tiret = `v${point.replaceAll('.', '-')}`;
  const changer = (rel, ...paires) => ecrire(rel, paires.reduce((t, [a, b]) => { if (!a.test(t)) throw new Error(`${rel} ${a}`); return t.replace(a, b); }, String(lire(rel))));
  changer('sw.js', [/const CACHE_VERSION = '[^']*'/, `const CACHE_VERSION = '${tiret}'`]); changer('modules/version.js', [/v\d+\.\d+(?=')/, `v${point}`], [/kalimati-v[\d-]+/, `kalimati-${tiret}`], [/kalimati-essai-v[\d-]+/, `kalimati-essai-${tiret}`]);
  changer('index.html', [/(name="kalimati-version" content=")[^"]+/, `$1v${point}`]); tracer(lire, ecrire); return sortie;
}
test.afterAll(() => { for (const d of versions || []) fs.rmSync(d, { recursive: true, force: true }); });
const borne = (p, ms, sinon) => Promise.race([p.catch((e) => `erreur ${String(e).split('\n')[0].slice(0, 120)}`), new Promise((r) => { setTimeout(() => r(sinon), ms); })]);
test('fermer puis rouvrir', async ({ browser, contextOptions }, info) => {
  test.setTimeout(900_000); const site = await ouvrirSite(versions[0]); const garde = process.env.MODE === 'persistant' ? fs.mkdtempSync(path.join(os.tmpdir(), 'zz-')) : '';
  const ctx = garde ? await webkit.launchPersistentContext(garde, { ...contextOptions, baseURL: site.url }) : await browser.newContext({ ...contextOptions, baseURL: site.url });
  const tuile = (page) => page.locator('.home-grid .tile-talk'); const temps = []; let rates = 0; let absentes = 0;
  let page = await ctx.newPage(); await page.goto(site.url); await expect(tuile(page)).toBeVisible({ timeout: 60_000 }); await site.compte({ calme: 3000 });
  for (let n = 1; n <= TOURS; n += 1) {
    site.dossier = versions[n]; await page.close(); page = await ctx.newPage(); await page.goto(site.url); await expect(tuile(page)).toBeVisible({ timeout: 30_000 });
    const attend = () => expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting)), { timeout: 60_000, intervals: [200] }).toBe(true).then(() => true, () => false);
    if (!(await attend())) {
      absentes += 1; const etats = () => borne(page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return JSON.stringify({ v: document.querySelector('meta[name=kalimati-version]')?.content, installe: r?.installing?.state, attend: r?.waiting?.state, actif: r?.active?.state, armoires: await Promise.all((await caches.keys()).map(async (k) => `${k} ${(await (await caches.open(k)).keys()).length}`)) }); }), 8000, 'ne répond pas');
      console.log(`FERMER nouvelle version pas arrivée ${process.env.VERSION} ${info.repeatEachIndex}.${n} | ${await etats()} | site : ${site.demandes.map((d) => (d.chemin === 'zz-note' ? decodeURIComponent(d.recherche.slice(1)) : `${d.chemin} ${d.code}`)).join(' ; ').slice(-1500)}`);
      await page.close(); page = await ctx.newPage(); await borne(page.goto(site.url), 20_000, ''); const la = await attend(); console.log(`FERMER   fermée puis rouverte : ${la ? 'arrivée' : 'toujours pas'} | ${await etats()}`);
      if (!la) { console.log('FERMER   série arrêtée'); break; }
    }
    await site.compte({ calme: 5000, max: 60_000 });
    await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).keys(); await navigator.storage?.estimate?.(); }); site.zero();
    await page.close(); page = await ctx.newPage(); const t = Date.now(); const suite = []; const dire = (q) => suite.push(`${Date.now() - t} ${q}`);
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) dire('page reçue'); }); page.on('domcontentloaded', () => dire('page lue')); page.on('load', () => dire('page chargée')); page.on('requestfailed', (r) => dire(`raté ${r.url().slice(-40)} ${r.failure()?.errorText}`));
    const arrivee = page.goto(site.url).then(() => dire('goto fini'), (e) => dire(`goto ${String(e).split('\n')[0].slice(0, 90)}`));
    const vu = await expect(tuile(page)).toBeVisible({ timeout: 25_000 }).then(() => true, () => false); const duree = Date.now() - t; temps.push(duree); await borne(arrivee, 3000, '');
    if (vu && suite.some((s) => s.endsWith('goto fini'))) continue;
    rates += 1; const etat = await borne(page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return JSON.stringify({ pret: document.readyState, v: document.querySelector('meta[name=kalimati-version]')?.content, scripts: document.scripts.length, ouverte: document.documentElement.dataset.kalimatiStarted, tenue: navigator.serviceWorker.controller?.state, installe: r?.installing?.state, attend: r?.waiting?.state, actif: r?.active?.state }); }), 4000, 'ne répond pas');
    console.log(`FERMER raté ${process.env.MODE} ${info.repeatEachIndex}.${n} vu=${vu} ${duree} ms | ${suite.join(' ; ')} | ${etat} | site : ${site.demandes.map((d) => (d.chemin === 'zz-note' ? `${decodeURIComponent(d.recherche.slice(1))} ${d.quand - t}` : `${d.chemin} ${d.code} ${d.quand - t}`)).join(' ; ').slice(0, 1800)} | fin : ${site.demandes.filter((d) => d.chemin === 'zz-note').slice(-14).map((d) => `${decodeURIComponent(d.recherche.slice(1))} ${d.quand - t}`).join(' ; ')} | dernière demande de fichier à ${Math.max(...site.demandes.filter((d) => d.chemin !== 'zz-note').map((d) => d.quand - t))}`);
    await page.waitForTimeout(20_000); console.log(`FERMER   20 s plus tard : ${await borne(tuile(page).isVisible().then(String), 3000, 'ne répond pas')} ; rechargée : ${await borne(page.reload({ timeout: 15_000 }).then(() => expect(tuile(page)).toBeVisible({ timeout: 10_000 })).then(() => 'ouverte'), 26_000, 'jamais')}`);
    const autre = await ctx.newPage(); const t2 = Date.now(); const la = await borne(autre.goto(site.url, { timeout: 20_000 }).then(() => expect(tuile(autre)).toBeVisible({ timeout: 20_000 })).then(() => 'ouverte'), 45_000, 'jamais'); console.log(`FERMER   une autre page : ${la} en ${Date.now() - t2} ms ; la première ensuite : ${await borne(tuile(page).isVisible().then(String), 3000, 'ne répond pas')}`);
    await borne(page.close(), 5000, ''); page = autre; if (la !== 'ouverte') break;
  }
  const s = [...temps].sort((a, b) => a - b); console.log(`FERMER bilan ${process.env.VERSION || '11.13'} ${process.env.MODE} : ${rates} ratés sur ${temps.length}, ${absentes} nouvelles versions pas arrivées | médiane ${s[s.length >> 1]} ms, max ${s.at(-1)} ms`);
  await borne(ctx.close(), 10_000, ''); await site.fermer(); expect(rates).toBe(0);
});
