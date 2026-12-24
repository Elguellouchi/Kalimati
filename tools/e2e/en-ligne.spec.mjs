// Le site en ligne : son numéro, et une phrase en darija lue en entier, du début à la fin.
import { test, expect } from '@playwright/test';
test('en ligne — la version 11.09 est servie partout', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="kalimati-version"]')).toHaveAttribute('content', 'v11.09');
  await expect(page.getByText(/Kalimati v11\.09/)).toBeVisible();
  expect(await (await request.get('/sw.js')).text()).toContain("CACHE_VERSION = 'v11-09'");
  for (const f of ['modules/cabinet-psy.js', 'modules/cabinet-ortho.js', 'modules/plan-famille.js', 'css/lot-am-espaces.css', 'modules/textes-ar-12.js']) expect((await request.get(`/${f}`)).status(), f).toBe(200);
});
test('en ligne — trois phrases en darija sont lues en entier', async ({ page }) => {
  await page.goto('/');
  const lues = await page.evaluate(async () => {
    const index = await (await fetch('voix/index.json')).json();
    const dits = Object.keys(index.dr).filter((id) => id.startsWith('dit-')).map((id) => `voix/dr/${id}.mp3`); const choix = [0, Math.floor(dits.length / 2), dits.length - 1].map((i) => dits[i]);
    const out = [];
    for (const f of choix) { const url = f; const a = new Audio(url); a.muted = true; const r = await new Promise((ok) => { a.onended = () => ok({ url, fin: a.currentTime, duree: a.duration }); a.onerror = () => ok({ url, erreur: a.error?.code }); a.play().catch((e) => ok({ url, erreur: e.name })); setTimeout(() => ok({ url, erreur: 'attente', fin: a.currentTime, duree: a.duration }), 20000); }); out.push(r); }
    return { total: dits.length, out };
  });
  console.log(JSON.stringify(lues));
  for (const r of lues.out) { expect(r.erreur, JSON.stringify(r)).toBeUndefined(); expect(Math.abs(r.fin - r.duree)).toBeLessThan(0.3); }
});
