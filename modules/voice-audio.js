// voice-audio.js — Lot K ter : un seul AudioContext, des voix déjà décodées, un départ immédiat.
// Objectif clinique : l'enfant entend le mot au moment où son doigt touche l'image.
// Le mp3 est décodé pendant le préchargement (voice-preload.js) ; au toucher, on ne fait
// que démarrer un AudioBufferSourceNode. Si le tampon n'est pas prêt, speech.js garde le
// lecteur HTMLAudioElement habituel : on ne rend jamais une carte muette.
// Dépendances : aucune (modules autonome, utilisable aussi dans les tests Node).
// API exportée : canUseVoiceBuffers, sharedAudioContext, unlockVoiceAudio, prepareAudioSession, sessionMicro,
// decodeVoiceBytes, decodeVoiceNow, pinVoiceBuffers, bufferReady, bufferPending, playVoiceBuffer, playBlobBuffer,
// stopVoiceBuffer, voiceBufferCount, voiceBufferBytes.
// État partagé : un seul AudioContext pour toute l'application, un cache borné de tampons.
// Journal erreurs : JS_RUNTIME (échec de décodage ou de lecture, sans donnée personnelle).
// Tests : tools/e2e/son-delai.spec.mjs, tools/test-voice-preload.mjs.

const AudioCtx = typeof window !== 'undefined'
  ? (window.AudioContext || window.webkitAudioContext)
  : null;

// Safari iOS sans AudioSession : l'interrupteur silencieux coupe Web Audio alors que les
// mp3 actuels jouent quand même. Règle absolue : ne jamais rendre muet ce qui jouait avant.
// On reste donc sur HTMLAudioElement dans ce cas précis.
function iosSafariWithoutSession() {
  if (typeof navigator === 'undefined') return false;
  const ua = String(navigator.userAgent || '');
  const ios = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && Number(navigator.maxTouchPoints) > 1);
  return ios && !navigator.audioSession;
}

export const canUseVoiceBuffers = Boolean(AudioCtx) && !iosSafariWithoutSession();

// Un seul contexte audio pour toute l'application (voix, petits sons, tracé).
let sharedContext = null;
let audioSessionChecked = false;
let microsOuverts = 0; // micros ouverts en ce moment (Lot AL)
export function sharedAudioContext() {
  if (!AudioCtx) return null;
  if (sharedContext) return sharedContext;
  try {
    sharedContext = new AudioCtx({ latencyHint: 'interactive' });
  } catch {
    try { sharedContext = new AudioCtx(); } catch { sharedContext = null; }
  }
  return sharedContext;
}

// iPhone : dire à Safari que ce son est une lecture (il joue malgré l'interrupteur silencieux).
export function prepareAudioSession() {
  if (audioSessionChecked) return;
  audioSessionChecked = true;
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession && !microsOuverts) navigator.audioSession.type = 'playback';
  } catch (err) {
    // AudioSession refusé : on garde le comportement du téléphone, sans bloquer le son.
    noteFailure(`audio_session_${err && err.name ? err.name : 'error'}`);
  }
}

// Lot AL (A03-04) : en mode « lecture », Safari refuse le micro. On passe en « lecture et micro » le temps de l'écoute.
export function sessionMicro(actif) {
  microsOuverts = Math.max(0, microsOuverts + (actif ? 1 : -1));
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession) navigator.audioSession.type = microsOuverts ? 'play-and-record' : 'playback';
  } catch (err) {
    noteFailure(`audio_session_${err && err.name ? err.name : 'error'}`);
  }
}

// Réveille le contexte au premier toucher. Appelé depuis un vrai geste (pointerdown).
export function unlockVoiceAudio() {
  const context = sharedAudioContext();
  if (!context) return;
  prepareAudioSession();
  if (context.state !== 'running') context.resume().catch(() => false);
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('pointerdown', unlockVoiceAudio, { capture: true, passive: true });
  document.addEventListener('keydown', unlockVoiceAudio, { capture: true, passive: true });
}

// ---------- Cache des tampons décodés ----------
// Un mp3 court (10 à 80 Ko) donne un tampon PCM de quelques centaines de kilooctets.
// On borne la mémoire totale à 24 Mo : de quoi garder la grille affichée, l'onglet voisin
// et une bonne partie du repos, sans remplir la mémoire d'un vieux téléphone.
const BUFFER_BYTES_MAX = 24 * 1024 * 1024;
const buffers = new Map(); // adresse -> AudioBuffer (ordre d'utilisation, le plus ancien d'abord)
const pinned = new Set(); // adresses de la grille affichée : jamais évincées en premier
const decoding = new Set();
const decodeQueue = [];
let decodeActive = 0;
// Deux décodages à la fois : assez pour avancer, assez peu pour ne pas retarder un toucher.
const DECODE_SLOTS = 2;
let playToken = 0;
let currentSource = null;
const blobBuffers = new WeakMap(); // Blob de la voix du parent -> tampon décodé

function bufferBytes(buffer) {
  return buffer ? buffer.length * buffer.numberOfChannels * 4 : 0;
}

function rememberBuffer(url, buffer) {
  if (!buffer) return;
  buffers.delete(url);
  buffers.set(url, buffer);
  let total = 0;
  for (const item of buffers.values()) total += bufferBytes(item);
  while (total > BUFFER_BYTES_MAX && buffers.size > 1) {
    let victim = null;
    for (const key of buffers.keys()) {
      if (!pinned.has(key)) { victim = key; break; }
    }
    // Tout est épinglé (grille très fournie) : on libère le plus ancien par sécurité.
    if (victim === null) victim = buffers.keys().next().value;
    total -= bufferBytes(buffers.get(victim));
    buffers.delete(victim);
  }
}

// La grille affichée (et l'onglet touché) garde ses voix en mémoire prioritaire.
export function pinVoiceBuffers(urls) {
  pinned.clear();
  for (const url of Array.isArray(urls) ? urls : []) {
    if (typeof url === 'string' && url) pinned.add(url);
  }
}

export function bufferReady(url) {
  return typeof url === 'string' && buffers.has(url);
}

// Une adresse est-elle déjà en mémoire ou en cours de décodage ? Le préchargement s'en sert
// pour ne pas redemander deux fois les mêmes octets pendant que le décodeur travaille.
export function bufferPending(url) {
  return typeof url === 'string' && (buffers.has(url) || decoding.has(url));
}

export const voiceBufferCount = () => buffers.size;

export function voiceBufferBytes() {
  let total = 0;
  for (const item of buffers.values()) total += bufferBytes(item);
  return total;
}

// Journal local, sans donnée personnelle. Import différé : modules autonome dans les tests Node.
function noteFailure(reason) {
  try {
    import('./error-log.js').then(({ logDiagnostic, LOG_TYPES }) => {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `audio_${reason}`, { module: 'modules/voice-audio.js', sev: 'info' });
    }).catch(() => false);
  } catch (err) {
    // Le journal n'est pas disponible : on ne bloque jamais le son pour autant.
    return;
  }
}

// decodeAudioData : promesse sur les navigateurs récents, rappel sur les anciens Safari.
function decodeBytes(context, bytes) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (buffer) => { if (!settled) { settled = true; resolve(buffer || null); } };
    const ko = (err) => { if (!settled) { settled = true; reject(err || new Error('decode')); } };
    try {
      const result = context.decodeAudioData(bytes, ok, ko);
      if (result && typeof result.then === 'function') result.then(ok, ko);
    } catch (err) {
      ko(err);
    }
  });
}

function pumpDecode() {
  while (decodeActive < DECODE_SLOTS && decodeQueue.length) {
    const job = decodeQueue.shift();
    const context = sharedAudioContext();
    if (!context) { decoding.delete(job.url); continue; }
    decodeActive += 1;
    decodeBytes(context, job.bytes)
      .then((buffer) => rememberBuffer(job.url, buffer))
      .catch(() => noteFailure('decode_failed'))
      .finally(() => {
        decoding.delete(job.url);
        decodeActive -= 1;
        pumpDecode();
      });
  }
}

// Décode des octets déjà téléchargés (aucune requête en plus). `front` : la page visible passe
// devant les lots de repos, comme pour les lecteurs HTMLAudioElement.
export function decodeVoiceBytes(url, bytes, { front = false } = {}) {
  if (!canUseVoiceBuffers || !url || !bytes) return null;
  if (buffers.has(url) || decoding.has(url)) return null;
  decoding.add(url);
  const job = { url, bytes };
  if (front) decodeQueue.unshift(job); else decodeQueue.push(job);
  pumpDecode();
  return job;
}

// Lot AF : décode tout de suite, hors file, un son demandé maintenant. Vrai si le tampon est prêt à jouer.
export async function decodeVoiceNow(url, bytes) {
  const context = canUseVoiceBuffers ? sharedAudioContext() : null;
  if (!context || !url || !bytes) return false;
  if (buffers.has(url)) return true;
  try { rememberBuffer(url, await decodeBytes(context, bytes)); } catch { noteFailure('decode_failed'); }
  return buffers.has(url);
}

// ---------- Lecture ----------
// Coupe le son Web Audio en cours. Incrémente aussi le jeton : une voix encore en décodage
// pour un toucher précédent ne démarrera pas après coup.
export function stopVoiceBuffer() {
  playToken += 1;
  if (!currentSource) return;
  const source = currentSource;
  currentSource = null;
  try { source.stop(); } catch (err) { noteFailure('stop_failed'); }
  try { source.disconnect(); } catch (err) { noteFailure('disconnect_failed'); }
}

function startBuffer(buffer, { rate = 1, beforeStart = null, afterStart = null, token = playToken } = {}) {
  const context = sharedAudioContext();
  if (!context) return Promise.resolve(false);
  // Un autre toucher est arrivé entre-temps : on ne lance pas ce son.
  if (token !== playToken) return Promise.resolve(true);
  let source = null;
  try {
    source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(context.destination);
  } catch {
    if (source) { try { source.disconnect(); } catch (err) { noteFailure('disconnect_failed'); } }
    noteFailure('source_failed');
    return Promise.resolve(false);
  }
  currentSource = source;
  const ended = new Promise((resolve) => {
    const over = () => {
      clearTimeout(guard);
      if (currentSource === source) currentSource = null;
      resolve(true);
    };
    // Lot AF : contexte endormi (appel, écran verrouillé) = « onended » ne vient jamais. La suite n'est pas bloquée.
    const guard = setTimeout(over, (Number(buffer.duration) || 3) * 1000 / (rate || 1) + 1200);
    source.onended = over;
  });
  if (typeof beforeStart === 'function') { try { beforeStart(); } catch (err) { noteFailure('timing_failed'); } }
  try {
    source.start();
  } catch {
    if (currentSource === source) currentSource = null;
    try { source.disconnect(); } catch (err) { noteFailure('disconnect_failed'); }
    noteFailure('start_failed');
    return Promise.resolve(false);
  }
  if (typeof afterStart === 'function') { try { afterStart(); } catch (err) { noteFailure('timing_failed'); } }
  return ended;
}

// Joue une adresse déjà décodée. Renvoie null si le tampon n'est pas prêt (speech.js garde
// alors le lecteur HTMLAudioElement), sinon une promesse qui se termine avec le son.
export function playVoiceBuffer(url, options = {}) {
  if (!canUseVoiceBuffers || !url) return null;
  const context = sharedAudioContext();
  const buffer = buffers.get(url);
  if (!context || !buffer) return null;
  // Utilisée maintenant : elle repasse en tête du cache.
  buffers.delete(url);
  buffers.set(url, buffer);
  stopVoiceBuffer(); // un nouveau toucher coupe le son précédent
  prepareAudioSession();
  if (context.state !== 'running') context.resume().catch(() => false);
  return startBuffer(buffer, options);
}

// Voix enregistrée par le parent : décodée localement depuis le Blob, jamais envoyée.
// Renvoie null tout de suite quand Web Audio n'est pas utilisable (repli HTMLAudioElement).
export function playBlobBuffer(blob, options = {}) {
  if (!canUseVoiceBuffers || !blob) return null;
  const context = sharedAudioContext();
  if (!context) return null;
  const token = playToken;
  prepareAudioSession();
  if (context.state !== 'running') context.resume().catch(() => false);
  return (async () => {
    let buffer = blobBuffers.get(blob);
    if (!buffer) {
      try {
        const bytes = await blob.arrayBuffer();
        buffer = await decodeBytes(context, bytes);
      } catch {
        noteFailure('decode_blob_failed');
        return false;
      }
      if (buffer) blobBuffers.set(blob, buffer);
    }
    if (!buffer) return false;
    // Un nouveau toucher a eu lieu pendant le décodage : on ne lance pas cette voix en retard.
    if (token !== playToken) return true;
    stopVoiceBuffer();
    return startBuffer(buffer, options);
  })();
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pagehide', (event) => {
    stopVoiceBuffer();
    if (!event.persisted) {
      buffers.clear();
      pinned.clear();
    }
  });
}
