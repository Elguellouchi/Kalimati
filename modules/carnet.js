// Fichier : modules/carnet.js
// Rôle : Lot X — logique pure du carnet du jour (notes à 2 touches et repères datés).
// Version : v10.93 (Lot X, L X-01 à L X-04).
// Dépendances : util.js (dates ; module pur, testable dans Node).
// API exportée : CARNET_KEY, CARNET_JETONS_MAX, CARNET_TAGS, CARNET_MARKS, isCarnetTag, isCarnetMark, addEntry,
//   noteEntry, removeEntry, normalizeCarnet, mergeCarnet, marksOf, tagCountsOf.
// État partagé : aucun. Les données vivent dans le réglage IndexedDB « carnetJour ».
// Journal erreurs : aucun (fonctions pures, retournent une liste vide en cas de souci).
// Tests : tools/test-lot-x.mjs, tools/test-lot-al-a21.mjs.
import { addDays } from './util.js';

export const CARNET_KEY = 'carnetJour';
// Lot AL (A21-11) : une note de la famille n'est jamais jetée. Seules les traces de suppression sont bornées (les plus récentes restent).
export const CARNET_JETONS_MAX = 2000;
export const CARNET_TAGS = ['sommeil_bien', 'sommeil_dur', 'moment_difficile', 'nouveau_mot', 'echange', 'ecole', 'repas', 'sante'];
export const CARNET_MARKS = ['repere_sante', 'repere_ecole', 'repere_maison', 'repere_vacances', 'repere_autre'];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALL_TAGS = new Set([...CARNET_TAGS, ...CARNET_MARKS]);
const MARKS = new Set(CARNET_MARKS);
const NOTE_MAX = 140;
const WHO_RE = /^[a-z][a-z0-9_-]{0,19}$/;
const ID_RE = /^[a-zA-Z0-9._:-]{1,80}$/;

export const isCarnetTag = (tag) => ALL_TAGS.has(tag);
export const isCarnetMark = (tag) => MARKS.has(tag);

// Le 31 février est refusé partout, sur Android comme sur iPhone (A18-43).
const validDay = (value) => typeof value === 'string' && DAY_RE.test(value) && addDays(value, 0) === value;
const safeId = (value) => (typeof value === 'string' && ID_RE.test(value) ? value : null);
const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
};
const cleanWho = (value) => (typeof value === 'string' && WHO_RE.test(value) ? value : 'parents');

function cleanNote(value) {
  if (typeof value !== 'string') return undefined;
  // Les caractères de contrôle sont retirés, la note est coupée à 140 caractères.
  const text = value.replace(/\p{Cc}/gu, ' ').trim().slice(0, NOTE_MAX);
  return text || undefined;
}

function normalizeOne(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = safeId(raw.id);
  if (!id) return null;
  const updatedAt = num(raw.updatedAt ?? raw.ts);
  if (raw.deleted === true) return { id, deleted: true, updatedAt };
  if (!ALL_TAGS.has(raw.tag) || !validDay(raw.day)) return null;
  const out = {
    id,
    day: raw.day,
    ts: num(raw.ts ?? raw.updatedAt),
    tag: raw.tag,
    who: cleanWho(raw.who),
    updatedAt,
  };
  const note = cleanNote(raw.note);
  if (note) out.note = note;
  return out;
}

const sortEntries = (list) => list.slice().sort((a, b) => {
  const dayA = a.day || '';
  const dayB = b.day || '';
  if (dayA !== dayB) return dayA < dayB ? -1 : 1;
  const tsA = Number(a.ts || a.updatedAt || 0);
  const tsB = Number(b.ts || b.updatedAt || 0);
  if (tsA !== tsB) return tsA - tsB;
  return String(a.id).localeCompare(String(b.id));
});

// Toutes les notes, et les traces de suppression les plus récentes (A21-11).
function keepAll(entries) {
  const gone = entries.filter((entry) => entry.deleted).sort((a, b) => a.updatedAt - b.updatedAt).slice(-CARNET_JETONS_MAX);
  return sortEntries([...gone, ...entries.filter((entry) => !entry.deleted)]);
}

// Accepte n'importe quelle valeur : reconstruit les entrées connues, jette le reste.
export function normalizeCarnet(raw) {
  if (!Array.isArray(raw)) return [];
  const byId = new Map();
  for (const item of raw) {
    const entry = normalizeOne(item);
    if (!entry) continue;
    const previous = byId.get(entry.id);
    if (!previous || (Number(entry.updatedAt) || 0) > (Number(previous.updatedAt) || 0)) byId.set(entry.id, entry);
  }
  return keepAll([...byId.values()]);
}

// Lot AL : le dernier geste de l'adulte gagne toujours, même si l'autre téléphone a une heure en avance (A04-19).
const after = (previous, stamp) => Math.max(stamp, (Number(previous?.updatedAt) || 0) + (previous ? 1 : 0));

// Ajoute une note ou un repère si le tag est connu. Refuse tout tag inconnu.
export function addEntry(list, entry, { day, ts } = {}) {
  const base = normalizeCarnet(list);
  if (!entry || typeof entry !== 'object' || !ALL_TAGS.has(entry.tag)) return base;
  const entryDay = validDay(day) ? day : entry.day;
  if (!validDay(entryDay)) return base;
  const stamp = num(ts ?? entry.ts ?? entry.updatedAt);
  const id = safeId(entry.id) || `c-${entryDay}-${stamp}-${entry.tag}`.slice(0, 80);
  const clean = normalizeOne({
    ...entry,
    id,
    day: entryDay,
    ts: stamp,
    updatedAt: after(base.find((item) => item.id === id), stamp),
  });
  if (!clean) return base;
  return normalizeCarnet([...base.filter((item) => item.id !== id), clean]);
}

// Change seulement le mot d'une note : son jour, son heure et la personne qui l'a écrite restent (A21-02).
// Rend null si la note n'existe plus (retirée ici ou sur l'autre téléphone) : l'écran doit alors le dire.
export function noteEntry(list, id, note, { ts } = {}) {
  const base = normalizeCarnet(list);
  const target = base.find((item) => item.id === id && !item.deleted);
  if (!target) return null;
  const { note: before, ...rest } = target;
  const text = cleanNote(note);
  if (text === before) return base;
  return base.map((item) => (item === target ? { ...rest, updatedAt: after(target, num(ts)), ...(text ? { note: text } : {}) } : item));
}

// Suppression douce : l'entrée devient un jeton { id, deleted: true, updatedAt } pour la fusion.
export function removeEntry(list, id, { ts } = {}) {
  const base = normalizeCarnet(list);
  const targetId = safeId(id);
  if (!targetId) return base;
  const target = base.find((item) => item.id === targetId);
  if (!target) return base;
  return normalizeCarnet(base.map((item) => (item === target ? { id: targetId, deleted: true, updatedAt: after(target, num(ts)) } : item)));
}

// Union par id ; la version au plus grand updatedAt gagne (une suppression douce récente reste gagnante).
export function mergeCarnet(local, remote) {
  const byId = new Map();
  for (const source of [normalizeCarnet(local), normalizeCarnet(remote)]) {
    for (const entry of source) {
      const previous = byId.get(entry.id);
      if (!previous || (Number(entry.updatedAt) || 0) > (Number(previous.updatedAt) || 0)) byId.set(entry.id, entry);
    }
  }
  return keepAll([...byId.values()]);
}

// Repères seuls, triés par jour. Ne renvoie jamais le texte libre ni « qui a noté ».
export function marksOf(list, { from = null, to = null } = {}) {
  return normalizeCarnet(list)
    .filter((entry) => !entry.deleted && MARKS.has(entry.tag))
    .filter((entry) => (!from || entry.day >= from) && (!to || entry.day <= to))
    .sort((a, b) => (a.day === b.day ? (Number(a.ts) || 0) - (Number(b.ts) || 0) : (a.day < b.day ? -1 : 1)))
    .map((entry) => ({ day: entry.day, kind: entry.tag }));
}

// Comptes par tag sur une période. Aucun texte, aucun auteur : seulement des nombres.
export function tagCountsOf(list, { from = null, to = null } = {}) {
  const counts = {};
  for (const tag of CARNET_TAGS) counts[tag] = 0;
  for (const entry of normalizeCarnet(list)) {
    if (entry.deleted || !CARNET_TAGS.includes(entry.tag)) continue;
    if (from && entry.day < from) continue;
    if (to && entry.day > to) continue;
    counts[entry.tag] += 1;
  }
  return counts;
}
