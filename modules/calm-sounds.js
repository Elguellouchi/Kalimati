// calm-sounds.js — sons doux fabriqués dans l'appli : pluie (bruit rose filtré), mer (bruit brun qui respire).
// Lot L (L5.1) : aucun fichier son, aucun téléchargement, aucune licence. Le son ne démarre
// que sur un toucher, reste à volume bas et s'arrête à la fermeture ou en arrière-plan.
// Dépendances : modules/voice-audio.js (seulement le contexte audio partagé), error-log.js.
// API exportée : calmSoundsSupported, calmSoundState, calmSoundKind, startCalmSound, stopCalmSound, setCalmVolume, getCalmVolume.
import { sharedAudioContext } from './voice-audio.js';

const VOLUME_DEBUT = 0.2;
let master = null;
let sources = [];
let lfos = [];
let playing = null;
let demande = 0; // Lot AL (A15-52) : change à chaque nouveau son et à chaque arrêt
let volume = VOLUME_DEBUT;
const buffers = new Map();

export const calmSoundsSupported = () => {
  if (typeof window === 'undefined') return false;
  return Boolean(window.AudioContext || window.webkitAudioContext);
};

// 'running' seulement quand un son joue vraiment (le contexte partagé peut tourner pour la voix).
export function calmSoundState() {
  if (!playing) return 'stopped';
  const ctx = sharedAudioContext();
  return ctx ? ctx.state : 'stopped';
}

// Le son qui joue vraiment ('rain' ou 'sea'), ou null. C'est lui que l'écran montre (A15-57).
export const calmSoundKind = () => playing;

export function setCalmVolume(value) {
  const next = Number(value);
  volume = Number.isFinite(next) ? Math.min(1, Math.max(0, next)) : VOLUME_DEBUT;
  if (master) master.gain.value = volume;
  return volume;
}

export const getCalmVolume = () => volume;

// Un son déjà arrêté lève une erreur sans conséquence : on la garde silencieuse,
// mais le bloc catch doit contenir une vraie instruction (pas juste un commentaire).
function safely(action) {
  try { action(); return true; } catch { return false; }
}

// Même idée pour une action qui attend (reprise du son par le navigateur).
async function safelyAsync(action) {
  try { await action(); return true; } catch { return false; }
}

function stopNodes() {
  sources.forEach((source) => { safely(() => source.stop()); safely(() => source.disconnect()); });
  lfos.forEach((lfo) => { safely(() => lfo.stop()); safely(() => lfo.disconnect()); });
  sources = [];
  lfos = [];
  if (master) { safely(() => master.disconnect()); master = null; }
}

export function stopCalmSound() {
  demande += 1;
  stopNodes();
  playing = null;
  return true;
}

// Bruit rose : filtre IIR simple (Paul Kellet). Bruit brun : intégration du bruit blanc.
function noiseBuffer(ctx, kind) {
  const key = `${ctx.sampleRate}:${kind}`;
  if (buffers.has(key)) return buffers.get(key);
  const length = Math.floor(ctx.sampleRate * 4);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0; let b1 = 0; let b2 = 0; let b3 = 0; let b4 = 0; let b5 = 0; let b6 = 0; let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    if (kind === 'sea') {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  }
  buffers.set(key, buffer);
  return buffer;
}

// kind : 'rain' ou 'sea'. Renvoie true si le son a pu démarrer.
// Lot AL (A15-52) : au premier toucher, le téléphone met un moment à réveiller le son. Si l'enfant a fermé le coin calme,
// touché « Silence » ou un autre son entre-temps, celui-ci ne démarre plus (il jouait sans fin, ou en plus de l'autre).
export async function startCalmSound(kind = 'rain') {
  if (!calmSoundsSupported()) return false;
  stopCalmSound();
  const moi = demande;
  const ctx = sharedAudioContext();
  if (!ctx) return false;
  const resumed = await safelyAsync(() => ctx.resume());
  if (!resumed || moi !== demande) return false;
  master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, kind === 'sea' ? 'sea' : 'rain');
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  const swell = ctx.createGain();
  swell.gain.value = 1;
  if (kind === 'sea') {
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    swell.gain.value = 0.55;
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.125; // une respiration toutes les 8 secondes
    depth.gain.value = 0.35;
    lfo.connect(depth).connect(swell.gain);
    lfo.start();
    lfos.push(lfo);
  } else {
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 0.6;
  }
  source.connect(filter).connect(swell).connect(master);
  source.start();
  sources.push(source);
  playing = kind;
  return true;
}

// Arrière-plan (téléphone verrouillé, autre application) : le son s'arrête tout seul.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && playing) stopCalmSound();
  });
  // Filet de sécurité : un arrêt de page ne laisse jamais un son tourner.
  window.addEventListener?.('pagehide', () => { if (playing) stopCalmSound(); });
}
