// voice-preload.js — Lot 1 / Tâche 3 (L1-06) : pré-chargement silencieux des voix de la page visible.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : net-fetch.js.
// API exportée : preloadVisibleVoices, VOICE_PRELOAD_MAX.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-voice-preload.mjs.
// Lot 1 / Tâche 3 (L1-06) : pré-chargement silencieux des voix de la page visible.
// Objectif clinique : quand l'enfant touche une carte, le son est déjà dans le téléphone.
// Rien n'est bloquant, rien n'est envoyé sur internet : on relit seulement ce que le
// Service Worker garde hors ligne (cache: 'force-cache').

import { fetchWithTimeout } from './net-fetch.js';
import { primeVoice } from './voice-ready.js';

export const VOICE_PRELOAD_MAX = 40;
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

function schedule(fn) {
  if (typeof window !== 'undefined' && typeof requestIdleCallback === 'function') {
    requestIdleCallback(() => fn(), { timeout: 1000 });
    return;
  }
  setTimeout(fn, 0);
}

// Lot K (K4) : file de préparation des lecteurs. Six en parallèle au plus : ouvrir 40 lecteurs
// d'un coup sature l'iPhone et retarde le premier son.
const READY_SLOTS = 6;
const readyQueue = [];
const readySeen = new Set();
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
      readyActive -= 1;
      pumpReady();
    };
    const timer = setTimeout(release, 5000);
    audio.addEventListener('loadeddata', release);
    audio.addEventListener('error', release);
    if (audio.readyState >= 2) release();
  }
}

function queueVoice(url) {
  if (readySeen.has(url)) return;
  readySeen.add(url);
  readyQueue.push({ url });
  pumpReady();
}

// K4 : quand une nouvelle page s'affiche, les lecteurs pas encore ouverts pour l'ancienne page
// ne servent plus à rien : on rend leurs places à la page visible (l'enfant regarde celle-ci).
function dropPending() {
  for (const { url } of readyQueue) {
    readySeen.delete(url);
    preloaded.delete(url);
  }
  readyQueue.length = 0;
}

// cards : cartes visibles de la page (40 au plus) ; lang : langue affichée.
// getDefaultUrl : facultatif, retrouve le mp3 livré pour une carte (defaultVoiceUrl de speech.js).
// Renvoie le nombre d'adresses programmées (utile aux tests).
export function preloadVisibleVoices(cards, lang, { getDefaultUrl = null } = {}) {
  const list = Array.isArray(cards) ? cards.slice(0, VOICE_PRELOAD_MAX) : [];
  if (preloaded.size > PRELOAD_MEMORY_MAX) preloaded.clear();
  const urls = [];
  for (const card of list) {
    const url = voiceUrlOf(card, lang, getDefaultUrl);
    if (!url || preloaded.has(url)) continue;
    preloaded.add(url);
    urls.push(url);
  }
  if (!urls.length) return 0;
  dropPending();
  // K4 : les premières cartes de la page ouvrent leur lecteur tout de suite (six places).
  // Ce n'est pas bloquant : ouvrir un lecteur ne fait qu'envoyer la demande du mp3.
  urls.slice(0, READY_SLOTS).forEach((url) => {
    try { queueVoice(url); } catch { preloaded.delete(url); } // réessai au prochain rendu
  });
  // Asynchrone : le rendu de la grille ne l'attend jamais.
  schedule(() => {
    urls.forEach((url) => {
      try { queueVoice(url); } catch { preloaded.delete(url); } // sans Audio, le fetch ci-dessous suffit
      try {
        if (typeof fetch !== 'function') { preloaded.delete(url); return; }
        fetchWithTimeout(url, { cache: 'force-cache' }, 20000)
          .then((response) => { if (!response || response.ok === false) preloaded.delete(url); })
          .catch(() => { preloaded.delete(url); });
      } catch {
        preloaded.delete(url);
      }
    });
  });
  return urls.length;
}
