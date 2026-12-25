// Mesure seulement (jamais à fusionner) : l'accueil n'arrive pas en 5 secondes après un rechargement, type iPhone. Pourquoi ?
import { expect, test } from '@playwright/test';
test('ciel', async ({ page }, info) => {
  test.setTimeout(120_000); const journal = []; const t0 = Date.now(); const noter = (q) => journal.push(`${Date.now() - t0} ${q}`);
  page.on('console', (m) => { if (m.type() !== 'log') noter(`console ${m.type()} ${m.text().slice(0, 200)}`); }); page.on('pageerror', (e) => noter(`erreur ${String(e).slice(0, 200)}`));
  page.on('requestfailed', (r) => noter(`demande ratée ${r.url().split('/').slice(3).join('/')} ${r.failure()?.errorText}`)); page.on('framenavigated', () => noter('navigation')); page.on('load', () => noter('load'));
  const recus = []; page.on('request', (r) => recus.push([Date.now() - t0, r.url().split('/').slice(3).join('/')]));
  await page.goto('/'); const offset = await page.evaluate(() => new Date(2026, 11, 8, 12, 0, 0).getTimezoneOffset());
  for (const [tour, hour, minute] of [[1, 8, 30], [2, 20, 30], [3, 23, 0], [4, 8, 30], [5, 20, 30], [6, 23, 0]]) {
    await page.clock.setFixedTime(new Date(Date.UTC(2026, 11, 8, hour, minute) + offset * 60000)); recus.length = 0; noter(`*** rechargement ${tour}`); await page.reload(); noter('rechargée');
    const vu = await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 5000 }).then(() => true, () => false);
    if (!vu) {
      const etat = () => page.evaluate(() => { const r = performance.getEntriesByType('resource').map((e) => e.name.split('/').slice(3).join('/')); return { pret: document.readyState, demarree: document.documentElement.dataset.kalimatiStarted, scripts: [...document.scripts].map((s) => `${s.type} ${s.getAttribute('src')}`), modules: r.filter((n) => /\.js$/.test(n)).length, dernier: r.slice(-4), classes: `${document.documentElement.className} | ${document.body.className}`, texte: document.body.innerText.slice(0, 260), tenue: navigator.serviceWorker?.controller?.state, aide: Boolean(document.getElementById('boot-help')) }; }).catch((e) => String(e));
      noter(`RATÉ au tour ${tour} ${JSON.stringify(await etat())} | demandes vues ${recus.length}, dernières ${JSON.stringify(recus.slice(-4))}`);
      const tard = await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 25_000 }).then(() => true, () => false); noter(`${tard ? 'arrivée ensuite' : 'jamais arrivée'} ${JSON.stringify(await etat())}`);
      console.log(`CIEL ${info.repeatEachIndex}\n${journal.map((l) => `CIEL ${l}`).join('\n')}`); expect(vu).toBe(true);
    }
  }
});
