// Contrôle (jamais à fusionner) : le dossier d'un enfant inventé passe de la 11.15 à la 11.18 sur un téléphone Android simulé.
// Une photo mise par la vraie fenêtre de carte, une voix enregistrée au micro, un vrai son gardé comme voix, les mots dits, un essai de jeu.
// Tout est comparé octet par octet, avant, après, puis en mode avion. Puis le doigt qui glisse, cadenas fermé, ouvert, et « Je montre ».
import { _android as android } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PKG = 'ma.kalimati.app'; const IMAGES = process.env.IMAGES || '/tmp/images-dossier'; mkdirSync(IMAGES, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8' }).trim(); const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const resultats = []; const note = (ok, quoi, detail = '') => { resultats.push({ ok, quoi, detail }); console.log(`${ok ? 'RÉUSSI' : 'ÉCHEC '} ${quoi}${detail ? ` — ${detail}` : ''}`); };
const dire = (t) => console.log(`LIGNE ${t}`); let n = 0;
const photo = (nom) => { n += 1; writeFileSync(join(IMAGES, `${String(n).padStart(2, '0')}-${nom}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 })); };
const [device] = await android.devices(); if (!device) throw new Error('aucun téléphone simulé');
dire(`téléphone ${device.model()} · Android ${adb('shell', 'getprop', 'ro.build.version.release')} · WebView ${adb('shell', 'dumpsys', 'package', 'com.google.android.webview').match(/versionName=(\S+)/)?.[1] || '?'}`);
const fermerMessages = () => { try { adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS'); } catch { /* rien */ } };

let page; let coin = [0, 0];
async function ouvrir() {
  fermerMessages(); adb('shell', 'am', 'force-stop', PKG); await pause(1000); let vue = null;
  for (let i = 0; i < 4 && !vue; i += 1) { console.log(adb('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`).replace(/\s+/g, ' ')); vue = await device.webView({ pkg: PKG }, { timeout: 60_000 }).catch(() => null); if (!vue) { dire(`ouverture ${i + 1} : pas de page ; ${adb('logcat', '-d', '-b', 'crash').split('\n').slice(-12).join(' | ').slice(0, 1200)}`); photo(`pas-de-page-${i + 1}`); } }
  if (!vue) throw new Error('la page ne vient pas'); page = await vue.page(); page.setDefaultTimeout(25_000); await page.waitForLoadState('domcontentloaded');
}
const accueil = async () => { await page.locator('.home-grid .tile-talk').waitFor({ timeout: 60_000 }); await pause(2500); };
// La place de la page à l'écran. Android ne sait la lire que si l'écran est calme : on réessaie, puis on la demande à l'activité elle-même.
async function placer() {
  if (coin.lu) return;
  for (let i = 0; i < 6; i += 1) { try { adb('shell', 'uiautomator', 'dump', '/sdcard/ecran.xml'); const vue = [...adb('shell', 'cat', '/sdcard/ecran.xml').matchAll(/<node [^>]*>/g)].map((m) => m[0]).find((nd) => /class="android\.webkit\.WebView"/.test(nd)); if (vue) { coin = vue.match(/bounds="\[(\d+),(\d+)\]/).slice(1).map(Number); coin.lu = true; dire(`page posée à ${coin} (essai ${i + 1})`); return; } } catch { /* écran pas calme */ } await pause(1500); }
  const ligne = adb('shell', 'dumpsys', 'activity', 'top').split('\n').find((l) => /CapacitorWebView\{/.test(l)) || ''; const lu = ligne.match(/ (\d+),(\d+)-(\d+),(\d+)/); if (!lu) throw new Error('place de la page introuvable'); coin = [Number(lu[1]), Number(lu[2])]; coin.lu = true; dire(`page posée à ${coin}, lu dans l'activité : ${ligne.trim().slice(0, 140)}`);
}
const milieu = async (lieu) => { const b = await lieu.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, d: devicePixelRatio, mot: el.textContent.trim().slice(0, 20) }; }); return { x: Math.round(coin[0] + b.x * b.d), y: Math.round(coin[1] + b.y * b.d), mot: b.mot }; };
const toucher = async (lieu) => { const p = await milieu(lieu); adb('shell', 'input', 'tap', String(p.x), String(p.y)); return p; };
const carte = (id) => page.locator(`main .grid button.card[data-card-id="${id}"]`).filter({ visible: true }).first();
const parler = async () => { await page.locator('#spaces [data-space="talk"]').evaluate((el) => el.click()); await carte('c-base-je-veux').waitFor(); await pause(1500); await placer(); };
const cadenas = async () => { const p = await milieu(page.locator('#lock')); adb('shell', 'input', 'swipe', String(p.x), String(p.y), String(p.x), String(p.y), '4000'); await page.waitForFunction(() => document.body.classList.contains('parent'), null, { timeout: 10_000 }); await pause(1200); };

// Tout le dossier, avec l'empreinte de chaque photo et de chaque voix.
const lire = () => page.evaluate(async () => {
  const db = await import(new URL('db.js', location.href).href); await (await import(new URL('modules/utterance-log.js', location.href).href)).flushUtteranceLogs(); await db.writesDone();
  const empreinte = async (b) => (b ? `${b.type} ${b.size} ${[...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 20)}` : null);
  const cartes = await db.getAllCards(); const choisies = {};
  for (const c of cartes.filter((x) => x.photo || Object.values(x.audios || {}).some(Boolean))) { const voix = {}; for (const [l, b] of Object.entries(c.audios || {})) if (b) voix[l] = await empreinte(b); choisies[c.id] = { fr: c.fr, photo: await empreinte(c.photo), voix }; }
  return { nombre: cartes.length, choisies, mots: (await db.getAllUtteranceLogs()).sort((a, b) => (a.id < b.id ? -1 : 1)), essais: (await db.getAllTrials()).sort((a, b) => (a.id < b.id ? -1 : 1)), reglage: await db.getSetting('essaiDossier'), journal: await db.getSetting('utteranceJournalEnabled') };
});
// La photo se voit sur sa carte, et chaque voix de la famille se joue vraiment jusqu'au bout.
const seVoitEtSEntend = (id) => page.evaluate(async (carteId) => {
  const db = await import(new URL('db.js', location.href).href); const images = [...document.querySelectorAll(`main .grid button.card[data-card-id="${carteId}"] img`)].map((i) => `${i.src.slice(0, 5)} ${i.naturalWidth}`);
  const voix = {}; for (const c of (await db.getAllCards()).filter((x) => Object.values(x.audios || {}).some(Boolean))) for (const [l, b] of Object.entries(c.audios)) { if (!b) continue;
    const a = new Audio(URL.createObjectURL(b)); voix[`${c.id} ${l}`] = await new Promise((r) => { a.onended = () => r(`jouée jusqu'au bout, ${a.currentTime.toFixed(2)} s`); a.onerror = () => r(`ERREUR ${a.error?.code}`); setTimeout(() => r(`pas finie, ${a.currentTime} s sur ${a.duration}`), 15_000); a.play().catch((e) => r(`ERREUR ${e.name}`)); }); }
  return { images, voix };
}, id);

// Un vrai doigt d'Android, posé sur une carte, qui monte.
async function glisser(nom, exige) {
  await page.evaluate(() => { document.querySelectorAll('#view, .board-scroll').forEach((el) => { el.scrollTop = 0; }); }); await pause(500);
  const etat = () => page.evaluate(() => ({ page: Math.round(document.querySelector('#view').scrollTop + scrollY), grille: Math.round(document.querySelector('.talk .board-scroll')?.scrollTop || 0), resteGrille: ((z) => (z ? z.scrollHeight - z.clientHeight : 0))(document.querySelector('.talk .board-scroll')), reste: Math.round(document.querySelector('#view').scrollHeight - document.querySelector('#view').clientHeight), mots: document.querySelectorAll('#strip-cards button.card').length, fenetre: document.querySelectorAll('dialog[open]').length }));
  const p = await milieu(page.locator('main .grid button.card').filter({ visible: true }).nth(5)); const avant = await etat();
  adb('shell', 'input', 'swipe', String(p.x), String(p.y), String(p.x), String(Math.max(coin[1] + 250, p.y - 650)), '500'); await pause(1500);
  const apres = await etat(); photo(nom.replace(/[^\p{L}\d]+/gu, '-')); const monte = apres.page + apres.grille > avant.page + avant.grille + 40; const bon = monte && apres.mots === avant.mots && apres.fenetre === 0;
  const detail = `doigt sur « ${p.mot} » ; page ${avant.page} → ${apres.page} (peut monter de ${avant.reste}), grille ${avant.grille} → ${apres.grille} (peut monter de ${avant.resteGrille}), mots ${avant.mots} → ${apres.mots}, fenêtres ${apres.fenetre}`;
  if (exige) note(bon, `glissement, ${nom}`, detail); else dire(`glissement, ${nom} : ${bon ? 'BON' : 'NE MONTE PAS'} — ${detail}`);
}
const montrer = async () => { await page.locator('.model-toggle').first().evaluate((el) => el.click()); await pause(1200); await placer(); };
// « Je montre » n'a de bouton que cadenas fermé, dans « Options adultes » : cadenas ouvert, l'adulte montre déjà.
async function lesTroisGlissements(version, exige) {
  await parler(); await glisser(`${version}, cadenas fermé`, exige); await montrer(); await page.locator('.talk.modeling').waitFor(); await glisser(`${version}, Je montre, cadenas fermé`, exige); await montrer();
  await cadenas(); await parler(); await glisser(`${version}, cadenas ouvert`, exige); await page.locator('#lock').evaluate((el) => el.click()); await pause(1000);
}

try {
  await pause(Number(process.env.CALME || 0) * 1000); adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1'); try { adb('uninstall', PKG); } catch { /* pas encore là */ }
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable'); adb('install', process.env.APK_1115);
  for (const p of ['RECORD_AUDIO', 'CAMERA']) adb('shell', 'pm', 'grant', PKG, `android.permission.${p}`);
  await ouvrir(); await page.waitForFunction(() => document.readyState === 'complete' && document.body.innerText.trim().length > 20, null, { timeout: 60_000 }); await pause(3000);
  await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.setSettings({ onboardingDone: true, onboardingPending: false, essaiDossier: 'enfant inventé, 11.15' }); await db.writesDone(); });
  await page.reload(); await accueil(); dire(`avant : ${(await page.locator('.app-version').first().textContent()).trim()}`);

  if (process.env.PARTIE === 'repete') {
    const serie = async (version) => { for (let ouverture = 1; ouverture <= 4; ouverture += 1) { await ouvrir(); await accueil(); await parler();
      await page.evaluate(() => { window.__redessins = []; new MutationObserver((l) => { for (const m of l) if (m.target.id === 'view') window.__redessins.push(Math.round(performance.now())); }).observe(document.querySelector('#view'), { childList: true }); });
      for (let geste = 1; geste <= 4; geste += 1) {
        await page.evaluate(() => { const z = document.querySelector('.talk .board-scroll'); z.scrollTop = 0; window.__haut = 0; window.__zone = z; window.__evs = []; z.addEventListener('scroll', () => { window.__haut = Math.max(window.__haut, z.scrollTop); }); for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) document.addEventListener(t, () => { const e = window.__evs; if (e.at(-1)?.[0] === t) e.at(-1)[1] += 1; else e.push([t, 1, Math.round(performance.now())]); }, { capture: true, passive: true }); }); await pause(400);
        const p = await milieu(page.locator('main .grid button.card').filter({ visible: true }).nth(5)); adb('shell', 'input', 'swipe', String(p.x), String(p.y), String(p.x), String(p.y - 650), '500'); await pause(1500);
        const lu = await page.evaluate(() => { const z = document.querySelector('.talk .board-scroll'); return { haut: Math.round(z.scrollTop), plusHaut: Math.round(window.__haut), reste: z.scrollHeight - z.clientHeight, memeZone: z === window.__zone, redessins: window.__redessins.splice(0), doigt: window.__evs.map(([t, k, q]) => `${t}×${k}@${q}`).join(' '), age: Math.round(performance.now()), mots: document.querySelectorAll('#strip-cards button.card').length }; });
        dire(`répété ${version}, ouverture ${ouverture}, geste ${geste} : ${JSON.stringify(lu)}`); if (lu.haut < lu.reste - 3 && lu.haut < 60) photo(`${version}-${ouverture}-${geste}`); } } };
    await serie('11.15'); adb('shell', 'am', 'force-stop', PKG); adb('install', '-r', process.env.APK_1118); await serie('11.18'); throw new Error('FIN');
  }
  if (process.env.PARTIE === 'glissement') {
    await lesTroisGlissements('11.15', false); adb('shell', 'am', 'force-stop', PKG); adb('install', '-r', process.env.APK_1118); await ouvrir(); await accueil(); dire(`après : ${(await page.locator('.app-version').first().textContent()).trim()}`); await lesTroisGlissements('11.18', true); throw new Error('FIN');
  }
  // Les mots dits : le journal allumé, trois cartes touchées par un vrai doigt, puis ▶.
  await page.evaluate(async () => { await (await import(new URL('modules/utterance-log.js', location.href).href)).setUtteranceJournalEnabled(true); });
  await parler(); for (const id of ['c-base-je-veux', 'c-base-encore', 'c-base-merci']) { if (await carte(id).count()) { await toucher(carte(id)); await pause(1200); } }
  await toucher(page.locator('#btn-play')); await pause(3500);

  // La photo et la voix, par la vraie fenêtre de la carte.
  await cadenas(); await parler(); const cible = 'c-base-aide-moi'; const vraie = await carte(cible).count() ? cible : await page.locator('main .grid button.card').filter({ visible: true }).nth(5).getAttribute('data-card-id');
  await toucher(carte(vraie)); await page.locator('#ed-save').waitFor(); await pause(1200);
  await page.locator('#ed-gallery').setInputFiles({ name: 'photo-inventee.jpg', mimeType: 'image/jpeg', buffer: readFileSync(new URL('photo-inventee.jpg', import.meta.url)) });
  await page.waitForFunction(() => document.querySelector('#ed-photo img')?.naturalWidth > 0, null, { timeout: 30_000 });
  const micro = page.locator('.ed-voice[data-lang="fr"]'); await micro.locator('[data-act="rec"]').evaluate((el) => el.click()); await pause(3500); photo('11.15-micro'); await micro.locator('[data-act="rec"]').evaluate((el) => el.click()); await pause(2500);
  dire(`micro simulé : ${(await micro.innerText()).replace(/\s+/g, ' ')} · ${await page.locator('#ed-error').innerText()}`); photo('11.15-fenetre-de-la-carte');
  await page.locator('#ed-save').evaluate((el) => el.click()); await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 20_000 }); await pause(1500);
  // Un vrai son de Kalimati, gardé comme voix de la famille sur une carte neuve ; et un essai de jeu.
  await page.evaluate(async (son) => { const db = await import(new URL('db.js', location.href).href); const modele = await db.getCard('c-base-je-veux'); const b = new Blob([Uint8Array.from(atob(son), (c) => c.charCodeAt(0))], { type: 'audio/mpeg' });
    await db.putCard({ ...modele, id: 'c-essai-voix', wordId: 'c-essai-voix', fr: 'Carte inventée', audios: { fr: b, ar: b } });
    await db.addTrial({ id: 'essai-invente', goalId: 'B.1', result: 'plus', prompt: null, item: 'x', ts: 1766700000000, day: '2025-12-25', week: '2025-W52', meta: {} }); await db.writesDone(); }, readFileSync(process.env.SON).toString('base64'));
  const avant = await lire(); dire(`avant : ${JSON.stringify({ nombre: avant.nombre, choisies: avant.choisies, mots: avant.mots.map((m) => m.wordIds.join('+')), essais: avant.essais.length })}`);
  note(Boolean(avant.choisies[vraie]?.photo), '11.15 : photo gardée par la vraie fenêtre', avant.choisies[vraie]?.photo || 'aucune');
  note(Boolean(avant.choisies[vraie]?.voix.fr), '11.15 : voix enregistrée au micro du téléphone simulé', avant.choisies[vraie]?.voix.fr || 'aucune');
  note(avant.mots.length > 0, '11.15 : mots dits écrits dans le journal', `${avant.mots.length} lignes`);

  adb('shell', 'am', 'force-stop', PKG); note(/Success/.test(adb('install', '-r', process.env.APK_1118)), 'mise à jour 11.15 → 11.18 acceptée par Android');
  await ouvrir(); await accueil(); const version = (await page.locator('.app-version').first().textContent()).trim(); note(/11\.18/.test(version), 'la 11.18 s’ouvre sur l’accueil', version);
  const comparer = (apres, quand) => { const pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    note(pareil(avant.choisies, apres.choisies), `${quand} : photos et voix pareilles, octet par octet`, JSON.stringify(apres.choisies));
    const manquent = avant.mots.filter((m) => !apres.mots.some((x) => pareil(x, m))); note(manquent.length === 0, `${quand} : mots dits tous là`, `${avant.mots.length} avant, ${apres.mots.length} après, ${manquent.length} perdu`);
    note(pareil(avant.essais, apres.essais), `${quand} : essai de jeu pareil`, `${apres.essais.length}`); note(apres.nombre === avant.nombre && apres.reglage === avant.reglage && apres.journal === avant.journal, `${quand} : cartes et réglages pareils`, `${avant.nombre} cartes avant, ${apres.nombre} après`); };
  comparer(await lire(), 'après la mise à jour'); await parler(); photo('11.18-parler-photo-de-la-famille');
  const entendu = await seVoitEtSEntend(vraie); note(entendu.images.some((i) => /^blob: [1-9]/.test(i)), 'la photo se voit sur sa carte', entendu.images.join(', '));
  const micros = Object.entries(entendu.voix); note(micros.length >= 2 && micros.every(([, v]) => v.startsWith('jouée')), 'chaque voix de la famille se joue jusqu’au bout', JSON.stringify(entendu.voix));

  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable'); try { adb('shell', 'svc', 'wifi', 'disable'); adb('shell', 'svc', 'data', 'disable'); } catch { /* déjà coupé */ } await pause(5000);
  let coupe = false; try { adb('shell', 'ping', '-c', '1', '-W', '3', '8.8.8.8'); } catch { coupe = true; } note(coupe, 'mode avion : réseau coupé');
  await ouvrir(); await accueil(); comparer(await lire(), 'mode avion'); await parler(); const avion = await seVoitEtSEntend(vraie); photo('11.18-mode-avion');
  note(avion.images.some((i) => /^blob: [1-9]/.test(i)) && Object.values(avion.voix).every((v) => v.startsWith('jouée')), 'mode avion : photo vue, voix jouées', JSON.stringify(avion));
} catch (e) { if (e?.message !== 'FIN') { note(false, 'déroulé de l’essai', String((e && e.stack) || e).split('\n').slice(0, 6).join(' ')); try { photo('erreur'); } catch { /* rien */ } } } finally {
  try { adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable'); } catch { /* rien */ } await device.close().catch(() => {});
}
writeFileSync(join(IMAGES, 'resultats.md'), `${resultats.map((r) => `- ${r.ok ? '✅' : '❌'} ${r.quoi}${r.detail ? ` — ${r.detail}` : ''}`).join('\n')}\n`);
process.exit(resultats.every((r) => r.ok) ? 0 : 1);
