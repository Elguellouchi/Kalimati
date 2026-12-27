// Contrôle seulement (jamais à fusionner) : chaque bouton visible de Parler, dans chaque langue, sur trois écrans. Taille, doigt, texte coupé, puis un vrai toucher.
import { appendFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
const { CODE = 'apres', SORTIE = '/tmp/tout' } = process.env;
const ECRANS = [[402, 874, [62, 0, 34, 0]], [874, 402, [0, 62, 21, 62]], [820, 1180, [24, 0, 20, 0]]];
const LANGUES = [['français', 'fr'], ['darija arabe', 'dr', { darijaScript: 'arabe' }], ['darija latin', 'dr', { darijaScript: 'latin' }], ['arabe', 'ar'], ['shi', 'shi', { amazighScript: 'both' }], ['tzm', 'tzm', { amazighScript: 'both' }], ['rif', 'rif', { amazighScript: 'both' }],
  ['zgh', 'zgh', { amazighScript: 'both' }], ['zgh latin', 'zgh', { amazighScript: 'latin' }], ['zgh tifinagh', 'zgh', { amazighScript: 'tifinagh' }], ['anglais', 'en'], ['espagnol', 'es'], ['allemand', 'de'], ['italien', 'it'], ['portugais', 'pt'], ['néerlandais', 'nl'], ['turc', 'tr'], ['chinois', 'zh']];
function boutons() {
  const l = [];
  for (const el of document.querySelectorAll('.top button, #morph-slot button, .talk-cats button, .talk-cats > .coach-inline, .oups-ligne button, .talk-rail button, #spaces button')) {
    const s = getComputedStyle(el); const r = el.getBoundingClientRect(); if (s.display === 'none' || s.visibility === 'hidden' || r.width < 1 || r.height < 1) continue;
    const x = r.left + r.width / 2; const y = r.top + r.height / 2; if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) continue; // dans une ligne qui glisse
    const defile = el.closest('.talk-cats, .rail-cards, .talk-rail'); const z = defile?.getBoundingClientRect(); if (z && (r.left < z.left - 1 || r.right > z.right + 1)) continue;
    const t = document.elementFromPoint(x, y); const nom = `${el.id || el.className.toString().split(' ').slice(0, 2).join('.')} « ${el.textContent.replace(/\s+/g, ' ').trim().slice(0, 40)} »`;
    const fautes = [];
    if (Math.min(r.width, r.height) < 43.5) fautes.push(`petit ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (!t || !(el.contains(t) || t.contains(el))) fautes.push(`couvert par ${t?.id || t?.className}`);
    if (r.left < -1 || r.right > innerWidth + 1) fautes.push('dépasse');
    for (const n of el.querySelectorAll('*')) { if (![...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue; const c = document.createRange(); c.selectNodeContents(n); const b = c.getBoundingClientRect(); if (b.width && getComputedStyle(n).display !== 'none' && (b.left < r.left - 1 || b.right > r.right + 1)) fautes.push(`texte plus large que le bouton (${Math.round(b.width)} > ${Math.round(r.width)})`); }
    l.push({ nom, fautes });
  }
  return l;
}
for (const [w, h, m] of ECRANS) for (const [nom, lang, r = {}] of LANGUES) test(`${w}x${h} ${nom}`, async ({ page }, info) => {
  test.setTimeout(120_000); const erreurs = []; page.on('pageerror', (e) => erreurs.push(String(e).slice(0, 160)));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.setViewportSize({ width: w, height: h });
  const accueil = () => expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 });
  await page.goto('/'); await accueil();
  await page.evaluate(async (v) => { const db = await import(new URL('db.js', location.href).href); for (const [k, x] of Object.entries(v)) await db.setSetting(k, x); }, { lang, ...r });
  await page.goto('/'); await accueil();
  await page.evaluate((b) => ['top', 'right', 'bottom', 'left'].forEach((c, i) => document.documentElement.style.setProperty(`--safe-area-inset-${c}`, `${b[i]}px`)), m);
  const parler = async () => { await page.locator('.home-grid .tile-talk').dispatchEvent('click'); await expect(page.locator('main .grid button.card[data-card-id="c-base-je-veux"]')).toBeAttached(); };
  await parler(); await page.evaluate(() => document.fonts.ready);
  const vide = await page.evaluate(boutons);
  const barre = page.locator('#strip-cards button.card'); const veux = page.locator('main .grid button.card[data-card-id="c-base-je-veux"]').first();
  await veux.click(); await expect(barre).toHaveCount(1); const un = await page.evaluate(boutons);
  // Les vrais touchers.
  const faits = []; const essai = async (quoi, f) => { try { await f(); faits.push(quoi); } catch (e) { erreurs.push(`${quoi} : ${String(e.message).split('\n')[0].slice(0, 140)}`); } };
  await essai('dire ▶', async () => { await page.locator('#btn-play').click({ timeout: 4000 }); await page.waitForTimeout(500); });
  const coach = page.locator('.coach-sentence'); await essai('bouton 🔊', async () => { await coach.click({ timeout: 4000 }); await page.waitForTimeout(500); });
  const onglets = await page.locator('.talk-cats .talk-cat').count(); await essai(`${onglets} familles`, async () => { for (let i = 0; i < onglets; i += 1) { const cat = await page.locator('.talk-cats .talk-cat').nth(i).getAttribute('data-cat'); if (!cat) continue; await page.locator(`.talk-cat[data-cat="${cat}"]`).click({ timeout: 4000 }); await expect(page.locator(`.talk-cat[data-cat="${cat}"]`)).toHaveClass(/active/); } });
  await essai('un mot d’une autre famille', async () => { await page.locator('.talk-cat[data-cat="manger"]').click({ timeout: 4000 }); await page.locator('main .grid button.card[data-card-id="c-manger-pain"]').first().click({ timeout: 4000 }); await expect(barre).toHaveCount(2); });
  await essai('↩', async () => { await page.locator('#btn-back').click({ timeout: 4000 }); await expect(barre).toHaveCount(1); });
  await essai('✕ puis remettre', async () => { await page.locator('#btn-clear').click({ timeout: 4000 }); await expect(barre).toHaveCount(0); await page.locator('#btn-clear').click({ timeout: 4000 }); await expect(barre).toHaveCount(1); });
  await essai('Oups', async () => { const o = page.locator('.oups-ligne button, .talk-rail .rail-chip').filter({ visible: true }).last(); await o.click({ timeout: 4000 }); await expect(barre).toHaveCount(1); });
  for (const id of ['kid-pause', 'kid-aide', 'toilet']) await essai(id, async () => { await page.locator(`#${id}`).click({ timeout: 4000 }); await page.waitForTimeout(400); await page.goto('/'); await accueil(); await parler(); });
  await essai('menu', async () => { const n = await page.locator('#spaces .space-btn').count(); for (let i = n - 1; i >= 0; i -= 1) await page.locator('#spaces .space-btn').nth(i).click({ timeout: 4000 }); });
  appendFileSync(`${SORTIE}/boutons-${CODE}-${info.project.name.slice(0, 6)}-${w}x${h}.jsonl`, `${JSON.stringify({ code: CODE, moteur: info.project.name, ecran: `${w}x${h}`, langue: nom, vide, un, faits, erreurs })}\n`);
});
