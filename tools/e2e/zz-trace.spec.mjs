// Mesure seulement (jamais à fusionner) : pourquoi la correction qui attend ne prend pas toujours la place au rechargement. Des traces, aucune décision changée.
import { expect, test } from '@playwright/test';
import { ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';
let site; let contexte; let dossiers;
const tracer = (lire, ecrire) => {
  const mettre = (rel, avant, apres) => { const t = String(lire(rel)); if (!t.includes(avant)) throw new Error(`trace impossible ${rel} ${avant}`); ecrire(rel, t.replace(avant, () => apres)); };
  mettre('sw.js', "self.addEventListener('message', (event) => {", `const zz = (q) => { fetch('zz-note?' + encodeURIComponent(CACHE_VERSION + ' ' + q)).catch(() => {}); };
self.addEventListener('activate', () => zz('activate'));
const zzEnCours = new Map(); let zzN = 0; const zzSuivre = (quoi, p) => { const n = zzN += 1; zzEnCours.set(n, [quoi, Date.now()]); Promise.resolve(p).catch(() => {}).finally(() => zzEnCours.delete(n)); };
const zzNom = (e) => e.type + ' ' + (e.request ? new URL(e.request.url).pathname + ' ' + e.request.mode : e.data?.type || '');
for (const [Proto, m] of [[ExtendableEvent.prototype, 'waitUntil'], [FetchEvent.prototype, 'respondWith']]) { const vrai = Proto[m]; Proto[m] = function suivi(p) { zzSuivre(m + ' ' + zzNom(this), p); return vrai.call(this, p); }; }
self.addEventListener('message', (event) => { if (event.data?.type === 'ZZ') zz('EN COURS ' + zzEnCours.size + ' : ' + [...zzEnCours.values()].map(([q, t]) => q + ' depuis ' + (Date.now() - t)).join(' , ')); });
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(Promise.all([self.clients.matchAll({ type: 'window', includeUncontrolled: true }), self.clients.matchAll({ type: 'window' })]).then(([p, q]) => zz('SKIP seul=' + event.data.seul + ' fenêtres=' + p.length + ' tenues=' + q.length + ' ' + p.map((x) => x.url + '|' + x.visibilityState + '|' + x.frameType + '|' + x.id.slice(0, 4)).join(','))));`);
  mettre('modules/demarrage.js', '(() => {', `const zzP = (q) => { fetch('zz-note?' + encodeURIComponent('PAGE ' + document.querySelector('meta[name="kalimati-version"]').content + ' ' + Math.round(performance.now()) + ' ms ' + q)).catch(() => {}); };
navigator.serviceWorker?.addEventListener('controllerchange', () => zzP('controllerchange'));
[0, 900, 3500, 9000].forEach((ms) => setTimeout(async () => { const r = await navigator.serviceWorker.getRegistration(); zzP('à ' + ms + ' : tenue=' + (navigator.serviceWorker.controller?.state) + ' installe=' + (r?.installing?.state) + ' attend=' + (r?.waiting?.state) + ' actif=' + (r?.active?.state) + ' scripts=' + document.scripts.length + ' type=' + performance.getEntriesByType('navigation')[0]?.type); }, ms));
setTimeout(() => navigator.serviceWorker.controller?.postMessage({ type: 'ZZ' }), 6000);
(() => {`);
};
test.beforeAll(({}, info) => {
  info.setTimeout(180_000); const p = process.pid;
  const base = publier(`t0-${p}`); const legere = versionSuivante(base, `t1-${p}`, '98.0', tracer);
  const cassee = versionSuivante(base, `t2-${p}`, '99.0', (l, e) => { tracer(l, e); e('app.js', 'throw new Error("version cassée, pour l’essai");'); });
  dossiers = { legere, cassee, suivante: versionSuivante(base, `t3-${p}`, '99.1', tracer) };
});
const version = (page) => page.evaluate(() => document.querySelector('meta[name="kalimati-version"]').content);
const attendrePrete = (page) => expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting)), { timeout: 90_000, intervals: [300] }).toBe(true);
test('trace', async ({ browser, contextOptions }) => {
  test.setTimeout(120_000); site = await ouvrirSite(dossiers.legere); contexte = await browser.newContext({ ...contextOptions, baseURL: site.url }); const jalons = [];
  const jalon = (quoi) => jalons.push([Date.now(), `*** ${quoi}`]);
  let page = await contexte.newPage(); await page.goto(site.url); await page.waitForTimeout(4000); await page.close();
  jalon('site cassé, ouverture'); site.dossier = dossiers.cassee; page = await contexte.newPage(); await page.goto(site.url); await attendrePrete(page); await page.close();
  jalon('réouverture'); page = await contexte.newPage(); await page.goto(site.url);
  await expect.poll(() => version(page).catch(() => ''), { timeout: 20_000 }).toBe('v99.0');
  jalon('site corrigé, rechargement'); site.dossier = dossiers.suivante;
  await page.reload(); await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update().catch(() => {}); }).catch(() => {});
  await attendrePrete(page); jalon('prête ; dernier rechargement'); await page.reload(); jalon('rechargée');
  const ok = await expect.poll(() => version(page).catch(() => ''), { timeout: 15_000 }).toBe('v99.1').then(() => true, () => false); jalon(ok ? 'RÉUSSI' : 'RATÉ');
  if (!ok) { // ce que ferait une famille : toucher encore « Réessayer », puis fermer et rouvrir
    await page.reload(); const deux = await expect.poll(() => version(page).catch(() => ''), { timeout: 6_000 }).toBe('v99.1').then(() => true, () => false); jalon(`deuxième rechargement : ${deux}`);
    await page.close(); await new Promise((r) => { setTimeout(r, 1000); }); page = await contexte.newPage(); await page.goto(site.url); const trois = await expect.poll(() => version(page).catch(() => ''), { timeout: 6_000 }).toBe('v99.1').then(() => true, () => false); jalon(`fermée puis rouverte : ${trois}`);
  }
  const notes = site.demandes.filter((d) => d.chemin === 'zz-note' || /sw\.js|index\.html|paquets/.test(d.chemin)).map((d) => [d.quand, d.chemin === 'zz-note' ? decodeURIComponent(d.recherche.slice(1)) : `(site) ${d.chemin}`]);
  const tout = [...jalons, ...notes].sort((a, b) => a[0] - b[0]); const t0 = jalons.find(([, q]) => q.includes('site corrigé'))[0];
  if (!ok || test.info().repeatEachIndex === 0) console.log(tout.filter(([t]) => t >= t0).slice(0, 90).map(([t, q]) => `TRACE ${t - t0} ${q}`).join('\n'));
  await contexte.close(); await site.fermer(); expect(ok).toBe(true);
});
