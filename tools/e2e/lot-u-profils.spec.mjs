// Lot U (v10.91) : dans un vrai navigateur — démarrage propre à chaque profil professionnel,
// accueil adapté, profil modifiable en mode adulte. Aucun réseau, aucun compte.
import { test, expect } from '@playwright/test';
import { openTalkGrid, visibleCards, unlockParent, SANS_CACHES, disableOfflineCache } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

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
    if (!url.startsWith('http://127.0.0.1') && !/^(data|blob|about):/.test(url)) external.push(url);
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
  await expect(screen).toContainText('Sur l’accueil, quand le cadenas est ouvert, vous trouverez :'); // 11.10
  await expect(screen).toContainText('Restez appuyé 3 secondes sur le cadenas');
  await page.locator('#profile-finish').click({ delay: 3200 }); // Lot AL (A07-03) : garder 3 secondes
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
  await expect(page.locator('.screen.cabinet')).toBeVisible();

  const saved = await page.evaluate(() => globalThis.KalimatiStorage.getItem('usageProfile'));
  expect(saved).toBe('ortho');
  const done = await page.evaluate(async () => (await (await import('/db.js')).getSetting('onboardingDone')));
  expect(done).toBe(true);

  // À l'ouverture suivante, le cadenas est fermé : l'accueil est celui de l'enfant, sans l'encart de première ouverture.
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await expect(page.locator('.onboarding-callout, .profile-pro-btn')).toHaveCount(0);
  await expect(page.locator('.profile-home')).toHaveCount(0);
  expect(external).toEqual([]); // sans exception : Supabase, ARASAAC et Wikipédia étaient écartés de ce contrôle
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
  await expect(visibleCards(page).first()).toBeVisible(); // la grille est ouverte
  // Le réglage est écrit pendant la fin du démarrage : on attend qu'il soit en base.
  await expect.poll(() => page.evaluate(async () => (await (await import('/db.js')).getSetting('studyMode'))), { timeout: 10_000 }).toBe(true);
  await expect(page.locator('#spaces [data-space="session"]')).toHaveCount(0); // les jeux sont cachés tout de suite…
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await expect(page.locator('.home-grid .tile-day')).toBeVisible();
  await expect(page.locator('.profile-home')).toHaveCount(0); // 11.10 : cadenas fermé, rien d'adulte sur l'accueil
  await expect(page.locator('.home-grid .tile-play, #spaces [data-space="session"]')).toHaveCount(0); // … et à l'ouverture suivante
});

test('L U-e2e d — mode adulte : la ligne « Profil de cet appareil » change le profil sans rien effacer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Comme les autres parcours adultes : application prête (grille ouverte), puis cadenas, puis Accueil.
  await openTalkGrid(page);
  const cardIds = () => page.evaluate(async () => (await (await import('/db.js')).getAllCards()).map((card) => card.id).sort());
  const before = await cardIds();
  expect(before.length).toBeGreaterThan(0);
  await unlockParent(page);
  await page.locator('#spaces [data-space="home"]').click();
  const line = page.locator('.profile-line');
  await expect(line).toContainText('Parent ou famille');
  await line.click();
  await page.locator('.profile-picker .profile-dest[data-profile="psy"]').click();
  await expect(page.locator('.profile-picker [role="status"]')).toContainText('Profil enregistré');
  const saved = await page.evaluate(() => globalThis.KalimatiStorage.getItem('usageProfile'));
  expect(saved).toBe('psy');
  expect(await cardIds()).toEqual(before);
});

// 11.10 (Aziz, 24/12) : « l'espace pedopsychiatre apparait sur l'ecran d'accueil même quand le cadenas est fermé ».
// Fermé : l'accueil de l'enfant, le même que chez un parent. Ouvert : le bloc et toutes ses portes. Refermé : il part, sans recharger.
const PORTES = {
  ortho: ['cabinet', 'ateliers', 'grille', 'resume'],
  psy: ['cabinet', 'suivi', 'grille', 'resume'],
  ecole: ['grille', 'journee', 'seance'],
};
const accueilEnfant = (page) => page.locator('.screen.home').evaluate((home) => [...home.children].map((bloc) => bloc.className));
for (const [profil, portes] of Object.entries(PORTES)) {
  test(`L U-e2e e — ${profil} : cadenas fermé, ouvert, refermé`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openTalkGrid(page);
    await page.locator('#spaces [data-space="home"]').click();
    await expect(page.locator('.screen.home')).toBeVisible();
    const chezUnParent = await accueilEnfant(page);
    await page.evaluate((id) => globalThis.KalimatiStorage.setItem('usageProfile', id), profil);
    await page.goto('/');
    await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
    await page.evaluate(() => { window.memePage = true; });

    const ferme = async () => {
      await expect(page.locator('body')).not.toHaveClass(/\bparent\b/);
      await expect(page.locator('.profile-home, .profile-home-door, .profile-line, .home-therapist')).toHaveCount(0);
      expect(await accueilEnfant(page)).toEqual(chezUnParent);
    };
    await ferme();

    await unlockParent(page);
    const bloc = page.locator(`.profile-home[data-profile="${profil}"]`);
    await expect(bloc).toBeVisible();
    expect(await bloc.locator('.profile-home-door').evaluateAll((list) => list.map((porte) => porte.dataset.dest))).toEqual(portes);
    for (const porte of portes) await expect(bloc.locator(`[data-dest="${porte}"]`)).toBeEnabled();

    // Chaque porte s'ouvre et ramène à l'accueil de l'adulte.
    for (const porte of portes) {
      await page.locator(`.profile-home-door[data-dest="${porte}"]`).click();
      await expect(page.locator('.screen.home:visible .profile-home').or(page.locator('.brief-overlay'))).toHaveCount(porte === 'resume' ? 2 : 0);
      if (porte === 'resume') await page.locator('.brief-overlay .lotx-close').click();
      else await page.locator('#spaces [data-space="home"]').click();
      await expect(bloc).toBeVisible();
    }
    await expect(async () => { // le cadenas ne se referme pas dans la seconde et demie qui suit son ouverture
      await page.locator('#lock').click();
      await expect(page.locator('body')).not.toHaveClass(/\bparent\b/, { timeout: 300 });
    }).toPass({ timeout: 10_000 });
    await ferme();
    expect(await page.evaluate(() => window.memePage)).toBe(true); // rien n'a été rechargé
  });
}

// 11.10 : une fenêtre d'adulte met un instant à se charger. Cadenas refermé pendant ce temps, elle s'ouvrait par-dessus l'écran de l'enfant.
test('L U-e2e f — cadenas refermé juste après le toucher : aucune fenêtre d’adulte ne s’ouvre', async ({ page }) => {
  test.setTimeout(90_000); // cinq appuis de 3 s et leurs attentes : 43 s sur une machine rapide, la limite de 45 s tombait au hasard (rouge le 25/12/2026)
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openTalkGrid(page);
  await page.evaluate(async () => {
    globalThis.KalimatiStorage.setItem('usageProfile', 'psy');
    // Un objectif en cours : sans lui, l'accueil adulte ne montre ni « Objectifs » ni « Fiches conseils ».
    const { setSetting } = await import(new URL('db.js', location.href).href);
    await setSetting('focusGoals', [{ goalId: 'D.1', freq: '1_jour', place: 'maison', since: '2026-12-01', updatedAt: Date.now() }]);
  });
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  const toucherPuisFermer = async (bouton) => {
    await unlockParent(page);
    await expect(page.locator(bouton).first()).toBeAttached();
    await page.waitForTimeout(1700); // le cadenas ne se referme pas dans la seconde et demie qui suit son ouverture
    await page.evaluate((cible) => { document.querySelector(cible).click(); document.getElementById('lock').click(); }, bouton);
    await expect(page.locator('body')).not.toHaveClass(/\bparent\b/);
    await page.waitForTimeout(2500);
    await expect(page.locator('dialog[open], .brief-overlay, [data-fenetre], .about-me-overlay')).toHaveCount(0);
  };
  for (const bouton of ['#wizard-btn', '.profile-home-door[data-dest="resume"]', '.period-home-open', '.period-home-tips']) {
    await toucherPuisFermer(bouton);
    await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  }
  // 11.11 : la même chose pour une carte de la grille. Cadenas ouvert, « Modifier la carte » s'ouvre toujours.
  await page.locator('.home-grid .tile-talk').click();
  const carte = 'main .grid button.card';
  await toucherPuisFermer(carte);
  await unlockParent(page);
  await visibleCards(page).first().click();
  await expect(page.locator('#editor')).toBeVisible();
});
