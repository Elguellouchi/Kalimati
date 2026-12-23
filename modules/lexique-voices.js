// lexique-voices.js — voix préenregistrées du lexique : texte attendu et liste des mp3 manquants.
// v10.66 (Lot 16, L16-03/L16-07) : module créé pour garder lexique-core.js sous 800 lignes.
// Dépendances : aucune.
// API exportée : renderMissingVoices, VOICE_LANGS.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lexique.mjs (groupe 20).

function expectedVoiceText(word, language) {
  if (language === 'fr') return word.fr;
  if (language === 'dr') return word.drAr;
  if (language === 'ar') return word.arStandard;
  return '';
}

// Même règle que la voix de l'application (speech.js) : voyelles, ponctuation, أ/ا, ى/ي et majuscules ne font pas un autre mot.
const cle = (text) => String(text || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"]/g, ' ').replace(/[’‘]/g, "'")
  .replace(/[أإآٱ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و').replace(/\s+/g, ' ').trim().toLowerCase();

// Lot AL (A06-28) : les langues de l'index, pas ses tables d'empreintes (« h », « hf »), qui passaient pour des langues sans aucun son.
export const VOICE_LANGS = ['fr', 'dr', 'ar'];

function hasVoiceFile(voiceFiles, language, id) {
  if (!voiceFiles) return false;
  const path = `${language}/${id}.mp3`;
  if (voiceFiles instanceof Set) return voiceFiles.has(path);
  return Array.isArray(voiceFiles) && voiceFiles.includes(path);
}

// Un son peut porter un autre nom que le mot (celui d'une carte ou d'un jeu) : il est retrouvé par son texte, comme dans l'application.
export function renderMissingVoices(words, voiceIndex = {}, voiceFiles = null) {
  const languages = Object.keys(voiceIndex).filter((language) => VOICE_LANGS.includes(language));
  const said = new Map(languages.map((language) => [language, new Set(Object.entries(voiceIndex[language] || {})
    .filter(([id]) => hasVoiceFile(voiceFiles, language, id)).map(([, text]) => cle(text)))]));
  const rows = [];
  for (const word of words) {
    for (const language of languages) {
      const expected = cle(expectedVoiceText(word, language));
      if (expected && !said.get(language).has(expected)) rows.push([word.wordId, language]);
    }
  }
  return `wordId;langue\n${rows.map((row) => row.join(';')).join('\n')}${rows.length ? '\n' : ''}`;
}
