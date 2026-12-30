// version-legere.spec.mjs — version légère (11.13), dans de vrais navigateurs (type iPhone et type Android), sur un petit site local qui compte
// chaque demande comme Vercel. Aucun accès au site en ligne.
// Ce que chaque essai refuse : redemander ce que l'appareil a déjà, un son différent d'un seul octet, deux versions mélangées, un appareil bloqué
// sur une vieille version, un dossier d'enfant perdu.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, visibleCards } from './support.mjs';
import { ancienneVersion, ouvrirSite, publier, versionSuivante } from './site-compteur.mjs';

const AVANT = 'e14fbbb'; // la 11.12, telle qu'elle est chez les familles
const EN_LIGNE = '51bfe80'; // la 11.18, celle du site le 30/12/2026 dans la journée
const PUBLIEE = 'a32ea90'; // la 11.19, celle du site depuis le 30/12/2026 à 22:08
const PROJETS = ['iphone-13-webkit', 'pixel-5-chromium'];
test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

let dossiers; let site; let contexte;
test.beforeAll(async ({}, info) => {
  if (!PROJETS.includes(info.project.name)) return;
  info.setTimeout(180_000);
  const legere = publier(`legere-${process.pid}`);
  const suivante = versionSuivante(legere, `suivante-${process.pid}`, '99.1', (lire, ecrire) => {
    ecrire('modules/pause.js', `${lire('modules/pause.js')}\n// changé`);
    ecrire('style.css', `${lire('style.css')}\n/* changé */`);
  });
  const ancienne = publier(`ancienne-${process.pid}`, { source: ancienneVersion(AVANT, path.join(os.tmpdir(), `kalimati-${AVANT}-${process.pid}`)) });
  const cassee = versionSuivante(legere, `cassee-${process.pid}`, '99.0', (lire, ecrire) => ecrire('app.js', 'throw new Error("version cassée, pour l’essai");'));
  const apercu = publier(`apercu-${process.pid}`, { mode: 'preview' });
  const enLigne = publier(`en-ligne-${process.pid}`, { source: ancienneVersion(EN_LIGNE, path.join(os.tmpdir(), `kalimati-${EN_LIGNE}-${process.pid}`)) });
  const publiee = publier(`publiee-${process.pid}`, { source: ancienneVersion(PUBLIEE, path.join(os.tmpdir(), `kalimati-${PUBLIEE}-${process.pid}`)) });
  dossiers = { legere, suivante, ancienne, cassee, apercu, enLigne, publiee };
});
test.afterAll(() => { for (const dossier of Object.values(dossiers || {})) fs.rmSync(dossier, { recursive: true, force: true }); });
// Un navigateur avec une vraie mémoire, comme sur un téléphone. En navigation privée (la mémoire habituelle des essais), WebKit oublie ce qu'une
// installation interrompue avait rangé, et refuse de le ranger de nouveau (mesuré le 25/12/2026) : l'application s'ouvre alors depuis le site.
let memoire = ''; let lancer = null;
test.beforeEach(async ({ playwright, browserName, contextOptions }, info) => {
  test.skip(!PROJETS.includes(info.project.name), 'un type iPhone et un type Android suffisent');
  site = await ouvrirSite(dossiers.legere);
  memoire = fs.mkdtempSync(path.join(os.tmpdir(), 'kalimati-memoire-'));
  lancer = async () => { contexte = await playwright[browserName].launchPersistentContext(memoire, { ...contextOptions, baseURL: site.url }); };
  await lancer();
});
test.afterEach(async () => { await contexte?.close(); await site?.fermer(); if (memoire) fs.rmSync(memoire, { recursive: true, force: true }); contexte = null; site = null; memoire = ''; });

const ouvrir = async () => { const page = await contexte.newPage(); await page.goto(site.url); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 60_000 }); return page; };
const version = (page) => page.evaluate(() => document.querySelector('meta[name="kalimati-version"]').content);
const demandes = () => site.demandes.map(({ chemin }) => chemin);
// En cas d'échec, l'état du navigateur est écrit : sans lui, un raté rare reste un mystère.
const etat = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); const copies = {}; for (const nom of await caches.keys()) copies[nom] = (await (await caches.open(nom)).keys()).length;
  return { tenue: Boolean(navigator.serviceWorker.controller), installe: r?.installing?.state, attend: r?.waiting?.state, actif: r?.active?.state, copies, rates: await (await caches.match('./paquets/rates'))?.text() }; }).catch((erreur) => String(erreur));
const complet = async (page, medias = 'kalimati-medias') => {
  const fini = () => page.evaluate(async (nom) => Boolean(await (await caches.open(nom)).match('./paquets/complet')), medias).catch(() => false);
  try { await expect.poll(fini, { timeout: 120_000, intervals: [500] }).toBe(true); } catch (erreur) {
    console.log('INCOMPLET', JSON.stringify(await etat(page)), site.demandes.slice(-12).map(({ chemin, code, octets, quand }) => `${chemin} ${code} ${octets} il y a ${Math.round((Date.now() - quand) / 1000)} s`).join(' ; ')); throw erreur;
  }
};
// Passer en arrière-plan, comme sur un téléphone : la version prête prend la place, et la page se recharge toute seule.
const masquer = (page) => page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
});
const attendrePrete = (page) => expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting)), { timeout: 90_000, intervals: [300] }).toBe(true);
// Tout le code de la page ouverte porte la même version que la page.
const uneSeuleVersion = async (page, dossier) => {
  const lus = await page.evaluate(async (noms) => Object.fromEntries(await Promise.all(noms.map(async (nom) => {
    const octets = await (await fetch(nom)).arrayBuffer();
    return [nom, Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', octets)), (o) => o.toString(16).padStart(2, '0')).join('')];
  }))), ['./', 'app.js', 'modules/version.js', 'modules/pause.js', 'modules/demarrage.js', 'style.css']);
  for (const [nom, empreinte] of Object.entries(lus)) expect(empreinte, nom).toBe(createHash('sha256').update(fs.readFileSync(path.join(dossier, nom === './' ? 'index.html' : nom))).digest('hex'));
};
// Les sons et les images que la version d'avant n'a pas, ou pas avec les mêmes octets : eux seuls ont le droit d'être demandés, une fois chacun.
const nouveaux = (avant, apres) => ['voix/dr', 'voix/fr', 'assets/mulberry', 'assets/emoji', 'assets/kalimati']
  .flatMap((rayon) => fs.readdirSync(path.join(apres, rayon)).filter((nom) => /\.(mp3|svg)$/.test(nom)).map((nom) => `${rayon}/${nom}`))
  .filter((f) => !fs.existsSync(path.join(avant, f)) || !fs.readFileSync(path.join(avant, f)).equals(fs.readFileSync(path.join(apres, f)))).sort();
const mediasDemandes = () => demandes().filter((d) => /^voix\/.*\.mp3$|^assets\/(mulberry|emoji|kalimati)\/.*\.svg$|^paquets\/(sons|images)/.test(d)).sort();
const carte = async (page, id, creer) => page.evaluate(async ({ id: nom, creer: neuve }) => {
  const db = await import(new URL('db.js', location.href).href);
  if (neuve) { const [modele] = await db.getAllCards(); await db.putCard({ ...modele, id: nom, fr: 'Carte de la famille', photo: null, audios: {}, hidden: false }); }
  return (await db.getAllCards()).find((c) => c.id === nom)?.fr || null;
}, { id, creer });

test('appareil neuf : moins de cent demandes, chaque son identique à l’octet près ; rouvrir n’en demande presque aucune ; tout marche sans internet', async () => {
  let page = await ouvrir(); await complet(page);
  const compte = await site.compte({ calme: 1500 }); console.log('appareil neuf :', JSON.stringify(compte));
  expect(compte.total).toBeLessThan(100);
  expect(demandes().filter((d) => /^modules\/.*\.js$/.test(d) && !['modules/storage.js', 'modules/demarrage.js'].includes(d)), 'le code arrive par paquets').toEqual([]);

  // Les sons rangés dans le navigateur, relus un par un : ceux du dépôt, à l'octet près.
  const ranges = await page.evaluate(async () => {
    const medias = await caches.open('kalimati-medias'); const sortie = {}; const cles = (await medias.keys()).filter(({ url }) => /\.mp3(\?|$)/.test(url));
    const suite = [...cles];
    await Promise.all(Array.from({ length: 8 }, async () => { while (suite.length) { const cle = suite.shift(); const octets = await (await medias.match(cle)).arrayBuffer(); sortie[new URL(cle.url).pathname.slice(1)] = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', octets)), (o) => o.toString(16).padStart(2, '0')).join(''); } }));
    return sortie;
  });
  const index = JSON.parse(fs.readFileSync(new URL('../../voix/index.json', import.meta.url)));
  const attendus = ['fr', 'dr'].flatMap((langue) => Object.keys(index[langue]).map((id) => `voix/${langue}/${id}.mp3`));
  expect(Object.keys(ranges).length).toBeGreaterThan(3400);
  for (const son of attendus) expect(ranges[son], son).toBe(createHash('sha256').update(fs.readFileSync(new URL(`../../${son}`, import.meta.url))).digest('hex'));

  await page.close(); site.zero();
  for (let i = 0; i < 2; i += 1) { page = await ouvrir(); await site.compte({ calme: 1500 }); await page.close(); }
  console.log('deux réouvertures :', demandes().join(' '));
  expect(demandes().length, demandes().join(' ')).toBeLessThanOrEqual(6);

  // Sans internet : l'application, ses cartes, un son entier, puis par morceaux comme sur iPhone.
  site.panne = () => 'coupe';
  page = await ouvrir(); await page.locator(HOME_TILE_TALK).click(); await expect(visibleCards(page).first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('main .grid button.card img')].filter((i) => i.offsetParent).every((i) => i.naturalWidth > 0))).toBe(true);
  const [id, marque] = Object.entries(index.h)[0]; const octets = fs.readFileSync(new URL(`../../voix/dr/${id}.mp3`, import.meta.url));
  const morceau = await page.evaluate(async (url) => { const r = await fetch(url, { headers: { Range: 'bytes=10-19' } }); return [r.status, r.headers.get('content-range'), [...new Uint8Array(await r.arrayBuffer())]]; }, `voix/dr/${id}.mp3?h=${marque}`);
  expect(morceau).toEqual([206, `bytes 10-19/${octets.length}`, [...octets.subarray(10, 20)]]);
  const dure = await page.evaluate((url) => new Promise((resolve) => { const son = new Audio(url); son.onloadedmetadata = () => resolve(son.duration); son.onerror = () => resolve(0); son.load(); }), `voix/dr/${id}.mp3?h=${marque}`);
  expect(dure, 'le lecteur du navigateur lit le son de la copie').toBeGreaterThan(0.1);
});

// La voix validée par Aziz pour « آه غلطت » doit jouer, prise dans un paquet, et jamais la voix du téléphone (défaut trouvé sur son iPhone le 25/12/2026).
test('darija : « آه غلطت » joue le son validé, sorti d’un paquet : première ouverture, réouverture, sans internet', async () => {
  const ID = 'dit-cc9e1702'; const FICHIER = `voix/dr/${ID}.mp3`; const attendu = createHash('sha256').update(fs.readFileSync(new URL(`../../${FICHIER}`, import.meta.url))).digest('hex');
  await contexte.addInitScript(() => {
    window.telephone = []; window.joues = []; window.lus = [];
    const faux = { speaking: false, pending: false, getVoices: () => [], resume() {}, cancel() {}, addEventListener() {}, removeEventListener() {}, speak(u) { if (u.text.trim()) window.telephone.push(u.text); setTimeout(() => u.onend?.(), 0); } };
    Object.defineProperty(window, 'speechSynthesis', { value: faux, configurable: true });
    const demander = window.fetch; window.fetch = async (adresse, ...reste) => { const r = await demander.call(window, adresse, ...reste); const u = String(adresse?.url || adresse); if (/\.mp3/.test(u)) window.lus.push(u); return r; };
    const partir = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function start(...a) { if (this.buffer?.duration > 0.05) window.joues.push(['tampon', this.buffer.duration]); return partir.apply(this, a); };
    const jouer = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function play() { window.joues.push(['lecteur', this.src]); return jouer.call(this); };
  });
  const toucher = async (page, quand) => {
    await page.locator(HOME_TILE_TALK).dispatchEvent('click'); const bouton = page.locator('.rail-chip').filter({ visible: true, hasText: '🙈' }); await expect(bouton).toHaveCount(1);
    await page.evaluate(() => { window.telephone.length = 0; window.joues.length = 0; }); await bouton.click();
    const lu = await page.evaluate(async (id) => { const h = (await (await fetch('voix/index.json')).json()).h[id]; const octets = await (await fetch(`voix/dr/${id}.mp3?h=${h}`)).arrayBuffer(); const o = octets.slice(0); const duree = (await new (window.AudioContext || window.webkitAudioContext)().decodeAudioData(o)).duration;
      return { duree, empreinte: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', octets)), (x) => x.toString(16).padStart(2, '0')).join('') }; }, ID);
    expect(lu.empreinte, `${quand} : le son validé, à l’octet près`).toBe(attendu);
    await expect.poll(() => page.evaluate(({ id, duree }) => window.joues.some(([sorte, quoi]) => (sorte === 'lecteur' ? quoi.includes(id) : Math.abs(quoi - duree) < 0.002)), { id: ID, duree: lu.duree }), { timeout: 15_000, message: `${quand} : le son part` }).toBe(true);
    await page.waitForTimeout(1000); expect(await page.evaluate(() => window.telephone), `${quand} : la voix du téléphone se tait`).toEqual([]);
  };
  const darija = (page) => page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', 'dr'); await db.setSetting('darijaScript', 'arabe'); });
  let page = await ouvrir(); await darija(page); await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 30_000 });
  await complet(page); await toucher(page, 'première ouverture');
  expect(demandes().filter((d) => d === FICHIER), 'jamais demandé seul : il vient d’un paquet').toEqual([]);
  await page.close(); page = await ouvrir(); await toucher(page, 'réouverture');
  expect(demandes().filter((d) => d === FICHIER)).toEqual([]);
  await page.close(); site.panne = () => 'coupe'; page = await ouvrir(); await toucher(page, 'sans internet');
});

// Type iPhone, une page rechargée pendant que le service worker démarre le prive souvent de son installation. Trois fois, pour tomber dessus.
for (const fois of [1, 2, 3]) {
  test(`première visite rechargée aussitôt (${fois}) : l’application s’ouvre sans longue attente ; navigateur fermé puis rouvert, la copie se fait`, async () => {
    let page = await contexte.newPage(); await page.goto(site.url); await page.reload();
    await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 5_000 });
    console.log('rechargée aussitôt :', JSON.stringify(await etat(page)));
    await contexte.close(); await lancer();
    page = await ouvrir(); await complet(page); await page.close(); site.zero();
    page = await ouvrir(); await site.compte({ calme: 1500 }); expect(demandes().length, demandes().join(' ')).toBeLessThanOrEqual(6);
  });
}

test('mise à jour : seuls les fichiers changés arrivent, sans rechargement pendant l’usage ; ensuite une seule version partout', async () => {
  let page = await ouvrir(); await complet(page); await carte(page, 'e2e-famille', true); await page.close();
  site.dossier = dossiers.suivante; site.zero();
  page = await ouvrir();
  let recharges = 0; page.on('framenavigated', (cadre) => { if (cadre === page.mainFrame()) recharges += 1; });
  expect(await version(page)).not.toBe('v99.1');
  await attendrePrete(page); await uneSeuleVersion(page, dossiers.legere);
  expect(recharges, 'aucun rechargement pendant l’usage').toBe(0);
  const compte = await site.compte({ calme: 1500 }); console.log('mise à jour :', JSON.stringify(compte), demandes().join(' '));
  expect(compte.total).toBeLessThanOrEqual(12);
  await masquer(page);
  await expect.poll(() => version(page).catch(() => ''), { timeout: 30_000 }).toBe('v99.1');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 30_000 });
  await uneSeuleVersion(page, dossiers.suivante);
  expect(await carte(page, 'e2e-famille')).toBe('Carte de la famille');
  await page.close(); await site.compte({ calme: 1000 }); site.zero();
  page = await ouvrir(); await complet(page); await site.compte({ calme: 1500 });
  expect(demandes().length, demandes().join(' ')).toBeLessThanOrEqual(3);
  expect(await page.evaluate(async () => (await caches.keys()).filter((nom) => /^kalimati-v/.test(nom)))).toEqual(['kalimati-v99-1']);
});

test('fermer puis rouvrir aussitôt, pendant que la nouvelle version prend la place : la page et son code sont de la même version', async () => {
  let page = await ouvrir(); await complet(page); await page.close();
  site.dossier = dossiers.suivante; page = await ouvrir(); await attendrePrete(page); await page.close(); page = await ouvrir();
  await expect.poll(() => version(page).catch(() => ''), { timeout: 20_000 }).toBe('v99.1');
  await uneSeuleVersion(page, dossiers.suivante);
});

test('lien d’essai (/essai/) : la version légère y est active aussi, avec ses propres armoires', async () => {
  site.dossier = dossiers.apercu;
  let page = await ouvrir(); expect(new URL(page.url()).pathname).toBe('/essai/');
  await complet(page, 'kalimati-essai-medias');
  const compte = await site.compte({ calme: 1500 }); console.log('lien d’essai, première ouverture :', JSON.stringify(compte));
  expect(compte.total).toBeLessThan(100);
  expect((await page.evaluate(() => caches.keys())).filter((nom) => !nom.startsWith('kalimati-essai-')), 'rien dans les armoires du vrai site').toEqual([]);
  await page.close(); site.zero(); page = await ouvrir(); await site.compte({ calme: 1500 });
  console.log('lien d’essai, réouverture :', demandes().join(' ')); expect(demandes().length, demandes().join(' ')).toBeLessThanOrEqual(4);
  await page.close(); site.panne = () => 'coupe'; page = await contexte.newPage(); await page.goto(`${site.url}/essai/`);
  await expect(page.locator(HOME_TILE_TALK), 'sans internet').toBeVisible({ timeout: 60_000 });
});

test('une version publiée qui ne démarre pas : « Réessayer » suffit à recevoir la correction', async () => {
  let page = await ouvrir(); await complet(page); await page.close();
  site.dossier = dossiers.cassee; page = await ouvrir(); await attendrePrete(page); await page.close();
  page = await contexte.newPage(); await page.goto(site.url);
  await expect.poll(() => version(page).catch(() => ''), { timeout: 20_000 }).toBe('v99.0');
  site.dossier = dossiers.suivante;
  // La famille touche « Réessayer » : la correction s'installe, puis prend la place au rechargement suivant. Souvent, Chromium accepte
  // l'ordre mais attend encore, alors que l'ancienne version n'a plus aucun travail (mesuré le 25/12/2026, 8 fois sur 12) : il change au deuxième.
  await page.reload(); await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update().catch(() => {}); }).catch(() => {});
  await attendrePrete(page); await page.reload();
  const corrigee = (timeout) => expect.poll(() => version(page).catch(() => ''), { timeout }).toBe('v99.1');
  await corrigee(6000).catch(async () => { console.log('deuxième « Réessayer » nécessaire'); await page.reload(); await corrigee(20_000); });
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 20_000 });
});

test('une famille en 11.12 : elle passe à la version légère sans redemander ses sons, son dossier est là', async () => {
  site.dossier = dossiers.ancienne;
  let page = await ouvrir();
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('kalimati-v11-12')).keys()).length), { timeout: 200_000, intervals: [1000] }).toBeGreaterThan(4400);
  await carte(page, 'e2e-famille', true); await page.close(); await site.compte({ calme: 2000 });
  site.dossier = dossiers.legere; site.zero();
  page = await ouvrir(); await attendrePrete(page);
  await site.compte({ calme: 2000 }); console.log('de la 11.12 à la 11.21, première ouverture :', site.demandes.length);
  // Fermer puis rouvrir, sans passer par l'arrière-plan : la version prête prend la place avant l'ouverture.
  await page.close(); page = await ouvrir(); await complet(page);
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((nom) => /^kalimati-v/.test(nom)).join()).catch(() => ''), { timeout: 60_000 }).toBe('kalimati-v11-21');
  expect(await version(page)).toBe('v11.21');
  const apres = await site.compte({ calme: 2000 }); console.log('de la 11.12 à la 11.21, en tout :', JSON.stringify(apres));
  // Jusqu'à la 11.18, aucun son n'avait changé depuis la 11.12. La 11.19 en apporte : ceux-là seulement, une fois chacun, rien de ce que la famille a déjà.
  expect(mediasDemandes(), 'seulement les sons nouveaux ou changés').toEqual(nouveaux(dossiers.ancienne, dossiers.legere));
  expect(await carte(page, 'e2e-famille')).toBe('Carte de la famille');
  await uneSeuleVersion(page, dossiers.legere);
  await page.close(); site.zero(); page = await ouvrir(); await site.compte({ calme: 1500 });
  expect(demandes().length, demandes().join(' ')).toBeLessThanOrEqual(3);
});

test('une famille en 11.18 : seuls les sons nouveaux arrivent, un son refusé laisse la place au nouveau, même sans internet', async () => {
  const attendus = nouveaux(dossiers.enLigne, dossiers.legere); const sons = attendus.filter((f) => f.startsWith('voix/dr/'));
  expect(attendus).toContain('voix/dr/jeu-triangle.mp3'); // l'ancien son de « triangle », refusé par Aziz le 30/12/2026, porte le même nom que le nouveau
  site.dossier = dossiers.enLigne;
  let page = await ouvrir(); await complet(page); await carte(page, 'e2e-famille', true); await page.close(); await site.compte({ calme: 1500 });
  site.dossier = dossiers.legere; site.zero();
  page = await ouvrir(); expect(await version(page)).toBe('v11.18'); await attendrePrete(page); await page.close();
  page = await ouvrir(); await expect.poll(() => version(page).catch(() => ''), { timeout: 30_000 }).toBe('v11.21'); await complet(page);
  const compte = await site.compte({ calme: 2000 }); console.log('de la 11.18 à la 11.21 :', JSON.stringify(compte));
  expect(mediasDemandes(), 'seulement les sons nouveaux ou changés').toEqual(attendus);
  await uneSeuleVersion(page, dossiers.legere); await page.close();
  site.panne = () => 'coupe'; page = await ouvrir(); // sans internet
  expect(await carte(page, 'e2e-famille')).toBe('Carte de la famille');
  const lus = await page.evaluate(async (noms) => {
    const speech = await import(new URL('speech.js', location.href).href); await speech.loadDefaultVoices();
    const empreinte = async (adresse) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await (await fetch(adresse)).arrayBuffer())), (o) => o.toString(16).padStart(2, '0')).join('');
    return { fichiers: Object.fromEntries(await Promise.all(noms.map(async (nom) => [nom, await empreinte(nom)]))), triangle: await empreinte(speech.defaultVoiceUrl({ id: 'essai', fr: 'x', ar: 'موتلّات' }, 'dr')) };
  }, sons);
  const publie = (nom) => createHash('sha256').update(fs.readFileSync(path.join(dossiers.legere, nom))).digest('hex');
  expect(lus.fichiers).toEqual(Object.fromEntries(sons.map((nom) => [nom, publie(nom)])));
  expect(lus.triangle, 'le mot « triangle » dit dans les jeux').toBe(publie('voix/dr/jeu-triangle.mp3'));
});

test('une famille en 11.19, en lettres latines : aucun son redemandé, son dossier est là, et la darija s’écrit même sans internet', async () => {
  site.dossier = dossiers.publiee;
  let page = await ouvrir(); await complet(page); await carte(page, 'e2e-famille', true);
  await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', 'dr'); await db.setSetting('darijaScript', 'latin'); });
  await page.close(); await site.compte({ calme: 1500 });
  site.dossier = dossiers.legere; site.zero();
  page = await ouvrir(); expect(await version(page)).toBe('v11.19'); await attendrePrete(page); await page.close();
  page = await ouvrir(); await expect.poll(() => version(page).catch(() => ''), { timeout: 30_000 }).toBe('v11.21'); await complet(page); await site.compte({ calme: 2000 });
  expect(mediasDemandes(), 'aucun son ni image à redonner').toEqual(nouveaux(dossiers.publiee, dossiers.legere));
  await uneSeuleVersion(page, dossiers.legere); await page.close();
  site.panne = () => 'coupe'; page = await ouvrir(); // sans internet
  expect(await carte(page, 'e2e-famille')).toBe('Carte de la famille');
  const ecrit = await page.evaluate(async () => { const { texteEcran, syncArabicScreen } = await import(new URL('modules/ecran-arabe.js', location.href).href); await syncArabicScreen('dr'); return texteEcran('📂 Choisir un fichier'); });
  expect(ecrit).toMatch(/milf/i);
});

test('réseau coupé au milieu des paquets : l’application s’ouvre, puis finit ce qui manque, sans tout refaire', async () => {
  let vus = 0; site.panne = ({ chemin }) => (/^paquets\/(code|sons)-/.test(chemin) && (vus += 1) > 6 ? (vus % 2 ? 'coupe' : 'moitie') : null);
  let page = await ouvrir(); await site.compte({ calme: 2000 });
  await uneSeuleVersion(page, dossiers.legere); await page.close();
  site.panne = null; site.zero();
  page = await ouvrir(); await complet(page); const compte = await site.compte({ calme: 1500 });
  console.log('après la coupure :', JSON.stringify(compte));
  await page.close(); site.zero(); page = await ouvrir(); await site.compte({ calme: 1500 });
  expect(demandes().length, demandes().join(' ')).toBeLessThanOrEqual(3);
  await uneSeuleVersion(page, dossiers.legere);
});

test('un son manquant sur le site, une copie abîmée ou un site en panne n’empêchent jamais l’ouverture', async () => {
  site.panne = ({ chemin }) => (/^paquets\//.test(chemin) ? 503 : null);
  let page = await ouvrir(); await uneSeuleVersion(page, dossiers.legere); await page.close(); // les paquets ne viennent pas : l'application s'ouvre comme avant
  site.panne = null; page = await ouvrir(); await complet(page);
  await page.evaluate(async () => { const copie = await caches.open('kalimati-v11-21'); await copie.delete('./app.js'); await copie.delete('./modules/pause.js'); });
  await page.close(); page = await ouvrir(); await uneSeuleVersion(page, dossiers.legere); await page.close();
  site.panne = () => 500;
  page = await ouvrir(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
});
