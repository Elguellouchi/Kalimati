// Contrôle (jamais à fusionner) : que se passe-t-il chez Cloudflare SANS les réglages _redirects et 404.html ? Rien n'est exigé, tout est écrit.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { test } from '@playwright/test';
import { HOME_TILE_TALK } from './support.mjs';
import { arrete, cloudflare, muet, ouvrirAdresse, publierCloudflare } from './site-qui-demenage.mjs';
test.setTimeout(300_000);
for (const [quoi, retirer] of [['réglages complets', []], ['sans _redirects', ['_redirects']], ['sans 404.html', ['404.html']]]) {
  test(quoi, async ({ playwright, browserName, contextOptions }) => {
    const dossier = publierCloudflare(`piege-${process.pid}`); for (const nom of retirer) fs.rmSync(path.join(dossier, nom));
    const site = await ouvrirAdresse(cloudflare(dossier)); const memoire = fs.mkdtempSync(path.join(os.tmpdir(), 'piege-'));
    const contexte = await playwright[browserName].launchPersistentContext(memoire, { ...contextOptions });
    const dire = (...a) => console.log(`PIEGE | ${quoi} | ${browserName} |`, ...a);
    try {
      let page = await contexte.newPage(); await page.goto(site.url); await page.locator(HOME_TILE_TALK).waitFor({ timeout: 60_000 }); await site.repos(4000);
      dire('son absent du site :', JSON.stringify(await page.evaluate(async () => { const r = await fetch('voix/dr/absent.mp3?h=00000000'); await new Promise((f) => { setTimeout(f, 1500); }); const g = await caches.match('voix/dr/absent.mp3?h=00000000'); return { code: r.status, type: r.headers.get('content-type'), garde: g ? g.headers.get('content-type') : 'non' }; })));
      dire('copie de index.html :', JSON.stringify(await page.evaluate(async () => { const r = await caches.match('./index.html'); return r ? { renvoyee: r.redirected, code: r.status } : 'absente'; })));
      await page.close();
      for (const [etat, hebergeur] of [['en ligne', site.hebergeur], ['site arrêté (503)', arrete], ['sans internet', muet]]) for (const chemin of ['/', '/index.html', '/nimporte']) {
        site.hebergeur = hebergeur; page = await contexte.newPage();
        const ouverte = await page.goto(`${site.url}${chemin}`).then((r) => `code ${r?.status()}`, (e) => `REFUSÉE ${String(e.message).split('\n')[0].slice(0, 110)}`);
        const accueil = await page.locator(HOME_TILE_TALK).waitFor({ timeout: 12_000 }).then(() => 'accueil', () => 'PAS D’ACCUEIL');
        dire(etat, chemin, '→', ouverte, accueil); await page.close();
      }
    } finally { await contexte.close(); await site.fermer(); fs.rmSync(memoire, { recursive: true, force: true }); fs.rmSync(dossier, { recursive: true, force: true }); }
  });
}
