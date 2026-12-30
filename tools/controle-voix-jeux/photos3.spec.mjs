// Mesure : dans tous les dossiers de « Parler », quels mots ne se lisent pas en entier. Mêmes gestes avant et après.
import { mkdirSync, appendFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { HOME_TILE_TALK, openTalkGrid, visibleCards } from '../e2e/support.mjs';
const V = process.env.VERSION_PHOTO || 'apres'; const D = process.env.DOSSIER_PHOTOS || 'photos';
const LANGUES = [['fr', { lang: 'fr', twinLang: null }], ['dr', { lang: 'dr', twinLang: null }], ['drlatin', { lang: 'dr', twinLang: null, darijaScript: 'latin' }], ['ar', { lang: 'ar', twinLang: null }], ['frdrgrand', { lang: 'fr', twinLang: { a: 'fr', b: 'dr' } }, true], ['tzm', { lang: 'zgh', twinLang: null }]];
for (const [nom, reglages, grand] of LANGUES) for (const cols of [5, 4, 3, 2]) test(`${nom} ${cols}`, async ({ page }, info) => {
  test.skip(info.project.name === 'tablette'); test.setTimeout(240_000); mkdirSync(`${D}/mesure`, { recursive: true });
  await openTalkGrid(page); if (grand) await page.evaluate(() => globalThis.KalimatiStorage.setItem('kalimati-large-text', '1'));
  await page.evaluate(async (l) => { const db = await import(new URL('db.js', location.href).href); for (const [k, v] of Object.entries(l)) await db.setSetting(k, v); }, { onboardingDone: true, ...reglages, cols });
  await page.reload(); await page.locator(HOME_TILE_TALK).waitFor(); await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await visibleCards(page).first().waitFor();
  const dossiers = await page.locator('.talk-cat[data-cat]').evaluateAll((l) => l.map((x) => x.dataset.cat));
  for (const [width, height] of [[320, 568], [360, 640], [390, 664], [412, 915]]) {
    await page.setViewportSize({ width, height }); const mal = []; let total = 0; const tailles = new Set();
    for (const d of dossiers) {
      await page.locator(`.talk-cat[data-cat="${d}"]`).first().dispatchEvent('click'); await page.waitForTimeout(90);
      const r = await page.evaluate(() => {
        const lisible = (l, bord) => { const w = document.createTreeWalker(l, NodeFilter.SHOW_TEXT); const cadre = l.getBoundingClientRect(); for (let t = w.nextNode(); t; t = w.nextNode()) for (const m of t.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); for (const q of r.getClientRects()) { if (!q.width) continue; const bas = Math.min(cadre.bottom, bord.bottom); const haut = Math.max(cadre.top, bord.top); if (q.bottom - bas > q.height / 4 || haut - q.top > q.height / 4 || q.left < Math.max(cadre.left, bord.left) - 1.5 || q.right > Math.min(cadre.right, bord.right) + 1.5) return false; } } return true; };
        const cartes = [...document.querySelectorAll('.talk .grid button.card')].filter((c) => c.getClientRects().length);
        return { n: cartes.length, mal: cartes.flatMap((c) => [...c.querySelectorAll(':scope > :is(.label, .twin-label, .sub)')].filter((l) => l.getClientRects().length && !lisible(l, c.getBoundingClientRect())).map((l) => `${l.matches('.label') ? '1' : '2'}:${l.textContent}`)), dessins: cartes.map((c) => Math.round(c.querySelector('.visual')?.getBoundingClientRect().height || 0)) };
      });
      total += r.n; mal.push(...r.mal); r.dessins.forEach((x) => tailles.add(x));
    }
    appendFileSync(`${D}/mesure/tous-${V}-${info.project.name}.txt`, `${nom} cols ${cols} ${width} | ${total} cartes, ${mal.length} coupés | dessins ${[...tailles].sort((a, b) => a - b).join(',')} | ${mal.join(' ; ')}\n`);
    await page.locator('.talk-cat[data-cat]').first().dispatchEvent('click'); await page.waitForTimeout(150);
    if (cols > 3 && (nom === 'fr' || nom === 'dr')) await page.screenshot({ path: `${D}/mesure/${V}-${info.project.name}-${nom}-${cols}-${width}.png` });
  }
});
