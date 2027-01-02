// 02/01/2027 : une vraie sauvegarde de 27 vidéos (566 Mo), faite et rouverte avec les vrais boutons, dans de vrais navigateurs.
// Ce que Node ne sait pas dire : le vrai moteur de Chrome et celui de Safari, la vraie mémoire du téléphone, et le fichier qui passe par le disque.
// Sur le code d'avant (a982202), dans Chrome, le fichier est bon, mais le retour dit « elle est coupée ou abîmée ». Safari, lui, savait déjà lire cette
// taille en un seul texte : ici, il prouve que le nouveau chemin marche aussi chez lui. Tout est inventé.
// Un seul passage par moteur : deux fois le même gros fichier n'apprend rien de plus.
import { rmSync, statSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, openTalkGrid, unlockParent } from './support.mjs';

const MOTEURS = ['iphone-13-webkit', 'pixel-5-chromium'];
const DOUBLE = 700; // un double toucher involontaire est ignoré pendant ce temps (deux-touchers.js)
const LIMITE = 536870888; // le plus long texte que Chrome sait garder
const FILMS = 27;
const reglages = async (page) => { await unlockParent(page); const b = page.locator('#pb-toggle'); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); await expect(page.locator('#parent-bar')).toHaveClass(/open/); };
// Chaque carte du téléphone : ses mots, et l'empreinte de sa vidéo.
const cartes = (page) => page.evaluate(async () => {
  const db = await import(new URL('db.js', location.href).href); const lues = {};
  for (const c of (await db.getAllCards()).filter((x) => x.id.startsWith('c-film-'))) {
    const empreinte = c.video && [...new Uint8Array(await crypto.subtle.digest('SHA-256', await c.video.arrayBuffer()))].map((o) => o.toString(16).padStart(2, '0')).join('');
    lues[c.id] = [c.fr, c.dr, c.video?.type, c.video?.size, empreinte];
  }
  return lues;
});

// Le gros fichier et l'autre téléphone ne restent pas dans les résultats.
test.afterEach(({}, testInfo) => { for (const nom of ['grosse-sauvegarde.json', 'telephone-neuf']) rmSync(testInfo.outputPath(nom), { recursive: true, force: true }); }); // eslint-disable-line no-empty-pattern

test('Grosse sauvegarde — 27 vidéos sortent du téléphone et reviennent toutes sur un autre, identiques', async ({ page, browser }, testInfo) => {
  test.skip(!MOTEURS.includes(testInfo.project.name), 'un passage par moteur'); test.setTimeout(420_000);
  const fichier = testInfo.outputPath('grosse-sauvegarde.json'); const long = { timeout: 180_000 };
  await openTalkGrid(page);
  await page.evaluate(async (combien) => {
    const db = await import(new URL('db.js', location.href).href);
    for (let i = 0; i < combien; i += 1) {
      const octets = new Uint8Array(15 * 1024 * 1024); for (let k = 0; k < octets.length; k += 65536) crypto.getRandomValues(octets.subarray(k, k + 65536));
      await db.putCard({ id: `c-film-${i}`, cat: 'jouer', fr: `Mot ${i} é`, dr: `كلمة ${i} 😀`, ar: 'كَلِمَة', emoji: '🛝', order: 900 + i, photo: null, audios: {}, video: new Blob([octets], { type: 'video/mp4' }) });
    }
  }, FILMS);
  const avant = await cartes(page); expect(Object.keys(avant)).toHaveLength(FILMS);
  await page.reload(); await expect(page.locator(HOME_TILE_TALK), 'avec 27 vidéos, une machine lente met plus de 5 secondes à s’ouvrir').toBeVisible({ timeout: 60_000 }); await reglages(page);
  const panneau = page.locator('#backup-panel');
  await page.locator('#export').click(); const oui = panneau.locator('.backup-actions .btn').first(); await expect(oui).toBeVisible(); await page.waitForTimeout(DOUBLE); await oui.click();
  await expect(page.locator('#backup-save')).toBeVisible(long); await page.waitForTimeout(DOUBLE);
  const attente = page.waitForEvent('download', long); await page.locator('#backup-save').click(); await (await attente).saveAs(fichier);
  await expect(panneau.locator('.fichier-trouve')).toBeVisible(); await page.waitForTimeout(DOUBLE); await panneau.locator('.fichier-trouve').click(); await expect(panneau).toContainText('✅');
  expect(statSync(fichier).size, 'plus gros que le plus long texte de Chrome').toBeGreaterThan(LIMITE); await page.close();

  // Un autre téléphone, tout neuf. Sa mémoire est sur le disque, comme pour une famille : en navigation privée, Chrome refuse d'écrire 400 Mo d'un coup.
  const { browserName: _, ...telephone } = testInfo.project.use; const autre = await browser.browserType().launchPersistentContext(testInfo.outputPath('telephone-neuf'), telephone); const neuf = await autre.newPage();
  const dits = []; neuf.on('dialog', (d) => { dits.push(d.message()); d.accept().catch(() => {}); });
  await openTalkGrid(neuf); await reglages(neuf); expect(Object.keys(await cartes(neuf))).toHaveLength(0);
  const depart = Date.now(); await neuf.locator('#import').setInputFiles(fichier);
  await expect.poll(() => dits.at(-1) || '', { ...long, message: 'la réponse de l’écran' }).toMatch(/Sauvegarde ajoutée|Rien n’a été changé/); const duree = Math.round((Date.now() - depart) / 1000);
  testInfo.annotations.push({ type: 'retour', description: `${duree} s` }); console.log(`${testInfo.project.name} : ${statSync(fichier).size} octets, retour en ${duree} s, ${dits.length} fenêtres`);
  expect(dits.at(-1)).toContain('✅ Sauvegarde ajoutée'); expect(dits.at(-1)).not.toContain('abîmées');
  await neuf.waitForLoadState('load'); await expect(neuf.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 60_000 });
  const apres = await cartes(neuf); for (const id of Object.keys(avant)) expect(apres[id], id).toEqual(avant[id]); expect(Object.keys(apres)).toHaveLength(FILMS);
  await autre.close();
});
