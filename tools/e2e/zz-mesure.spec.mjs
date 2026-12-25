// Mesure seulement (branche de contrôle) : demandes au site dans un vrai navigateur.
import { test } from '@playwright/test';
import { ancienneVersion, ouvrirSite, publier } from './site-compteur.mjs';
const AVANT = process.env.AVANT || '98c9b5e'; const APRES = process.env.APRES || 'e14fbbb';
test('mesure', async ({ browser, contextOptions }, info) => {
  test.setTimeout(900_000);
  const nom = info.project.name;
  const a = publier(`a-${nom}`, { source: ancienneVersion(AVANT, `/tmp/v-${AVANT}-${nom}`) });
  const b = publier(`b-${nom}`, { source: ancienneVersion(APRES, `/tmp/v-${APRES}-${nom}`) });
  const site = await ouvrirSite(a);
  const ctx = await browser.newContext({ ...contextOptions, baseURL: site.url });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); });
  const dire = async (quoi, o) => { const c = await site.compte(o); console.log(`MESURE ${nom} ${quoi} : ${JSON.stringify(c)}`); if (process.env.DETAIL) console.log(JSON.stringify(site.demandes.map((d) => d.chemin + d.recherche).slice(0, 60))); site.zero(); };
  const etat = () => page.evaluate(async () => ({ sw: !!navigator.serviceWorker?.controller, caches: globalThis.caches ? await Promise.all((await caches.keys()).map(async (k) => [k, (await (await caches.open(k)).keys()).length])) : null, v: document.querySelector('meta[name=kalimati-version]')?.content }));
  const t = Date.now(); await page.goto(site.url); await page.locator('.home-grid .tile-talk').waitFor({ timeout: 60000 }); console.log(`accueil visible en ${Date.now() - t} ms`);
  await dire('première ouverture', { calme: 8000, max: 240000 }); console.log(JSON.stringify(await etat()));
  for (const n of [1, 2]) { await page.close(); }
  let p = await ctx.newPage(); await p.goto(site.url); await p.locator('.home-grid .tile-talk').waitFor(); await dire('réouverture 1');
  await p.close(); p = await ctx.newPage(); await p.goto(site.url); await p.locator('.home-grid .tile-talk').waitFor(); await dire('réouverture 2');
  site.dossier = b; await p.close(); p = await ctx.newPage(); await p.goto(site.url); await p.locator('.home-grid .tile-talk').waitFor(); await dire('mise à jour, 1re ouverture', { calme: 8000, max: 240000 });
  console.log(JSON.stringify(await p.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => [k, (await (await caches.open(k)).keys()).length]))))).slice(0, 300));
  await p.close(); p = await ctx.newPage(); await p.goto(site.url); await p.locator('.home-grid .tile-talk').waitFor(); await dire('mise à jour, 2e ouverture', { calme: 8000, max: 240000 });
  await p.close(); p = await ctx.newPage(); await p.goto(site.url); await p.locator('.home-grid .tile-talk').waitFor(); await dire('mise à jour, 3e ouverture');
  await ctx.close(); await site.fermer();
});
