// voix-telephone.js — Lot AL : les voix installées sur le téléphone, et laquelle choisir (sorti de speech.js, plafond de 800 lignes).
// Dépendances : storage.js, languages.js, error-log.js, network-policy.js.
// API exportée : voices, pickVoice, hasArabicVoice, setPreferredVoice, getPreferredVoice, availableVoices.
// État partagé : la liste des voix du téléphone et la voix choisie par le parent (kalimati_voices).
// Journal erreurs : STORAGE_QUOTA (voix choisie non gardée), JS_RUNTIME (préférence illisible).
// Tests : tools/test-lot-al-a03.mjs.
import './storage.js';
import { langInfo } from './languages.js';
import { logDiagnostic, LOG_TYPES } from './error-log.js';
import { isForcedOffline } from './network-policy.js';

// Sur Android, la liste des voix arrive en retard : on la garde à jour.
let voiceList = [];
export function voices() {
  if (!('speechSynthesis' in window)) return [];
  if (!voiceList.length) voiceList = window.speechSynthesis.getVoices();
  return voiceList;
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.addEventListener?.('voiceschanged', () => { voiceList = window.speechSynthesis.getVoices(); });
}

let preferredVoices = { fr: '', ar: '' };
const cleVoix = (lang) => (lang === 'dr' ? 'ar' : lang);
export function setPreferredVoice(lang, name) {
  preferredVoices[cleVoix(lang)] = name || '';
  // setItem ne lève pas d'erreur : il répond non quand la mémoire du téléphone refuse. La voix choisie sert jusqu'à la fermeture.
  const garde = globalThis.KalimatiStorage.setItem('kalimati_voices', JSON.stringify(preferredVoices));
  if (!garde) logDiagnostic(LOG_TYPES.STORAGE_QUOTA, 'preferred_voice_not_saved', { module: 'modules/voix-telephone.js', sev: 'warn' });
  return garde;
}
export const getPreferredVoice = (lang) => preferredVoices[cleVoix(lang)] || '';
try {
  const saved = JSON.parse(globalThis.KalimatiStorage.getItem('kalimati_voices') || '{}');
  if (saved && typeof saved === 'object') preferredVoices = { ...preferredVoices, ...saved };
} catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'preferred_voice_unreadable', { module: 'modules/voix-telephone.js', sev: 'info' }); } // la voix par défaut reste utilisée

export function availableVoices(lang = 'fr') {
  const target = cleVoix(lang);
  return voices().filter((v) => (target === 'ar' ? v.lang.startsWith('ar') : v.lang.replace('_', '-').startsWith('fr')));
}

const NATURELLE = /premium|enhanced|natural|siri|audrey|thomas|amélie|amelie|majed|maged|laila|tarik/i;
// Voix du téléphone en priorité (marche sans internet), sinon n'importe quelle voix de la langue.
export function pickVoice(lang) {
  // v7.2 : 11 langues. 'ar' = toute voix arabe (darija et arabe), les autres par leur code (en, es, zh…).
  const key = lang || 'fr';
  const code = (v) => v.lang.replace('_', '-');
  const toutes = voices().filter((v) => code(v).toLowerCase().startsWith(key));
  // Lot AL (A21) : en mode étude, rien ne part sur internet. Une voix en ligne recevrait les mots de l'enfant : elle ne sert que si
  // l'appareil n'a aucune autre voix pour cette langue (l'enfant ne reste jamais muet).
  const surPlace = isForcedOffline() ? toutes.filter((v) => v.localService !== false) : toutes;
  const candidates = surPlace.length ? surPlace : toutes;
  if (preferredVoices[key]) {
    const chosen = candidates.find((v) => v.name === preferredVoices[key]);
    if (chosen) return chosen;
  }
  const pays = key === 'ar' ? 'ar-MA' : langInfo(key).tts;
  const exact = (v) => code(v) === pays;
  const naturelle = (v) => NATURELLE.test(v.name);
  const locale = (v) => v.localService;
  // Lot AL (A03-41) : le bon pays passe avant une voix « améliorée » d'un autre pays (mandarin avant cantonais, Portugal
  // avant Brésil). Sauf l'arabe : ar-MA n'existe presque nulle part, la meilleure voix arabe reste choisie d'abord.
  // Une voix du bon pays qui a besoin d'internet ne passe devant que si le téléphone est en ligne.
  const enLigne = typeof navigator === 'undefined' || navigator.onLine !== false;
  const ordre = key === 'ar'
    ? [(v) => exact(v) && naturelle(v), naturelle, (v) => exact(v) && locale(v), locale, exact]
    : [(v) => exact(v) && naturelle(v), (v) => exact(v) && locale(v), (v) => enLigne && exact(v), naturelle, locale, exact];
  for (const choix of ordre) {
    const found = candidates.find(choix);
    if (found) return found;
  }
  return candidates[0] || null;
}

export const hasArabicVoice = () => Boolean(pickVoice('ar'));
