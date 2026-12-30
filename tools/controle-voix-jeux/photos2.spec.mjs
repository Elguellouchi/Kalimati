// Vues 34 et suivantes : les mêmes gestes sur le code d'avant et sur le code réparé. Rien n'est vérifié ici : on photographie. Enfant inventé.
import { mkdirSync, appendFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { semerEspaces } from '../e2e/graine-espaces.mjs';
import { HOME_TILE_TALK, openGoal, openTalkGrid, unlockParent, visibleCards } from '../e2e/support.mjs';

const VERSION = process.env.VERSION_PHOTO || 'apres'; const DOSSIER = process.env.DOSSIER_PHOTOS || 'photos';
const micro = () => {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }), enumerateDevices: async () => [], addEventListener() {}, removeEventListener() {} } });
  window.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/wav'; } static isTypeSupported() { return true; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob([new Uint8Array(3000)], { type: 'audio/wav' }) }); this.onstop?.(); } };
  window.speechSynthesis && Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false, getVoices: () => [], resume() {}, addEventListener() {}, cancel() {}, speak(u) { setTimeout(() => u.onend?.(), 60); } } });
};
const regler = async (page, valeurs = {}) => {
  await openTalkGrid(page); await page.evaluate(async (l) => { const db = await import(new URL('db.js', location.href).href); for (const [k, v] of Object.entries(l)) await db.setSetting(k, v); }, { onboardingDone: true, twinLang: null, ...valeurs });
  await page.reload(); await page.locator(HOME_TILE_TALK).waitFor();
};
const parler = async (page) => { await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await visibleCards(page).first().waitFor(); await page.waitForTimeout(400); };
const centre = async (l) => { await l.evaluate((el) => el.scrollIntoView({ block: 'center' })); };
const fenetre = async (page) => { await unlockParent(page); await openGoal(page, 'B.1'); await page.locator('.exercise-body .voix-btn').first().click(); const f = page.locator('#voix-picker'); await f.waitFor(); await page.waitForTimeout(400); return f; };
const enCours = async (page) => { const f = await fenetre(page); await f.getByRole('button', { name: /Enregistrer ma voix|نسجل صوتي/ }).click(); await page.waitForTimeout(500); };
const troisMots = (page) => page.evaluate(async () => {
  const db = await import(new URL('db.js', location.href).href); const cards = await db.getAllCards(); const id = 'obf-essai3';
  await db.putCards(['c-manger-pain', 'c-boire-eau', 'c-base-encore'].map((w, i) => ({ ...cards.find((x) => x.id === w), id: `onb-essai-${i + 1}`, wordId: w, cat: id, order: i, gridRow: 1, gridCol: i + 1, positions: { 4: { row: 1, col: i + 1 } }, hidden: false })));
  await db.updateSetting('obfGrids', () => [{ id, name: 'Mes premiers mots', emoji: '⭐', color: '#F4B400', colorSoft: '#C9B273' }]);
});
const journal = async (page) => { await regler(page); await unlockParent(page); await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click(); await page.getByRole('button', { name: 'Ouvrir le journal ABC' }).click(); await page.getByRole('button', { name: /Enregistrer l’observation/ }).waitFor(); };

// Chaque pièce va à sa place, avec les vrais gestes du doigt.
const finirPuzzle = (page) => page.evaluate(() => { const area = document.querySelector('.puzzle-area'); const f = area.querySelector('.puzzle-frame'); const large = parseFloat(f.style.width); [...area.querySelectorAll('.puzzle-piece')].forEach((p, i) => { const [w, ht, x, y] = ['width', 'height', 'left', 'top'].map((k) => parseFloat(p.style[k])); const cols = Math.round(large / w); p.setPointerCapture = () => {}; const e = (type, cx, cy) => p.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: cx, clientY: cy, bubbles: true })); const [dx, dy] = [4 + (i % cols) * w - x, 4 + Math.floor(i / cols) * ht - y]; e('pointerdown', 0, 0); e('pointermove', dx, dy); e('pointerup', dx, dy); }); });

const P = [360, 640]; const vues = [];
const vue = (n, ecran, moteur, nom, faire) => vues.push([n, ecran, moteur, nom, faire]);
vue(34, P, 'petit', 'arreter-fenetre', async (page) => { await regler(page); await enCours(page); });
vue(35, P, 'petit', 'arreter-carte', async (page) => { await regler(page); await parler(page); await unlockParent(page); await visibleCards(page).first().click(); const r = page.locator('#editor [data-act="rec"]').first(); await r.click(); await page.waitForTimeout(400); await centre(page.locator('#editor [data-act="rec"]').first()); });
vue(36, [402, 874], 'grand', 'bord-grand-telephone', async (page) => { await regler(page); await fenetre(page); });
vue(37, [820, 1180], 'grand', 'bord-tablette', async (page) => { await regler(page); await fenetre(page); });
vue(38, P, 'petit', 'un-seul-mot', async (page) => { await regler(page, { lang: 'dr', darijaScript: 'arabe' }); await unlockParent(page); await page.evaluate(async () => { const at = (x) => import(new URL(x, location.href).href); const [s, db, w] = await Promise.all([at('modules/spaces.js'), at('db.js'), at('modules/widgets.js')]); w.markGameDemoSeen('B.1', { persist: false }); s.createNavigator({ container: document.getElementById('view'), state: { lang: 'dr', parent: true, cards: await db.getAllCards(), onlyReviewed: false, space: 'session' }, goHome() {}, renderAll() {}, renderAllTalk() {} }).openGoal('B.1'); }); await page.waitForTimeout(900); await centre(page.locator('.photo-hint').first()); });
vue(39, [360, 739], 'petit', 'cabinet-fiche-recue', async (page) => {
  await openTalkGrid(page); await page.evaluate(semerEspaces); await unlockParent(page);
  const fiche = await page.evaluate(async () => { const c = (p) => import(new URL(p, location.href).href); const [{ buildFollowupCard }, { normalizeFollowup }] = await Promise.all([c('modules/followup.js'), c('modules/followup-schema.js')]); return JSON.stringify(normalizeFollowup(await buildFollowupCard({ code: 'KALI-7Q4M', pour: 'psy' }))); });
  await page.locator('#spaces [data-space="home"]').click(); await page.locator('.home-therapist').click(); await page.locator('[data-lotaa="hub-import"]').or(page.getByRole('button', { name: 'Importer une fiche Kalimati', exact: true })).first().click();
  await page.locator('.screen.cabinet input[type="file"]').setInputFiles({ name: 'kalimati-fiche-KALI-7Q4M.json', mimeType: 'application/json', buffer: Buffer.from(fiche) }); await page.locator('.cab-message').filter({ hasText: 'importée' }).waitFor();
});
vue(40, [320, 568], 'petit', 'oups', async (page) => { await openTalkGrid(page); await troisMots(page); await regler(page); await parler(page); await page.locator('.talk-cat[data-cat="obf-essai3"]').click(); });
vue(41, P, 'petit', 'bande-vide', async (page) => { await regler(page); await parler(page); await page.locator('.talk-cat[data-cat="manger"]').click(); await visibleCards(page).first().click(); await page.locator('#spaces [data-space="home"]').click(); await page.locator('#btn-lang').click(); await page.locator('.lang-dialog .lang-choice[lang^="it"]').first().click(); });
vue(50, [390, 664], 'petit', 'petites', async (page) => { await regler(page, { cols: 5 }); await parler(page); });
for (const [n, cols] of [[42, 4], [43, 3], [44, 2]]) vue(n, [390, 664], 'grand', `taille-${cols}`, async (page) => { await regler(page, { cols }); await parler(page); });
vue(45, [844, 390], 'grand', 'couche-tres-grandes', async (page) => { await regler(page, { cols: 2 }); await parler(page); });
vue(46, P, 'petit', 'journal-ouverture', async (page) => { await journal(page); await centre(page.locator('.abc-chip').filter({ hasText: '1 · Léger' })); });
vue(47, P, 'petit', 'journal-enregistrer-sans-rien', async (page) => { await journal(page); await page.getByRole('button', { name: /Enregistrer l’observation/ }).click(); await page.waitForTimeout(500); if (VERSION === 'avant') await centre(page.locator('.abc-history-row').first()); });
vue(48, P, 'petit', 'journal-ligne', async (page) => { await journal(page); await page.locator('.abc-chip').filter({ hasText: 'Fuite / quitter' }).click(); await page.locator('.abc-chip').filter({ hasText: '3 · Élevé' }).click(); await page.getByRole('button', { name: /Enregistrer l’observation/ }).click(); await page.locator('.abc-history-row').first().waitFor(); await centre(page.locator('.abc-history-row').first()); });
vue(49, P, 'petit', 'puzzle-fini', async (page) => {
  await regler(page); await page.evaluate(async () => { const at = (x) => import(new URL(x, location.href).href); const [s, db, w] = await Promise.all([at('modules/spaces.js'), at('db.js'), at('modules/widgets.js')]); w.markGameDemoSeen('B.14', { persist: false }); s.createNavigator({ container: document.getElementById('view'), state: { lang: 'fr', parent: false, cards: await db.getAllCards(), onlyReviewed: false, space: 'session' }, goHome() {}, renderAll() {}, renderAllTalk() {} }).openGoal('B.14'); });
  await page.waitForTimeout(900); await finirPuzzle(page); await page.waitForTimeout(600); await centre(page.locator('.puzzle-area + *').first());
});

for (const [n, [width, height], moteur, nom, faire] of vues) {
  test(`${n} ${nom}`, async ({ page }, info) => {
    test.skip(info.project.name !== moteur); page.setDefaultTimeout(8_000);
    await page.addInitScript(micro); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.setViewportSize({ width, height });
    const ou = `${DOSSIER}/${VERSION}`; mkdirSync(ou, { recursive: true }); let etat = 'ok';
    try { await faire(page); } catch (error) { etat = `GESTE RATÉ : ${String(error.message).split('\n')[0]}`; }
    await page.waitForTimeout(500); await page.screenshot({ path: `${ou}/${n}-${nom}.png` });
    appendFileSync(`${DOSSIER}/journal-photos.txt`, `${VERSION} ${n} ${nom} | ${etat}\n`);
  });
}
void expect;
