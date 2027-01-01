// Un vrai moteur Safari d'avant (les anciennes images de Playwright), face à l'ancien code puis au nouveau. Usage : node vieux.cjs <adresse> <nom> <dossier>
const { webkit } = require('playwright'); const fs = require('fs');
(async () => {
  const [adresse, nom, dossier] = process.argv.slice(2); fs.mkdirSync(dossier, { recursive: true });
  const nav = await webkit.launch(); const ctx = await nav.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fr-FR' }); const page = await ctx.newPage();
  const erreurs = []; page.on('pageerror', (e) => erreurs.push(String(e.message).slice(0, 200))); page.on('console', (m) => { if (m.type() === 'error') erreurs.push(`console : ${m.text().slice(0, 200)}`); });
  const R = { nom, moteur: nav.version() };
  await page.goto('data:text/html,<p>vide</p>');
  R.saitFaire = await page.evaluate(() => { const o = {}; try { new RegExp('(?<=a)b'); o.regarderDerriere = true; } catch { o.regarderDerriere = false; } o.at = typeof [].at === 'function'; o.hasOwn = typeof Object.hasOwn === 'function'; o.showModal = typeof HTMLDialogElement === 'function'; o.inert = 'inert' in HTMLElement.prototype; o.navigateur = navigator.userAgent; return o; });
  await page.goto(adresse).catch((e) => erreurs.push(`goto : ${e.message.slice(0, 200)}`));
  R.accueil = await page.waitForSelector('.home-grid .tile-talk', { state: 'visible', timeout: 30000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(1500); await page.screenshot({ path: `${dossier}/${nom}-accueil.png` }); R.texte = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 300); R.erreursOuverture = [...erreurs];
  if (R.accueil) {
    R.espaces = {};
    for (const e of ['talk', 'session', 'routines', 'emotions']) { await page.evaluate((x) => document.querySelector(`#spaces [data-space="${x}"]`).click(), e); await page.waitForTimeout(1200); R.espaces[e] = (await page.evaluate(() => (document.querySelector('main') || document.body).innerText)).length; await page.screenshot({ path: `${dossier}/${nom}-${e}.png` }); }
    for (const [l, ecriture] of [['dr', 'arabe'], ['dr', 'latin'], ['ar', 'arabe']]) {
      await page.evaluate(async ([a, b]) => { const db = await import('/db.js'); await db.setSetting('lang', a); await db.setSetting('darijaScript', b); }, [l, ecriture]); await page.reload().catch(async (e) => { erreurs.push(`rechargement : ${e.message.split('\n')[0]}`); await page.waitForTimeout(3000); await page.goto(adresse).catch(() => {}); });
      const ok = await page.waitForSelector('.home-grid .tile-talk', { state: 'visible', timeout: 30000 }).then(() => true).catch(() => false); await page.waitForTimeout(1200); R[`accueil_${l}_${ecriture}`] = ok; await page.screenshot({ path: `${dossier}/${nom}-accueil-${l}-${ecriture}.png` });
      // Tous les jeux, un par un : ouverts sans erreur sur ce vieux moteur ?
      if (ok && !(l === 'dr' && ecriture === 'latin')) R[`jeux_${l}`] = await page.evaluate(async (lang) => {
        const { REGISTRY, createNavigator } = await import('/modules/spaces.js'); const { NEXT_EXERCISES } = await import('/modules/ex-next.js'); const db = await import('/db.js'); const cards = await db.getAllCards(); const vides = []; const rates = []; const ids = Object.keys({ ...REGISTRY, ...NEXT_EXERCISES });
        const boite = document.createElement('div'); boite.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#fff;z-index:900'; document.body.append(boite);
        for (const id of ids) { try { const n = createNavigator({ container: boite, state: { lang, parent: false, cards, onlyReviewed: false }, goHome() {}, renderAll() {}, renderAllTalk() {} }); n.openGoal(id); await new Promise((r) => setTimeout(r, 180)); if (!boite.textContent.trim()) vides.push(id); n.leave?.(); } catch (e) { rates.push(`${id} : ${e.message}`); } }
        boite.remove(); return { ouverts: ids.length - vides.length - rates.length, sur: ids.length, vides, rates };
      }, l).catch((e) => ({ erreur: e.message.slice(0, 300) }));
    }
    R.erreursApres = erreurs.slice(R.erreursOuverture.length).filter((x, i, t) => t.indexOf(x) === i).slice(0, 25);
  }
  fs.writeFileSync(`${dossier}/${nom}.json`, JSON.stringify(R, null, 1)); console.log(JSON.stringify(R, null, 1)); await nav.close();
})().catch((e) => { console.error(e); process.exit(1); });
