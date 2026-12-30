// Mesure : quel mot de quelle carte n'est pas lisible en entier, et de combien.
import { mkdirSync, appendFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { HOME_TILE_TALK, openTalkGrid, visibleCards } from '../e2e/support.mjs';
const V = process.env.VERSION_PHOTO || 'apres'; const D = process.env.DOSSIER_PHOTOS || 'photos';
for (const [nom, lang, twin, grand] of [['fr', 'fr', null, false], ['dr', 'dr', null, false], ['frdr', 'fr', { a: 'fr', b: 'dr' }, true]]) for (const cols of [5, 4]) test(`${nom} ${cols}`, async ({ page }, info) => {
  test.skip(info.project.name === 'tablette'); mkdirSync(`${D}/mesure`, { recursive: true });
  await openTalkGrid(page); if (grand) await page.evaluate(() => globalThis.KalimatiStorage.setItem('kalimati-large-text', '1'));
  await page.evaluate(async (l) => { const db = await import(new URL('db.js', location.href).href); for (const [k, v] of Object.entries(l)) await db.setSetting(k, v); }, { onboardingDone: true, lang, twinLang: twin, cols });
  await page.reload(); await page.locator(HOME_TILE_TALK).waitFor(); await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await visibleCards(page).first().waitFor();
  for (const [width, height] of [[320, 568], [360, 640], [390, 664]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(300);
    const m = await page.evaluate(() => { const n = (x) => Math.round(x * 10) / 10; return [...document.querySelectorAll('.talk .grid button.card')].filter((c) => c.getClientRects().length).map((c) => { const b = c.getBoundingClientRect(); const s = getComputedStyle(c); return { b: [n(b.width), n(b.height)], pad: [s.paddingTop, s.paddingBottom, s.rowGap, s.borderTopWidth], e: [...c.children].filter((x) => x.getClientRects().length).map((x) => { const r = x.getBoundingClientRect(); const z = getComputedStyle(x); return `${x.className} ${x.textContent.trim().slice(0, 14)} haut ${n(r.top - b.top)} bas ${n(r.bottom - b.top)} large ${n(r.width)} contenu ${x.scrollWidth}x${x.scrollHeight} police ${z.fontSize}`; }) }; }); });
    appendFileSync(`${D}/mesure/${V}-${info.project.name}.txt`, `### ${nom} cols ${cols} ${width}\n${m.map((x) => JSON.stringify(x)).join('\n')}\n`);
    await page.screenshot({ path: `${D}/mesure/${V}-${info.project.name}-${nom}-${cols}-${width}.png` });
  }
});
