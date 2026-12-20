// pro-backend.js — Liaison des comptes professionnels de santé avec Supabase (dossiers, fiches, cabinet).
// Lot Pro. Dépendances : db.js, pro-auth.js, followup-schema.js ; error-log.js chargé à la demande.
// API exportée (production) : getProProfile, createProChildAccount, listProChildren,
//   archiveProChild, revokeProChildLink, syncProCabinetFollowups, proChildKey, proPairingLinkFor.
// API exportée (logique pure, testée sans réseau) : PRO_PAIRING_RE, newPairingKey, pairingKeyProblem,
//   roomHashForKey, writeTokenForKey, pairingLink, snapshotOfCard, mergeSnapshotIntoRecord,
//   normalizeProChildRow, computeAdminSummary, filterAndSortPros, adminStatusLabel,
//   medianOf, meanOf, createProChildStore, PRO_LIMITS, PRO_ERROR_MESSAGES, proErrorMessage,
//   proChildCreatePayload, isLocalNickname, cleanNickname, withLocalNickname,
//   applyServerNickname, localNicknameOf, PLACEHOLDER_LABEL_RE, pushFollowupBatch, isBriefRefusal.
// Lot M (v10.83) : le surnom d'un dossier reste dans le téléphone ; le serveur ne reçoit que le code.
// État partagé : aucun state.* ; réglages IndexedDB (clés d'appairage par dossier, date de synchro).
// Journal : LOG_TYPES.JS_RUNTIME (échecs RPC, codes HTTP seuls).
// Tests : tools/test-pro-backend.mjs, tools/test-admin-stats.mjs.
//
// Décisions Aziz appliquées : profil créé côté serveur (trigger auth.users), aucun
// chiffrement de bout en bout, quotas serveur 50 dossiers / 12 instantanés / 64 Ko.
// Privacy (loi 09-08 CNDP) :
// - aucun prénom réel, photo, voix ni phrase libre ne part : toute fiche passe par normalizeFollowup,
//   qui reconstruit le schéma v1 champ par champ et jette le reste ;
// - une seconde copie blanche (cleanSnapshot) garantit qu'aucune clé inconnue n'est envoyée ;
// - un dossier inconnu renvoyé par le serveur est ignoré : un praticien ne voit jamais les enfants d'un autre.
// - Lot M : le surnom du dossier ne quitte jamais le téléphone (envoi p_alias_label vide, instantanés sans label).

import * as db from '../db.js';
import { newFollowupCode, normalizeFollowup, CODE_RE, FOLLOWUP_KIND, FOLLOWUP_VERSION } from './followup-schema.js';
import { proAuthHeaders, getProSession, proGuard } from './pro-auth.js';

export const PRO_CHILD_KEYS_KEY = 'proChildLinkKeys';
export const PRO_LAST_SYNC_KEY = 'proLastSyncAt';
const RPC_TIMEOUT_MS = 15000;
const MAX_SNAPSHOTS = 12;
const MAX_PUSH_BATCH = 200;
// Quotas serveur (décision Aziz). Le client les reflète, le serveur les impose.
export const PRO_LIMITS = Object.freeze({
  activeChildren: 50,
  snapshotsPerChild: MAX_SNAPSHOTS,
  snapshotBytes: 65536,
  pushBatch: MAX_PUSH_BATCH,
});
const PAIRING_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PRO_PAIRING_RE = /^KALI-PRO-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
const SNAPSHOT_ALLOWED = new Set([
  'kind', 'v', 'code', 'day', 'ageBand', 'autonomy', 'totals', 'goals', 'days',
  'intervenants', 'environments', 'prompts', 'routines', 'abc', 'ortho', 'atec',
  'brief', // Lot X (L X-14) : résumé 60 secondes facultatif ; le serveur peut le refuser.
]);
const AVATARS = ['🦊', '🐨', '🦉', '🐬', '🦋', '🐢', '🐝', '🦄', '🐙', '🐳', '🦜', '🐼', '🦁', '🐰', '🐸', '🦕'];

// Journal et garde chargés à la demande : les modules d'erreur et de politique réseau
// importent le DOM (util.js), alors que ce fichier doit rester importable en test Node.
const journal = (detail) => import('./error-log.js')
  .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'modules/pro-backend.js', sev: 'warn' }))
  .catch(() => {});

const sha256Hex = async (text) => {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

// ---------------------------------------------------------------------------
// 1. Logique pure (sans réseau, sans DOM) — utilisée par les modules et les tests
// ---------------------------------------------------------------------------

const hashText = (text) => [...String(text || '')].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 9973, 7);
export const proAvatarFor = (code) => AVATARS[hashText(code) % AVATARS.length];

export function newPairingKey() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const seg = (start) => [...bytes.slice(start, start + 4)].map((b) => PAIRING_CHARS[b % PAIRING_CHARS.length]).join('');
  return `KALI-PRO-${seg(0)}-${seg(4)}-${seg(8)}`;
}

export function pairingKeyProblem(key) {
  const clean = String(key || '').trim().toUpperCase();
  if (!clean) return 'Clé d’appairage manquante.';
  if (clean.length < 16) return 'La clé d’appairage doit faire au moins 16 caractères.';
  if (!/^KALI-[A-Z0-9-]{8,40}$/.test(clean)) return 'La clé d’appairage doit commencer par KALI- (lettres, chiffres et tirets).';
  return '';
}

// Mêmes dérivations que le relais v10.3 : la famille et le praticien fabriquent le même room_hash.
export const roomHashForKey = (key) => sha256Hex(`kalimati-room-v1:${String(key || '').trim()}`);
export const writeTokenForKey = (key) => sha256Hex(`kalimati-relay-write-v1:${String(key || '').trim()}`);

// Lien d'appairage : la clé vit APRÈS le # (jamais envoyée au serveur web, jamais dans les journaux).
export function pairingLink(key, { origin, pathname } = {}) {
  const clean = String(key || '').trim().toUpperCase();
  const loc = typeof globalThis !== 'undefined' ? globalThis.location : undefined;
  const base = (origin || loc?.origin || '').replace(/\/$/, '');
  const path = pathname || loc?.pathname || '/';
  return `${base}${path}#key=${clean}`;
}

// Copie blanche d'une fiche : seules les clés du schéma v1 sont conservées.
export function cleanSnapshot(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!SNAPSHOT_ALLOWED.has(key)) continue;
    try { out[key] = JSON.parse(JSON.stringify(value)); } catch { /* valeur non sérialisable : écartée */ continue; }
  }
  return out;
}

// Garantit qu'une fiche envoyée au serveur est le schéma v1 normalisé (rien d'autre).
export function snapshotOfCard(card) {
  const normalized = normalizeFollowup(card);
  return cleanSnapshot(normalized);
}

// Fusion locale d'un instantané reçu : un envoi le même jour remplace celui du jour,
// 12 fiches maximum, tri par date (même règle que le cabinet v10.16).
export function mergeSnapshotIntoRecord(record, card) {
  const base = record && typeof record === 'object' ? record : {};
  const snapshots = Array.isArray(base.snapshots) ? base.snapshots : [];
  const kept = snapshots.filter((snap) => snap && snap.day !== card.day);
  const nextSnapshots = [...kept, card].sort((a, b) => String(a.day).localeCompare(String(b.day))).slice(-MAX_SNAPSHOTS);
  const updatedDay = [base.updatedDay, card.day].filter(Boolean).sort().pop() || card.day;
  return { ...base, snapshots: nextSnapshots, updatedDay };
}

export function normalizeProChildRow(row) {
  if (!row || typeof row !== 'object') return null;
  const code = typeof row.patient_code === 'string' ? row.patient_code.trim().toUpperCase() : '';
  if (!CODE_RE.test(code)) return null;
  return {
    id: typeof row.id === 'string' ? row.id : '',
    patientCode: code,
    aliasLabel: typeof row.alias_label === 'string' ? row.alias_label.slice(0, 40) : '',
    roomHash: typeof row.room_hash === 'string' && /^[0-9a-f]{64}$/.test(row.room_hash) ? row.room_hash : '',
    status: row.status === 'archived' ? 'archived' : 'active',
    createdAt: row.created_at || null,
    lastSyncAt: row.last_sync_at || null,
    emoji: proAvatarFor(code),
  };
}

// ---------------------------------------------------------------------------
// 1 bis. Surnom du dossier (Lot M) : le téléphone d'abord, jamais le serveur
// ---------------------------------------------------------------------------

// Un libellé automatique (« Patient 1 ») n'est pas un surnom choisi par l'adulte.
// Lot AA (L AA-12) : les nouveaux libellés automatiques disent « Enfant », les anciens « Patient » restent reconnus.
export const PLACEHOLDER_LABEL_RE = /^(?:Patient|Enfant)\s+\d+$/;

export function isLocalNickname(record) {
  if (!record || typeof record !== 'object') return false;
  if (record.labelIsPlaceholder === true) return false;
  const label = typeof record.label === 'string' ? record.label.trim() : '';
  return Boolean(label) && !PLACEHOLDER_LABEL_RE.test(label);
}

// Même nettoyage que le cabinet local : 40 caractères au plus, sans caractère de contrôle.
export function cleanNickname(value) {
  return String(value || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
}

// M-01 : contenu exact envoyé à kalimati_pro_child_create. Le surnom est volontairement
// absent : la fonction garde p_alias_label dans sa signature, mais ce client l'envoie vide.
export function proChildCreatePayload({ aliasLabel = '', patientCode = '', roomHash = '', writeToken = '' } = {}) {
  void aliasLabel; // reçu par compatibilité d'appel, jamais recopié dans l'envoi
  return {
    p_patient_code: String(patientCode || '').trim().toUpperCase(),
    p_alias_label: '',
    p_room_hash: String(roomHash || ''),
    p_write_token: String(writeToken || ''),
  };
}

// M-02 : écrit le surnom tapé dans la fiche locale liée au code. Un surnom déjà présent
// n'est jamais remplacé (l'adulte peut le changer dans le cabinet, pas une synchro).
export function withLocalNickname(record, code, nickname) {
  const label = cleanNickname(nickname);
  if (!label) return record || null;
  const base = record && typeof record === 'object' ? record : {
    code,
    label: '',
    labelIsPlaceholder: true,
    emoji: proAvatarFor(code),
    createdDay: null,
    updatedDay: null,
    snapshots: [],
  };
  if (isLocalNickname(base)) return base;
  return { ...base, label, labelIsPlaceholder: false };
}

// M-04 : ancien surnom encore côté serveur. Copie UNE fois, seulement si la fiche locale
// n'a pas de surnom ; ne renvoie rien vers le serveur et n'écrase jamais un surnom local.
export function applyServerNickname(record, serverAlias) {
  const alias = cleanNickname(serverAlias);
  if (!alias || !record || typeof record !== 'object') return record;
  if (isLocalNickname(record)) return record;
  return { ...record, label: alias, labelIsPlaceholder: false };
}

// M-03 : surnom local retrouvé par le code, jamais celui du serveur.
export function localNicknameOf(records, code) {
  const list = Array.isArray(records) ? records : [];
  const record = list.find((rec) => rec && rec.code === code);
  return isLocalNickname(record) ? cleanNickname(record.label) : '';
}

export const meanOf = (values) => {
  const list = (Array.isArray(values) ? values : []).map(Number).filter(Number.isFinite);
  if (!list.length) return null;
  return Math.round((list.reduce((sum, n) => sum + n, 0) / list.length) * 100) / 100;
};

export function medianOf(values) {
  const list = (Array.isArray(values) ? values : []).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  if (!list.length) return null;
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid] : Math.round(((list[mid - 1] + list[mid]) / 2) * 100) / 100;
}

// Met en forme la réponse de kalimati_admin_stats() et recalcule moyenne/médiane côté client :
// le serveur les fournit déjà, ceci sert de contrôle d'affichage (et de repli si absent).
export function computeAdminSummary(payload = {}) {
  const pros = (Array.isArray(payload.pros) ? payload.pros : []).map((row) => ({
    proId: String(row.pro_id || ''),
    role: String(row.role || ''),
    specialty: String(row.specialty || ''),
    rpps: String(row.rpps_or_license || ''),
    status: String(row.status || ''),
    createdAt: row.created_at || null,
    childrenCount: Math.max(0, Number(row.children_count) || 0),
    activeChildren30d: Math.max(0, Number(row.active_children_30d) || 0),
    lastActivityAt: row.last_activity_at || null,
  }));

  const accounts = payload.accounts && typeof payload.accounts === 'object' ? payload.accounts : {};
  const bySpecialty = {};
  const byStatus = {};
  for (const pro of pros) {
    const specialtyKey = pro.specialty || pro.role || 'inconnu';
    bySpecialty[specialtyKey] = (bySpecialty[specialtyKey] || 0) + 1;
    if (pro.status) byStatus[pro.status] = (byStatus[pro.status] || 0) + 1;
  }

  const counts = pros.map((pro) => pro.childrenCount);
  const children = payload.children && typeof payload.children === 'object' ? payload.children : {};
  return {
    pros,
    accounts: {
      total: Number(accounts.total) || pros.length,
      bySpecialty: accounts.by_specialty && typeof accounts.by_specialty === 'object' ? { ...accounts.by_specialty } : bySpecialty,
      byStatus: accounts.by_status && typeof accounts.by_status === 'object' ? { ...accounts.by_status } : byStatus,
    },
    children: {
      total: Math.max(0, Number(children.total) || 0),
      archived: Math.max(0, Number(children.archived) || 0),
      active30d: Math.max(0, Number(children.active_30d) || 0),
    },
    childrenPerPro: {
      average: meanOf(counts),
      median: medianOf(counts),
    },
  };
}

export const ADMIN_STATUS_LABEL = { active: 'Actif', pending: 'En attente', suspended: 'Suspendu' };
export const adminStatusLabel = (status) => ADMIN_STATUS_LABEL[status] || status || '—';

// Tri et filtre de la table des praticiens (logique pure, testée sans DOM).
export function filterAndSortPros(pros, { query = '', status = 'all', sortField = 'createdAt', sortDir = 'desc' } = {}) {
  const needle = String(query || '').trim().toLowerCase();
  const list = (Array.isArray(pros) ? pros : []).filter((pro) => {
    if (status !== 'all' && pro.status !== status) return false;
    if (!needle) return true;
    return [pro.specialty, pro.role, pro.proId, pro.status, pro.rpps]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(needle));
  });
  const direction = sortDir === 'asc' ? 1 : -1;
  const valueOf = (pro) => {
    if (sortField === 'childrenCount') return pro.childrenCount;
    if (sortField === 'activeChildren30d') return pro.activeChildren30d;
    if (sortField === 'lastActivityAt') return pro.lastActivityAt ? Date.parse(pro.lastActivityAt) || 0 : 0;
    return pro.createdAt ? Date.parse(pro.createdAt) || 0 : 0;
  };
  return list.sort((a, b) => (valueOf(a) - valueOf(b)) * direction || String(a.proId).localeCompare(String(b.proId)));
}

// Petit magasin en mémoire qui reproduit le contrat RLS (isolation par pro_id).
// Utilisé UNIQUEMENT par les tests : il ne remplace pas les fonctions RPC en production.
export function createProChildStore(seed = {}) {
  const accounts = (seed.accounts || []).map((a) => ({ status: 'active', ...a }));
  const children = (seed.children || []).map((c) => ({ status: 'active', ...c }));
  const active = (proId) => accounts.some((a) => a.id === proId && a.status === 'active');
  return {
    accounts,
    children,
    list(proId) {
      if (!proId) throw Object.assign(new Error('authentification requise'), { code: 42501 });
      return children.filter((c) => c.pro_id === proId);
    },
    create(proId, { patientCode, aliasLabel = '', roomHash = '', writeTokenHash = '' } = {}) {
      if (!active(proId)) throw Object.assign(new Error('compte professionnel non activé'), { code: 42501 });
      const code = String(patientCode || '').trim().toUpperCase();
      if (!CODE_RE.test(code)) throw new Error('code dossier invalide (attendu : KALI-XXXX)');
      if (children.some((c) => c.pro_id === proId && c.patient_code === code)) {
        throw Object.assign(new Error('code déjà utilisé'), { code: 409 });
      }
      const activeCount = children.filter((c) => c.pro_id === proId && c.status === 'active').length;
      if (activeCount >= PRO_LIMITS.activeChildren) {
        throw Object.assign(new Error('quota_dossiers_50'), { code: 400 });
      }
      const row = {
        id: `child-${children.length + 1}`,
        pro_id: proId,
        patient_code: code,
        alias_label: String(aliasLabel || '').slice(0, 40),
        room_hash: roomHash || null,
        write_token_hash: writeTokenHash || null,
        status: 'active',
        created_at: new Date().toISOString(),
        last_sync_at: null,
      };
      children.push(row);
      return row;
    },
    archive(proId, childId) {
      const row = children.find((c) => c.id === childId && c.pro_id === proId);
      if (!row) throw Object.assign(new Error('dossier introuvable ou non autorisé'), { code: 42501 });
      row.status = 'archived';
      return true;
    },
    revoke(proId, childId) {
      const row = children.find((c) => c.id === childId && c.pro_id === proId);
      if (!row) throw Object.assign(new Error('dossier introuvable ou non autorisé'), { code: 42501 });
      row.room_hash = null;
      row.write_token_hash = null;
      return true;
    },
    followupsOf(proId, childId) {
      const row = children.find((c) => c.id === childId && c.pro_id === proId);
      if (!row) throw Object.assign(new Error('dossier introuvable ou non autorisé'), { code: 42501 });
      return row.followups || [];
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Réseau : une seule porte vers Supabase (RPC) avec délai et erreurs neutres
// ---------------------------------------------------------------------------

const baseUrl = () => {
  // La même URL publique que la synchro v10.3 (pré-remplie, aucun réglage à saisir).
  return (globalThis.__KALIMATI_SUPABASE_URL__ || 'https://ytemnsbigymgvogarzzp.supabase.co').replace(/\/$/, '');
};

// Messages français pour les refus serveur porteurs d'un code stable (quotas, numéro).
// Le serveur renvoie par exemple {"code":"23514","message":"quota_dossiers_50"}.
export const PRO_ERROR_MESSAGES = Object.freeze({
  quota_dossiers_50: 'Limite atteinte : 50 dossiers actifs par praticien. Archivez un dossier avant d’en créer un nouveau.',
  quota_snapshot_64k: 'Instantané trop volumineux : 64 Ko maximum.',
  quota_batch_200: 'Trop de fiches dans un envoi : 200 maximum. Relancez la synchronisation.',
  rpps_invalide: 'Numéro RPPS / n° d’ordre / INPE invalide ou manquant (8 à 20 chiffres).',
  rpps_requis_activation: 'Activation impossible : le praticien doit d’abord renseigner son numéro RPPS / INPE.',
});

function rpcErrorFor(status) {
  if (status === 401) return 'Session expirée : reconnectez-vous.';
  if (status === 403) return 'Action refusée : compte non autorisé.';
  if (status === 409) return 'Ce code dossier est déjà utilisé dans un de vos dossiers.';
  if (status === 429) return 'Trop de requêtes. Réessayez dans un instant.';
  if (status >= 500) return 'Le serveur ne répond pas pour le moment. Réessayez plus tard.';
  return `Opération impossible (code ${status}).`;
}

// Message final : le code serveur connu prime, sinon repli sur le statut HTTP.
export function proErrorMessage(status, serverMessage = '') {
  const key = String(serverMessage || '').trim().toLowerCase();
  if (PRO_ERROR_MESSAGES[key]) return PRO_ERROR_MESSAGES[key];
  return rpcErrorFor(status);
}

async function rpc(name, params = {}, { retryAuth = true } = {}) {
  await proGuard();
  const headers = await proAuthHeaders();
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), RPC_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(`${baseUrl()}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
      ...(ctrl ? { signal: ctrl.signal } : {}),
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      void journal(`pro_rpc_timeout_${name}`);
      throw new Error('Le serveur ne répond pas (délai dépassé). Réessayez plus tard.');
    }
    void journal(`pro_rpc_network_${name}`);
    throw new Error('Impossible de joindre le serveur. Vérifiez la connexion internet.');
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 401 && retryAuth) {
    // Jeton expiré : on tente UN renouvellement, sans boucle.
    try {
      const fresh = await proAuthHeaders({ forceRefresh: true });
      const retry = await fetch(`${baseUrl()}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: fresh,
        body: JSON.stringify(params),
      });
      if (retry.ok) return parseRpcBody(await retry.text());
      response = retry;
    } catch {
      // repli : on traite la réponse 401 d'origine
      void journal('pro_rpc_refresh_retry_failed');
    }
  }

  if (!response.ok) {
    void journal(`pro_rpc_${name}_${response.status}`);
    let serverMessage = '';
    try {
      const body = JSON.parse(await response.text());
      serverMessage = typeof body?.message === 'string' ? body.message : '';
    } catch {
      serverMessage = '';
    }
    const error = new Error(proErrorMessage(response.status, serverMessage));
    error.code = response.status;
    error.serverMessage = serverMessage; // Lot X : le message brut sert au repli sans « brief ».
    throw error;
  }
  return parseRpcBody(await response.text());
}

function parseRpcBody(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

// Lot X (L X-14) : ancien serveur sans « brief » → un seul nouvel essai sans le résumé.
export function isBriefRefusal(error) {
  const text = `${error?.serverMessage || ''} ${error?.message || ''}`.toLowerCase();
  return /champ de fiche non autoris/.test(text);
}

export async function pushFollowupBatch(batch, { call = rpc, onLog = journal } = {}) {
  const items = Array.isArray(batch) ? batch : [];
  const hasBrief = items.some((item) => item && item.snapshot && Object.prototype.hasOwnProperty.call(item.snapshot, 'brief'));
  try {
    return await call('kalimati_pro_followup_put_many', { p_items: items });
  } catch (error) {
    if (!hasBrief || !isBriefRefusal(error)) throw error;
    // Journal anonyme : seul le nom de l'événement est noté, jamais de donnée d'enfant.
    void onLog('lot_x_pro_brief_refuse');
    const stripped = items.map((item) => {
      if (!item || !item.snapshot || !Object.prototype.hasOwnProperty.call(item.snapshot, 'brief')) return item;
      const copy = { ...item.snapshot };
      delete copy.brief;
      return { ...item, snapshot: copy };
    });
    return call('kalimati_pro_followup_put_many', { p_items: stripped });
  }
}

// ---------------------------------------------------------------------------
// 3. Actions de production
// ---------------------------------------------------------------------------

export async function getProProfile() {
  const rows = await rpc('kalimati_pro_me', {});
  return Array.isArray(rows) ? rows[0] || null : rows;
}

async function loadChildKeys() {
  try {
    const map = await db.getSetting(PRO_CHILD_KEYS_KEY);
    return map && typeof map === 'object' ? { ...map } : {};
  } catch {
    return {};
  }
}

async function saveChildKey(childId, key) {
  const map = await loadChildKeys();
  map[childId] = key;
  try { await db.setSetting(PRO_CHILD_KEYS_KEY, map); } catch { void journal('pro_child_key_save_failed'); }
}

async function forgetChildKey(childId) {
  const map = await loadChildKeys();
  if (Object.hasOwn(map, childId)) {
    delete map[childId];
    try { await db.setSetting(PRO_CHILD_KEYS_KEY, map); } catch { void journal('pro_child_key_forget_failed'); }
  }
}

export async function proChildKey(childId) {
  const map = await loadChildKeys();
  return map[childId] || '';
}

export async function proPairingLinkFor(childId) {
  const key = await proChildKey(childId);
  return key ? pairingLink(key) : '';
}

// M-02 : le surnom tapé est écrit tout de suite dans la fiche locale liée au code.
// Le serveur n'en reçoit rien (voir proChildCreatePayload) ; un échec de stockage est journalisé.
async function saveLocalNickname(code, nickname) {
  const label = cleanNickname(nickname);
  if (!label) return false;
  try {
    const existing = await db.getFollowup(code);
    const next = withLocalNickname(existing, code, label);
    if (!next || next === existing) return false;
    await db.putFollowup(next);
    return true;
  } catch {
    void journal('pro_local_nickname_save_failed');
    return false;
  }
}

// Création d'un dossier : code KALI-XXXX, room_hash du relais, jeton d'écriture.
// La clé d'appairage n'est affichée QU'UNE FOIS (elle permet à la famille de relier son téléphone).
export async function createProChildAccount({ aliasLabel = '', patientCode = '', familyKey = '' } = {}) {
  await proGuard();
  const code = patientCode ? String(patientCode).trim().toUpperCase() : newFollowupCode();
  if (!CODE_RE.test(code)) throw new Error('Code dossier invalide (attendu : KALI-XXXX).');
  const key = familyKey ? String(familyKey).trim().toUpperCase() : newPairingKey();
  const keyProblem = pairingKeyProblem(key);
  if (keyProblem) throw new Error(keyProblem);

  const roomHash = await roomHashForKey(key);
  const writeToken = await writeTokenForKey(key);
  // M-01 : l'envoi est construit par la fonction pure ; le surnom n'y entre jamais.
  const payload = proChildCreatePayload({ aliasLabel, patientCode: code, roomHash, writeToken });
  const rows = await rpc('kalimati_pro_child_create', payload);
  const child = normalizeProChildRow(Array.isArray(rows) ? rows[0] : rows);
  if (!child) throw new Error('Le serveur n’a pas renvoyé de dossier valide.');
  await saveChildKey(child.id, key);
  // M-02 : le surnom reste dans ce téléphone, attaché au vrai code renvoyé par le serveur.
  await saveLocalNickname(child.patientCode, aliasLabel);
  return { child, familyKey: key, pairingLink: pairingLink(key) };
}

// M-03 / M-04 : après lecture de la liste serveur, on affiche le surnom local (retrouvé par
// le code) et on copie UNE fois un éventuel ancien surnom serveur dans une fiche sans surnom.
// Une fiche absente est créée pour ne pas perdre ce surnom avant l'effacement côté serveur.
export async function linkProChildrenLocally(children) {
  const list = Array.isArray(children) ? children : [];
  const records = await db.getAllFollowups().catch(() => []);
  const byCode = new Map((Array.isArray(records) ? records : []).filter(Boolean).map((rec) => [rec.code, rec]));
  for (const child of list) {
    if (!child?.patientCode) continue;
    const existing = byCode.get(child.patientCode) || null;
    const base = existing || {
      code: child.patientCode,
      label: '',
      labelIsPlaceholder: true,
      emoji: child.emoji,
      createdDay: String(child.createdAt || '').slice(0, 10) || null,
      updatedDay: null,
      snapshots: [],
    };
    const next = applyServerNickname(base, child.aliasLabel);
    if (!next || next === existing) continue;
    try {
      await db.putFollowup(next);
      byCode.set(next.code, next);
    } catch {
      void journal('pro_legacy_nickname_copy_failed');
    }
  }
  const all = [...byCode.values()];
  return list.map((child) => ({ ...child, localLabel: localNicknameOf(all, child.patientCode) }));
}

export async function listProChildren() {
  const rows = await rpc('kalimati_pro_children_list', {});
  return (Array.isArray(rows) ? rows : []).map(normalizeProChildRow).filter(Boolean);
}

export async function archiveProChild(childId) {
  if (!childId) throw new Error('Dossier manquant.');
  await rpc('kalimati_pro_child_archive', { p_child_id: childId });
  return true;
}

// Révoque le lien d'appairage : le relais ne peut plus être lu/écrit, la fiche déjà reçue reste locale.
export async function revokeProChildLink(childId) {
  if (!childId) throw new Error('Dossier manquant.');
  await rpc('kalimati_pro_child_revoke', { p_child_id: childId });
  await forgetChildKey(childId);
  return true;
}

// Alimente le store IndexedDB « followups » du cabinet depuis Supabase, puis remonte les
// fiches locales absentes du serveur (par lots bornés, jamais une requête par fiche).
export async function syncProCabinetFollowups({ onProgress } = {}) {
  await proGuard();
  const session = await getProSession();
  if (!session?.accessToken) throw new Error('Connectez-vous à l’Espace Pro Cloud.');

  const [children, rows, localRecords] = await Promise.all([
    listProChildren(),
    rpc('kalimati_pro_followup_list', {}),
    db.getAllFollowups().catch(() => []),
  ]);
  const byId = new Map(children.map((child) => [child.id, child]));
  const serverCards = new Map();
  let invalid = 0;

  for (const row of Array.isArray(rows) ? rows : []) {
    const child = byId.get(row?.child_id);
    if (!child) continue; // isolation : dossier inconnu ou d'un autre praticien → ignoré
    let card;
    try { card = normalizeFollowup(row.snapshot); } catch { invalid += 1; continue; }
    if (card.code !== child.patientCode) { invalid += 1; continue; }
    if (!serverCards.has(child.id)) serverCards.set(child.id, []);
    serverCards.get(child.id).push(card);
  }

  const localByCode = new Map((Array.isArray(localRecords) ? localRecords : []).map((rec) => [rec.code, rec]));
  let imported = 0;
  const pushes = [];

  for (const child of children) {
    if (child.status === 'archived') continue;
    const existing = localByCode.get(child.patientCode) || null;
    let record = existing || {
      code: child.patientCode,
      label: `Enfant ${localByCode.size + 1}`,
      labelIsPlaceholder: true,
      emoji: child.emoji,
      createdDay: String(child.createdAt || '').slice(0, 10) || null,
      updatedDay: null,
      snapshots: [],
    };
    const cards = serverCards.get(child.id) || [];
    const serverDays = new Set(cards.map((card) => card.day));
    for (const card of cards) {
      record = mergeSnapshotIntoRecord(record, card);
      imported += 1;
    }
    // M-04 : ancien surnom du serveur copié une seule fois, jamais par-dessus un surnom local.
    record = applyServerNickname(record, child.aliasLabel);
    record.emoji = record.emoji || child.emoji;
    if (existing || cards.length || isLocalNickname(record)) await db.putFollowup(record);

    for (const card of record.snapshots) {
      if (serverDays.has(card.day)) continue;
      const snapshot = snapshotOfCard(card);
      if (snapshot) pushes.push({ child_id: child.id, day: card.day, snapshot });
    }
    if (typeof onProgress === 'function') onProgress({ child, imported: cards.length });
  }

  let pushed = 0;
  for (let start = 0; start < pushes.length; start += MAX_PUSH_BATCH) {
    const chunk = pushes.slice(start, start + MAX_PUSH_BATCH);
    const count = await pushFollowupBatch(chunk);
    pushed += Number(count) || chunk.length;
  }

  const meta = { at: Date.now(), children: children.length, imported, pushed, invalid };
  try { await db.setSetting(PRO_LAST_SYNC_KEY, meta); } catch { void journal('pro_last_sync_save_failed'); }
  return meta;
}

// ---------------------------------------------------------------------------
// 4. Administration (réservé role = 'admin', vérifié côté serveur)
// ---------------------------------------------------------------------------

export async function loadAdminStats() {
  const payload = await rpc('kalimati_admin_stats', {});
  return computeAdminSummary(payload && typeof payload === 'object' ? payload : {});
}

export async function setProAccountStatus(accountId, status) {
  if (!accountId) throw new Error('Compte manquant.');
  const next = String(status || '');
  if (!['pending', 'active', 'suspended'].includes(next)) throw new Error('Statut invalide.');
  await rpc('kalimati_admin_set_account_status', { p_account_id: accountId, p_status: next });
  return true;
}

export const PRO_FOLLOWUP_KIND = FOLLOWUP_KIND;
export const PRO_FOLLOWUP_VERSION = FOLLOWUP_VERSION;
