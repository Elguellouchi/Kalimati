// voice-ready.js — Lot K (K4) : les mp3 déjà ouverts, gardés prêts à jouer.
// Objectif clinique : le son part avec le doigt, pas 300 ms après.
// On ne télécharge rien de plus : on garde en mémoire des lecteurs Audio déjà initialisés
// depuis la copie hors ligne. Le fichier est demandé pendant que l'enfant regarde la grille,
// donc son premier toucher ne paie plus le chargement ni l'initialisation du décodeur.
// Dépendances : aucune.
// API exportée : primeVoice, takeVoice, hasVoice, forgetVoice, releaseAllVoices.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-voice-preload.mjs, tools/test-lot-al-a03.mjs, tools/e2e/son-delai.spec.mjs.

// Un plafond raisonnable : une page de cartes tient largement dedans, la mémoire reste bornée.
// Lot K bis (KB2) : le repos prépare le premier écran de chaque catégorie (douze par catégorie,
// cent vingt au total). Le plafond passe donc à cent soixante pour que la catégorie affichée
// ne soit jamais évincée par les catégories suivantes, tout en gardant une borne stricte.
export const VOICE_READY_MAX = 160;

const pool = new Map(); // adresse -> lecteur déjà initialisé

// Rend un lecteur au moteur média : pause, source retirée, puis rechargement à vide.
// Utilisé pour l'éviction et pour tous les nettoyages, afin qu'aucun décodeur ne reste occupé.
function releaseReader(audio) {
  try {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  } catch { audio.preload = 'none'; } // lecteur déjà libéré : on l'empêche de recharger
}

// Prépare un lecteur pour cette adresse. Renvoie l'élément gardé, ou null sans Audio.
export function primeVoice(url) {
  if (typeof url !== 'string' || !url || typeof Audio !== 'function') return null;
  if (pool.has(url)) return pool.get(url);
  if (pool.size >= VOICE_READY_MAX) {
    // On ne jette jamais un son en cours de lecture : on libère le plus ancien à l'arrêt.
    for (const [key, audio] of pool) {
      if (!audio.paused) continue;
      releaseReader(audio);
      pool.delete(key);
      break;
    }
    if (pool.size >= VOICE_READY_MAX) return null;
  }
  const audio = new Audio();
  audio.preload = 'auto';
  // KB2 : remettre le lecteur à zéro pendant que l'enfant ne touche pas, pas au moment
  // du toucher. Sur WebKit, un retour à zéro sur un lecteur déjà joué coûte ~270 ms ;
  // on le fait donc après la fin ou la pause, hors du chemin du doigt.
  audio.addEventListener('ended', () => {
    try { audio.currentTime = 0; } catch { audio.preload = 'metadata'; }
  });
  audio.addEventListener('pause', () => {
    setTimeout(() => {
      if (!audio.paused) return;
      try { if (audio.currentTime > 0) audio.currentTime = 0; } catch { audio.preload = 'metadata'; }
    }, 120);
  });
  // Lot AL (A03-33) : ouvert sans réseau, un lecteur reste en erreur toute la séance. On l'oublie : le suivant sera neuf.
  audio.addEventListener('error', () => { if (pool.get(url) === audio) pool.delete(url); });
  audio.src = url;
  try { audio.load(); } catch { audio.preload = 'metadata'; } // chargement refusé : on reste léger
  pool.set(url, audio);
  return audio;
}

// Rend le lecteur gardé, rembobiné et prêt. Sinon null : speech.js crée un lecteur normal.
// Lot K bis (KB2) : sur Chromium, écrire currentTime = 0 sur un lecteur qui n'a jamais joué
// déclenche une recherche interne de près de deux secondes. On ne rembobine donc que si le
// son a déjà avancé ; un lecteur neuf est déjà à zéro.
export function takeVoice(url) {
  const kept = typeof url === 'string' ? pool.get(url) : null;
  if (!kept) return null;
  if (kept.error) { forgetVoice(url); return null; } // lecteur en erreur : jamais rendu
  try {
    if (kept.currentTime > 0) kept.currentTime = 0;
  } catch { kept.load(); } // pas de seek possible : on recharge
  return kept;
}

export const hasVoice = (url) => pool.has(url);

// Un lecteur qui n'a pas voulu partir ne sert plus : le prochain toucher en ouvre un neuf.
export function forgetVoice(url) {
  const audio = pool.get(url);
  if (!audio) return;
  pool.delete(url);
  releaseReader(audio);
}

// KB2 : quand la page est vraiment fermée, on rend tous les lecteurs au moteur média.
// WebKit garde sinon les décodeurs d'un ancien écran et les sons de l'écran suivant
// attendent derrière eux. Une page gardée en mémoire (retour arrière) n'est pas touchée.
export function releaseAllVoices() {
  for (const [url, audio] of [...pool]) {
    releaseReader(audio);
    pool.delete(url);
  }
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) releaseAllVoices();
  });
}
