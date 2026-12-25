// Mesure seulement (jamais à fusionner) : recharger PENDANT le chargement, type iPhone. La 11.12 a-t-elle le même raté que la 11.13 ?
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { ancienneVersion, ouvrirSite, publier } from './site-compteur.mjs';
let dossier;
test.beforeAll(({}, info) => { info.setTimeout(180_000); dossier = process.env.VERSION === '11.12' ? publier(`t-${process.pid}`, { source: ancienneVersion('e14fbbb', `/tmp/w-e14fbbb-${process.pid}`) }) : publier(`t-${process.pid}`); });
test.afterAll(() => { fs.rmSync(dossier, { recursive: true, force: true }); });
test('tot', async ({ browser, contextOptions }, info) => {
  test.setTimeout(600_000); const FOIS = 24; const bilan = { bien: 0, sansAccueil: 0, chargementSansFin: 0 }; const temps = [];
  for (let n = 0; n < FOIS; n += 1) {
    const site = await ouvrirSite(dossier); const contexte = await browser.newContext({ ...contextOptions, baseURL: site.url }); const page = await contexte.newPage();
    await page.goto('/', { waitUntil: 'commit' }); await page.waitForTimeout(40 + n * 25); // de 40 à 615 ms après le début
    const fini = await page.reload({ timeout: 15_000 }).then(() => true, () => false); const t = Date.now();
    const vu = await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 9000 }).then(() => true, () => false); if (vu) temps.push(Date.now() - t);
    if (!fini) bilan.chargementSansFin += 1; if (!vu) bilan.sansAccueil += 1; if (fini && vu) bilan.bien += 1;
    if (!fini || !vu) console.log(`TOT raté ${process.env.VERSION} après ${40 + n * 25} ms : load=${fini} accueil=${vu} ${await page.evaluate(() => `${document.readyState} ${[...document.scripts].map((s) => s.getAttribute('src')).at(-1)} ${performance.getEntriesByType('resource').length} ressources`).catch(String)}`);
    await contexte.close(); await site.fermer();
  }
  console.log(`TOT bilan ${process.env.VERSION} ${info.project.name} : ${JSON.stringify(bilan)}, accueil au pire ${Math.max(0, ...temps)} ms`);
});
