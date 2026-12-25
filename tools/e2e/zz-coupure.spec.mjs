// Mesure seulement (jamais à fusionner) : réseau coupé en pleine installation, type iPhone. Que fait l'appareil ensuite ?
import { expect, test } from '@playwright/test';
import { ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';
let dossier;
const tracer = (lire, ecrire) => {
  const mettre = (rel, avant, apres) => { const t = String(lire(rel)); if (!t.includes(avant)) throw new Error(`trace impossible ${rel} ${avant}`); ecrire(rel, t.replace(avant, () => apres)); };
  mettre('sw.js', "self.addEventListener('install', (event) => {", `const zzId = Math.random().toString(36).slice(2, 6); const zz = (q) => { fetch('zz-note?' + encodeURIComponent('SW ' + zzId + ' ' + q)).catch(() => {}); };
self.addEventListener('activate', () => zz('activate'));
self.addEventListener('message', (e) => zz('message ' + e.data?.type));
self.addEventListener('install', (event) => {
  zz('install');`);
  mettre('sw.js', "    throw erreur;\n  } finally { peutLiberer", "    zz('INSTALL RATÉE ' + erreur + ' rates=' + rates); throw erreur;\n  } finally { peutLiberer");
  mettre('sw.js', "rates += 1; if (!patient", "rates += 1; zz('raté ' + erreur + ' ' + rates); if (!patient");
  mettre('sw.js', "remplissage = remplissage || faireRemplir().catch(() => {})", "if (!remplissage) zz('remplir commence'); remplissage = remplissage || faireRemplir().catch((e) => zz('remplir erreur ' + e)).then((x) => zz('remplir fini'))");
  mettre('modules/demarrage.js', '(() => {', `const zzP = (q) => { fetch('zz-note?' + encodeURIComponent('PAGE ' + Math.round(performance.now()) + ' ms ' + q)).catch(() => {}); };
navigator.serviceWorker?.addEventListener('controllerchange', () => zzP('controllerchange'));
[0, 2000, 5000, 12000, 20000].forEach((ms) => setTimeout(async () => { const r = await navigator.serviceWorker.getRegistration(); zzP('à ' + ms + ' : tenue=' + (navigator.serviceWorker.controller?.state) + ' installe=' + (r?.installing?.state) + ' attend=' + (r?.waiting?.state) + ' actif=' + (r?.active?.state) + ' ouverte=' + document.documentElement.dataset.kalimatiStarted); }, ms));
(() => {`);
};
test.beforeAll(({}, info) => { info.setTimeout(180_000); const p = process.pid; dossier = versionSuivante(publier(`c0-${p}`), `c1-${p}`, '98.0', tracer); });
test('coupure', async ({ browser, contextOptions }) => {
  test.setTimeout(150_000); const site = await ouvrirSite(dossier); const contexte = await browser.newContext({ ...contextOptions, baseURL: site.url }); const jalons = []; const toutes = [];
  const jalon = (q) => jalons.push([Date.now(), `*** ${q}`]); const vider = () => { toutes.push(...site.demandes); site.zero(); };
  let vus = 0; site.panne = ({ chemin }) => (/^paquets\/(code|sons)-/.test(chemin) && (vus += 1) > 6 ? (vus % 2 ? 'coupe' : 'moitie') : null);
  jalon('première ouverture, réseau coupé'); let page = await contexte.newPage(); await page.goto(site.url); await expect(page.locator('html[data-kalimati-started]')).toBeAttached({ timeout: 60_000 }); await site.compte({ calme: 2000 }); jalon('ouverte, fermeture'); await page.close();
  site.panne = null; vider(); jalon('deuxième ouverture, réseau normal'); page = await contexte.newPage(); await page.goto(site.url);
  const ok = await expect.poll(() => page.evaluate(async () => Boolean(await (await caches.open('kalimati-medias')).match('./paquets/complet'))).catch(() => false), { timeout: 40_000 }).toBe(true).then(() => true, () => false); jalon(ok ? 'COMPLET' : 'INCOMPLET après 40 s');
  if (!ok) { await page.close(); page = await contexte.newPage(); await page.goto(site.url); const deux = await expect.poll(() => page.evaluate(async () => Boolean(await (await caches.open('kalimati-medias')).match('./paquets/complet'))).catch(() => false), { timeout: 20_000 }).toBe(true).then(() => true, () => false); jalon(`troisième ouverture : ${deux ? 'COMPLET' : 'INCOMPLET'}`); }
  vider(); const t0 = jalons[0][0];
  const lignes = [...jalons, ...toutes.filter((d) => d.chemin === 'zz-note' || /sw\.js|paquets/.test(d.chemin)).map((d) => [d.quand, d.chemin === 'zz-note' ? decodeURIComponent(d.recherche.slice(1)) : `(site) ${d.chemin} ${d.code} ${d.octets}`])].sort((a, b) => a[0] - b[0]);
  if (!ok || test.info().repeatEachIndex === 0) console.log(lignes.slice(0, 170).map(([t, q]) => `TRACE ${t - t0} ${q}`).join('\n'));
  await contexte.close(); await site.fermer(); expect(ok).toBe(true);
});
