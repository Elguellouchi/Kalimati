// voice-cache.js — Préfixe de cache des voix amazighes (principal ou essai).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : storage.js (dit si l'on est dans la version d'essai).
// API exportée : voiceCachePrefix.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-voice-cache.mjs.
import './storage.js';

export const voiceCachePrefix = () =>
  globalThis.KalimatiStorage.isTrial()
    ? 'kalimati-essai-amazigh-voices-'
    : 'kalimati-amazigh-voices-';
