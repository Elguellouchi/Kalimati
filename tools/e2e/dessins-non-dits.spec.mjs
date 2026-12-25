// Défaut trouvé par Aziz le 25/12/2026 sur son iPhone : « آه غلطت 🙈 » était dit par la voix du téléphone, qui décrivait le singe,
// alors que « آه غلطت » a son enregistrement. Ici, les vrais boutons de Parler sont touchés, dans chaque langue.
// Un faux téléphone note tout ce que sa voix reçoit ; les sons enregistrés sont notés quand l'application les demande.
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache, unlockParent } from './support.mjs';

const DESSIN = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u2190-\u21FF\u25A0-\u27BF\u2B00-\u2BFF\uFE0F\u20E3]/u;
// Le texte du bouton comme il est dit : sans ses dessins, et sans le « ¡ » du début, que Parler n'a jamais donné à la voix.
const commeDit = (t) => t.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').replace(/\s+/g, ' ').trim().replace(/^[^\p{L}\p{N}]+/u, '');

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
  await page.addInitScript(() => {
    window.recuParLaVoix = []; window.sonsDemandes = [];
    const demander = window.fetch; window.fetch = (adresse, ...reste) => { window.sonsDemandes.push(String(adresse?.url || adresse)); return demander.call(window, adresse, ...reste); };
    const jouer = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function play() { window.sonsDemandes.push(this.src); return jouer.call(this); };
    const faux = { speaking: false, pending: false, getVoices: () => [], resume() {}, cancel() {}, addEventListener() {}, removeEventListener() {},
      speak(u) { if (u.text.trim()) window.recuParLaVoix.push(u.text); setTimeout(() => u.onend?.(), 0); } };
    Object.defineProperty(window, 'speechSynthesis', { value: faux, configurable: true });
  });
});

async function ouvrirParler(page, lang, reglages = {}) {
  await page.evaluate(async ({ lang: code, reglages: autres }) => {
    const db = await import(new URL('db.js', location.href).href);
    await db.setSetting('lang', code);
    for (const [cle, valeur] of Object.entries(autres)) await db.setSetting(cle, valeur);
  }, { lang, reglages });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await expect(page.locator('.talk')).toBeVisible();
}

test('darija : « آه غلطت » joue le son validé, la voix du téléphone se tait', async ({ page }) => {
  await page.goto('/');
  for (const darijaScript of ['arabe', 'latin']) {
    await ouvrirParler(page, 'dr', { darijaScript });
    const bouton = page.locator('.rail-chip').filter({ visible: true, hasText: '🙈' });
    await expect(bouton).toHaveCount(1);
    await page.evaluate(() => { window.recuParLaVoix.length = 0; window.sonsDemandes.length = 0; });
    await bouton.click();
    await expect.poll(() => page.evaluate(() => window.sonsDemandes.filter((x) => x.includes('/voix/dr/')).map((x) => /([^/]+)\.mp3/.exec(x)[1])), { timeout: 15_000 }).toContain('dit-cc9e1702');
    await page.waitForTimeout(1_200);
    expect(await page.evaluate(() => window.recuParLaVoix), darijaScript).toEqual([]);
  }
  // Le même texte avec son dessin, comme il était écrit avant : le son est trouvé quand même.
  await page.evaluate(async () => { const S = await import(new URL('speech.js', location.href).href); await S.speak('آه غلطت 🙈', { lang: 'dr' }); });
  expect(await page.evaluate(() => window.recuParLaVoix)).toEqual([]);
});

// Vu sur la capture d'Aziz : « 🙈 آه غلطت 🙈 ». Tous les boutons de Parler sont lus à l'écran : enfant, « Options adultes », lieux, phrase commencée, mode adulte.
test('Parler dans les 15 langues : aucun bouton ne montre deux fois le même dessin', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  let lus = 0; const doubles = [];
  const relever = async (lang, vue) => {
    const textes = await page.evaluate(() => {
      const plier = document.querySelector('.talk-adult'); if (plier) plier.open = true;
      return [...document.querySelectorAll('.talk button, .talk summary, .top button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()).filter(Boolean);
    });
    lus += textes.length;
    for (const t of textes) { const d = [...t.matchAll(/\p{Extended_Pictographic}/gu)].map((m) => m[0]); if (new Set(d).size < d.length) doubles.push(`${lang}, ${vue} : ${t}`); }
  };
  for (const lang of ['fr', 'dr', 'ar', 'en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh', 'shi', 'tzm', 'rif', 'zgh']) {
    for (const darijaScript of lang === 'dr' ? ['arabe', 'latin'] : ['arabe']) {
      await ouvrirParler(page, lang, { darijaScript });
      await relever(lang, 'enfant');
      await page.locator('main .grid button.card').filter({ visible: true }).first().click();
      await relever(lang, 'phrase commencée');
      await page.locator('.talk-cat.place-tab').click();
      await expect(page.locator('.place-tile').first()).toBeVisible();
      await relever(lang, 'lieux');
    }
  }
  for (const lang of ['fr', 'dr']) {
    await ouvrirParler(page, lang, { darijaScript: 'arabe' }); await unlockParent(page); await relever(lang, 'mode adulte');
    await page.locator('.explore-toggle').click(); await relever(lang, 'mode adulte, « Explorer » allumé');
  }
  console.log(`${lus} boutons lus, ${doubles.length} avec un dessin en double${doubles.length ? ` : ${[...new Set(doubles)].join(' | ')}` : ''}`);
  expect(doubles).toEqual([]);
});

test('Parler dans les 15 langues : chaque mot rapide et chaque question sont dits sans leur dessin', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  let touches = 0; let avecDessin = 0;
  for (const lang of ['fr', 'dr', 'ar', 'en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh', 'shi', 'tzm', 'rif', 'zgh']) {
    await ouvrirParler(page, lang, { darijaScript: 'arabe' });
    // Sur un grand écran, les quatre questions sont dans « Options adultes », qui se referme après chaque question : on le rouvre à chaque fois.
    const boutons = [];
    for (const sorte of ['.ask-pill', '.rail-chip']) {
      await page.evaluate(() => { document.querySelector('.talk-adult').open = true; });
      const nombre = await page.locator(sorte).count();
      for (let i = 0; i < nombre; i += 1) if (await page.locator(sorte).nth(i).isVisible()) boutons.push(page.locator(sorte).nth(i));
    }
    expect(boutons.length, lang).toBeGreaterThan(0);
    for (const bouton of boutons) {
      const ecrit = await bouton.textContent();
      await expect(async () => {
        await page.evaluate(() => { document.querySelector('.talk-adult').open = true; window.recuParLaVoix.length = 0; });
        await bouton.click({ timeout: 1_500 });
      }).toPass({ timeout: 15_000 });
      const recu = () => page.evaluate(() => [...window.recuParLaVoix]);
      // En français, quatre questions ne sont pas écrites et dites avec les mêmes mots ; en darija, un son enregistré peut dire tout ou un morceau.
      if (['fr', 'dr'].includes(lang)) await page.waitForTimeout(700); else await expect.poll(async () => (await recu()).join(' '), { message: lang }).toBe(commeDit(ecrit));
      for (const texte of await recu()) expect(texte, `${lang} « ${ecrit} »`).not.toMatch(DESSIN);
      touches += 1; if (DESSIN.test(ecrit.replace(/^\S+\s/, ''))) avecDessin += 1;
    }
  }
  console.log(`${touches} boutons touchés, ${avecDessin} dont le texte porte un dessin : aucun dessin lu`);
});
