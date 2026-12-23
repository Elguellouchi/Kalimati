// Lot Pro (v10.68) : tableau de bord Super-Admin — agrégats sans nominatif, filtre/tri, garde admin.
// Sans réseau : les agrégats sont calculés en mémoire et le SQL est contrôlé statiquement.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSource } from './app-source.mjs';
import {
  computeAdminSummary, meanOf, medianOf, filterAndSortPros, adminStatusLabel,
} from '../modules/pro-backend.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readSource(rel);

// --- 1. Moyenne et médiane ---------------------------------------------------------
assert.equal(meanOf([1, 2, 3, 4]), 2.5);
assert.equal(meanOf([]), null);
assert.equal(meanOf(['3', 5, 'x']), 4, 'les valeurs non numériques sont ignorées');
assert.equal(medianOf([1, 2, 3]), 2);
assert.equal(medianOf([1, 2, 3, 4]), 2.5);
assert.equal(medianOf([7]), 7);
assert.equal(medianOf([]), null);

// --- 2. Réponse serveur mise en forme, sans nom ni email ---------------------------
const payload = {
  generated_at: '2026-12-05T08:00:00Z',
  accounts: {
    total: 4,
    by_specialty: { orthophoniste: 3, pedopsychiatre: 1 },
    by_status: { active: 2, pending: 1, suspended: 1 },
  },
  children: { total: 9, archived: 2, active_30d: 6 },
  pros: [
    { pro_id: 'p1', role: 'orthophoniste', specialty: 'Orthophoniste', rpps_or_license: '12345678901', status: 'active', created_at: '2026-11-01T00:00:00Z', children_count: 3, active_children_30d: 2, last_activity_at: '2026-12-04T10:00:00Z' },
    { pro_id: 'p2', role: 'orthophoniste', specialty: 'Orthophoniste', rpps_or_license: '22345678901', status: 'active', created_at: '2026-11-05T00:00:00Z', children_count: 0, active_children_30d: 0, last_activity_at: null },
    { pro_id: 'p3', role: 'pedopsychiatre', specialty: 'Pédopsychiatre', rpps_or_license: '32345678901', status: 'suspended', created_at: '2026-11-10T00:00:00Z', children_count: 6, active_children_30d: 4, last_activity_at: '2026-11-20T08:00:00Z' },
    { pro_id: 'p4', role: 'orthophoniste', specialty: '', rpps_or_license: '', status: 'pending', created_at: '2026-11-15T00:00:00Z', children_count: 0, active_children_30d: 0, last_activity_at: null },
  ],
};
const summary = computeAdminSummary(payload);
assert.equal(summary.pros.length, 4);
assert.equal(summary.accounts.total, 4);
assert.deepEqual(summary.accounts.byStatus, { active: 2, pending: 1, suspended: 1 });
assert.equal(summary.children.total, 9);
assert.equal(summary.children.archived, 2);
assert.equal(summary.children.active30d, 6);
// Lot AL (A05-36) : « par praticien » = les praticiens actifs seulement. Avant, l'administrateur et les comptes en attente
// (toujours 0 dossier) tiraient les deux chiffres vers le bas : 2,25 au lieu de 1,5 ici, et 2 au lieu de 4 pour un seul praticien.
assert.equal(summary.childrenPerPro.average, 1.5, 'p1 et p2 seulement : (3 + 0) / 2');
assert.equal(summary.childrenPerPro.median, 1.5, '(0 + 3) / 2');
assert.equal(computeAdminSummary({ pros: [...payload.pros.slice(0, 1), { pro_id: 'adm', role: 'admin', status: 'active', children_count: 0 }] }).childrenPerPro.average, 3,
  'le compte administrateur ne compte pas comme un praticien');

// Le serveur absent : répartition et total recalculés côté client, jamais inventés ailleurs.
const fallback = computeAdminSummary({ pros: payload.pros });
assert.equal(fallback.accounts.total, 4);
assert.deepEqual(fallback.accounts.byStatus, { active: 2, suspended: 1, pending: 1 });
assert.equal(fallback.accounts.bySpecialty.Orthophoniste, 2);
assert.equal(fallback.accounts.bySpecialty.orthophoniste, 1, 'une spécialité vide retombe sur le rôle');
assert.equal(fallback.accounts.bySpecialty['Pédopsychiatre'], 1);

const empty = computeAdminSummary();
assert.deepEqual(empty.pros, []);
assert.equal(empty.accounts.total, 0);
assert.equal(empty.children.total, 0);
assert.equal(empty.childrenPerPro.average, null);
assert.equal(empty.childrenPerPro.median, null);

// Aucune donnée nominative n'a de champ d'affichage : le schéma mappé s'arrête aux nombres.
const mappedKeys = Object.keys(summary.pros[0]).sort();
assert.deepEqual(mappedKeys, [
  'activeChildren30d', 'childrenCount', 'createdAt', 'emailUnconfirmed', 'lastActivityAt', 'proId', 'role', 'rpps', 'rppsDouble', 'specialty', 'status',
]);
// Lot AL (A22-26) : deux oui/non de plus, pour vérifier un compte avant de l'activer. L'adresse e-mail elle-même ne sort jamais.
assert.equal(summary.pros[0].rppsDouble, false, 'ancien serveur : rien à signaler');
assert.equal(summary.pros[0].emailUnconfirmed, false, 'ancien serveur : rien à signaler');
const douteux = computeAdminSummary({ pros: [{ ...payload.pros[0], email_confirmed: false, rpps_double: true, email: 'x@y.z' }] }).pros[0];
assert.equal(douteux.rppsDouble, true);
assert.equal(douteux.emailUnconfirmed, true);
assert.ok(!JSON.stringify(douteux).includes('x@y.z'), 'une adresse reçue par erreur est jetée');
assert.ok(!mappedKeys.includes('email'), 'jamais d’email dans la table admin');
assert.ok(!mappedKeys.includes('aliasLabel'), 'jamais d’alias d’enfant dans la table admin');
assert.equal(summary.pros[0].rpps, '12345678901', 'le numéro professionnel est visible par l’admin');
assert.equal(summary.pros[3].rpps, '', 'un numéro absent reste lisible comme vide');

// --- 3. Filtre et tri de la table --------------------------------------------------
const pros = summary.pros;
assert.equal(filterAndSortPros(pros, { status: 'active' }).length, 2);
assert.equal(filterAndSortPros(pros, { status: 'suspended' })[0].proId, 'p3');
assert.equal(filterAndSortPros(pros, { query: 'pédopsy' }).length, 1);
assert.equal(filterAndSortPros(pros, { query: 'p2' })[0].proId, 'p2');
assert.equal(filterAndSortPros(pros, { query: '12345678901' })[0].proId, 'p1', 'le numéro professionnel est filtrable');
assert.equal(filterAndSortPros(pros, { query: 'inconnu' }).length, 0);

const byChildrenAsc = filterAndSortPros(pros, { sortField: 'childrenCount', sortDir: 'asc' }).map((pro) => pro.childrenCount);
assert.deepEqual(byChildrenAsc, [0, 0, 3, 6]);
const byChildrenDesc = filterAndSortPros(pros, { sortField: 'childrenCount', sortDir: 'desc' }).map((pro) => pro.childrenCount);
assert.deepEqual(byChildrenDesc, [6, 3, 0, 0]);
const byActivity = filterAndSortPros(pros, { sortField: 'lastActivityAt', sortDir: 'desc' }).map((pro) => pro.proId);
assert.deepEqual(byActivity, ['p1', 'p3', 'p2', 'p4'], 'les comptes sans activité passent en dernier');
const byDate = filterAndSortPros(pros, { sortField: 'createdAt', sortDir: 'desc' }).map((pro) => pro.proId);
assert.deepEqual(byDate, ['p4', 'p3', 'p2', 'p1']);

assert.equal(adminStatusLabel('active'), 'Actif');
assert.equal(adminStatusLabel('pending'), 'En attente');
assert.equal(adminStatusLabel('suspended'), 'Suspendu');
assert.equal(adminStatusLabel('autre'), 'autre');
assert.equal(adminStatusLabel(''), '—');

// --- 4. SQL : RPC admin fermée, agrégats sans nominatif, anti-auto-suspension -------
// Les fichiers SQL passent dans l'ordre de leur date : la dernière définition d'une fonction est celle du serveur.
// Avant, seul le premier fichier (05/12) était lu, alors que le tableau admin a été réécrit le 23/12 (Lot AL).
const MIGRATIONS = path.join(ROOT, 'supabase/migrations');
const migrations = fs.readdirSync(MIGRATIONS).filter((name) => name.endsWith('.sql')).sort()
  .map((name) => ({ name, sql: fs.readFileSync(path.join(MIGRATIONS, name), 'utf8') }));
assert.ok(migrations.some(({ name }) => name.includes('lot_pro_backend')), 'migration Lot Pro absente');
const definitionsOf = (signature) => migrations.flatMap(({ name, sql }) => {
  const start = sql.indexOf(`create or replace function public.${signature}`);
  if (start < 0) return [];
  const end = sql.indexOf('\n$$;', start);
  assert.ok(end > start, `${name} : fin de ${signature} introuvable`);
  return [{ name, sql: sql.slice(start, end) }];
});

const statsVersions = definitionsOf('kalimati_admin_stats()');
assert.ok(statsVersions.length >= 2, 'la version du 05/12 et celle du Lot AL doivent être lues');
for (const { name, sql } of statsVersions) {
  assert.match(sql, /security definer/, name);
  assert.match(sql, /a\.role = 'admin' and a\.status = 'active'/, `${name} : seul un admin actif lit les statistiques`);
  assert.match(sql, /if v_is_admin is not true then\s+raise exception [^;]*errcode = '42501'/, `${name} : un non-admin reçoit un refus explicite`);
  assert.match(sql, /percentile_cont\(0\.5\)/, `${name} : la médiane doit être calculée par le serveur`);
  assert.match(sql, /jsonb_object_agg/, `${name} : les répartitions sont agrégées en jsonb`);
  assert.match(sql, /rpps_or_license/, `${name} : le numéro professionnel est exposé à l’admin (jamais les données patient)`);
  // « email_confirmed » est un oui / non (A22-26). L'adresse elle-même ne doit jamais sortir.
  assert.doesNotMatch(sql.replace(/\bemail_confirmed(?:_at)?\b/g, ''), /email|alias_label|snapshot|patient_code|raw_user_meta_data/i,
    `${name} : les statistiques admin ne doivent exposer ni email, ni alias, ni contenu de fiche`);
}
const currentStats = statsVersions.at(-1);
assert.match(currentStats.sql, /u\.email_confirmed_at is not null\) as email_confirmed/, 'l’e-mail confirmé sort en oui / non, sans la date');
assert.match(currentStats.sql, /where role <> 'admin' and status = 'active'/, 'A05-36 : moyenne et médiane sur les praticiens actifs');

const statusVersions = definitionsOf('kalimati_admin_set_account_status(');
assert.ok(statusVersions.length >= 1, 'kalimati_admin_set_account_status absente');
for (const { name, sql } of statusVersions) {
  assert.match(sql, /a\.role = 'admin' and a\.status = 'active'/, `${name} : seul un admin actif change un compte`);
  assert.match(sql, /if v_is_admin is not true then\s+raise exception [^;]*errcode = '42501'/, `${name} : un non-admin reçoit un refus explicite`);
  assert.match(sql, /if p_account_id = auth\.uid\(\) and v_next <> 'active' then\s+raise exception/, `${name} : un admin ne peut pas se suspendre lui-même`);
  assert.match(sql, /v_next not in \('pending', 'active', 'suspended'\)/, `${name} : les trois statuts sont acceptés, aucun autre`);
  assert.match(sql, /rpps_requis_activation/, `${name} : aucune activation sans numéro professionnel`);
  assert.match(sql, /suspended_at = case when v_next = 'suspended' then now\(\)/, `${name} : la suspension date la purge future`);
}

// Les RPC d'administration ne sont jamais ouvertes à anon, dans aucun fichier.
const allSql = migrations.map(({ sql }) => sql).join('\n');
assert.match(allSql, /grant execute on function public\.kalimati_admin_stats\(\) to authenticated;/);
assert.match(allSql, /grant execute on function public\.kalimati_admin_set_account_status\(uuid, text\) to authenticated;/);
assert.doesNotMatch(allSql, /grant [^;]*\bkalimati_admin_\w+[^;]*\bto\b[^;]*\b(?:anon|public)\s*[,;]/i);

// --- 5. Écran admin : squelette, deux états d'action, aucun email -------------------
const screen = read('modules/admin-dashboard.js');
assert.match(screen, /aria-busy/, 'le chargement affiche un squelette accessible');
assert.match(screen, /loadAdminStats/, 'l’écran lit les agrégats via pro-backend');
assert.match(screen, /setProAccountStatus/, 'l’activation/suspension passe par la RPC dédiée');
assert.match(screen, /'Suspendre'[\s\S]*'Activer'/, 'une seule action bascule selon le statut');
assert.match(screen, /N° d’ordre/, 'le numéro professionnel est affiché à l’admin');
assert.match(screen, /pro\.rpps/, 'la colonne lit le numéro mappé');
assert.doesNotMatch(screen, /\.supabase\.co|\bfetch\s*\(/, 'l’écran admin ne fait aucun réseau direct');
assert.doesNotMatch(screen, /proEmail|\.email\b/, 'l’écran admin n’affiche jamais l’email d’un praticien');

console.log('✅ Super-Admin : agrégats sans nominatif, tri/filtre et garde SQL vérifiés.');
