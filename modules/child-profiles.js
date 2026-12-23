// child-profiles.js — Chaque enfant a sa propre mémoire (sa propre base IndexedDB) : cartes, photos, voix, essais, réglages,.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : voice-cache.js, storage.js.
// API exportée : cleanChildren, listChildren, activeChildId, chosenChildId, keepOpenChild, childrenFull, countFollowups, setActiveChild, addChild, renameChild, removeChild, recoverChildren, MAIN_ID, dbNameFor…
// État partagé : l'enfant ouvert dans cette fenêtre (figé par db.js au chargement).
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-children.mjs, tools/test-children-trial.mjs, tools/test-lot-al-a02.mjs.
// v10.36 (pépite « Profils multiples sans abonnement », Otsimo) : plusieurs enfants sur le même téléphone.
// Chaque enfant a sa propre mémoire (sa propre base IndexedDB) : cartes, photos, voix, essais, réglages,
// sauvegarde et synchro. Rien n'est mélangé. Le premier enfant garde la base d'origine (« kalimati »),
// donc les données déjà présentes ne bougent pas. Les autres : « kalimati-child-<id> ».
// La liste (prénom + petit dessin) reste dans ce téléphone ; aucun prénom n'est écrit dans le code.

import './storage.js';
import { voiceCachePrefix } from './voice-cache.js';
// Journal chargé à la demande : error-log.js importe db.js, qui importe ce module (cycle au chargement).
const journal = (detail) => import('./error-log.js')
  .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'modules/child-profiles.js', sev: 'warn' }))
  .catch(() => {});

export const MAIN_ID = 'main';
const ACTIVE_KEY = 'kalimati-active-child';
const LIST_KEY = 'kalimati-children';
const MAX_CHILDREN = 8;

const store = () => globalThis.KalimatiStorage;
const trial = () => Boolean(globalThis.KalimatiStorage && globalThis.KalimatiStorage.isTrial());
const CHILD_PREFIX = () => trial() ? 'essai-kalimati-child-' : 'kalimati-child-';
const VOICE_PREFIX = () => voiceCachePrefix();

export const dbNameFor = (id) =>
  (!id || id === MAIN_ID
    ? (trial() ? 'essai-kalimati' : 'kalimati')
    : `${CHILD_PREFIX()}${id}`);
export const isValidChildId = (id) => id === MAIN_ID || /^c[a-z0-9]{4,16}$/.test(String(id || ''));

export function cleanChildren(value) {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  const seen = new Set();
  for (const c of list) {
    if (!c || typeof c !== 'object' || !isValidChildId(c.id) || seen.has(c.id)) continue;
    seen.add(c.id);
    out.push({ id: c.id, name: String(c.name || '').trim().slice(0, 30), emoji: String(c.emoji || '🙂').slice(0, 8) });
  }
  if (!seen.has(MAIN_ID)) out.unshift({ id: MAIN_ID, name: '', emoji: '🙂' });
  return out.slice(0, MAX_CHILDREN);
}

export function listChildren() {
  const s = store();
  try { return cleanChildren(JSON.parse((s && s.getItem(LIST_KEY)) || '[]')); } catch { return cleanChildren([]); }
}
// Lot AL (A02-29) : setItem ne lève pas d'erreur, il rend false. Le résultat est rendu à l'écran : jamais un faux « enregistré ».
function saveChildren(list) {
  const s = store();
  const kept = Boolean(s && s.setItem(LIST_KEY, JSON.stringify(cleanChildren(list))));
  if (!kept) journal('children_list_save_failed');
  return kept;
}
export const childrenFull = () => listChildren().length >= MAX_CHILDREN;

// Lot AL (A02-27) : l'enfant ouvert ici reste le même jusqu'au rechargement, même si une autre fenêtre en ouvre un autre. Sans cela, la
// voix du parent partait chez l'autre enfant, et l'encadré annonçait ouvert un enfant dont les cartes n'étaient pas à l'écran.
let openedHere = '';
export const keepOpenChild = () => { openedHere = chosenChildId(); };
export const activeChildId = () => openedHere || chosenChildId();
// L'enfant choisi pour la prochaine ouverture.
export function chosenChildId() {
  const s = store();
  let id = MAIN_ID;
  try { id = (s && s.getItem(ACTIVE_KEY)) || MAIN_ID; } catch { id = MAIN_ID; }
  if (!isValidChildId(id)) return MAIN_ID;
  return listChildren().some((c) => c.id === id) ? id : MAIN_ID;
}
export const activeDbName = () => dbNameFor(activeChildId());

export function setActiveChild(id) {
  const s = store();
  if (!isValidChildId(id)) return false;
  try { return Boolean(s && s.setItem(ACTIVE_KEY, id)); } catch { return false; }
}

export function addChild(name, emoji = '🙂', now = Date.now()) {
  const id = `c${now.toString(36)}`;
  const list = listChildren();
  if (list.length >= MAX_CHILDREN) return null;
  return saveChildren([...list, { id, name, emoji }]) ? id : null;
}

export function renameChild(id, name, emoji) {
  return saveChildren(listChildren().map((c) => (c.id === id ? { ...c, name, emoji: emoji || c.emoji } : c)));
}

// Lot AL (A07-22) : combien de dossiers du cabinet dans la mémoire d'un enfant ? L'adulte le sait avant d'effacer. null = impossible à lire.
export function countFollowups(id) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 3000);
    const finish = (value, base = null) => { clearTimeout(timer); base?.close(); resolve(value); };
    try {
      const req = indexedDB.open(dbNameFor(id));
      // Enfant ajouté mais jamais ouvert : il n'a pas encore de base. Regarder ne doit pas en créer une vide.
      req.onupgradeneeded = () => { req.transaction.abort(); finish(0); };
      req.onerror = () => finish(null);
      req.onsuccess = () => {
        const base = req.result;
        if (!base.objectStoreNames.contains('followups')) { finish(0, base); return; }
        const count = base.transaction('followups', 'readonly').objectStore('followups').count();
        count.onsuccess = () => finish(count.result, base);
        count.onerror = () => finish(null, base);
      };
    } catch { finish(null); }
  });
}

// Efface une base. Une autre fenêtre peut la tenir ouverte : elle la ferme toute seule, on attend donc au plus 10 s.
function deleteChildDb(id) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 10000);
    const finish = (value) => { clearTimeout(timer); resolve(value); };
    try {
      const req = indexedDB.deleteDatabase(dbNameFor(id));
      req.onsuccess = () => finish(true);
      req.onerror = () => finish(false);
    } catch { finish(false); }
  });
}

// Effacer un enfant (jamais le premier, jamais celui qui est ouvert ici ou choisi dans une autre fenêtre) : sa base entière est supprimée.
// Lot AL (A02-28) : la base d'abord, puis ses voix et ses étoiles, et la liste en dernier. Si l'effacement rate, l'enfant reste dans la
// liste et l'adulte peut réessayer ; avant, il disparaissait de l'écran alors que ses données restaient dans le téléphone.
export async function removeChild(id) {
  if (!isValidChildId(id) || id === MAIN_ID || id === activeChildId() || id === chosenChildId()) return false;
  if (!await deleteChildDb(id)) { journal('child_delete_failed'); return false; }
  // v10.42 (Lot 4.3) : ses voix enregistrées (armoires « …:<enfant> ») partent avec lui.
  try {
    const names = globalThis.caches ? await caches.keys() : [];
    await Promise.all(names.filter((n) => n.startsWith(VOICE_PREFIX()) && n.endsWith(`:${id}`)).map((n) => caches.delete(n)));
  } catch { journal('caught_pas_d_armoire_a_voix'); }
  const s = store();
  for (const key of (s?.keysOf ? s.keysOf(`:${id}`) : [])) s.removeItem(key); // étoiles, autocollants, jardin
  return saveChildren(listChildren().filter((c) => c.id !== id));
}

// Si la liste a été effacée par le navigateur, on retrouve les bases des autres enfants.
export async function recoverChildren() {
  try {
    if (!globalThis.indexedDB || typeof indexedDB.databases !== 'function') return listChildren();
    const prefix = CHILD_PREFIX();
    const names = (await indexedDB.databases()).map((d) => d.name).filter((n) => n && n.startsWith(prefix));
    const list = listChildren();
    let changed = false;
    names.forEach((n) => {
      const id = n.slice(prefix.length);
      if (!isValidChildId(id) || list.some((c) => c.id === id)) return;
      if (list.length >= MAX_CHILDREN) { journal('children_recover_full'); return; }
      list.push({ id, name: `Enfant ${list.length + 1}`, emoji: '🙂' }); // Lot AL (A02-45) : 2, 3, 4… sans trou
      changed = true;
    });
    if (changed) saveChildren(list);
    return listChildren();
  } catch { return listChildren(); }
}

// Mémoire des étoiles (localStorage) : une clé par enfant, la clé d'origine pour le premier.
export const perChildKey = (key) => (activeChildId() === MAIN_ID ? key : `${key}:${activeChildId()}`);
