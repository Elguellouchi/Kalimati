// mesure-ouverture.spec.mjs — mesure, jamais fusionnée : « première visite rechargée aussitôt », type iPhone, la 11.15 et le lot 1 tour à tour, sur la même machine.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from '@playwright/test';
import { HOME_TILE_TALK } from './support.mjs';
import { ancienneVersion, ouvrirSite, publier } from './site-compteur.mjs';

test.describe.configure({ mode: 'parallel' });
let dossiers;
test.beforeAll(async ({}, info) => { info.setTimeout(240_000);
  const n = `${process.pid}`; dossiers = { 'lot 1': publier(`mesure-${n}`), '11.15': publier(`mesure15-${n}`, { source: ancienneVersion('c0d46db', path.join(os.tmpdir(), `kalimati-1115-${n}`)) }) };
});
for (const lot of [1, 2]) test(`mesure ${lot}`, async ({ playwright, browserName, contextOptions }) => {
  test.setTimeout(1_500_000); const temps = { 'lot 1': [], '11.15': [] };
  for (let i = 0; i < 24; i += 1) for (const nom of (i % 2 ? ['lot 1', '11.15'] : ['11.15', 'lot 1'])) {
    const site = await ouvrirSite(dossiers[nom]); const memoire = fs.mkdtempSync(path.join(os.tmpdir(), 'kalimati-memoire-'));
    const contexte = await playwright[browserName].launchPersistentContext(memoire, { ...contextOptions, baseURL: site.url });
    const page = await contexte.newPage(); const dit = []; page.on('console', (m) => dit.push(m.text().slice(0, 160))); page.on('pageerror', (e) => dit.push(`ERREUR ${String(e).slice(0, 200)}`));
    await page.goto(site.url); const depart = Date.now(); await page.reload(); const charge = Date.now() - depart; const nb = site.demandes.length;
    let ms = -1; const accueil = page.locator(HOME_TILE_TALK);
    await accueil.waitFor({ state: 'visible', timeout: 5_000 }).then(() => { ms = Date.now() - depart; }, () => {});
    if (ms < 0) {
      const etat = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); const c = {}; for (const k of await caches.keys()) c[k] = (await (await caches.open(k)).keys()).length; return { tenue: Boolean(navigator.serviceWorker.controller), i: r?.installing?.state, a: r?.active?.state, c, vu: document.body.innerText.slice(0, 160), prets: performance.getEntriesByType('resource').length, attente: performance.getEntriesByType('resource').filter((e) => !e.responseEnd).map((e) => e.name.split('/').pop()).slice(0, 6) }; }).catch(String);
      console.log(`LENT ${nom} n° ${i} : chargé ${charge} ms, ${nb} puis ${site.demandes.length} demandes, dernière il y a ${Date.now() - site.demandes.at(-1).quand} ms (${site.demandes.at(-1).chemin})`, JSON.stringify(etat), dit.slice(-4).join(' | '));
      await accueil.waitFor({ state: 'visible', timeout: 60_000 }).then(() => { ms = Date.now() - depart; }, () => { ms = 99_999; });
    }
    temps[nom].push(ms); await contexte.close(); await site.fermer(); fs.rmSync(memoire, { recursive: true, force: true });
  }
  for (const [nom, t] of Object.entries(temps)) { const r = [...t].sort((a, b) => a - b); console.log(`MESURE ${nom} : milieu ${r[r.length >> 1]} ms, max ${r.at(-1)} ms, plus de 5 s : ${r.filter((x) => x > 5000).length} sur ${r.length} ; ${t.join(' ')}`); }
});
