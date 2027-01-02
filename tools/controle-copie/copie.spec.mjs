// 01/01/2027, « copie claire » : le parcours d'une maman, sans jamais faire glisser la page à sa place. Une photo de l'écran après chaque toucher,
// et dans le journal : le bouton qui reste à toucher est-il sous les yeux ? Enfant inventé, voix inventée.
import { mkdirSync, appendFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { unlockParent } from '../e2e/support.mjs';
const V = process.env.VERSION_PHOTO || 'apres'; const D = process.env.DOSSIER_PHOTOS || '/tmp/out';
test.use({ serviceWorkers: 'block' });
const LANGUES = [['fr', { lang: 'fr' }], ['dr', { lang: 'dr', darijaScript: 'arabe' }], ['dl', { lang: 'dr', darijaScript: 'latin' }], ['ar', { lang: 'ar' }]];
const dansLEcran = (l) => l.evaluate((el) => { const r = el.getBoundingClientRect(); const libre = (y) => { const d = document.elementFromPoint(r.left + r.width / 2, y); return Boolean(d && el.contains(d)); }; return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && libre(r.top + 3) && libre(r.top + r.height / 2) && libre(r.bottom - 3); }).catch(() => 'absent');
for (const [l, reglages] of LANGUES) {
  const ici = (info) => { const d = `${D}/${V}/${info.project.name}-${l}`; mkdirSync(d, { recursive: true }); return d; };
  const noter = (info, mot) => appendFileSync(`${ici(info)}/journal.txt`, `${mot}\n`);
  const photo = async (page, info, nom) => { await page.waitForTimeout(700); await page.screenshot({ path: `${ici(info)}/${nom}.png` }); noter(info, `photo ${nom} ; dépasse de ${await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)} point(s)`); };
  const reglage = (page, k) => page.evaluate(async (c) => (await import('/db.js')).getSetting(c), k);
  const ouvrir = async (page, info, { magasin = null, iphone = false, jours = 2, enAttente = null, photos = true } = {}) => {
    page.on('pageerror', (e) => noter(info, `ERREUR DE PAGE ${e.message}`));
    if (iphone) await page.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true }); Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { if (!globalThis.__garde) throw new DOMException('annulé', 'AbortError'); } }); });
    if (magasin) await page.addInitScript((p) => { globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => p, isPluginAvailable: () => true, nativePromise: async (plugin, methode, o) => { if (plugin === 'Filesystem') return { uri: `file:///cache/${o.path}` }; if (plugin === 'Share' && !globalThis.__garde) throw new Error('Share canceled'); return {}; } }; }, magasin);
    await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(async ({ r, jours: j, enAttente: a, photos: p }) => {
      const db = await import('/db.js'); const at = Date.now() - j * 86400000; const eau = (await db.getAllCards()).find((c) => c.id === 'c-boire-eau'); if (p) await db.putCard({ ...eau, audios: { fr: new Blob(['voix inventée'], { type: 'audio/webm' }) } });
      for (const [k, v] of Object.entries({ ...r, lastBackupAt: at, lastBackupContent: { at, medias: true, mediasAt: at }, ...(a ? { backupPending: { ...a, at: Date.now() - a.avant } } : {}) })) await db.setSetting(k, v);
    }, { r: reglages, jours, enAttente, photos });
    await page.reload(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 }); await page.waitForTimeout(700); await unlockParent(page); await page.locator('#spaces [data-space="home"]').click(); await page.waitForTimeout(600);
  };
  const un = (nom, options, fn, seulement = null) => test(`${nom} ${l}`, async ({ page }, info) => { test.skip(Boolean(seulement) && !seulement.includes(info.project.name)); await ouvrir(page, info, typeof options === 'function' ? options(info) : options); await fn(page, info); });
  const panneau = (page) => page.locator('#backup-panel'); const suivant = (page) => page.locator('#backup-save'); const trouve = (page) => page.locator('#backup-panel .fichier-trouve');
  const dire = async (page, info, quoi, bouton) => noter(info, `${quoi} : bouton à toucher sous les yeux = ${await dansLEcran(bouton)} ; panneau « ${(await panneau(page).innerText().catch(() => '')).replace(/\s+/g, ' ')} » ; date « ${(await page.locator('#backup-age').textContent())} »`);
  const sauver = async (page) => { // comme une maman : la pastille du haut, puis « Sauvegarder »
    await page.locator('#backup-pill').click(); await page.waitForTimeout(900);
  };
  const reponse = async (page, info, rang, nom) => { const b = panneau(page).locator('.backup-actions .btn'); if (await suivant(page).count() && await suivant(page).isVisible()) return; await expect(b.first()).toBeVisible(); await dire(page, info, 'la question', b.first()); await photo(page, info, nom); await page.waitForTimeout(700); await b.nth(rang).click(); };

  un('le parcours', (info) => ({ iphone: info.project.name !== 'android' }), async (page, info) => {
    await photo(page, info, '01-accueil'); await sauver(page); await photo(page, info, '02-apres-la-pastille'); noter(info, `« Sauvegarder » sous les yeux = ${await dansLEcran(page.locator('#export'))}`);
    await page.locator('#export').click(); await page.waitForTimeout(1200); await reponse(page, info, 0, '03-question'); await expect(suivant(page)).toBeVisible(); await page.waitForTimeout(900); await dire(page, info, 'fabriqué', suivant(page)); await photo(page, info, '04-fabrique');
    await suivant(page).click(); await page.waitForTimeout(1200);
    if (info.project.name !== 'android') { await dire(page, info, 'feuille fermée', suivant(page)); await photo(page, info, '05-feuille-fermee'); await page.evaluate(() => { globalThis.__garde = true; }); await page.waitForTimeout(700); await suivant(page).click(); } else { await expect(trouve(page)).toBeVisible(); await dire(page, info, 'téléchargé', trouve(page)); await photo(page, info, '05-telecharge'); await page.waitForTimeout(700); await trouve(page).click(); }
    await page.waitForTimeout(1500); await dire(page, info, 'fini', panneau(page)); await photo(page, info, '06-fini'); noter(info, `contenu noté : ${JSON.stringify(await reglage(page, 'lastBackupContent'))}`);
  });
  // Elle s'arrête après le premier bouton, puis revient plus tard.
  un('partie avant la fin', (info) => ({ iphone: info.project.name !== 'android' }), async (page, info) => {
    await sauver(page); await page.locator('#export').click(); await page.waitForTimeout(1200); const b = panneau(page).locator('.backup-actions .btn'); if (!(await suivant(page).count())) { await page.waitForTimeout(700); await b.first().click(); } await expect(suivant(page)).toBeVisible();
    if (info.project.name === 'android') { await page.waitForTimeout(900); await suivant(page).click(); await expect(trouve(page)).toBeVisible(); } await page.waitForTimeout(800);
    await page.reload(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 }); await page.waitForTimeout(900); await unlockParent(page); await page.locator('#spaces [data-space="home"]').click(); await page.waitForTimeout(600); await photo(page, info, '11-revenue-accueil');
    await page.locator('#backup-pill').click(); await page.waitForTimeout(900); await dire(page, info, 'revenue', info.project.name === 'android' ? trouve(page) : panneau(page).locator('.btn').first()); await photo(page, info, '12-revenue-reglages');
  });
  // L'application Android des magasins : une application s'est ouverte, rien ne prouve que le fichier est gardé.
  un('application Android', { magasin: 'android' }, async (page, info) => {
    await sauver(page); await page.locator('#export').click(); await page.waitForTimeout(1200); await reponse(page, info, 1, '20-question'); await expect(suivant(page)).toBeVisible(); await page.waitForTimeout(800); await dire(page, info, 'application Android, fabriqué', suivant(page)); await photo(page, info, '21-appli-fabrique');
    await page.evaluate(() => { globalThis.__garde = true; }); await suivant(page).click(); await page.waitForTimeout(1400); await dire(page, info, 'application Android, donné', trouve(page)); await photo(page, info, '22-appli-donne');
  }, ['android']);
  // La sauvegarde chiffrée de Progrès, feuille fermée.
  un('chiffrée', { iphone: true }, async (page, info) => {
    const dits = []; page.on('dialog', async (d) => { dits.push(d.message().slice(0, 160)); if (d.type() === 'prompt') await d.accept('balancoire-verte-2026'); else await d.accept(); });
    await page.locator('#spaces [data-space="progress"]').click(); const boite = page.locator('.beta-parent-box'); await expect(boite).toBeVisible({ timeout: 20_000 }); const bouton = boite.locator('button').filter({ hasText: /PC|Cloud|chiffr|مشف|mchaff|🔐|💾/i }).first(); noter(info, `boutons de la boîte : ${(await boite.locator('button').allTextContents()).join(' | ')}`);
    await bouton.scrollIntoViewIfNeeded(); await bouton.click(); await page.waitForTimeout(3500); await photo(page, info, '31-chiffree-feuille-fermee'); noter(info, `chiffrée, feuille fermée : bouton à toucher sous les yeux = ${await dansLEcran(boite.locator('.backup-actions .btn').first())}`); noter(info, `chiffrée, feuille fermée : boîte « ${(await boite.innerText()).replace(/\s+/g, ' ').slice(0, 900)} » ; fenêtres ${JSON.stringify(dits)} ; date ${(await page.locator('#backup-age').textContent())}`);
  }, ['iphone', 'petit']);
  un('sans photo à elle', { photos: false }, async (page, info) => { await sauver(page); await page.locator('#export').click(); await expect(suivant(page)).toBeVisible(); await page.waitForTimeout(900); await dire(page, info, 'sans photo à elle, fabriqué', suivant(page)); await photo(page, info, '41-sans-photo'); await panneau(page).locator('summary').first().click().catch(() => {}); await photo(page, info, '42-detail-ouvert'); }, ['android', 'petit']);
  un('commencée il y a deux jours', { jours: 9, enAttente: { avant: 2 * 86400000, nom: 'kalimati-sauvegarde-2026-12-30.json', etape: 'donnee', medias: true, illisibles: 2, motDePasse: true } }, async (page, info) => { await page.locator('#backup-pill').click(); await page.waitForTimeout(900); await dire(page, info, 'deux jours après', trouve(page)); await photo(page, info, '61-deux-jours-apres'); await trouve(page).click().catch(() => {}); await page.waitForTimeout(1500); await dire(page, info, 'deux jours après, fini', panneau(page)); await photo(page, info, '62-deux-jours-apres-fini'); }, ['android', 'petit']);
  un('jamais gardée', { enAttente: { avant: 86400000, nom: 'kalimati-sauvegarde-2026-12-31.json', etape: 'prete', medias: false, illisibles: 0 } }, async (page, info) => { await page.locator('#backup-pill').click(); await page.waitForTimeout(900); await dire(page, info, 'jamais gardée', panneau(page).locator('.btn').first()); await photo(page, info, '63-jamais-gardee'); }, ['android', 'petit']);
  // « Non, sans les photos » jusqu'à la fin.
  un('sans les photos', {}, async (page, info) => { await sauver(page); await page.locator('#export').click(); await page.waitForTimeout(1200); await reponse(page, info, 1, '70-question'); await expect(suivant(page)).toBeVisible(); await page.waitForTimeout(900); await photo(page, info, '71-sans-les-photos'); await suivant(page).click(); await expect(trouve(page)).toBeVisible(); await page.waitForTimeout(900); await trouve(page).click(); await page.waitForTimeout(1500); await dire(page, info, 'sans les photos, fini', panneau(page)); await photo(page, info, '72-sans-les-photos-fini'); }, ['android', 'petit']);
  // La chiffrée, téléchargée, puis l'adulte quitte Progrès et touche la pastille.
  un('chiffrée quittée', {}, async (page, info) => {
    page.on('dialog', async (d) => { if (d.type() === 'prompt') await d.accept('balancoire-verte-2026'); else await d.accept(); });
    await page.locator('#spaces [data-space="progress"]').click(); const boite = page.locator('.beta-parent-box'); await expect(boite).toBeVisible({ timeout: 20_000 }); const b = boite.locator('button').filter({ hasText: '🔐' }).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(3500); noter(info, `chiffrée, téléchargée : « Je l’ai trouvé » sous les yeux = ${await dansLEcran(boite.locator('.fichier-trouve'))}`); await photo(page, info, '81-chiffree-telechargee');
    await page.locator('#spaces [data-space="home"]').click(); await page.waitForTimeout(500); await page.locator('#backup-pill').click(); await page.waitForTimeout(900); await dire(page, info, 'chiffrée quittée', trouve(page)); await photo(page, info, '82-chiffree-dans-les-reglages');
  }, ['android', 'petit']);
  // « Sauvegarder » touché une seconde fois, après un ajout : la question, et le chemin pour revenir à celle qui attend.
  un('retouchée après un ajout', {}, async (page, info) => {
    const ecrits = () => page.evaluate(() => { const l = globalThis.__ecrits || []; globalThis.__ecrits = []; return l; });
    await page.evaluate(() => { globalThis.__ecrits = []; for (const m of ['put', 'add', 'delete', 'clear']) { const f = IDBObjectStore.prototype[m]; IDBObjectStore.prototype[m] = function (...a) { globalThis.__ecrits.push(`${Math.round(performance.now())} ${m} ${this.name} ${String((m === 'delete' ? a[0] : a[1]) ?? '').slice(0, 40)}`); return f.apply(this, a); }; } });
    await sauver(page); await page.locator('#export').click(); await page.waitForTimeout(1200); await reponse(page, info, 0, '90-question'); await expect(suivant(page)).toBeVisible(); await page.waitForTimeout(900); await suivant(page).click(); await expect(trouve(page)).toBeVisible(); await page.waitForTimeout(6000); noter(info, `écritures pendant l’étape : ${JSON.stringify(await ecrits())}`); await page.locator('#export').click(); await page.waitForTimeout(900); noter(info, `retouché sans ajout, six secondes après : « Je l’ai trouvé » toujours là = ${await dansLEcran(trouve(page))}`); await page.waitForTimeout(700);
    await page.evaluate(async () => { const db = await import('/db.js'); const c = (await db.getAllCards())[0]; await db.putCard({ ...c, audios: { ...c.audios, fr: new Blob(['voix inventée, la seconde'], { type: 'audio/webm' }) } }); });
    await page.locator('#export').click(); await page.waitForTimeout(1200); const b = panneau(page).locator('.backup-actions .btn'); await dire(page, info, 'question par-dessus, première réponse', b.nth(0)); await dire(page, info, 'question par-dessus, seconde réponse', b.nth(1)); await photo(page, info, '91-question-par-dessus'); await page.waitForTimeout(700); await page.locator('#backup-pill').click(); await page.waitForTimeout(900); await dire(page, info, 'ancienne, après un ajout', trouve(page)); await photo(page, info, '92-ancienne-apres-un-ajout'); await trouve(page).click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(1500); await photo(page, info, '93-ancienne-finie');
  }, ['android', 'petit']);
  // « Stockage » (02/01) : deux vidéos dans le dernier fichier gardé, une troisième ajoutée après. Puis « Retirer les vidéos » d'abord, et « Sauvegarder avant ».
  const plein = (page) => page.addInitScript(() => { const estimate = async () => ({ usage: 92 * 1048576, quota: 100 * 1048576 }); const proto = Object.getPrototypeOf(navigator.storage); Object.defineProperty(proto, 'estimate', { configurable: true, value: estimate }); Object.defineProperty(navigator.storage, 'estimate', { configurable: true, value: estimate }); });
  const filmer = (page, rangs, noter3) => page.evaluate(async ({ liste, noter: n }) => {
    const db = await import('/db.js'); const cartes = (await db.getAllCards()).sort((a, b) => (a.id < b.id ? -1 : 1)); const mettre = async (i) => db.putCard({ ...cartes[i], video: new Blob([`film inventé ${i}`.repeat(4000)], { type: 'video/mp4' }) });
    if (!n) { for (const i of liste) await mettre(i); return; }
    for (const i of liste.slice(0, 2)) await mettre(i); const E = await import('/modules/etat-sauvegarde.js'); const at = Date.now() - 86400000;
    await E.noterSauvegarde({ medias: true, dedans: E.contenuDuFichier ? await E.contenuDuFichier({ cards: await db.getAllCards(), trials: await db.getAllTrials(), includeMedia: true }, 200000) : null }, at); await mettre(liste[2]);
    await db.putTrials([1, 2, 3].map((x) => ({ id: `vieux-${x}`, goalId: 'C.1', ts: Date.now() - (230 + x) * 86400000, day: '2026-05-10', week: '2026-W19', result: 'plus', meta: {} })));
  }, { liste: rangs, noter: noter3 });
  const stockage = async (page) => { await page.locator('#spaces [data-space="progress"]').click(); await page.locator('#storage-warning .storage-open').click(); await expect(page.locator('.storage-row')).toHaveCount(3); await page.waitForTimeout(700); };
  const restent = (page) => page.evaluate(async () => (await (await import('/db.js')).getAllCards()).filter((c) => c.video).length);
  const lignes = (page) => page.evaluate(() => [...document.querySelectorAll('.storage-row, .storage-note')].map((n) => { const r = n.getBoundingClientRect(); const d = document.elementFromPoint(r.left + r.width / 2, r.bottom - 4); return `${n.innerText.replace(/\s+/g, ' ')} [${Math.round(r.top)} à ${Math.round(r.bottom)} sur ${innerHeight}, bas ${n.contains(d) ? 'visible' : 'caché'}]`; }));
  test(`stockage ${l}`, async ({ page }, info) => {
    await plein(page); await ouvrir(page, info, {}); await filmer(page, [0, 1, 2], true); await stockage(page); const r = (i) => page.locator('.storage-row').nth(i); const note = page.locator('.storage-note'); const dit = async (quoi) => noter(info, `stockage, ${quoi} : ${await restent(page)} vidéo(s) dans le téléphone ; ${(await lignes(page)).join(' | ')}`);
    await photo(page, info, 's1-stockage'); await r(0).click(); await page.waitForTimeout(600); await dit('premier toucher'); await photo(page, info, 's2-premier-toucher'); await r(0).click(); await page.waitForTimeout(1200); await dit('second toucher'); await photo(page, info, 's3-apres');
    await r(0).click(); await page.waitForTimeout(600); await dit('les vidéos restantes'); await photo(page, info, 's4-restantes');
    await r(2).click(); await page.waitForTimeout(600); await dit('les essais'); await photo(page, info, 's5-essais'); await page.waitForTimeout(700); await r(0).click(); await page.waitForTimeout(600);
    await r(1).click(); await expect(suivant(page)).toBeVisible(); await page.waitForTimeout(900); await suivant(page).click(); await expect(trouve(page)).toBeVisible(); await page.waitForTimeout(9000); await trouve(page).click(); await page.waitForTimeout(1500); await page.locator('#pb-toggle').click(); await page.waitForTimeout(600); await note.scrollIntoViewIfNeeded(); await dit('la réponse finale'); await photo(page, info, 's6-reponse-finale');
  });
  un('ancienne de 20 jours', { jours: 20 }, async (page, info) => { await page.locator('#pb-toggle').click(); await page.waitForTimeout(900); await photo(page, info, '51-vingt-jours'); }, ['petit']);
}
