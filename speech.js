// Fait parler une carte : voix enregistrée par le parent d'abord, puis voix du téléphone.
// Voix lente (0,85), darija lue avec une voix arabe si la graphie arabe existe, phrases mélangeant FR et darija.

import './modules/storage.js';
import { langInfo, isExtraLang, isAmazighLang, cardSpeechText, hasWord, zhClassifierAt } from './modules/languages.js';
import { voices, pickVoice, hasArabicVoice } from './modules/voix-telephone.js';
import { cardAudio } from './data.js';
import { inflectStrip, moiDejaDit } from './modules/morphology.js';
import { amazighVoiceFor, amazighVoicesReady, parentAmazighVoice, packAmazighVoice } from './modules/voice-packs.js';
import { logDiagnostic, LOG_TYPES } from './modules/error-log.js';
import { markAudioStart, recordAudioPlaying } from './modules/startup-timing.js';
import { isTeamMode } from './modules/network-policy.js';
import { fetchWithTimeout } from './modules/net-fetch.js';
import { takeVoice, forgetVoice } from './modules/voice-ready.js';
import { playVoiceBuffer, playBlobBuffer, stopVoiceBuffer, bufferReady, decodeVoiceNow, canUseVoiceBuffers, sessionMicro } from './modules/voice-audio.js';
import { direDansOrdre, viderFile, estBravo, prolonger, surSonBloque, COUPE } from './modules/file-voix.js'; // Lot AF : un son après l'autre, le mot puis le bravo
import { nativeTtsAvailable, nativeSpeak, nativeStopSpeaking } from './modules/native-bridge.js'; // Lot V : voix de l'appli iOS / Android
import { scriptRuns, spokenWord, darijaOf } from './modules/word-lang.js'; // Lot AD : chaque écriture a sa voix
import { noteDe, sansDessins } from './modules/texte-dit.js'; // Lot AL : la langue des textes traduits, sans leurs dessins
import { morceauxDarija, nomsDuProfil } from './modules/morceaux-darija.js'; // Lot AF : la vraie voix, phrase entière ou morceaux
import { cardCatalog, setCardCatalog, findCardForTarget } from './modules/carte-du-mot.js';
import { APP_VERSION } from './modules/version.js';
import { getActiveLang } from './modules/section-i18n.js';
import { arabicText, wantsArabic } from './modules/ecran-arabe.js'; // Lot AE : plus de français en darija ni en arabe
import { formesDites } from './modules/phrase-enfant.js';
import { aSonPropre, carteDuMot, sonReserve } from './modules/sons-par-carte.js'; // 11.07 : « جدي » papi / chevreau, « شعر » cheveux / poésie

const RATE = 0.85;
// Sur Android (Chrome), une phrase lancée juste après cancel() est perdue : on attend un court instant.
// Jamais sur iPhone / iPad : Safari n'accepte la voix que si elle part directement du toucher.
const IS_ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
const AFTER_CANCEL_MS = IS_ANDROID ? 150 : 0;
let currentAudio = null;
let finirLecteur = null; // Lot AL (A03-02, A03-35) : termine la lecture du lecteur audio en cours et sa minuterie
let queueToken = 0; // change à chaque son coupé
let arrets = 0; // change à chaque stopSpeaking() : une suite commencée avant ne continue pas
let lastCancel = 0;
let currentUtterance = null; // gardée ici : Android peut effacer une phrase en cours si plus rien ne la référence

export function stopSpeaking() {
  arrets += 1;
  viderFile(); // Lot AF : rien de ce qui attendait ne sera dit
  couperSon();
}
// Un son qui ne donne plus signe de vie : la file (file-voix.js) le fait couper ici avant de passer au suivant.
surSonBloque(() => { logDiagnostic(LOG_TYPES.AUDIO_SILENT, 'sound_stuck', { module: 'speech.js', sev: 'warn' }); couperSon(); });

function couperLecteur() {
  const finir = finirLecteur;
  finirLecteur = null;
  if (currentAudio) currentAudio.pause();
  currentAudio = null;
  if (finir) finir();
}
function couperSon() {
  queueToken += 1;
  // Lot K ter : coupe aussi le son Web Audio, quel que soit le chemin qui l'a lancé.
  stopVoiceBuffer();
  couperLecteur();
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
  const token = queueToken;
  const buffered = playBlobBuffer(blob, {
    rate,
    afterStart: (ms, entendu) => {
      prolonger(ms);
      if (entendu) recordAudioPlaying(cardId);
      if (onResult) onResult(true, '');
    },
  });
  if (buffered) {
    // Le décodage ou le démarrage Web Audio a échoué : on repasse au lecteur habituel, pour ne jamais rendre muette une voix qui jouait avant. Sauf si l'enfant a touché autre chose entre-temps.
    return buffered.then((ok) => (ok || token !== queueToken ? true : playBlobElement(blob, { rate, onResult, cardId })));
  }
  return playBlobElement(blob, { rate, onResult, cardId });
}

// Chemin historique : lecteur HTMLAudioElement (Chrome sans window.caches, iPhone sans AudioSession).
function playBlobElement(blob, { rate = 1, onResult = null, cardId = null } = {}) {
  return new Promise((resolve) => {
    stopVoiceBuffer();
    couperLecteur();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.playbackRate = rate;
    currentAudio = audio;
    let settled = false;
    let parti = false;
    const coupe = () => done(true);
    finirLecteur = coupe;
    // Un lecteur qui ne démarre pas laisse la main à la voix livrée, au lieu d'un silence.
    const garde = setTimeout(() => { if (!parti) { audio.pause(); done(false, 'play_timeout'); } }, SOUND_WAIT_MS);
    const done = (ok = true, why = '') => {
      if (settled) return;
      settled = true;
      clearTimeout(garde);
      URL.revokeObjectURL(url);
      if (finirLecteur === coupe) finirLecteur = null;
      if (currentAudio === audio) currentAudio = null;
      // Un son coupé par un autre toucher (AbortError) n'est pas un échec.
      if (onResult && !ok && why !== 'AbortError') onResult(false, why);
      resolve(ok);
    };
    audio.onplaying = () => { parti = true; recordAudioPlaying(cardId); };
    audio.ontimeupdate = () => prolonger(); // la durée d'un enregistrement est souvent inconnue : tant qu'il avance, on attend
    audio.onended = () => done(true);
    audio.onerror = () => done(parti, `illisible ${audio.error ? audio.error.code : ''}`.trim());
    let started;
    try { started = audio.play(); } catch (err) { done(false, err && err.name ? err.name : 'play'); return; }
    if (started && typeof started.then === 'function') {
      started.then(() => { parti = true; if (onResult) onResult(true, ''); }, (err) => done(false, err && err.name ? err.name : 'play'));
    } else { parti = true; if (onResult) onResult(true, ''); }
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
// Lot AL : garder: true = jamais oublié quand l'enfant touche très vite (les nombres d'un compte, A03-18) ;
// cle = ce qui distingue deux gestes qui disent le même texte (« با » posé deux fois, A03-19).
export function speak(words, { lang, rate = RATE, bravo = estBravo(words), enFrancais = false, duParent = false, garder = false, cle = '' } = {}) {
  return direDansOrdre(() => direTexte(words, { lang, rate, enFrancais, duParent }), { key: `t|${lang || ''}|${rate}|${words}|${cle}`, bravo, garder });
}
// Lot AL (A03-09) : dire une consigne « dans un instant ». Si l'écran est quitté entre-temps (stopSpeaking), elle
// n'est pas dite : avant, la consigne d'un jeu fermé était dite pendant le jeu suivant. Renvoie de quoi l'annuler.
export function direBientot(words, options = {}, ms = 300) {
  const token = arrets;
  const timer = setTimeout(() => { if (token === arrets) speak(words, options); }, ms);
  return () => clearTimeout(timer);
}
// Lot AL (A03-06, A03-07) : « await speak(...) » rend COUPE quand le son a été coupé exprès : la suite ne doit pas être dite.
export { COUPE };
// Lot AF : en darija, la vraie voix (Achird) passe avant celle du téléphone. Une phrase qui n'est pas
// enregistrée d'un bloc est dite morceau par morceau (« قيس التصويرة » + « بوط ») avec les sons qui existent. Enregistrée d'un bloc, elle n'est jamais coupée, même avec « D.1 » au milieu.
// evite : adresse d'un son qui vient d'échouer sur la carte ; il n'est pas attendu une deuxième fois.
async function direTexte(dit, { lang: demandee, rate = RATE, enFrancais = false, duParent = false, evite = null } = {}) {
  if (!/[\p{L}\p{N}]/u.test(String(dit || ''))) return undefined; // Lot AF : un dessin seul ne se lit pas
  const token = queueToken;
  if (!voicesLoaded && getActiveLang() === 'dr') await voicesReady();
  if (token !== queueToken) return undefined;
  const child = getActiveLang();
  const { words, demande } = enFrancais || duParent ? { words: dit, demande: demandee } : langueDite(dit, demandee, child);
  const arabe = wantsArabic(child) && !enFrancais;
  const lang = arabe && demande === 'fr' ? undefined : demande;
  const traduit = lang === 'fr' ? words : arabicText(words, child), text = sansDessins(traduit); // seule porte vers la voix du téléphone : elle décrirait le dessin
  // Lot AE : un nombre seul n'a pas de lettres ; en darija et en arabe, il est dit par la voix arabe.
  const plain = wantsArabic(child) && !LETTRE_LATINE.test(text);
  const runs = child === 'dr' && lang !== 'fr' && darijaFile(text) ? [{ text, lang: 'ar' }] : scriptRuns(text, lang || (traduit !== words || plain ? 'ar' : 'fr'));
  if (!runs.length) return speakOne(text, lang || (wantsArabic(child) ? 'ar' : 'fr'), rate);
  for (const run of runs) {
    if (arabe && run.lang === 'fr' && !duParent && !texteDuParent(run.text)) { noterFrancais(run.text, child); continue; }
    const dr = child === 'dr' && run.lang !== 'fr';
    const pieces = dr ? morceauxDarija(run.text, darijaFile) : [{ said: run.text, file: run.lang === 'fr' && child !== 'dr' && child !== 'ar' ? francaisFile(run.text) : null }];
    for (const { said, file } of pieces) {
      if (token !== queueToken) return undefined; // coupé pendant la phrase : la suite n'est pas dite
      if (file && file !== evite && await playUrl(file, null, rate)) continue;
      if (token !== queueToken) return undefined;
      await speakOne(said, run.lang, rate);
    }
  }
  return undefined;
}

// Lot AL (A03-30, A03-31) : le texte affiché est aussi le texte dit. Les traductions notent la langue de ce qu'elles rendent.
//   Darija en lettres latines : « Wri li » est dit avec le son de « وري لي » ; un texte sans jumeau garde la règle d'avant.
//   Anglais, espagnol… : un texte traduit prend la voix de l'enfant, une consigne restée en français la voix française.
const LATIN = 'A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u024F'; // sans × ni ÷ (A19-40)
const LETTRE_LATINE = new RegExp(`[${LATIN}]`);
const MOTS_LATINS = new RegExp(`[${LATIN}](?:[${LATIN}'’ -]*[${LATIN}])?`, 'g');
function langueDite(words, demande, child) {
  if (child === 'dr' && !wantsArabic(child)) {
    const note = noteDe(words);
    if (!note?.jumeau) {
      // Un nombre seul et « Bravo ! » n'ont pas d'écriture française à respecter : la vraie voix, comme en lettres arabes.
      if (!/\p{L}/u.test(words)) return { words, demande: 'ar' };
      return /^\s*bravo[\s!.]*$/i.test(words) ? { words: 'برافو', demande: 'ar' } : { words, demande };
    }
    const mot = (latin) => (note.mots && (noteDe(latin)?.jumeau || darijaOf(latin)?.ar)) || latin;
    return { words: note.jumeau.replace(MOTS_LATINS, mot), demande: 'ar' };
  }
  if (isExtraLang(child) && child !== 'ar' && (!demande || demande === 'fr' || demande === child)) {
    const note = noteDe(words);
    if (note) return { words, demande: note.lang };
    if (!demande && !/\p{L}/u.test(words)) return { words, demande: child }; // un nombre seul se dit dans la langue de l'enfant
  }
  return { words, demande };
}

// Prénoms de la famille, cartes et étapes écrites par le parent : ce sont ses mots, ils sont dits tels quels.
const etapesDuParent = new Set();
export const noterEtapesDuParent = (list) => { for (const text of list || []) if (text) etapesDuParent.add(looseText(text).toLowerCase()); };
function texteDuParent(text) {
  const simple = (t) => looseText(t).toLowerCase(); // « adam » dit par un jeu de lettres est bien le prénom « Adam » (A14-03)
  const mots = simple(text).split(' ').filter(Boolean);
  const noms = nomsDuProfil().map(simple);
  if (mots.length && mots.every((mot) => noms.includes(mot))) return true;
  const tout = mots.join(' ');
  return etapesDuParent.has(tout) || cardCatalog().some((card) => simple(card.fr) === tout);
}
const francaisNonDits = new Set();
// La liste des textes restés en français, donc pas dits : lue par les contrôles (tools/), pour les traduire.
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
  const jeton = queueToken;
  // Temps largement compté pour dire ce texte (un signe chinois est une syllabe entière).
  const limite = 1500 + String(text || '').length * 180 + (String(text || '').match(/[\u3040-\u30FF\u4E00-\u9FFF]/g) || []).length * 250;
  return new Promise((resolve) => {
    // Lot V : la WebView Android n'a pas de speechSynthesis ; l'application native passe par son plugin.
    if (text && !('speechSynthesis' in window) && nativeTtsAvailable()) {
      // Lot AL (A03-38) : le moteur a un temps limité (le premier mot attend son démarrage), et un échec est noté.
      const attente = limite + 4000;
      const noter = (quoi) => logDiagnostic(LOG_TYPES.AUDIO_SILENT, quoi, { module: 'speech.js', ctx: { lang: code } });
      const borne = setTimeout(() => { if (jeton === queueToken) { nativeStopSpeaking(); noter('native_voice_stuck'); } resolve(); }, attente);
      const fini = (ok) => { clearTimeout(borne); if (ok === false && jeton === queueToken) noter('missing_native_voice'); resolve(); };
      prolonger(attente);
      nativeSpeak(text, { lang: code, tts, rate }).then(fini, () => fini(false));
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
    // Lot AL (A03-17) : si la voix parle encore à ce moment-là, elle est coupée : le mot suivant ne part jamais par-dessus.
    const safety = setTimeout(() => {
      if (jeton === queueToken && synth.speaking) { synth.cancel(); lastCancel = Date.now(); }
      done();
    }, limite);
    prolonger(limite);
    // Lot AF : certains téléphones ne signalent pas la fin. On regarde aussi si la voix parle encore, pour ne pas faire attendre l'enfant.
    let started = false; let quiet = 0; let since = Date.now();
    const watch = setInterval(() => {
      if (jeton !== queueToken) { done(); return; } // coupé
      if (synth.speaking) { started = true; quiet = 0; return; }
      quiet += 1;
      if ((started && quiet > 1) || Date.now() - since > 2500) done();
    }, 150);
    const done = () => { clearTimeout(safety); clearInterval(watch); if (currentUtterance === utterance) currentUtterance = null; resolve(); };
    utterance.onstart = () => { started = true; };
    utterance.onend = done;
    utterance.onerror = done;
    currentUtterance = utterance;
    // Lot AL (A03-21) : sur Android la phrase attend un instant. Coupée pendant ce temps, elle ne part plus.
    const go = () => { if (jeton !== queueToken) { done(); return; } since = Date.now(); synth.resume(); synth.speak(utterance); };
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
// Darija : voix Achird (Gemini), choisie par Aziz, depuis le 22/12/2026, fabriquée à l'avance sur le PC. Français : Éloïse (edge-tts).
// Aucune clé dans l'appli. La voix du parent passe toujours avant.
// v9.14 : voix des 7 Amis (voix/fr|dr/ami-<id>-<1|2>.mp3), jouées par playVoiceFile.
// voix/index.json = { fr: { <id>: <texte dit> }, dr: { <id>: <texte dit> } } ; un mot modifié par le parent n'utilise plus le fichier.
let defaultVoices = { fr: {}, dr: {} };
// Lot AE : un texte darija déjà enregistré garde sa vraie voix partout (consigne, réponse, liste), pas seulement sur sa carte.
let darijaByText = new Map();
const bareText = (text) => sansDessins(text || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"]/g, ' ').replace(/\s+/g, ' ').trim();
// Lot AF : même mot, autre façon de l'écrire (أ إ آ ا · ى ي · point d'exclamation) : c'est le même son.
const looseText = (text) => bareText(text).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
// Lot AF : l'adresse d'un son porte son empreinte. Un son refait change d'adresse : l'ancien, gardé
// dans le téléphone, n'est plus jamais joué à sa place après une mise à jour.
// Lot AL (A03-11) : pareil pour le français (« hf », écrit par tools/empreintes-voix.mjs). Même règle dans sw.js (voiceFiles).
const voiceFile = (lang, id) => {
  const mark = (lang === 'dr' ? defaultVoices.h : defaultVoices.hf)?.[id];
  return `./voix/${lang}/${encodeURIComponent(id)}.mp3${mark ? `?h=${mark}` : ''}`;
};
// Lot AJ : « كُـ », « كِـ » et « ك » ne sont pas le même son. Écrit pareil = ce son-là. Sinon, une syllabe courte
// ne prend jamais le son d'une autre voyelle, ni une lettre seule celui d'une syllabe (« ز » / « زَ »).
let darijaExact = new Map();
const VOYELLES = /[\u064B-\u0652]/;
const exactText = (text) => sansDessins(text || '').replace(/[\u0640.,!?:;«»…،؛؟"]/g, ' ').replace(/\s+/g, ' ').trim();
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
const aUnSon = (texte, lang) => (lang === 'dr' ? getActiveLang() === 'dr' && morceauxDarija(texte, darijaFile).every((x) => x.file) : !wantsArabic(getActiveLang()) && Boolean(francaisFile(texte)));
// Lot AL (A03-12) : en français aussi, un mot enregistré garde sa voix partout (jeu, carte du lexique), pas seulement sur sa carte.
let francaisByText = new Map();
const cleFrancaise = (text) => bareText(String(text || '').replace(/[’‘]/g, "'")).toLowerCase();
const francaisFile = (text) => { const id = francaisByText.get(cleFrancaise(text)); return id ? voiceFile('fr', id) : null; };
let voicesLoading = null;
let voicesLoaded = false;
export function loadDefaultVoices() {
  if (voicesLoaded) return Promise.resolve();
  voicesLoading = voicesLoading || (async () => {
    try {
      const response = await fetchWithTimeout(`./voix/index.json?v=${APP_VERSION}`); // la liste de cette version, jamais celle d'avant
      if (!response.ok) return;
      defaultVoices = { fr: {}, dr: {}, ...(await response.json()) };
      const list = Object.entries(defaultVoices.dr).filter(([id]) => !sonReserve(id)).sort(([a], [b]) => a.startsWith('c-') - b.startsWith('c-')); // 11.07 : le mot seul prend le son de la carte de départ
      darijaExact = new Map(list.map(([id, text]) => [exactText(text), id]));
      francaisByText = new Map(Object.entries(defaultVoices.fr).map(([id, text]) => [cleFrancaise(text), id]));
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
  return key === 'dr' ? darijaFile(text) : francaisFile(text);
}

// v10.5 : si le son ne part pas (hors ligne), on le relit depuis la copie du téléphone. 11.07 : ce son-là, jamais une ancienne version du même mot.
async function playCachedUrlAsBlob(url, cardId = null, lire = lireBlob) {
  const token = queueToken;
  try {
    if (!('caches' in window)) return false;
    const hit = await caches.match(url, { ignoreSearch: !/[?&]h=/.test(url) });
    if (!hit || !hit.ok) return false;
    const blob = await hit.blob();
    if (token !== queueToken) return true; // l'enfant a touché autre chose pendant la lecture du fichier
    return blob && blob.size > 0 ? await lire(blob, { cardId }) : false;
  } catch { return false; }
}

// Joue un fichier son ; renvoie false s'il n'a pas pu être lu (pour passer à la voix du téléphone).
// Lot AF : un son pas encore chargé est attendu (Web Audio, donc aussi hors du geste sur iPhone).
// Avant, l'iPhone refusait ce son-là et la voix du téléphone parlait à la place d'Achird.
const SOUND_WAIT_MS = 5000;
async function prepareUrl(url) {
  const charger = async () => {
    const response = await fetchWithTimeout(url);
    if (response && response.ok) await decodeVoiceNow(url, await response.arrayBuffer());
  };
  // La limite couvre tout le téléchargement, pas seulement son début (A04-20).
  try { await Promise.race([charger(), new Promise((resolve) => { setTimeout(resolve, SOUND_WAIT_MS); })]); } catch { /* hors ligne : les lecteurs suivants essaient la copie gardée dans le téléphone */ }
}
// Lot AL (A03-16) : « 🐢 Plus lent » ralentit aussi un son enregistré. Seulement les demandes vraiment lentes ; la hauteur de
// la voix ne change pas (Web Audio la rendrait grave, donc lecteur audio). S'il est refusé, le son part à sa vitesse normale.
const RATE_LENT = 0.7;
let lecteurLent = null; // toujours le même : sur iPhone, un lecteur déjà lancé par un toucher peut rejouer sans toucher
function lecteurRalenti(url, vitesse) {
  lecteurLent = lecteurLent || new Audio();
  lecteurLent.preservesPitch = true;
  lecteurLent.webkitPreservesPitch = true;
  lecteurLent.defaultPlaybackRate = vitesse;
  lecteurLent.src = url;
  lecteurLent.playbackRate = vitesse;
  return lecteurLent;
}
// Lot AL (A03-01) : après chaque essai, si l'enfant a touché autre chose, il n'y a rien à rattraper. Avant, le son coupé
// était relu depuis la copie du téléphone, par-dessus le mot suivant.
async function playUrl(url, cardId = null, rate = RATE) {
  const token = queueToken;
  const coupe = () => token !== queueToken;
  if (rate <= RATE_LENT && (await playUrlDirect(url, cardId, Math.max(0.6, rate / RATE)) || coupe())) return true;
  if (canUseVoiceBuffers && !bufferReady(url)) {
    const kept = takeVoice(url);
    if (kept && kept.readyState >= 3 && (await playUrlDirect(url, cardId) || coupe())) return true;
    if (!bufferReady(url)) await prepareUrl(url);
    if (coupe()) return true;
  }
  // Lot K ter : si le mp3 est déjà décodé, le son part au doigt (Web Audio).
  const buffered = playVoiceBuffer(url, {
    afterStart: (ms, entendu) => { prolonger(ms); if (entendu) recordAudioPlaying(cardId); },
  });
  if (buffered && (await buffered || coupe())) return true;
  // Un échec de Web Audio (décodeur, audio endormi) repasse au lecteur habituel, puis à la copie gardée : jamais de carte muette.
  if (await playUrlDirect(url, cardId) || coupe()) return true;
  return playCachedUrlAsBlob(url, cardId, buffered ? playBlobElement : lireBlob);
}

// vitesse < 1 : lecture ralentie.
function playUrlDirect(url, cardId = null, vitesse = 1) {
  return new Promise((resolve) => {
    const token = queueToken;
    // Un nouveau toucher coupe le son précédent, même s'il venait de Web Audio.
    stopVoiceBuffer();
    couperLecteur();
    // K4 : le lecteur ouvert d'avance part sans attendre l'initialisation du décodeur.
    const kept = vitesse < 1 ? null : takeVoice(url);
    const audio = vitesse < 1 ? lecteurRalenti(url, vitesse) : (kept || new Audio(url));
    if (kept) {
      audio.muted = false;
      try { audio.playbackRate = 1; } catch { /* vitesse par défaut */ }
    }
    currentAudio = audio;
    let started = false;
    let settled = false;
    let guard = 0;
    let vu = 0;
    // Lot AL (A03-02) : un son coupé ferme sa minuterie. Avant, elle se déclenchait pendant le son suivant du même lecteur.
    const fermer = () => {
      if (settled) return false;
      settled = true;
      clearTimeout(guard);
      if (finirLecteur === coupe) finirLecteur = null;
      if (currentAudio === audio) currentAudio = null;
      return true;
    };
    const done = (ok) => { if (fermer()) resolve(ok); };
    const coupe = () => done(true);
    finirLecteur = coupe;
    // Lot AL (A03-33) : un lecteur ouvert d'avance sans réseau reste cassé. On l'oublie et on essaie une fois avec un lecteur neuf.
    const echec = (pourquoi) => {
      if (!kept || started || token !== queueToken || /^(Abort|NotAllowed)Error$/.test(pourquoi)) { done(started); return; }
      if (!fermer()) return;
      forgetVoice(url);
      resolve(playUrlDirect(url, cardId));
    };
    // La fin n'est pas signalée : tant que le son avance, on l'attend ; sinon on le coupe, pour que le suivant ne le couvre pas.
    const finPrevue = () => {
      if (!audio.paused && audio.currentTime > vu) { vu = audio.currentTime; prolonger(); guard = setTimeout(finPrevue, 1500); return; }
      audio.pause();
      done(true);
    };
    guard = setTimeout(() => { if (!started) { audio.pause(); if (kept) forgetVoice(url); done(false); } }, SOUND_WAIT_MS);
    audio.onplaying = () => {
      started = true; recordAudioPlaying(cardId);
      const ms = (Number.isFinite(audio.duration) ? audio.duration * 1000 : 12000) / vitesse;
      prolonger(ms);
      clearTimeout(guard); guard = setTimeout(finPrevue, ms + 1500);
    };
    audio.onended = () => done(true);
    audio.onerror = () => echec('');
    try { Promise.resolve(audio.play()).catch((err) => echec(err && err.name ? err.name : '')); } catch (err) { echec(err && err.name ? err.name : ''); }
  });
}

// v9.14 : joue un fichier son livré avec l'app (voix des Amis). Rend false si le fichier n'a pas pu être lu, COUPE s'il a été
// coupé exprès : dans ce cas l'appelant ne redit rien.
export function playVoiceFile(adresse) {
  const url = wantsArabic(getActiveLang()) ? adresse.replace('/voix/fr/', '/voix/dr/') : adresse; // Lot AG : jamais la voix française par défaut
  stopSpeaking();
  return direDansOrdre(() => playUrl(url), { key: `f|${url}` });
}

// Voix du téléphone : voix arabe pour la darija (si graphie arabe), sinon français. evite : le son livré qui vient d'échouer.
function sayWithPhoneVoice(card, lang, evite = null) {
  const arabic = card.sayAr || card.ar;
  if (lang === 'dr' && arabic) return direTexte(arabic, { lang: 'ar', evite });
  if (lang === 'fr') return direTexte(card.sayFr || card.fr, { lang, enFrancais: true, evite }); // le parent écoute la voix française de la carte
  return direTexte(card.sayFr || card.fr, { duParent: true, evite }); // Lot AE : sans mot arabe sur la carte, speak() cherche le texte en arabe (darija, arabe)
}

// Ordre : 1) voix enregistrée par le parent ; 2) voix par défaut livrée avec l'app ; 3) voix du téléphone.
// sayFr / sayAr : phrase à dire quand elle diffère du mot affiché (ex. « Sœur, ma sœur »).
export function sayCard(card, lang) {
  return direDansOrdre(() => direCarte(card, lang), { key: `c|${lang}|${card.id || card.fr}` });
}
async function direCarte(card, lang) {
  const token = queueToken;
  // Lot AL (A03-39) : le délai se compte depuis le toucher (le tour de la carte), attente du téléchargement comprise.
  const cardId = card.id;
  markAudioStart(cardId);
  // v10.7 : amazigh. 1) voix du parent ; 2) pack vocal installé ; 3) silence. Jamais la voix du téléphone
  // (elle lirait l'amazigh avec un accent faux, et pas du tout le tifinagh). Rien ne part sur internet.
  if (isAmazighLang(lang)) {
    await amazighVoicesReady(lang); // Lot AL (A03-22) : les voix pas encore en mémoire sont attendues, au lieu d'un silence
    if (token !== queueToken) return undefined;
    const voice = amazighVoiceFor(lang, card.id);
    if (!voice) { noteAmazighPlay(lang, false, 'sans voix', card.id); return false; }
    return lireBlob(voice, { cardId: card.id, onResult: (ok, why) => noteAmazighPlay(lang, ok, why, card.id) });
  }
  if (!voicesLoaded) await voicesReady();
  if (token !== queueToken) return undefined; // coupée pendant l'attente de la liste des voix
  // v10.21 (Lot 1) : ordre du cahier des charges — 1) voix du parent enregistrée pour cette langue,
  // 2) voix par défaut livrée avec l'appli, 3) mot traduit dit par la voix du téléphone (TTS BCP-47
  // exact de la langue, jamais un repli muet vers le français).
  const recording = recordingFor(card, lang);
  if (recording) {
    const ok = recording.size === 0 ? false : await lireBlob(recording, { cardId: card.id });
    if (ok !== false || token !== queueToken) return ok;
    // Lot AL (A08-06) : un enregistrement vide ou illisible ne rend plus la carte muette. La suite dit la voix livrée.
    logDiagnostic(LOG_TYPES.AUDIO_SILENT, 'recording_unreadable', { cardId, ctx: { lang } });
  }
  // v10.22 (Lot 2) : la voix du téléphone dit la forme vocale (Tashkeel arabe), pas le mot affiché.
  // Lot AE : en arabe, une carte ou une étape sans mot dans le lexique est cherchée dans les textes arabes (avant : dite en français).
  if (isExtraLang(lang) && wantsArabic(lang) && !hasWord(card, lang)) { const mot = cardSpeechText(card, lang); const ar = mot === card.fr ? arabicText(mot, lang) : mot; return direTexte(ar === card.fr && card.ar ? card.ar : ar, { duParent: true }); }
  if (isExtraLang(lang)) return direTexte(cardSpeechText(card, lang), { lang: hasWord(card, lang) ? lang : 'fr', duParent: true });
  const url = defaultVoiceUrl(card, lang);
  if (url && await playUrl(url, card.id)) return undefined;
  if (token !== queueToken) return undefined;
  return sayWithPhoneVoice(card, lang, url);
}

// Fait entendre la voix par défaut d'une carte (fenêtre d'édition), même si une voix est enregistrée.
export const sayDefault = (card, lang) => {
  // v10.7 : en amazigh, la « voix par défaut » est celle du pack vocal installé (sinon rien).
  if (isAmazighLang(lang)) {
    return direDansOrdre(async () => {
      const token = queueToken;
      await amazighVoicesReady(lang);
      const voice = token === queueToken ? packAmazighVoice(lang, card.id) : null;
      return voice ? lireBlob(voice) : false;
    });
  }
  return sayCard({ ...card, audios: {}, audioFr: null, audioDr: null }, lang);
};

// v9.16 : le catalogue des cartes et la recherche d'une carte par son mot sont dans carte-du-mot.js (plafond de 800 lignes).
export { setCardCatalog, findCardForTarget };
// Lot AD : dit un seul mot de jeu dans la langue de l'enfant (darija du lexique s'il existe, sinon le mot
// tel quel avec la voix de son écriture). Pour les tris et les choix, pas pour les exercices d'épellation.
// Lot AL (A03-31) : dans les 8 autres langues, un mot du catalogue sans traduction reste français : il est dit par la voix
// française, pas avec l'accent anglais ou espagnol. S'il est traduit, texte-dit.js le sait et la voix de l'enfant le dit.
const voixDuMot = (said, lang) => (isExtraLang(lang) && !wantsArabic(lang) && !said.translated ? 'fr' : said.lang);
export function sayWordIn(word, lang = 'fr') {
  if (lang === 'dr' && carteDuMot(word)) return sayCard(carteDuMot(word), lang);
  const said = spokenWord(word, lang);
  if (said.missing) logDiagnostic(LOG_TYPES.AUDIO_SILENT, 'missing_darija_word', { ctx: { lang } });
  return speak(said.text, said.missing || (wantsArabic(lang) && said.lang === 'fr') ? {} : { lang: voixDuMot(said, lang) });
}
// Lot AD : sans carte, le mot est dit dans la langue de l'enfant. En darija, le mot darija du lexique
// avec la voix arabe ; s'il manque, le mot français avec la voix française (noté dans le journal).
// Lot AD : en darija, le mot du jeu passe par sayCard avec l'identifiant « jeu-<id> »,
// donc voix/dr/jeu-<id>.mp3 s'il est livré avec le même mot (voix/index.json), sinon la voix du téléphone.
// Une carte CAA garde la main si sa voix dit déjà ce mot, ou si le parent l'a enregistrée.
export async function sayTargetWord(targetId, word, lang = 'fr', cards = []) {
  const card = findCardForTarget(targetId, word, cards);
  const said = word ? spokenWord(word, lang, targetId) : null;
  const gameId = /^[a-z0-9-]+$/.test(String(targetId || '')) ? `jeu-${targetId}` : '';
  const gameCard = lang === 'dr' && said?.translated ? carteDuMot(word) || (gameId ? { id: gameId, fr: String(word), ar: said.text, audios: {} } : null) : null;
  const cardSaysIt = card && ((card.sayAr || card.ar) === said?.text || recordingFor(card, lang));
  if (gameCard && !cardSaysIt) return sayCard(gameCard, lang);
  if (card) return sayCard(card, lang);
  if (!word) return undefined;
  if (said.missing) logDiagnostic(LOG_TYPES.AUDIO_SILENT, 'missing_darija_word', { ctx: { lang } });
  return speak(said.text, wantsArabic(lang) && said.lang === 'fr' ? {} : { lang: voixDuMot(said, lang) });
}

// items : [{ card, lang }] — chaque mot garde sa langue (code-switching). Rend COUPE si la phrase a été coupée.
// Lot AL (A03-37) : coupée, elle éteint aussi sa carte dans la bande (onStep(-1)), sauf si une autre phrase a déjà démarré.
let phrase = 0;
export async function sayCards(items, { onStep } = {}) {
  stopSpeaking();
  const token = arrets;
  phrase += 1;
  const moi = phrase;
  const eteindre = () => { if (onStep && moi === phrase) onStep(-1); };
  let inflected = null;
  if (items.length > 1 && items.every((x) => x.lang === 'fr' || x.lang === 'dr')) { try { inflected = inflectStrip(items); } catch { inflected = null; } }
  const verbe = (t) => (t?.impliedVerbCardId ? cardCatalog().find((c) => c.id === t.impliedVerbCardId) : null);
  // 11.07 (réponse 52) : la phrase écrite est la phrase dite (« بغيت ناكل الخبز ») quand chaque forme a son vrai son et qu'aucune carte n'a la voix du parent.
  const formes = inflected && voicesLoaded && !items.some((x, i) => [x.card, verbe(inflected.tokens[i])].some((c) => c && recordingFor(c, x.lang))) ? formesDites(items, aUnSon) : null;
  // v9.16.3 : iPhone en silencieux = pas de voix du téléphone. Sinon ▶ joue donc les sons des cartes, verbe sous-entendu compris.
  const anyRecording = items.some((x) => recordingFor(x.card, x.lang) || defaultVoiceUrl(x.card, x.lang));
  const sameLang = items.length > 1 && items.every((x) => x.lang === items[0].lang);
  if (!anyRecording && sameLang && items[0].lang === 'fr') {
    const natural = buildNaturalSentence(items, 'fr');
    if (natural) {
      if (onStep) onStep(0);
      const fin = await speak(natural, { lang: 'fr' });
      eteindre();
      return fin === COUPE ? COUPE : undefined;
    }
  }
  // Mot par mot (sons enregistrés). v9.16 : on glisse la carte du verbe sous-entendu avant le nom (« bghit » + « nakoul » + « l-khobz »).
  // 11.07 (réponse 10) : « Moi » + « Donne-moi » : « Moi » n'est pas redit (avant : « أنا عطيني »).
  const queue = items.flatMap(({ card, lang }, i) => (moiDejaDit(items, i) ? [] : formes && !(lang === 'dr' && aSonPropre(card, defaultVoices.dr)) ? [{ forme: formes[i], lang, step: i }]
    : [verbe(inflected?.tokens[i]), card].filter(Boolean).map((c) => ({ card: c, lang, step: i }))));
  for (const q of queue) {
    if (token !== arrets) { eteindre(); return COUPE; }
    if (onStep) onStep(q.step);
    if (q.forme) { await speak(q.forme, { lang: q.lang === 'dr' ? 'ar' : 'fr' }); continue; }
    // v10.40 (Lot 2.3) : chinois, le classificateur se dit avec le nom (« 一 » + « 个苹果 »).
    const clf = q.card === items[q.step].card ? zhClassifierAt(items, q.step) : '';
    if (clf && !recordingFor(q.card, q.lang)) { await speak(`${clf}${cardSpeechText(q.card, q.lang)}`, { lang: 'zh' }); continue; }
    if (clf) await speak(clf, { lang: 'zh' });
    if (token !== arrets) { eteindre(); return COUPE; }
    await sayCard(q.card, q.lang);
  }
  eteindre();
  return token === arrets ? undefined : COUPE;
}

// ---------- v7 (Aegon) : Reconnaissance vocale (Web Speech API) ; le choix de la voix du téléphone est dans voix-telephone.js ----------
export { setPreferredVoice, getPreferredVoice, availableVoices } from './modules/voix-telephone.js';

// Normalise un mot prononcé pour comparer avec la cible (sans accents ni ponctuation).
const normSpeech = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim();
// L'article et la marque du pluriel ne s'entendent pas comme une erreur : « l'eau » = « eau », « pommes » = « pomme », « الكورة » = « كورة ».
const motsDits = (s) => normSpeech(s).split(' ').filter((mot, i, tous) => tous.length === 1 || !/^(?:l|le|la|les|d|un|une|des|du|de)$/.test(mot))
  .map((mot) => mot.replace(/^ال(?=.{2})/, '').replace(/^([a-z]{3,})[sx]$/, '$1')).join(' ');
// Lot AL (A03-20) : le mot attendu doit être dit en entier. « ma » n'est pas « maman », « achat » n'est pas « chat ».
// Tant que l'enfant parle encore (résultat provisoire), il faut l'égalité exacte.
export const paroleReconnue = (entendu, attendu, definitif = true) => {
  const [dit, cible] = [motsDits(entendu), motsDits(attendu)];
  if (!cible || !dit) return false;
  return dit === cible || (definitif && ` ${dit} `.includes(` ${cible} `));
};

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
export function recognizeSpeech({ expected = '', lang = 'fr', timeoutMs = 4500, surDepart = null } = {}) {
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
    const target = arabic ? arabicText(expected, getActiveLang()) : expected;
    const finish = (heard) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { rec.stop(); } catch { /* micro déjà arrêté */ }
      sessionMicro(false);
      resolve({ supported: true, heard, transcript: best, match: matched });
    };
    const timer = setTimeout(() => finish(Boolean(best)), timeoutMs);
    rec.onresult = (event) => {
      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i];
        for (let j = 0; j < res.length; j += 1) {
          const alt = res[j].transcript || '';
          if (!best || alt.length > best.length) best = alt.trim();
          if (paroleReconnue(alt, target, res.isFinal !== false)) {
            matched = true;
            finish(true);
            return;
          }
        }
      }
    };
    rec.onerror = () => finish(Boolean(best));
    rec.onend = () => finish(Boolean(best));
    sessionMicro(true); // Lot AL (A03-04) : sur iPhone, l'écoute a aussi besoin du mode « lecture et micro »
    try { rec.start(); surDepart?.(() => finish(false)); } catch { finish(false); } // Lot AL (A12-17) : surDepart reçoit de quoi couper le micro
  });
}

// v9.13 : phrase conjuguée et accordée (moteur hors-ligne modules/morphology.js : temps, genre, articles).
// Ancienne méthode (v7) gardée en secours si le moteur ne rend rien.
export function buildNaturalSentence(items, lang = 'fr') {
  if (!items || !items.length) return '';
  const darija = lang === 'dr' || items.every((x) => x.lang === 'dr');
  let inflected;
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
    if (cards.some(({ card }) => aSonPropre(card, defaultVoices.dr))) return false; // le chevreau n'est pas Papi : carte par carte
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
