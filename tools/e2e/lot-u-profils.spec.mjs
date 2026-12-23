// Lot U (v10.91) : dans un vrai navigateur — démarrage propre à chaque profil professionnel,
// accueil adapté, profil modifiable en mode adulte. Aucun réseau, aucun compte.
import { test, expect } from '@playwright/test';
import { openTalkGrid } from './support.mjs';

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(3100);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}

test('L U-e2e a — premier lancement : le parent garde un seul bouton principal, les pros ont leurs boutons', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const callout = page.locator('.onboarding-callout');
  await expect(callout).toBeVisible();
  await expect(callout.locator('.btn.primary')).toHaveCount(1);
  await expect(callout.locator('.profile-pro-btn')).toHaveCount(3);
  await expect(callout.locator('.profile-pro-btn[data-profile="ortho"]')).toContainText('Orthophoniste');
});

test('L U-e2e b — orthophoniste : langue, départ « cabinet », espace adulte ouvert', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const external = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('data:') && !url.startsWith('blob:')) external.push(url);
  });
  await page.goto('/');
  await page.locator('.profile-pro-btn[data-profile="ortho"]').click();
  const screen = page.locator('.screen.profile-journey');
  await expect(screen).toHaveAttribute('data-step', '1');
  await expect(screen).toHaveAttribute('data-profile', 'ortho');
  await page.locator('[data-profile-lang="fr"]').click();
  await expect(screen).toHaveAttribute('data-step', '2');
  await expect(page.locator('.profile-dest[data-dest="cabinet"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#profile-next').click();
  await expect(screen).toHaveAttribute('data-step', '3');
  await page.locator('#profile-finish').click({ delay: 3200 }); // Lot AL (A07-03) : garder 3 secondes
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
  await expect(page.locator('.screen.cabinet')).toBeVisible();

  const saved = await page.evaluate(() => globalThis.KalimatiStorage.getItem('usageProfile'));
  expect(saved).toBe('ortho');
  const done = await page.evaluate(async () => (await (await import('/db.js')).getSetting('onboardingDone')));
  expect(done).toBe(true);

  // L'accueil montre maintenant l'espace orthophoniste, et plus l'encart du parent.
  await page.goto('/');
  await expect(page.locator('.onboarding-callout')).toHaveCount(0);
  await expect(page.locator('.profile-home[data-profile="ortho"]')).toBeVisible();
  await expect(page.locator('.profile-home-door[data-dest="cabinet"]')).toHaveClass(/is-locked/);
  expect(external.filter((url) => !/supabase|arasaac|wiki/.test(url))).toEqual([]);
});

test('L U-e2e c — AVS / école : jeux cachés par défaut, grille ouverte', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('.profile-pro-btn[data-profile="ecole"]').click();
  await page.locator('[data-profile-lang="fr"]').click();
  await expect(page.locator('#profile-study')).toBeChecked();
  await expect(page.locator('.profile-dest[data-dest="grille"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#profile-next').click();
  await page.locator('#profile-finish').click();
  await expect(page.locator('body')).not.toHaveClass(/\bparent\b/);
  // Le réglage est écrit pendant la fin du démarrage : on attend qu'il soit en base.
  await expect.poll(() => page.evaluate(async () => (await (await import('/db.js')).getSetting('studyMode'))), { timeout: 10_000 }).toBe(true);
  await page.goto('/');
  await expect(page.locator('.profile-home[data-profile="ecole"]')).toBeVisible();
});

test('L U-e2e d — mode adulte : la ligne « Profil de cet appareil » change le profil sans rien effacer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Comme les autres parcours adultes : application prête (grille ouverte), puis cadenas, puis Accueil.
  await openTalkGrid(page);
  const before = await page.evaluate(async () => (await (await import('/db.js')).getAllCards?.())?.length ?? null);
  await unlockParent(page);
  await page.locator('#spaces [data-space="home"]').click();
  const line = page.locator('.profile-line');
  await expect(line).toContainText('Parent ou famille');
  await line.click();
  await page.locator('.profile-picker .profile-dest[data-profile="psy"]').click();
  await expect(page.locator('.profile-picker [role="status"]')).toContainText('Profil enregistré');
  const saved = await page.evaluate(() => globalThis.KalimatiStorage.getItem('usageProfile'));
  expect(saved).toBe('psy');
  const after = await page.evaluate(async () => (await (await import('/db.js')).getAllCards?.())?.length ?? null);
  expect(after).toBe(before);
});
