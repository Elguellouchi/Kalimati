// demenagement-cloudflare.spec.mjs — app.kalimati.ma quitte Vercel pour Cloudflare Pages, dans de vrais navigateurs (type iPhone et type Android).
// Tout est local : tools/e2e/site-qui-demenage.mjs. Aucun accès aux vrais sites.
// Ce que chaque essai refuse : une page blanche, un dossier d'enfant perdu, une page d'erreur gardée à la place d'un son, deux versions mélangées.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, unlockParent, visibleCards } from './support.mjs';
import { allerOuDire } from './bilan-blocage.mjs';
import { arrete, cloudflare, muet, ouvrirAdresse, publierCloudflare, publierVercel, vercel } from './site-qui-demenage.mjs';

const CHEZ_VERCEL = 'e14fbbb'; // la 11.12, telle que les familles l'ont reçue de Vercel
const ANCIENNE = 'v11.12';
const PROJETS = ['iphone-13-webkit', 'pixel-5-chromium'];
test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

let avant; let apres; let numero; const temporaire = path.join(os.tmpdir(), `kalimati-demenagement-${process.pid}`);
test.beforeAll(async ({}, info) => {
  if (!PROJETS.includes(info.project.name)) return;
  info.setTimeout(180_000);
  avant = publierVercel(CHEZ_VERCEL, temporaire); apres = publierCloudflare(`demenagement-${process.pid}`);
  numero = /APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(apres, 'modules/version.js'), 'utf8'))[1];
});
test.afterAll(() => { for (const dossier of [temporaire, apres]) if (dossier) fs.rmSync(dossier, { recursive: true, force: true }); });

// Une vraie mémoire, comme sur un téléphone (WebKit oublie une installation interrompue en navigation privée).
let contexte; let memoire; let sites = [];
test.beforeEach(async ({ playwright, browserName, contextOptions }, info) => {
  test.skip(!PROJETS.includes(info.project.name), 'un type iPhone et un type Android suffisent');
  memoire = fs.mkdtempSync(path.join(os.tmpdir(), 'kalimati-memoire-'));
  contexte = await playwright[browserName].launchPersistentContext(memoire, { ...contextOptions, acceptDownloads: true });
});
test.afterEach(async () => { await contexte?.close(); for (const site of sites) await site.fermer(); if (memoire) fs.rmSync(memoire, { recursive: true, force: true }); contexte = null; memoire = ''; sites = []; });

const adresse = async (hebergeur) => { const site = await ouvrirAdresse(hebergeur); sites.push(site); return site; };
const ouvrir = async (site, chemin = '/') => { const page = await contexte.newPage(); await allerOuDire(contexte, page, `${site.url}${chemin}`, () => site.demandes || []); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 60_000 }); return page; };
const version = (page) => page.evaluate(() => document.querySelector('meta[name="kalimati-version"]').content);
const base = (page, quoi, valeur) => page.evaluate(async ([action, donnee]) => {
  const db = await import(new URL('db.js', location.href).href);
  if (action === 'remplir') {
    const [modele] = await db.getAllCards();
    await db.putCard({ ...modele, id: 'e2e-famille', fr: 'Carte de la famille', photo: null, audios: {}, hidden: false });
    await db.addTrial({ id: 'e2e-essai', goalId: 'B.1', result: 'plus', prompt: null, item: 'x', ts: 1766700000000, day: '2025-12-25', week: '2025-W52', meta: {} });
    await db.setSetting('emojiSkinTone', donnee);
  }
  return { carte: (await db.getAllCards()).find((c) => c.id === 'e2e-famille')?.fr, essai: (await db.getAllTrials()).some((t) => t.id === 'e2e-essai'), teinte: await db.getSetting('emojiSkinTone') };
}, [quoi, valeur]);
const DOSSIER = { carte: 'Carte de la famille', essai: true, teinte: '4' };

// Tout ce que l'appareil a gardé, relu et comparé aux fichiers publiés. Une page d'erreur gardée à la place d'un son se verrait ici.
async function copie(page, dossier) {
  const gardes = await page.evaluate(async () => {
    const sortie = [];
    for (const nom of (await caches.keys()).filter((n) => /^kalimati-(v\d|medias)/.test(n))) {
      const armoire = await caches.open(nom); const cles = [...await armoire.keys()];
      await Promise.all(Array.from({ length: 8 }, async () => {
        while (cles.length) {
          const cle = cles.shift(); const reponse = await armoire.match(cle); const { pathname } = new URL(cle.url);
          if (/^\/paquets\/[a-z]+$/.test(pathname)) continue; // petites marques de la version légère, pas des fichiers du site
          sortie.push([decodeURIComponent(pathname).slice(1), reponse.status, reponse.redirected, Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await reponse.arrayBuffer())), (o) => o.toString(16).padStart(2, '0')).join('')]);
        }
      }));
    }
    return sortie;
  });
  const faux = gardes.filter(([nom, code, renvoyee, empreinte]) => code !== 200 || renvoyee || empreinte !== createHash('sha256').update(fs.readFileSync(path.join(dossier, nom || 'index.html'))).digest('hex'));
  expect(faux.slice(0, 5), `${faux.length} fichier(s) gardé(s) qui ne sont pas ceux du site`).toEqual([]);
  return new Set(gardes.map(([nom]) => nom)).size;
}
const TOUT = 4400; // code, sons et images : l'application marche alors entièrement sans internet
// Tout est là, et l'ancienne version a fini d'être rangée : une seule armoire de code reste.
const complete = (page) => expect.poll(() => page.evaluate(async (tout) => { const noms = (await caches.keys()).filter((nom) => /^kalimati-(v\d|medias)/.test(nom)); let n = 0; for (const nom of noms) n += (await (await caches.open(nom)).keys()).length;
  return n > tout && noms.filter((nom) => /^kalimati-v\d/.test(nom)).length === 1; }, TOUT).catch(() => false), { timeout: 200_000, intervals: [1000] }).toBe(true);
// Un son des cartes, lu par morceaux, comme l'iPhone le demande. La liste des sons est demandée comme le fait speech.js.
const sonParMorceaux = (page) => page.evaluate(async () => {
  const { APP_VERSION } = await import(new URL('modules/version.js', location.href).href);
  const { h } = await (await fetch(`voix/index.json?v=${APP_VERSION}`)).json(); const [id, marque] = Object.entries(h)[0]; const url = `voix/dr/${id}.mp3?h=${marque}`;
  const morceau = await fetch(url, { headers: { Range: 'bytes=10-19' } });
  const duree = await new Promise((resolve) => { const son = new Audio(url); son.onloadedmetadata = () => resolve(son.duration); son.onerror = () => resolve(0); son.load(); });
  return { code: morceau.status, octets: (await morceau.arrayBuffer()).byteLength, joue: duree > 0.1 };
});
const parler = async (page) => {
  await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await expect(visibleCards(page).first()).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('main .grid button.card img')].filter((i) => i.offsetParent).every((i) => i.naturalWidth > 0)), { timeout: 15_000 }).toBe(true);
};
// Si Cloudflare sert une version plus récente que celle du téléphone, elle prend la place toute seule en deux ou trois ouvertures.
// Deux versions répondent en même temps : l'accueil, ou au moins le bouton « Réessayer ». Jamais une page sans issue. Même version des deux côtés : l'accueil, toujours.
async function ouvrirOuReessayer(site) {
  const page = await contexte.newPage(); await page.goto(site.url); const aide = page.locator('#boot-help button');
  await expect(page.locator(HOME_TILE_TALK).or(aide).first(), 'ni accueil, ni « Réessayer »').toBeVisible({ timeout: 60_000 });
  page.accueil = await page.locator(HOME_TILE_TALK).isVisible(); console.log(`deux versions à la fois : ${page.accueil ? 'accueil' : '« Réessayer »'}`);
  if (numero === ANCIENNE) expect(page.accueil).toBe(true);
  return page;
}
async function rouvrirJusquA(site, attendue) {
  let page = await ouvrir(site);
  for (let fois = 0; fois < 4 && await version(page) !== attendue; fois += 1) {
    await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting)), { timeout: 120_000, intervals: [500] }).toBe(true);
    await page.close(); page = await ouvrir(site);
  }
  expect(await version(page)).toBe(attendue);
  return page;
}
// Un fichier de l'ancienne version, arrivé en retard, peut refaire son armoire juste après le rangement. Elle ne sert plus ; l'ouverture suivante la range.
async function rouvrirEtRanger(site, derniere) {
  await site.repos(); await derniere.close();
  const page = await ouvrir(site); expect(await version(page)).toBe(numero); await complete(page); await site.repos();
  return page;
}

test('appareil neuf, chez Cloudflare : tout arrive, puis tout marche sans internet, même par /index.html', async () => {
  const site = await adresse(cloudflare(apres));
  let page = await ouvrir(site); await complete(page); const demandes = await site.repos();
  console.log(`${numero}, appareil neuf chez Cloudflare : ${demandes} demandes`);
  expect(site.demandes.filter(({ code }) => code >= 300 && code !== 304), 'ni renvoi, ni fichier absent').toEqual([]);
  expect(await copie(page, apres)).toBeGreaterThan(TOUT);
  // Un son absent du site n'est jamais remplacé par la page d'accueil.
  expect(await page.evaluate(async () => (await fetch('voix/dr/absent.mp3?h=00000000')).ok)).toBe(false);
  await page.goto(`${site.url}/decouvrir/`); await page.locator('a.d-logo').click(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 30_000 });
  await page.close();
  site.hebergeur = muet;
  for (const chemin of ['/', '/index.html', '/?source=ecran']) {
    page = await ouvrir(site, chemin); expect(await version(page)).toBe(numero); await parler(page);
    expect(await sonParMorceaux(page), `sans internet, ${chemin}`).toEqual({ code: 206, octets: 10, joue: true });
    await page.close();
  }
});

test('famille installée depuis Vercel : arrêt de Vercel, certificat en attente, puis Cloudflare ; son dossier est là à chaque étape', async () => {
  const site = await adresse(vercel(avant));
  let page = await ouvrir(site); await complete(page); await site.repos();
  expect(await base(page, 'remplir', '4')).toEqual(DOSSIER); await page.close();
  for (const [quoi, hebergeur] of [['Vercel arrêté', arrete], ['aucune réponse', muet], ['Vercel arrêté, encore', arrete]]) {
    site.hebergeur = hebergeur; page = await ouvrir(site);
    expect(await version(page), quoi).toBe('v11.12'); expect(await base(page), quoi).toEqual(DOSSIER); await parler(page);
    expect(await sonParMorceaux(page), quoi).toEqual({ code: 206, octets: 10, joue: true });
    await page.waitForTimeout(3000); expect(await copie(page, avant), quoi).toBeGreaterThan(TOUT); await page.close();
  }
  site.hebergeur = cloudflare(apres); site.demandes = [];
  page = await ouvrir(site); let recharges = 0; page.on('framenavigated', (cadre) => { if (cadre === page.mainFrame()) recharges += 1; });
  expect(await base(page), 'chez Cloudflare').toEqual(DOSSIER); await parler(page); await site.repos();
  expect(recharges, 'aucun rechargement pendant l’usage').toBe(0);
  console.log(`${numero}, première ouverture après le déménagement : ${site.demandes.length} demandes`);
  await page.close();
  page = await rouvrirEtRanger(site, await rouvrirJusquA(site, numero));
  expect(await base(page), 'après plusieurs ouvertures').toEqual(DOSSIER);
  expect(site.demandes.filter(({ code }) => code >= 300 && code !== 304)).toEqual([]);
  expect(await copie(page, apres)).toBeGreaterThan(TOUT); await page.close();
  site.hebergeur = muet;
  for (const chemin of ['/', '/index.html']) { page = await ouvrir(site, chemin); expect(await base(page), `sans internet ensuite, ${chemin}`).toEqual(DOSSIER); await parler(page); await page.close(); }
});

test('pendant le changement d’adresse, les deux hébergeurs répondent tour à tour : une seule version, le dossier est là', async () => {
  const [un, deux] = [vercel(avant), cloudflare(apres)]; let tour = 0;
  const site = await adresse(un);
  let page = await ouvrir(site); await complete(page); await site.repos(); await base(page, 'remplir', '4'); await page.close();
  site.hebergeur = (...demande) => { tour += 1; return (tour % 2 ? un : deux)(...demande); };
  for (let fois = 0; fois < 3; fois += 1) { page = await ouvrirOuReessayer(site); if (page.accueil) { await parler(page); expect(await base(page)).toEqual(DOSSIER); } await site.repos(1500); await page.close(); }
  site.hebergeur = deux; page = await rouvrirJusquA(site, numero); expect(await base(page)).toEqual(DOSSIER); page = await rouvrirEtRanger(site, page);
  expect(await base(page)).toEqual(DOSSIER); expect(await copie(page, apres)).toBeGreaterThan(TOUT);
});

// Vu le 27/12/2026 sur le vrai site : un appareil en 11.12, ouvert sept secondes après la publication de la 11.13, n'a jamais montré l'accueil.
// Le serveur donnait la page neuve, et encore l'ancien code : un fichier neuf manquait. L'essai au-dessus ne tombait dessus que par hasard.
test('à l’instant d’une publication, page neuve et code ancien : « Réessayer » s’affiche et suffit, le dossier est là', async () => {
  const [ancien, neuf] = [vercel(avant), cloudflare(apres)]; const site = await adresse(ancien);
  let page = await ouvrir(site); await complete(page); await site.repos(); await base(page, 'remplir', '4'); await page.close();
  site.hebergeur = (chemin, ...reste) => (/^\/(index\.html)?(\?|$)/.test(chemin) ? neuf : ancien)(chemin, ...reste);
  page = await ouvrirOuReessayer(site); site.hebergeur = neuf;
  if (!page.accueil) { await page.locator('#boot-help button').click(); await expect(page.locator(HOME_TILE_TALK), 'après « Réessayer »').toBeVisible({ timeout: 30_000 }); }
  expect(await base(page)).toEqual(DOSSIER); await site.repos(); await page.close();
  page = await rouvrirJusquA(site, numero); expect(await base(page)).toEqual(DOSSIER); page = await rouvrirEtRanger(site, page); expect(await copie(page, apres)).toBeGreaterThan(TOUT);
});

test('Vercel s’arrête pendant une première installation : Cloudflare la termine, sans rien garder de faux', async () => {
  const chez = vercel(avant); let reste = 1500;
  const site = await adresse((...demande) => { reste -= 1; return reste > 0 ? chez(...demande) : arrete(); });
  let page = await ouvrir(site); await expect.poll(() => reste, { timeout: 120_000 }).toBeLessThan(0); await site.repos();
  expect(await base(page, 'remplir', '4')).toEqual(DOSSIER); await copie(page, avant); await page.close();
  site.hebergeur = cloudflare(apres);
  page = await rouvrirEtRanger(site, await rouvrirJusquA(site, numero));
  expect(await copie(page, apres)).toBeGreaterThan(TOUT); expect(await base(page)).toEqual(DOSSIER); await page.close();
  site.hebergeur = muet; page = await ouvrir(site); await parler(page);
});

// kalimati-three.vercel.app ne déménage pas. Une famille qui l'utilise garde son application, et passe à l'autre adresse avec le bouton Sauvegarder.
test('famille restée sur l’ancienne adresse, Vercel arrêté : elle sauvegarde, puis retrouve son dossier à la nouvelle adresse', async () => {
  const ancienne = await adresse(vercel(avant)); const nouvelle = await adresse(cloudflare(apres));
  let page = await ouvrir(ancienne); await complete(page); await ancienne.repos(); await base(page, 'remplir', '4'); await page.close();
  ancienne.hebergeur = arrete; page = await ouvrir(ancienne); expect(await base(page)).toEqual(DOSSIER);
  const reglages = async () => { await unlockParent(page); await page.locator('.space-btn').filter({ hasText: 'Progrès' }).click(); const barre = page.locator('#pb-toggle'); if (await barre.getAttribute('aria-expanded') !== 'true') await barre.click(); };
  await reglages(); await page.locator('#export').click(); await expect(page.locator('#backup-save')).toBeVisible();
  const [fichier] = await Promise.all([page.waitForEvent('download'), page.locator('#backup-save').click()]);
  const contenu = fs.readFileSync(await fichier.path()); await page.close();
  page = await ouvrir(nouvelle); expect((await base(page)).carte, 'une autre adresse est vide').toBeUndefined();
  const messages = []; page.on('dialog', async (boite) => { messages.push(boite.message()); await boite.accept(); });
  await reglages(); const relue = page.waitForEvent('load');
  await page.locator('#import').setInputFiles({ name: 'sauvegarde.json', mimeType: 'application/json', buffer: contenu });
  await relue; await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 60_000 });
  await expect.poll(async () => { const { carte, essai } = await base(page).catch(() => ({})); return { carte, essai }; }, { timeout: 30_000, message: messages.join(' | ') }).toEqual({ carte: DOSSIER.carte, essai: true });
});
