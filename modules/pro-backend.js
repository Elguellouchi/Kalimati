// pro-backend.js — Liaison des comptes professionnels de santé avec Supabase (dossiers, fiches, cabinet).
// Lot Pro. Dépendances : db.js, util.js (dayKey), meme-enfant.js, pro-auth.js, pro-fiches.js, followup-schema.js ; cloud-sync.js (adresse du serveur)
//   et error-log.js chargés à la demande.
// API exportée (production) : getProProfile, createProChildAccount, listProChildren, linkProChildrenLocally,
//   archiveProChild, unarchiveProChild, revokeProChildLink, syncProCabinetFollowups, lastProSync, proPairingLinkFor.
// API exportée (logique pure, testée sans réseau) : PRO_PAIRING_RE, newPairingKey, pairingKeyProblem,
//   roomHashForKey, writeTokenForKey, pairingLink, snapshotOfCard, mergeSnapshotIntoRecord,
//   normalizeProChildRow, computeAdminSummary, filterAndSortPros, adminStatusLabel,
//   medianOf, meanOf, PRO_LIMITS, PRO_ERROR_MESSAGES, proErrorMessage, localDayOf, nextChildNumber,
//   proChildCreatePayload, isLocalNickname, cleanNickname, withLocalNickname,
//   applyServerNickname, localNicknameOf, PLACEHOLDER_LABEL_RE, pushFollowupBatch, isBriefRefusal,
//   cardSignature, sameCard, mergeServerCard, pushAllCards.
// Lot M (v10.83) : le surnom d'un dossier reste dans le téléphone ; le serveur ne reçoit que le code.
// État partagé : aucun state.* ; réglages IndexedDB (clés d'appairage par dossier, date de synchro).
// Journal : LOG_TYPES.JS_RUNTIME (échecs RPC, codes HTTP seuls).
// Tests : tools/test-pro-backend.mjs, tools/test-admin-stats.mjs, tools/test-lot-al-a05.mjs.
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
import { dayKey } from './util.js';
import { ecartEnfant } from './meme-enfant.js';
import { newFollowupCode, normalizeFollowup, CODE_RE } from './followup-schema.js';
import { proAuthHeaders, getProSession, proGuard } from './pro-auth.js';
import { MAX_SNAPSHOTS, sha256Hex, snapshotOfCard, cardSignature, sameCard, mergeServerCard } from './pro-fiches.js';

export { cleanSnapshot, snapshotOfCard, mergeSnapshotIntoRecord, cardSignature, sameCard, mergeServerCard } from './pro-fiches.js';

export const PRO_CHILD_KEYS_KEY = 'proChildLinkKeys';
export const PRO_LAST_SYNC_KEY = 'proLastSyncAt';
const RPC_TIMEOUT_MS = 15000;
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
const AVATARS = ['🦊', '🐨', '🦉', '🐬', '🦋', '🐢', '🐝', '🦄', '🐙', '🐳', '🦜', '🐼', '🦁', '🐰', '🐸', '🦕'];

// Journal chargé à la demande : ce fichier doit rester importable en test Node, sans navigateur.
const journal = (detail) => import('./error-log.js')
  .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'modules/pro-backend.js', sev: 'warn' }))
  .catch(() => {});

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

// Jour local d'une heure du serveur (UTC) : à 0 h 30 au Maroc, le serveur dit encore « la veille » (A05-37).
export function localDayOf(value) {
  const text = String(value || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(text);
  return text && !Number.isNaN(date.getTime()) ? dayKey(date) : '';
}

// ---------------------------------------------------------------------------
// 1 bis. Surnom du dossier (Lot M) : le téléphone d'abord, jamais le serveur
// ---------------------------------------------------------------------------

// Un libellé automatique (« Patient 1 ») n'est pas un surnom choisi par l'adulte.
// Lot AA (L AA-12) : les nouveaux libellés automatiques disent « Enfant », les anciens « Patient » restent reconnus.
export const PLACEHOLDER_LABEL_RE = /^(?:Patient|Enfant)\s+\d+$/;

export function isLocalNickname(record) {
  if (!record || typeof record !== 'object') return false;
  // A05-12 : seul le texte décide. Le drapeau labelIsPlaceholder restait à « vrai » après un renommage dans le
  // cabinet, et le surnom tapé par l'adulte était ignoré puis remplacé par l'ancien surnom du serveur.
  const label = typeof record.label === 'string' ? record.label.trim() : '';
  return Boolean(label) && !PLACEHOLDER_LABEL_RE.test(label);
}

// Même nettoyage que le cabinet local : 40 caractères au plus, sans caractère de contrôle.
export function cleanNickname(value) {
  return String(value || '').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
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

// Prochain numéro libre pour un libellé automatique : jamais deux « Enfant 3 » (A05-29, A07-17).
export function nextChildNumber(records) {
  const list = Array.isArray(records) ? records : [];
  const used = list.map((rec) => Number(/^(?:Patient|Enfant)\s+(\d+)$/.exec(rec?.label || '')?.[1]) || 0);
  return Math.max(list.length, ...used) + 1;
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
    // A22-26 : absents tant que le SQL 20261223130000 n'est pas lancé ; l'écran ne dit alors rien.
    emailUnconfirmed: row.email_confirmed === false,
    rppsDouble: row.rpps_double === true,
  }));

  const accounts = payload.accounts && typeof payload.accounts === 'object' ? payload.accounts : {};
  const bySpecialty = {};
  const byStatus = {};
  for (const pro of pros) {
    const specialtyKey = pro.specialty || pro.role || 'inconnu';
    bySpecialty[specialtyKey] = (bySpecialty[specialtyKey] || 0) + 1;
    if (pro.status) byStatus[pro.status] = (byStatus[pro.status] || 0) + 1;
  }

  // A05-36 : « par praticien » = les praticiens actifs. L'administrateur et les comptes en attente n'ont pas de dossier.
  const counts = pros.filter((pro) => pro.role !== 'admin' && pro.status === 'active').map((pro) => pro.childrenCount);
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

// ---------------------------------------------------------------------------
// 2. Réseau : une seule porte vers Supabase (RPC) avec délai et erreurs neutres
// ---------------------------------------------------------------------------

// Messages français pour les refus serveur porteurs d'un code stable (quotas, numéro).
// Le serveur renvoie par exemple {"code":"23514","message":"quota_dossiers_50"}.
export const PRO_ERROR_MESSAGES = Object.freeze({
  quota_dossiers_50: 'Limite atteinte : 50 dossiers actifs par praticien. Archivez un dossier avant d’en créer un nouveau.',
  quota_snapshot_64k: 'Instantané trop volumineux : 64 Ko maximum.',
  quota_batch_200: 'Trop de fiches dans un envoi : 200 maximum. Relancez la synchronisation.',
  rpps_requis_activation: 'Activation impossible : le praticien doit d’abord renseigner son numéro RPPS / INPE.',
  // A05-19 : la vraie raison d'un refus 403, au lieu de « compte non autorisé ».
  'compte professionnel non activé': 'Votre compte n’est pas actif : un administrateur doit vérifier votre numéro et l’activer.',
  'dossier introuvable ou non autorisé': 'Ce dossier est déjà archivé, ou il n’est pas à vous.',
  'accès administrateur requis': 'Réservé aux administrateurs.',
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

// Un envoi et la lecture complète de sa réponse, sous un seul délai : le minuteur n'est coupé qu'à la fin (A05-32).
async function postRpc(name, headers, params) {
  // Même adresse que la connexion et la synchro (cloud-sync.js) : une seule copie dans l'application (A05-34).
  const { DEFAULT_SUPABASE_URL } = await import('./cloud-sync.js');
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), RPC_TIMEOUT_MS);
  try {
    const response = await fetch(`${DEFAULT_SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
      ...(ctrl ? { signal: ctrl.signal } : {}),
    });
    return { ok: response.ok, status: response.status, text: await response.text() };
  } catch (err) {
    if (err?.name === 'AbortError') {
      void journal(`pro_rpc_timeout_${name}`);
      throw new Error('Le serveur ne répond pas (délai dépassé). Réessayez plus tard.', { cause: err });
    }
    void journal(`pro_rpc_network_${name}`);
    throw new Error('Impossible de joindre le serveur. Vérifiez la connexion internet.', { cause: err });
  } finally {
    clearTimeout(timer);
  }
}

const serverMessageOf = (text) => {
  try {
    const message = JSON.parse(text)?.message;
    return typeof message === 'string' ? message : '';
  } catch { return ''; }
};

async function rpc(name, params = {}) {
  await proGuard();
  let answer = await postRpc(name, await proAuthHeaders(), params);
  if (answer.status === 401) {
    // Jeton refusé : UN renouvellement, sans boucle. S'il échoue, on dit sa vraie raison
    // (session expirée, ou serveur injoignable), pas toujours « Session expirée ».
    answer = await postRpc(name, await proAuthHeaders({ forceRefresh: true }), params);
  }
  if (!answer.ok) {
    void journal(`pro_rpc_${name}_${answer.status}`);
    const serverMessage = serverMessageOf(answer.text);
    const error = new Error(proErrorMessage(answer.status, serverMessage));
    error.code = answer.status;
    error.serverMessage = serverMessage; // Lot X : le message brut sert au repli sans « brief ».
    throw error;
  }
  return parseRpcBody(answer.text);
}

// A05-33 : une réponse illisible est une erreur, jamais « rien à afficher ».
function parseRpcBody(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch {
    void journal('pro_rpc_bad_body');
    throw new Error('Réponse illisible du serveur. Réessayez plus tard.');
  }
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

// Le serveur refuse cette fiche-là (et non tout l'envoi : session, réseau, serveur en panne).
const isCardRefusal = (error) => error?.code === 400 || /dossier inconnu/i.test(error?.serverMessage || '');

// Envoie un lot ; si le serveur le refuse, le coupe en deux jusqu'à isoler la fiche fautive : une seule fiche
// abîmée n'empêche plus les autres d'arriver (A05-31). Rend { refused } ; onSent reçoit ce qui est vraiment parti.
// À la 5e fiche refusée, on s'arrête : ce n'est plus une fiche abîmée, c'est le serveur qui refuse tout.
export async function pushAllCards(entries, {
  call = rpc, onLog = journal, onSent = () => {}, onBriefRefused = () => {}, budget = { left: 5 },
} = {}) {
  if (!entries.length) return { refused: [] };
  try {
    await pushFollowupBatch(entries.map((entry) => entry.item), {
      call,
      onLog: (event) => { if (event === 'lot_x_pro_brief_refuse') onBriefRefused(); return onLog(event); },
    });
    onSent(entries);
    return { refused: [] };
  } catch (error) {
    if (!isCardRefusal(error)) throw error;
    if (entries.length === 1) {
      void onLog('pro_push_card_refused');
      budget.left -= 1;
      if (budget.left <= 0) throw error;
      return { refused: entries };
    }
    const half = Math.ceil(entries.length / 2);
    const options = { call, onLog, onSent, onBriefRefused, budget };
    const first = await pushAllCards(entries.slice(0, half), options);
    const second = await pushAllCards(entries.slice(half), options);
    return { refused: [...first.refused, ...second.refused] };
  }
}

// ---------------------------------------------------------------------------
// 3. Actions de production
// ---------------------------------------------------------------------------

// Rôle et statut du compte connecté (« pending », « active », « suspended »), ou null.
export async function getProProfile() {
  const rows = await rpc('kalimati_pro_me', {});
  return Array.isArray(rows) ? rows[0] || null : rows;
}

// Clés d'appairage : lues et écrites d'un seul bloc. Une lecture ratée n'écrit rien (A05-03) :
// avant, elle passait pour « aucune clé » et l'écriture suivante effaçait celles des autres dossiers.
async function saveChildKey(childId, key) {
  const add = (map) => ({ ...(map && typeof map === 'object' ? map : {}), [childId]: key });
  try {
    // Un second essai : cette clé n'existe nulle part ailleurs.
    await db.updateSetting(PRO_CHILD_KEYS_KEY, add).catch(() => db.updateSetting(PRO_CHILD_KEYS_KEY, add));
    return true;
  } catch {
    void journal('pro_child_key_save_failed');
    return false;
  }
}

async function forgetChildKey(childId) {
  try {
    await db.updateSetting(PRO_CHILD_KEYS_KEY, (map) => {
      if (!map || typeof map !== 'object' || !Object.hasOwn(map, childId)) return undefined;
      const rest = { ...map };
      delete rest[childId];
      return rest;
    });
  } catch { void journal('pro_child_key_forget_failed'); }
}

// Rend '' si la clé n'est pas dans ce téléphone ; une lecture ratée remonte en erreur, ce n'est pas « pas de clé ».
async function proChildKey(childId) {
  const map = await db.getSetting(PRO_CHILD_KEYS_KEY);
  return (map && typeof map === 'object' && map[childId]) || '';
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
// keySaved = false : la clé n'a pas pu être gardée ici, l'écran doit le dire tant que le lien est visible.
export async function createProChildAccount({ aliasLabel = '', patientCode = '' } = {}) {
  await proGuard();
  const code = patientCode ? String(patientCode).trim().toUpperCase() : newFollowupCode();
  if (!CODE_RE.test(code)) throw new Error('Code dossier invalide (attendu : KALI-XXXX).');
  const key = newPairingKey();
  const keyProblem = pairingKeyProblem(key);
  if (keyProblem) throw new Error(keyProblem);

  const roomHash = await roomHashForKey(key);
  const writeToken = await writeTokenForKey(key);
  // M-01 : l'envoi est construit par la fonction pure ; le surnom n'y entre jamais.
  const payload = proChildCreatePayload({ aliasLabel, patientCode: code, roomHash, writeToken });
  const rows = await rpc('kalimati_pro_child_create', payload);
  const child = normalizeProChildRow(Array.isArray(rows) ? rows[0] : rows);
  if (!child) throw new Error('Le serveur n’a pas renvoyé de dossier valide.');
  const keySaved = await saveChildKey(child.id, key);
  // M-02 : le surnom reste dans ce téléphone, attaché au vrai code renvoyé par le serveur.
  await saveLocalNickname(child.patientCode, aliasLabel);
  return { child, keySaved, pairingLink: pairingLink(key) };
}

// M-03 / M-04 : après lecture de la liste serveur, on affiche le surnom local (retrouvé par
// le code) et on copie UNE fois un éventuel ancien surnom serveur dans une fiche sans surnom.
// Une fiche absente est créée pour ne pas perdre ce surnom avant l'effacement côté serveur, et seulement pour cela.
export async function linkProChildrenLocally(children) {
  const list = Array.isArray(children) ? children : [];
  let records;
  try {
    records = await db.getAllFollowups();
  } catch {
    // A05-03 : une lecture ratée n'est pas « aucune fiche ». On n'écrit rien, sinon des fiches vides
    // remplaceraient les vraies. La liste s'affiche sans surnom, le prochain toucher les retrouvera.
    void journal('pro_followups_read_failed');
    return list.map((child) => ({ ...child, localLabel: '' }));
  }
  const byCode = new Map((Array.isArray(records) ? records : []).filter(Boolean).map((rec) => [rec.code, rec]));
  for (const child of list) {
    if (!child?.patientCode) continue;
    const existing = byCode.get(child.patientCode) || null;
    if (!existing && child.status === 'archived') continue; // A05-11 : un dossier archivé ne revient pas dans le cabinet
    const base = existing || {
      code: child.patientCode,
      label: '',
      labelIsPlaceholder: true,
      emoji: child.emoji,
      createdDay: localDayOf(child.createdAt) || null,
      updatedDay: null,
      snapshots: [],
    };
    const next = applyServerNickname(base, child.aliasLabel);
    if (!next || next === base) continue; // A05-11 : pas de surnom à copier, donc rien à écrire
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

// A05-10 : remet un dossier archivé dans la liste active. Demande le SQL du Lot AL (kalimati_pro_child_unarchive).
export async function unarchiveProChild(childId) {
  if (!childId) throw new Error('Dossier manquant.');
  try {
    await rpc('kalimati_pro_child_unarchive', { p_child_id: childId });
  } catch (err) {
    if (err?.code === 404) throw new Error('Remettre un dossier n’est pas encore possible : le serveur doit d’abord être mis à jour.', { cause: err });
    throw err;
  }
  return true;
}

// Révoque le lien d'appairage (A05-04). Trois temps, dans cet ordre :
//   1. le serveur détache le dossier (et, avec le SQL du Lot AL, ferme ce salon pour toujours) ;
//   2. la copie chiffrée du relais est effacée avec la clé gardée ici ;
//   3. la clé est oubliée, seulement si le reste a marché : sinon on pourrait recommencer sans elle.
// Rend { relayCleared } : vrai si la copie du serveur a été effacée avec la clé de ce téléphone.
export async function revokeProChildLink(childId) {
  if (!childId) throw new Error('Dossier manquant.');
  const key = await proChildKey(childId);
  await rpc('kalimati_pro_child_revoke', { p_child_id: childId });
  if (!key) return { relayCleared: false };
  try {
    await rpc('kalimati_relay_delete', { p_room_hash: await roomHashForKey(key), p_write_token: await writeTokenForKey(key) });
  } catch {
    void journal('pro_revoke_relay_delete_failed');
    throw new Error('Le dossier est détaché, mais la copie du serveur n’a pas pu être effacée. Touchez encore « Révoquer le lien ».');
  }
  await forgetChildKey(childId);
  return { relayCleared: true };
}

// Alimente le store IndexedDB « followups » du cabinet depuis Supabase, puis envoie les fiches que le serveur
// n'a pas, ou qui ont changé ici depuis le dernier envoi (par lots bornés, jamais une requête par fiche).
// 11.07 (réponse 67) : la première fois qu'un dossier de ce téléphone rencontre celui du serveur, s'ils ne se ressemblent pas, rien n'est
// réuni ni envoyé pour ce code : il est rendu dans `douteux`, et l'écran demande. `acceptes` : les codes où l'adulte a répondu « Oui ».
export async function syncProCabinetFollowups({ acceptes = [] } = {}) {
  await proGuard();
  const session = await getProSession();
  if (!session?.accessToken) throw new Error('Connectez-vous à l’Espace Pro Cloud.');

  const [children, rows] = await Promise.all([listProChildren(), rpc('kalimati_pro_followup_list', {})]);
  // Lu APRÈS le réseau : une fiche importée pendant l'attente n'est pas remplacée par une copie périmée.
  // Si la lecture échoue, la synchro s'arrête ici, avant toute écriture (A05-03).
  const localRecords = await db.getAllFollowups();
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
  const previous = await lastProSync();
  const today = dayKey();
  let imported = 0;
  const pushes = [];
  const briefPushes = [];
  const refused = new Set();
  const douteux = [];

  for (const child of children) {
    if (child.status === 'archived') continue;
    const existing = localByCode.get(child.patientCode) || null;
    const dejaReunis = !existing || Object.keys(existing.synced || {}).length > 0 || acceptes.includes(child.patientCode);
    const ecarts = dejaReunis ? [] : (serverCards.get(child.id) || []).map((card) => ecartEnfant(existing, card)).find((liste) => liste.length) || [];
    if (ecarts.length) { douteux.push({ code: child.patientCode, ecarts }); continue; }
    let record = existing || {
      code: child.patientCode,
      label: `Enfant ${nextChildNumber([...localByCode.values()])}`,
      labelIsPlaceholder: true,
      emoji: child.emoji,
      createdDay: localDayOf(child.createdAt) || null,
      updatedDay: null,
      snapshots: [],
    };
    const cards = serverCards.get(child.id) || [];
    const onServer = new Map();
    const synced = { ...(record.synced || {}) };
    for (const card of cards) {
      const signature = await cardSignature(card);
      const merged = await mergeServerCard(record, card, signature);
      record = merged.record;
      if (merged.imported) imported += 1;
      onServer.set(card.day, signature);
      if (merged.inSync) synced[card.day] = signature;
    }
    // M-04 : ancien surnom du serveur copié une seule fois, jamais par-dessus un surnom local.
    record = applyServerNickname(record, child.aliasLabel);
    if (!record.emoji) record = { ...record, emoji: child.emoji };
    const days = new Set(record.snapshots.map((card) => card.day));
    const kept = Object.fromEntries(Object.entries(synced).filter(([day]) => days.has(day)));
    if (JSON.stringify(kept) !== JSON.stringify(record.synced || {})) record = { ...record, synced: kept };
    if (record !== existing && (existing || cards.length || isLocalNickname(record))) {
      await db.putFollowup(record);
      localByCode.set(record.code, record); // A05-29 : le dossier suivant voit celui-ci, les numéros ne se répètent plus
    }

    for (const card of record.snapshots) {
      let snapshot;
      try { snapshot = snapshotOfCard(card); } catch { refused.add(child.patientCode); continue; }
      const signature = await cardSignature(snapshot);
      const there = onServer.get(card.day);
      const item = { code: child.patientCode, signature, item: { child_id: child.id, day: card.day, snapshot } };
      if (!there || !sameCard(there, signature)) pushes.push(item);
      // A05-02 : le serveur a la fiche mais pas son résumé (ancien refus). On le propose à nouveau, une fois par jour.
      else if (signature.split('.')[1] && !there.split('.')[1] && previous?.briefRefusedDay !== today) briefPushes.push(item);
    }
  }

  const sent = [];
  let pushed = 0;
  let briefRefusedDay = previous?.briefRefusedDay === today ? today : '';
  try {
    for (let start = 0; start < pushes.length; start += MAX_PUSH_BATCH) {
      const result = await pushAllCards(pushes.slice(start, start + MAX_PUSH_BATCH), {
        onBriefRefused: () => { briefRefusedDay = today; },
        onSent: (done) => { sent.push(...done); pushed += done.length; },
      });
      result.refused.forEach((entry) => refused.add(entry.code));
    }
    if (briefPushes.length && !briefRefusedDay) {
      try {
        await rpc('kalimati_pro_followup_put_many', { p_items: briefPushes.slice(0, MAX_PUSH_BATCH).map((entry) => entry.item) });
        sent.push(...briefPushes.slice(0, MAX_PUSH_BATCH));
        pushed += Math.min(briefPushes.length, MAX_PUSH_BATCH);
      } catch (err) {
        // Le serveur garde la fiche sans résumé : rien n'est perdu ici, on réessaiera demain.
        if (err?.code !== 400) throw err;
        briefRefusedDay = today;
      }
    }
  } finally {
    await rememberSent(sent);
  }

  const meta = {
    at: Date.now(), userId: session.userId || '', children: children.length, imported, pushed, invalid,
    refused: [...refused].sort(), ...(briefRefusedDay ? { briefRefusedDay } : {}),
    ...(douteux.length ? { douteux } : {}),
  };
  try { await db.setSetting(PRO_LAST_SYNC_KEY, meta); } catch { void journal('pro_last_sync_save_failed'); }
  return meta;
}

// Note, dossier par dossier, ce que le serveur a bien reçu. Relit chaque fiche juste avant d'écrire.
async function rememberSent(sent) {
  const byCode = new Map();
  for (const entry of sent) byCode.set(entry.code, [...(byCode.get(entry.code) || []), entry]);
  for (const [code, entries] of byCode) {
    try {
      const record = await db.getFollowup(code);
      if (!record) continue;
      const synced = { ...(record.synced || {}) };
      for (const entry of entries) synced[entry.item.day] = entry.signature;
      await db.putFollowup({ ...record, synced });
    } catch { void journal('pro_sync_mark_failed'); }
  }
}

// Dernière synchro réussie de ce téléphone : { at, imported, pushed, … } ou null. Lecture seule.
export async function lastProSync() {
  try {
    const meta = await db.getSetting(PRO_LAST_SYNC_KEY);
    return meta && typeof meta === 'object' ? meta : null;
  } catch {
    void journal('pro_last_sync_read_failed');
    return null;
  }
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
