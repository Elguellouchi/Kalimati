// voice-preload.js — Lot 1 / Tâche 3 (L1-06) : pré-chargement silencieux des voix de la page visible.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Lot K bis (KB2) : pré-chargement au repos des premières cartes de chaque catégorie, et
// pré-chargement immédiat d'une catégorie dès que le doigt touche son onglet.
// Dépendances : net-fetch.js, voice-ready.js.
// API exportée : preloadVisibleVoices, preloadCategoryVoices, preloadGridIdle, VOICE_PRELOAD_MAX,
// IDLE_CATEGORY_MAX, IDLE_TOTAL_MAX.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-voice-preload.mjs, tools/e2e/son-delai.spec.mjs.
// Objectif clinique : quand l'enfant touche une carte, le son est déjà dans le téléphone.
// Rien n'est bloquant, rien n'est envoyé sur internet : on relit seulement ce que le
// Service Worker garde hors ligne (cache: 'force-cache').

import { fetchWithTimeout } from './net-fetch.js';
import { primeVoice } from './voice-ready.js';

export const VOICE_PRELOAD_MAX = 40;
// Lot K bis (KB2) : au repos, on prépare les mp3 du premier écran de chaque catégorie.
// Douze cartes par catégorie et cent vingt fichiers au total : la mémoire reste bornée.
export const IDLE_CATEGORY_MAX = 12;
export const IDLE_TOTAL_MAX = 120;
// KB2, mesuré sur WebKit 390×664 : ouvrir un lecteur prend environ 0,9 s. On garde donc
// ouverts les cinq premiers lecteurs de l'écran visible (la première rangée que l'enfant
// regarde) et on ne descend pas en dessous : sans eux, chaque toucher attendait le décodeur.
const VISIBLE_PRIME_MAX = 5;
// KB2 : au repos, on ouvre les cinq premiers lecteurs de chaque catégorie (la première
// rangée, celle que l'enfant touche en premier). Cinq par catégorie laissent le temps aux
// catégories suivantes d'être prêtes ; les mp3 plus loin restent gardés hors ligne.
const IDLE_PRIME_MAX = 5;
// KB2 : la catégorie voisine de celle qui est affichée reçoit deux rangées de lecteurs.
// C'est l'onglet que l'enfant touche le plus souvent ensuite ; mesuré sur WebKit, sans
// la deuxième rangée, les cartes 6 à 10 attendaient le décodeur (plus d'une seconde).
export const NEXT_IDLE_PRIME_MAX = 10;
// KB2 : nombre de mp3 gardés hors ligne par catégorie (premier écran) et au total.
const IDLE_FETCH_PER_CATEGORY = 12;
const PRELOAD_MEMORY_MAX = 200;
const preloaded = new Set();

// Une carte peut porter une voix enregistrée (Blob, déjà dans le téléphone : rien à charger)
// ou le fichier mp3 livré avec l'appli. Seules les adresses réseau sont pré-chargées.
function voiceUrlOf(card, lang, getDefaultUrl) {
  if (!card) return null;
  const audios = card.audios && typeof card.audios === 'object' ? card.audios : null;
  const perLang = audios ? audios[lang] : null;
  const legacy = lang === 'dr' ? card.audioDr : card.audioFr;
  const direct = typeof perLang === 'string' && perLang
    ? perLang
    : (typeof legacy === 'string' && legacy ? legacy : null);
  const url = direct || (typeof getDefaultUrl === 'function' ? getDefaultUrl(card, lang) : null);
  if (typeof url !== 'string' || !url) return null;
  return /^(blob|data|javascript):/i.test(url) ? null : url;
}

// Adresses des premières cartes d'une liste, sans doublon.
function collectUrls(cards, lang, getDefaultUrl, max) {
  const urls = [];
  const list = Array.isArray(cards) ? cards.slice(0, max) : [];
  for (const card of list) {
    const url = voiceUrlOf(card, lang, getDefaultUrl);
    if (url) urls.push(url);
  }
  return [...new Set(urls)];
}

function schedule(fn) {
  if (typeof window !== 'undefined' && typeof requestIdleCallback === 'function') {
    requestIdleCallback(() => fn(), { timeout: 1000 });
    return;
  }
  setTimeout(fn, 0);
}

// L'appareil demande une économie de données : on ne précharge rien en plus.
function dataSaver() {
  return typeof navigator !== 'undefined'
    && Boolean(navigator.connection && navigator.connection.saveData);
}

// Lot K (K4) : file de préparation des lecteurs. Deux lecteurs à la fois : assez pour
// avancer, assez peu pour ne pas retarder le son touché (avec six, WebKit faisait attendre
// le premier toucher jusqu'à 4 s).
const READY_SLOTS = 2;
const readyQueue = [];
const readySeen = new Set();
const activeLoads = new Map(); // adresse -> libération d'une place encore en chargement
let readyActive = 0;

function pumpReady() {
  while (readyActive < READY_SLOTS && readyQueue.length) {
    const { url } = readyQueue.shift();
    let audio = null;
    try { audio = primeVoice(url); } catch { audio = null; }
    if (!audio) continue;
    readyActive += 1;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      clearTimeout(timer);
      audio.removeEventListener('loadeddata', release);
      audio.removeEventListener('error', release);
      activeLoads.delete(url);
      readyActive -= 1;
      pumpReady();
    };
    const timer = setTimeout(release, 5000);
    activeLoads.set(url, release);
    audio.addEventListener('loadeddata', release);
    audio.addEventListener('error', release);
    if (audio.readyState >= 2) release();
  }
}

// Met des adresses en file une seule fois. `front` place les lecteurs de la page visible
// devant les lots de repos ; `idle` marque les lots de repos, que les rendus suivants
// conservent. Un onglet touché remonte aussi ses adresses déjà en attente : sans cela, ses
// cartes attendaient derrière les cent lecteurs du repos et le premier toucher restait lent.
function queueVoices(urls, { idle = false, front = false } = {}) {
  const items = [];
  for (const url of urls) {
    if (readySeen.has(url)) {
      if (!front) continue;
      const at = readyQueue.findIndex((item) => item.url === url);
      if (at < 0) continue; // déjà en chargement : on ne peut pas la déplacer
      const [item] = readyQueue.splice(at, 1);
      items.push({ ...item, idle });
      continue;
    }
    readySeen.add(url);
    items.push({ url, idle });
  }
  if (!items.length) return;
  if (front) readyQueue.splice(0, 0, ...items);
  else readyQueue.push(...items);
  pumpReady();
}

// Marque les adresses comme programmées et rend seulement les nouvelles.
function remember(urls) {
  if (preloaded.size > PRELOAD_MEMORY_MAX) preloaded.clear();
  const fresh = [];
  for (const url of urls) {
    if (preloaded.has(url)) continue;
    preloaded.add(url);
    fresh.push(url);
  }
  return fresh;
}

// Prépare une liste : `primeMax` lecteurs au plus (la file en ouvre deux à la fois), le
// reste seulement gardé hors ligne (`fetchUrls`). `idle` marque les lots du repos, qui ne
// passent jamais devant un toucher.
// Au repos, on garde d'abord les mp3 hors ligne, puis on ouvre les lecteurs depuis la copie
// du téléphone : sur un réseau ralenti, ouvrir les lecteurs avant les fichiers les faisait
// attendre le réseau (mesuré : une seconde par carte) et retardait toute la campagne.
function warm(urls, { primeMax = Infinity, fetchUrls = [], idle = false } = {}) {
  if (!urls.length) return;
  const primed = primeMax > 0 ? urls.slice(0, primeMax) : [];
  const generation = idleGeneration;
  let primedOnce = false;
  // Les lecteurs de la page visible passent devant les lots de repos en attente.
  // En cas d'échec, on oublie la déduplication : le prochain rendu réessaiera.
  const primeNow = () => {
    if (primedOnce) return;
    if (idle && generation !== idleGeneration) return;
    primedOnce = true;
    try { queueVoices(primed.slice(0, READY_SLOTS), { idle, front: !idle }); } catch { readySeen.clear(); }
    schedule(() => {
      // La campagne de repos a été arrêtée par un geste : on ne relance rien.
      if (idle && generation !== idleGeneration) return;
      try { queueVoices(primed, { idle, front: !idle }); } catch { readySeen.clear(); }
    });
  };
  // La page visible ouvre tout de suite ses deux premiers lecteurs, sans attendre la frame.
  if (!idle) primeNow();
  // Asynchrone : le rendu de la grille ne l'attend jamais.
  schedule(() => {
    if (idle && generation !== idleGeneration) return;
    const jobs = [];
    fetchUrls.forEach((url) => {
      try {
        if (typeof fetch !== 'function') { preloaded.delete(url); return; }
        jobs.push(fetchWithTimeout(url, { cache: 'force-cache' }, 20000)
          .then((response) => { if (!response || response.ok === false) preloaded.delete(url); })
          .catch(() => { preloaded.delete(url); }));
      } catch {
        preloaded.delete(url);
      }
    });
    if (!idle || !jobs.length) { primeNow(); return; }
    // Filet de sécurité : même si un fichier est très lent, les lecteurs finissent par
    // s'ouvrir (depuis ce qui est déjà gardé) plutôt que d'attendre indéfiniment.
    setTimeout(primeNow, 2500);
    Promise.allSettled(jobs).then(primeNow);
  });
}

// Lot K bis (KB2) : un geste de l'enfant ou de l'adulte arrête la campagne de repos.
// On retire les lots de repos encore en attente (les deux lecteurs déjà en cours finissent),
// et on rend leurs adresses de nouveau programmables pour la campagne suivante.
let idleGeneration = 0;
export function cancelIdlePreload() {
  idleGeneration += 1;
  idleToken += 1;
  for (let i = readyQueue.length - 1; i >= 0; i -= 1) {
    if (!readyQueue[i].idle) continue;
    readySeen.delete(readyQueue[i].url);
    readyQueue.splice(i, 1);
  }
}

// cards : cartes visibles de la page (40 au plus) ; lang : langue affichée.
// getDefaultUrl : facultatif, retrouve le mp3 livré pour une carte (defaultVoiceUrl de speech.js).
// Renvoie le nombre d'adresses programmées (utile aux tests).
export function preloadVisibleVoices(cards, lang, { getDefaultUrl = null } = {}) {
  const urls = collectUrls(cards, lang, getDefaultUrl, VOICE_PRELOAD_MAX);
  const fresh = remember(urls);
  // On ouvre les cinq premiers lecteurs de l'écran visible ; les quarante mp3 restent
  // seulement gardés hors ligne. Ouvrir quarante lecteurs repoussait la première carte.
  warm(urls.slice(0, IDLE_FETCH_PER_CATEGORY), {
    primeMax: VISIBLE_PRIME_MAX,
    fetchUrls: fresh,
  });
  return fresh.length;
}

// Lot K bis (KB2) : dès le pointerdown sur un onglet, les dix premières voix de la
// catégorie sont préparées et son premier écran gardé hors ligne, avant même son affichage.
export function preloadCategoryVoices(cards, lang, { getDefaultUrl = null } = {}) {
  if (dataSaver()) return 0;
  const urls = collectUrls(cards, lang, getDefaultUrl, IDLE_CATEGORY_MAX);
  const fresh = remember(urls);
  // Deux lecteurs à la fois : les chargements restants n'accaparent pas la file.
  // Deux rangées (dix lecteurs) pour l'onglet touché : sans elles, les cartes 6 à 10
  // attendent le décodeur sur WebKit. Les autres fichiers sont seulement gardés hors ligne.
  warm(urls, { primeMax: NEXT_IDLE_PRIME_MAX, fetchUrls: fresh });
  return fresh.length;
}

// Lot K bis (KB2) : au repos, on prépare le premier écran de chaque catégorie, une catégorie
// après l'autre. L'arrêt est immédiat si la page passe en arrière-plan.
// Un petit silence entre deux catégories évite de lancer toutes les catégories sur la même
// frame ; les lots attendent ensuite leur tour dans la file des deux places.
// `primeMaxFor` : nombre de lecteurs ouverts par catégorie (nombre fixe ou fonction de l'id).
// La catégorie voisine, que l'enfant touche le plus souvent ensuite, peut recevoir une
// deuxième rangée ; les autres gardent une seule rangée pour ne pas retarder tout le monde.
const IDLE_STEP_MS = 80;
let idleToken = 0;
export function preloadGridIdle(categoryIds, cardsFor, lang, { getDefaultUrl = null, primeMaxFor = null } = {}) {
  if (dataSaver()) return 0;
  const token = ++idleToken;
  const batches = [];
  let total = 0;
  const primeFor = (id) => {
    const value = typeof primeMaxFor === 'function' ? primeMaxFor(id) : primeMaxFor;
    return typeof value === 'number' && value >= 0 ? value : IDLE_PRIME_MAX;
  };
  for (const id of Array.isArray(categoryIds) ? categoryIds : []) {
    if (total >= IDLE_TOTAL_MAX) break;
    const cards = typeof cardsFor === 'function' ? cardsFor(id) : null;
    const urls = collectUrls(cards, lang, getDefaultUrl, IDLE_CATEGORY_MAX)
      .filter((url) => !preloaded.has(url));
    if (!urls.length) continue;
    const room = Math.min(urls.length, IDLE_TOTAL_MAX - total);
    batches.push({ urls: urls.slice(0, room), primeMax: primeFor(id) });
    total += room;
  }
  if (!batches.length) return 0;
  const next = () => {
    // La page est passée en arrière-plan : on s'arrête sans lancer la catégorie suivante.
    if (typeof document !== 'undefined' && document.hidden) { idleToken += 1; return; }
    if (token !== idleToken) return;
    const batch = batches.shift() || { urls: [], primeMax: IDLE_PRIME_MAX };
    const fresh = remember(batch.urls);
    // KB2 : au repos, on ouvre les premiers lecteurs de la catégorie ; les douze
    // premiers mp3 sont gardés hors ligne pour que les cartes suivantes partent vite.
    warm(fresh, {
      idle: true,
      primeMax: batch.primeMax,
      fetchUrls: fresh.slice(0, IDLE_FETCH_PER_CATEGORY),
    });
    // Une catégorie après l'autre : la file garde deux chargements et la catégorie touchée
    // peut toujours passer devant les lots encore en attente.
    if (batches.length) setTimeout(next, IDLE_STEP_MS);
  };
  // KB2 : on démarre tout de suite (setTimeout 0, non bloquant). Attendre une vraie période
  // de repos repoussait la première carte de près de deux secondes sur WebKit.
  setTimeout(next, 0);
  return total;
}
