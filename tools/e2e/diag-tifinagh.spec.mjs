// Contrôle seulement, jamais dans main : pourquoi la ligne en tifinagh est presque vide dans Safari simulé.
import { test, expect } from '@playwright/test';
test.use({ deviceScaleFactor: 3 });
test('diagnostic tifinagh', async ({ page }, info) => {
  test.setTimeout(120_000);
  const n = info.project.name.slice(0, 6), d = process.env.IMAGES;
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', 'zgh'); await db.setSetting('amazighScript', 'both'); });
  await page.goto('/');
  await page.locator('.home-grid .tile-talk').dispatchEvent('click');
  await page.locator('main .grid button.card').first().waitFor();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${d}/${n}-grille.png` });
  await page.locator('main .grid button.card').nth(0).click(); await page.waitForTimeout(600);
  const etat = await page.evaluate(async () => {
    const mesure = (el) => { const r = document.createRange(); const t = el.firstChild; const out = []; for (let i = 0; i < t.length; i += 1) { r.setStart(t, i); r.setEnd(t, i + 1); out.push(`${t.data[i]}${t.data.charCodeAt(i).toString(16)}=${r.getBoundingClientRect().width.toFixed(1)}`); } return out.join(' '); };
    const lignes = [];
    for (const s of ['main .grid .label-tif', '#strip-cards .label-tif']) { const el = document.querySelector(s); const c = el && getComputedStyle(el); lignes.push(`${s} : ${el ? `${el.textContent} | ${el.getBoundingClientRect().width.toFixed(1)} | ${c.fontSize} ${c.fontWeight} ${c.color} o=${c.opacity} ff=${c.fontFamily} | ${mesure(el)}` : 'absent'}`); }
    lignes.push('polices : ' + [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.status}`).join(' ; '));
    const boite = document.createElement('div'); boite.id = 'diag'; boite.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#fff;color:#000;padding:10px;font-size:22px;line-height:1.5;overflow:auto';
    const texte = 'ⵜⵔⴰⵎⴱⵓⵍⵉⵏ ⵓⵏⵓⵖⵏ';
    await document.fonts.load('400 22px "Noto Sans Tifinagh"', texte).catch((e) => lignes.push('charge : ' + e));
    for (const [nom, css] of [['app', 'font-family:var(--font-ui)'], ['Noto seule', 'font-family:"Noto Sans Tifinagh"'], ['Noto 600', 'font-family:"Noto Sans Tifinagh";font-weight:600'], ['Noto 800', 'font-family:"Noto Sans Tifinagh";font-weight:800'], ['app 600', 'font-family:var(--font-ui);font-weight:600'], ['app 800', 'font-family:var(--font-ui);font-weight:800'], ['Nunito puis Noto', 'font-family:"Nunito Sans","Noto Sans Tifinagh"'], ['Noto puis Nunito', 'font-family:"Noto Sans Tifinagh","Nunito Sans"'], ['sans-serif', 'font-family:sans-serif'], ['app sans espacement', 'font-family:var(--font-ui);letter-spacing:0;font-kerning:none;font-feature-settings:normal']]) {
      const p = document.createElement('div'); p.style.cssText = css; const b = document.createElement('span'); b.textContent = texte; p.append(nom + ' : ', b); boite.append(p); await new Promise((r) => setTimeout(r, 60)); lignes.push(`${nom} : ${b.getBoundingClientRect().width.toFixed(1)} | ${mesure(b)}`);
    }
    document.body.append(boite); await document.fonts.ready; await new Promise((r) => setTimeout(r, 500));
    [...boite.children].forEach((p) => { const b = p.querySelector('span'); lignes.push(`après : ${p.firstChild.data} ${b.getBoundingClientRect().width.toFixed(1)} | ${mesure(b)}`); });
    return lignes;
  });
  console.log(`DIAG ${n}\n` + etat.join('\n'));
  await page.screenshot({ path: `${d}/${n}-polices.png` });
});
