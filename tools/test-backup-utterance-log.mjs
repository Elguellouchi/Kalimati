import assert from 'node:assert/strict';
import {
  BACKUP_PASSWORD_MIN,
  buildBackupFile,
  encryptBackupFile,
  mergeUtteranceLogs,
  readBackup,
} from '../backup.js';
import { retentionCutoff } from '../modules/utterance-log.js';

let checks = 0;
async function check(name, fn) {
  await fn();
  checks += 1;
  console.log(`OK ${checks} — ${name}`);
}

const entry = (day, id, wordIds = ['w-neutre-a']) => {
  const ts = new Date(`${day}T12:00:00`).getTime();
  return {
    id: id.replace(/^u-\d+-/, `u-${ts}-`),
    ts,
    day,
    wordIds,
    source: 'enfant',
    mode: 'phrase',
    lang: 'dr',
    page: 'phrase',
    session: null,
  };
};

const shiftDay = (day, amount) => {
  const [year, month, date] = day.split('-').map(Number);
  const shifted = new Date(year, month - 1, date);
  shifted.setDate(shifted.getDate() + amount);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}-${String(shifted.getDate()).padStart(2, '0')}`;
};

const localDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const recentDay = shiftDay(localDay(new Date()), -1);

await check('la sauvegarde par défaut omet le journal et ne mute pas les réglages', async () => {
  const settings = { lang: 'fr', utteranceJournalEnabled: false };
  const file = await buildBackupFile({ cards: [], settings });
  const payload = JSON.parse(await file.text());
  assert.equal(Object.hasOwn(payload, 'utteranceLogs'), false);
  assert.equal(payload.settings.lang, 'fr');
  assert.equal(Object.hasOwn(payload.settings, 'utteranceJournalEnabled'), false);
  assert.deepEqual(settings, { lang: 'fr', utteranceJournalEnabled: false });
  assert.deepEqual((await readBackup(file)).utteranceLogs, []);
});

await check('l’opt-in explicite n’exporte que des entrées contrôlées', async () => {
  const valid = {
    ...entry(recentDay, 'u-1764000000000-aaaaaaaa', ['w-neutre-a', 'w-neutre-b']),
    text: 'texte interdit',
    childName: 'donnée interdite',
  };
  const invalid = { ...valid, id: 'x-invalide', source: 'parent' };
  const file = await buildBackupFile({
    cards: [], settings: { utteranceJournalEnabled: true }, utteranceLogs: [valid, invalid],
  });
  const payload = JSON.parse(await file.text());
  assert.equal(payload.utteranceLogs.length, 1);
  assert.deepEqual(payload.utteranceLogs[0].wordIds, ['w-neutre-a', 'w-neutre-b']);
  assert.equal(Object.hasOwn(payload.utteranceLogs[0], 'text'), false);
  assert.equal(Object.hasOwn(payload.utteranceLogs[0], 'childName'), false);
  assert.equal(Object.hasOwn(payload.settings, 'utteranceJournalEnabled'), false);
  assert.deepEqual((await readBackup(file)).utteranceLogs, [payload.utteranceLogs[0]]);
});

await check('la restauration ignore les entrées invalides, anciennes et le réglage importé', async () => {
  const cutoff = retentionCutoff();
  const recent = entry(shiftDay(cutoff, 1), 'u-1764000000000-bbbbbbbb');
  const old = entry(shiftDay(cutoff, -1), 'u-1764000000000-cccccccc');
  const invalid = { ...recent, id: 'invalide', wordIds: [] };
  const file = new File([JSON.stringify({
    format: 'kalimati-backup-v4',
    cards: [],
    settings: { lang: 'fr', utteranceJournalEnabled: true },
    utteranceLogs: [old, invalid, recent],
  })], 'sauvegarde-neutre.json', { type: 'application/json' });
  const restored = await readBackup(file);
  assert.deepEqual(restored.utteranceLogs, [recent]);
  assert.deepEqual(restored.settings, { lang: 'fr' });
});

await check('la fusion conserve les locales, écarte les anciennes et donne priorité à l’entrée locale', async () => {
  const date = new Date(2026, 10, 28, 12);
  const cutoff = retentionCutoff(date);
  const localCollision = entry('2026-11-28', 'u-1764000000000-aaaaaaaa', ['w-local']);
  const localOnly = entry('2026-11-27', 'u-1764000000000-bbbbbbbb', ['w-local-only']);
  const incomingCollision = entry('2026-11-28', localCollision.id, ['w-entrant']);
  const incomingOnly = entry('2026-11-26', 'u-1764000000000-cccccccc', ['w-entrant-only']);
  const old = entry(shiftDay(cutoff, -1), 'u-1764000000000-dddddddd');
  const invalid = { ...incomingOnly, id: 'invalide', page: 'texte libre' };
  const merged = mergeUtteranceLogs(
    [localCollision, { ...localOnly, id: 'invalide-local' }, localOnly],
    [incomingCollision, incomingOnly, old, invalid],
    date,
  );
  const byId = new Map(merged.map((item) => [item.id, item]));
  assert.equal(merged.length, 3);
  assert.deepEqual(byId.get(localCollision.id), localCollision);
  assert.deepEqual(byId.get(localOnly.id), localOnly);
  assert.deepEqual(byId.get(incomingOnly.id), incomingOnly);
  assert.equal(byId.has(old.id), false);
});

await check('un fichier chiffré avec opt-in se restaure sans texte de mot en clair', async () => {
  const password = 'mot-de-passe-neutre-2026';
  assert.ok(password.length >= BACKUP_PASSWORD_MIN);
  const file = await buildBackupFile({
    cards: [], utteranceLogs: [entry(recentDay, 'u-1764000000000-eeeeeeee')],
  });
  const encrypted = await encryptBackupFile(file, password);
  const encryptedText = await encrypted.text();
  assert.equal(encryptedText.includes('w-neutre-a'), false);
  // Le contenu est en base64 : on l'ouvre avant de chercher, sinon un fichier non chiffré passerait aussi.
  const opened = Buffer.from(JSON.parse(encryptedText).ciphertext, 'base64').toString('latin1');
  assert.ok(opened.length > 100, 'le contenu chiffré est bien dans le fichier');
  assert.equal(/w-neutre-a|utteranceLogs/.test(opened), false, 'aucun mot lisible sous le base64');
  assert.deepEqual((await readBackup(encrypted, password)).utteranceLogs, [entry(recentDay, 'u-1764000000000-eeeeeeee')]);
});

// Lot 5 : les séances de mesure (initiales, notes, identifiants) ne doivent jamais entrer dans une sauvegarde.
const session = {
  id: 'ms-1764000000000-deadbeef',
  type: 'baseline',
  startTs: 1764000000000,
  endTs: 1764000600000,
  plannedMin: 10,
  observer: 'ZZ',
  notes: 'Note neutre mesure',
  activity: 'repas',
  place: 'maison',
};

const expectNoSessionData = (text, label) => {
  assert.equal(text.includes('measureSessions'), false, `${label} : aucune liste de séances`);
  assert.equal(text.includes('measure_sessions'), false, `${label} : aucun magasin de séances`);
  assert.equal(text.includes(session.id), false, `${label} : aucun identifiant de séance`);
  assert.equal(text.includes(session.notes), false, `${label} : aucune note de séance`);
  assert.equal(text.includes('"observer"'), false, `${label} : aucune initiale d’observateur`);
};

await check('la sauvegarde ne contient jamais les séances de mesure, même si on les lui passe', async () => {
  const file = await buildBackupFile({ cards: [], settings: {}, measureSessions: [session] });
  const text = await file.text();
  const payload = JSON.parse(text);
  assert.equal(Object.hasOwn(payload, 'measureSessions'), false);
  expectNoSessionData(text, 'sauvegarde');
});

await check('la restauration ignore des séances ajoutées à la main dans un fichier', async () => {
  const file = new File([JSON.stringify({
    format: 'kalimati-backup-v4',
    cards: [],
    settings: { lang: 'fr' },
    measureSessions: [session],
  })], 'sauvegarde-neutre.json', { type: 'application/json' });
  const restored = await readBackup(file);
  assert.equal(Object.hasOwn(restored, 'measureSessions'), false);
  expectNoSessionData(JSON.stringify(restored), 'restauration');
});

await check('R4 — la sauvegarde d’une entrée taguée remet session à null et la restauration suit', async () => {
  const sessionId = 'ms-1764500400000-a1b2c3d4';
  const tagged = { ...entry(recentDay, 'u-1764000000000-aaaaaaaa'), session: sessionId };
  const file = await buildBackupFile({ cards: [], settings: {}, utteranceLogs: [tagged] });
  const text = await file.text();
  const payload = JSON.parse(text);
  assert.equal(payload.utteranceLogs.length, 1);
  assert.equal(payload.utteranceLogs[0].session, null);
  assert.equal(text.includes(sessionId), false, 'aucun identifiant de séance dans le fichier');
  assert.equal((await readBackup(file)).utteranceLogs[0].session, null);
});

console.log(`\n${checks} vérifications de sauvegarde du journal : OK`);
