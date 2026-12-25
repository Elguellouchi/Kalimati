// Mesure seulement (branche de contrôle, jamais à fusionner) : demandes au site dans un vrai navigateur, avant et après.
import { test } from '@playwright/test';
import { ancienneVersion, ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';
const AVANT = 'e14fbbb';
let A; let B; let C;
test.setTimeout(600_000);
test.beforeAll(async ({}, info) => {
  info.setTimeout(180_000);
  A = publier('a', { source: ancienneVersion(AVANT, `/tmp/v-${AVANT}`) });
  B = publier('b');
  // Le même changement que de la 11.11 à la 11.12 : le numéro, et une feuille de style.
  C = versionSuivante(B, 'c', '99.1', (lire, ecrire) => ecrire('css/lot-i-coque.css', `${lire('css/lot-i-coque.css')}\n/* changé */`));
});
const parcours = (titre, options, etapes) => test(titre, async ({ browser, contextOptions }, info) => {
  const site = await ouvrirSite(A);
  const ctx = await browser.newContext({ ...contextOptions, ...options, baseURL: site.url });
  for (const [quoi, dossier, calme] of etapes()) {
    site.dossier = dossier; site.zero();
    const page = await ctx.newPage(); const t = Date.now();
    page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); });
    await page.goto(site.url); await page.locator('.home-grid .tile-talk').waitFor({ timeout: 60000 }); const vu = Date.now() - t;
    const c = await site.compte({ calme, max: 240000 });
    console.log(`MESURE ${info.project.name} | ${titre} | ${quoi} | ${c.total} demandes | accueil en ${vu} ms | ${JSON.stringify(c)}`);
    if (c.total < 130) console.log('   ', site.demandes.map((d) => d.chemin + d.recherche).join(' ').slice(0, 2500));
    console.log('   ', JSON.stringify(await page.evaluate(async () => ({ v: document.querySelector('meta[name=kalimati-version]')?.content, copies: globalThis.caches ? await Promise.all((await caches.keys()).map(async (k) => [k, (await (await caches.open(k)).keys()).length])) : null, place: (await navigator.storage?.estimate?.())?.usage }))));
    await page.close();
  }
  await ctx.close(); await site.fermer();
});
parcours('appareil neuf en 11.13', {}, () => [['première ouverture', B, 8000], ['réouverture', B, 5000], ['réouverture', B, 5000], ['mise à jour, 1re', C, 8000], ['mise à jour, 2e', C, 8000], ['mise à jour, 3e', C, 5000]]);
parcours('famille en 11.12', {}, () => [['première ouverture en 11.12', A, 8000], ['réouverture en 11.12', A, 5000], ['passage à la 11.13, 1re', B, 8000], ['2e', B, 8000], ['3e', B, 5000], ['4e', B, 5000]]);
parcours('sans service worker, 11.12', { serviceWorkers: 'block' }, () => [['1re', A, 5000], ['2e', A, 5000], ['3e', A, 5000]]);
parcours('sans service worker, 11.13', { serviceWorkers: 'block' }, () => [['1re', B, 5000], ['2e', B, 5000], ['3e', B, 5000]]);
