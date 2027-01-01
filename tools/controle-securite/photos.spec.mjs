// Les écrans avant et après, avec un enfant inventé. La même suite de gestes sur les deux codes : VERSION_PHOTO = avant ou apres.
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { unlockParent } from '../e2e/support.mjs';
const V = process.env.VERSION_PHOTO || 'apres'; const D = process.env.DOSSIER_PHOTOS || '/tmp/out';
test.use({ serviceWorkers: 'block' });
const LANGUES = [['fr', { lang: 'fr' }], ['dr', { lang: 'dr', darijaScript: 'arabe' }], ['dl', { lang: 'dr', darijaScript: 'latin' }]];
const NEUVES = ['trois points, douche', 'trois points, toilettes', 'trois points, journee', 'trois points, photos', 'trois points, carnet', 'fiche de crise', 'toilettes']; // en lettres latines, seulement celles-ci
const TUILE = { A: '🤝', B: '👀', C: '👀', D: '🙌', F: '🗣️', L: '🤝', V: '🍽️', X: '🍽️', U: '🍽️', W: '🍽️' };
for (const [l, reglages] of LANGUES) {
  const ici = (info) => { const d = `${D}/${V}/${info.project.name}-${l}`; mkdirSync(d, { recursive: true }); return d; };
  const noter = (info, mot) => appendFileSync(`${ici(info)}/journal.txt`, `${mot}\n`);
  const ouvrir = async (page, info, plus = {}) => {
    page.on('pageerror', (e) => noter(info, `ERREUR DE PAGE ${e.message}`));
    await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(async (r) => { const db = await import('/db.js'); for (const [k, v] of Object.entries(r)) await db.setSetting(k, v); }, { ...reglages, ...plus });
    await page.reload(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 }); await page.waitForTimeout(800);
  };
  const photo = async (page, info, nom, { entier = false } = {}) => { await page.waitForTimeout(250); await page.screenshot({ path: `${ici(info)}/${nom}.png`, fullPage: entier }); noter(info, `photo ${nom}`); };
  // Amener un morceau d'écran au milieu : sans cela, la barre du bas le cache sur la photo.
  const milieu = (page, sel) => page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'center' }), sel);
  const groupe = async (page, lettre) => {
    await page.locator('#spaces [data-space="session"]').dispatchEvent('click');
    const tuile = page.locator('.kid-tile').filter({ hasText: TUILE[lettre] }); await tuile.first().click(); await expect(page.locator('.kid-goal').first()).toBeVisible();
  };
  const jeu = async (page, id) => {
    await page.evaluate(async (g) => (await import('/modules/widgets.js')).markGameDemoSeen(g, { persist: false }), id).catch(() => {});
    await groupe(page, id[0]);
    const titre = await page.evaluate(async ([g, lang]) => { const { goalById } = await import('/modules/goals.js'); return (await import('/modules/section-i18n.js')).goalTitle(goalById(g), lang); }, [id, reglages.lang]);
    const lignes = await page.locator('.kid-goal .goal-title').allTextContents(); const rang = lignes.findIndex((t) => t.trim() === titre.trim());
    if (rang < 0) throw new Error(`${id} « ${titre} » pas dans ${lignes.join(' | ')}`);
    await page.locator('.kid-goal').nth(rang).click(); await expect(page.locator('.exercise-body')).toBeVisible(); await page.waitForTimeout(700);
  };
  // Dix images en 0,6 seconde : ce que fait l'écran sous le doigt.
  const film = async (page, info, nom, zone, geste) => {
    const boite = await page.locator(zone).first().boundingBox(); const marge = 24; const clip = { x: Math.max(0, boite.x - marge), y: Math.max(0, boite.y - marge), width: Math.min(390 - Math.max(0, boite.x - marge), boite.width + marge * 2), height: boite.height + marge * 2 };
    await page.screenshot({ path: `${ici(info)}/${nom}-00.png`, clip }); const mesures = [];
    await geste();
    for (let i = 1; i <= 6; i += 1) { const t = Date.now(); await page.screenshot({ path: `${ici(info)}/${nom}-${String(i).padStart(2, '0')}.png`, clip }); mesures.push(Date.now() - t); }
    noter(info, `film ${nom} : ${mesures.join(', ')} ms par image`);
  };
  // Le plus petit côté de l'assiette, relevé à chaque image de l'écran pendant 0,6 seconde.
  const mouvement = (page, sel) => page.evaluate((s) => new Promise((fin) => { const el = document.querySelector(s); const debut = performance.now(); const vu = []; el.click(); const lire = () => { const r = el.getBoundingClientRect(); vu.push([Math.round(performance.now() - debut), Math.round(r.width * 10) / 10]); if (performance.now() - debut < 600) requestAnimationFrame(lire); else fin(vu); }; requestAnimationFrame(lire); }), sel);
  const un = (nom, fn) => test(`${nom} ${l}`, async ({ page }, info) => { if (info.project.name === 'android' || (l === 'dl' && !NEUVES.includes(nom))) test.skip(); await fn(page, info); });

  un('repas', async (page, info) => {
    await ouvrir(page, info);
    await groupe(page, 'V'); await photo(page, info, '01-je-fais-seul', { entier: true });
    await jeu(page, 'V.1'); await photo(page, info, '02-V1-debut'); await milieu(page, '.plate');
    for (let n = 1; n <= 3; n += 1) noter(info, `V.1, toucher ${n}, largeur de l'assiette : ${JSON.stringify((await mouvement(page, '.plate')).filter((_, i) => i % 3 === 0))}`);
    await film(page, info, '03-V1-film', '.plate', () => page.locator('.plate').click({ noWaitAfter: true }));
    await photo(page, info, '04-V1-apres-quatre');
    await page.locator('.plate').click(); await page.waitForTimeout(200); await photo(page, info, '05-V1-apres-cinq');
    await jeu(page, 'V.2'); await photo(page, info, '06-V2-debut'); await milieu(page, '.fork-plate');
    for (let n = 0; n < 5; n += 1) { await page.locator('.piece:not(.eaten)').first().click(); await page.waitForTimeout(250); if (n === 2) await photo(page, info, '07-V2-trois'); }
    await page.waitForTimeout(700); await milieu(page, '.fork-plate'); await photo(page, info, '08-V2-vide'); await page.waitForTimeout(2500); await photo(page, info, '09-V2-vide-trois-secondes-apres');
    if (await page.locator('.plate-vide').count()) {
      const b = await page.locator('.fork-plate').boundingBox(); const [x, y] = [b.x + b.width / 2, b.y + b.height / 2]; const suite = [];
      for (let i = 0; i < 12; i += 1) { await page.touchscreen.tap(x, y); await page.waitForTimeout(180); suite.push(await page.locator('.piece:not(.eaten)').count()); }
      noter(info, `V.2, douze touchers rapides au même endroit sur l'assiette vide, morceaux visibles : ${suite.join(' ')}`); await photo(page, info, '10-V2-apres-touchers-rapides');
    }
    await jeu(page, 'V.3'); await photo(page, info, '11-V3-debut'); for (let n = 0; n < 2; n += 1) { await page.locator('.glass').click(); await page.waitForTimeout(900); } await photo(page, info, '12-V3-deux-gorgees');
    for (let n = 0; n < 3; n += 1) { await page.locator('.glass').click(); await page.waitForTimeout(900); } await photo(page, info, '13-V3-vide');
  });
  un('repas moins animations', async (page, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); await ouvrir(page, info); await jeu(page, 'V.1'); await milieu(page, '.plate');
    noter(info, `V.1, moins d'animations : ${JSON.stringify((await mouvement(page, '.plate')).filter((_, i) => i % 3 === 0))}`);
    await film(page, info, '14-V1-calme-film', '.plate', () => page.locator('.plate').click({ noWaitAfter: true }));
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'contraste')); await page.waitForTimeout(600);
    await film(page, info, '15-V1-calme-noir-et-blanc-film', '.plate', () => page.locator('.plate').click({ noWaitAfter: true }));
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'doux')); await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' }); await page.waitForTimeout(600);
    await film(page, info, '16-V1-calme-doux-nuit-film', '.plate', () => page.locator('.plate').click({ noWaitAfter: true }));
  });
  un('consignes', async (page, info) => {
    await ouvrir(page, info); await jeu(page, 'C.1'); const options = await page.locator('.exercise-body select option').allTextContents(); noter(info, `C.1 : ${options.length} consignes ; ${options.join(' | ')}`);
    await photo(page, info, '20-C1'); const sel = page.locator('.exercise-body select').first();
    if (V === 'avant') { await sel.selectOption('cmd33'); await page.waitForTimeout(300); } await photo(page, info, '21-C1-consigne');
    await jeu(page, 'D.1');
    if (V === 'avant') { for (let i = 0; i < 60; i += 1) { if (await page.locator('.gesture').filter({ hasText: '😘' }).count()) break; await jeu(page, 'D.1'); } }
    noter(info, `D.1 : ${(await page.locator('.gesture').allTextContents()).join(' | ')}`); await photo(page, info, '22-D1');
  });
  un('consigne double sans internet', async (page, info) => {
    await ouvrir(page, info); await groupe(page, 'C'); await page.context().setOffline(true); await jeu(page, 'C.3').catch((e) => noter(info, `C.3 : ${e.message}`)); await photo(page, info, '23-C3');
    const vrai = page.getByText(/En vrai|فالواقع|في الواقع|ديال بصح/).first(); if (await vrai.count()) { await vrai.click().catch(() => {}); await page.waitForTimeout(500); await photo(page, info, '24-C3-en-vrai'); }
    noter(info, `C.3, listes : ${(await page.locator('.exercise-body option').allTextContents()).join(' | ')}`); noter(info, `C.3, texte : ${(await page.locator('.exercise-body').textContent()).slice(0, 600)}`);
  });
  un('toilettes', async (page, info) => {
    await ouvrir(page, info); await jeu(page, 'X.4'); await photo(page, info, '30-X4-debut'); const b = page.locator('.exercise-body .btn.primary.wide').first();
    for (let i = 0; i < 10; i += 1) { await page.locator('.exercise-body .btn.primary.wide').first().click().catch((e) => noter(info, `X.4 toucher ${i} : ${e.message.split('\n')[0]}`)); await page.waitForTimeout(i === 9 ? 350 : 750); }
    await photo(page, info, '31-X4-dixieme'); noter(info, `X.4, au dixième : ${await page.locator('.level-toast').allTextContents()}`); await b.count();
    await jeu(page, 'X.1'); await photo(page, info, '32-X1'); await jeu(page, 'X.3'); await photo(page, info, '33-X3');
  });
  un('bonjour', async (page, info) => {
    await ouvrir(page, info); await jeu(page, 'L.1'); await page.locator('.exercise-body button.primary').first().click(); await page.waitForTimeout(2500); await photo(page, info, '40-L1-deux-secondes');
    await page.waitForTimeout(8000); await page.evaluate(() => [...document.querySelectorAll('.exercise-body *')].find((e) => /Dans la vraie vie|ف الحياة|في الحياة/.test(e.textContent) && !e.children.length)?.scrollIntoView({ block: 'end' })); await milieu(page, '.social-card + *'); await photo(page, info, '41-L1-silence'); await page.locator('.social-card').click(); await page.waitForTimeout(700); await photo(page, info, '42-L1-repond-tard');
    noter(info, `L.1, après une réponse tardive : ${(await page.locator('.exercise-body').innerText()).replace(/\s+/g, ' ').slice(0, 400)}`);
    await unlockParent(page); await jeu(page, 'L.1'); await page.locator('.exercise-body button.primary').first().click(); await page.waitForTimeout(10_500); await milieu(page, '.social-card + *'); await photo(page, info, '43-L1-adulte-silence'); await page.locator('.social-card').click(); await page.waitForTimeout(700); await milieu(page, '.social-card + *'); await photo(page, info, '44-L1-adulte-repond-tard');
  });
  un('adulte', async (page, info) => {
    await ouvrir(page, info);
    // Un enfant inventé : des notes de F.3 et de repas, comme les écrit chaque version.
    await page.evaluate(async (avant) => {
      const db = await import('/db.js'); const jour = (n) => { const d = new Date(Date.now() - n * 864e5); return [d.getTime(), `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`]; };
      for (let i = 0; i < 20; i += 1) { const [ts, day] = jour(i % 5); const son = i === 7; await db.addTrial({ id: `essai-${i}`, goalId: 'F.3', result: son ? 'plus' : avant ? 'minus' : 'log', item: 'c-besoins-boire', prompt: null, ts: ts + i, day, week: '2026-W53', meta: { vocalized: son, micro: true, auto: true }, intervenant: 'parents', environment: 'home', reinforcer: null }); }
      for (let i = 0; i < 6; i += 1) { const [ts, day] = jour(1); await db.addTrial({ id: `repas-${i}`, goalId: 'V.1', result: 'plus', item: 'cuillere', prompt: null, ts: ts + 100 + i, day, week: '2026-W53', meta: {}, intervenant: 'parents', environment: 'home', reinforcer: null }); }
    }, V === 'avant');
    await page.reload(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 }); await groupe(page, 'F'); await photo(page, info, '50-je-parle-enfant', { entier: true });
    await groupe(page, 'V'); await photo(page, info, '51-je-fais-seul-enfant', { entier: true });
    await unlockParent(page); await page.locator('#spaces [data-space="progress"]').dispatchEvent('click'); await page.waitForTimeout(1500);
    await page.locator('.goal-filter[data-filter="all"]').click().catch(() => {});
    for (const id of ['F.3', 'V.1']) { const ligne = page.locator('.dash-row').filter({ has: page.locator('strong', { hasText: new RegExp(`^${id.replace('.', '\\.')}$`) }) }).first(); await ligne.evaluate((el) => { const d = el.closest('details'); if (d) d.open = true; }).catch(() => {}); await ligne.scrollIntoViewIfNeeded().catch(() => {}); noter(info, `Progrès, ${id} : ${await ligne.innerText().catch((e) => e.message)}`); await photo(page, info, `52-progres-${id}`); }
    const courbe = page.locator('[data-goal="F.3"]').first(); if (await courbe.count()) { await courbe.evaluate((el) => { for (let p = el; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true; }); await courbe.scrollIntoViewIfNeeded().catch(() => {}); noter(info, `Progrès par objectif, F.3 : ${(await courbe.innerText().catch(() => '')).replace(/\s+/g, ' ')}`); await photo(page, info, '53-courbe-F3'); }
    const boite = page.locator('.tsara-box').first(); noter(info, `fiches réflexes sur cette page : ${await boite.count()}`);
  });
  un('fiche de crise', async (page, info) => {
    await ouvrir(page, info); await unlockParent(page); await page.locator('#spaces [data-space="progress"]').dispatchEvent('click'); await page.waitForTimeout(1500);
    // La vraie fonction de l'écran ABC, posée dans la page : le bouton qui y mène change selon la langue.
    const titres = await page.evaluate(async () => { const abc = await import('/modules/ex-abc.js'); const z = document.querySelector('#view') || document.querySelector('main'); const e = abc.abcScreen({ back() {}, go() {}, openGoal() {}, onCleanup() {}, home() {} }); z.replaceChildren(await e); return true; }).catch((e) => e.message);
    await page.waitForTimeout(900); const boite = page.locator('.tsara-box').first(); noter(info, `écran ABC : ${titres} ; boîte : ${await boite.count()}`);
    if (await boite.count()) { await boite.evaluate((el) => { el.open = true; }); await page.waitForTimeout(300); noter(info, `fiches : ${(await page.locator('.tsara-card strong').allTextContents()).join(' | ')}`); await page.locator('.tsara-card').last().evaluate((el) => el.scrollIntoView({ block: 'center' })); await photo(page, info, '60-fiches-reflexes'); await page.locator('.tsara-card').first().evaluate((el) => el.scrollIntoView({ block: 'center' })); await photo(page, info, '61-fiches-phrase'); }
  });
  // ---------- 01/01/2027 : les trois points ----------
  const onglet = async (page, n) => { await page.locator('.exercise-body .seg button').nth(n).click(); await page.waitForTimeout(400); };
  // Une « photo » inventée : un dessin fait ici, jamais une vraie personne.
  const mettrePhoto = (page, cle) => page.evaluate(async (k) => { const c = document.createElement('canvas'); c.width = 400; c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#CFE3F5'; g.fillRect(0, 0, 400, 400); g.fillStyle = '#3F6B86'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.fillText('PHOTO', 200, 190); g.fillText('D’ESSAI', 200, 260); const b = await new Promise((f) => c.toBlob(f, 'image/jpeg')); await (await import('/modules/visuals.js')).setVisual(k, b, { source: 'camera' }); }, cle);
  const boutons = (page, sel) => page.locator(sel).evaluateAll((l) => l.map((x) => `${x.dataset.vkey} ${x.querySelector('.photo-btn')?.textContent || 'sans bouton'}`));
  const fenetre = async (page, info, nom) => { await expect(page.locator('#photo-picker[open]')).toBeVisible(); await page.waitForTimeout(300); noter(info, `${nom}, la fenêtre : ${(await page.locator('#photo-picker').innerText()).replace(/\s+/g, ' ')} ; choisir un fichier : ${await page.locator('#photo-picker input[type="file"]').count()}`); await photo(page, info, nom); await page.evaluate(() => document.querySelector('#photo-picker').close()); };
  un('trois points, douche', async (page, info) => {
    await ouvrir(page, info); await unlockParent(page); await jeu(page, 'W.4'); await page.locator('.section-tile').nth(1).click(); await page.waitForTimeout(500); await photo(page, info, '80-douche-haut');
    noter(info, `douche, l'aide : ${(await page.locator('.exercise-body .card-box').first().innerText()).replace(/\s+/g, ' ')}`);
    for (let i = 0; i < 10; i += 1) { noter(info, `douche, étape ${i + 1} : ${await boutons(page, '.toilet-now .visual')}`); if (i < 9) await page.locator('.exercise-body .order-slot').nth(i + 1).click(); }
    await page.locator('.exercise-body .order-slot').nth(3).click(); await page.waitForTimeout(300); await milieu(page, '.toilet-now'); await photo(page, info, '81-douche-etape');
    await mettrePhoto(page, 'hyg:douche:mouiller'); await page.waitForTimeout(400); await photo(page, info, '82-douche-photo-deja-mise'); await page.locator('.toilet-now .photo-btn').click(); await fenetre(page, info, '83-douche-fenetre');
    await page.locator('.toilet-now .photo-btn').click(); await page.locator('#photo-picker .ed-row.end button').first().click(); await page.waitForTimeout(500); noter(info, `photo enlevée : ${await boutons(page, '.toilet-now .visual')}`); await photo(page, info, '84-douche-photo-enlevee');
  });
  un('trois points, toilettes', async (page, info) => {
    await ouvrir(page, info); await unlockParent(page); await jeu(page, 'X.2'); await onglet(page, 2); await page.locator('.exercise-body .btn.primary.wide').click(); await page.waitForTimeout(300); await photo(page, info, '85-toilettes-etape');
    for (let i = 0; i < 3; i += 1) await page.locator('.exercise-body .btn.primary.wide').click(); await page.waitForTimeout(300); noter(info, `toilettes, cinquième étape : ${await boutons(page, '.toilet-now .visual')}`); await photo(page, info, '86-toilettes-chasse');
    await jeu(page, 'U.1'); noter(info, `tee-shirt : ${await boutons(page, '.step .visual')}`); await milieu(page, '.exercise-body .step:nth-child(3)'); await photo(page, info, '87-tee-shirt');
    await jeu(page, 'X.4'); noter(info, `X.4, adulte : ${await boutons(page, '.exercise-body .visual')}`); await milieu(page, '.exercise-body .visual'); await photo(page, info, '94-toilettes-seul-adulte');
    await jeu(page, 'F.1'); const choix = page.locator('.exercise-body select').first(); noter(info, `F.1, cartes : ${await choix.locator('option').allTextContents().catch(() => '')}`);
    const bain = await choix.locator('option').evaluateAll((l) => l.find((o) => o.textContent.includes('🛁') || /bain/i.test(o.value))?.value).catch(() => null); if (bain) { await choix.selectOption(bain); await page.waitForTimeout(500); }
    noter(info, `F.1 : ${await boutons(page, '.exercise-body .visual')}`); await milieu(page, '.exercise-body .visual'); await photo(page, info, '95-carte-bain-adulte');
  });
  un('trois points, journee', async (page, info) => {
    await ouvrir(page, info); await unlockParent(page); await page.locator('#spaces [data-space="day"], #spaces [data-space="schedule"], #spaces [data-space="routines"]').first().dispatchEvent('click'); await expect(page.locator('.sched-tab').first()).toBeVisible();
    await page.locator('.sched-tab').nth(1).click(); await page.waitForTimeout(500); noter(info, `soir : ${await boutons(page, '.sched-row .visual')}`); await page.evaluate(() => document.querySelector('.sched-row[data-step="s-douche"]').scrollIntoView({ block: 'center' })); await photo(page, info, '88-journee-soir');
    await page.locator('.sched-row[data-step="s-douche"] .sched-step').click(); await page.waitForTimeout(600); noter(info, `petites étapes : ${await boutons(page, '.sched-dialog .step .visual')}`); await photo(page, info, '89-journee-petites-etapes'); await page.evaluate(() => document.querySelector('.sched-dialog')?.close?.());
    const mot = await page.evaluate(async (l2) => (await import('/modules/section-i18n.js')).tx('editRoutine', l2), reglages.lang); noter(info, `bouton de l'éditeur : ${mot}`);
    await page.locator('.sched-parent .row button').nth(1).click(); await page.waitForTimeout(900);
    if (await page.locator('.ed-step').count()) { await page.locator('.ed-step .ed-grid input').nth(1).fill('Prendre le bain'); await page.waitForTimeout(300); noter(info, `éditeur, « Prendre le bain » : ${(await boutons(page, '.ed-step .visual'))[0]}`); await milieu(page, '.ed-step .visual'); await photo(page, info, '90-editeur'); } else noter(info, 'éditeur pas ouvert');
  });
  un('trois points, photos', async (page, info) => {
    await ouvrir(page, info); await unlockParent(page);
    await page.evaluate(async () => { const z = document.querySelector('#view') || document.querySelector('main'); z.replaceChildren((await import('/modules/ex-emotions.js')).photoGallery()); }); await page.waitForTimeout(900);
    const tuile = page.locator('.gallery-tile').filter({ has: page.locator('[data-vkey="obj:s-asseoir-sur-les-toilettes"]') }).first(); await tuile.evaluate((el) => el.scrollIntoView({ block: 'center' })); await photo(page, info, '91-nos-photos'); await tuile.click(); await fenetre(page, info, '92-nos-photos-fenetre');
  });
  un('trois points, carnet', async (page, info) => {
    await ouvrir(page, info); await unlockParent(page);
    await page.evaluate(async () => { const abc = await import('/modules/ex-abc.js'); const z = document.querySelector('#view') || document.querySelector('main'); z.replaceChildren(await abc.abcScreen({ back() {} })); }); await page.waitForTimeout(900);
    const puce = (t) => page.locator('.abc-chip').filter({ hasText: t }); await puce('📚').first().click(); await puce('🤕').nth(1).click(); await puce('🛑').last().click(); await page.waitForTimeout(300);
    const groupe2 = page.locator('.abc-chip').filter({ hasText: /^S · / }).first(); await groupe2.evaluate((el) => el.parentElement.scrollIntoView({ block: 'center' })); noter(info, `« 🤕 », raisons cochées : ${await page.locator('.abc-chip.on').allTextContents()}`); noter(info, `la phrase : ${await groupe2.evaluate((el) => el.parentElement.previousElementSibling.textContent)}`); await photo(page, info, '93-carnet');
  });
  test(`F.3 ${l}`, async ({ page }, info) => {
    if (info.project.name !== 'android' || l === 'dl') test.skip();
    await ouvrir(page, info); await jeu(page, 'F.3'); await photo(page, info, '70-F3-debut'); const c = await page.locator('.pecs-card').boundingBox(); const m = await page.locator('.pecs-hand').boundingBox();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await page.mouse.down(); await page.mouse.move(m.x + m.width / 2, m.y + m.height / 2, { steps: 12 }); await page.mouse.up();
    await page.waitForTimeout(12_000); await photo(page, info, `71-F3-fin-${process.env.NOM_MICRO || 'silence'}`);
    noter(info, `F.3, micro « ${process.env.NOM_MICRO || 'silence'} », ce que lit l'enfant : ${(await page.locator('.exercise-body').innerText()).replace(/\s+/g, ' ')}`);
    noter(info, `F.3, ce qui est écrit : ${JSON.stringify(await page.evaluate(async () => (await (await import('/db.js')).getTrialsOf('F.3')).map((t) => [t.result, t.meta?.vocalized, t.meta?.micro])))}`);
  });
}
