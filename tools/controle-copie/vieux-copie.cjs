// La sauvegarde sur un vrai moteur Safari d'avant (anciennes images de Playwright), à 320 points. Usage : node vieux-copie.cjs <adresse> <nom> <dossier>
const { webkit } = require('playwright'); const fs = require('fs');
(async () => {
  const [adresse, nom, dossier] = process.argv.slice(2); fs.mkdirSync(dossier, { recursive: true });
  const nav = await webkit.launch(); const R = { nom, moteur: nav.version(), langues: {} }; const erreurs = [];
  for (const [l, r] of [['fr', { lang: 'fr' }], ['dr', { lang: 'dr', darijaScript: 'arabe' }]]) {
    const ctx = await nav.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fr-FR', acceptDownloads: true }); const page = await ctx.newPage(); const t = R.langues[l] = { etapes: [] };
    page.on('pageerror', (e) => erreurs.push(`${l} : ${String(e.message).slice(0, 200)}`));
    const etape = async (quoi, sel) => t.etapes.push([quoi, await page.evaluate((s) => { const el = document.querySelector(s); if (!el) return 'absent'; const b = el.getBoundingClientRect(); return b.height > 0 && b.top >= 0 && b.bottom <= innerHeight ? 'sous les yeux' : `hors de l’écran (${Math.round(b.top)} à ${Math.round(b.bottom)} sur ${innerHeight})`; }, sel), (await page.evaluate(() => document.getElementById('backup-panel').textContent)).slice(0, 220), await page.evaluate(() => document.getElementById('backup-age').textContent), `dépasse de ${await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)}`]);
    try {
      await page.goto(adresse); await page.waitForSelector('.home-grid .tile-talk', { state: 'visible', timeout: 30000 });
      await page.evaluate(async (x) => { const db = await import('/db.js'); const at = Date.now() - 2 * 86400000; const eau = (await db.getAllCards()).find((c) => c.id === 'c-boire-eau'); await db.putCard(Object.assign({}, eau, { audios: { fr: new Blob(['voix'], { type: 'audio/webm' }) } })); for (const [k, v] of Object.entries(Object.assign({}, x, { lastBackupAt: at, lastBackupContent: { at, medias: true, mediasAt: at } }))) await db.setSetting(k, v); }, r);
      await page.waitForTimeout(1500); await page.reload().catch(async () => { await page.waitForTimeout(1500); await page.goto(adresse).catch(() => {}); }); await page.waitForSelector('.home-grid .tile-talk', { state: 'visible', timeout: 30000 }); await page.waitForTimeout(800); await page.focus('#lock'); await page.keyboard.down('Space'); await page.waitForSelector('body.parent', { timeout: 10000 }); await page.keyboard.up('Space');
      await page.click('#spaces [data-space="home"]'); await page.waitForTimeout(700); await page.click('#backup-pill'); await page.waitForTimeout(900); await page.click('#export'); await page.waitForTimeout(2000);
      if (!(await page.$('#backup-save'))) { await etape('question', '#backup-panel .btn'); await page.screenshot({ path: `${dossier}/${nom}-${l}-1-question.png` }); await page.click('#backup-panel .btn'); await page.waitForTimeout(2500); }
      await etape('fabriqué', '#backup-save'); await page.screenshot({ path: `${dossier}/${nom}-${l}-2-fabrique.png` });
      const attente = page.waitForEvent('download', { timeout: 15000 }).then((d) => d.suggestedFilename(), (e) => `pas de téléchargement : ${e.message.slice(0, 80)}`); await page.click('#backup-save'); t.fichier = await attente; await page.waitForTimeout(1200);
      await etape('téléchargé', '#backup-panel .fichier-trouve'); await page.screenshot({ path: `${dossier}/${nom}-${l}-3-telecharge.png` });
      await page.click('#backup-panel .fichier-trouve'); await page.waitForTimeout(1200); await etape('fini', '#backup-panel'); await page.screenshot({ path: `${dossier}/${nom}-${l}-4-fini.png` }); t.note = await page.evaluate(async () => { const db = await import('/db.js'); return { contenu: await db.getSetting('lastBackupContent'), attente: await db.getSetting('backupPending') }; });
    } catch (e) { erreurs.push(`${l}, arrêt : ${e.message.slice(0, 300)}`); await page.screenshot({ path: `${dossier}/${nom}-${l}-arret.png` }).catch(() => {}); }
    await ctx.close();
  }
  R.erreurs = erreurs; fs.writeFileSync(`${dossier}/${nom}.json`, JSON.stringify(R, null, 1)); console.log(JSON.stringify(R, null, 1)); await nav.close();
})().catch((e) => { console.error(e); process.exit(1); });
