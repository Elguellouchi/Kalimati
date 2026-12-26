// Contrôle (jamais à fusionner) : de vrais navigateurs sur l'adresse provisoire de Cloudflare. Aucune demande ne part au serveur des familles.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, visibleCards } from './support.mjs';
import { publierCloudflare } from './site-qui-demenage.mjs';
const BASE = fs.readFileSync(new URL('./zz-adresse.txt', import.meta.url), 'utf8').trim();
test.setTimeout(400_000);
// Une seule réponse de Vercel, et l'essai est rouge. Rien ne part vers un autre site que le nôtre : les demandes refusées sont comptées.
const surveiller = async (contexte, vus) => { const { host } = new URL(BASE); await contexte.route((u) => u.host !== host && /^https?:$/.test(u.protocol), (route) => { vus.ailleurs.add(new URL(route.request().url()).host); return route.abort(); });
  contexte.on('response', (r) => { if (new URL(r.url()).host !== host) return; const e = r.headers(); if (Object.keys(e).some((k) => /vercel/.test(k))) vus.vercel += 1; else if (e.server === 'cloudflare') vus.cloudflare += 1; }); };
const conclure = (vus, dire) => { dire(`réponses vues par la page : ${vus.cloudflare} de Cloudflare, ${vus.vercel} de Vercel ; autres sites demandés, tous refusés par l'essai : ${[...vus.ailleurs].join(', ') || 'aucun'}`); expect(vus.vercel).toBe(0); expect(vus.cloudflare).toBeGreaterThan(0); };
test('adresse provisoire : première ouverture, réouverture, sans internet', async ({ playwright, browserName, contextOptions }, info) => {
  const dossier = publierCloudflare(`ligne-${process.pid}`); const numero = /APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(dossier, 'modules/version.js'), 'utf8'))[1];
  const memoire = fs.mkdtempSync(path.join(os.tmpdir(), 'ligne-')); const contexte = await playwright[browserName].launchPersistentContext(memoire, { ...contextOptions });
  const vus = { cloudflare: 0, vercel: 0, ailleurs: new Set() }; await surveiller(contexte, vus); const dire = (...a) => console.log('LIGNE', info.project.name, '|', ...a);
  const ouvrir = async (chemin) => { const t = Date.now(); const page = await contexte.newPage(); await page.goto(BASE + chemin); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 90_000 }); return [page, Date.now() - t]; };
  let [page, ms] = await ouvrir('/'); dire(`première ouverture : accueil en ${ms} ms`);
  const garde = () => page.evaluate(async () => { let n = 0; for (const nom of await caches.keys()) if (/^kalimati-(v\d|medias)/.test(nom)) n += (await (await caches.open(nom)).keys()).length; return n; }).catch(() => 0);
  const t = Date.now(); await expect.poll(garde, { timeout: 300_000, intervals: [2000] }).toBeGreaterThan(4400); let vu = 0; while (vu !== await garde()) { vu = await garde(); await page.waitForTimeout(4000); } dire(`${vu} fichiers gardés, ${Math.round((Date.now() - t) / 1000)} s`);
  const gardes = await page.evaluate(async () => { const sortie = []; for (const nom of (await caches.keys()).filter((n) => /^kalimati-(v\d|medias)/.test(n))) { const a = await caches.open(nom); for (const cle of await a.keys()) { const r = await a.match(cle); const { pathname } = new URL(cle.url); if (/^\/paquets\/[a-z]+$/.test(pathname)) continue; sortie.push([decodeURIComponent(pathname).slice(1), r.status, r.redirected, Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer())), (o) => o.toString(16).padStart(2, '0')).join('')]); } } return sortie; });
  const faux = gardes.filter(([nom, code, renvoyee, e]) => code !== 200 || renvoyee || e !== createHash('sha256').update(fs.readFileSync(path.join(dossier, nom || 'index.html'))).digest('hex')); dire(`${gardes.length} fichiers relus, ${faux.length} différent(s) de ceux du dépôt`); expect(faux.slice(0, 5)).toEqual([]);
  await page.close(); [page, ms] = await ouvrir('/'); dire(`réouverture : ${ms} ms`); await page.waitForTimeout(3000); await page.close(); conclure(vus, dire);
  await contexte.setOffline(true);
  for (const chemin of ['/', '/index.html']) { [page, ms] = await ouvrir(chemin); expect(await page.evaluate(() => document.querySelector('meta[name="kalimati-version"]').content)).toBe(numero); await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await expect(visibleCards(page).first()).toBeVisible({ timeout: 15_000 });
    const son = await page.evaluate(async () => { const { APP_VERSION } = await import('/modules/version.js'); const { h } = await (await fetch(`voix/index.json?v=${APP_VERSION}`)).json(); const [id, e] = Object.entries(h)[0]; const r = await fetch(`voix/dr/${id}.mp3?h=${e}`, { headers: { Range: 'bytes=10-19' } }); const u = `voix/dr/${id}.mp3?h=${e}`; const duree = await new Promise((ok) => { const s = new Audio(u); s.onloadedmetadata = () => ok(s.duration); s.onerror = () => ok(`erreur ${s.error?.code}`); s.load(); setTimeout(() => ok('rien'), 15000); }); return [r.status, (await r.arrayBuffer()).byteLength, duree]; }); expect(son.slice(0, 2)).toEqual([206, 10]); dire(`sans internet ${chemin} : ouverte en ${ms} ms, cartes là, son par morceaux ${son[0]}, durée lue par le lecteur : ${son[2]} s`); expect(Number(son[2])).toBeGreaterThan(0.1); await page.close(); }
  await contexte.close(); fs.rmSync(memoire, { recursive: true, force: true }); fs.rmSync(dossier, { recursive: true, force: true });
});
// Comme dans le navigateur d'Instagram : aucune copie possible sur le téléphone. Tout vient de Cloudflare, sons compris.
test('adresse provisoire, sans copie sur le téléphone : les sons se lisent directement depuis Cloudflare', async ({ browser, contextOptions, browserName }, info) => {
  const contexte = await browser.newContext({ ...contextOptions, serviceWorkers: 'block' }); const vus = { cloudflare: 0, vercel: 0, ailleurs: new Set() }; await surveiller(contexte, vus);
  const page = await contexte.newPage(); await page.goto(BASE); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 90_000 });
  const lus = await page.evaluate(async () => { const { h } = await (await fetch('voix/index.json?v=v11.12')).json(); const sortie = { tenue: Boolean(navigator.serviceWorker?.controller) };
    for (const id of Object.keys(h).filter((_, i) => i % 600 === 3)) { const u = `voix/dr/${id}.mp3?h=${h[id]}`;
      const lecteur = await new Promise((ok) => { const s = new Audio(u); s.onloadedmetadata = () => ok(Math.round(s.duration * 100) / 100); s.onerror = () => ok(`erreur ${s.error?.code}`); s.load(); setTimeout(() => ok('rien'), 15000); });
      const decode = await fetch(u).then((r) => r.arrayBuffer()).then((o) => new (window.AudioContext || window.webkitAudioContext)().decodeAudioData(o)).then((b) => Math.round(b.duration * 100) / 100, (e) => String(e)); sortie[id] = [lecteur, decode]; } return sortie; });
  console.log('LIGNE', info.project.name, '| sans copie, sons [lecteur, décodé] :', JSON.stringify(lus));
  for (const [id, paire] of Object.entries(lus)) if (Array.isArray(paire)) for (const d of paire) expect(Number(d), `${browserName} ${id}`).toBeGreaterThan(0.1);
  conclure(vus, (...a) => console.log('LIGNE', info.project.name, '| sans copie |', ...a)); await contexte.close();
});
