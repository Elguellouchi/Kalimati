// Mesure seulement (jamais à fusionner) : le site tel qu'il serait publié. Première ouverture puis rechargement immédiat ; puis application installée, rechargée plusieurs fois.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { ancienneVersion, ouvrirSite, publier } from './site-compteur.mjs';
let dossier;
test.beforeAll(({}, info) => { info.setTimeout(180_000); dossier = process.env.VERSION === '11.12' ? publier(`p-${process.pid}`, { source: ancienneVersion('e14fbbb', `/tmp/v-e14fbbb-${process.pid}`) }) : publier(`p-${process.pid}`); });
test.afterAll(() => { fs.rmSync(dossier, { recursive: true, force: true }); });
test('publie', async ({ browser, contextOptions }, info) => {
  test.setTimeout(600_000); const FOIS = 15; const temps = { immediat: [], installe: [] }; let rates = 0;
  const attendre = async (page, sorte, n, erreurs) => {
    const t = Date.now(); const vu = await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 9000 }).then(() => true, () => false); temps[sorte].push(Date.now() - t);
    if (vu) return; rates += 1;
    const etat = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return JSON.stringify({ scripts: [...document.scripts].map((s) => s.getAttribute('src')), pret: document.readyState, tenue: navigator.serviceWorker.controller?.state, installe: r?.installing?.state, actif: r?.active?.state, texte: document.body.innerText.slice(-120) }); }).catch(String);
    const tard = await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 }).then(() => true, () => false);
    console.log(`PUBLIE raté ${sorte} ${info.repeatEachIndex}.${n} ${etat} | ${erreurs.slice(0, 4).join(' ; ')} | ensuite : ${tard ? 'arrivée' : 'jamais'}`);
  };
  for (let n = 0; n < FOIS; n += 1) {
    const site = await ouvrirSite(dossier); const contexte = await browser.newContext({ ...contextOptions, baseURL: site.url }); const page = await contexte.newPage(); const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(String(e).slice(0, 120)));
    await page.goto('/'); await page.reload(); await attendre(page, 'immediat', n, erreurs);
    for (let i = 0; i < 4; i += 1) { await page.reload(); if (i % 2) await attendre(page, 'installe', `${n}/${i}`, erreurs); } // un rechargement sur deux part aussitôt, sans attendre l'accueil
    await contexte.close(); await site.fermer();
  }
  const m = (l) => { const s = [...l].sort((a, b) => a - b); return `médiane ${s[s.length >> 1]} ms, max ${s.at(-1)} ms`; };
  console.log(`PUBLIE bilan ${process.env.VERSION} : ${rates} ratés sur ${FOIS * 3} | immédiat ${m(temps.immediat)} | installée ${m(temps.installe)}`); expect(rates).toBe(0);
});
