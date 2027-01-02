// La grosse sauvegarde dans l'application Android, sur un téléphone simulé. Le vrai bouton, le vrai rangement du téléphone (@capacitor/filesystem).
// Seule la feuille de partage est imitée (« l'adulte a choisi un endroit »), pour lire ce que l'écran dit ensuite. Enfant inventé, aucun réseau utile.
// APK_AVANT, APK_APRES : les deux versions. TAILLES : combien de vidéos de 15 Mo. Résultats : $SORTIE/android.json et des images.
import { _android as android } from 'playwright-core';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const PKG = 'ma.kalimati.app'; const SORTIE = process.env.SORTIE; fs.mkdirSync(SORTIE, { recursive: true }); const R = [];
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28 }).trim(); const doux = (...a) => { try { return adb(...a); } catch (e) { return `(${String(e.message).slice(0, 80)})`; } }; const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const photo = (nom) => { try { fs.writeFileSync(`${SORTIE}/${nom}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 })); } catch { /* écran occupé */ } };
// TAS : la mémoire de Java d'un téléphone modeste (par exemple 96m). L'image de Google le permet, puis le téléphone se rouvre.
if (process.env.TAS) { doux('root'); await pause(4000); doux('shell', 'setprop', 'dalvik.vm.heapgrowthlimit', process.env.TAS); doux('shell', 'stop'); await pause(4000); doux('shell', 'start'); for (let i = 0; i < 90 && doux('shell', 'getprop', 'sys.boot_completed') !== '1'; i += 1) await pause(2000); await pause(40000); }
const [device] = await android.devices(); let page; const dits = [];
const infos = { disque: doux('shell', 'df', '-h', '/data').split('\n').at(-1), telephone: device.model(), android: adb('shell', 'getprop', 'ro.build.version.release'), webview: adb('shell', 'dumpsys', 'package', 'com.google.android.webview').match(/versionName=(\S+)/)?.[1], memoire: adb('shell', 'cat', '/proc/meminfo').split('\n')[0], memoireJava: `${doux('shell', 'getprop', 'dalvik.vm.heapgrowthlimit')} / ${doux('shell', 'getprop', 'dalvik.vm.heapsize')}` }; console.log(JSON.stringify(infos));
async function ouvrir() { for (let i = 0; ; i += 1) { try { await ouvrirUneFois(); return; } catch (e) { if (i > 2) throw e; console.log(`réouverture : ${String(e.message).slice(0, 90)}`); await pause(4000); } } }
async function ouvrirUneFois() {
  adb('shell', 'am', 'force-stop', PKG); await pause(1000); let vue = null;
  for (let i = 0; i < 4 && !vue; i += 1) { doux('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`); vue = await device.webView({ pkg: PKG }, { timeout: 60_000 }).catch(() => null); }
  if (!vue) throw new Error('la page ne vient pas'); page = await vue.page(); page.setDefaultTimeout(40_000); page.on('dialog', (d) => { dits.push(d.message().replace(/\s+/g, ' ')); d.accept().catch(() => {}); }); await page.waitForLoadState('domcontentloaded');
}
const accueil = async () => { await page.locator('.home-grid .tile-talk').waitFor({ timeout: 90_000 }); await pause(2500); };
const appuyer = async (sel) => { const l = page.locator(sel).first(); await l.waitFor({ state: 'attached' }); await l.evaluate((el) => el.click()); };
// Une vidéo à la fois : tout lire ensemble demanderait plus de mémoire que l'application elle-même.
const sommesDuTelephone = (ids) => page.evaluate(async (liste) => { const db = await import(new URL('db.js', location.href).href); const l = {}; for (const id of liste) { const c = await db.getCard(id); if (c?.video) l[id] = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await c.video.arrayBuffer()))].map((o) => o.toString(16).padStart(2, '0')).join(''); } return l; }, ids);

async function essai(version, combien) {
  const r = { version, combien }; R.push(r); const nom = `${version}-${combien}`; dits.length = 0; const ids = Array.from({ length: combien }, (_, i) => `c-film-${i}`);
  try {
    doux('uninstall', PKG); adb('install', process.env[version === 'avant' ? 'APK_AVANT' : 'APK_APRES']); await ouvrir(); await pause(5000);
    await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.setSettings({ onboardingDone: true, onboardingPending: false }); await db.writesDone(); }); await page.reload(); await accueil();
    for (const id of ids) await page.evaluate(async (x) => { const db = await import(new URL('db.js', location.href).href); const o = new Uint8Array(15 * 1024 * 1024); for (let k = 0; k < o.length; k += 65536) crypto.getRandomValues(o.subarray(k, k + 65536)); await db.putCard({ id: x, cat: 'jouer', fr: `Mot ${x} é`, dr: '😀', ar: 'كَلِمَة', emoji: '🛝', order: 900, video: new Blob([o], { type: 'video/mp4' }), photo: null, audios: {} }); await db.writesDone(); }, id);
    const avant = await sommesDuTelephone(ids); r.videos = Object.keys(avant).length; await ouvrir(); await accueil(); doux('logcat', '-c');
    // Le cadenas s'ouvre comme pour un adulte : touche Espace gardée plus de trois secondes. Fermé, la sauvegarde ne se donne plus.
    await page.evaluate(async () => { const l = document.getElementById('lock'); l.focus(); const t = (quoi) => l.dispatchEvent(new KeyboardEvent(quoi, { key: ' ', code: 'Space', bubbles: true, cancelable: true })); t('keydown'); await new Promise((ok) => { setTimeout(ok, 3600); }); t('keyup'); }); await pause(800); r.cadenas = await page.evaluate(() => document.body.classList.contains('parent')); if (!r.cadenas) throw new Error('le cadenas ne s’ouvre pas');
    await page.evaluate(() => { const C = window.Capacitor; const vrai = C.nativePromise.bind(C); window.__gestes = []; window.__vrai = vrai; C.nativePromise = (p, m, o) => { window.__gestes.push(`${p}.${m}${o?.data !== undefined ? ` ${o.data.length}` : ''}`); return p === 'Share' ? Promise.resolve({ activityType: 'essai' }) : vrai(p, m, o); }; });
    await appuyer('#export'); await page.locator('#backup-panel .backup-actions .btn').first().waitFor({ state: 'attached', timeout: 240_000 }); await pause(900); const depart = Date.now(); await appuyer('#backup-panel .backup-actions .btn'); await page.locator('#backup-save').waitFor({ state: 'attached', timeout: 240_000 }); r.fabrique = `${Math.round((Date.now() - depart) / 1000)} s`; await pause(900); const ecrit = Date.now(); await appuyer('#backup-save');
    for (let i = 0; i < 240; i += 1) { const t = await page.evaluate(() => document.querySelector('#backup-panel')?.textContent || ''); if (/✅|Je l’ai trouvé|n’a pas marché|n’a été choisi/.test(t) && !/prépare/i.test(t)) break; await pause(1000); }
    r.ecriture = `${Math.round((Date.now() - ecrit) / 1000)} s`; const g = await page.evaluate(() => window.__gestes); r.gestes = [...new Set(g.map((x) => x.replace(/ \d+$/, '')))].join(' + '); r.plusLongTexte = Math.max(0, ...g.map((x) => Number(x.split(' ')[1]) || 0)); r.ecran = await page.evaluate(() => document.querySelector('#backup-panel').textContent.replace(/\s+/g, ' ').slice(0, 200)); photo(`${nom}-apres-le-bouton`);
    const lesFichiers = () => doux('shell', 'run-as', PKG, 'find', 'cache', '-name', "'kalimati-*.json'").split('\n').map((x) => x.trim()).filter((x) => /kalimati-.*json$/.test(x)).map((x) => doux('shell', 'run-as', PKG, 'stat', '-c', "'%s|%i|%Y|%n'", x));
    const vus = lesFichiers(); r.place = vus.map((x) => x.split('|')[3]).join(' , '); r.fichier = vus[0]?.split('|')[0] || 'absent'; const nomFichier = (vus[0]?.split('|')[3] || '').replace(/^cache\//, '');
    if (version === 'apres' && Number(r.fichier) > 0) { // « Je ne le trouve pas, recommencer », cette fois avec la vraie feuille de partage du téléphone.
      await page.evaluate(() => { window.__gestes = []; const C = window.Capacitor; const faux = C.nativePromise; C.nativePromise = (p, m, o) => { if (p !== 'Share') return faux(p, m, o); window.__partage = o.files[0]; window.__refus = ''; return window.__vrai(p, m, o).catch((e) => { window.__refus = String(e.message || e); throw e; }); }; });
      const encore = page.locator('#backup-panel button', { hasText: 'recommencer' }).first(); await encore.waitFor({ state: 'attached', timeout: 20_000 }); await encore.evaluate((el) => el.click()); await pause(8000); photo(`${nom}-feuille`);
      r.encore = { gestes: await page.evaluate(() => window.__gestes.map((x) => x.replace(/ \d+$/, '')).join(' + ')), refus: await page.evaluate(() => window.__refus), pareil: JSON.stringify(lesFichiers()) === JSON.stringify(vus), devant: (doux('shell', 'dumpsys', 'activity', 'activities').match(/(?:topResumedActivity|mResumedActivity)[^\n]*/) || ['?'])[0].trim().slice(0, 160) };
      doux('shell', 'input', 'keyevent', '4'); await pause(2500); r.encore.apresRetour = await page.evaluate(() => document.querySelector('#backup-panel').textContent.replace(/\s+/g, ' ').slice(0, 120));
    }
    if (Number(r.fichier) > 0) {
      // Le fichier du téléphone, relu ici vidéo par vidéo : chaque texte base64 est cherché dans le fichier, sans le garder en entier.
      const sortie = `/tmp/${nom}.json`; const f = fs.openSync(sortie, 'w'); spawnSync('adb', ['exec-out', 'run-as', PKG, 'cat', `cache/${nomFichier}`], { stdio: ['ignore', f, 'inherit'] }); fs.closeSync(f);
      const octets = fs.readFileSync(sortie); r.fini = octets.subarray(-2).toString() === ']}'; const sommes = new Set(Object.values(avant)); let bons = 0; const debut = Buffer.from(';base64,'); for (let i = octets.indexOf(debut); i >= 0; i = octets.indexOf(debut, i + 8)) { const fin = octets.indexOf(0x22, i); if (sommes.has(createHash('sha256').update(Buffer.from(octets.subarray(i + 8, fin).toString('latin1'), 'base64')).digest('hex'))) bons += 1; }
      r.dansLeFichier = `${bons} sur ${combien}`; fs.rmSync(sortie);
      // Le retour : les cartes partent du téléphone, puis reviennent du fichier.
      await page.evaluate(async (liste) => { const db = await import(new URL('db.js', location.href).href); for (const id of liste) await db.deleteCard(id); await db.writesDone(); }, ids); r.restent = Object.keys(await sommesDuTelephone(ids)).length; dits.length = 0;
      // Le fichier est donné par son adresse sur le téléphone, comme quand l'adulte le choisit : il n'est pas recopié dans la page.
      const cdp = await page.context().newCDPSession(page); const { result } = await cdp.send('Runtime.evaluate', { expression: "document.querySelector('#import')" }); await cdp.send('DOM.setFileInputFiles', { files: [`/data/data/${PKG}/cache/${nomFichier}`], objectId: result.objectId });
      for (let i = 0; i < 300 && !dits.some((d) => /Sauvegarde ajoutée|Rien n’a été changé/.test(d)); i += 1) await pause(1000);
      r.retour = (dits.at(-1) || 'rien').slice(0, 160); photo(`${nom}-retour`); await pause(4000); await accueil(); const apres = await sommesDuTelephone(ids); r.revenues = `${ids.filter((id) => apres[id] && apres[id] === avant[id]).length} sur ${combien}`;
    }
  } catch (e) { r.arret = String(e.message).replace(/\s+/g, ' ').slice(0, 220); photo(`${nom}-arret`); }
  r.journal = doux('logcat', '-d').split('\n').filter((l) => /OutOfMemory|FATAL EXCEPTION|Render process|renderer.*(crash|gone|kill)|lowmemorykiller.*kalimati|am_crash/i.test(l)).slice(0, 6).map((l) => l.slice(0, 200)); r.vivante = Boolean(doux('shell', 'pidof', PKG).match(/^\d/)); console.log(JSON.stringify(r)); fs.writeFileSync(`${SORTIE}/android.json`, JSON.stringify({ infos, essais: R }, null, 1));
}
for (const combien of process.env.TAILLES.split(',').map(Number)) for (const version of ['avant', 'apres']) await essai(version, combien);
await device.close().catch(() => {}); process.exit(0);
