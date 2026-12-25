// Mesure seulement (jamais à fusionner) : première visite, rechargée aussitôt, type iPhone. Que se passe-t-il ?
import { expect, test, webkit } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';
let dossier;
const tracer = (lire, ecrire) => {
  const mettre = (rel, avant, apres) => { const t = String(lire(rel)); if (!t.includes(avant)) throw new Error(`trace impossible ${rel} ${avant}`); ecrire(rel, t.replace(avant, () => apres)); };
  mettre('sw.js', "self.addEventListener('install', (event) => {", `const zzId = Math.random().toString(36).slice(2, 6); const zz = (q) => { fetch('zz-note?' + encodeURIComponent('SW ' + zzId + ' ' + q)).catch(() => {}); };
self.addEventListener('activate', () => zz('activate'));
self.addEventListener('message', (e) => zz('message ' + e.data?.type));
self.addEventListener('install', (event) => {
  zz('install');`);
  mettre('sw.js', "async function installerLeger() {\n", "const zzCombien = async (q) => { const r = []; for (const n of await caches.keys()) r.push(n + '=' + (await (await caches.open(n)).keys()).length); zz(q + ' ' + r.join(' ')); };\nasync function installerLeger() {\n  await zzCombien('au début');\n");
  mettre('sw.js', "    await rangerLeCode(liste);\n", "    await rangerLeCode(liste); await zzCombien('code rangé');\n");
  mettre('sw.js', "const ranger = (armoire, cle, reponse) => armoire.put(cle, reponse).catch(() => {", "let zzRefus = 0; const ranger = (armoire, cle, reponse) => armoire.put(cle, reponse).catch((e) => { if ((zzRefus += 1) < 4) zz('REFUS ' + cle.split('/').pop() + ' ' + e);");
  mettre('sw.js', "    throw erreur;\n  } finally { peutLiberer", "    await zzCombien('à la fin'); zz('INSTALL RATÉE ' + erreur + ' rates=' + rates); throw erreur;\n  } finally { peutLiberer");
  mettre('sw.js', "rates += 1; if (!patient", "rates += 1; zz('raté ' + erreur + ' ' + rates); if (!patient");
  mettre('sw.js', "remplissage = remplissage || faireRemplir().catch(() => {})", "if (!remplissage) zz('remplir commence'); remplissage = remplissage || faireRemplir().catch((e) => zz('remplir erreur ' + e)).then((x) => zz('remplir fini'))");
  if (process.env.COUPE === 'code') mettre('sw.js', "    await finirLaCopie();\n    copieLue = null;\n    await medias", "    if (!(await caches.has('zz-une-fois'))) { await caches.open('zz-une-fois'); throw new Error('ratée exprès'); }\n    await finirLaCopie();\n    copieLue = null;\n    await medias");
  mettre('modules/demarrage.js', '(() => {', `const zzP = (q) => { fetch('zz-note?' + encodeURIComponent('PAGE ' + Math.round(performance.now()) + ' ms ' + q)).catch(() => {}); };
navigator.serviceWorker?.addEventListener('controllerchange', () => zzP('controllerchange'));
[0, 500, 1500, 3000, 6000, 9000].forEach((ms) => setTimeout(async () => { const r = await navigator.serviceWorker.getRegistration(); zzP('à ' + ms + ' : tenue=' + (navigator.serviceWorker.controller?.state) + ' installe=' + (r?.installing?.state) + ' attend=' + (r?.waiting?.state) + ' actif=' + (r?.active?.state) + ' ouverte=' + document.documentElement.dataset.kalimatiStarted); }, ms));
navigator.serviceWorker.getRegistration().then(async (deja) => { zzP('en arrivant : installe=' + deja?.installing?.state + ' actif=' + deja?.active?.state); if (!deja?.installing) return;
  const t = performance.now(); let dit = false; const c = new MessageChannel(); c.port1.onmessage = () => { dit = true; zzP('REPONSE de celui qui installe, après ' + Math.round(performance.now() - t)); }; deja.installing.postMessage({ type: 'VERSION' }, [c.port2]);
  setTimeout(() => { if (dit) return; zzP('MUET, je le retire'); const t2 = performance.now(); deja.unregister().then((oui) => { zzP('retiré ' + oui + ' après ' + Math.round(performance.now() - t2)); navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none', scope: './' }).then((r) => zzP('réinscrit : installe=' + r.installing?.state)); }); }, 1500); });
(() => {`);
};
test.beforeAll(({}, info) => { info.setTimeout(180_000); const p = process.pid; dossier = versionSuivante(publier(`c0-${p}`), `c1-${p}`, '98.0', tracer); });
test('recharge', async ({ browser, contextOptions }, info) => {
  test.setTimeout(150_000); const site = await ouvrirSite(dossier); const garde = process.env.MODE === 'persistant' ? fs.mkdtempSync(path.join(os.tmpdir(), 'zz-')) : ''; const jalons = []; const jalon = (q) => jalons.push([Date.now(), `*** ${q}`]);
  const contexte = garde ? await webkit.launchPersistentContext(garde, { ...contextOptions, baseURL: site.url }) : await browser.newContext({ ...contextOptions, baseURL: site.url }); const page = await contexte.newPage();
  jalon('première page'); await page.goto('/'); jalon('rechargement'); await page.reload(); jalon('rechargée'); const t = Date.now();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 25_000 }).catch(() => jalon('JAMAIS')); const duree = Date.now() - t; jalon(`accueil après ${duree} ms`); await page.waitForTimeout(1500);
  jalon('deuxième rechargement'); await page.reload(); const t3 = Date.now(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 25_000 }).catch(() => jalon('JAMAIS')); jalon(`accueil après ${Date.now() - t3} ms`); const encore = Date.now() - t3; await page.waitForTimeout(12_000);
  jalon('troisième rechargement'); await page.reload(); const t4 = Date.now(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 25_000 }).catch(() => jalon('JAMAIS')); const tard = Date.now() - t4; jalon(`accueil après ${tard} ms`); await page.waitForTimeout(1500);
  const t0 = jalons[0][0]; const lignes = [...jalons, ...site.demandes.filter((d) => d.chemin === 'zz-note' || /sw\.js|paquets\/(liste|code)|^app\.js|index\.html/.test(d.chemin)).map((d) => [d.quand, d.chemin === 'zz-note' ? decodeURIComponent(d.recherche.slice(1)) : `(site) ${d.chemin} ${d.code}`])].sort((a, b) => a[0] - b[0]);
  console.log(`RECHARGE ${process.env.MODE} ${info.repeatEachIndex} : ${duree} ms, puis ${encore}, puis ${tard}`); if (info.repeatEachIndex < 3) console.log(lignes.slice(0, 120).map(([q, l]) => `TRACE ${q - t0} ${l}`).join('\n'));
  await contexte.close(); await site.fermer();
});
