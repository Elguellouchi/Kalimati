// Fichier : modules/focus-goals.js
// Rôle : Lot X — objectifs de la période et fiches conseils épinglées (réglages bornés et fusionnés par id).
// Version : v10.93 (Lot X, L X-12 à L X-15).
// Dépendances : goals.js (liste des objectifs ABLLS-R), tips-cards.js, util.js (dates).
// API exportée : FOCUS_KEY, PINNED_KEY, FOCUS_FREQ, FOCUS_PLACE, MAX_FOCUS, MAX_PINNED, isKnownGoalId,
//   setFocus, removeFocus, normalizeFocus, activeFocus, pinTip, unpinTip, normalizePinned,
//   activePinned, mergeById.
// État partagé : aucun. Réglages IndexedDB « focusGoals » et « pinnedTips ».
// Journal erreurs : aucun.
// Tests : tools/test-lot-x.mjs, tools/test-lot-al-a21.mjs.

import { GOALS } from './goals.js';
import { TIP_IDS } from './tips-cards.js';
import { addDays } from './util.js';

export const FOCUS_KEY = 'focusGoals';
export const PINNED_KEY = 'pinnedTips';
export const FOCUS_FREQ = ['1_jour', '3_jour', 'chaque_repas', '3_semaine', 'chaque_seance'];
export const FOCUS_PLACE = ['maison', 'ecole', 'cabinet', 'partout'];
export const MAX_FOCUS = 3;
export const MAX_PINNED = 3;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const goalIds = new Set(GOALS.map((goal) => goal.id));
const tipIds = new Set(TIP_IDS);
export const isKnownGoalId = (id) => goalIds.has(id);
const validDay = (value) => typeof value === 'string' && DAY_RE.test(value) && addDays(value, 0) === value; // 31 février refusé partout (A18-43)
const stampOf = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
};
// Lot AL : le dernier geste de l'adulte gagne toujours, même si l'autre téléphone a une heure en avance (A04-19).
const after = (previous, ts) => Math.max(stampOf(ts), previous ? stampOf(previous.updatedAt) + 1 : 0);
const itemKey = (item) => (item && typeof item === 'object' ? (item.id || item.goalId || item.tipId) : null);

function cleanFocusItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const goalId = typeof raw.goalId === 'string' ? raw.goalId : '';
  if (!goalIds.has(goalId)) return null;
  const updatedAt = stampOf(raw.updatedAt ?? raw.ts);
  if (raw.deleted === true) return { goalId, deleted: true, updatedAt };
  if (!FOCUS_FREQ.includes(raw.freq) || !FOCUS_PLACE.includes(raw.place)) return null;
  return {
    goalId,
    freq: raw.freq,
    place: raw.place,
    since: validDay(raw.since) ? raw.since : null,
    updatedAt,
  };
}

// Lot AL (A21-30, A04-18) : s'il y a plus de `max` choix actifs (deux téléphones), les plus RÉCENTS restent : celui que l'adulte vient
// de choisir n'est plus jeté. Toutes les traces de retrait restent : la liste est bornée par le nombre d'objectifs et de fiches.
function keepRecent(items, max) {
  const list = items.slice().sort((a, b) => a.updatedAt - b.updatedAt);
  const active = list.filter((item) => !item.deleted).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, max);
  return list.filter((item) => item.deleted || active.includes(item));
}

export function normalizeFocus(raw) {
  if (!Array.isArray(raw)) return [];
  const byId = new Map();
  for (const item of raw) {
    const clean = cleanFocusItem(item);
    if (!clean) continue;
    const previous = byId.get(clean.goalId);
    if (!previous || clean.updatedAt > previous.updatedAt) byId.set(clean.goalId, clean);
  }
  return keepRecent([...byId.values()], MAX_FOCUS);
}

export const activeFocus = (raw) => normalizeFocus(raw).filter((item) => !item.deleted);

// Refuse un 4e objectif actif et tout objectif absent de goals.js : la liste est rendue inchangée.
export function setFocus(list, item, { ts } = {}) {
  const base = normalizeFocus(list);
  if (!item || typeof item !== 'object') return base;
  const goalId = typeof item.goalId === 'string' ? item.goalId : '';
  if (!goalIds.has(goalId) || !FOCUS_FREQ.includes(item.freq) || !FOCUS_PLACE.includes(item.place)) return base;
  if (item.deleted === true) return base;
  const previous = base.find((entry) => entry.goalId === goalId);
  const existing = previous && !previous.deleted ? previous : null;
  if (!existing && base.filter((entry) => !entry.deleted).length >= MAX_FOCUS) return base;
  const clean = {
    goalId,
    freq: item.freq,
    place: item.place,
    since: existing?.since || (validDay(item.since) ? item.since : null), // changer la fréquence garde la date de début (A21-29)
    updatedAt: after(previous, ts ?? item.updatedAt),
  };
  return normalizeFocus([...base.filter((entry) => entry.goalId !== goalId), clean]);
}

export function removeFocus(list, goalId, { ts = 0 } = {}) {
  const base = normalizeFocus(list);
  const existing = base.find((entry) => entry.goalId === goalId && !entry.deleted);
  if (!existing) return base;
  return normalizeFocus([...base.filter((entry) => entry.goalId !== goalId), { goalId, deleted: true, updatedAt: after(existing, ts) }]);
}

function cleanPinnedItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const tipId = typeof raw.tipId === 'string' ? raw.tipId : '';
  if (!/^[a-z][a-z0-9_-]{0,39}$/.test(tipId) || !tipIds.has(tipId)) return null;
  const updatedAt = stampOf(raw.updatedAt ?? raw.ts);
  if (raw.deleted === true) return { tipId, deleted: true, updatedAt };
  return { tipId, since: validDay(raw.since) ? raw.since : null, updatedAt };
}

export function normalizePinned(raw) {
  if (!Array.isArray(raw)) return [];
  const byId = new Map();
  for (const item of raw) {
    const clean = cleanPinnedItem(item);
    if (!clean) continue;
    const previous = byId.get(clean.tipId);
    if (!previous || clean.updatedAt > previous.updatedAt) byId.set(clean.tipId, clean);
  }
  return keepRecent([...byId.values()], MAX_PINNED);
}

export const activePinned = (raw) => normalizePinned(raw).filter((item) => !item.deleted);

export function pinTip(list, tipId, { ts = 0 } = {}) {
  const base = normalizePinned(list);
  if (typeof tipId !== 'string' || !/^[a-z][a-z0-9_-]{0,39}$/.test(tipId) || !tipIds.has(tipId)) return base;
  if (base.some((item) => item.tipId === tipId && !item.deleted)) return base;
  if (base.filter((item) => !item.deleted).length >= MAX_PINNED) return base;
  const clean = { tipId, since: null, updatedAt: after(base.find((item) => item.tipId === tipId), ts) };
  return normalizePinned([...base.filter((item) => item.tipId !== tipId), clean]);
}

export function unpinTip(list, tipId, { ts = 0 } = {}) {
  const base = normalizePinned(list);
  const existing = base.find((item) => item.tipId === tipId && !item.deleted);
  if (!existing) return base;
  return normalizePinned([...base.filter((item) => item.tipId !== tipId), { tipId, deleted: true, updatedAt: after(existing, ts) }]);
}

// Fusion générique par id (id, goalId ou tipId) : la version au plus grand updatedAt gagne. Rien n'est coupé ici (A21-11) :
// celui qui l'appelle passe ensuite par normalizeFocus ou normalizePinned.
export function mergeById(local, remote) {
  const byId = new Map();
  const take = (list) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const key = itemKey(item);
      if (typeof key !== 'string' || !key) continue;
      const previous = byId.get(key);
      const updatedAt = stampOf(item.updatedAt ?? item.ts);
      if (!previous || updatedAt > stampOf(previous.updatedAt ?? previous.ts)) {
        byId.set(key, { ...item });
      }
    }
  };
  take(local);
  take(remote);
  return [...byId.values()];
}
