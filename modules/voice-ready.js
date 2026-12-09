// voice-ready.js — Lot K (K4) : les mp3 déjà ouverts, gardés prêts à jouer.
// Objectif clinique : le son part avec le doigt, pas 300 ms après.
// On ne télécharge rien de plus : on garde en mémoire des lecteurs Audio déjà initialisés
// depuis la copie hors ligne. Le fichier est demandé pendant que l'enfant regarde la grille,
// donc son premier toucher ne paie plus le chargement ni l'initialisation du décodeur.
// Dépendances : aucune.
// API exportée : primeVoice, takeVoice, voiceReadySize.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-voice-preload.mjs, tools/e2e/son-delai.spec.mjs.

// Un plafond raisonnable : une page de cartes tient largement dedans, la mémoire reste bornée.
export const VOICE_READY_MAX = 60;

const pool = new Map(); // adresse -> lecteur déjà initialisé

// Prépare un lecteur pour cette adresse. Renvoie l'élément gardé, ou null sans Audio.
export function primeVoice(url) {
  if (typeof url !== 'string' || !url || typeof Audio !== 'function') return null;
  if (pool.has(url)) return pool.get(url);
  if (pool.size >= VOICE_READY_MAX) {
    // On ne jette jamais un son en cours de lecture : on libère le plus ancien à l'arrêt.
    for (const [key, audio] of pool) {
      if (!audio.paused) continue;
      pool.delete(key);
      break;
    }
    if (pool.size >= VOICE_READY_MAX) return null;
  }
  const audio = new Audio();
  audio.preload = 'auto';
  audio.src = url;
  try { audio.load(); } catch { audio.preload = 'metadata'; } // chargement refusé : on reste léger
  pool.set(url, audio);
  return audio;
}

// Rend le lecteur gardé, rembobiné et prêt. Sinon null : speech.js crée un lecteur normal.
export function takeVoice(url) {
  const kept = typeof url === 'string' ? pool.get(url) : null;
  if (!kept) return null;
  try { kept.currentTime = 0; } catch { kept.load(); } // pas de seek possible : on recharge
  return kept;
}

export const voiceReadySize = () => pool.size;
