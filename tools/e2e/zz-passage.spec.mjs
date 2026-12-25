// Mesure seulement (jamais à fusionner) : passage 11.12 → 11.13 sur un réseau lent. L'accueil arrive-t-il toujours, et quand ?
import { expect, test } from '@playwright/test';
import { ancienneVersion, ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';
import { lignes, temoins } from './zz-passage.mjs';
let A; let B;
test.beforeAll(({}, info) => { info.setTimeout(300_000); const p = process.pid; A = publier(`pa-${p}`, { source: ancienneVersion('e14fbbb', `/tmp/v-p-${p}`) }); B = versionSuivante(publier(`pb-${p}`), `pc-${p}`, '98.0', temoins); });
for (const delai of [0, 100, 250, 500, 1000]) test(`passage ${delai}`, async ({ browser, contextOptions }, info) => {
  test.setTimeout(400_000); const site = await ouvrirSite(A); const ctx = await browser.newContext({ ...contextOptions, baseURL: site.url }); const tuile = (p) => p.locator('.home-grid .tile-talk');
  let page = await ctx.newPage(); await page.goto(site.url); await expect(tuile(page)).toBeVisible({ timeout: 60_000 }); await site.compte({ calme: 6000, max: 120_000 }); await page.close();
  site.delai = delai; page = await ctx.newPage(); site.zero(); let t = Date.now(); page.goto(site.url).catch(() => {}); await expect(tuile(page)).toBeVisible({ timeout: 120_000 }).catch(() => {}); const temoin = Date.now() - t; await page.close();
  await site.compte({ calme: 3000 }); site.dossier = B; site.zero(); page = await ctx.newPage(); t = Date.now(); page.goto(site.url).catch(() => {});
  const vu = await expect(tuile(page)).toBeVisible({ timeout: 120_000 }).then(() => true, () => false); const duree = Date.now() - t; await page.waitForTimeout(12_000); const apres = await tuile(page).isVisible().catch(() => 'relue');
  console.log(`PASSAGE ${info.project.name} ${delai} ms par fichier : 11.12 rouverte en ${temoin} ms ; passage vu=${vu} en ${duree} ms, 12 s plus tard ${apres}, ${site.demandes.filter((d) => d.chemin !== 'zz-note').length} demandes | ${lignes(site, t)}`);
  await page.close(); await site.compte({ calme: 3000 }); for (const n of [2, 3]) { site.zero(); page = await ctx.newPage(); t = Date.now(); page.goto(site.url).catch(() => {}); const la = await expect(tuile(page)).toBeVisible({ timeout: 60_000 }).then(() => true, () => false); const d = Date.now() - t; await site.compte({ calme: 3000 }); console.log(`PASSAGE   ouverture ${n} : vu=${la} en ${d} ms, ${site.demandes.filter((x) => x.chemin !== 'zz-note').length} demandes`); await page.close(); }
  await ctx.close(); await site.fermer(); expect(vu).toBe(true);
});
