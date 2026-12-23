import { test, expect } from '@playwright/test';
import { disableOfflineCache, HOME_TILE_TALK, SANS_CACHES, unlockParent, visibleCards } from './support.mjs';

const SESSION_RE = /^ms-\d{10,16}-[a-f0-9]{8}$/;
const HELP_SENTENCE = "Cet outil sert seulement à compter. Il ne remplace pas l'avis d'un professionnel.";

async function resetJournal(page) {
  await page.evaluate(async () => {
    const journal = await import('/modules/utterance-log.js');
    await journal.clearUtteranceLogs();
    await journal.setUtteranceJournalEnabled(true);
  });
}

async function flush(page) {
  await page.evaluate(async () => {
    const journal = await import('/modules/utterance-log.js');
    await journal.flushUtteranceLogs();
  });
}

async function lockParent(page) {
  // Le verrou ignore un clic moins de 1,5 s après le déverrouillage (garde anti-reverrouillage accidentel).
  await page.waitForTimeout(1600);
  await page.locator('#lock').click();
  await expect(page.locator('body')).not.toHaveClass(/\bparent\b/);
}

async function openSeances(page) {
  await unlockParent(page);
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  await expect(page.locator('.measure-summary h3')).toHaveText('Séances de mesure');
  await page.getByRole('button', { name: 'Ouvrir Séances de mesure', exact: true }).click();
  await expect(page.locator('.measure-session')).toBeVisible();
  await expect(page.locator('.measure-session')).toHaveAttribute('aria-busy', 'false');
}

async function readMeasure(page) {
  return page.evaluate(async () => {
    const db = await import('/db.js');
    const [sessions, entries] = await Promise.all([db.getAllMeasureSessions(), db.getAllUtteranceLogs()]);
    return { sessions, entries };
  });
}

async function fillStartForm(page, fields = {}) {
  const { type = 'baseline', plannedMin = '10', observer = 'TST', activity = 'repas', place = 'maison' } = fields;
  await page.selectOption('#measure-type', type);
  await page.selectOption('#measure-planned', plannedMin);
  await page.fill('#measure-observer', observer);
  await page.selectOption('#measure-form-activity', activity);
  await page.selectOption('#measure-place', place);
}

async function seedNeutralSessions(page) {
  return page.evaluate(async () => {
    const db = await import('/db.js');
    const pad = (value) => String(value).padStart(2, '0');
    const localDay = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const morning = new Date();
    morning.setHours(10, 0, 0, 0);
    const t0 = morning.getTime();
    const hex = (value) => value.toString(16).padStart(8, '0');
    const session = (index, type, activity, place, plannedMin, offsetMin, durationMin, notes) => ({
      id: `ms-${t0 + offsetMin * 60000}-${hex(index)}`,
      type,
      startTs: t0 + offsetMin * 60000,
      endTs: t0 + (offsetMin + durationMin) * 60000,
      plannedMin,
      observer: 'TST',
      notes,
      activity,
      place,
    });
    const sessions = [
      session(1, 'baseline', 'repas', 'maison', 10, 0, 10, 'Note neutre A'),
      session(2, 'intervention', 'repas', 'maison', 10, 20, 10, 'Note neutre B'),
      session(3, 'intervention', 'livre', 'ecole', 15, 40, 15, ''),
      session(4, 'suivi', 'repas', 'cabinet', 5, 70, 5, 'Note neutre C'),
    ];
    let sequence = 0;
    const entry = (target, minute, source, wordIds) => {
      sequence += 1;
      const ts = target.startTs + minute * 60000;
      return {
        id: `u-${ts}-${sequence.toString(16).padStart(8, '0')}`,
        ts,
        day: localDay(new Date(ts)),
        wordIds,
        source,
        mode: 'carte',
        lang: 'dr',
        page: 'base:manger',
        session: target.id,
      };
    };
    const entries = [
      entry(sessions[0], 1, 'enfant', ['w-fixture-a']),
      entry(sessions[0], 2, 'enfant', ['w-fixture-b']),
      entry(sessions[0], 3, 'enfant', ['w-fixture-a']),
      entry(sessions[0], 4, 'modele', ['w-fixture-a']),
      entry(sessions[1], 1, 'enfant', ['w-fixture-c']),
      entry(sessions[1], 2, 'enfant', ['w-fixture-d']),
      entry(sessions[2], 1, 'enfant', ['w-fixture-e']),
      entry(sessions[3], 1, 'enfant', ['w-fixture-f']),
      {
        id: `u-${t0}-deadbeef`,
        ts: t0,
        day: localDay(new Date(t0)),
        wordIds: ['w-fixture-g'],
        source: 'enfant',
        mode: 'carte',
        lang: 'dr',
        page: 'base:manger',
        session: null,
      },
    ];
    for (const row of sessions) await db.putMeasureSession(row);
    await db.putUtteranceLogs(entries);
    return { sessions, day: localDay(new Date()) };
  });
}

async function readDownloadText(download) {
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

function parseCsvText(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ';') { row.push(cell); cell = ''; }
    else if (char === '\r' && source[i + 1] === '\n') {
      row.push(cell); rows.push(row); row = []; cell = ''; i += 1;
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

async function redColorsOf(locator) {
  return locator.evaluate((root) => {
    const isRed = (value) => {
      const channels = String(value || '').match(/\d+(?:\.\d+)?/g)?.slice(0, 3).map(Number);
      return channels?.length === 3 && channels[0] > 120 && channels[0] > channels[1] * 1.25 && channels[0] > channels[2] * 1.25;
    };
    return [...root.querySelectorAll('*')].flatMap((node) => {
      const style = getComputedStyle(node);
      return [style.color, style.backgroundColor, style.borderTopColor, style.fill, style.stroke]
        .filter((value) => isRed(value));
    });
  });
}

test('séance : démarrage, journal tagué, minuteur, reprise et fin', async ({ page }, testInfo) => {
  if (testInfo.project.name !== SANS_CACHES) await page.addInitScript(disableOfflineCache);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await resetJournal(page);
  await openSeances(page);

  await expect(page.getByText(HELP_SENTENCE, { exact: true })).toBeVisible();

  await page.locator('#measure-start').click();
  await expect(page.locator('#measure-status')).toHaveText(/Choisissez le type/);
  expect((await readMeasure(page)).sessions).toHaveLength(0);

  await page.evaluate(async () => {
    await (await import('/modules/utterance-log.js')).setUtteranceJournalEnabled(false);
  });
  await fillStartForm(page);
  await page.locator('#measure-start').click();
  await expect(page.locator('#measure-status')).toHaveText(/journal des mots est en pause/);
  expect((await readMeasure(page)).sessions).toHaveLength(0);
  await page.evaluate(async () => {
    await (await import('/modules/utterance-log.js')).setUtteranceJournalEnabled(true);
  });

  await page.locator('#measure-start').click();
  await expect(page.locator('.measure-active')).toBeVisible();
  const started = await readMeasure(page);
  expect(started.sessions).toHaveLength(1);
  const sessionId = started.sessions[0].id;
  expect(sessionId).toMatch(SESSION_RE);
  expect(started.sessions[0]).toMatchObject({
    type: 'baseline',
    plannedMin: 10,
    observer: 'TST',
    activity: 'repas',
    place: 'maison',
    endTs: null,
    notes: '',
  });

  const timer = page.locator('#measure-timer');
  await expect(timer).toBeVisible();
  await expect(timer).toHaveAttribute('aria-valuemax', '600000');
  await expect.poll(async () => Number(await timer.getAttribute('aria-valuenow'))).toBeGreaterThan(0);

  await lockParent(page);
  await expect(timer).toBeHidden();
  await page.locator('#spaces .space-btn').filter({ hasText: 'Parler' }).click();
  await expect(visibleCards(page).first()).toBeVisible();
  const cards = visibleCards(page);
  await cards.nth(0).click();
  await cards.nth(1).click();
  await flush(page);
  const afterTalk = await readMeasure(page);
  const tagged = afterTalk.entries.filter((entry) => entry.session === sessionId);
  expect(tagged).toHaveLength(2);
  expect(tagged.every((entry) => entry.source === 'enfant')).toBe(true);

  const startTs = started.sessions[0].startTs;
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  expect(await page.evaluate(async () => (await import('/modules/measure-session.js')).getActiveMeasureSessionId())).toBe(sessionId);
  const reloaded = await readMeasure(page);
  expect(reloaded.sessions).toHaveLength(1);
  expect(reloaded.sessions[0].startTs).toBe(startTs);
  expect(reloaded.sessions[0].endTs).toBeNull();

  await openSeances(page);
  await expect(page.locator('.measure-active')).toBeVisible();
  await expect(timer).toBeVisible();

  await page.locator('#measure-end').click();
  await expect(page.locator('#measure-finish-notes')).toHaveAttribute('maxlength', '500');
  await expect(page.locator('#measure-finish-summary')).toContainText('2 message');
  await page.fill('#measure-finish-notes', 'Note neutre locale');
  await page.locator('#measure-finish-confirm').click();
  await expect(page.locator('#measure-status')).toContainText('Séance terminée');
  await expect(timer).toBeHidden();
  const finished = await readMeasure(page);
  expect(finished.sessions).toHaveLength(1);
  expect(finished.sessions[0].endTs).toBeGreaterThanOrEqual(finished.sessions[0].startTs);
  expect(finished.sessions[0].notes).toBe('Note neutre locale');
  await expect(page.locator('.measure-history li')).toHaveCount(1);
  await expect(page.locator('.measure-history li').first()).toContainText('Ligne de base');
  await expect(page.locator('.measure-history li').first()).toContainText('Repas');
  await expect(page.locator('.measure-history li').first()).toContainText('2 enfant');
  await expect(page.locator('.measure-form')).toBeVisible();
});

test('séances : historique, filtre d’activité, trait de phase, CSV et 390 px', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  if (testInfo.project.name !== SANS_CACHES) await page.addInitScript(disableOfflineCache);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await resetJournal(page);
  const seeded = await seedNeutralSessions(page);
  await openSeances(page);

  const rows = page.locator('.measure-history li');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Ligne de base');
  await expect(rows.nth(0)).toContainText('Repas');
  await expect(rows.nth(0)).toContainText('10 min prévues');
  await expect(rows.nth(0)).toContainText('10 min réelles');
  await expect(rows.nth(0)).toContainText('3 enfant');
  await expect(rows.nth(0)).toContainText('1 modèle');
  await expect(rows.nth(0)).toContainText('2 mots différents enfant');
  await expect(rows.nth(1)).toContainText('Intervention');
  await expect(rows.nth(2)).toContainText('Livre');
  await expect(rows.nth(2)).toContainText('École');
  await expect(rows.nth(2)).toContainText('15 min prévues');
  await expect(rows.nth(3)).toContainText('Suivi');
  await expect(rows.nth(3)).toContainText('Cabinet');
  await expect(rows.nth(0).locator('details')).toContainText('Note neutre A');
  await expect(rows.nth(2).locator('details')).toContainText('Aucune note');

  await expect(page.locator('svg.measure-chart')).toHaveCount(0);
  await expect(page.getByText('Choisissez une activité pour voir le graphique.', { exact: true })).toBeVisible();

  await page.locator('.measure-activity[data-activity="repas"]').click();
  const chart = page.locator('svg.measure-chart');
  await expect(chart).toHaveAttribute('role', 'img');
  await expect(page.getByRole('img', { name: 'Messages enfant par séance', exact: true })).toBeVisible();
  await expect(chart.locator('rect.measure-bar')).toHaveCount(3);
  await expect(chart.locator('line.measure-boundary')).toHaveCount(1);
  await expect(chart.locator('desc')).toContainText('3');

  await page.locator('.measure-activity[data-activity="livre"]').click();
  await expect(chart.locator('rect.measure-bar')).toHaveCount(1);
  await expect(chart.locator('line.measure-boundary')).toHaveCount(0);

  const widths = await page.evaluate(() => {
    const root = document.querySelector('.measure-session');
    return {
      documentWidth: document.documentElement.scrollWidth,
      windowWidth: window.innerWidth,
      rootWidth: root?.scrollWidth || 0,
      rootClient: root?.clientWidth || 0,
    };
  });
  expect(widths.documentWidth).toBeLessThanOrEqual(widths.windowWidth);
  expect(widths.rootWidth).toBeLessThanOrEqual(widths.rootClient);
  expect(await redColorsOf(page.locator('.measure-session'))).toEqual([]);

  const pending = page.waitForEvent('download');
  await page.locator('#measure-csv').click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe(`kalimati-seances-${seeded.day}.csv`);
  const raw = await readDownloadText(download);
  expect(raw.charCodeAt(0)).toBe(0xFEFF);
  expect(raw.endsWith('\r\n')).toBe(true);
  expect(raw).not.toContain('TST');
  expect(raw).not.toContain('Note neutre');
  expect(raw).not.toContain('w-fixture');

  const csvRows = parseCsvText(raw);
  expect(csvRows[0]).toEqual(['id', 'type', 'startTs', 'endTs', 'plannedMin', 'activity', 'place', 'duree_reelle_sec', 'messages_enfant', 'messages_modele', 'mots_differents_enfant']);
  expect(csvRows).toHaveLength(5);
  const expected = [
    ['baseline', 'repas', 'maison', '10', '600', '3', '1', '2'],
    ['intervention', 'repas', 'maison', '10', '600', '2', '0', '2'],
    ['intervention', 'livre', 'ecole', '15', '900', '1', '0', '1'],
    ['suivi', 'repas', 'cabinet', '5', '300', '1', '0', '1'],
  ];
  csvRows.slice(1).forEach((row, index) => {
    expect(row[0]).toBe(seeded.sessions[index].id);
    expect(row.slice(1)).toEqual([
      expected[index][0],
      String(seeded.sessions[index].startTs),
      String(seeded.sessions[index].endTs),
      expected[index][3],
      expected[index][1],
      expected[index][2],
      expected[index][4],
      expected[index][5],
      expected[index][6],
      expected[index][7],
    ]);
  });

  // Aucune séance, note ou initiale ne doit sortir par la sauvegarde ou le paquet cloud.
  const exclusion = await page.evaluate(async () => {
    const db = await import('/db.js');
    const cloud = await import('/modules/cloud-sync.js');
    const backup = await import('/backup.js');
    // Lot AL (T03) : la vraie collecte du bouton « Sauvegarder », avec les médias et le journal des mots. Avant, le test ne donnait que les
    // cartes au fichier : une séance ne pouvait pas y être, et le contrôle ne pouvait pas échouer.
    const { collectBackup } = await import('/modules/backup-ui.js');
    const payload = await cloud.buildLocalSyncPayload({ includeMedia: true });
    const file = await backup.buildBackupFile(await collectBackup({ includeMedia: true, journal: true }));
    return {
      sync: JSON.stringify(payload),
      backup: await file.text(),
      stored: (await db.getAllMeasureSessions()).length,
    };
  });
  expect(exclusion.stored).toBe(4);
  // Les deux paquets sont bien remplis : les cartes partent, et le journal choisi par l'adulte aussi, mais sans dire de quelle séance il vient.
  expect(JSON.parse(exclusion.sync).cards.length).toBeGreaterThan(0);
  const sauvegarde = JSON.parse(exclusion.backup);
  expect(sauvegarde.cards.length).toBeGreaterThan(0);
  expect(sauvegarde.utteranceLogs).toHaveLength(9);
  expect(sauvegarde.utteranceLogs.every((entry) => entry.session === null)).toBe(true);
  for (const text of [exclusion.sync, exclusion.backup]) {
    expect(text).not.toContain('measureSessions');
    expect(text).not.toContain('measure_sessions');
    expect(text).not.toContain('Note neutre');
    expect(text).not.toContain('"observer"');
    for (const session of seeded.sessions) expect(text).not.toContain(session.id);
  }
});
