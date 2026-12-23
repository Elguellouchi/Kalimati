// relecture.js — Lot AL (A01-05) : une seule façon de lire les réglages de l'écran, à l'ouverture comme après une synchro, une invitation ou un
// retour du mode secours. Avant, seules la langue et les cartes étaient relues : le sens de lecture, les colonnes, les lieux, les scènes… restaient
// les anciens, puis étaient réécrits par-dessus les nouveaux.
// Dépendances : db.js, about.js, emoji-skin-tone.js, kid-requests.js, languages.js, model-videos.js, place-boards.js, scenes.js, section-i18n.js,
//   talk-modes.js, timer.js, twin-language.js.
// API exportée :
//   readSavedSettings()                 tous ces réglages, dans une seule transaction ; une lecture ratée est refaite une fois, puis l'erreur remonte.
//   applySavedSettings(app, saved)      les pose dans app.state et dans les modules (langue ET sens de lecture). N'écrit rien, ne dessine rien.
//   watchScreen(), textInProgress(), screenAtRest(state)   quand redessiner sans couper l'enfant ni effacer ce que l'adulte écrit.
// État partagé : app.state (écrit par applySavedSettings).
// Journal erreurs : aucun (l'appelant décide).
// Tests : tools/test-lot-al-a01.mjs.
import * as db from '../db.js';
import { applyUppercase, UPPERCASE_SETTING_KEY } from './about.js';
import { isSkinTone, setEmojiSkinTone } from './emoji-skin-tone.js';
import { primeKidShortcuts } from './kid-requests.js';
import { isAmazighScript, isDarijaScript, langInfo, setDarijaScript, setLocalNumbers } from './languages.js';
import { cleanVideos, VIDEO_SETTING_KEY } from './model-videos.js';
import { cleanCustomBoards, PLACE_SETTING_KEY } from './place-boards.js';
import { cleanScenes, SCENE_SETTING_KEY } from './scenes.js';
import { setActiveLang } from './section-i18n.js';
import { normalizeTalkMode, TALK_MODE_KEY } from './talk-modes.js';
import { setTimerShowNumbers, TIMER_SETTING_KEY } from './timer.js';
import { normalizeTwin, TWIN_SETTING_KEY } from './twin-language.js';

const KEYS = ['lang', 'cols', TWIN_SETTING_KEY, 'darijaScript', 'amazighScript', PLACE_SETTING_KEY, SCENE_SETTING_KEY, VIDEO_SETTING_KEY, TALK_MODE_KEY,
  TIMER_SETTING_KEY, UPPERCASE_SETTING_KEY, 'kidShortcuts', 'onlyReviewed', 'emojiSkinTone', 'localNumbers'];

// v10.68 : une seule transaction. Sur iPhone, une transaction par clé était une part visible du délai d'ouverture.
export async function readSavedSettings() {
  const read = () => db.getSettings(KEYS);
  const values = await read().catch(read);
  return Object.fromEntries(KEYS.map((key, i) => [key, values[i]]));
}

export function applySavedSettings(app, saved) {
  const { state } = app;
  state.lang = langInfo(saved.lang || state.lang).code;
  state.cols = Number(saved.cols) || state.cols;
  state.twin = normalizeTwin(saved[TWIN_SETTING_KEY]); // v10.23 : deux langues simultanées
  state.placeBoards = cleanCustomBoards(saved[PLACE_SETTING_KEY]); // v10.33 : tableaux de lieux
  state.scenes = cleanScenes(saved[SCENE_SETTING_KEY]); // v10.34 : scènes sur photo
  state.videos = cleanVideos(saved[VIDEO_SETTING_KEY]); // v10.39 : vidéos modèles
  state.talkMode = normalizeTalkMode(saved[TALK_MODE_KEY]); // v10.37 : Simple / Aide / Coach
  state.amazighScript = isAmazighScript(saved.amazighScript) ? saved.amazighScript : 'both';
  if (typeof saved.onlyReviewed === 'boolean') state.onlyReviewed = saved.onlyReviewed;
  if (isSkinTone(saved.emojiSkinTone)) state.emojiSkinTone = saved.emojiSkinTone;
  setEmojiSkinTone(state.emojiSkinTone);
  setActiveLang(state.lang);
  // v10.24 : l'écriture de la darija est connue avant le premier écran ; elle décide aussi du sens de lecture.
  setDarijaScript(isDarijaScript(saved.darijaScript) ? saved.darijaScript : 'arabe');
  setLocalNumbers(saved.localNumbers === true);
  setTimerShowNumbers(saved[TIMER_SETTING_KEY] === true);
  applyUppercase(saved[UPPERCASE_SETTING_KEY] === true);
  primeKidShortcuts(saved.kidShortcuts);
  app.applyLangDir();
}

// ---------- Redessiner sans rien couper ----------
const FIELDS = 'textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="range"])';
const touchedFields = new Set();
let lastTouchAt = 0;

export function watchScreen() {
  const note = (event) => { if (event.target?.matches?.(FIELDS)) touchedFields.add(event.target); };
  document.addEventListener('input', note, true);
  document.addEventListener('change', note, true);
  document.addEventListener('pointerdown', () => { lastTouchAt = Date.now(); }, true);
}

// Vrai si l'écran affiché contient un texte tapé (ou un fichier choisi) : le redessiner l'effacerait.
export function textInProgress() {
  for (const field of touchedFields) if (!field.isConnected) touchedFields.delete(field);
  return [...touchedFields].some((field) => field.value && field.closest('#view'));
}

// Vrai si rien ne se passe à l'écran de l'enfant : aucun toucher depuis 2 s, aucune phrase en train d'être dite.
export const screenAtRest = (state) => !['home', 'talk'].includes(state.space) || (Date.now() - lastTouchAt > 2000 && state.playing < 0);
