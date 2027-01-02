// Fichier : modules/native-bridge.js
// Rôle : Lot V — pont vers l'application iOS / Android (coque Capacitor du dossier mobile/).
//        Dans un navigateur, ce module ne fait RIEN : toutes ses fonctions répondent « pas natif ».
//        Dans l'application installée depuis un store :
//        - la voix du téléphone passe par le plugin TextToSpeech quand la WebView n'en a pas
//          (Android : window.speechSynthesis n'existe pas dans la WebView) ;
//        - une sauvegarde ou un export CSV est écrit dans le cache de l'application puis proposé
//          par la feuille de partage du téléphone (les liens « download » ne marchent pas en WebView).
// Version : v10.91 (Lot V).
// Dépendances : error-log.js (journal sans donnée personnelle).
// API exportée : isNativeApp, nativePlatform, nativeTtsAvailable, nativeSpeak, nativeStopSpeaking,
//   nativeTapFeedback (Lot AB), nativeSaveFile, installNativeBridge.
// État partagé : aucun. Le pont n'utilise que window.Capacitor, injecté par la coque native :
//   aucune bibliothèque chargée dans la page, aucune requête réseau.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : mobile/scripts/test-mobile.mjs, tools/test-lot-v.mjs, tools/test-grosse-sauvegarde.mjs.
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const cap = () => globalThis.Capacitor || null;

export function isNativeApp() {
  try { return Boolean(cap()?.isNativePlatform?.()); } catch { return false; }
}

export function nativePlatform() {
  try { return isNativeApp() ? String(cap().getPlatform?.() || '') : 'web'; } catch { return 'web'; }
}

function hasPlugin(name) {
  try { return isNativeApp() && Boolean(cap().isPluginAvailable?.(name)); } catch { return false; }
}

function call(plugin, method, options) {
  return cap().nativePromise(plugin, method, options || {});
}

function warn(code, error) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'native-bridge.js', sev: 'warn' });
}

// ---------- Voix du téléphone ----------
export const nativeTtsAvailable = () => hasPlugin('TextToSpeech');

const TTS_LANGS = { fr: 'fr-FR', ar: 'ar-MA', dr: 'ar-MA' };

// rate : même échelle que SpeechSynthesisUtterance (1 = normal).
export async function nativeSpeak(text, { lang = 'fr', tts = '', rate = 1, pitch = 1 } = {}) {
  if (!text || !nativeTtsAvailable()) return false;
  try {
    await call('TextToSpeech', 'speak', {
      text: String(text),
      lang: tts || TTS_LANGS[lang] || 'fr-FR',
      rate: Math.max(0.1, Math.min(2, Number(rate) || 1)),
      pitch: Math.max(0.5, Math.min(2, Number(pitch) || 1)), // Lot AL (A14-81) : la mélodie de la voix
      volume: 1,
      category: 'playback',
      queueStrategy: 0,
    });
    return true;
  } catch (error) {
    warn('native_tts_failed', error);
    return false;
  }
}

export function nativeStopSpeaking() {
  if (!nativeTtsAvailable()) return;
  call('TextToSpeech', 'stop').catch(() => {});
}

// ---------- Lot AB (v10.96) : petit retour au toucher d'une carte ----------
// Une vibration très légère (« Light ») quand l'enfant touche une carte, dans l'appli des stores
// seulement. Rien si « mouvement réduit » est choisi (réglage Kalimati ou réglage du téléphone).
function motionReduced() {
  try {
    if (globalThis.document?.documentElement?.classList?.contains('motion-reduced')) return true;
    return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch { return false; }
}

export function nativeTapFeedback() {
  if (!hasPlugin('Haptics') || motionReduced()) return false;
  call('Haptics', 'impact', { style: 'LIGHT' }).catch((error) => warn('native_haptics_failed', error));
  return true;
}

// ---------- Fichiers : sauvegarde, exports ----------
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error || new Error('lecture'));
    reader.readAsDataURL(blob);
  });
}

// 02/01/2027 : au-delà de 20 Mo, le fichier est écrit par morceaux. En un seul texte, l'application Android se fermait d'un coup (mémoire de Java,
// mesuré à 105 Mo sur un téléphone simulé), et au-delà de 402 Mo Chrome rend un texte VIDE, sans erreur : le téléphone pouvait garder un fichier vide,
// et l'écran disait « Sauvegarde faite ». À la fin, la taille écrite est comparée à celle du fichier.
const EN_UNE_FOIS = 2e7;
const MORCEAU = 6291456; // un multiple de 3 : aucun « = » au milieu du base64
async function ecrire(file, path) {
  const ajouter = async (methode, bout, plus = {}) => call('Filesystem', methode, { path, data: await blobToBase64(bout), directory: 'CACHE', ...plus });
  if (file.size <= EN_UNE_FOIS) return ajouter('writeFile', file, { recursive: true });
  const ecrit = await ajouter('writeFile', file.slice(0, MORCEAU), { recursive: true });
  for (let de = MORCEAU; de < file.size; de += MORCEAU) await ajouter('appendFile', file.slice(de, de + MORCEAU));
  const { size } = await call('Filesystem', 'stat', { path, directory: 'CACHE' });
  if (Number(size) !== file.size) throw new Error('size');
  return ecrit;
}

// Une seule écriture à la fois dans un même fichier. Deux ensemble mélangeaient leurs morceaux, et le total pouvait faire la bonne taille par hasard.
const enEcriture = new Map(); // nom → { file, fin }
function ecrireSeul(file, path) {
  const avant = enEcriture.get(path);
  if (avant?.file === file) return avant.fin; // le même fichier, touché deux fois : la même écriture
  const fin = avant ? avant.fin.then(() => ecrire(file, path), () => ecrire(file, path)) : ecrire(file, path);
  const fiche = { file, fin };
  enEcriture.set(path, fiche);
  const oublier = () => { if (enEcriture.get(path) === fiche) enEcriture.delete(path); };
  fin.then(oublier, oublier);
  return fin;
}

const safeName = (name) => String(name || 'kalimati.json').replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 96) || 'kalimati.json';

// Renvoie 'shared', 'cancelled' ou 'failed'. Le fichier reste dans le cache de l'application
// (jamais dans un dossier partagé) jusqu'à ce que le téléphone le nettoie. `onFeuille` : le fichier est écrit, la feuille de partage s'ouvre.
export async function nativeSaveFile(file, { title = 'Kalimati', onFeuille = () => {} } = {}) {
  if (!hasPlugin('Filesystem') || !hasPlugin('Share')) return 'failed';
  try {
    const written = await ecrireSeul(file, safeName(file.name));
    onFeuille();
    await call('Share', 'share', { title, files: [written.uri], dialogTitle: title });
    return 'shared';
  } catch (error) {
    if (/cancel/i.test(String(error?.message || ''))) return 'cancelled';
    warn('native_save_failed', error);
    return 'failed';
  }
}

// Les modules qui exportent un CSV créent un lien <a download href="blob:…"> puis le touchent.
// Dans l'application native, ce toucher est redirigé vers nativeSaveFile, sans changer ces modules.
// Aucune requête : le fichier est retrouvé dans la liste des blob: créés par la page elle-même.
let installed = false;
const blobsByUrl = new Map();

export function installNativeBridge() {
  if (installed || !isNativeApp() || typeof HTMLAnchorElement === 'undefined') return false;
  installed = true;
  const create = URL.createObjectURL.bind(URL);
  const revoke = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (object) => {
    const url = create(object);
    if (object instanceof Blob) blobsByUrl.set(url, object);
    return url;
  };
  URL.revokeObjectURL = (url) => { blobsByUrl.delete(url); revoke(url); };
  const nativeClick = HTMLAnchorElement.prototype.click;
  const handle = (anchor) => {
    const href = anchor.getAttribute('href') || '';
    if (!anchor.hasAttribute('download')) return false;
    const blob = blobsByUrl.get(href);
    if (!blob) return false;
    const name = anchor.getAttribute('download') || 'kalimati.txt';
    nativeSaveFile(new File([blob], name, { type: blob.type })).catch((error) => warn('native_download_failed', error));
    return true;
  };
  HTMLAnchorElement.prototype.click = function click(...args) {
    if (handle(this)) return undefined;
    return nativeClick.apply(this, args);
  };
  document.addEventListener('click', (event) => {
    const anchor = event.target?.closest?.('a[download]');
    if (anchor && handle(anchor)) event.preventDefault();
  }, true);
  return true;
}
