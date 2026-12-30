// Contrôle (jamais à fusionner) : un appareil installé en 11.12 depuis app.kalimati.ma, AVANT la publication, puis rouvert APRÈS. Dossier inventé, gardé dans ce navigateur d'essai seulement.
// PHASE=avant : installer, remplir. PHASE=apres : rouvrir, comparer. Entre les deux, zz-attendre.mjs attend la publication. Aucune demande ne sort de notre adresse.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, visibleCards } from './support.mjs';
import { publierCloudflare } from './site-qui-demenage.mjs';
import { BASE } from './zz-adresse.mjs'; const { host } = new URL(BASE);
const PROFIL = process.env.ZZ_PROFIL || '/tmp/zz-profil'; const NEUVE = process.env.ZZ_NEUVE || 'v11.18'; const ANCIENNE = process.env.ZZ_ANCIENNE || 'v11.15'; test.setTimeout(900_000);
let contexte; let vus; let dire;
const lancer = async (playwright, browserName, options) => { contexte = await playwright[browserName].launchPersistentContext(PROFIL, { ...options, ...(process.env.ZZ_CARTE ? { ignoreHTTPSErrors: true, args: ['--host-resolver-rules=MAP app.kalimati.ma 127.0.0.1:8443', '--ignore-certificate-errors'] } : {}) });
  await contexte.route((u) => u.host !== host && /^https?:$/.test(u.protocol), (route) => { vus.ailleurs.add(new URL(route.request().url()).host); return route.abort(); });
  contexte.on('response', (r) => { if (new URL(r.url()).host !== host) return; const e = r.headers(); if (Object.keys(e).some((k) => /vercel/.test(k))) vus.vercel += 1; else if (e.server === 'cloudflare') vus.cloudflare += 1; }); };
const ouvrir = async (chemin = '/') => { const t = Date.now(); const page = await contexte.newPage(); await page.goto(BASE + chemin); const err = []; page.on('pageerror', (e) => err.push(e.message.slice(0, 160))); await page.locator(HOME_TILE_TALK).waitFor({ timeout: 90_000 }).catch(async (e) => { dire(`PAS D’ACCUEIL : page ${await version(page).catch(() => '?')}, armoires ${JSON.stringify(await armoires(page))}, « Réessayer » ${await page.locator('#boot-help').isVisible()}, erreurs ${err.join(' ; ')}, texte ${(await page.locator('body').innerText().catch(() => '')).slice(0, 200)}`); throw e; }); return [page, Date.now() - t]; };
const version = (page) => page.evaluate(() => document.querySelector('meta[name="kalimati-version"]').content);
const DOSSIER = { carte: 'Carte de la famille', photo: 'photo inventée, 1', voix: 'voix inventée, 1', essai: 'plus', teinte: '4' };
const base = (page, remplir = false) => page.evaluate(async (r) => { const db = await import('/db.js');
  if (r) { const [m] = await db.getAllCards(); await db.putCard({ ...m, id: 'zz-famille', fr: 'Carte de la famille', photo: new Blob(['photo inventée, 1'], { type: 'image/png' }), audios: { fr: new Blob(['voix inventée, 1'], { type: 'audio/webm' }) }, hidden: false }); await db.addTrial({ id: 'zz-essai', goalId: 'B.1', result: 'plus', prompt: null, item: 'x', ts: 1766700000000, day: '2025-12-25', week: '2025-W52', meta: {} }); await db.setSetting('emojiSkinTone', '4'); }
  const essais = await (db.getAllTrials || db.getTrials)(); const famille = (await db.getAllCards()).find((c) => c.id === 'zz-famille'); return { carte: famille?.fr, photo: await famille?.photo?.text?.(), voix: await famille?.audios?.fr?.text?.(), essai: essais.find((e) => e.id === 'zz-essai')?.result, teinte: await db.getSetting('emojiSkinTone') }; }, remplir);
const armoires = (page) => page.evaluate(async () => { const s = {}; for (const nom of await caches.keys()) s[nom] = (await (await caches.open(nom)).keys()).length; return s; }).catch(() => ({}));
const calme = async (page) => { let avant = ''; let stable = 0; while (stable < 4) { const la = JSON.stringify(await armoires(page)); stable = la === avant ? stable + 1 : 0; avant = la; await page.waitForTimeout(2000); } return avant; };
const relire = async (page, dossier) => { const gardes = await page.evaluate(async () => { const sortie = []; for (const nom of (await caches.keys()).filter((n) => /^kalimati-(v\d|medias)/.test(n))) { const a = await caches.open(nom); for (const cle of await a.keys()) { const { pathname } = new URL(cle.url); if (/^\/paquets\/[a-z]+$/.test(pathname)) continue; const r = await a.match(cle); sortie.push([decodeURIComponent(pathname).slice(1), r.status, r.redirected, Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer())), (o) => o.toString(16).padStart(2, '0')).join('')]); } } return sortie; });
  const faux = gardes.filter(([nom, code, renvoyee, e]) => code !== 200 || renvoyee || !fs.existsSync(path.join(dossier, nom || 'index.html')) || e !== createHash('sha256').update(fs.readFileSync(path.join(dossier, nom || 'index.html'))).digest('hex')); return [gardes.length, faux]; };
test.beforeEach(({}, info) => { vus = { cloudflare: 0, vercel: 0, ailleurs: new Set() }; dire = (...a) => console.log('LIGNE', info.project.name, '|', ...a); });
test.afterEach(async () => { await contexte?.close(); });

test('avant la publication : installer la 11.15 et remplir un dossier', async ({ playwright, browserName, contextOptions }) => {
  test.skip(process.env.PHASE !== 'avant'); await lancer(playwright, browserName, contextOptions);
  const [page, ms] = await ouvrir(); expect(await version(page)).toBe(ANCIENNE); await expect.poll(async () => Object.values(await armoires(page)).reduce((a, b) => a + b, 0), { timeout: 300_000, intervals: [2000] }).toBeGreaterThan(4400); await calme(page);
  expect(await base(page, true)).toEqual(DOSSIER); dire(`avant : ${await version(page)}, accueil en ${ms} ms, armoires ${JSON.stringify(await armoires(page))}, dossier rempli`); await page.close();
  const [p2] = await ouvrir(); expect(await base(p2)).toEqual(DOSSIER); await p2.waitForTimeout(4000); expect(vus.vercel).toBe(0);
});
test('après la publication : le même appareil passe en 11.18, son dossier intact', async ({ playwright, browserName, contextOptions }) => {
  test.skip(process.env.PHASE !== 'apres'); const dossier = process.env.ZZ_VERS ? `/tmp/zz-${process.env.ZZ_VERS.slice(0, 7)}/.vercel-site-cloudflare` : publierCloudflare('zz-passage'); await lancer(playwright, browserName, contextOptions);
  let [page, ms] = await ouvrir(); let recharges = 0; page.on('framenavigated', (cadre) => { if (cadre === page.mainFrame()) recharges += 1; });
  expect(await base(page), 'première ouverture après la publication').toEqual(DOSSIER); dire(`ouverture 1 : ${await version(page)}, ${ms} ms, dossier là`);
  await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await expect(visibleCards(page).first()).toBeVisible({ timeout: 15_000 });
  let bloque = 0; let fois = 1; let numero = await version(page);
  while (numero !== NEUVE && fois < 6) { let etat = ''; const t0 = Date.now();
    // Prête à prendre la main (« waiting »), ou déjà en place derrière une page ouverte juste avant (type iPhone) : l'ouverture suivante doit alors être la neuve.
    const pret = () => page.evaluate(async () => { const g = await navigator.serviceWorker.getRegistration(); return { page: document.readyState, controle: Boolean(navigator.serviceWorker.controller), etatControle: navigator.serviceWorker.controller?.state || '', installe: g?.installing?.state || '', attend: Boolean(g?.waiting), actif: g?.active?.state || '', armoires: (await caches.keys()).filter((n) => /^kalimati-v\d/.test(n)).join('+') }; }).catch(() => ({ armoires: '?' }));
    await expect.poll(async () => { const e = await pret(); etat = JSON.stringify(e); return e.attend || (!e.installe && e.actif === 'activated' && e.armoires === `kalimati-${NEUVE.replace('.', '-')}`); }, { timeout: 45_000, intervals: [1000] }).toBe(true).catch(() => { bloque += 1; dire(`BLOQUÉ 45 s à l'ouverture ${fois} : ${etat}`); });
    dire(`après ${Math.round((Date.now() - t0) / 1000)} s : ${etat}`); expect(recharges, 'aucun rechargement pendant l’usage').toBe(0); await page.close(); [page, ms] = await ouvrir(); fois += 1; numero = await version(page); expect(await base(page)).toEqual(DOSSIER); dire(`ouverture ${fois} : ${numero}, ${ms} ms, dossier là`); }
  expect(numero).toBe(NEUVE); if (bloque) dire(`DÉBLOQUÉ : la nouvelle version est là à l'ouverture ${fois}`); await calme(page); dire(`nouvelle version en place à l'ouverture ${fois}, armoires ${JSON.stringify(await armoires(page))}`); await page.close();
  [page, ms] = await ouvrir(); await calme(page); const la = await armoires(page); dire(`ouverture suivante : ${await version(page)}, ${ms} ms, armoires ${JSON.stringify(la)}`);
  expect(Object.keys(la).filter((n) => /^kalimati-v\d/.test(n)), 'une seule version gardée').toHaveLength(1); expect(Object.values(la).reduce((x, y) => x + y, 0)).toBeGreaterThan(4400);
  const [n, faux] = await relire(page, dossier); dire(`${n} fichiers gardés relus, ${faux.length} différent(s) de la nouvelle version`); expect(faux.slice(0, 5)).toEqual([]); expect(await base(page)).toEqual(DOSSIER); await page.close();
  dire(`réponses : ${vus.cloudflare} de Cloudflare, ${vus.vercel} de Vercel ; autres sites demandés, tous refusés : ${[...vus.ailleurs].join(', ') || 'aucun'}`); expect(vus.vercel).toBe(0);
  await contexte.setOffline(true);
  for (const chemin of ['/', '/index.html']) { [page, ms] = await ouvrir(chemin); expect(await version(page)).toBe(NEUVE); expect(await base(page)).toEqual(DOSSIER); dire(`sans internet ${chemin} : ${ms} ms, dossier là`); await page.close(); }
  // Toujours sans internet, sur l'appareil qui vient de passer : « Je veux » en français puis en darija, écrit une seule fois.
  for (const [lang, mot] of [['fr', 'Je veux'], ['dr', 'بغيت']]) { [page] = await ouvrir(); await page.evaluate(async (l) => { const db = await import('/db.js'); await db.setSetting('lang', l); if (l === 'dr') await db.setSetting('darijaScript', 'arabe'); }, lang); await page.close(); [page] = await ouvrir();
    await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await page.locator('main .grid button.card[data-card-id="c-base-je-veux"]').first().click(); await expect(page.locator('#strip-cards button.card')).toHaveCount(1); await expect(page.locator('#strip-cards .label').first()).toHaveText(mot);
    const lu = await page.evaluate((m) => ({ cadre: document.querySelectorAll('.talk-phrase').length, ailleurs: [...document.querySelectorAll('body *')].filter((el) => !el.closest('#strip, .grid, .talk-rail, .suggest-row, script, style') && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.includes(m)) && el.getClientRects().length).map((el) => el.className) }), mot);
    dire(`« ${mot} », sans internet : ${JSON.stringify(lu)}`); expect(lu).toEqual({ cadre: 0, ailleurs: [] }); expect((await base(page)).carte).toBe(DOSSIER.carte); await page.close(); }
});

// « آه غلطت » : le son validé par Aziz part, la voix du téléphone se tait. Appareil vide, vrai site.
test('« آه غلطت » sur le vrai site : première ouverture, réouverture, sans internet', async ({ playwright, browserName, contextOptions }) => {
  test.skip(process.env.PHASE !== 'son'); fs.rmSync(PROFIL, { recursive: true, force: true }); await lancer(playwright, browserName, contextOptions);
  const ID = 'dit-cc9e1702'; const attendu = createHash('sha256').update(fs.readFileSync(new URL(`../../voix/dr/${ID}.mp3`, import.meta.url))).digest('hex');
  await contexte.addInitScript(() => {
    window.telephone = []; window.joues = [];
    const faux = { speaking: false, pending: false, getVoices: () => [], resume() {}, cancel() {}, addEventListener() {}, removeEventListener() {}, speak(u) { if (u.text.trim()) window.telephone.push(u.text); setTimeout(() => u.onend?.(), 0); } };
    Object.defineProperty(window, 'speechSynthesis', { value: faux, configurable: true });
    const partir = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function start(...a) { if (this.buffer?.duration > 0.05) window.joues.push(['tampon', this.buffer.duration]); return partir.apply(this, a); };
    const jouer = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function play() { window.joues.push(['lecteur', this.src]); return jouer.call(this); };
  });
  const toucher = async (page, quand) => {
    await page.locator(HOME_TILE_TALK).dispatchEvent('click'); const bouton = page.locator('.rail-chip').filter({ visible: true, hasText: '🙈' }); await expect(bouton).toHaveCount(1); const texte = (await bouton.innerText()).replace(/\s+/g, ' ');
    await page.evaluate(() => { window.telephone.length = 0; window.joues.length = 0; }); await bouton.click();
    const lu = await page.evaluate(async (id) => { const { APP_VERSION } = await import('/modules/version.js'); const h = (await (await fetch(`voix/index.json?v=${APP_VERSION}`)).json()).h[id]; const octets = await (await fetch(`voix/dr/${id}.mp3?h=${h}`)).arrayBuffer(); const duree = (await new (window.AudioContext || window.webkitAudioContext)().decodeAudioData(octets.slice(0))).duration;
      return { duree, empreinte: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', octets)), (x) => x.toString(16).padStart(2, '0')).join('') }; }, ID);
    expect(lu.empreinte, `${quand} : le son validé, à l’octet près`).toBe(attendu);
    await expect.poll(() => page.evaluate(({ id, duree }) => window.joues.some(([sorte, quoi]) => (sorte === 'lecteur' ? quoi.includes(id) : Math.abs(quoi - duree) < 0.002)), { id: ID, duree: lu.duree }), { timeout: 15_000, message: `${quand} : le son part` }).toBe(true);
    await page.waitForTimeout(1000); expect(await page.evaluate(() => window.telephone), `${quand} : la voix du téléphone se tait`).toEqual([]); dire(`« آه غلطت », ${quand} : bouton « ${texte} », son validé joué (${lu.duree.toFixed(2)} s), voix du téléphone muette`);
  };
  let [page] = await ouvrir(); expect(await version(page)).toBe(NEUVE); await page.evaluate(async () => { const db = await import('/db.js'); await db.setSetting('lang', 'dr'); await db.setSetting('darijaScript', 'arabe'); }); await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => Object.values(await armoires(page)).reduce((a, b) => a + b, 0), { timeout: 300_000, intervals: [2000] }).toBeGreaterThan(4400); await calme(page); await toucher(page, 'première ouverture'); await page.close();
  [page] = await ouvrir(); await toucher(page, 'réouverture'); await page.waitForTimeout(3000); await page.close(); await contexte.setOffline(true); [page] = await ouvrir(); await toucher(page, 'sans internet'); expect(vus.vercel).toBe(0);
});
