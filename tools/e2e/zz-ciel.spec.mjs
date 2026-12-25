// Mesure seulement (jamais à fusionner) : première ouverture, puis rechargement immédiat, type iPhone. L'application part-elle à chaque fois ?
import { expect, test } from '@playwright/test';
test('ciel', async ({ browser, baseURL, contextOptions }, info) => {
  test.setTimeout(400_000); let rates = 0; const fois = 30;
  for (let n = 0; n < fois; n += 1) {
    const contexte = await browser.newContext({ ...contextOptions, baseURL }); const page = await contexte.newPage(); const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(String(e).slice(0, 120))); page.on('requestfailed', (r) => erreurs.push(`raté ${r.url().split('/').pop()} ${r.failure()?.errorText}`));
    await page.goto('/'); await page.evaluate(() => 1); await page.reload();
    if (!await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 5000 }).then(() => true, () => false)) {
      rates += 1; const scripts = await page.evaluate(() => [...document.scripts].map((s) => s.getAttribute('src'))); const tailles = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\.js$/.test(e.name)).slice(0, 6).map((e) => `${e.name.split('/').pop()} ${e.transferSize}/${e.decodedBodySize} ${Math.round(e.startTime)}-${Math.round(e.responseEnd)}`));
      console.log(`CIEL raté ${info.repeatEachIndex}.${n} scripts=${scripts.length} ${scripts.at(-1)} | ${tailles.join(' ; ')} | ${erreurs.slice(0, 5).join(' ; ')}`);
    }
    await contexte.close();
  }
  console.log(`CIEL bilan : ${rates} ratés sur ${fois}`); expect(rates).toBe(0);
});
