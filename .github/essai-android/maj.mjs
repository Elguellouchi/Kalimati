// Essai de mise à jour Android : 11.12 installée, un enfant inventé, puis 11.15 par-dessus.
// Téléphone Android simulé chez GitHub. On regarde : le dossier reste, « Je veux » est écrit une fois, mode avion.
// Les deux versions sont fabriquées ici en « debug », avec l'inspection de la page allumée pour cet essai seulement.
import { _android as android } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const PKG = 'ma.kalimati.app';
const [APK_ANCIEN, APK_NOUVEAU] = [process.env.APK_1112, process.env.APK_1115];
const IMAGES = process.env.IMAGES || '/tmp/images-essai';
mkdirSync(IMAGES, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8' }).trim();
const resultats = [];
const note = (ok, quoi, detail = '') => { resultats.push({ ok, quoi, detail }); console.log(`${ok ? 'RÉUSSI' : 'ÉCHEC '} ${quoi}${detail ? ' — ' + detail : ''}`); };
let n = 0;
const photo = (nom) => { try { execFileSync('adb', ['shell', 'am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS']); } catch { /* rien */ } writeFileSync(join(IMAGES, `${String(++n).padStart(2, '0')}-${nom}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'])); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const [device] = await android.devices();
if (!device) throw new Error('aucun téléphone simulé');
console.log('Téléphone :', device.model(), '· Android', adb('shell', 'getprop', 'ro.build.version.release'),
  '· WebView', adb('shell', 'dumpsys', 'package', 'com.google.android.webview').match(/versionName=(\S+)/)?.[1] || '?');

const fermerMessages = () => { try { adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS'); } catch { /* rien */ } };
async function ouvrir() {
  fermerMessages();
  adb('shell', 'am', 'force-stop', PKG);
  await pause(1000);
  adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1');
  const vue = await device.webView({ pkg: PKG }, { timeout: 90_000 });
  const page = await vue.page();
  await page.waitForLoadState('domcontentloaded');
  return page;
}
// La page interdit le code fabriqué à la volée (règle de sécurité « script-src 'self' ») : chaque lecture est une vraie fonction.
// Comme tools/e2e/parler-une-phrase.spec.mjs : la phrase de la barre, écrite ailleurs à l'écran ?
function phraseRepetee() {
  const visible = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight; };
  const texte = (t) => t.replace(/[\u0640\u064B-\u065F\u0670]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const bande = [...document.querySelectorAll('#strip-cards .label')].map((n) => n.textContent.replace(/\s+/g, ' ').trim());
  const phrase = texte(bande.join(' '));
  const repetee = !phrase ? [] : [...document.querySelectorAll('body *')]
    .filter((el) => !el.closest('#strip, .grid, .talk-rail, .suggest-row, script, style') && [...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()))
    .filter((el) => texte(el.textContent).includes(phrase) && visible(el)).map((el) => `${el.tagName}.${el.className} « ${el.textContent.trim()} »`);
  const images = [...document.querySelectorAll('main .grid button.card img')].filter(visible);
  return { bande, repetee, images: images.length, imagesCassees: images.filter((i) => i.complete && i.naturalWidth === 0).length };
}
async function parlerJeVeux(page, nom) {
  await page.locator('.home-grid .tile-talk').dispatchEvent('click');
  await page.locator('main .grid button.card[data-card-id="c-base-je-veux"]').first().waitFor({ timeout: 20_000 });
  const toutes = page.locator('main .grid button.card[data-card-id="c-base-je-veux"]');
  await toutes.filter({ visible: true }).first().waitFor({ timeout: 20_000 });
  await pause(1500);
  // Un vrai toucher d'Android, au milieu de la carte que l'écran montre (comme un doigt), sans passer par la page.
  fermerMessages();
  adb('shell', 'uiautomator', 'dump', '/sdcard/ecran.xml');
  const xml = adb('shell', 'cat', '/sdcard/ecran.xml');
  // La page n'est pas lue par Android : on prend la place de la WebView à l'écran, puis la carte dans la page.
  const vueWeb = [...xml.matchAll(/<node [^>]*>/g)].map((m) => m[0]).find((nd) => /class="android\.webkit\.WebView"/.test(nd));
  const boite = await toutes.filter({ visible: true }).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, dpr: devicePixelRatio }; });
  let comment = 'doigt (input tap)';
  if (vueWeb) {
    const [x1, y1] = vueWeb.match(/bounds="\[(\d+),(\d+)\]/).slice(1).map(Number);
    const x = Math.round(x1 + boite.x * boite.dpr); const y = Math.round(y1 + boite.y * boite.dpr);
    adb('shell', 'input', 'tap', String(x), String(y));
    comment += ` à ${x},${y}`;
  } else {
    comment = 'Playwright (WebView introuvable pour Android)';
    await toutes.filter({ visible: true }).first().click({ force: true });
  }
  console.log(`${nom} : « Je veux » touché par ${comment}`);
  await page.waitForFunction(() => document.querySelectorAll('#strip-cards button.card').length === 1, null, { timeout: 10_000 });
  await pause(800);
  const lu = await page.evaluate(phraseRepetee);
  photo(nom);
  return lu;
}

try {
  // 1. La 11.12, comme chez les testeurs aujourd'hui.
  // Le téléphone simulé est lent : Android y affiche parfois « Pixel Launcher isn't responding » par-dessus tout.
  // Ce message vient du lanceur d'Android, pas de Kalimati : on le cache pour qu'il ne gêne pas les touchers.
  adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1');
  try { adb('uninstall', PKG); } catch { /* pas encore là */ }
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable');
  console.log(adb('install', APK_ANCIEN));
  let page = await ouvrir();
  await page.waitForFunction(() => document.readyState === 'complete' && document.body && document.body.innerText.trim().length > 20, null, { timeout: 60_000 });
  await pause(3000);
  photo('11.12-premiere-ouverture');
  // Premier démarrage passé par la base (pas par les écrans), puis un enfant inventé : une carte à lui, un réglage, une phrase dite.
  await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.setSettings({ onboardingDone: true, onboardingPending: false }); await db.writesDone(); });
  await page.reload();
  await page.locator('.home-grid .tile-talk').waitFor({ timeout: 60_000 });
  const versionAvant = (await page.locator('.app-version').first().textContent()).trim();
  note(/11\.12/.test(versionAvant), '11.12 installée', versionAvant);
  await page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const base = await db.getCard('c-base-je-veux');
    await db.putCard({ ...base, id: 'c-essai-enfant', essai: 'dossier-de-Yanis-11.12' });
    await db.setSetting('essaiDossier', 'Yanis, enfant inventé, 11.12');
    await db.writesDone();
  });
  const lu1112 = await parlerJeVeux(page, '11.12-parler-je-veux');
  await page.locator('#btn-play').click().catch(() => {});
  await pause(1500);
  const avant2 = await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.writesDone(); return { cartes: (await db.getAllCards()).length, journal: (await db.getAllUtteranceLogs()).length }; });
  console.log('Avant la mise à jour :', JSON.stringify(avant2), '· 11.12, « Je veux » écrit ailleurs :', lu1112.repetee.length, 'fois');

  // 2. La 11.15 par-dessus, sans rien effacer.
  adb('shell', 'am', 'force-stop', PKG);
  const sortie = adb('install', '-r', APK_NOUVEAU);
  note(/Success/.test(sortie), 'mise à jour 11.12 → 11.15 acceptée par Android', sortie.split('\n').pop());
  page = await ouvrir();
  await page.locator('.home-grid .tile-talk').waitFor({ timeout: 60_000 });
  await pause(3000);
  photo('11.15-accueil-apres-mise-a-jour');
  const versionApres = (await page.locator('.app-version').first().textContent()).trim();
  note(/11\.15/.test(versionApres), 'la 11.15 s’ouvre sur l’accueil, sans premier démarrage', versionApres);
  const apres = await page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const carte = await db.getCard('c-essai-enfant');
    return { reglage: await db.getSetting('essaiDossier'), carte: (carte && carte.essai) || null, fait: await db.getSetting('onboardingDone'),
             cartes: (await db.getAllCards()).length, journal: (await db.getAllUtteranceLogs()).length };
  });
  note(apres.reglage === 'Yanis, enfant inventé, 11.12', 'dossier gardé : réglage de l’enfant', String(apres.reglage));
  note(apres.carte === 'dossier-de-Yanis-11.12', 'dossier gardé : carte de l’enfant', String(apres.carte));
  note(apres.cartes >= avant2.cartes, 'dossier gardé : nombre de cartes', `${avant2.cartes} avant, ${apres.cartes} après`);
  note(apres.journal >= avant2.journal, 'dossier gardé : mots dits', `${avant2.journal} avant, ${apres.journal} après`);
  const lu1115 = await parlerJeVeux(page, '11.15-parler-je-veux');
  note(lu1115.bande.length === 1 && lu1115.repetee.length === 0, '« Je veux » écrit une seule fois, dans la barre', JSON.stringify(lu1115.repetee));

  // 3. Mode avion : on ferme et on rouvre.
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable');
  try { adb('shell', 'svc', 'wifi', 'disable'); adb('shell', 'svc', 'data', 'disable'); } catch { /* déjà coupé */ }
  await pause(5000);
  let reseau = 'coupé';
  try { adb('shell', 'ping', '-c', '1', '-W', '3', '8.8.8.8'); reseau = 'ENCORE LÀ'; } catch { /* pas de réponse : bien */ }
  note(adb('shell', 'settings', 'get', 'global', 'airplane_mode_on') === '1' && reseau === 'coupé', 'mode avion allumé, réseau coupé (ping sans réponse)', reseau);
  page = await ouvrir();
  await page.locator('.home-grid .tile-talk').waitFor({ timeout: 60_000 });
  const horsLigne = await page.evaluate(() => navigator.onLine);
  photo('11.15-mode-avion-accueil');
  const luAvion = await parlerJeVeux(page, '11.15-mode-avion-parler');
  note(luAvion.bande.length === 1 && luAvion.repetee.length === 0, 'mode avion : Parler s’ouvre et « Je veux » s’écrit une fois', `navigator.onLine=${horsLigne}`);
  console.log(`Mode avion : navigator.onLine=${horsLigne} (renseignement seulement : le réseau est coupé, vérifié par ping)`);
  note(luAvion.images > 0 && luAvion.imagesCassees === 0, 'mode avion : images des cartes affichées', `${luAvion.images} images, ${luAvion.imagesCassees} cassées`);
  const apresAvion = await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); return db.getSetting('essaiDossier'); });
  note(apresAvion === 'Yanis, enfant inventé, 11.12', 'mode avion : dossier toujours là');
} catch (e) {
  note(false, 'déroulé de l’essai', String(e && e.message || e).split('\n')[0]);
  try { photo('erreur'); } catch { /* rien */ }
} finally {
  try { adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable'); adb('shell', 'svc', 'wifi', 'enable'); } catch { /* rien */ }
  await device.close().catch(() => {});
}
const lignes = resultats.map((r) => `- ${r.ok ? '✅' : '❌'} ${r.quoi}${r.detail ? ' — ' + r.detail : ''}`).join('\n');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Mise à jour Android 11.12 → 11.15\n\n${lignes}\n`);
writeFileSync(join(IMAGES, 'resultats.md'), lignes + '\n');
process.exit(resultats.every((r) => r.ok) ? 0 : 1);
