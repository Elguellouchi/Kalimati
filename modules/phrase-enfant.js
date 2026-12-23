// phrase-enfant.js — 11.07 (réponse 52) : la phrase de l'enfant, une seule écriture partout (« Je veux manger du pain »).
// Avant : la bande montrait « Je veux · manger du pain », le cadre écrivait « Je veux Pain » et le journal « Je veux | Pain ».
// La bande, le cadre « Ta phrase », le dossier orthophonique, la feuille imprimée et le ▶ passent maintenant par ici.
// Dépendances : morphology.js (accords), languages.js (écriture de la darija, langues), texte-dit.js (lettres arabes pour la voix).
// API exportée : elider, motsDeLaPhrase, phraseEcrite, phraseDesCartes, formesDites.
// État partagé : aucun.
// Journal erreurs : aucun ; l'appelant note une phrase non calculée.
// Tests : tools/test-reponses-p.mjs.
import { inflectStrip, moiDejaDit } from './morphology.js';
import { getDarijaScript, isAmazighLang } from './languages.js';
import { enLettresArabes } from './texte-dit.js';

// « Je ai mangé » s'écrit « J'ai mangé » (le libellé d'un verbe seul commence par « Je »).
export const elider = (text) => String(text || '').trim().replace(/^Je\s+([aàâeéèêëiîïoôuùûh])/i, "J'$1");
// Le moteur ne connaît les accords que du français, de la darija et de l'amazigh : les autres langues gardent le mot traduit.
const accordable = (lang) => lang === 'fr' || lang === 'dr' || isAmazighLang(lang);

// Un texte par carte posée, le même que sous la carte de la bande. inflected : résultat d'inflectStrip, ou null.
export const motsDeLaPhrase = (strip, inflected, label) => strip.map((item, i) => {
  const forme = accordable(item.lang) ? inflected?.tokens?.[i]?.displayLabel : '';
  return (item.lang === 'fr' ? elider(forme) : String(forme || '').trim()) || label(item.card, item.lang);
});

// La phrase entière. Une seule langue : celle du moteur (« J'ai mangé », « … et boire de l'eau »). Langues mélangées : les mots, dans l'ordre.
export function phraseEcrite(strip, inflected, label) {
  const toutes = (test) => strip.length > 0 && strip.every((item) => test(item.lang));
  const entiere = !inflected ? '' : toutes((lang) => lang === 'fr') ? inflected.sentenceFr
    : toutes((lang) => lang === 'dr') ? (getDarijaScript() === 'latin' ? inflected.sentenceDr || inflected.sentenceAr : inflected.sentenceAr || inflected.sentenceDr)
      : toutes(isAmazighLang) ? inflected.sentenceAmazigh : '';
  return entiere || motsDeLaPhrase(strip, inflected, label).filter((_, i) => !moiDejaDit(strip, i)).join(' ');
}

// Pour le journal : la phrase de ces cartes au moment choisi par l'enfant, en français ou en darija ('' dans les autres langues).
export function phraseDesCartes(cards, lang, temps = 'present') {
  if ((lang !== 'fr' && lang !== 'dr') || !cards.length || cards.some((card) => !card?.fr)) return '';
  const strip = cards.map((card) => ({ card, lang }));
  return phraseEcrite(strip, inflectStrip(strip, { tense: temps }), (card) => (lang === 'dr' ? card.ar || card.dr : card.fr) || '');
}

// Ce que ▶ dit pour chaque carte quand la phrase peut être dite comme elle est écrite, ou null : l'appelant dit alors les cartes.
// Il faut un vrai son pour chaque forme (« ناكل الخبز ») : jamais la voix du téléphone à la place d'une carte enregistrée.
export function formesDites(items, aUnSon) {
  const { tokens } = enLettresArabes(() => inflectStrip(items));
  const formes = items.map((item, i) => tokens[i]?.displayLabel || '');
  // 11.07 (réponse 10) : « Moi » + « Donne-moi » : le « moi » de la demande suffit, la première carte ne dit rien.
  return formes.every((forme, i) => tokens[i]?.dejaDit || (forme && aUnSon(forme, items[i].lang))) ? formes : null;
}
