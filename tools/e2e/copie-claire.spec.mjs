// « Copie claire » (Aziz, 01/01/2027) : la sauvegarde, jouée avec les vrais boutons dans la vraie application, à 320 points.
// Ce que Node ne sait pas voir : le bouton qui reste à toucher est sous les yeux, entier, et rien ne dépasse, en français, en darija et en arabe.
// Tout est inventé : aucun enfant réel, aucun prénom. Chaque essai échoue sur le code d'avant (2bbbc6a).
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK, SANS_CACHES, disableOfflineCache, estRouge, openTalkGrid, unlockParent } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
  await page.setViewportSize({ width: 320, height: 568 });
});

const DOUBLE = 700; // un double toucher involontaire est ignoré pendant ce temps (deux-touchers.js)
const ECRITURES = [['fr', null, 'français'], ['dr', 'arabe', 'darija'], ['ar', null, 'arabe'], ['dr', 'latin', 'darija en lettres latines']];
const panneau = (page) => page.locator('#backup-panel'); const suivant = (page) => page.locator('#backup-save'); const trouve = (page) => panneau(page).locator('.fichier-trouve');
const reglages = async (page) => { const b = page.locator('#pb-toggle'); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); await expect(page.locator('#parent-bar')).toHaveClass(/open/); };
const reglage = (page, cle) => page.evaluate(async (k) => (await import(new URL('db.js', location.href).href)).getSetting(k), cle);
const largeur = async (page, quoi) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${quoi} : rien ne dépasse`).toBeLessThanOrEqual(1);
const pasDeRouge = async (page, racine) => { for (const c of await page.locator(racine).evaluateAll((l) => l.flatMap((b) => [b, ...b.querySelectorAll('*')]).filter((el) => el.getClientRects().length).map((el) => getComputedStyle(el).color))) expect(estRouge(c), c).toBe(false); };
// Entier dans l'écran, et rien n'est posé dessus, ni en haut, ni au milieu, ni en bas : l'adulte le voit sans faire glisser la page.
// (Le milieu seul ne suffisait pas : la barre du bas coupait « Je l'ai trouvé » dans Progrès, et l'essai passait une fois sur deux.)
const sousLesYeux = (locator) => locator.evaluate((el) => {
  const r = el.getBoundingClientRect(); const libre = (y) => { const dessus = document.elementFromPoint(r.left + r.width / 2, y); return Boolean(dessus && el.contains(dessus)); };
  return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth + 1 && libre(r.top + 3) && libre(r.top + r.height / 2) && libre(r.bottom - 3);
});
// Une ancienne sauvegarde de deux jours, et une photo à la famille si on la demande.
const famille = (page, { avecPhoto = false, langue = ['fr', null], enAttente = null } = {}) => page.evaluate(async ({ avecPhoto: photo, langue: [lang, script], enAttente: fiche }) => {
  const db = await import(new URL('db.js', location.href).href); const at = Date.now() - 2 * 86400000; const eau = (await db.getAllCards()).find((c) => c.id === 'c-boire-eau');
  if (photo) await db.putCard({ ...eau, audios: { fr: new Blob(['voix inventée'], { type: 'audio/webm' }) } });
  await db.setSettings({ lang, ...(script ? { darijaScript: script } : {}), lastBackupAt: at, lastBackupContent: { at, medias: true, mediasAt: at }, backupPending: fiche && { ...fiche, at: Date.now() - fiche.avant } });
}, { avecPhoto, langue, enAttente });
const revenir = async (page) => { await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); await unlockParent(page); await reglages(page); };

for (const [lang, script, nom] of ECRITURES) {
  test(`Copie claire a — ${nom} : chaque bouton à toucher est sous les yeux, et le ✅ vient seulement à la fin`, async ({ page }) => {
    await openTalkGrid(page); await famille(page, { avecPhoto: true, langue: [lang, script] }); await revenir(page);
    const vu = async (bouton, quoi) => { await expect(bouton, quoi).toBeVisible(); await expect.poll(() => sousLesYeux(bouton), `${quoi} : sous les yeux`).toBe(true); await largeur(page, quoi); await pasDeRouge(page, '#backup-panel'); const t = (await panneau(page).innerText()).replace(/kalimati-[\w.-]+/g, ''); if (lang !== 'fr') expect(t, `${quoi} : sans français`).not.toMatch(script === 'latin' ? /[\u0600-\u06ff]/ : /[a-zà-ÿ]{3,}/i); return t; };
    await page.locator('#export').click();
    const reponses = panneau(page).locator('.backup-actions .btn'); await vu(reponses.first(), 'la question des photos'); await expect(reponses).toHaveCount(2); await vu(reponses.last(), 'la seconde réponse');
    await page.waitForTimeout(DOUBLE); await reponses.first().click();
    expect(await vu(suivant(page), 'garder le fichier'), 'pas fini : pas de ✅').not.toContain('✅'); await page.waitForTimeout(DOUBLE);
    const attente = page.waitForEvent('download'); await suivant(page).click(); const fichier = await attente;
    expect(await vu(trouve(page), 'trouver le fichier'), 'pas fini : pas de ✅').not.toContain('✅'); await expect(panneau(page)).toContainText(fichier.suggestedFilename()); await expect(page.locator('#backup-age')).toContainText('⚠️');
    await page.waitForTimeout(DOUBLE); await trouve(page).click(); await expect(panneau(page)).toContainText('✅'); await expect(page.locator('#backup-age')).toContainText('✅'); await expect.poll(() => reglage(page, 'backupPending')).toBeNull();
    expect((await reglage(page, 'lastBackupContent')).medias, 'avec les photos et les voix, comme choisi').toBe(true);
  });
}

test('Copie claire b — l’adulte part avant la fin : en revenant, Kalimati montre ce qui reste', async ({ page }) => {
  await openTalkGrid(page); await famille(page); await revenir(page); const avant = await reglage(page, 'lastBackupAt');
  await page.locator('#export').click(); await expect(suivant(page)).toBeVisible(); await page.waitForTimeout(DOUBLE); const attente = page.waitForEvent('download'); await suivant(page).click(); const nom = (await attente).suggestedFilename(); await expect(trouve(page)).toBeVisible(); await expect.poll(async () => (await reglage(page, 'backupPending'))?.etape).toBe('donnee');
  await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible(); await expect(page.locator('#backup-reminder'), 'côté enfant : rien').toHaveCount(0);
  await unlockParent(page); await expect(page.locator('#backup-pill-label')).toHaveText('Sauvegarde · à finir'); await reglages(page);
  const rappel = page.locator('#backup-reminder'); await expect(rappel).toContainText('Une sauvegarde est commencée, pas finie.'); await largeur(page, 'le rappel'); await rappel.getByRole('button', { name: 'Finir la sauvegarde' }).click();
  await expect.poll(() => sousLesYeux(trouve(page)), '« Je l’ai trouvé » est sous les yeux').toBe(true); await expect(panneau(page)).toContainText(nom); expect(await reglage(page, 'lastBackupAt')).toBe(avant);
  await trouve(page).click(); await expect(panneau(page)).toContainText('✅'); await expect(rappel).toHaveCount(0); expect(await reglage(page, 'lastBackupAt')).toBeGreaterThan(avant); await expect(page.locator('#backup-age')).toContainText('aujourd’hui');
});

test('Copie claire c — sur un iPhone, fermer la feuille de partage n’est pas une sauvegarde, et l’écran le dit', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { if (!window.feuilleGardee) throw new DOMException('annulé', 'AbortError'); } });
    Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1' });
  });
  await openTalkGrid(page); await famille(page); await revenir(page); const avant = await reglage(page, 'lastBackupAt');
  await page.locator('#export').click(); await expect(suivant(page)).toHaveText('Choisir où garder le fichier'); await page.waitForTimeout(DOUBLE); await suivant(page).click();
  await expect(panneau(page)).toContainText('Aucun endroit n’a été choisi'); await expect(panneau(page)).not.toContainText('✅'); await expect.poll(() => sousLesYeux(suivant(page)), 'le bouton pour recommencer est sous les yeux').toBe(true); expect(await reglage(page, 'lastBackupAt')).toBe(avant); await largeur(page, 'la feuille fermée');
  await page.evaluate(() => { window.feuilleGardee = true; }); await page.waitForTimeout(DOUBLE); await suivant(page).click(); await expect(panneau(page)).toContainText('✅'); await expect.poll(() => reglage(page, 'lastBackupAt')).toBeGreaterThan(avant);
});

test('Copie claire d — commencée hier, jamais gardée : recommencer ou annuler, et l’explication sous la date', async ({ page }) => {
  await openTalkGrid(page); await famille(page, { enAttente: { avant: 86400000, nom: 'kalimati-sauvegarde-essai.json', etape: 'prete', medias: false, illisibles: 0 } }); await revenir(page);
  await page.locator('.hub-sauvegarde').evaluate((el) => { el.open = true; }); await expect(panneau(page)).toContainText('ne sait pas si le fichier est gardé'); const explique = page.locator('#backup-explique'); await expect(explique).toContainText('ne fait pas de sauvegarde tout seul'); await largeur(page, 'le retour');
  const avant = await reglage(page, 'lastBackupAt'); await panneau(page).getByRole('button', { name: 'Annuler cette sauvegarde' }).click(); await expect(panneau(page)).toContainText('Rien n’est effacé'); await expect(page.locator('#backup-reminder')).toHaveCount(0); await expect.poll(() => reglage(page, 'backupPending')).toBeNull(); expect(await reglage(page, 'lastBackupAt')).toBe(avant); await expect(page.locator('#backup-age')).toHaveText('✅ Dernière sauvegarde : il y a 2 jours.');
});

// La sauvegarde chiffrée, commencée dans Progrès puis laissée là : l'étape qui reste se retrouve dans les Réglages parent, sous les yeux.
test('Copie claire e — la chiffrée quittée en route se finit dans les réglages', async ({ page }) => {
  page.on('dialog', async (d) => { if (d.type() === 'prompt') await d.accept('balancoire-verte-2026'); else await d.accept(); });
  await openTalkGrid(page); await famille(page); await revenir(page); await page.locator('#pb-toggle').click(); await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  const attente = page.waitForEvent('download'); await page.locator('.beta-parent-box').getByRole('button', { name: /Exporter la sauvegarde chiffrée/ }).click(); await attente; const dansProgres = page.locator('.beta-parent-box .fichier-trouve'); await expect(dansProgres).toBeVisible(); await expect.poll(() => sousLesYeux(dansProgres), 'dans Progrès aussi, le bouton est sous les yeux').toBe(true); await largeur(page, 'la chiffrée');
  await page.locator('#spaces [data-space="home"]').click(); await page.locator('#backup-pill').click(); await expect.poll(() => sousLesYeux(trouve(page)), 'la pastille mène au geste qui reste').toBe(true); await expect(panneau(page)).toContainText('gardez le mot de passe');
  await page.waitForTimeout(DOUBLE); await trouve(page).click(); await expect(panneau(page)).toContainText('✅'); await expect.poll(() => reglage(page, 'backupPending')).toBeNull();
});

// « Sauvegarder » touché une seconde fois. Tout de suite : le geste qui reste est toujours là. Après un ajout : un autre fichier, jamais l'ancien.
test('Copie claire f — « Sauvegarder » retouché : l’étape reste, mais un ajout demande un autre fichier', async ({ page }) => {
  await openTalkGrid(page); await famille(page); await revenir(page); const avant = await reglage(page, 'lastBackupAt'); const exporter = page.locator('#export');
  await exporter.click(); await expect(suivant(page)).toBeVisible(); await page.waitForTimeout(DOUBLE); const premier = page.waitForEvent('download'); await suivant(page).dblclick(); await premier; await expect(trouve(page)).toBeVisible();
  await page.waitForTimeout(DOUBLE); await expect(panneau(page), 'un double toucher ne dit pas « trouvé »').not.toContainText('✅'); expect(await reglage(page, 'lastBackupAt')).toBe(avant); await expect.poll(async () => (await reglage(page, 'backupPending'))?.etape).toBe('donnee'); const fiche = await reglage(page, 'backupPending');
  await exporter.click(); await page.waitForTimeout(400); await expect(trouve(page), 'retouché tout de suite').toBeVisible(); await expect.poll(() => sousLesYeux(trouve(page)), 'et sous les yeux').toBe(true); expect((await reglage(page, 'backupPending')).at).toBe(fiche.at);
  await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); const eau = (await db.getAllCards()).find((c) => c.id === 'c-boire-eau'); await db.putCard({ ...eau, audios: { fr: new Blob(['voix inventée'], { type: 'audio/webm' }) } }); });
  await page.waitForTimeout(DOUBLE); await exporter.click(); const reponses = panneau(page).locator('.backup-actions .btn'); await expect(reponses, 'deux réponses ; finir l’ancienne n’est plus proposé').toHaveCount(2); await expect.poll(() => sousLesYeux(reponses.nth(1)), 'les deux réponses sont sous les yeux').toBe(true); await largeur(page, 'la question par-dessus une étape');
  await page.waitForTimeout(DOUBLE); await page.locator('#backup-pill').click(); await expect.poll(() => sousLesYeux(trouve(page)), 'la pastille ramène à celle qui attend').toBe(true); await expect(panneau(page), 'et l’écran dit que l’ajout n’y est pas').toContainText('ajouté quelque chose après ce fichier, il n’y est pas'); await largeur(page, 'la phrase de plus'); await page.waitForTimeout(DOUBLE); await exporter.click(); await page.waitForTimeout(DOUBLE); await reponses.first().click(); await expect(suivant(page), 'un autre fichier').toBeVisible();
  await expect.poll(async () => (await reglage(page, 'backupPending')).at).toBeGreaterThan(fiche.at); expect((await reglage(page, 'backupPending')).medias).toBe(true);
});

// « Stockage » (02/01/2027) : une vidéo qui n'est dans aucun fichier ne part jamais avec les autres, et l'avertissement se lit en entier à 320 points.
// Sur le code d'avant, le premier nettoyage effaçait les trois vidéos, avec le même texte pour toutes.
const presquePlein = () => { const estimate = async () => ({ usage: 92, quota: 100 }); if (navigator.storage) { const proto = Object.getPrototypeOf(navigator.storage); if (proto) Object.defineProperty(proto, 'estimate', { configurable: true, value: estimate }); Object.defineProperty(navigator.storage, 'estimate', { configurable: true, value: estimate }); } else Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate } }); };
const filmer = (page, rangs) => page.evaluate(async (liste) => { const db = await import(new URL('db.js', location.href).href); const cartes = (await db.getAllCards()).sort((a, b) => (a.id < b.id ? -1 : 1)); for (const i of liste) await db.putCard({ ...cartes[i], video: new Blob([`film inventé ${i}`], { type: 'video/mp4' }) }); }, rangs);
const films = (page) => page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); return (await db.getAllCards()).filter((c) => c.video).length; });
const ouvrirStockage = async (page) => { const b = page.locator('#pb-toggle'); if (await b.getAttribute('aria-expanded') === 'true') await b.click(); await page.locator('#spaces [data-space="progress"]').click(); await page.locator('#storage-warning .storage-open').click(); await expect(page.locator('.storage-row')).toHaveCount(3); };
for (const [lang, script, nom] of ECRITURES.slice(0, 3)) {
  test(`Copie claire g — ${nom} : « Stockage » garde la vidéo qui n’est dans aucun fichier, et le dit`, async ({ page }) => {
    await page.addInitScript(presquePlein); await openTalkGrid(page); await famille(page, { langue: [lang, script] }); await filmer(page, [0, 1]); await revenir(page);
    await page.locator('#export').click(); const avec = panneau(page).locator('.backup-actions .btn').first(); await expect(avec).toBeVisible(); await page.waitForTimeout(DOUBLE); await avec.click(); await expect(suivant(page)).toBeVisible(); await page.waitForTimeout(DOUBLE); const attente = page.waitForEvent('download'); await suivant(page).click(); await attente; await expect(trouve(page)).toBeVisible();
    await filmer(page, [2]); await page.waitForTimeout(DOUBLE); await trouve(page).click(); await expect(panneau(page)).toContainText('✅'); // ajoutée trop tard : pas dans ce fichier
    await ouvrirStockage(page); const ligne = page.locator('.storage-row').first(); const note = page.locator('.storage-note');
    const avertit = async (quoi, dit) => { await ligne.click(); await expect(ligne).toHaveAttribute('data-armed', 'true'); for (const l of await ligne.locator('.storage-line').all()) await expect.poll(() => sousLesYeux(l), `${quoi} : chaque phrase se lit en entier`).toBe(true); await largeur(page, quoi); await pasDeRouge(page, '.storage-screen'); if (lang !== 'fr') expect(await ligne.innerText(), `${quoi} : sans français`).not.toMatch(/[a-zà-ÿ]{3,}/i); else for (const d of dit) await expect(ligne).toContainText(d); };
    await avertit('deux gardées, une pas', ['Vidéos à retirer : 2. Déjà sauvegardées aujourd’hui.', 'car elles ne sont pas dans ce fichier : 1.']); expect(await films(page)).toBe(3);
    await page.waitForTimeout(DOUBLE); await ligne.click(); await expect.poll(() => films(page), 'la troisième est toujours là').toBe(1); await expect.poll(() => sousLesYeux(note), 'le résultat est sous les yeux').toBe(true); if (lang === 'fr') await expect(note).toContainText('Gardez toujours le fichier que vous avez'); await expect(ligne).not.toHaveAttribute('data-armed', 'true'); await page.waitForTimeout(DOUBLE);
    await avertit('la dernière, dans aucun fichier', ['Vidéos absentes de votre dernière sauvegarde : 1.', '1 vidéo sera retirée pour toujours. Sauvegardez-la d’abord.']); expect(await films(page)).toBe(1);
    // « Sauvegarder avant de nettoyer », après avoir touché « Retirer les vidéos » : la réponse finale vient, et elle reste.
    await page.locator('.storage-row').nth(1).click(); await expect(suivant(page)).toBeVisible(); await page.waitForTimeout(DOUBLE); const second = page.waitForEvent('download'); await suivant(page).click(); await second; await expect(trouve(page)).toBeVisible(); await page.waitForTimeout(DOUBLE); await trouve(page).click();
    await expect(note).toContainText('✅'); await page.waitForTimeout(9000); await expect(note, 'quelques secondes après, elle est toujours là').toContainText('✅'); await page.locator('#pb-toggle').click(); await expect(ligne).toBeVisible(); await avertit('maintenant gardée', ['Vidéos à retirer : 1. Déjà sauvegardées aujourd’hui.']); expect(await films(page)).toBe(1);
  });
}

test('Copie claire h — une famille sans photo ni voix à elle ne lit pas qu’elles manquent', async ({ page }) => {
  await openTalkGrid(page); await famille(page); await revenir(page); const sans = async (quoi) => expect(await panneau(page).textContent(), quoi).not.toMatch(/ans les photos/);
  await page.locator('#export').click(); await expect(suivant(page)).toBeVisible(); await sans('fabriqué'); await page.waitForTimeout(DOUBLE); const attente = page.waitForEvent('download'); await suivant(page).click(); await attente; await expect(trouve(page)).toBeVisible(); await sans('téléchargé'); await page.waitForTimeout(DOUBLE); await trouve(page).click(); await expect(panneau(page)).toContainText('✅'); await sans('fini');
  // Une famille qui en a, et qui répond « Non » : la phrase vient, sans rien déplier.
  await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); const eau = (await db.getAllCards()).find((c) => c.id === 'c-boire-eau'); await db.putCard({ ...eau, audios: { fr: new Blob(['voix inventée'], { type: 'audio/webm' }) } }); });
  await page.waitForTimeout(DOUBLE); await page.locator('#export').click(); const non = panneau(page).locator('.backup-actions .btn').nth(1); await expect(non).toBeVisible(); await page.waitForTimeout(DOUBLE); await non.click(); await expect(suivant(page)).toBeVisible(); await expect(panneau(page).getByText(/ans les photos/).first(), 'à celle qui en a, c’est dit').toBeVisible();
});
