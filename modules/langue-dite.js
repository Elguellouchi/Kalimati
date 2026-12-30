// langue-dite.js — Lot AL (A03-30, A03-31), sorti de speech.js avec la version 11.19 (plafond de 800 lignes) : ce que la voix lit vraiment.
// Rôle : le texte affiché est aussi le texte dit. Donne les mots à dire et la langue de la voix. Sert à la voix (speech.js) et aux
//   phrases changées par la famille (voix-famille.js), pour que les deux reconnaissent la même phrase dans les deux écritures de la darija.
// Dépendances : languages.js, texte-dit.js, word-lang.js, game-words-dr.js, ecran-arabe.js.
// API exportée : LETTRE_LATINE, langueDite, arabeDuLatin.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-lot-al-a03.mjs, tools/test-voix-famille.mjs.
import { isExtraLang } from './languages.js';
import { noteDe } from './texte-dit.js';
import { darijaOf } from './word-lang.js';
import { GAME_WORDS_DR } from './game-words-dr.js';
import { arabicText, wantsArabic } from './ecran-arabe.js';
import { hasFrench } from './texte-arabe.js';

// Lot AL (A03-30, A03-31) : le texte affiché est aussi le texte dit. Les traductions notent la langue de ce qu'elles rendent.
//   Darija en lettres latines : « Wri li » est dit avec le son de « وري لي » ; un texte sans jumeau garde la règle d'avant.
//   Anglais, espagnol… : un texte traduit prend la voix de l'enfant, une consigne restée en français la voix française.
const LATIN = 'A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u024F'; // sans × ni ÷ (A19-40)
export const LETTRE_LATINE = new RegExp(`[${LATIN}]`);
const MOTS_LATINS = new RegExp(`[${LATIN}](?:[${LATIN}'’ -]*[${LATIN}])?`, 'g');
export function langueDite(words, demande, child) {
  if (child === 'dr' && !wantsArabic(child)) {
    const note = noteDe(words);
    if (!note?.jumeau) {
      // Un nombre seul et « Bravo ! » n'ont pas d'écriture française à respecter : la vraie voix, comme en lettres arabes.
      if (!/\p{L}/u.test(words)) return { words, demande: 'ar' };
      if (/^\s*bravo[\s!.]*$/i.test(words)) return { words: 'برافو', demande: 'ar' };
      // 11.21 : sans jumeau noté, le texte passe par la même traduction que les lettres arabes. Avant, il partait à la voix française du téléphone.
      const dit = arabeDuLatin(words) || arabicText(words, child);
      return hasFrench(dit) ? { words, demande } : { words: dit, demande: 'ar' };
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

// 11.19 : le mot en lettres arabes d'un mot de darija écrit en lettres latines (« Zarafa » → « زرافة »), ou ''. Il a alors le son de Kalimati.
// Une même écriture pour deux mots différents ne dit pas lequel : ''.
let parLatin = null;
export function arabeDuLatin(texte) {
  const cle = (t) => String(t ?? '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
  const jumeau = noteDe(texte)?.jumeau;
  if (jumeau) return jumeau;
  if (!parLatin) {
    parLatin = new Map();
    for (const [ar, lat] of Object.values(GAME_WORDS_DR)) if (ar && lat) parLatin.set(cle(lat), parLatin.has(cle(lat)) && parLatin.get(cle(lat)) !== ar ? '' : ar);
  }
  return parLatin.get(cle(texte)) || '';
}
