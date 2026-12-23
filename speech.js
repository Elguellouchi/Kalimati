// Fait parler une carte : voix enregistrée par le parent d'abord, puis voix du téléphone.
// Voix lente (0,85), darija lue avec une voix arabe si la graphie arabe existe, phrases mélangeant FR et darija.

import './modules/storage.js';
import { langInfo, isExtraLang, isAmazighLang, cardSpeechText, hasWord, zhClassifierAt } from './modules/languages.js';
import { cardAudio } from './data.js';
import { inflectStrip } from './modules/morphology.js';
import { amazighVoiceFor, parentAmazighVoice, packAmazighVoice } from './modules/voice-packs.js';
import { logDiagnostic, LOG_TYPES } from './modules/error-log.js';
import { markAudioStart, recordAudioPlaying } from './modules/startup-timing.js';
import { isTeamMode } from './modules/network-policy.js';
import { fetchWithTimeout } from './modules/net-fetch.js';
import { takeVoice } from './modules/voice-ready.js';
import { playVoiceBuffer, playBlobBuffer, stopVoiceBuffer, bufferReady, decodeVoiceNow, canUseVoiceBuffers } from './modules/voice-audio.js';
import { direDansOrdre, viderFile, estBravo, COUPE } from './modules/file-voix.js'; // Lot AF : un son après l'autre, le mot puis le bravo
import { nativeTtsAvailable, nativeSpeak, nativeStopSpeaking } from './modules/native-bridge.js'; // Lot V : voix de l'appli iOS / Android
import { scriptRuns, spokenWord } from './modules/word-lang.js'; // Lot AD : chaque écriture a sa voix
import { morceauxDarija, nomsDuProfil } from './modules/morceaux-darija.js'; // Lot AF : la vraie voix, phrase entière ou morceaux
import { normWord } from './modules/word-key.js';
import { APP_VERSION } from './modules/version.js';
import { getActiveLang } from './modules/section-i18n.js';
import { arabicText, wantsArabic } from './modules/ecran-arabe.js'; // Lot AE : plus de français en darija ni en arabe

const RATE = 0.85;
// Sur Android (Chrome), une phrase lancée juste après cancel() est perdue : on attend un court instant.
// Jamais sur iPhone / iPad : Safari n'accepte la voix que si elle part directement du toucher.
const IS_ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
const AFTER_CANCEL_MS = IS_ANDROID ? 150 : 0;
let currentAudio = null;
let queueToken = 0;
let lastCancel = 0;
// Android peut effacer une phrase en cours si plus rien ne la référence : on la garde ici.
let currentUtterance = null;

export function stopSpeaking() {
  queueToken += 1;
  viderFile(); // Lot AF : rien de ce qui attendait ne sera dit
  // Lot K ter : coupe aussi le son Web Audio, quel que soit le chemin qui l'a lancé.
  stopVoiceBuffer();
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  nativeStopSpeaking(); // Lot V : sans effet dans un navigateur
  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  if (synth && (synth.speaking || synth.pending)) {
    synth.cancel();
    lastCancel = Date.now();
  }
}

// onResult(ok, raison) : v10.7.2, pour dire sur l'Accueil pourquoi une carte amazighe est restée muette.
// cardId (Lot 1, L1-05) : mesure du délai entre le toucher et le début du son.
// Lot K ter : la voix enregistrée par le parent est décodée localement (depuis le Blob) et jouée
// par Web Audio quand le téléphone le permet ; sinon on garde le lecteur HTMLAudioElement.
export function playBlob(blob, options = {}) {
  return direDansOrdre(() => lireBlob(blob, options));
}
function lireBlob(blob, { rate = 1, onResult = null, cardId = null } = {}) {
  const buffered = playBlobBuffer(blob, {
    rate,
    beforeStart: () => markAudioStart(cardId),
    afterStart: () => {
      recordAudioPlaying(cardId);
      if (onResult) onResult(true, '');
    },
  });
  if (buffered) {
    // Le décodage ou le démarrage Web Audio a échoué : on repasse au lecteur habituel,
    // pour ne jamais rendre muette une voix qui jouait avant.
    return buffered.then((ok) => (ok ? true : playBlobElement(blob, { rate, onResult, cardId })));
  }
  return playBlobElement(blob, { rate, onResult, cardId });
}

// Chemin historique : lecteur HTMLAudioElement (Chrome sans window.caches, iPhone sans AudioSession).
function playBlobElement(blob, { rate = 1, onResult = null, cardId = null } = {}) {
  return new Promise((resolve) => {
    stopVoiceBuffer();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.playbackRate = rate;
    currentAudio = audio;
    let settled = false;
    const done = (ok = true, why = '') => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      if (currentAudio === audio) currentAudio = null;
      // Un son coupé par un autre toucher (AbortError) n'est pas un échec.
      if (onResult && !ok && why !== 'AbortError') onResult(false, why);
      resolve(ok);
    };
    audio.onplaying = () => recordAudioPlaying(cardId);
    audio.onended = () => done(true);
    audio.onerror = () => done(false, `illisible ${audio.error ? audio.error.code : ''}`.trim());
    markAudioStart(cardId);
    let started;
    try { started = audio.play(); } catch (err) { done(false, err && err.name ? err.name : 'play'); return; }
    if (started && typeof started.then === 'function') {
      started.then(() => { if (onResult) onResult(true, ''); }, (err) => done(false, err && err.name ? err.name : 'play'));
    } else if (onResult) onResult(true, '');
  });
}

// v10.7.2 : dernier toucher d'une carte en amazigh (montré en petit sur l'Accueil).
// ok : true (son parti), false (pas parti) ; why : 'sans voix', ou la raison donnée par le téléphone.
export const lastAmazighPlay = { at: 0, ok: null, why: '', lang: null };
function noteAmazighPlay(lang, ok, why, cardId) {
  lastAmazighPlay.at = Date.now();
  lastAmazighPlay.ok = ok;
  lastAmazighPlay.why = why || '';
  lastAmazighPlay.lang = lang;
  // v10.8 : journal d'erreurs (dans le téléphone, sans prénom ni son) : carte restée muette, et pourquoi.
  if (!ok) logDiagnostic(LOG_TYPES.AUDIO_SILENT, why === 'sans voix' ? 'missing_voice' : `play_failed ${why || ''}`.trim(), { cardId, ctx: { lang } });
}

// Sur Android, la liste des voix arrive en retard : on la garde à jour.
let voiceList = [];
function voices() {
  if (!('speechSynthesis' in window)) return [];
  if (!voiceList.length) voiceList = window.speechSynthesis.getVoices();
  return voiceList;
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.addEventListener('voiceschanged', () => { voiceList = window.speechSynthesis.getVoices(); });
}

// Voix du téléphone en priorité (marche sans internet), sinon n'importe quelle voix de la langue.
function pickVoice(lang) {
  const all = voices();
  // v7.2 : 11 langues. 'ar' = toute voix arabe (darija et arabe), les autres par leur code (en, es, zh…).
  const key = lang || 'fr';
  const matches = (v) => v.lang.replace('_', '-').toLowerCase().startsWith(key);
  const exact = key === 'ar' ? 'ar-MA' : langInfo(key).tts;
  const candidates = all.filter(matches);
  if (preferredVoices[key]) {
    const chosen = candidates.find((v) => v.name === preferredVoices[key]);
    if (chosen) return chosen;
  }
  const isNatural = (v) => /premium|enhanced|natural|siri|audrey|thomas|amélie|amelie|majed|maged|laila|tarik/i.test(v.name);
  return candidates.find((v) => v.lang.replace('_', '-') === exact && isNatural(v))
    || candidates.find((v) => isNatural(v))
    || candidates.find((v) => v.lang.replace('_', '-') === exact && v.localService)
    || candidates.find((v) => v.localService)
    || candidates.find((v) => v.lang.replace('_', '-') === exact)
    || candidates[0] || null;
}

export const hasArabicVoice = () => Boolean(pickVoice('ar'));
// Lot AD : vrai si une voix arabe est trouvée, ou si le téléphone n'a pas encore donné sa liste de voix
// (iPhone au premier toucher) : la darija est alors tentée avec la voix arabe plutôt que remplacée par le français.
// Lot AF : en darija, les sons Achird n'ont pas besoin d'une voix arabe installée sur le téléphone.
export const arabicVoiceLikely = () => (voicesLoaded && getActiveLang() === 'dr') || hasArabicVoice() || voices().length === 0 || (!('speechSynthesis' in window) && nativeTtsAvailable());

// iPhone et Android ne parlent qu'après un premier toucher : on y dit une phrase muette pour débloquer la voix.
let unlocked = false;
export function unlockAudio() {
  if (unlocked || !('speechSynthesis' in window)) return;
  unlocked = true;
  voices();
  const synth = window.speechSynthesis;
  synth.resume();
  if (!synth.speaking && !synth.pending) {
    const silent = new SpeechSynthesisUtterance(' ');
    silent.volume = 0;
    silent.lang = 'fr-FR';
    synth.speak(silent);
  }
}

// Dit un texte avec la voix du téléphone. lang : langue de l'enfant ('fr', 'dr', 'ar', 'en'…).
// Lot AD : la voix suit l'écriture du texte. Lettres arabes → voix arabe ; lettres latines en darija
// ou en arabe → voix française (jamais un mot français lu avec l'accent de la voix arabe).
// Un texte qui mélange les deux écritures est dit en morceaux, chacun avec sa voix.
// Lot AE : en darija et en arabe, une phrase restée en français est dite en arabe. lang: 'fr' écrit
// exprès par l'appelant garde le français (lettres à lire, liste des langues, deuxième langue du binôme).
// Lot AF : chaque texte prend son tour. « Bravo » passe après les mots demandés en même temps.
// Lot AG : en darija et en arabe, un « lang: 'fr' » reçu par défaut ne suffit plus pour parler français. Il faut le demander
// exprès (enFrancais: true : le bouton « Écouter en français » des amis, une lettre latine à tracer) ou dire un texte écrit par
// le parent (duParent: true). Tout autre texte resté en français n'est pas dit : il est noté dans la liste des manques.
export function speak(words, { lang, rate = RATE, bravo = estBravo(words), enFrancais = false, duParent = false } = {}) {
  return direDansOrdre(() => direTexte(words, { lang, rate, enFrancais, duParent }), { key: `t|${lang || ''}|${rate}|${words}`, bravo });
}
// Lot AL (A03-09) : dire une consigne « dans un instant ». Si l'écran est quitté entre-temps (stopSpeaking), elle
// n'est pas dite : avant, la consigne d'un jeu fermé était dite pendant le jeu suivant. Renvoie de quoi l'annuler.
export function direBientot(words, options = {}, ms = 300) {
  const token = queueToken;
  const timer = setTimeout(() => { if (token === queueToken) speak(words, options); }, ms);
  return () => clearTimeout(timer);
}
// Lot AL (A03-06, A03-07) : « await speak(...) » rend COUPE quand le son a été coupé exprès : la suite ne doit pas être dite.
export { COUPE };
// Lot AF : en darija, la vraie voix (Achird) passe avant celle du téléphone. Une phrase qui n'est pas
// enregistrée d'un bloc est dite morceau par morceau (« قيس التصويرة » + « بوط ») avec les sons qui existent.
async function direTexte(words, { lang: demande, rate = RATE, enFrancais = false, duParent = false } = {}) {
  if (!/[\p{L}\p{N}]/u.test(String(words || ''))) return undefined; // Lot AF : un dessin seul ne se lit pas
  const token = queueToken;
  if (!voicesLoaded && getActiveLang() === 'dr') await voicesReady();
  if (token !== queueToken) return undefined;
  const child = getActiveLang();
  const arabe = wantsArabic(child) && !enFrancais;
  const lang = arabe && demande === 'fr' ? undefined : demande;
  const text = lang === 'fr' ? words : arabicText(words, child);
  // Lot AE : un nombre seul n'a pas de lettres ; en darija et en arabe, il est dit par la voix arabe.
  const plain = wantsArabic(child) && !/[A-Za-z\u00C0-\u024F]/.test(text);
  const runs = scriptRuns(text, lang || (text !== words || plain ? 'ar' : 'fr'));
  if (!runs.length) return speakOne(text, lang || (wantsArabic(child) ? 'ar' : 'fr'), rate);
  for (const run of runs) {
    if (arabe && run.lang === 'fr' && !duParent && !texteDuParent(run.text)) { noterFrancais(run.text, child); continue; }
    const dr = child === 'dr' && run.lang !== 'fr';
    const pieces = dr ? morceauxDarija(run.text, darijaFile) : [{ said: run.text, file: null }];
    for (const { said, file } of pieces) {
      if (token !== queueToken) return undefined; // coupé pendant la phrase : la suite n'est pas dite
      if (file && await playUrl(file)) continue;
      if (token !== queueToken) return undefined;
      await speakOne(said, run.lang, rate);
    }
  }
  return undefined;
}

// Prénoms de la famille, cartes et étapes écrites par le parent : ce sont ses mots, ils sont dits tels quels.
const etapesDuParent = new Set();
export const noterEtapesDuParent = (list) => { for (const text of list || []) if (text) etapesDuParent.add(looseText(text)); };
function texteDuParent(text) {
  const noms = nomsDuProfil().map(looseText);
  const mots = looseText(text).split(' ').filter(Boolean);
  if (mots.length && mots.every((mot) => noms.includes(mot))) return true;
  const tout = mots.join(' ');
  return etapesDuParent.has(tout) || cardCatalog.some((card) => looseText(card.fr) === tout);
}
const francaisNonDits = new Set();
export const textesFrancaisNonDits = () => [...francaisNonDits];
function noterFrancais(text, child) {
  if (francaisNonDits.has(text)) return;
  francaisNonDits.add(text);
  logDiagnostic(LOG_TYPES.AUDIO_SILENT, 'missing_arabic_text', { ctx: { lang: child } });
}

// Une seule voix pour tout le texte. 'dr' et 'ar' prennent une voix arabe du téléphone (ar-MA, sinon
// toute voix arabe : sur iPhone, Majed ar-SA), choisie explicitement pour ne pas retomber sur la voix française.
function speakOne(text, lang = 'fr', rate = RATE) {
  const code = lang === 'dr' ? 'ar' : (lang || 'fr');
  const tts = code === 'ar' ? 'ar-MA' : langInfo(code).tts;
  return new Promise((resolve) => {
    // Lot V : la WebView Android n'a pas de speechSynthesis ; l'application native passe par son plugin.
    if (text && !('speechSynthesis' in window) && nativeTtsAvailable()) {
      nativeSpeak(text, { lang: code, tts, rate }).then(() => resolve(), () => resolve());
      return;
    }
    if (!text || !('speechSynthesis' in window)) { resolve(); return; }
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(code);
    utterance.lang = voice ? voice.lang.replace('_', '-') : tts;
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    utterance.volume = 1;
    // Certains Android ne déclenchent jamais onend : on libère la file au bout d'un délai raisonnable.
    const safety = setTimeout(() => done(), 1500 + text.length * 180);
    // Lot AF : certains téléphones ne signalent pas la fin. On regarde aussi si la voix parle encore, pour ne pas faire attendre l'enfant.
    let started = false; let quiet = 0; let since = Date.now();
    const watch = setInterval(() => {
      if (synth.speaking) { started = true; quiet = 0; return; }
      quiet += 1;
      if ((started && quiet > 1) || Date.now() - since > 2500) done();
    }, 150);
    const done = () => { clearTimeout(safety); clearInterval(watch); if (currentUtterance === utterance) currentUtterance = null; resolve(); };
    utterance.onstart = () => { started = true; };
    utterance.onend = done;
    utterance.onerror = done;
    currentUtterance = utterance;
    const go = () => { since = Date.now(); synth.resume(); synth.speak(utterance); };
    const wait = AFTER_CANCEL_MS - (Date.now() - lastCancel);
    if (wait > 0) setTimeout(go, wait); else go();
  });
}

export function recordingFor(card, lang) {
  // v10.7 : la voix amazighe du parent est gardée à part (jamais sur la carte, donc jamais sauvegardée ni synchronisée).
  if (isAmazighLang(lang)) return parentAmazighVoice(lang, card.id);
  return cardAudio(card, lang);
}

// Voix par défaut livrées avec l'app (voix/fr/<id>.mp3, voix/dr/<id>.mp3) : marchent sans voix installée sur le téléphone.
// v9.10 : darija refaite avec la voix OpenAI « shimmer » (consigne accent marocain), fabriquée à l'avance sur le PC (scripts/voix-openai).
// Le français garde Éloïse (edge-tts) : la voix OpenAI lisait certains mots à l'anglaise (« Pain » = douleur).
// Aucune clé dans l'appli. v9.14 : Donner et Chips passent aussi en Shimmer (plus d'exception Mouna). La voix du parent passe toujours avant.
// v9.14 : voix des 7 Amis (voix/fr|dr/ami-<id>-<1|2>.mp3), jouées par playVoiceFile.
// voix/index.json = { fr: { <id>: <texte dit> }, dr: { <id>: <texte dit> } } ; un mot modifié par le parent n'utilise plus le fichier.
let defaultVoices = { fr: {}, dr: {} };
// Lot AE : un texte darija déjà enregistré garde sa vraie voix partout (consigne, réponse, liste), pas seulement sur sa carte.
let darijaByText = new Map();
const bareText = (text) => String(text || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"]/g, ' ').replace(/\s+/g, ' ').trim();
// Lot AF : même mot, autre façon de l'écrire (أ إ آ ا · ى ي · point d'exclamation) : c'est le même son.
const looseText = (text) => bareText(text).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
// Lot AF : l'adresse d'un son darija porte son empreinte. Un son refait change d'adresse : l'ancien, gardé
// dans le téléphone, n'est plus jamais joué à sa place après une mise à jour.
const voiceFile = (lang, id) => {
  const mark = lang === 'dr' ? defaultVoices.h?.[id] : '';
  return `./voix/${lang}/${encodeURIComponent(id)}.mp3${mark ? `?h=${mark}` : ''}`;
};
// Lot AJ : « كُـ », « كِـ » et « ك » ne sont pas le même son. Écrit pareil = ce son-là. Sinon, une syllabe courte
// ne prend jamais le son d'une autre voyelle, ni une lettre seule celui d'une syllabe (« ز » / « زَ »).
let darijaExact = new Map();
const VOYELLES = /[\u064B-\u0652]/;
const exactText = (text) => String(text || '').replace(/[\u0640.,!?:;«»…،؛؟"]/g, ' ').replace(/\s+/g, ' ').trim();
const darijaFile = (text) => {
  const exact = darijaExact.get(exactText(text));
  if (exact) return voiceFile('dr', exact);
  const id = darijaByText.get(bareText(text)) || darijaByText.get(looseText(text));
  if (!id) return null;
  const court = bareText(text).length;
  if (court <= 2 && VOYELLES.test(defaultVoices.dr[id]) && (court === 1 || VOYELLES.test(text))) return null;
  return voiceFile('dr', id);
};
// Lot AK : vrai si tout le texte a sa vraie voix en darija. Un jeu choisit alors une question enregistrée (« ربعة ناقص واحد »), jamais la voix du téléphone.
export const aSaVoix = (text) => !voicesLoaded || getActiveLang() !== 'dr' || morceauxDarija(arabicText(text, 'dr'), darijaFile).every((x) => x.file);
let voicesLoading = null;
let voicesLoaded = false;
export function loadDefaultVoices() {
  if (voicesLoaded) return Promise.resolve();
  voicesLoading = voicesLoading || (async () => {
    try {
      const response = await fetchWithTimeout(`./voix/index.json?v=${APP_VERSION}`); // la liste de cette version, jamais celle d'avant
      if (!response.ok) return;
      defaultVoices = { fr: {}, dr: {}, ...(await response.json()) };
      const list = Object.entries(defaultVoices.dr);
      darijaExact = new Map(list.map(([id, text]) => [exactText(text), id]));
      const parVoyelles = [...list.filter(([, text]) => VOYELLES.test(text)), ...list.filter(([, text]) => !VOYELLES.test(text))]; // le mot sans voyelle écrite gagne
      darijaByText = new Map([...parVoyelles.map(([id, text]) => [looseText(text), id]), ...parVoyelles.map(([id, text]) => [bareText(text), id])]);
      voicesLoaded = true;
    } catch { /* pas de voix par défaut : on garde la voix du téléphone, et on réessaiera au prochain mot */ }
  })().finally(() => { voicesLoading = null; });
  return voicesLoading;
}
// Lot AF : un mot demandé avant l'arrivée de la liste des voix l'attend, au lieu de partir avec la voix du téléphone.
const voicesReady = () => Promise.race([loadDefaultVoices(), new Promise((resolve) => { setTimeout(resolve, 4000); })]);

const spokenText = (card, lang) => (lang === 'dr' ? (card.sayAr || card.ar) : (card.sayFr || card.fr));

export function defaultVoiceUrl(card, lang) {
  if (isAmazighLang(lang)) return null; // v10.7 : pas de voix française livrée pour une carte dite en amazigh
  const key = lang === 'dr' ? 'dr' : 'fr';
  const text = spokenText(card, key);
  if (!text) return null; // Lot AG : sans mot arabe, un fichier qui n'existe pas était demandé
  const ids = [card?.lexicon?.wordId, card?.wordId, card?.id].filter(Boolean);
  for (const id of new Set(ids)) {
    if (defaultVoices[key][id] === text) return voiceFile(key, id);
  }
  return key === 'dr' ? darijaFile(text) : null;
}

// v10.5 : si le son ne part pas (hors ligne), on le relit depuis la copie gardée dans le téléphone.
async function playCachedUrlAsBlob(url, cardId = null) {
  try {
    if (!('caches' in window)) return false;
    const hit = await caches.match(url, { ignoreSearch: true });
    if (!hit || !hit.ok) return false;
    const blob = await hit.blob();
    return blob && blob.size > 0 ? await lireBlob(blob, { cardId }) : false;
  } catch { return false; }
}

// Joue un fichier son ; renvoie false s'il n'a pas pu être lu (pour passer à la voix du téléphone).
// Lot AF : un son pas encore chargé est attendu (Web Audio, donc aussi hors du geste sur iPhone).
// Avant, l'iPhone refusait ce son-là et la voix du téléphone parlait à la place d'Achird.
const SOUND_WAIT_MS = 5000;
async function prepareUrl(url) {
  try {
    const response = await Promise.race([fetchWithTimeout(url), new Promise((resolve) => { setTimeout(() => resolve(null), SOUND_WAIT_MS); })]);
    if (response && response.ok) await decodeVoiceNow(url, await response.arrayBuffer());
  } catch { /* hors ligne : les lecteurs suivants essaient la copie gardée dans le téléphone */ }
}
async function playUrl(url, cardId = null) {
  const token = queueToken;
  if (canUseVoiceBuffers && !bufferReady(url)) {
    const kept = takeVoice(url);
    if (kept && kept.readyState >= 3) { if (await playUrlDirect(url, cardId)) return true; }
    if (!bufferReady(url)) await prepareUrl(url);
    if (token !== queueToken) return true; // l'enfant a touché autre chose : rien à rattraper
  }
  // Lot K ter : si le mp3 est déjà décodé, le son part au doigt (Web Audio).
  const buffered = playVoiceBuffer(url, {
    beforeStart: () => markAudioStart(cardId),
    afterStart: () => recordAudioPlaying(cardId),
  });
  if (buffered) {
    // Un échec de Web Audio repasse au lecteur habituel : jamais de carte muette.
    return buffered.then((ok) => {
      if (ok) return true;
      return playUrlDirect(url, cardId).then((direct) => direct || playCachedUrlAsBlob(url, cardId));
    });
  }
  const ok = await playUrlDirect(url, cardId);
  return ok || playCachedUrlAsBlob(url, cardId);
}

function playUrlDirect(url, cardId = null) {
  return new Promise((resolve) => {
    // Un nouveau toucher coupe le son précédent, même s'il venait de Web Audio.
    stopVoiceBuffer();
    // K4 : le lecteur ouvert d'avance part sans attendre l'initialisation du décodeur.
    const kept = takeVoice(url);
    const audio = kept || new Audio(url);
    if (kept) {
      audio.muted = false;
      try { audio.playbackRate = 1; } catch { /* vitesse par défaut */ }
    }
    currentAudio = audio;
    let started = false;
    let guard = 0;
    const done = (ok) => { clearTimeout(guard); if (currentAudio === audio) currentAudio = null; resolve(ok); };
    guard = setTimeout(() => { if (!started) { audio.pause(); done(false); } }, SOUND_WAIT_MS);
    audio.onplaying = () => {
      started = true; recordAudioPlaying(cardId);
      clearTimeout(guard); guard = setTimeout(() => done(true), (Number.isFinite(audio.duration) ? audio.duration * 1000 : 12000) + 1500);
    };
    audio.onended = () => done(true);
    audio.onerror = () => done(started);
    markAudioStart(cardId);
    audio.play().catch(() => done(false));
  });
}

// v9.14 : joue un fichier son livré avec l'app (voix des Amis). Renvoie false si le fichier manque.
export function playVoiceFile(adresse) {
  const url = wantsArabic(getActiveLang()) ? adresse.replace('/voix/fr/', '/voix/dr/') : adresse; // Lot AG : jamais la voix française par défaut
  stopSpeaking();
  return direDansOrdre(() => playUrl(url), { key: `f|${url}` });
}

// Voix du téléphone : voix arabe pour la darija (si graphie arabe), sinon français.
function sayWithPhoneVoice(card, lang) {
  const arabic = card.sayAr || card.ar;
  if (lang === 'dr' && arabic) return direTexte(arabic, { lang: 'ar' });
  if (lang === 'fr') return direTexte(card.sayFr || card.fr, { lang, enFrancais: true }); // le parent écoute la voix française de la carte
  return direTexte(card.sayFr || card.fr, { duParent: true }); // Lot AE : sans mot arabe sur la carte, speak() cherche le texte en arabe (darija, arabe)
}

// Ordre : 1) voix enregistrée par le parent ; 2) voix par défaut livrée avec l'app ; 3) voix du téléphone.
// sayFr / sayAr : phrase à dire quand elle diffère du mot affiché (ex. « Sœur, ma sœur »).
export function sayCard(card, lang) {
  return direDansOrdre(() => direCarte(card, lang), { key: `c|${lang}|${card.id || card.fr}` });
}
async function direCarte(card, lang) {
  if (!voicesLoaded) await voicesReady();
  // v10.7 : amazigh. 1) voix du parent ; 2) pack vocal installé ; 3) silence. Jamais la voix du téléphone
  // (elle lirait l'amazigh avec un accent faux, et pas du tout le tifinagh). Rien ne part sur internet.
  if (isAmazighLang(lang)) {
    const voice = amazighVoiceFor(lang, card.id);
    if (!voice) { noteAmazighPlay(lang, false, 'sans voix', card.id); return false; }
    return lireBlob(voice, { cardId: card.id, onResult: (ok, why) => noteAmazighPlay(lang, ok, why, card.id) });
  }
  // v10.21 (Lot 1) : ordre du cahier des charges — 1) voix du parent enregistrée pour cette langue,
  // 2) voix par défaut livrée avec l'appli, 3) mot traduit dit par la voix du téléphone (TTS BCP-47
  // exact de la langue, jamais un repli muet vers le français).
  const recording = recordingFor(card, lang);
  if (recording) return lireBlob(recording, { cardId: card.id });
  // v10.22 (Lot 2) : la voix du téléphone dit la forme vocale (Tashkeel arabe), pas le mot affiché.
  // Lot AE : en arabe, une carte ou une étape sans mot dans le lexique est cherchée dans les textes arabes (avant : dite en français).
  if (isExtraLang(lang) && wantsArabic(lang) && !hasWord(card, lang)) { const ar = arabicText(card.fr, lang); return direTexte(ar === card.fr && card.ar ? card.ar : ar, { duParent: true }); }
  if (isExtraLang(lang)) return direTexte(cardSpeechText(card, lang), { lang: hasWord(card, lang) ? lang : 'fr', duParent: true });
  const token = queueToken;
  const url = defaultVoiceUrl(card, lang);
  if (url && await playUrl(url, card.id)) return undefined;
  if (token !== queueToken) return undefined;
  return sayWithPhoneVoice(card, lang);
}

// Fait entendre la voix par défaut d'une carte (fenêtre d'édition), même si une voix est enregistrée.
export const sayDefault = (card, lang) => {
  // v10.7 : en amazigh, la « voix par défaut » est celle du pack vocal installé (sinon rien).
  if (isAmazighLang(lang)) {
    const voice = packAmazighVoice(lang, card.id);
    return voice ? playBlob(voice) : Promise.resolve(false);
  }
  return sayCard({ ...card, audios: {}, audioFr: null, audioDr: null }, lang);
};

// v9.16 : catalogue des cartes (donné par app.js) pour retrouver la carte d'un verbe sous-entendu (« Je veux » + Pain -> Manger).
let cardCatalog = [];
export function setCardCatalog(cards) { cardCatalog = Array.isArray(cards) ? cards : []; }

// Lot S (L S-09) : retrouve la carte CAA d'un mot cible pour utiliser sa voix enregistrée (sayCard),
// sinon la synthèse du téléphone. Aucune voix disponible : le mot reste affiché, rien ne casse.
export function findCardForTarget(targetId, word, cards = []) {
  const keys = [targetId, word].filter((v) => v !== undefined && v !== null && String(v).trim()).map(String);
  if (!keys.length) return null;
  // Lot AD : « facteur » (catalogue des jeux) retrouve aussi la carte « Facteur » (majuscule, accents).
  const wordKey = word !== undefined && word !== null ? normWord(word) : '';
  const pools = [Array.isArray(cards) ? cards : [], Array.isArray(cardCatalog) ? cardCatalog : []];
  for (const pool of pools) {
    const found = pool.find((c) => c && (keys.includes(String(c.id || '')) || keys.includes(String(c.vkey || '')) || keys.includes(String(c.fr || ''))));
    if (found) return found;
  }
  if (wordKey.length >= 2) {
    for (const pool of pools) {
      const found = pool.find((c) => c && c.fr && normWord(c.fr) === wordKey);
      if (found) return found;
    }
  }
  return null;
}
// Lot AD : dit un seul mot de jeu dans la langue de l'enfant (darija du lexique s'il existe, sinon le mot
// tel quel avec la voix de son écriture). Pour les tris et les choix, pas pour les exercices d'épellation.
export function sayWordIn(word, lang = 'fr') {
  const said = spokenWord(word, lang);
  if (said.missing) logDiagnostic(LOG_TYPES.AUDIO_SILENT, 'missing_darija_word', { ctx: { lang } });
  return speak(said.text, said.missing || (wantsArabic(lang) && said.lang === 'fr') ? {} : { lang: said.lang });
}
// Lot AD : sans carte, le mot est dit dans la langue de l'enfant. En darija, le mot darija du lexique
// avec la voix arabe ; s'il manque, le mot français avec la voix française (noté dans le journal).
// Lot AD (voix Shimmer des jeux) : en darija, le mot du jeu passe par sayCard avec l'identifiant « jeu-<id> »,
// donc voix/dr/jeu-<id>.mp3 s'il est livré avec le même mot (voix/index.json), sinon la voix du téléphone.
// Une carte CAA garde la main si sa voix dit déjà ce mot, ou si le parent l'a enregistrée.
export async function sayTargetWord(targetId, word, lang = 'fr', cards = []) {
  const card = findCardForTarget(targetId, word, cards);
  const said = word ? spokenWord(word, lang, targetId) : null;
  const gameId = /^[a-z0-9-]+$/.test(String(targetId || '')) ? `jeu-${targetId}` : '';
  const gameCard = lang === 'dr' && said?.translated && gameId ? { id: gameId, fr: String(word), ar: said.text, audios: {} } : null;
  const cardSaysIt = card && ((card.sayAr || card.ar) === said?.text || recordingFor(card, lang));
  if (gameCard && !cardSaysIt) return sayCard(gameCard, lang);
  if (card) return sayCard(card, lang);
  if (!word) return undefined;
  if (said.missing) logDiagnostic(LOG_TYPES.AUDIO_SILENT, 'missing_darija_word', { ctx: { lang } });
  return speak(said.text, wantsArabic(lang) && said.lang === 'fr' ? {} : { lang: said.lang });
}


// items : [{ card, lang }] — chaque mot garde sa langue (code-switching).
export async function sayCards(items, { onStep } = {}) {
  stopSpeaking();
  const token = queueToken;
  const morphOk = items.length > 1 && items.every((x) => x.lang === 'fr' || x.lang === 'dr');
  let inflected = null;
  if (morphOk) { try { inflected = inflectStrip(items); } catch { inflected = null; } }
  // v9.16.3 : sur iPhone en mode silencieux, la voix du téléphone est coupée (les fichiers sons, eux, passent).
  // Donc ▶ joue toujours les sons des cartes, et glisse le verbe sous-entendu (« je veux » + « manger » + « pain »).
  // La phrase entière bien accordée reste sur le bouton ✨ sous la bande (voix du téléphone).
  const anyRecording = items.some((x) => recordingFor(x.card, x.lang) || defaultVoiceUrl(x.card, x.lang));
  const sameLang = items.length > 1 && items.every((x) => x.lang === items[0].lang);
  if (!anyRecording && sameLang && items[0].lang === 'fr') {
    const natural = buildNaturalSentence(items, 'fr');
    if (natural) {
      if (onStep) onStep(0);
      await speak(natural, { lang: 'fr' });
      if (onStep && token === queueToken) onStep(-1);
      return;
    }
  }
  // Mot par mot (sons enregistrés). v9.16 : on glisse la carte du verbe sous-entendu avant le nom (« bghit » + « nakoul » + « l-khobz »).
  const queue = [];
  items.forEach((item, i) => {
    const t = inflected && inflected.tokens[i];
    const verbCard = t && t.impliedVerbCardId ? cardCatalog.find((c) => c.id === t.impliedVerbCardId) : null;
    if (verbCard) queue.push({ card: verbCard, lang: item.lang, step: i });
    queue.push({ card: item.card, lang: item.lang, step: i });
  });
  for (const q of queue) {
    if (token !== queueToken) return;
    if (onStep) onStep(q.step);
    // v10.40 (Lot 2.3) : chinois, le classificateur se dit avec le nom (« 一 » + « 个苹果 »).
    const clf = q.card === items[q.step].card ? zhClassifierAt(items, q.step) : '';
    if (clf && !recordingFor(q.card, q.lang)) { await speak(`${clf}${cardSpeechText(q.card, q.lang)}`, { lang: 'zh' }); continue; }
    if (clf) await speak(clf, { lang: 'zh' });
    await sayCard(q.card, q.lang);
  }
  if (onStep && token === queueToken) onStep(-1);
}

// Mêmes fonctions sous les noms de l'expression de besoin v3.
export const speakCard = sayCard;
export const speakSequence = (cards, lang, onHighlight) => sayCards(cards.map((card) => ({ card, lang })), { onStep: onHighlight });

// ---------- v7 (Aegon) : Reconnaissance vocale (Web Speech API) + Sélecteur de meilleure voix naturelle ----------
let preferredVoices = { fr: '', ar: '' };
export function setPreferredVoice(lang, name) {
  preferredVoices[lang === 'dr' ? 'ar' : lang] = name || '';
  try { globalThis.KalimatiStorage.setItem('kalimati_voices', JSON.stringify(preferredVoices)); } catch { /* préférence non gardée : la voix par défaut reste utilisée */ }
}
try {
  const saved = JSON.parse(globalThis.KalimatiStorage.getItem('kalimati_voices') || '{}');
  if (saved && typeof saved === 'object') preferredVoices = { ...preferredVoices, ...saved };
} catch { /* préférence illisible : la voix par défaut reste utilisée */ }

export function availableVoices(lang = 'fr') {
  const target = lang === 'dr' ? 'ar' : lang;
  return voices().filter((v) => (target === 'ar' ? v.lang.startsWith('ar') : v.lang.replace('_', '-').startsWith('fr')));
}

// Normalise un mot prononcé pour comparer avec la cible (sans accents ni ponctuation).
const normSpeech = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim();

// v9.7 : message honnête. La reconnaissance de la voix du navigateur (Chrome) passe par les serveurs de Google :
// ce que dit l'enfant part sur internet le temps d'être compris. Kalimati ne garde que le mot reconnu.
export const SPEECH_CLOUD_NOTE = '🌐 Bon à savoir : la reconnaissance automatique passe par Google (Chrome). La voix part sur internet le temps d’être comprise. Sans internet, l’adulte note lui-même.';

// v9.8 : éteinte par défaut. Le parent l'allume dans « Progrès » (réglage « speechCloudAllowed »).
// Tant qu'elle est éteinte, aucun bouton ne l'utilise et aucun son ne part vers Google.
export const SPEECH_SETTING_KEY = 'speechCloudAllowed';
let cloudSpeechAllowed = false;
export function setCloudSpeechAllowed(value) { cloudSpeechAllowed = value === true && isTeamMode(); }
export const isCloudSpeechAllowed = () => cloudSpeechAllowed;
export const browserCanRecognizeSpeech = () => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

export function canRecognizeSpeech() {
  return isTeamMode() && cloudSpeechAllowed && browserCanRecognizeSpeech();
}

// Écoute et transcrit un mot ou une phrase prononcée par l'enfant (renvoie { heard, transcript, match, confidence }).
export function recognizeSpeech({ expected = '', lang = 'fr', timeoutMs = 4500 } = {}) {
  return new Promise((resolve) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || !cloudSpeechAllowed || !isTeamMode()) { resolve({ supported: false, heard: false, transcript: '', match: false }); return; }
    const rec = new SR();
    const arabic = lang === 'dr' || lang === 'ar' || wantsArabic(getActiveLang()); // Lot AE : l'enfant répond en arabe
    rec.lang = arabic ? 'ar-MA' : 'fr-FR';
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    let best = '';
    let matched = false;
    let done = false;
    const target = normSpeech(arabic ? arabicText(expected, getActiveLang()) : expected);
    const finish = (heard) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { rec.stop(); } catch { /* micro déjà arrêté */ }
      resolve({ supported: true, heard, transcript: best, match: matched });
    };
    const timer = setTimeout(() => finish(Boolean(best)), timeoutMs);
    rec.onresult = (event) => {
      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i];
        for (let j = 0; j < res.length; j += 1) {
          const alt = res[j].transcript || '';
          if (!best || alt.length > best.length) best = alt.trim();
          const n = normSpeech(alt);
          if (target && (n === target || n.includes(target) || target.includes(n) && n.length >= 2)) {
            matched = true;
            finish(true);
            return;
          }
        }
      }
    };
    rec.onerror = () => finish(Boolean(best));
    rec.onend = () => finish(Boolean(best));
    try { rec.start(); } catch { finish(false); }
  });
}

// v9.13 : phrase conjuguée et accordée (moteur hors-ligne modules/morphology.js : temps, genre, articles).
// Ancienne méthode (v7) gardée en secours si le moteur ne rend rien.
export function buildNaturalSentence(items, lang = 'fr') {
  if (!items || !items.length) return '';
  const darija = lang === 'dr' || items.every((x) => x.lang === 'dr');
  let inflected = null;
  try { inflected = inflectStrip(items); } catch { inflected = null; }
  if (darija) {
    return (inflected && inflected.sentenceAr) || items.map((x) => x.card.sayAr || x.card.ar || x.card.dr || x.card.fr).join(' ');
  }
  if (inflected && inflected.sentenceFr) return inflected.sentenceFr;
  return legacyNaturalSentence(items);
}

// v9.13 : dit la phrase conjuguée entière (bouton « ✨ » sous la bande). Voix du téléphone.
// Darija : seulement si le téléphone a une voix arabe. Sinon on renvoie false et l'appelant rejoue les mots un par un (fichiers sons).
export async function sayNaturalSentence({ sentenceFr = '', sentenceAr = '', sentenceExtra = '', extraLang = null, lang = 'fr', cards = [], tense = 'present' } = {}) {
  // v10.7 : pas de voix du téléphone en amazigh : l'appelant rejoue les mots un par un (voix du parent ou du pack).
  if (isAmazighLang(lang)) return false;
  // Lot AL (A08-09, A03-10) : en anglais, espagnol, arabe…, la phrase affichée est aussi la phrase dite ; avant, la voix
  // disait la phrase française (ou rien en arabe). Une carte enregistrée par le parent, ou un compteur chinois
  // (« 一个苹果 ») ou un mot sans traduction : l'appelant dit les cartes une par une, dans leur langue.
  if (extraLang) {
    if (!sentenceExtra || cards.some(({ card }, i) => !card || recordingFor(card, extraLang) || !hasWord(card, extraLang) || zhClassifierAt(cards, i))) return false;
    stopSpeaking();
    await speak(sentenceExtra, { lang: extraLang, duParent: true });
    return true;
  }
  if (lang === 'dr') {
    if (!sentenceAr || !arabicVoiceLikely()) return false;
    // Lot AG : phrase égale aux cartes mises bout à bout, avec un morceau sans son : l'appelant dit les cartes une par une
    // (vraie voix), au lieu de donner toute la phrase à la voix du téléphone.
    const mots = cards.map(({ card }) => (card && (card.sayAr || card.ar)) || '').join(' ');
    // Lot AK : un verbe ou un mot accordé sans enregistrement (« كناكل »), et chaque carte a sa vraie voix : même choix.
    // Au présent seulement : au passé et au futur, les cartes seules ne diraient plus le moment choisi.
    const vraieVoix = tense === 'present' && cards.length > 0 && cards.every(({ card }) => card && (recordingFor(card, lang) || defaultVoiceUrl(card, lang)));
    if ((vraieVoix || looseText(mots) === looseText(sentenceAr)) && morceauxDarija(sentenceAr, darijaFile).some((x) => !x.file)) return false;
    stopSpeaking();
    await speak(sentenceAr, { lang: 'ar' });
    return true;
  }
  if (!sentenceFr) return false;
  stopSpeaking();
  await speak(sentenceFr, { lang: 'fr' });
  return true;
}

function legacyNaturalSentence(items) {
  const words = items.map((x) => {
    const c = x.card;
    if (c.id === 'c-personnes-moi') return 'Je';
    return (c.sayFr || c.fr || '').trim();
  });
  return words.join(' ')
    .replace(/\bJe\s+Je veux\b/gi, 'Je veux')
    .replace(/\b(Je veux)\s+(Manger|Boire|Jouer|Courir|Donner|Couper|Sauter|Laver|Dessiner|Ouvrir|Lire|Écrire|Regarder|Écouter|Dormir)\b/gi, (_, a, b) => `${a} ${b.toLowerCase()}`)
    .replace(/\b(Je veux)\s+(Pain|Riz|Fromage|Jus|Lait|Chocolat|Gâteau|Biscuit)\b/gi, (_, a, b) => `${a} du ${b.toLowerCase()}`)
    .replace(/\b(Je veux)\s+(Eau)\b/gi, "Je veux de l'eau")
    .replace(/\b(Je veux)\s+(Pomme|Banane|Poupée|Tablette|Balançoire|Musique)\b/gi, (_, a, b) => `${a} la ${b.toLowerCase()}`)
    .replace(/\b(Je veux)\s+(Ballon)\b/gi, 'Je veux le ballon');
}
