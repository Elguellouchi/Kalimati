import { test, expect } from '@playwright/test';
import { TOILET_CARD_ID } from '../../data.js';
import { disableOfflineCache, HOME_TILE_TALK, SANS_CACHES, visibleCards } from './support.mjs';

const CARD_ONE = 'w-journal-neutre-a';
const CARD_TWO = 'w-journal-neutre-b';

const journalCard = (page, id) => page.locator(`main .grid button.card[data-card-id="${id}"]`).filter({ visible: true });

async function seedNeutralCards(page, { blobs = false } = {}) {
  return page.evaluate(async ({ one, two, blobs }) => {
    try {
      const db = await import(new URL('db.js', location.href).href);
      const { defaultCards } = await import(new URL('data.js', location.href).href);
      const template = defaultCards().find((card) => card.fr === 'Pain');
      let voice = null;
      if (blobs) {
        const response = await fetch('/voix/fr/c-manger-pain.mp3');
        if (!response.ok) throw new Error(`voix locale indisponible : ${response.status}`);
        voice = new Blob([await response.arrayBuffer()], { type: 'audio/mpeg' });
      }
      for (const [id, wordId] of [[one, 'w-journal-neutre-a'], [two, 'w-journal-neutre-b']]) {
        await db.putCard({
          ...template,
          id,
          wordId,
          // Décision d'Aziz du 05/12 : une carte non relu-clinique reste cachée en mode enfant.
          // La carte de test doit donc porter une relecture complète pour être visible et touchable.
          lexicon: {
            owned: true,
            wordId,
            relecteurFr: 'TST-FR',
            relecteurDr: 'TST-DR',
            dateRevision: '2026-12-05',
            secondVoice: 'TST-2',
          },
          fr: 'Carte journal A',
          dr: 'Carte journal A',
          ar: '',
          photo: blobs ? new Blob(['photo-neutre'], { type: 'image/png' }) : null,
          audios: blobs ? { fr: voice } : {},
          audioFr: null,
          audioDr: null,
          extra: false,
          order: -1,
          gridRow: 0,
          gridCol: 0,
          hidden: false,
        });
      }
      if (blobs) {
        const saved = (await db.getAllCards()).find((card) => card.id === one);
        return { audio: saved?.audios?.fr ? { type: saved.audios.fr.type, size: saved.audios.fr.size } : null };
      }
      return { audio: null };
    } catch (error) {
      return { audio: null, error: `${error?.name || 'Error'}: ${error?.message || String(error)}` };
    }
  }, { one: CARD_ONE, two: CARD_TWO, blobs });
}

async function startTalk(page) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).click();
  await page.getByRole('button', { name: 'Manger', exact: true }).click();
  await expect(page.locator('.talk-cat[data-cat="manger"]')).toHaveAttribute('aria-current', 'true');
  await expect(visibleCards(page).first()).toBeVisible();
  await expect(journalCard(page, CARD_ONE)).toBeVisible();
  await page.evaluate(async () => {
    const journal = await import('/modules/utterance-log.js');
    await journal.clearUtteranceLogs();
    await journal.setUtteranceJournalEnabled(true);
  });
}

async function readLogs(page) {
  return page.evaluate(async () => {
    const request = indexedDB.open('kalimati', 13);
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const logs = await new Promise((resolve, reject) => {
      const transaction = db.transaction('utterance_log', 'readonly');
      const query = transaction.objectStore('utterance_log').getAll();
      query.onsuccess = () => resolve(query.result);
      query.onerror = () => reject(query.error);
    });
    db.close();
    return logs;
  });
}

async function flush(page) {
  await page.evaluate(async () => {
    const journal = await import('/modules/utterance-log.js');
    await journal.flushUtteranceLogs();
  });
}

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  // La touche reste enfoncée jusqu'à l'ouverture (3 secondes), sans durée fixe.
  await expect(page.locator('body')).toHaveClass(/\bparent\b/, { timeout: 10_000 });
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}

async function seedStats(page) {
  return page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const { defaultCards } = await import(new URL('data.js', location.href).href);
    const template = defaultCards().find((card) => card.fr === 'Pain');
    const definitions = [
      ['eau', 'commentaire', 'Libellé neutre eau'],
      ['vouloir', 'demande', 'Libellé neutre vouloir'],
      ['pain', 'demande', 'Libellé neutre pain'],
      ['non', 'refus', 'Libellé neutre non'],
      ['bonjour', 'social', 'Libellé neutre bonjour'],
      ['ou', 'question', 'Libellé neutre ou'],
      ['dormir', 'commentaire', 'Libellé neutre dormir'],
      ['perdu', 'demande', 'Libellé neutre perdu'],
    ];
    for (const [name, fonction, label] of definitions) {
      const wordId = `w-stat-${name}`;
      await db.putCard({
        ...template,
        id: `c-stat-${name}`,
        wordId,
        lexicon: { owned: true, wordId, fonction, relecteurDr: 'TST' },
        fr: label,
        dr: label,
        ar: '',
        photo: null,
        audios: {},
        audioFr: null,
        audioDr: null,
        hidden: true,
        extra: false,
        order: -1,
        gridRow: 0,
        gridCol: 0,
      });
    }

    const dayAt = (offset) => {
      const date = new Date();
      date.setHours(12, 0, 0, 0);
      date.setDate(date.getDate() + offset);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    };
    let sequence = 0;
    const entry = (offset, source, mode, ids) => {
      sequence += 1;
      const day = dayAt(offset);
      const ts = new Date(`${day}T12:00:00`).getTime();
      return {
        id: `u-${ts}-${sequence.toString(16).padStart(8, '0')}`,
        ts,
        day,
        wordIds: ids.map((name) => `w-stat-${name}`),
        source,
        mode,
        lang: 'dr',
        page: mode === 'phrase' ? 'phrase' : 'base:manger',
        session: null,
      };
    };
    const entries = [
      entry(-39, 'enfant', 'carte', ['dormir']),
      entry(-39, 'modele', 'carte', ['dormir']),
      entry(-18, 'enfant', 'phrase', ['eau']),
      entry(-13, 'enfant', 'carte', ['pain']),
      entry(-58, 'enfant', 'carte', ['perdu']),
      entry(-18, 'modele', 'carte', ['vouloir']),
      entry(-23, 'enfant', 'carte', ['absent']),
      entry(-6, 'enfant', 'carte', ['eau']),
      entry(-6, 'enfant', 'phrase', ['vouloir', 'eau']),
      entry(-5, 'enfant', 'carte', ['pain']),
      entry(-4, 'enfant', 'phrase', ['vouloir', 'pain']),
      entry(-3, 'enfant', 'carte', ['non']),
      entry(-2, 'enfant', 'phrase', ['bonjour', 'eau']),
      entry(-1, 'enfant', 'carte', ['ou']),
      entry(0, 'enfant', 'phrase', ['vouloir', 'ou']),
      entry(0, 'enfant', 'carte', ['absent']),
      entry(-6, 'modele', 'carte', ['vouloir']),
      entry(-5, 'modele', 'phrase', ['bonjour', 'pain']),
      entry(-3, 'modele', 'carte', ['non']),
      entry(-1, 'modele', 'phrase', ['vouloir', 'eau']),
    ];
    await db.putUtteranceLogs(entries);
    return entries.length;
  });
}

async function openMotsDits(page) {
  await unlockParent(page);
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  await expect(page.locator('.utterance-summary h3')).toHaveText('Mots dits');
  await page.getByRole('button', { name: 'Ouvrir Mots dits', exact: true }).click();
  await expect(page.locator('.utterance-journal')).toBeVisible();
  await expect(page.locator('.utterance-journal')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.utterance-counts tbody tr').first()).toBeVisible();
}

async function backToTalk(page) {
  const back = page.getByRole('button', { name: 'Revenir à mes mots', exact: true });
  if (await back.isVisible()) await back.click();
  await page.locator('#spaces .space-btn').filter({ hasText: 'Parler' }).click();
  await expect(visibleCards(page).first()).toBeVisible();
}

async function openParentPanel(page) {
  const toggle = page.locator('#pb-toggle');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function readDownloadText(download) {
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

async function exportBackup(page) {
  await openParentPanel(page);
  await page.locator('#export').click();
  await expect(page.locator('#backup-save')).toBeVisible();
  const pending = page.waitForEvent('download');
  await page.locator('#backup-save').click();
  const download = await pending;
  return { download, raw: await readDownloadText(download) };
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

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
  await page.goto('/');
  await page.locator(HOME_TILE_TALK).click();
  // Lot I (E02) : « Parler » s’ouvre sur « Essentiel ». Ces tests travaillent sur la grille
  // « Manger » (la carte Pain y est), donc on ouvre explicitement cette catégorie.
  await page.locator('.talk-cat[data-cat="manger"]').click();
  await expect(page.locator('main .grid button.card[data-card-id="c-manger-pain"]').filter({ visible: true })).toBeVisible();
  const seeded = await seedNeutralCards(page, { blobs: testInfo.title.includes('latence') });
  expect(seeded.error).toBeUndefined();
  await startTalk(page);
});

test('50 touches acceptées, rejet rapide et frontière de phrase', async ({ page }) => {
  for (let i = 0; i < 50; i += 1) {
    const id = i % 2 ? CARD_TWO : CARD_ONE;
    await journalCard(page, id).click();
  }
  await flush(page);
  let logs = await readLogs(page);
  expect(logs).toHaveLength(50);
  expect(logs.every((entry) => entry.mode === 'carte' && entry.source === 'enfant')).toBe(true);

  await journalCard(page, CARD_ONE).dblclick();
  await flush(page);
  logs = await readLogs(page);
  expect(logs).toHaveLength(51);

  await page.waitForTimeout(450);
  await page.locator('#btn-clear').click();
  await expect(page.locator('#strip')).toHaveClass(/empty/);
  await expect(page.locator('#strip-cards button.card')).toHaveCount(0);
  await journalCard(page, CARD_ONE).click();
  await journalCard(page, CARD_TWO).click();
  await page.locator('#btn-play').click();
  await flush(page);
  logs = await readLogs(page);
  expect(logs).toHaveLength(54);
  const phrase = logs.filter((entry) => entry.mode === 'phrase');
  expect(phrase).toHaveLength(1);
  expect(phrase[0].wordIds).toEqual([CARD_ONE, CARD_TWO]);
});

test('coach et modèle sont journalisés une fois', async ({ page }) => {
  await journalCard(page, CARD_ONE).click();
  await journalCard(page, CARD_TWO).click();
  await page.locator('.coach-sentence').click();
  await flush(page);
  let logs = await readLogs(page);
  expect(logs.filter((entry) => entry.mode === 'phrase')).toHaveLength(1);

  await page.locator('.talk-adult > summary').click({ timeout: 5000 });
  await page.locator('.model-toggle').click({ timeout: 5000 });
  await expect(page.locator('.talk')).toHaveClass(/modeling/);
  await journalCard(page, CARD_ONE).click();
  await page.locator('#model-line button[aria-label="Redire"]').click({ timeout: 5000 });
  await flush(page);
  logs = await readLogs(page);
  const model = logs.filter((entry) => entry.source === 'modele');
  expect(model).toHaveLength(2);
  expect(model.every((entry) => entry.mode === 'carte' || entry.mode === 'phrase')).toBe(true);
});

test('parent, Explorer, secours, texte en images et jeu sont exclus', async ({ page }) => {
  await unlockParent(page);
  await page.locator('.explore-toggle').click();
  await journalCard(page, CARD_ONE).click();
  // Contrôle tout de suite : les mots attendent en mémoire, et le rechargement plus bas les effacerait sans qu'on les voie.
  await flush(page);
  expect(await readLogs(page), 'mode adulte + Explorer').toEqual([]);
  await page.locator('#lock').click();
  await page.waitForTimeout(1600);
  await page.locator('#lock').click();
  await expect(page.locator('body')).not.toHaveClass(/\bparent\b/);

  await page.evaluate(async () => {
    const fallback = await import('/modules/db-fallback.js');
    fallback.enableFallbackMode(new Error('scénario E2E neutre'));
  });
  await journalCard(page, CARD_TWO).click();
  await flush(page);
  expect(await readLogs(page), 'mode secours').toEqual([]);
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator('.home-grid .tile-talk').click();
  await page.locator('.talk-adult > summary').click({ timeout: 5000 });
  const picto = page.locator('.picto-box');
  await picto.locator(':scope > summary').click({ timeout: 5000 });
  await picto.locator('textarea').fill('Pain');
  await picto.locator('.picto-card').first().click();
  await page.locator('#spaces .space-btn').filter({ hasText: 'Jeux' }).click();
  await page.locator('.section-grid .section-tile').first().click();
  await page.locator('.goal-row').first().click();
  await expect(page.locator('.exercise-body')).toBeVisible();
  await page.locator('.exercise-body button').first().click();
  await flush(page);
  expect(await readLogs(page)).toEqual([]);
});

test('lieu et scène stables inclus, extra et repli toilette exclus', async ({ page }) => {
  await page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    await db.setSetting('placeBoards', [{ id: 'express-journal-neutre', title: 'Lieu journal neutre', emoji: '📌', text: 'dents' }]);
  });
  await startTalk(page);

  await page.locator('.place-tab').click();
  await page.getByRole('button', { name: 'Chez le dentiste', exact: true }).click();
  const placeCard = page.locator('.place-grid button.card[data-card-id]').filter({ visible: true }).first();
  await expect(placeCard).toHaveAttribute('data-card-id', /^(?!extra:)/);
  await placeCard.click();
  await flush(page);
  let logs = await readLogs(page);
  expect(logs).toHaveLength(1);
  expect(logs[0].page.startsWith('place:') && logs[0].mode === 'carte').toBe(true);

  await page.getByRole('button', { name: 'Revenir à mes mots', exact: true }).click();
  await page.locator('.place-tab').click();
  await page.getByRole('button', { name: 'Lieu journal neutre', exact: true }).click();
  const extraCard = page.locator('.place-grid button.card[data-card-id^="extra:"]');
  await expect(extraCard).toBeVisible();
  await extraCard.click();
  await flush(page);
  expect(await readLogs(page)).toHaveLength(1);

  await page.getByRole('button', { name: 'Revenir à mes mots', exact: true }).click();
  await page.locator('.place-tab').click();
  await page.getByRole('button', { name: 'La cuisine', exact: true }).click();
  const pain = page.locator('.scene-target[aria-label="Pain"]');
  await expect(pain).toBeVisible();
  await pain.click();
  await flush(page);
  logs = await readLogs(page);
  expect(logs).toHaveLength(2);
  expect(logs.some((entry) => entry.page === 'scene:cuisine' && entry.wordIds.includes('c-manger-pain'))).toBe(true);

  await backToTalk(page);
  await page.locator('#toilet').click();
  await flush(page);
  expect((await readLogs(page)).some((entry) => entry.page === 'toilet')).toBe(true);

  await page.evaluate(async (id) => {
    const db = await import(new URL('db.js', location.href).href);
    await db.deleteCard(id);
  }, TOILET_CARD_ID);
  await page.reload();
  await page.locator(HOME_TILE_TALK).click();
  expect((await page.evaluate(async (id) => {
    const db = await import(new URL('db.js', location.href).href);
    return (await db.getAllCards()).some((card) => card.id === id);
  }, TOILET_CARD_ID))).toBe(false);
  const before = (await readLogs(page)).length;
  await page.locator('#toilet').click();
  await flush(page);
  expect(await readLogs(page)).toHaveLength(before);
});

test('désactivation, réactivation, effacement et exclusions synchro/sauvegarde', async ({ page }) => {
  await journalCard(page, CARD_ONE).click();
  await page.evaluate(async () => {
    const journal = await import('/modules/utterance-log.js');
    await journal.setUtteranceJournalEnabled(false);
  });
  await journalCard(page, CARD_TWO).click();
  await flush(page);
  expect(await readLogs(page)).toHaveLength(1);

  await page.evaluate(async () => {
    const journal = await import('/modules/utterance-log.js');
    await journal.setUtteranceJournalEnabled(true);
  });
  await journalCard(page, CARD_ONE).click();
  await flush(page);
  const written = await readLogs(page);
  expect(written).toHaveLength(2);

  const privacy = await page.evaluate(async () => {
    const journal = await import('/modules/utterance-log.js');
    const db = await import(new URL('db.js', location.href).href);
    const cloud = await import('/modules/cloud-sync.js');
    const backup = await import('/backup.js');
    const payload = await cloud.buildLocalSyncPayload({ includeMedia: true });
    const cards = await db.getAllCards();
    const file = await backup.buildBackupFile({ cards, includeMedia: false });
    const raw = JSON.stringify({ payload, backup: JSON.parse(await file.text()), setting: await db.getSetting('utteranceJournalEnabled') });
    await journal.clearUtteranceLogs();
    return raw;
  });
  expect(privacy).not.toContain('utterance_log');
  expect(privacy).not.toContain('utteranceLogs');
  expect(privacy).not.toContain('utteranceJournalEnabled');
  for (const entry of written) expect(privacy).not.toContain(entry.id); // aucun mot du journal, même rangé sous un autre nom
  expect(await readLogs(page)).toEqual([]);
});

test('4b — page parent, statistiques, fonctions et graphique accessible', async ({ page }) => {
  expect(await seedStats(page)).toBe(20);
  await openMotsDits(page);
  await expect(page.getByText('L’historique commence avec l’installation du journal.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '7 jours', exact: true }).click();

  const expectedCounts = [
    ['Messages', '9', '4'],
    ['Cartes', '5', '2'],
    ['Phrases', '4', '2'],
    ['Mots différents', '7', '5'],
    ['Mots nouveaux', '4', '4'],
    ['Occurrences', '13', '6'],
  ];
  for (const [label, enfant, modele] of expectedCounts) {
    const row = page.locator('.utterance-counts tbody tr').filter({ hasText: label });
    await expect(row.locator('td').nth(0)).toHaveText(enfant);
    await expect(row.locator('td').nth(1)).toHaveText(modele);
  }

  const childTop = page.locator('.utterance-top[data-source="enfant"] li');
  await expect(childTop).toHaveCount(7);
  await expect(childTop.nth(0)).toContainText('Libellé neutre eau');
  await expect(childTop.nth(0)).toContainText('3');
  await expect(childTop.nth(1)).toContainText('Libellé neutre vouloir');
  await expect(childTop.nth(1)).toContainText('3');
  await expect(childTop.nth(4)).toContainText('carte indisponible');
  const modelTop = page.locator('.utterance-top[data-source="modele"] li');
  await expect(modelTop).toHaveCount(5);
  await expect(modelTop.nth(0)).toContainText('Libellé neutre vouloir');
  await expect(modelTop.nth(0)).toContainText('2');

  const childUnused = page.locator('.utterance-unused[data-source="enfant"]');
  await expect(childUnused).toContainText('Libellé neutre dormir');
  await expect(childUnused).toContainText('Libellé neutre perdu');
  const modelUnused = page.locator('.utterance-unused[data-source="modele"]');
  await expect(modelUnused).toContainText('Libellé neutre dormir');
  await expect(modelUnused).not.toContainText('Libellé neutre perdu');

  const expectedFunctions = [
    ['Demande', '5', '3'],
    ['Commentaire', '3', '1'],
    ['Refus', '1', '1'],
    ['Social', '1', '1'],
    ['Question', '2', '0'],
    ['Non classé', '1', '0'],
  ];
  for (const [label, enfant, modele] of expectedFunctions) {
    const row = page.locator('.utterance-functions tbody tr').filter({ hasText: label });
    await expect(row.locator('td').nth(0)).toHaveText(enfant);
    await expect(row.locator('td').nth(1)).toHaveText(modele);
  }

  const chart = page.locator('svg.utterance-week-chart');
  await expect(chart).toHaveAttribute('role', 'img');
  await expect(page.getByRole('img', { name: 'Messages enfant par semaine', exact: true })).toBeVisible();
  await expect(chart.locator('rect.utterance-week-bar')).toHaveCount(8);
  await expect(chart).not.toContainText('Libellé neutre');
  await expect(page.locator('.utterance-week-table tbody tr')).toHaveCount(8);

  const redColors = await page.locator('.utterance-journal').evaluate((root) => {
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
  expect(redColors).toEqual([]);
});

test('4b — réglage et effacement confirmé en deux touchers', async ({ page }) => {
  expect(await seedStats(page)).toBe(20);
  await openMotsDits(page);
  const enabled = page.locator('#utterance-enabled');
  await expect(enabled).toHaveAttribute('aria-pressed', 'true');
  await enabled.click();
  await expect(enabled).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(async () => (await (await import('/db.js')).getSetting('utteranceJournalEnabled')))).toBe(false);
  await enabled.click();
  await expect(enabled).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(async () => (await (await import('/db.js')).getSetting('utteranceJournalEnabled')))).toBe(true);

  const clear = page.locator('#utterance-clear');
  await expect(clear).toHaveText('Effacer le journal');
  await clear.click();
  await expect(clear).toHaveText('Confirmer l’effacement');
  expect(await readLogs(page)).toHaveLength(20);
  await page.waitForTimeout(5200);
  await expect(clear).toHaveText('Effacer le journal');
  expect(await readLogs(page)).toHaveLength(20);

  await clear.click();
  await page.waitForTimeout(700); // plus vite que 0,6 s, le 2e toucher est ignoré (double toucher involontaire)
  await clear.click();
  await expect(page.locator('#utterance-clear-status')).toHaveText('Journal effacé.');
  await expect(clear).toHaveText('Effacer le journal');
  expect(await readLogs(page)).toEqual([]);
});

test('4b — un chargement ancien ne rétablit pas un réglage récent', async ({ page }) => {
  expect(await seedStats(page)).toBe(20);
  await openMotsDits(page);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.getAll;
    window.__holdUtteranceRead = true;
    IDBObjectStore.prototype.getAll = function (...args) {
      const transaction = this.transaction;
      if (window.__holdUtteranceRead && this.name === 'utterance_log') {
        window.__holdUtteranceRead = false;
        Object.defineProperty(transaction, 'oncomplete', {
          configurable: true,
          set(handler) { window.__releaseUtteranceRead = () => handler.call(transaction); },
        });
      }
      return original.apply(this, args);
    };
  });

  await page.getByRole('button', { name: '7 jours', exact: true }).click();
  await expect(page.locator('.utterance-journal')).toHaveAttribute('aria-busy', 'true');
  const enabled = page.locator('#utterance-enabled');
  await enabled.click();
  await expect(enabled).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(() => window.__releaseUtteranceRead());
  await expect(page.locator('.utterance-journal')).toHaveAttribute('aria-busy', 'false');
  await expect(enabled).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(async () => (await (await import('/db.js')).getSetting('utteranceJournalEnabled')))).toBe(false);
});

test('4b — verrouillage bloquant et largeur iPhone sans débordement', async ({ page }) => {
  expect(await seedStats(page)).toBe(20);
  await openMotsDits(page);

  const widths = await page.evaluate(() => {
    const view = document.querySelector('.view');
    return {
      documentWidth: document.documentElement.scrollWidth,
      windowWidth: window.innerWidth,
      viewWidth: view?.scrollWidth || 0,
      viewClientWidth: view?.clientWidth || 0,
    };
  });
  expect(widths.documentWidth).toBeLessThanOrEqual(widths.windowWidth);
  expect(widths.viewWidth).toBeLessThanOrEqual(widths.viewClientWidth);

  const stalePeriod = await page.locator('.utterance-periods button[data-period="7"]').elementHandle();
  const staleEnabled = await page.locator('#utterance-enabled').elementHandle();
  const staleClear = await page.locator('#utterance-clear').elementHandle();
  const staleCsv = await page.locator('#utterance-csv').elementHandle();
  const stalePdf = await page.locator('#utterance-pdf').elementHandle();
  await page.waitForTimeout(1600);
  await page.locator('#lock').click();
  await expect(page.locator('body')).not.toHaveClass(/\bparent\b/);

  await page.evaluate(() => {
    window.__utteranceReads = 0;
    window.__utteranceObjectUrls = 0;
    window.__utterancePrintCalls = 0;
    window.print = () => { window.__utterancePrintCalls += 1; };
    const originalCreateObjectUrl = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (...args) => {
      window.__utteranceObjectUrls += 1;
      return originalCreateObjectUrl(...args);
    };
    const original = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll = function (...args) {
      if (this.name === 'utterance_log') window.__utteranceReads += 1;
      return original.apply(this, args);
    };
  });
  await stalePeriod.evaluate((button) => button.click());
  await staleEnabled.evaluate((button) => button.click());
  await staleClear.evaluate((button) => button.click());
  await staleCsv.evaluate((button) => button.click());
  await stalePdf.evaluate((button) => button.click());
  // L'effacement demande deux touchers espacés de plus de 0,6 s : un seul toucher n'effaçait rien, cadenas ouvert ou fermé.
  await page.waitForTimeout(700);
  await staleClear.evaluate((button) => button.click());
  expect(await page.evaluate(() => window.__utteranceReads)).toBe(0);
  expect(await page.evaluate(() => window.__utteranceObjectUrls)).toBe(0);
  expect(await page.evaluate(() => window.__utterancePrintCalls)).toBe(0);
  expect(await readLogs(page)).toHaveLength(20);
  expect(await page.evaluate(async () => (await (await import('/db.js')).getSetting('utteranceJournalEnabled')))).toBe(true);
  // Lot 1 (1.e) : cadenas refermé, l'enfant revoit son accueil, plus une phrase pour adulte.
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.getByText(/Le suivi du PEI/)).toHaveCount(0);
});

test('4c — CSV : nom générique, BOM, CRLF, colonnes et libellés neutres', async ({ page }) => {
  expect(await seedStats(page)).toBe(20);
  await openMotsDits(page);
  await page.getByRole('button', { name: '7 jours', exact: true }).click();

  const expected = await page.evaluate(async () => {
    const db = await import('/db.js');
    const [entries, cards] = await Promise.all([db.getAllUtteranceLogs(), db.getAllCards()]);
    const labels = new Map();
    for (const card of cards) {
      const wordId = card.lexicon?.wordId || card.wordId || card.id;
      if (!wordId || labels.has(wordId)) continue;
      const lexicon = card.lexicon && typeof card.lexicon === 'object' ? card.lexicon : {};
      labels.set(wordId, { fr: lexicon.fr || card.fr || '', dr: lexicon.dr || card.dr || '' });
    }
    const pad = (value) => String(value).padStart(2, '0');
    const localDay = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const startDay = localDay(start);
    const endDay = localDay(now);
    return {
      endDay,
      entries: entries
        .filter((entry) => entry.day >= startDay && entry.day <= endDay)
        .sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map((entry) => ({
          ...entry,
          fr: entry.wordIds.map((wordId) => labels.get(wordId)?.fr || '').join(' | '),
          dr: entry.wordIds.map((wordId) => labels.get(wordId)?.dr || '').join(' | '),
        })),
    };
  });
  expect(expected.entries).toHaveLength(13);

  const pending = page.waitForEvent('download');
  await page.locator('#utterance-csv').click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe(`kalimati-mots-${expected.endDay}.csv`);
  const raw = await readDownloadText(download);
  expect(raw.charCodeAt(0)).toBe(0xFEFF);
  expect(raw.endsWith('\r\n')).toBe(true);
  expect(raw.replaceAll('\r\n', '')).not.toContain('\n');

  const rows = parseCsvText(raw);
  expect(rows[0]).toEqual(['id', 'ts', 'day', 'wordIds', 'source', 'mode', 'lang', 'page', 'session', 'mots_fr', 'mots_dr', 'phrase_fr', 'phrase_dr']);
  expect(rows).toHaveLength(14);
  expect(rows.slice(1)).toEqual(expected.entries.map((entry) => [
    entry.id,
    String(entry.ts),
    entry.day,
    entry.wordIds.join('|'),
    entry.source,
    entry.mode,
    entry.lang,
    entry.page,
    '',
    entry.fr,
    entry.dr,
    '', // 11.07 (réponse 52) : ces lignes n'ont pas de moment noté, donc pas de phrase
    '',
  ]));
  expect(rows.slice(1).some((row) => row[3] === 'w-stat-absent' && row[9] === '' && row[10] === '')).toBe(true);
});

test('4c — PDF : feuille temporaire, titre générique et nettoyage après impression', async ({ page }) => {
  expect(await seedStats(page)).toBe(20);
  await openMotsDits(page);
  await page.getByRole('button', { name: '7 jours', exact: true }).click();
  const originalTitle = await page.title();
  await page.evaluate(() => {
    window.__utterancePrintCalls = 0;
    window.print = () => { window.__utterancePrintCalls += 1; };
  });

  await page.locator('#utterance-pdf').click();
  const sheet = page.locator('#print-area .utterance-print-sheet');
  await expect(sheet).toHaveCount(1);
  await expect(page).toHaveTitle('Mots dits — Kalimati');
  await expect(sheet.locator('h1')).toHaveText('Mots dits — Kalimati');
  const printState = await sheet.evaluate((root) => ({
    summary: root.querySelector('.utterance-print-summary')?.textContent || '',
    entries: root.querySelectorAll('.utterance-print-entry').length,
    text: root.textContent,
  }));
  expect(printState.summary).toContain('7 jours');
  expect(printState.summary).toContain('13');
  expect(printState.entries).toBe(13);
  expect(printState.text).toContain('Libellé neutre eau');
  expect(await page.evaluate(() => window.__utterancePrintCalls)).toBe(1);

  await page.emulateMedia({ media: 'print' });
  await expect(sheet).toBeVisible();
  const hiddenAppNodes = await page.evaluate(() => [...document.body.children]
    .filter((node) => !node.classList.contains('print-area'))
    .map((node) => getComputedStyle(node).display));
  expect(hiddenAppNodes.every((display) => display === 'none')).toBe(true);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveTitle(originalTitle);
  expect(await page.evaluate(() => window.__utterancePrintCalls)).toBe(1);
});

test('4c — sauvegarde : opt-in explicite et restauration fusionnée', async ({ page }) => {
  expect(await seedStats(page)).toBe(20);
  await openMotsDits(page);
  const journalChoice = page.locator('#backup-utterance');
  await expect(journalChoice).not.toBeChecked();

  const defaultExport = await exportBackup(page);
  const defaultPayload = JSON.parse(defaultExport.raw);
  expect(Object.hasOwn(defaultPayload, 'utteranceLogs')).toBe(false);
  expect(Object.hasOwn(defaultPayload.settings, 'utteranceJournalEnabled')).toBe(false);
  expect(JSON.stringify(defaultPayload)).not.toContain('utteranceJournalEnabled');

  await journalChoice.check();
  const optedExport = await exportBackup(page);
  const optedPayload = JSON.parse(optedExport.raw);
  expect(optedPayload.utteranceLogs).toHaveLength(20);
  expect(optedPayload.utteranceLogs.every((entry) => Object.hasOwn(entry, 'session') && entry.session === null)).toBe(true);
  expect(Object.hasOwn(optedPayload.settings, 'utteranceJournalEnabled')).toBe(false);

  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  await openParentPanel(page);
  await expect(journalChoice).not.toBeChecked();

  const [collision, incomingOnly] = optedPayload.utteranceLogs;
  const localCollision = { ...collision, wordIds: ['w-stat-local'] };
  const localOnlyTs = collision.ts + 1;
  const localOnly = {
    ...collision,
    id: `u-${localOnlyTs}-ffffffff`,
    ts: localOnlyTs,
    wordIds: ['w-stat-local-only'],
  };
  const cardBefore = await page.evaluate(async (id) => {
    const card = (await (await import('/db.js')).getAllCards()).find((entry) => entry.id === id);
    return {
      gridRow: card?.gridRow,
      gridCol: card?.gridCol,
      wordId: card?.lexicon?.wordId,
      hidden: card?.hidden,
      photoSize: card?.photo?.size || 0,
    };
  }, CARD_ONE);
  expect(cardBefore.wordId).toBe(CARD_ONE); // la carte existe : sinon la comparaison finale serait vide des deux côtés
  await page.evaluate(async ({ localCollision, localOnly }) => {
    const db = await import('/db.js');
    const journal = await import('/modules/utterance-log.js');
    await journal.setUtteranceJournalEnabled(false);
    await db.clearUtteranceLogs();
    await db.putUtteranceLogs([localCollision, localOnly]);
  }, { localCollision, localOnly });

  const dialogs = [];
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.accept();
  });
  const reopened = page.waitForEvent('load'); // Lot AL (A02-12) : la page se recharge après la restauration
  await page.locator('#import').setInputFiles({
    name: 'sauvegarde-journal-neutre.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(optedPayload)),
  });
  await reopened;
  await expect.poll(async () => (await readLogs(page)).length).toBe(21);
  expect(dialogs.some((message) => message.includes('20 entrées du journal des mots'))).toBe(true);
  const restored = await readLogs(page);
  expect(restored.find((entry) => entry.id === collision.id)?.wordIds).toEqual(['w-stat-local']);
  expect(restored.some((entry) => entry.id === localOnly.id)).toBe(true);
  expect(restored.some((entry) => entry.id === incomingOnly.id)).toBe(true);
  expect(await page.evaluate(async () => (await (await import('/db.js')).getSetting('utteranceJournalEnabled')))).toBe(false);
  const cardAfter = await page.evaluate(async (id) => {
    const card = (await (await import('/db.js')).getAllCards()).find((entry) => entry.id === id);
    return {
      gridRow: card?.gridRow,
      gridCol: card?.gridCol,
      wordId: card?.lexicon?.wordId,
      hidden: card?.hidden,
      photoSize: card?.photo?.size || 0,
    };
  }, CARD_ONE);
  expect(cardAfter).toEqual(cardBefore);
});

test('latence : 40 paires, médiane des écarts <= 20 ms', async ({ page }) => {
  test.setTimeout(60_000);
  await page.evaluate(async () => {
    const journal = await import('/modules/utterance-log.js');
    await journal.setUtteranceJournalEnabled(false);
    const originalPlay = HTMLMediaElement.prototype.play;
    const originalSpeak = speechSynthesis.speak.bind(speechSynthesis);
    const events = [];
    document.addEventListener('click', () => events.push({ kind: 'click', at: performance.now() }), { capture: true });
    HTMLMediaElement.prototype.play = function (...args) {
      events.push({ kind: 'media', at: performance.now() });
      return originalPlay.apply(this, args);
    };
    // Lot K ter : quand le mp3 est déjà décodé, le son part par Web Audio sans passer par
    // HTMLMediaElement. On date ce départ de la même façon, sans changer le seuil du test.
    if (typeof AudioBufferSourceNode !== 'undefined' && AudioBufferSourceNode.prototype) {
      const originalStart = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function start(...args) {
        events.push({ kind: 'media', at: performance.now() });
        return originalStart.apply(this, args);
      };
    }
    speechSynthesis.speak = (...args) => {
      events.push({ kind: 'speak', at: performance.now() });
      return originalSpeak(...args);
    };
    window.__journalTiming = events;
  });
  await journalCard(page, CARD_ONE).click();
  // On attend le vrai départ du son, pas 100 ms au hasard.
  await expect.poll(() => page.evaluate(() => window.__journalTiming.some((event) => event.kind === 'media')), { timeout: 5000 }).toBe(true);
  const timingState = await page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const cards = await db.getAllCards();
    const card = cards.find((entry) => entry.id === 'w-journal-neutre-a');
    return {
      events: window.__journalTiming,
      audio: card?.audios?.fr ? { type: card.audios.fr.type, size: card.audios.fr.size } : null,
      legacy: Boolean(card?.audioFr),
      hidden: card?.hidden,
      extra: card?.extra,
      lang: await db.getSetting('lang'),
      onlyReviewed: await db.getSetting('onlyReviewed'),
    };
  });
  expect(timingState.audio?.type).toBe('audio/mpeg');
  expect(timingState.audio?.size).toBeGreaterThan(0);
  expect(timingState.legacy).toBe(false);
  expect(timingState.hidden).toBe(false);
  expect(timingState.extra).toBe(false);
  expect(await page.evaluate(() => window.__journalTiming.some((event) => event.kind === 'media'))).toBe(true);
  const deltas = [];
  for (let i = 0; i < 40; i += 1) {
    await page.evaluate(async () => {
      const journal = await import('/modules/utterance-log.js');
      await journal.setUtteranceJournalEnabled(false);
      window.__journalTiming.length = 0;
    });
    const id = i % 2 ? CARD_ONE : CARD_TWO;
    await journalCard(page, id).click();
    // Lot K ter : le départ peut être joué par Web Audio, après une micro-tâche. On attend
    // seulement que l'événement arrive ; l'heure mesurée reste celle du vrai départ.
    await expect.poll(() => page.evaluate(() => window.__journalTiming.some((event) => event.kind === 'media')), { timeout: 2000 }).toBe(true);
    const inactive = await page.evaluate(() => {
      const events = window.__journalTiming;
      const click = events.find((event) => event.kind === 'click');
      const media = events.find((event) => event.kind === 'media');
      return click && media ? media.at - click.at : Number.NaN;
    });
    await page.waitForTimeout(450);
    await page.evaluate(async () => {
      const journal = await import('/modules/utterance-log.js');
      await journal.setUtteranceJournalEnabled(true);
      window.__journalTiming.length = 0;
    });
    await journalCard(page, id).click();
    await expect.poll(() => page.evaluate(() => window.__journalTiming.some((event) => event.kind === 'media')), { timeout: 2000 }).toBe(true);
    const active = await page.evaluate(() => {
      const events = window.__journalTiming;
      const click = events.find((event) => event.kind === 'click');
      const media = events.find((event) => event.kind === 'media');
      return click && media ? media.at - click.at : Number.NaN;
    });
    expect(Number.isFinite(inactive) && Number.isFinite(active)).toBe(true);
    deltas.push(active - inactive);
  }
  const sorted = [...deltas].sort((a, b) => a - b);
  const median = (sorted[19] + sorted[20]) / 2;
  const maximum = Math.max(...deltas);
  console.log(JSON.stringify({ paires: deltas.length, median, maximum }));
  expect(median).toBeLessThanOrEqual(20);
});
