// accord-enfant.js — 11.07 (réponse 25) : les mots qui parlent de l'enfant du profil, au masculin pour un garçon, au féminin pour une fille.
// Tant que le parent n'a pas répondu « fille » ou « garçon », rien ne change : chaque écran garde sa forme d'avant.
// Les consignes, elles, sont les mêmes pour tous (réponses 24, 26 et 28) : elles ne passent jamais ici.
// Dépendances : locales.js (le genre du profil, posé par morphology.js).
// API exportée : accordEcran, accordEmotionDarija, accordFrancais, accordRond, accordHistoire, PHRASES_HISTOIRE.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-reponses-g.mjs.
import { localeChildGender } from './locales.js';

// Une forme choisie par le genre connu : [garçon, fille]. Rien (undefined) si le genre n'est pas connu.
const choisir = (paire) => {
  const genre = localeChildGender();
  return paire && genre ? paire[genre === 'boy' ? 0 : 1] : undefined;
};

// ---------- Textes d'écran (tx) ----------
const ECRAN = {
  fr: {
    moodYellow: ['☀️ Réveillé et bien', '☀️ Réveillée et bien'],
    moodRed: ['🌋 Réveillé et difficile', '🌋 Réveillée et difficile'],
    moodGreen: ['🌿 Posé et bien', '🌿 Posée et bien'],
    moodBlue: ['🌧️ Posé et difficile', '🌧️ Posée et difficile'],
  },
  dra: {
    moodYellow: ['☀️ فايق ومزيان', '☀️ فايقة ومزيانة'],
    moodRed: ['🌋 فايق وصعيب', '🌋 فايقة وصعيبة'],
    moodGreen: ['🌿 مرتاح ومزيان', '🌿 مرتاحة ومزيانة'],
    moodBlue: ['🌧️ مرتاح وصعيب', '🌧️ مرتاحة وصعيبة'],
    childPlaceholder: ['ولدي', 'بنتي'],
  },
  dr: {
    moodYellow: ['☀️ Faye9 w mezyan', '☀️ Fay9a w mezyana'],
    moodRed: ['🌋 Faye9 w s3ib', '🌋 Fay9a w s3iba'],
    moodGreen: ['🌿 Merta7 w mezyan', '🌿 Merta7a w mezyana'],
    moodBlue: ['🌧️ Merta7 w s3ib', '🌧️ Merta7a w s3iba'],
    childPlaceholder: ['wldi', 'bnti'],
  },
  ar: { childPlaceholder: ['طفلي', 'طفلتي'] },
  it: { childPlaceholder: ['Il mio bambino', 'La mia bambina'] },
};
const ecriture = (lang, latine) => (lang === 'dr' && !latine ? 'dra' : lang);
export const accordEcran = (cle, lang, latine = false) => choisir(ECRAN[ecriture(lang, latine)]?.[cle]);

// ---------- Une émotion en darija (studio, quadrillage) ----------
const EMOTION = {
  dra: {
    content: ['فرحان', 'فرحانة'], triste: ['حزين', 'حزينة'], colere: ['مقلق', 'مقلقة'], peur: ['خايف', 'خايفة'],
    fatigue: ['عيان', 'عيانة'], calme: ['هادي', 'هادية'], fier: ['فخور', 'فخورة'],
  },
  dr: {
    content: ['Fer7an', 'Fer7ana'], triste: ['Hazine', 'Hazina'], colere: ['Mqele9', 'Mqel9a'], peur: ['Khayef', 'Khayfa'],
    fatigue: ['3yan', '3yana'], calme: ['Hadi', 'Hadya'], fier: ['Fakhour', 'Fakhoura'],
  },
};
export const accordEmotionDarija = (id, latine = false) => choisir(EMOTION[latine ? 'dr' : 'dra'][id]);

// ---------- Un texte français, tel qu'il est écrit sur l'écran ----------
const FRANCAIS = {
  Content: ['Content', 'Contente'], Fatigué: ['Fatigué', 'Fatiguée'], Fier: ['Fier', 'Fière'],
  'Je fais seul': ['Je fais seul', 'Je fais seule'],
  'Où je suis allé': ['Où je suis allé', 'Où je suis allée'],
  'Ce que j’ai mangé, où je suis allé, ce que j’ai aimé.': ['Ce que j’ai mangé, où je suis allé, ce que j’ai aimé.', 'Ce que j’ai mangé, où je suis allée, ce que j’ai aimé.'],
  'Oups, je me suis trompé ! 🙈': ['Oups, je me suis trompé ! 🙈', 'Oups, je me suis trompée ! 🙈'],
};
export const accordFrancais = (mot) => choisir(FRANCAIS[mot]) ?? mot;

// ---------- Les cinq ronds de « Je me sens » (feelings.js), par leur clé de lot-l-i18n.js ----------
const DR = EMOTION.dra;
const ROND = {
  fr: { joy: FRANCAIS.Content, tired: FRANCAIS.Fatigué },
  dr: { joy: DR.content, sad: DR.triste, angry: DR.colere, scared: DR.peur, tired: DR.fatigue },
  ar: { joy: ['سعيد', 'سعيدة'], sad: ['حزين', 'حزينة'], angry: ['غاضب', 'غاضبة'], scared: ['خائف', 'خائفة'], tired: ['متعب', 'متعبة'] },
  es: { joy: ['Contento', 'Contenta'], angry: ['Enfadado', 'Enfadada'], scared: ['Asustado', 'Asustada'], tired: ['Cansado', 'Cansada'] },
  it: { angry: ['Arrabbiato', 'Arrabbiata'], scared: ['Spaventato', 'Spaventata'], tired: ['Stanco', 'Stanca'] },
  pt: { angry: ['Zangado', 'Zangada'], scared: ['Assustado', 'Assustada'], tired: ['Cansado', 'Cansada'] },
};
export const accordRond = (cle, lang, defaut) => choisir(ROND[lang]?.[cle]) ?? defaut;

// ---------- Les phrases écrites par l'application dans ses histoires (stories.js) ----------
// Elles sont accordées à l'affichage et à la voix seulement. Ce qui est rangé dans le téléphone ne change pas, et une phrase du parent non plus.
// Une histoire déjà rangée garde l'ancienne phrase darija en lettres latines : elle est montrée comme la nouvelle, qui suit les lettres arabes.
const HISTOIRE = {
  'C’est fini ! Je suis fière de moi.': ['C’est fini ! Je suis fier de moi.', 'C’est fini ! Je suis fière de moi.'],
  'Chacune son tour : d’abord toi, ensuite moi, avec le sablier.': ['Chacun son tour : d’abord toi, ensuite moi, avec le sablier.', 'Chacune son tour : d’abord toi, ensuite moi, avec le sablier.'],
};
const HISTOIRE_POUR_TOUS = {
  'Salina! Ana fer7ana.': 'Salina! Bravo 3liya!',
  'Sda3 sala. Ana mzyana.': 'Sda3 sala. Ana labas.',
  'Marra nti, marra ana.': 'Marra lik, marra liya.',
};
export const accordHistoire = (phrase) => HISTOIRE_POUR_TOUS[phrase] ?? choisir(HISTOIRE[phrase]) ?? phrase;
// Toutes les formes que l'application peut écrire : elles gardent leur traduction et leur voix.
export const PHRASES_HISTOIRE = [...Object.values(HISTOIRE).flat(), ...Object.keys(HISTOIRE_POUR_TOUS)];
