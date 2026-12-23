import { inflateSync } from 'node:zlib';
import { test, expect } from '@playwright/test';
import { disableOfflineCache, HOME_TILE_TALK, SANS_CACHES, unlockParent, visibleCards } from './support.mjs';

// L6-07 : rendu d'impression réel (page.pdf) pour 2, 4 et 5 colonnes, en français et en arabe (RTL).
// page.pdf n'existe que dans Chromium : le profil WebKit (iPhone) est ignoré avec sa raison.
const CASES = [
  { label: '2 colonnes, français', cols: 2, lang: 'fr', rtl: false },
  { label: '4 colonnes, français', cols: 4, lang: 'fr', rtl: false },
  { label: '5 colonnes, français', cols: 5, lang: 'fr', rtl: false },
  { label: '2 colonnes, arabe', cols: 2, lang: 'ar', rtl: true },
  { label: '4 colonnes, arabe', cols: 4, lang: 'ar', rtl: true },
  { label: '5 colonnes, arabe', cols: 5, lang: 'ar', rtl: true },
];

const MIN_CELL_PX = (3 * 96) / 2.54; // 3 cm à 96 dpi

// Nombre de pages écrit dans le PDF. L'arbre des pages est en clair, ou rangé dans un bloc d'objets compressé : on lit les deux. 0 = introuvable.
function pagesDuPdf(pdf) {
  const brut = pdf.toString('latin1');
  const blocs = [...brut.matchAll(/\/Type\s*\/ObjStm[\s\S]*?stream\r?\n([\s\S]*?)\r?\nendstream/g)]
    .map((bloc) => inflateSync(Buffer.from(bloc[1], 'latin1')).toString('latin1'));
  return Math.max(0, ...[brut, ...blocs].flatMap((texte) => [...texte.matchAll(/\/Count\s+(\d+)/g)].map((trouve) => Number(trouve[1]))));
}

async function openBaseCategory(page, { cols, lang }) {
  await page.evaluate(async ({ cols, lang }) => {
    const db = await import('/db.js');
    await db.setSetting('cols', cols);
    await db.setSetting('lang', lang);
  }, { cols, lang });
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await expect(visibleCards(page).first()).toBeVisible({ timeout: 5000 });
  await page.locator('.tab[data-cat="base"]').click();
  // Sur téléphone, l'en-tête du tableau est masqué par le CSS ; on vérifie qu'il est bien rendu.
  await expect(page.locator('.talk-board-title')).toBeAttached();
}

for (const item of CASES) {
  test(`impression ${item.label}`, async ({ page, browserName }, testInfo) => {
    test.skip(browserName !== 'chromium', 'page.pdf est réservé à Chromium');
    if (testInfo.project.name !== SANS_CACHES) await page.addInitScript(disableOfflineCache);
    // La boîte d'impression du navigateur ne doit pas bloquer le test : on la neutralise
    // et on garde la grille dans la page pour la mesurer et la transformer en PDF.
    await page.addInitScript(() => { window.print = () => {}; });

    await page.goto('/');
    await openBaseCategory(page, item);

    await page.locator('#print-grid-btn').click();
    const area = page.locator('.print-grid-area');
    await expect(area).toHaveCount(1);
    const sheets = area.locator('.print-grid-sheet');
    const sheetCount = await sheets.count();
    expect(sheetCount).toBeGreaterThan(0);

    // Pied de page : « Kalimati – grille … – date », et « page x/y » si plusieurs feuilles (L6-04, L6-05).
    const firstFoot = sheets.first().locator('.print-grid-foot');
    // Lot AE : en arabe, le pied de page est en arabe lui aussi.
    await expect(firstFoot).toContainText(item.rtl ? 'كلماتي' : 'Kalimati');
    await expect(firstFoot).toContainText(item.rtl ? 'شبكة' : 'grille');
    if (sheetCount > 1) await expect(firstFoot).toContainText(item.rtl ? 'صفحة 1/' : 'page 1/');

    // Mise en page d'impression : on mesure en média « print ».
    await page.emulateMedia({ media: 'print' });
    const firstSheet = sheets.first();
    const direction = await firstSheet.evaluate((el) => getComputedStyle(el).direction);
    expect(direction).toBe(item.rtl ? 'rtl' : 'ltr');
    const cells = area.locator('.print-cell:not(.print-cell-empty)');
    expect(await cells.count()).toBeGreaterThan(0);
    const box = await cells.first().boundingBox();
    expect(box).not.toBeNull();
    expect(box.width).toBeGreaterThanOrEqual(MIN_CELL_PX - 2);
    expect(box.height).toBeGreaterThanOrEqual(MIN_CELL_PX - 2);

    // Rendu d'impression réel.
    const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true });
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    expect(pdf.length).toBeGreaterThan(1000);
    // Lot AL (T03) : une feuille de la grille = une page de papier. Avant, si le nombre de pages n'était pas trouvé, rien n'était vérifié.
    expect(pagesDuPdf(pdf), 'pages du PDF').toBe(sheetCount);
  });
}
