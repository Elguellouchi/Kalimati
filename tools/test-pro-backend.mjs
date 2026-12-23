// Lot Pro (v10.68) : liaison praticien — clés d'appairage, fiches pseudonymisées, isolation RLS.
// Aucun réseau : les RPC sont remplacés par un magasin en mémoire qui reproduit le contrat RLS.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSource } from './app-source.mjs';
import {
  PRO_PAIRING_RE, newPairingKey, pairingKeyProblem, roomHashForKey, writeTokenForKey,
  pairingLink, snapshotOfCard, mergeSnapshotIntoRecord, normalizeProChildRow,
  proAvatarFor, PRO_LIMITS, PRO_ERROR_MESSAGES, proErrorMessage,
  proChildCreatePayload, isLocalNickname, cleanNickname, withLocalNickname,
  applyServerNickname, localNicknameOf,
} from '../modules/pro-backend.js';
import { createProChildStore } from './pro-child-store.mjs'; // Lot AL (A05-48) : sorti de l'application, sert aux tests seulement
import { PRO_LICENSE_RE, proLicenseProblem, PRO_ROLES, cleanProRole } from '../modules/pro-auth.js';
import { FOLLOWUP_KIND, CODE_RE } from '../modules/followup-schema.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readSource(rel);
const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const shift = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return keyOf(d); };
const TODAY = shift(0);

const baseCard = {
  kind: FOLLOWUP_KIND,
  v: 1,
  code: 'KALI-7Q4M',
  day: TODAY,
  ageBand: '7 à 9 ans',
  totals: { trials: 120, scored: 100, plus: 60, prompt: 30, minus: 10, activeDays: 12, lastDay: TODAY },
  autonomy: 60,
  goals: [
    { id: 'A.1', status: 'progress', pct: 50, count: 20 },
    { id: 'B.1', status: 'done', pct: 100, count: 15 },
  ],
  days: [{ day: shift(-1), trials: 10, autonomy: 50 }, { day: TODAY, trials: 12, autonomy: 66 }],
  intervenants: [{ id: 'teacher', trials: 30, autonomy: 40, days: 5 }],
  environments: [{ id: 'school', trials: 30, autonomy: 40, days: 5 }],
  prompts: { verbal: 12, gestuel: 3 },
  routines: { logs: 10, autonomous: 6, reminded: 4, days: 5 },
  abc: { total: 3, last30: 1 },
  ortho: { total: 8, last30: 2, mlu: 2.4 },
  atec: { day: shift(-30), total: 80, baseline: 100 },
};

// --- 1. Clé d'appairage : lisible, sans caractères ambigus -------------------------
for (let i = 0; i < 40; i += 1) {
  const key = newPairingKey();
  assert.match(key, PRO_PAIRING_RE, `clé KALI-PRO-XXXX-XXXX-XXXX attendue : ${key}`);
  assert.doesNotMatch(key.slice(9), /[IO01]/, 'aucun I, O, 0 ni 1 dans les segments');
}
assert.match(pairingKeyProblem(''), /manquante/);
assert.match(pairingKeyProblem('KALI-X'), /au moins 16/);
assert.match(pairingKeyProblem('ABCDEFGHIJKLMNOP'), /commencer par KALI-/);
assert.equal(pairingKeyProblem('KALI-PRO-ABCD-EFGH-IJKL'), '');

// --- 1 bis. Numéro RPPS / n° d'ordre / INPE : obligatoire et format simple ----------
assert.match('12345678901', PRO_LICENSE_RE);
assert.doesNotMatch('1234567', PRO_LICENSE_RE, 'moins de 8 chiffres refusé');
assert.doesNotMatch('123456789012345678901', PRO_LICENSE_RE, 'plus de 20 chiffres refusé');
assert.doesNotMatch('RPPS12345', PRO_LICENSE_RE, 'lettres refusées');
assert.match(proLicenseProblem(''), /Renseignez/);
assert.match(proLicenseProblem('abc'), /invalide/);
assert.equal(proLicenseProblem('12 345 678 901'), '', 'les espaces sont tolérés puis retirés');
assert.equal(proLicenseProblem('RPPS-2026-0001'), 'Numéro professionnel invalide : 8 à 20 chiffres attendus.');
assert.equal(proLicenseProblem('12345678901'), '');

// --- 1 ter. Quotas et messages français ---------------------------------------------
assert.deepEqual(PRO_LIMITS, { activeChildren: 50, snapshotsPerChild: 12, snapshotBytes: 65536, pushBatch: 200 });
assert.match(PRO_ERROR_MESSAGES.quota_dossiers_50, /50 dossiers actifs/);
assert.match(PRO_ERROR_MESSAGES.quota_snapshot_64k, /64 Ko/);
assert.match(proErrorMessage(400, 'quota_dossiers_50'), /50 dossiers actifs/);
assert.match(proErrorMessage(400, 'quota_snapshot_64k'), /64 Ko/);
assert.match(proErrorMessage(400, 'rpps_requis_activation'), /numéro RPPS/);
assert.equal(proErrorMessage(409, 'message inconnu'), 'Ce code dossier est déjà utilisé dans un de vos dossiers.',
  'un code serveur inconnu retombe sur le message HTTP');
assert.equal(proErrorMessage(500, ''), 'Le serveur ne répond pas pour le moment. Réessayez plus tard.');
assert.equal(proErrorMessage(400, ''), 'Opération impossible (code 400).');

// --- 2. Mêmes dérivations que le relais v10.3 (vec un hachage connu) ----------------
const KEY = 'KALI-PRO-ABCD-EFGH-IJKL';
assert.equal(await roomHashForKey(KEY), sha(`kalimati-room-v1:${KEY}`));
assert.equal(await writeTokenForKey(`  ${KEY}  `), sha(`kalimati-relay-write-v1:${KEY}`),
  'la clé est normalisée (trim) avant dérivation');

const link = pairingLink(KEY.toLowerCase(), { origin: 'https://kalimati.test', pathname: '/Kalimati/' });
assert.equal(link, `https://kalimati.test/Kalimati/#key=${KEY}`);
assert.ok(!link.split('#')[0].includes(KEY), 'la clé vit uniquement après le #');

// --- 3. Une fiche envoyée ne contient que le schéma v1 -----------------------------
const dirty = { ...baseCard, label: 'Surnom local', name: 'Prénom', freeText: 'photo.jpg', photo: 'data:image/png;base64,AA', voice: 'blob:xxx' };
const snapshot = snapshotOfCard(dirty);
assert.equal(snapshot.label, undefined);
assert.equal(snapshot.name, undefined);
assert.equal(snapshot.freeText, undefined);
assert.equal(snapshot.photo, undefined);
assert.equal(snapshot.voice, undefined);
assert.deepEqual(Object.keys(snapshot).sort(), [
  'abc', 'ageBand', 'atec', 'autonomy', 'code', 'day', 'days', 'environments', 'goals',
  'intervenants', 'kind', 'ortho', 'prompts', 'routines', 'totals', 'v',
]);
assert.equal(snapshot.code, 'KALI-7Q4M');
assert.match(snapshot.code, CODE_RE);
assert.throws(() => snapshotOfCard({ ...baseCard, kind: 'autre' }), /fiche Kalimati/);

// --- 4. Fusion locale : dernier envoi du jour, tri, 12 fiches max ------------------
let record = { code: 'KALI-7Q4M', label: 'Patient 1', emoji: '🦊', createdDay: shift(-40), updatedDay: null, snapshots: [] };
for (let i = 0; i < 15; i += 1) {
  record = mergeSnapshotIntoRecord(record, { ...snapshot, day: shift(-15 + i), autonomy: 40 + i });
}
assert.equal(record.snapshots.length, 12, 'les 12 dernières fiches sont gardées');
assert.deepEqual(record.snapshots.map((card) => card.day), record.snapshots.map((card) => card.day).slice().sort());
const merged = mergeSnapshotIntoRecord(record, { ...snapshot, day: record.snapshots[record.snapshots.length - 1].day, autonomy: 99 });
assert.equal(merged.snapshots.length, 12, 'un jour déjà présent est remplacé, pas dupliqué');
assert.equal(merged.snapshots[merged.snapshots.length - 1].autonomy, 99);

// --- 5. Lecture d'un dossier serveur ------------------------------------------------
const row = normalizeProChildRow({
  id: '11111111-2222-3333-4444-555555555555',
  patient_code: 'kali-7q4m',
  alias_label: 'Dossier 1',
  room_hash: 'a'.repeat(64),
  status: 'archived',
  created_at: '2026-11-01T10:00:00Z',
  last_sync_at: '2026-12-01T09:00:00Z',
});
assert.equal(row.patientCode, 'KALI-7Q4M', 'le code est normalisé en majuscules');
assert.equal(row.status, 'archived');
assert.equal(row.emoji, proAvatarFor('KALI-7Q4M'));
assert.equal(normalizeProChildRow({ patient_code: 'KALI-0000' }), null, 'code ambigu refusé');
assert.equal(normalizeProChildRow({ patient_code: 'PRENOM' }), null);
assert.equal(normalizeProChildRow(null), null);

// --- 6. Isolation : le contrat attendu, écrit dans un petit magasin de test ----------
// Lecture T08 : cette partie vérifie pro-child-store.mjs (un modèle), pas le serveur. Le vrai SQL est contrôlé en 6 bis.
const store = createProChildStore({
  accounts: [
    { id: 'pro-a', status: 'active' },
    { id: 'pro-b', status: 'active' },
    { id: 'pro-pending', status: 'pending' },
  ],
});
const createdA = store.create('pro-a', { patientCode: 'KALI-7Q4M', aliasLabel: 'A', roomHash: 'a'.repeat(64), writeTokenHash: 'b'.repeat(64) });
assert.equal(createdA.pro_id, 'pro-a');
assert.equal(store.list('pro-a').length, 1);
assert.equal(store.list('pro-b').length, 0, 'pro-b ne voit pas le dossier de pro-a');

// Même code KALI autorisé chez deux praticiens différents, interdit chez le même.
store.create('pro-b', { patientCode: 'KALI-7Q4M' });
assert.throws(() => store.create('pro-a', { patientCode: 'KALI-7Q4M' }), (err) => err.code === 409);
assert.throws(() => store.create('pro-pending', { patientCode: 'KALI-9X2B' }), (err) => err.code === 42501,
  'un compte en attente ne peut pas créer de dossier');
assert.throws(() => store.create('pro-x', { patientCode: 'KALI-9X2B' }), (err) => err.code === 42501);

// pro-b ne peut ni archiver, ni révoquer, ni lire les fiches du dossier de pro-a.
assert.throws(() => store.archive('pro-b', createdA.id), (err) => err.code === 42501);
assert.throws(() => store.revoke('pro-b', createdA.id), (err) => err.code === 42501);
assert.throws(() => store.followupsOf('pro-b', createdA.id), (err) => err.code === 42501);

assert.equal(store.archive('pro-a', createdA.id), true);
assert.equal(store.children.find((c) => c.id === createdA.id).status, 'archived');
assert.equal(store.revoke('pro-a', createdA.id), true);
const revoked = store.children.find((c) => c.id === createdA.id);
assert.equal(revoked.room_hash, null, 'révoquer le lien efface le room_hash');
assert.equal(revoked.write_token_hash, null, 'révoquer le lien efface le jeton d’écriture');

// Quota 50 dossiers ACTIFS : le 51e est refusé, un archivage libère une place.
const quotaStore = createProChildStore({ accounts: [{ id: 'pro-quota', status: 'active' }] });
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const quotaCodes = Array.from({ length: 50 }, (_, i) => `KALI-${CHARS[Math.floor(i / 32) % 32]}${CHARS[i % 32]}AB`);
const quotaRows = quotaCodes.map((patientCode) => quotaStore.create('pro-quota', { patientCode }));
assert.equal(quotaRows.length, 50);
assert.throws(
  () => quotaStore.create('pro-quota', { patientCode: 'KALI-Y9Y9' }),
  (err) => err.code === 400 && /quota_dossiers_50/.test(err.message),
  'au-delà de 50 dossiers actifs, le serveur refuse (message quota)',
);
quotaStore.archive('pro-quota', quotaRows[0].id);
assert.ok(quotaStore.create('pro-quota', { patientCode: 'KALI-Y9Y9' }), 'un dossier archivé libère une place');

// --- 6 bis. Isolation dans le vrai SQL : la DERNIÈRE version de chaque fonction ouverte aux praticiens ---
const dossierSql = path.join(ROOT, 'supabase/migrations');
const migrations = fs.readdirSync(dossierSql).filter((name) => name.endsWith('.sql')).sort();
const sansCommentaires = (texte) => texte.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((ligne) => ligne.replace(/--.*$/, '')).join('\n');
const toutSql = migrations.map((name) => sansCommentaires(fs.readFileSync(path.join(dossierSql, name), 'utf8')));
const fonctions = new Map();
for (const texte of toutSql) {
  for (const [, nom, balise, corps] of texte.matchAll(/create or replace function public\.(\w+)\s*\([\s\S]*?\bas\s+(\$\w*\$)([\s\S]*?)\2/gi)) fonctions.set(nom, { corps, balise });
}
const SIEN = /pro_id\s*=\s*(?:v_uid|auth\.uid\(\))/;
const PRATICIEN = {
  kalimati_pro_children_list: SIEN,
  kalimati_pro_child_create: SIEN,
  kalimati_pro_child_archive: SIEN,
  kalimati_pro_child_unarchive: SIEN,
  kalimati_pro_child_revoke: SIEN,
  kalimati_pro_followup_put_many: SIEN,
  kalimati_pro_followup_list: SIEN,
  kalimati_pro_me: /a\.id\s*=\s*auth\.uid\(\)/,
};
for (const [nom, attendu] of Object.entries(PRATICIEN)) {
  const fonction = fonctions.get(nom);
  assert.ok(fonction, `SQL : ${nom} doit exister`);
  assert.match(fonction.corps, attendu, `SQL : ${nom} ne touche que les dossiers du praticien connecté`);
  assert.match(fonction.corps, /auth\.uid\(\)/, `SQL : ${nom} lit le compte connecté`);
  // Chaque lecture, modification ou effacement de dossiers porte le filtre : autant de filtres que d'accès à la table.
  const acces = (fonction.corps.match(/\b(?:from|update|delete from)\s+public\.kalimati_pro_children\b/g) || []).length;
  const filtres = (fonction.corps.match(new RegExp(SIEN.source, 'g')) || []).length;
  assert.ok(filtres >= acces, `SQL : ${nom}, ${acces} accès aux dossiers pour ${filtres} filtre(s)`);
}
// Une fonction pro nouvelle doit être ajoutée ici (ou être réservée au serveur, à l'administrateur ou à un déclencheur).
const RESERVEES = ['kalimati_pro_on_auth_user_created', 'kalimati_pro_is_active', 'kalimati_pro_require_active', 'kalimati_pro_followups_require_active', 'kalimati_pro_followups_check', 'kalimati_pro_purge_retention'];
assert.deepEqual([...fonctions.keys()].filter((nom) => nom.startsWith('kalimati_pro_') && !(nom in PRATICIEN)).sort(), [...RESERVEES].sort(),
  'SQL : toute nouvelle fonction kalimati_pro_… doit être classée dans ce test');
// Toutes les tables, dans toutes les migrations : RLS allumée, jamais éteinte, et aucune politique qui rouvrirait un accès direct.
const sqlEntier = toutSql.join('\n');
const tables = [...new Set([...sqlEntier.matchAll(/create table (?:if not exists )?public\.(\w+)/gi)].map((match) => match[1]))];
assert.ok(tables.length >= 5, `SQL : ${tables.length} tables trouvées`);
for (const table of tables) assert.match(sqlEntier, new RegExp(`alter table public\\.${table}\\s+enable row level security`, 'i'), `SQL : RLS allumée sur ${table}`);
assert.doesNotMatch(sqlEntier, /disable row level security|create policy/i, 'SQL : aucune migration ne rouvre un accès direct');

// --- 7. Invariants statiques : pseudonymisation et aucune lecture interdite ---------
const backend = read('modules/pro-backend.js');
assert.match(backend, /normalizeFollowup/, 'pro-backend doit passer chaque fiche par normalizeFollowup');
assert.match(backend, /snapshotOfCard/, 'pro-backend doit blanchir chaque instantané');
assert.doesNotMatch(backend, /getAllCards|getAllLifeBook|getLifeBook|recordings|getRecordingsOf/,
  'la liaison praticien ne lit ni cartes, ni cahier de vie, ni voix');
// Lecture T08 : le cabinet est découpé en plusieurs fichiers ; tous sont lus, et l'enveloppe net-fetch.js compte comme du réseau.
const cabinet = fs.readdirSync(path.join(ROOT, 'modules')).filter((name) => /^(?:cabinet.*|dossiers-cabinet)\.js$/.test(name));
assert.ok(cabinet.includes('cabinet.js') && cabinet.length >= 6, `fichiers du cabinet trouvés (${cabinet.length})`);
for (const name of cabinet) {
  assert.doesNotMatch(read(`modules/${name}`), /\bfetch\w*\s*\(|net-fetch\.js|XMLHttpRequest|sendBeacon|\.supabase\.co/,
    `${name} : le cabinet reste une vue hors ligne ; le réseau vit dans pro-backend/pro-auth`);
}

const migration = fs.readdirSync(path.join(ROOT, 'supabase/migrations')).find((name) => name.includes('lot_pro_backend'));
assert.ok(migration, 'la migration du Lot Pro doit exister');
const sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations', migration), 'utf8');
assert.match(sql, /enable row level security/, 'chaque table doit activer RLS');
assert.doesNotMatch(sql, /create policy/i, 'aucune politique : zéro accès direct via anon/authenticated');
assert.match(sql, /revoke all on public\.kalimati_pro_accounts from anon, authenticated/, 'les tables doivent être fermées à anon');
assert.match(sql, /security definer/i, 'les RPC passent par security definer');
assert.match(sql, /auth\.uid\(\)/, 'les RPC vérifient auth.uid()');

// Décisions Aziz — trigger auth.users, admin refusé, numéro obligatoire.
assert.match(sql, /create trigger kalimati_pro_on_auth_user_created[\s\S]*?after insert on auth\.users/,
  'le profil est créé par un trigger AFTER INSERT sur auth.users');
const triggerStart = sql.indexOf('function public.kalimati_pro_on_auth_user_created');
const triggerEnd = sql.indexOf('drop trigger if exists kalimati_pro_on_auth_user_created');
assert.ok(triggerStart > 0 && triggerEnd > triggerStart, 'le trigger auth.users doit être défini');
const triggerSql = sql.slice(triggerStart, triggerEnd);
assert.match(triggerSql, /v_role = 'admin'[\s\S]*?v_role := 'orthophoniste'/,
  'un rôle admin dans les métadonnées est refusé (ramené à un praticien)');
assert.doesNotMatch(triggerSql, /v_role := 'admin'/, 'le trigger n’attribue jamais admin');
assert.match(triggerSql, /rpps_invalide/, 'un numéro manquant/invalide bloque l’inscription applicative');
assert.match(triggerSql, /8,20/, 'le format minimum/maximum du numéro est contrôlé');
assert.match(triggerSql, /v_app_signup/, 'seule une inscription applicative exige le numéro');
assert.doesNotMatch(sql, /kalimati_pro_register/, 'plus aucune RPC de création de profil côté client');
assert.match(sql, /rpps_requis_activation/, 'un compte sans numéro ne peut pas être activé');

// Décisions Aziz — quotas serveur et rétention.
assert.match(sql, /v_active_children >= 50/, '50 dossiers actifs maximum par praticien');
assert.match(sql, /quota_dossiers_50/, 'refus quota dossiers avec code serveur clair');
assert.match(sql, /quota_batch_200/, 'lot de fiches borné à 200');
assert.match(sql, /quota_snapshot_64k/, 'instantané borné à 64 Ko avec code clair');
assert.match(sql, /65536/, 'la limite de 64 Ko est vérifiée côté serveur');
assert.match(sql, /offset 12/, 'seuls les 12 instantanés les plus récents sont conservés');
assert.match(sql, /delete from public\.kalimati_pro_followups/, 'les instantanés excédentaires sont supprimés');

// Décisions Aziz — purge manuelle de rétention, sans planification.
const purgeStart = sql.indexOf('function public.kalimati_pro_purge_retention');
assert.ok(purgeStart > 0, 'la fonction de purge doit exister');
const purgeSql = sql.slice(purgeStart, sql.indexOf('-- 4. Droits'));
assert.match(purgeSql, /archived_at < now\(\) - interval '12 months'/, 'dossier archivé purgé après 12 mois');
assert.match(purgeSql, /suspended_at < now\(\) - interval '12 months'/, 'compte suspendu purgé après 12 mois');
assert.match(sql, /revoke all on function public\.kalimati_pro_purge_retention\(\) from public, anon, authenticated/,
  'la purge n’est exécutable que depuis le SQL Editor');
assert.doesNotMatch(sql, /grant execute on function public\.kalimati_pro_purge_retention/);

// Décisions Aziz — aucun chiffrement de bout en bout activé.
assert.doesNotMatch(sql, /create or replace function public\.kalimati_pro_followup_put_cipher/,
  'aucune fonction de paquet chiffré');
assert.doesNotMatch(sql, /grant execute on function public\.kalimati_pro_followup_put_cipher/,
  'aucun droit sur un paquet chiffré');
assert.doesNotMatch(sql, /cipher_bundle jsonb/, 'aucune colonne de paquet chiffré');
assert.match(sql, /drop column if exists cipher_bundle/, 'une ancienne colonne chiffrée serait retirée');

// Aucun profil créé côté client : le trigger serveur en est l'unique source.
assert.doesNotMatch(backend, /registerProAccount/, 'pro-backend ne crée plus de profil');
const proCabinet = read('modules/pro-cabinet.js');
assert.doesNotMatch(proCabinet, /registerProAccount/, 'la vue ne crée ni ne complète de profil');
// Lot AL (A05-19) : la vue LIT le statut du compte pour l'annoncer. La seule porte appelée est une lecture sans paramètre.
assert.match(backend, /export async function getProProfile\(\) \{\n\s+const rows = await rpc\('kalimati_pro_me', \{\}\);/, 'getProProfile lit seulement mon profil');
assert.match(proCabinet, /proLicenseProblem/, 'le formulaire contrôle le numéro avant l’inscription');
assert.match(proCabinet, /rpps/, 'le numéro part dans les métadonnées d’inscription');
const authSource = read('modules/pro-auth.js');
assert.match(authSource, /PRO_LICENSE_RE/, 'le format du numéro est validé côté client');
assert.match(authSource, /rpps,/, 'proSignUp transmet le numéro au serveur');
assert.match(authSource, /cleanProRole\(profile\.role\)/, 'le client nettoie le rôle avant l’envoi');
assert.deepEqual(PRO_ROLES, ['orthophoniste', 'pedopsychiatre', 'psychologue'], 'trois rôles praticiens acceptés');
assert.equal(cleanProRole('psychologue'), 'psychologue', 'le rôle psychologue est accepté');
assert.equal(cleanProRole('admin'), 'orthophoniste', 'le rôle admin est refusé côté client');
assert.equal(cleanProRole(''), 'orthophoniste', 'un rôle vide retombe sur orthophoniste');

// --- 8. Lot M : le surnom d'un dossier ne part jamais (M-T1) -----------------------
const payload = proChildCreatePayload({
  aliasLabel: 'Prénom test',
  patientCode: 'kali-7q4m',
  roomHash: 'a'.repeat(64),
  writeToken: 'b'.repeat(64),
});
assert.equal(payload.p_alias_label, '', 'M-01 : le serveur reçoit toujours p_alias_label vide');
assert.equal(payload.p_patient_code, 'KALI-7Q4M', 'le code est normalisé avant l’envoi');
assert.deepEqual(Object.keys(payload).sort(), ['p_alias_label', 'p_patient_code', 'p_room_hash', 'p_write_token'],
  'M-01 : seuls les quatre paramètres attendus partent');
assert.doesNotMatch(JSON.stringify(payload), /Prénom test/, 'M-01 : le surnom n’apparaît nulle part dans le JSON envoyé');
assert.equal(proChildCreatePayload({ aliasLabel: 'Inconnu' }).p_alias_label, '', 'M-01 : même sans code, l’envoi reste vide');

const backendM = read('modules/pro-backend.js');
assert.match(backendM, /rpc\('kalimati_pro_child_create', payload\)/,
  'M-01 : createProChildAccount doit envoyer l’objet construit par proChildCreatePayload');
assert.doesNotMatch(backendM, /p_alias_label:\s*String\(aliasLabel/,
  'M-01 : plus aucun chemin ne recopie le surnom vers le serveur');

// --- 9. Lot M : surnom local d'abord (M-T2, M-02, M-03, M-04) -----------------------
const localRecord = {
  code: 'KALI-7Q4M', label: 'Tonton', emoji: '🦊', createdDay: shift(-40), updatedDay: null, snapshots: [],
};
assert.equal(isLocalNickname(localRecord), true, 'M-02 : « Tonton » est un surnom local');
assert.equal(isLocalNickname({ ...localRecord, label: '' }), false, 'M-04 : une fiche vide n’a pas de surnom');
assert.equal(isLocalNickname({ ...localRecord, label: 'Patient 1' }), false,
  'M-04 : « Patient 1 » est le libellé automatique, pas un surnom');
assert.equal(isLocalNickname({ ...localRecord, label: 'Patient 1', labelIsPlaceholder: true }), false);
assert.equal(isLocalNickname({ ...localRecord, label: 'Enfant 1' }), false,
  'M-04 : « Enfant 1 » est le nouveau libellé automatique, pas un surnom');

// M-T2 : un surnom local existant n'est jamais écrasé par le serveur.
const kept = applyServerNickname(localRecord, 'Autre surnom');
assert.equal(kept, localRecord, 'M-T2 : le surnom local est gardé tel quel (même objet)');
assert.equal(kept.label, 'Tonton');

// M-T2 : une fiche locale vide reçoit le surnom serveur, une seule fois.
const emptyRecord = { ...localRecord, label: '', labelIsPlaceholder: true };
const copiedOnce = applyServerNickname(emptyRecord, 'Ancien surnom');
assert.equal(copiedOnce.label, 'Ancien surnom', 'M-T2 : la fiche vide reçoit le surnom du serveur');
assert.equal(copiedOnce.labelIsPlaceholder, false, 'M-04 : le surnom copié n’est plus un libellé automatique');
assert.equal(applyServerNickname(copiedOnce, 'Encore un autre'), copiedOnce,
  'M-T2 : la copie ne se refait pas au deuxième passage');
assert.equal(applyServerNickname(emptyRecord, '   '), emptyRecord, 'M-04 : un surnom serveur vide n’est pas copié');
assert.equal(applyServerNickname(null, 'Ancien'), null, 'M-04 : sans fiche locale, rien n’est inventé');

// M-02 : le surnom tapé est écrit dans la fiche locale, jamais par-dessus un surnom existant.
const createdLocal = withLocalNickname(null, 'KALI-9X2B', '  Zouzou  ');
assert.equal(createdLocal.code, 'KALI-9X2B');
assert.equal(createdLocal.label, 'Zouzou', 'M-02 : le surnom est rattaché au code KALI-XXXX');
assert.equal(createdLocal.labelIsPlaceholder, false);
assert.deepEqual(createdLocal.snapshots, []);
assert.equal(withLocalNickname(localRecord, localRecord.code, 'Nouveau'), localRecord,
  'M-02 : un surnom local déjà présent n’est pas remplacé');
assert.equal(cleanNickname('a'.repeat(60)).length, 40, 'le surnom est borné à 40 caractères');

// M-03 : la liste retrouve le surnom local par le code, et retombe sur rien sinon.
assert.equal(localNicknameOf([localRecord, createdLocal], 'KALI-7Q4M'), 'Tonton');
assert.equal(localNicknameOf([localRecord], 'KALI-0000'), '', 'M-03 : code sans fiche locale → aucun surnom');
assert.equal(localNicknameOf([{ ...localRecord, label: 'Patient 1' }], 'KALI-7Q4M'), '',
  'M-03 : un libellé automatique ne s’affiche pas comme un surnom');

// M-04 : le nom du serveur sert à remplir une fiche, jamais l’inverse.
// (snapshotOfCard jette label, déjà vérifié en section 3.)
const proCabinetM = read('modules/pro-cabinet.js');
assert.match(proCabinetM, /localLabel \|\| 'Dossier'/,
  'M-03 : sans surnom local, la liste affiche « Dossier » + le code');
assert.match(proCabinetM, /Surnom \(reste dans ce téléphone\)/, 'M-05 : texte exact du champ');
assert.match(proCabinetM, /Le serveur ne reçoit que le code KALI-XXXX et les scores\. Jamais de prénom, de surnom, de photo, de voix ni de phrase\./,
  'M-05 : texte exact de la boîte');
assert.match(backendM, /applyServerNickname/, 'M-04 : la synchro applique la copie unique du surnom serveur');
assert.match(backendM, /linkProChildrenLocally/, 'M-03 : la liste des dossiers pro se relie aux fiches locales');

// --- 10. Lot M : le SQL prêt pour Aziz (M-06, écrit mais jamais lancé ici) ----------
const lotMMigration = fs.readdirSync(path.join(ROOT, 'supabase/migrations'))
  .find((name) => name.includes('lot_m_surnom_local'));
assert.ok(lotMMigration, 'M-06 : le fichier supabase/migrations/<date>_lot_m_surnom_local.sql doit exister');
const lotMSql = fs.readFileSync(path.join(ROOT, 'supabase/migrations', lotMMigration), 'utf8');
assert.match(lotMSql, /update public\.kalimati_pro_children[\s\S]*?set alias_label = ''/,
  'M-06 : le SQL vide le surnom des lignes existantes');
assert.match(lotMSql, /create or replace function public\.kalimati_pro_child_create\(\s*p_patient_code text,\s*p_alias_label text,\s*p_room_hash text,\s*p_write_token text\s*\)/,
  'M-06 : la fonction garde exactement la même signature');
assert.doesNotMatch(lotMSql, /left\(regexp_replace\(coalesce\(p_alias_label/,
  'M-06 : le serveur ne recopie plus p_alias_label');
assert.match(lotMSql, /v_code,\s*'',\s*v_room/, 'M-06 : alias_label est inséré vide');
assert.doesNotMatch(lotMSql, /delete from/i, 'M-06 : aucune suppression de ligne');
assert.doesNotMatch(lotMSql, /drop table/i, 'M-06 : aucune table supprimée');

console.log('✅ Lot Pro : clés d’appairage, fiches v1 pseudonymisées et isolation praticien vérifiées.');
console.log('✅ Lot M : surnom du dossier gardé dans le téléphone, envoi vide et SQL réexécutable vérifiés.');
