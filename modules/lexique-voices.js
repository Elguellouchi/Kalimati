// lexique-voices.js — voix préenregistrées du lexique : texte attendu et liste des mp3 manquants.
// v10.66 (Lot 16, L16-03/L16-07) : module créé pour garder lexique-core.js sous 800 lignes.
// Dépendances : aucune.
// API exportée : renderMissingVoices.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lexique.mjs (groupe 20).

function expectedVoiceText(word, language) {
  if (language === 'fr') return word.fr;
  if (language === 'dr') return word.drAr;
  if (language === 'ar') return word.arStandard;
  return '';
}

function hasVoiceFile(voiceFiles, language, id) {
  if (!voiceFiles) return false;
  const path = `${language}/${id}.mp3`;
  if (voiceFiles instanceof Set) return voiceFiles.has(path);
  return Array.isArray(voiceFiles) && voiceFiles.includes(path);
}

export function renderMissingVoices(words, voiceIndex = {}, voiceFiles = null) {
  const languages = Object.keys(voiceIndex);
  const rows = [];
  for (const word of words) {
    for (const language of languages) {
      const voices = voiceIndex[language] || {};
      const expected = expectedVoiceText(word, language);
      const ids = [word.wordId, word.legacyId].filter(Boolean);
      const present = ids.some((id) => voices[id] === expected && hasVoiceFile(voiceFiles, language, id));
      if (!present) rows.push([word.wordId, language]);
    }
  }
  return `wordId;langue\n${rows.map((row) => row.join(';')).join('\n')}${rows.length ? '\n' : ''}`;
}
