// v10.23 (pépite 1) : le binôme de langues « sans friction ».
// Le parent choisit deux langues (ex. darija à la maison / français à l'école). L'enfant voit les deux
// mots sur la même carte et bascule de l'une à l'autre en un seul toucher.
// Règle clinique : les cartes ne bougent JAMAIS. Le plan moteur (gridRow/gridCol) ne dépend que de l'id
// de la carte, donc changer de langue ne déplace rien — c'est tout l'intérêt du code-switching précoce.
// twin-language.js — binôme de deux langues (maison / école) avec bascule en un toucher, sans bouger les cartes.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ./languages.js, ../db.js.
// API exportée : TWIN_SETTING_KEY, normalizeTwin, twinOf, twinSwap, jumeauAffiche, motChoisi, suggestPartner, saveTwin.
// État partagé : aucun (écrit le réglage « twinLang » ; relecture.js le lit avec les autres).
// Journal erreurs : aucun.
// Tests : tools/test-pepites.mjs (lecture de source), tools/test-lot-al-a09.mjs, tools/test-reponses-p.mjs.
import { LANGS } from './languages.js';
import * as db from '../db.js';

export const TWIN_SETTING_KEY = 'twinLang';

// Une valeur lue du stockage n'est jamais de confiance : on ne garde qu'un vrai binôme de deux langues connues et distinctes.
// Lot AL (A09-63) : un code inconnu annule le binôme ; avant, il devenait « français » sans que la famille l'ait choisi.
export function normalizeTwin(saved) {
  const { a, b } = saved && typeof saved === 'object' ? saved : {};
  const connue = (code) => LANGS.some((l) => l.code === code);
  if (!saved || !saved.a || !saved.b || a === b) return null;
  return connue(a) && connue(b) ? { a, b } : null;
}

// L'autre langue du binôme par rapport à la langue parlée. Si l'enfant est sorti du binôme (troisième langue
// choisie dans le sélecteur), on retombe sur la première langue de la maison : le mot jumeau reste utile.
export const twinOf = (twin, lang) => (twin ? (lang === twin.a ? twin.b : twin.a) : null);

// Langue vers laquelle basculer d'un seul toucher (le bouton de la bande de phrase).
export const twinSwap = (twin, lang) => (twin ? twinOf(twin, lang) : lang);

// 11.07 (réponse 55) : en darija et en arabe, le français (ou l'anglais…) s'écrit sous le mot arabe seulement si le parent a choisi ces deux
// langues-là. Sinon, jamais de français : avant, un binôme français / anglais mettait du français sous les cartes d'un enfant passé en darija.
const enArabe = (code) => code === 'dr' || code === 'ar';
const choisie = (twin, code) => Boolean(twin) && (twin.a === code || twin.b === code);
export function jumeauAffiche(twin, lang) {
  const autre = twinOf(twin, lang);
  return autre && enArabe(lang) && !enArabe(autre) && !choisie(twin, lang) ? null : autre;
}
// Un mot écrit dans l'autre langue du binôme reste tel quel : l'écran arabe ne le traduit pas (translate="no"). Avant, « خبز » était montré deux fois.
export const motChoisi = (twin, lang, langueEcran) => lang !== langueEcran && choisie(twin, lang) && choisie(twin, langueEcran);

// La seconde langue la plus probable pour une famille : la langue de l'école si la maison parle darija, sinon la darija.
export const suggestPartner = (lang) => (lang === 'fr' ? 'dr' : 'fr');

export const saveTwin = (twin) => db.setSetting(TWIN_SETTING_KEY, twin ? { a: twin.a, b: twin.b } : null);
