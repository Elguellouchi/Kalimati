// gros-lire.cjs <adresse> <nom> <dossier> <moteur> [fichier] : une très grosse sauvegarde rouverte par le vrai chemin de l'écran.
// Avec un fichier : il vient du disque, et la mémoire gardée est sur le disque, comme sur un téléphone. Sans fichier : la page le fabrique elle-même
// (les vieux moteurs de Playwright ne savent pas donner un fichier de plus de 50 Mo).
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
(async () => {
  const [adresse, nom, dossier, moteur, fichier] = process.argv.slice(2); fs.mkdirSync(dossier, { recursive: true }); const R = { nom, moteur, dits: [], erreurs: [] };
  const rendre = (code) => { fs.writeFileSync(`${dossier}/${nom}.json`, JSON.stringify(R, null, 1)); console.log(JSON.stringify(R)); process.exit(code); };
  setTimeout(() => { R.erreurs.push('trop long'); rendre(0); }, 280000);
  const reglage = { viewport: { width: 390, height: 664 }, locale: 'fr-FR' }; let ctx; let nav;
  if (fichier) { ctx = await pw[moteur].launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'tel-')), reglage); R.version = ctx.browser()?.version() || ''; } else { nav = await pw[moteur].launch(); R.version = nav.version(); ctx = await nav.newContext(reglage); }
  const page = await ctx.newPage(); page.on('dialog', (d) => { R.dits.push(d.message().replace(/\s+/g, ' ').slice(0, 260)); d.accept().catch(() => {}); });
  page.on('pageerror', (e) => R.erreurs.push(String(e.message).slice(0, 200))); page.on('crash', () => { R.erreurs.push('LA PAGE EST TOMBÉE'); rendre(0); });
  const fini = () => R.dits.some((d) => /Sauvegarde ajoutée|Rien n’a été changé/.test(d));
  try {
    await page.goto(adresse); await page.waitForSelector('.home-grid .tile-talk', { state: 'visible', timeout: 40000 }); await page.waitForTimeout(3000); let sommes; const debut = () => { R.debut = Date.now(); };
    if (fichier) { sommes = JSON.parse(fs.readFileSync(`${fichier}.sommes`)); R.taille = fs.statSync(fichier).size; debut(); await page.setInputFiles('#import', fichier); }
    else {
      const r = await page.evaluate(async () => {
        const B = await import('/backup.js'); const cards = []; const sommes = {}; const hex = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))).map((o) => o.toString(16).padStart(2, '0')).join('');
        for (let i = 0; i < 27; i += 1) { const o = new Uint8Array(15 * 1024 * 1024); for (let k = 0; k < o.length; k += 65536) crypto.getRandomValues(o.subarray(k, k + 65536)); const video = new Blob([o], { type: 'video/mp4' }); sommes[`c-film-${i}`] = await hex(video); cards.push({ id: `c-film-${i}`, cat: 'jouer', fr: `Mot ${i} é`, dr: `كلمة ${i} 😀`, ar: 'كَلِمَة', emoji: '🛝', order: 900 + i, video, photo: null, audios: {} }); }
        window.leFichier = await B.buildBackupFile({ cards, includeMedia: true }); let unTexte = 'oui'; try { const t = await window.leFichier.text(); unTexte = `${t.length} lettres`; } catch (e) { unTexte = `non : ${e.name} ${String(e.message).slice(0, 80)}`; }
        return { sommes, taille: window.leFichier.size, unTexte };
      });
      ({ sommes } = r); R.taille = r.taille; R.enUnSeulTexte = r.unTexte; debut(); page.evaluate(() => { document.querySelector('#import').onchange({ target: { files: [window.leFichier], value: '' } }); }).catch(() => {});
    }
    while (!fini()) await new Promise((r) => { setTimeout(r, 200); });
    R.secondes = Math.round((Date.now() - R.debut) / 100) / 10; delete R.debut; R.etape = 'revenue'; await page.waitForTimeout(3000); await page.waitForSelector('.home-grid .tile-talk', { state: 'visible', timeout: 40000 }); R.etape = 'rouverte';
    // Une vidéo à la fois : tout lire ensemble demanderait plus de mémoire que l'application elle-même.
    const lues = {}; for (const id of Object.keys(sommes)) Object.assign(lues, await page.evaluate(async (x) => { const db = await import('/db.js'); const l = {}; const c = await db.getCard(x); if (c && c.video) l[c.id] = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await c.video.arrayBuffer()))).map((o) => o.toString(16).padStart(2, '0')).join(''); return l; }, id));
    R.identiques = `${Object.keys(sommes).filter((k) => lues[k] === sommes[k]).length} sur ${Object.keys(sommes).length}`;
  } catch (e) { R.erreurs.push(`arrêt : ${e.message.slice(0, 300)}`); }
  rendre(0);
})().catch((e) => { console.error(e); process.exit(1); });
