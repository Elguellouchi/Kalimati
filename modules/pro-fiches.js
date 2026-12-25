// pro-fiches.js — fiches de suivi échangées entre le téléphone du praticien et le serveur (logique pure).
// Lot AL : sorti de pro-backend.js, qui dépassait 800 lignes et réexporte tout ce fichier.
// Rôle : copie blanche d'une fiche, empreinte pour savoir si elle a changé, fusion d'une fiche reçue sans perdre
//        une version plus récente du téléphone.
// Dépendances : followup-schema.js. Aucun réseau, aucun écran, aucun stockage.
// API exportée : MAX_SNAPSHOTS, sha256Hex, cleanSnapshot, snapshotOfCard, mergeSnapshotIntoRecord, cardSignature,
//   sameCard, mergeServerCard.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-pro-backend.mjs, tools/test-lot-al-a05.mjs.
import { completerDetails, normalizeFollowup } from './followup-schema.js';

export const MAX_SNAPSHOTS = 12;
const SNAPSHOT_ALLOWED = new Set([
  'kind', 'v', 'code', 'day', 'ageBand', 'autonomy', 'totals', 'goals', 'days',
  'intervenants', 'environments', 'prompts', 'routines', 'abc', 'ortho', 'atec',
  'brief', // Lot X (L X-14) : résumé 60 secondes facultatif ; le serveur peut le refuser.
]);

export const sha256Hex = async (text) => {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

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
  const complete = completerDetails(card, snapshots.find((snap) => snap && snap.day === card.day)); // Lot AM
  const nextSnapshots = [...kept, complete].sort((a, b) => String(a.day).localeCompare(String(b.day))).slice(-MAX_SNAPSHOTS);
  const updatedDay = [base.updatedDay, card.day].filter(Boolean).sort().pop() || card.day;
  return { ...base, snapshots: nextSnapshots, updatedDay };
}

// Empreinte d'une fiche : « fiche.résumé » (résumé vide si absent). Les clés sont triées, car le serveur les range
// autrement. Sert à savoir si une fiche a changé, ici ou là-bas, sans garder une deuxième copie (Lot AL, A05-01).
const sortedJson = (value) => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]])) : v));
export async function cardSignature(card) {
  const { brief, ...rest } = snapshotOfCard(card);
  const base = (await sha256Hex(sortedJson(rest))).slice(0, 16);
  return `${base}.${brief ? (await sha256Hex(sortedJson(brief))).slice(0, 16) : ''}`;
}

// Même fiche ? Un résumé absent d'un côté ne compte pas comme une différence.
export function sameCard(a, b) {
  const [baseA, briefA] = String(a || '').split('.');
  const [baseB, briefB] = String(b || '').split('.');
  return Boolean(baseA) && baseA === baseB && (!briefA || !briefB || briefA === briefB);
}

// Le serveur et le téléphone ont chacun une fiche du même jour : laquelle garder ?
// record.synced[jour] = empreinte de la dernière version connue des deux côtés.
// - une seule a changé depuis : c'est elle ;
// - impossible à dire : celle qui compte le plus d'essais (le total ne fait que monter), sinon celle du téléphone.
function serverCardWins(local, card, { localSig, serverSig, knownSig }) {
  if (knownSig && sameCard(knownSig, serverSig)) return false;
  if (knownSig && sameCard(knownSig, localSig)) return true;
  return (Number(card.totals?.trials) || 0) > (Number(local.totals?.trials) || 0);
}

// Range une fiche du serveur dans le dossier local, sans jamais perdre une fiche plus récente du téléphone (A05-01)
// ni un résumé que le serveur n'a pas (A05-02). Rend { record, imported, inSync } ; record est le même objet si rien
// n'a changé. inSync = le serveur et le téléphone ont maintenant la même fiche ce jour-là.
export async function mergeServerCard(record, card, serverSig = null) {
  const signature = serverSig || await cardSignature(card);
  const local = (record.snapshots || []).find((snap) => snap && snap.day === card.day) || null;
  let localSig = '';
  if (local) { try { localSig = await cardSignature(local); } catch { localSig = ''; } }
  const lacksBrief = Boolean(local?.brief) && !card.brief;
  if (localSig) {
    if (sameCard(localSig, signature)) {
      if (!card.brief || local.brief) return { record, imported: false, inSync: true };
    } else if (!serverCardWins(local, card, { localSig, serverSig: signature, knownSig: record.synced?.[card.day] })) {
      // 11.11 : la fiche du téléphone gagne, mais elle reprend le détail de l'autre métier que seul le serveur avait. Elle lui sera renvoyée complète.
      const complete = completerDetails(local, card);
      return { record: complete === local ? record : { ...record, snapshots: record.snapshots.map((snap) => (snap === local ? complete : snap)) }, imported: false, inSync: false };
    }
  }
  const next = mergeSnapshotIntoRecord(record, lacksBrief ? { ...card, brief: local.brief } : card);
  // Au-delà de 12 fiches, une fiche trop ancienne du serveur n'entre pas : rien n'a changé.
  if (!next.snapshots.some((snap) => snap.day === card.day)) return { record, imported: false, inSync: false };
  return { record: next, imported: true, inSync: true };
}
