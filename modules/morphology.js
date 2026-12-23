// Fichier : modules/morphology.js
// Rôle : moteur morphologique et syntaxique bilingue (français, darija, amazigh), 100 % hors ligne.
// Version : v10.62 (Lot 17) — tables statiques déplacées dans morphology-data.js. Lot AL (A19) : verbes hors des tables dans conjugaison.js.
// Dépendances : morphology-data.js, conjugaison.js, amazigh-lexicon.js, languages.js, locales.js, db.js, data.js (mots de départ).
// API exportée : loadMorphologyState, getTense, setTense, getChildGender, setChildGender, childGenderKnown, moiDejaDit, inflectStrip.
// État partagé : le temps choisi (en mémoire : il revient au présent quand la phrase est vide) ; réglage IndexedDB childGender.
// Journal erreurs : aucun ici ; l'appelant note une phrase non calculée (strip-controller.js).
// Tests : tools/test-lot-al-a19.mjs, tools/test-amazigh-qa.mjs, tools/test-lot-al-a08.mjs.
// 🧠 Moteur morphologique et syntaxique bilingue (Français + Darija marocaine + Code-Switching) — 100 % hors-ligne.
// Version v10.0 :
// v10.7 : + conjugaison amazighe (4 variétés), en lettres latines et en tifinagh.
// 1. Conjugaison automatique des verbes (Présent, Passé, Futur) selon le sujet (Je/Moi, Papa/Il, Maman/Sœur/Elle) et après « Je veux / Bghit ».
// 2. Insertion automatique du verbe sous-entendu après « Je veux » quand l'enfant pose un nom sans verbe :
//    - Aliment : « Je veux » + « Pain » -> « Je veux manger du pain » (bghit nakoul l-khobz, verbCardId: 'c-actions-manger')
//    - Boisson : « Je veux » + « Eau » -> « Je veux boire de l'eau » (bghit nchreb l-ma, verbCardId: 'c-actions-boire')
//    - Jeu : « Je veux » + « Ballon » -> « Je veux jouer au ballon » (bghit nl3eb b l-kora, verbCardId: 'c-actions-jouer')
//    - Dessin animé : « Je veux » + « Dessin animé » -> « Je veux regarder le dessin animé » (bghit nchouf r-rassoum, verbCardId: 'c-actions-regarder')
//    - Musique : « Je veux » + « Musique » -> « Je veux écouter de la musique » (bghit nsme3 l-mousi9a, verbCardId: 'c-actions-ecouter')
//    - Lieu : « Je veux » + « Parc » -> « Je veux aller au parc » (bghit nmchi l-jarda)
// 3. Accord en genre ET en temps (Hier / Maintenant / Après) sur les émotions, adjectifs et « Bghit » :
//    - « Moi + Content » : Présent « Je suis contente / Ana fer7ana », Passé « J'étais contente / Kount fer7ana », Futur « Je serai contente / Ghadi nkoun fer7ana ».
//    - « Je veux » : Présent « bghit », Passé « kount bghit », Futur « ghadi nbghi ».

import { setLocaleChildGender } from './locales.js';
import * as db from '../db.js';
import { defaultCards } from '../data.js';
import { isAmazighLang, formatAmazighText, cardSpeechText, getDarijaScript } from './languages.js';
import { amazighEntry } from './amazigh-lexicon.js';
import { VERBS, COPULA_ETRE_FR, COPULA_AVOIR_FR, ADJECTIVES, NOUNS, AMAZIGH_SUBJECTS, AMAZIGH_VERBS } from './morphology-data.js';
import { darijaOf } from './word-lang.js';
import { avecAdjectif, avecJe, etreFr, formeDarija, formeFr, genreEcrit, genreMotDarija, plusieurs, reprise, sansArticle, verbeFr } from './conjugaison.js';

// v10.24 : le moteur conjugue déjà la darija dans les deux écritures (les tableaux « dr » et « ar »).
// Le mot affiché sous la carte suit donc le réglage parent « Écriture darija » ; la forme latine ne
// sert plus de secours que si la forme arabe manque.
const drAffiche = (latin, arabe) => (getDarijaScript() === 'latin' ? latin : (arabe || latin));

let currentTense = 'present'; // 'past' | 'present' | 'future'
let childGenderCached = 'girl'; // 'girl' | 'boy' (configurable dans le profil)
let genderKnown = false; // Lot AL (A19-14) : faux tant que le parent n'a pas répondu

export async function loadMorphologyState() {
  const savedGender = await db.getSetting('childGender');
  genderKnown = savedGender === 'boy' || savedGender === 'girl';
  if (genderKnown) childGenderCached = savedGender;
  setLocaleChildGender(childGenderCached, genderKnown); // v10.40 : les autres langues s'accordent aussi
}

export const getTense = () => currentTense;
export function setTense(tense) {
  if (['past', 'present', 'future'].includes(tense)) currentTense = tense;
}

export const getChildGender = () => childGenderCached;
export const childGenderKnown = () => genderKnown;
export async function setChildGender(gender) {
  childGenderCached = gender === 'boy' ? 'boy' : 'girl';
  setLocaleChildGender(childGenderCached);
  await db.setSetting('childGender', childGenderCached);
  genderKnown = true; // seulement si le téléphone l'a gardé : sinon la question revient
}

// ---------- 1. Base morphologique des personnes / sujets ----------
const SUBJECTS = {
  'c-personnes-moi': { person: '1s', gender: () => (childGenderCached === 'boy' ? 'm' : 'f'), fr: 'Je', dr: 'Ana', ar: 'أنا' },
  'c-personnes-papa': { person: '3ms', gender: () => 'm', fr: 'Papa', dr: 'Baba', ar: 'بابا' },
  'c-personnes-papi': { person: '3ms', gender: () => 'm', fr: 'Papi', dr: 'Jeddi', ar: 'جدي' },
  'c-personnes-maman': { person: '3fs', gender: () => 'f', fr: 'Maman', dr: 'Mama', ar: 'ماما' },
  'c-personnes-sibling': { person: '3fs', gender: () => 'f', fr: 'Sœur / Frère', dr: 'Khti / Khoya', ar: 'ختي / خويا' },
  'c-personnes-therapist': { person: '3fs', gender: () => 'f', fr: 'Thérapeute', dr: 'Tbiba', ar: 'الطبيبة' },
  'c-personnes-maitresse': { person: '3fs', gender: () => 'f', fr: 'La maîtresse', dr: 'L-oustada', ar: 'الأستاذة' },
  'c-personnes-mamie': { person: '3fs', gender: () => 'f', fr: 'Mamie', dr: 'Jedda', ar: 'جدّة' },
};

// ---------- 3. Accord en genre ET en temps des émotions & adjectifs (Français + Darija) ----------

// Auxiliaires de temps pour les adjectifs / états en Darija (« Kount fer7ana » / « Ghadi nkoun fer7ana »)
function copulaDrForState(person, gender, tense, isAr = false) {
  if (tense === 'past') {
    if (isAr) return person === '1s' ? 'كنت' : person === '3ms' ? 'كان' : 'كانت';
    return person === '1s' ? 'kount' : person === '3ms' ? 'kan' : 'kanet';
  }
  if (tense === 'future') {
    if (isAr) {
      return person === '1s' ? 'غادي نكون' : person === '3ms' ? 'غادي يكون' : 'غادة تكون';
    }
    return person === '1s' ? 'ghadi nkoun' : person === '3ms' ? 'ghadi ykoun' : 'ghada tkoun';
  }
  return '';
}


const VERBE_ETRE_DARIJA = { dr: { '1s': 'nkoun', '3ms': 'ykoun', '3fs': 'tkoun' }, ar: { '1s': 'نكون', '3ms': 'يكون', '3fs': 'تكون' } };
const PRONOM_DARIJA = { '1s': ['Ana', 'أنا'], '3ms': ['howa', 'هو'], '3fs': ['hiya', 'هي'] };

function inferImpliedVerbKey(card, key) {
  // « Dessin animé » renommé « Peppa Pig » : on le regarde toujours.
  const connu = NOUNS[key]?.impliedVerb || NOUNS[cleDeIdentifiant(card)]?.impliedVerb;
  if (connu) return connu;
  if (!card) return null;
  if (card.cat === 'manger') return 'manger';
  if (card.cat === 'boire') return 'boire';
  if (card.cat === 'jouer') return 'jouer';
  if (card.cat === 'lieux') return 'aller';
  return null;
}

const normSlug = (str) => String(str || '').replace(/œ/gi, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Lot AL (A19-01) : le mot écrit sur la carte décide. L'identifiant ne change jamais : une carte « Biscuit » renommée
// « Oreo » disait encore « manger un biscuit ». Il ne sert plus que si le texte est toujours une forme du même mot.
const formesFr = (cle) => {
  const [n, v, a] = [NOUNS[cle], VERBS[cle], ADJECTIVES[cle]];
  const formes = [n?.partFr, n?.defFr, n?.locFr, v?.infFr, v?.demande?.fr, ...Object.values(v?.presFr || {}), a?.fr.m, a?.fr.f].filter(Boolean);
  return [...formes, ...formes.map(sansArticle)].map(normSlug);
};
const cleDeIdentifiant = (card) => (/^[cw]-/.test(card?.id || '') ? card.id.split('-').slice(2).join('-') : '');
function cardSlugKey(card) {
  if (!card) return '';
  const parId = cleDeIdentifiant(card);
  const mot = normSlug(card.fr);
  return parId && (!mot || normSlug(parId) === mot || formesFr(parId).includes(mot)) ? parId : (DEMANDES.get(mot) || mot);
}
// 11.07 (réponse 10) : une carte « Donne-moi » ajoutée par la famille est la même demande.
const DEMANDES = new Map(Object.entries(VERBS).filter(([, v]) => v.demande).map(([cle, v]) => [normSlug(v.demande.fr), cle]));

// La darija suit la même règle : le mot corrigé par le parent passe avant celui des tables.
const DEPART = new Map(defaultCards().map((c) => [c.id, c]));
const DEPART_AR = new Map([...DEPART.values()].map((c) => [cleDeIdentifiant(c), c.ar]));
const racineAr = (mot) => String(mot || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/ى/g, 'ا').replace(/^(?:ف ال|بال|لل|ال|ل(?=.{3})|ف )/, '').replace(/ة$/, '').trim();
const formesAr = (entry, cle) => [entry.ar, entry.subAr, entry.presAr, entry.pastAr, entry.demande?.ar, DEPART_AR.get(cle)]
  .flatMap((x) => (x && typeof x === 'object' ? Object.values(x) : [x])).filter(Boolean).map(racineAr);
// L'entrée des tables à utiliser pour la darija de cette carte, ou null si la famille a écrit un autre mot.
function entreeDarija(table, card) {
  const ecrit = racineAr(card.ar);
  for (const cle of ecrit ? [cardSlugKey(card), cleDeIdentifiant(card)] : [cardSlugKey(card)]) {
    if (table[cle] && (!ecrit || formesAr(table[cle], cle).includes(ecrit))) return table[cle];
  }
  return null;
}
// Darija en lettres latines : un nom réécrit par le parent est gardé.
const latinChange = (card) => Boolean(card.dr && DEPART.has(card.id) && DEPART.get(card.id).dr !== card.dr);

function sujetDe(card, cle) {
  const connu = SUBJECTS[card.id] || (card.cat === 'personnes' && SUBJECTS[`c-personnes-${cle}`]);
  if (connu?.person === '1s') return { ...connu, gender: connu.gender() };
  if (!connu && (card.gram !== 'person' || cle === 'je-veux' || plusieurs(card.fr))) return null;
  const gender = genreEcrit(card) || (connu ? connu.gender() : 'm');
  return { fr: card.fr || '', dr: card.dr || '', ar: card.ar || '', ...connu, gender, person: gender === 'm' ? '3ms' : '3fs', connu: Boolean(connu) };
}

const RELATIONS = new Set(['avec', 'sans', 'dans', 'sur', 'sous', 'devant', 'derriere', 'pour', 'chez']);
const estJeVeux = (card) => Boolean(card) && (card.id === 'c-base-je-veux' || cardSlugKey(card) === 'je-veux');
const estRefus = (card) => /^je-ne-veux-pas/.test(cardSlugKey(card)); // « Je ne veux pas »
const estVerbe = (card) => Boolean(card) && (card.gram === 'verb' || Boolean(VERBS[cardSlugKey(card)]));
// 11.07 (réponse 10) : « عطيني » est une demande (« Donne-moi »), pas un verbe à « je ». Une carte réécrite « نعطي » par la famille reste un verbe.
const demandeDe = (card) => {
  const demande = card && VERBS[cardSlugKey(card)]?.demande;
  return demande && (!card.ar || racineAr(card.ar) === demande.ar) ? demande : null;
};
// « Moi » + « Donne-moi » : « moi » est déjà dans la demande. Avant, la phrase disait « أنا عطيني » (moi, donne-moi).
const moiPuisDemande = (card, suivante) => Boolean(card && suivante) && sujetDe(card, cardSlugKey(card))?.person === '1s' && Boolean(demandeDe(suivante));
export const moiDejaDit = (items, i) => !isAmazighLang(items[i]?.lang) && moiPuisDemande(items[i]?.card || items[i], items[i + 1]?.card || items[i + 1]);
// Genre d'un nom, ou null si la carte n'est pas un nom.
// Lot AL (R2-02) : une carte « Papa » ajoutée par la famille est rangée comme un nom ; c'est une personne. Avant, « Petit » + « Papa » perdait « petit ».
const genreNom = (card) => {
  if (!card || estJeVeux(card) || estVerbe(card)) return null;
  const cle = cardSlugKey(card);
  if (sujetDe(card, cle)) return null;
  return !ADJECTIVES[cle] && (card.gram === 'noun' || NOUNS[cle]) ? (NOUNS[cle]?.gender || 'm') : null;
};
// 11.07 (réponse 15) : genre du nom DARIJA, pour son adjectif, posé avant ou après lui (« الما بارد », « الكورة حمرا »). Avant, celui
// posé après suivait le genre français : « الما باردة », « الكورة حمر ». Un mot écrit par la famille est jugé sur ce mot.
const genreNomDarija = (card) => {
  const connu = entreeDarija(NOUNS, card);
  return connu ? (connu.genreDr || connu.gender) : (genreMotDarija(card.ar) || genreNom(card) || 'm');
};
const estAdjectif = (card) => Boolean(card) && card.gram === 'adj' && !ADJECTIVES[cardSlugKey(card)]?.auxType && !RELATIONS.has(cardSlugKey(card)) && !['beaucoup', 'un-peu', 'encore'].includes(cardSlugKey(card));
const AVEC_LIEU = new Set(['jouer', 'courir', 'sauter', 'dormir', 'aller']); // « jouer au ballon », « aller au parc »
// Le nom darija dans la phrase : { ar, dr }. Les tables l'écrivent avec sa préposition (« بالكورة », « للجردة »), juste après « نلعب » ou « نمشي ».
// Ailleurs (« ballon rouge », « où est le ballon ? », « regarder le ballon »), le mot sans elle.
function nomDarija(card, { verbe, qualifie, seul, elliptique }) {
  const connu = entreeDarija(NOUNS, card);
  const [ar, dr] = [card.ar || card.dr || card.fr || '', card.dr || card.ar || card.fr || ''];
  const latin = (mot) => (!latinChange(card) && mot) || dr;
  if (!connu) return { ar, dr };
  if (!connu.locFr || AVEC_LIEU.has(verbe) || (elliptique && !qualifie)) {
    const defini = qualifie && !verbe && connu.defAr; // « التفاحة حمرا » ; après un verbe : « ناكل تفاحة حمرا »
    return defini ? { ar: connu.defAr, dr: latin(connu.defDr) } : { ar: connu.ar || ar, dr: latin(connu.dr) };
  }
  return !seul && connu.defAr ? { ar: connu.defAr, dr: latin(connu.defDr) } : { ar, dr: seul ? dr : dr.charAt(0).toLowerCase() + dr.slice(1) };
}
// « Moi » devient « Je » seulement devant un mot qui a un « je » (A19-12) : avant, « Je J'ai mal », « Je Toilettes ».
function appelleUnSujet(card, apres, tense) {
  if (estJeVeux(card)) return true;
  if (estVerbe(card)) return Boolean(VERBS[cardSlugKey(card)]) || tense === 'future' || Boolean(verbeFr(card.fr));
  const adj = card && ADJECTIVES[cardSlugKey(card)];
  return Boolean(adj) && (Boolean(adj.auxType) || !genreNom(apres));
}

// Forme française d'une carte verbe. conjugue : faux si le verbe est inconnu (l'infinitif reste, sans « Je »).
function conjugateVerbFr(vEntry, card, person, tense, afterModal, gender) {
  const ecrit = String(card.fr || '').trim();
  const verbe = vEntry
    ? { inf: vEntry.infFr.replace(/^me /, ''), se: vEntry.infFr.startsWith('me '), etre: vEntry.auxFr === 'être' || vEntry.infFr.startsWith('me '), reste: '', objet: false, pp: vEntry.ppFr, je: vEntry.presFr['1s'].replace(/^me /, ''), il: vEntry.presFr['3ms'].replace(/^se /, '') }
    : verbeFr(ecrit);
  if (verbe) return { forme: formeFr(verbe, person, tense, gender, afterModal), conjugue: true };
  const inf = ecrit.charAt(0).toLowerCase() + ecrit.slice(1);
  return tense === 'future' && !afterModal && !/'|’/.test(ecrit)
    ? { forme: `${person === '1s' ? 'vais' : 'va'} ${inf}`, conjugue: true }
    : { forme: afterModal ? inf : ecrit, conjugue: false };
}

function conjugateVerbDr(vEntry, card, person, tense, afterModal, subjectGender = 'f', langMode = 'dr') {
  const isAr = langMode === 'ar';
  if (!vEntry) return formeDarija({ ar: card.ar || card.dr || card.fr || '', dr: card.dr || card.fr || '' }, person, tense, afterModal, !isAr);
  if (afterModal) {
    return isAr ? (vEntry.subAr[person] || vEntry.subAr['1s']) : (vEntry.subDr[person] || vEntry.subDr['1s']);
  }
  if (tense === 'past') {
    return isAr ? (vEntry.pastAr[person] || vEntry.pastAr['1s']) : (vEntry.pastDr[person] || vEntry.pastDr['1s']);
  }
  if (tense === 'future') {
    const futParticle = isAr
      ? (subjectGender === 'f' && person !== '1s' ? 'غادة' : 'غادي')
      : (subjectGender === 'f' && person !== '1s' ? 'ghada' : 'ghadi');
    const sub = isAr ? (vEntry.subAr[person] || vEntry.subAr['1s']) : (vEntry.subDr[person] || vEntry.subDr['1s']);
    return `${futParticle} ${sub}`;
  }
  return isAr ? (vEntry.presAr[person] || vEntry.presAr['1s']) : (vEntry.presDr[person] || vEntry.presDr['1s']);
}

// ---------- 4 bis. v10.7 : conjugaison amazighe (shi, tzm, rif, zgh), à faire relire par des locuteurs natifs ----------
// riɣ / xseɣ (« je veux ») + ad + aoriste ; présent ar / da ; futur rad / ad. Chaque forme : [latin, tifinagh].

function amzModalForm(code, person, tense) {
  const isRif = code === 'rif';
  const base = isRif
    ? { '1s': ['xseɣ', 'ⵅⵙⵖ'], '3ms': ['ixs', 'ⵉⵅⵙ'], '3fs': ['txs', 'ⵜⵅⵙ'] }
    : { '1s': ['riɣ', 'ⵔⵉⵖ'], '3ms': ['ira', 'ⵉⵔⴰ'], '3fs': ['tra', 'ⵜⵔⴰ'] };
  const [lat, tif] = base[person] || base['1s'];
  if (tense === 'past') {
    if (isRif) return { lat: `tuɣa ${lat}`, tif: `ⵜⵓⵖⴰ ${tif}` };
    const aux = person === '3ms' ? ['illa', 'ⵉⵍⵍⴰ'] : person === '3fs' ? ['tlla', 'ⵜⵍⵍⴰ'] : ['lliɣ', 'ⵍⵍⵉⵖ'];
    return { lat: `${aux[0]} ${lat}`, tif: `${aux[1]} ${tif}` };
  }
  if (tense === 'future') {
    const p = isRif ? ['ad', 'ⴰⴷ'] : ['rad', 'ⵔⴰⴷ'];
    return { lat: `${p[0]} ${lat}`, tif: `${p[1]} ${tif}` };
  }
  return { lat, tif };
}


// Lot AL (A19-22) : pour ces verbes, le passé des tables est celui d'un autre verbe (« genɣ » hier, « ṭṭṣeɣ » demain).
// En tarifit, la forme de base du bon verbe reste donc affichée, en attendant le passé donné par un locuteur natif.
const RIF_SANS_PASSE = new Set(['dormir', 'aller', 'regarder', 'ecouter']);

function amzVerbForm(verbKey, code, person, tense, afterWant) {
  const entry = AMAZIGH_VERBS[verbKey];
  if (!entry) return null;
  const aorMap = (code === 'rif' && entry.aorRif) ? entry.aorRif : entry.aor;
  const [aLat, aTif] = aorMap[person] || aorMap['1s'];
  if (afterWant) {
    return { lat: `ad ${aLat}`, tif: `ⴰⴷ ${aTif}` };
  }
  if (tense === 'future') {
    const p = code === 'rif' ? ['ad', 'ⴰⴷ'] : ['rad', 'ⵔⴰⴷ'];
    return { lat: `${p[0]} ${aLat}`, tif: `${p[1]} ${aTif}` };
  }
  if (tense === 'past' && entry.past && !(code === 'rif' && RIF_SANS_PASSE.has(verbKey))) {
    const [pLat, pTif] = entry.past[person] || entry.past['1s'];
    return { lat: pLat, tif: pTif };
  }
  if (entry.pres && entry.pres[code] && tense !== 'past') {
    const [prLat, prTif] = entry.pres[code][person] || entry.pres[code]['1s'];
    return { lat: prLat, tif: prTif };
  }
  return { lat: aLat, tif: aTif };
}

function amzCardText(card, code) {
  if (!card || !isAmazighLang(code)) return { lat: card?.fr || '', tif: card?.fr || '' };
  const direct = card[code];
  if (direct && typeof direct === 'object') return { lat: direct.lat || direct.tif || card.fr, tif: direct.tif || direct.lat || card.fr };
  const lex = amazighEntry(card.fr, code);
  if (lex) return lex;
  return { lat: card.fr || '', tif: card.fr || '' };
}

// ---------- 5. Moteur principal d'inflexion contextuelle de la bande de phrase ----------
export function inflectStrip(stripItems = [], { tense = currentTense, lang: optLang = null, scriptMode = 'both' } = {}) {
  if (!Array.isArray(stripItems) || !stripItems.length) {
    return { tokens: [], sentenceFr: '', sentenceDr: '', sentenceAr: '', sentenceExtra: '', extraLang: null, sentenceAmazigh: '', sentenceAmazighLat: '', sentenceAmazighTif: '' };
  }
  // v10.7 : variété amazighe de la phrase (celle demandée, sinon celle du premier mot amazigh).
  const amazighCode = isAmazighLang(optLang) ? optLang : (stripItems.find((it) => isAmazighLang(it?.lang))?.lang || null);

  let activePerson = '1s';
  let activeGender = childGenderCached === 'boy' ? 'm' : 'f';
  // Où en est la phrase : '' (rien), 'sujet' (« Papa » attend son verbe), 'verbe' (un verbe est dit),
  // 'emotion' (« je suis contente » est complète : la suite redonne le sujet), 'nom' (des noms, sans verbe).
  let etat = '';
  let afterModalWant = false;
  let vouloir = false; // « Je veux » sans verbe : le nom qui suit reçoit le sien (« manger », « boire »)
  let lastActionVerb = null;
  let lastNounGender = null;
  let lastNounDarija = null; // genre du mot darija, quand un nom vient d'être posé
  let lastNounPlural = false;
  let apresNom = false; // le mot d'avant est un nom : « du pain et de l'eau »
  let apresDemande = false; // « Donne-moi » vient d'être dit
  let sujetDit = false; // « Moi » est déjà dit : pas de deuxième « أنا »
  let attente = []; // adjectifs posés avant leur nom (« Petit » + « Ballon »)

  const tokens = [];
  const frParts = [];
  const drParts = [];
  const arParts = [];
  const amzLatParts = [];
  const amzTifParts = [];
  const cartes = stripItems.map((it) => it?.card || it || {});

  const je = () => (frParts.length ? 'je' : 'Je');
  // Colle une forme conjuguée à son sujet : « Je » + « ai mangé » → « J'ai mangé ».
  const direFr = (forme) => {
    const dernier = frParts[frParts.length - 1];
    if (etat === 'sujet' && (dernier === 'Je' || dernier === 'je')) frParts[frParts.length - 1] = avecJe(forme, dernier); else frParts.push(forme);
  };
  // En darija, une virgule sépare les deux parties : chaque morceau garde son vrai son.
  const virguleFr = () => { if (frParts.length && !/[?!,.…]$/.test(frParts[frParts.length - 1])) frParts[frParts.length - 1] += ','; };
  const virguleDarija = () => {
    if (!arParts.length || /[؟?!،,.…]$/.test(arParts[arParts.length - 1])) return;
    arParts[arParts.length - 1] += '،';
    drParts[drParts.length - 1] += ',';
  };

  for (let i = 0; i < stripItems.length; i += 1) {
    const card = cartes[i];
    const lang = stripItems[i]?.lang || 'fr';
    const key = cardSlugKey(card);
    const nextCard = cartes[i + 1] || null;
    const etiquette = (amz, dr, ar, fr) => (isAmazighLang(lang)
      ? formatAmazighText(amz || amzCardText(card, lang), scriptMode)
      : (lang === 'dr' ? drAffiche(dr, ar) : fr));

    // Cas 1 : Carte Sujet / Personne (Moi, Papa, Maman, Sœur, « Tonton »...)
    const sujet = sujetDe(card, key);
    const avecQui = i > 0 && cardSlugKey(cartes[i - 1]) === 'avec'; // « Avec Moi », « Avec Papa » : ce n'est pas le sujet
    const suite = !avecQui && appelleUnSujet(nextCard, cartes[i + 2], tense);
    if (sujet && (sujet.person === '1s' || sujet.connu || suite)) {
      const moi = sujet.person === '1s';
      if (moiPuisDemande(card, nextCard)) { // « Moi » + « Donne-moi » : rien à ajouter à la phrase, sauf en amazigh où le mot reste
        const nekk = amazighCode ? (AMAZIGH_SUBJECTS[card.id]?.[amazighCode] || amzCardText(card, amazighCode)) : null;
        if (nekk) { amzLatParts.push(nekk.lat); amzTifParts.push(nekk.tif); }
        tokens.push(isAmazighLang(lang) ? { card, lang, displayLabel: etiquette(nekk) } : { card, lang, displayLabel: '', dejaDit: true });
        continue;
      }
      const nextIsJeVeux = estJeVeux(nextCard);
      const seul = moi && !suite; // « Moi J'ai mal », « Avec moi »
      // « Je veux » + « Moi » + « Eau » : « Moi » ne coupe pas la phrase en cours.
      if (!avecQui && !(seul && activePerson === '1s' && etat)) {
        activePerson = sujet.person;
        activeGender = sujet.gender;
        etat = seul ? '' : 'sujet';
        afterModalWant = false;
        vouloir = false;
      }
      if (moi || !avecQui) sujetDit = true;
      lastNounGender = null;
      apresNom = false;

      // Conserve le sujet tiers (« Maman » + « Je veux » -> « Maman veut... ») ; évite seulement le doublon « Je Je veux »
      const frMoi = seul || avecQui ? (/moi/i.test(card.fr || 'moi') ? (frParts.length ? 'moi' : 'Moi') : card.fr) : je();
      const frWord = (nextIsJeVeux && moi && !seul) ? '' : (moi ? frMoi : (card.fr || sujet.fr));
      const drWord = moi ? sujet.dr : (card.dr || sujet.dr || card.ar || card.fr);
      const arWord = moi ? sujet.ar : (card.ar || sujet.ar || card.dr || card.fr);

      const amzSub = amazighCode ? (AMAZIGH_SUBJECTS[card.id]?.[amazighCode] || amzCardText(card, amazighCode)) : null;
      const amzWord = (amzSub && !(nextIsJeVeux && moi)) ? amzSub : null;
      if (amzWord) { amzLatParts.push(amzWord.lat); amzTifParts.push(amzWord.tif); }

      if (frWord) frParts.push(frWord);
      drParts.push(drWord);
      arParts.push(arWord);

      tokens.push({ card, lang, displayLabel: etiquette(amzSub, drWord, arWord, frWord || 'Je') });
      continue;
    }

    // Cas 2 : Carte modale « Je veux / Bghit » (avec support complet Hier / Maintenant / Après en FR et Darija)
    if (estJeVeux(card)) {
      const isThird = (etat === 'sujet' || etat === 'emotion' || etat === 'verbe') && activePerson !== '1s';

      let frModal = isThird ? 'veut' : 'veux';
      let drModal = activePerson === '3ms' ? 'bgha' : activePerson === '3fs' ? 'bghat' : 'bghit';
      let arModal = activePerson === '3ms' ? 'بغى' : activePerson === '3fs' ? 'بغات' : 'بغيت';

      if (tense === 'past') {
        frModal = isThird ? 'voulait' : 'voulais';
        drModal = activePerson === '3ms' ? 'kan bgha' : activePerson === '3fs' ? 'kanet bghat' : 'kount bghit';
        arModal = activePerson === '3ms' ? 'كان بغى' : activePerson === '3fs' ? 'كانت بغات' : 'كنت بغيت';
      } else if (tense === 'future') {
        frModal = isThird ? 'voudra' : 'voudrais';
        drModal = activePerson === '3ms' ? 'ghadi ybghi' : activePerson === '3fs' ? 'ghada tbghi' : 'ghadi nbghi';
        arModal = activePerson === '3ms' ? 'غادي يبغي' : activePerson === '3fs' ? 'غادة تبغي' : 'غادي نبغي';
      }

      const amzModal = amazighCode ? amzModalForm(amazighCode, activePerson, tense) : null;
      if (amzModal) { amzLatParts.push(amzModal.lat); amzTifParts.push(amzModal.tif); }

      frParts.push(etat === 'emotion' ? reprise(frModal, activePerson) : (isThird ? frModal : `${je()} ${frModal}`));
      drParts.push(drModal);
      arParts.push(arModal);
      afterModalWant = true;
      vouloir = true;
      lastActionVerb = 'want';
      lastNounGender = null;
      apresNom = false;
      etat = 'verbe';

      tokens.push({ card, lang, displayLabel: etiquette(amzModal || (isAmazighLang(lang) ? amzModalForm(lang, activePerson, tense) : null), drModal, arModal, isThird ? frModal : `Je ${frModal}`) });
      continue;
    }

    // Cas 3 : Verbe d'action (Manger, Boire, Jouer, Dormir, Laver...)
    if (card.gram === 'verb' || VERBS[key]) {
      const demande = demandeDe(card);
      const refus = Boolean(demande) && estRefus(cartes[i - 1]);
      const lie = vouloir || refus; // « Je veux que tu me donnes », « Je ne veux pas que tu me donnes »
      const donneur = etat === 'sujet' || vouloir ? activePerson : '1s'; // « Papa » + « Donne-moi »
      const recu = demande?.moi[lie ? 'vouloir' : tense]?.[donneur];
      // « Papa, donne-moi » au présent. Au passé et après « veut », sans son pour « عطاني », la phrase d'avant reste : « Papa a donné ».
      if (demande && (recu || donneur === '1s' || (tense === 'present' && !vouloir))) {
        const amzVerb = amazighCode ? amzCardText(card, amazighCode) : null;
        if (amzVerb) { amzLatParts.push(amzVerb.lat); amzTifParts.push(amzVerb.tif); }
        const [mots, vDr, vAr] = recu || [lie ? demande.veux : demande.fr, demande.dr, demande.ar];
        const vFr = frParts.length ? mots : mots.charAt(0).toUpperCase() + mots.slice(1);
        const suit = recu && (lie || donneur !== '1s'); // « Papa va me donner » : une seule phrase, sans virgule
        if (!lie && !suit) virguleFr(); // « Papa, donne-moi », « Non, donne-moi »
        if (!refus && !suit) virguleDarija();
        frParts.push(vFr);
        drParts.push(vDr);
        arParts.push(vAr);
        tokens.push({ card, lang, displayLabel: etiquette(amzVerb, vDr, vAr, vFr) });
        [activePerson, activeGender] = ['1s', childGenderCached === 'boy' ? 'm' : 'f']; // la suite parle de l'enfant : « donne-moi à manger »
        afterModalWant = true;
        vouloir = false;
        lastActionVerb = key;
        lastNounGender = null;
        apresNom = false;
        sujetDit = false;
        apresDemande = true;
        etat = 'verbe';
        continue;
      }
      const vDarija = entreeDarija(VERBS, card);
      const { forme, conjugue } = conjugateVerbFr(VERBS[key] || null, card, activePerson, tense, afterModalWant, activeGender);
      const vFr = (apresDemande && conjugue ? (apresNom ? 'pour ' : 'à ') : '') + forme; // « Donne-moi à manger », « Donne-moi le ballon pour jouer »
      apresDemande = false;
      const vDr = conjugateVerbDr(vDarija, card, activePerson, tense, afterModalWant, activeGender, 'dr');
      const vAr = conjugateVerbDr(vDarija, card, activePerson, tense, afterModalWant, activeGender, 'ar');

      // Amazigh : calculé avant la mise à jour de afterModalWant (après « riɣ » : ad + aoriste).
      const amzVerb = amazighCode ? (amzVerbForm(AMAZIGH_VERBS[key] ? key : cleDeIdentifiant(card), amazighCode, activePerson, tense, afterModalWant) || amzCardText(card, amazighCode)) : null;
      if (amzVerb) { amzLatParts.push(amzVerb.lat); amzTifParts.push(amzVerb.tif); }

      let labelFr = vFr;
      if (conjugue && !afterModalWant && etat !== 'sujet') {
        labelFr = activePerson === '1s' ? avecJe(vFr) : vFr;
        frParts.push(etat === 'emotion' ? reprise(vFr, activePerson) : (activePerson === '1s' ? avecJe(vFr, je()) : vFr));
      } else direFr(vFr);
      drParts.push(vDr);
      arParts.push(vAr);
      afterModalWant = true;
      vouloir = false;
      lastActionVerb = key;
      lastNounGender = null;
      apresNom = false;
      etat = 'verbe';

      tokens.push({ card, lang, displayLabel: etiquette(amzVerb, vDr, vAr, labelFr) });
      continue;
    }

    // Cas 4 : Émotion ou Adjectif (avec support complet Hier « J'étais contente / Kount fer7ana » et Après « Je serai contente / Ghadi nkoun fer7ana »)
    const adj = ADJECTIVES[key];
    if (adj) {
      // Lot AL (A19-10, A19-11) : une émotion parle de la personne ; un adjectif suit son nom, même posé avant lui.
      const emotion = Boolean(adj.auxType);
      const nomSuivant = emotion || apresNom ? null : genreNom(nextCard);
      const targetGender = emotion ? activeGender : (nomSuivant || lastNounGender || activeGender);
      const adjFr = (adj.fr[targetGender] || adj.fr.m) + (!emotion && !nomSuivant && lastNounGender && lastNounPlural ? 's' : '');
      const adjDarija = entreeDarija(ADJECTIVES, card);
      const genreDarija = nomSuivant ? genreNomDarija(nextCard) : (!emotion && lastNounGender && lastNounDarija) || targetGender;
      const adjDrBase = adjDarija ? (adjDarija.dr[genreDarija] || adjDarija.dr.m) : (card.dr || card.ar || '');
      const adjArBase = adjDarija ? (adjDarija.ar[genreDarija] || adjDarija.ar.m) : (card.ar || card.dr || '');

      let labelFr = adjFr;
      let phraseDr = adjDrBase;
      let phraseAr = adjArBase;
      const vouloirEtre = emotion && vouloir && !apresNom;
      const complete = !vouloirEtre && (emotion || (etat === 'sujet' && !nomSuivant)); // « Papa » + « Grand » : « Papa est grand »
      if (vouloirEtre) {
        labelFr = etreFr(adjFr, adj.auxType); // « Je veux être contente »
        phraseDr = `${VERBE_ETRE_DARIJA.dr[activePerson]} ${adjDrBase}`;
        phraseAr = `${VERBE_ETRE_DARIJA.ar[activePerson]} ${adjArBase}`;
        frParts.push(labelFr);
        apresNom = true; // « Je veux être contente et jouer au ballon »
      } else if (complete) {
        const avoir = adj.auxType === 'avoir' || (!emotion && ['chaud', 'froid'].includes(key)); // « J'ai froid »
        const copFr = (avoir ? COPULA_AVOIR_FR : COPULA_ETRE_FR)[tense][activePerson];
        const phraseFr = `${copFr} ${avoir ? adj.fr.m : adjFr}`;
        const encore = etat === 'verbe' || etat === 'emotion'; // une première phrase est déjà complète
        labelFr = etat === 'sujet' || activePerson !== '1s' ? phraseFr : avecJe(phraseFr);
        // « أنا فرحانة » ; au passé et au futur, « كنت » et « غادي نكون » disent déjà qui parle.
        const pronom = tense === 'present' && (encore || (etat !== 'sujet' && !sujetDit)) ? PRONOM_DARIJA[activePerson] : ['', ''];
        phraseDr = [pronom[0], copulaDrForState(activePerson, targetGender, tense, false), adjDrBase].filter(Boolean).join(' ');
        phraseAr = [pronom[1], copulaDrForState(activePerson, targetGender, tense, true), adjArBase].filter(Boolean).join(' ');
        if (encore || etat === 'nom') virguleDarija();
        if (encore) frParts.push(reprise(phraseFr, activePerson));
        else if (etat === 'sujet') direFr(phraseFr);
        else frParts.push(activePerson === '1s' ? avecJe(phraseFr, je()) : phraseFr);
      } else if (nomSuivant) attente.push({ key, fr: adjFr, dr: adjDrBase, ar: adjArBase });
      else frParts.push(adjFr);
      if (!nomSuivant) { drParts.push(phraseDr); arParts.push(phraseAr); }
      if (complete) {
        etat = 'emotion';
        afterModalWant = false;
        vouloir = false;
        lastActionVerb = null;
        lastNounGender = null;
        apresNom = false;
      }

      const amzAdj = amazighCode ? amzCardText(card, amazighCode) : null;
      if (amzAdj) { amzLatParts.push(amzLatParts.length ? amzAdj.lat.toLowerCase() : amzAdj.lat); amzTifParts.push(amzAdj.tif); }
      tokens.push({ card, lang, displayLabel: etiquette(amzAdj, phraseDr, phraseAr, labelFr) });
      continue;
    }

    // Cas 5 : Nom (Aliment, Boisson, Jouet, Lieu) + Insertion automatique du verbe sous-entendu après « Je veux »
    if (card.gram === 'noun' || NOUNS[key]) {
      const nEntry = NOUNS[key] || {};
      const ecrit = String(card.fr || card.dr || card.ar || ''); // une carte partagée peut n'avoir que la darija (A19-21)
      const mot = NOUNS[key] || darijaOf(ecrit) ? ecrit.toLowerCase() : ecrit; // « Oreo », « Peppa Pig » : écrit comme le parent

      const impliedKey = vouloir ? inferImpliedVerbKey(card, key) : null;
      const impliedVerb = impliedKey && impliedKey !== lastActionVerb ? VERBS[impliedKey] : null;
      // Lot AL (A19-19) : deux noms de suite. « et » (une virgule en darija), sauf devant un lieu : « au ballon au parc ».
      const lie = apresNom && (Boolean(impliedVerb) || card.cat !== 'lieux');
      if (lie) { frParts.push('et'); virguleDarija(); }

      let impliedVerbCardId = null;
      let impliedFrWord = '';
      let impliedDrWord = '';
      let impliedArWord = '';
      if (impliedVerb) {
        impliedFrWord = impliedVerb.infFr;
        impliedDrWord = impliedVerb.subDr[activePerson] || impliedVerb.subDr['1s'];
        impliedArWord = impliedVerb.subAr[activePerson] || impliedVerb.subAr['1s'];
        frParts.push(impliedFrWord);
        drParts.push(impliedDrWord);
        arParts.push(impliedArWord);
        if (amazighCode) {
          const amzImp = amzVerbForm(impliedKey, amazighCode, activePerson, tense, true);
          if (amzImp) { amzLatParts.push(amzImp.lat); amzTifParts.push(amzImp.tif); }
        }
        lastActionVerb = impliedKey;
        impliedVerbCardId = impliedVerb.cardId || null;
      }

      const isLocativeContext = AVEC_LIEU.has(lastActionVerb) && nEntry.locFr;
      const isPartitiveContext = ['want', 'manger', 'boire', 'donner', 'couper', 'ecouter'].includes(lastActionVerb);

      const frNoun = isLocativeContext
        ? nEntry.locFr
        : isPartitiveContext
          ? (nEntry.partFr || nEntry.defFr || mot)
          : (nEntry.defFr || mot);
      // « بابا للجردة » (Papa, au parc), « كورة للجردة » (le ballon, au parc) : sans verbe, le lieu garde sa préposition.
      const elliptique = etat === 'sujet' || (apresNom && card.cat === 'lieux');
      const { ar: arNoun, dr: drNoun } = nomDarija(card, { verbe: lastActionVerb === 'want' ? null : lastActionVerb, qualifie: attente.length > 0 || estAdjectif(nextCard), seul: !arParts.length && !nextCard && !attente.length, elliptique });
      lastNounGender = nEntry.gender || 'm';
      lastNounDarija = genreNomDarija(card);
      lastNounPlural = /^(?:des|les) /.test(frNoun);

      frParts.push(attente.reduce((nom, a) => avecAdjectif(nom, a, lastNounGender, lastNounPlural), frNoun));
      drParts.push([drNoun, ...attente.map((a) => a.dr)].join(' '));
      arParts.push([arNoun, ...attente.map((a) => a.ar)].join(' '));
      attente = [];
      apresNom = true;
      etat ||= 'nom';

      const amzNoun = amazighCode ? amzCardText(card, amazighCode) : null;
      if (amzNoun) {
        let prepLat = '';
        let prepTif = '';
        if (AVEC_LIEU.has(lastActionVerb) && card.cat === 'lieux') {
          prepLat = amazighCode === 'rif' ? 'ɣer ' : 's ';
          prepTif = amazighCode === 'rif' ? 'ⵖⵔ ' : 'ⵙ ';
        } else if (lastActionVerb === 'jouer' && card.cat === 'jouer') {
          prepLat = 's ';
          prepTif = 'ⵙ ';
        }
        amzLatParts.push(`${prepLat}${amzNoun.lat.toLowerCase()}`);
        amzTifParts.push(`${prepTif}${amzNoun.tif}`);
      }

      // v10.0 : l'étiquette sous la carte garde le verbe sous-entendu (« manger du pain » / « nakoul l-khobz »)
      tokens.push({
        card,
        lang,
        impliedVerbCardId,
        displayLabel: etiquette(amzNoun, [impliedDrWord, drNoun].filter(Boolean).join(' '), [impliedArWord, arNoun].filter(Boolean).join(' '), [impliedFrWord, frNoun].filter(Boolean).join(' ')),
      });
      continue;
    }

    // Cas 6 : Mots sociaux / outils
    const fallbackFr = (card.sayFr || card.fr || '').trim();
    const fallbackDr = (card.dr || card.fr || '').trim();
    const fallbackAr = (card.sayAr || card.ar || card.dr || card.fr || '').trim();
    frParts.push(fallbackFr);
    drParts.push(fallbackDr);
    arParts.push(fallbackAr);
    if (RELATIONS.has(key)) vouloir = false; // « Je veux » + « Avec » + « Pain » : pas de « manger » glissé au milieu
    apresNom = false;
    const amzFall = amazighCode ? amzCardText(card, amazighCode) : null;
    if (amzFall) { amzLatParts.push(amzFall.lat); amzTifParts.push(amzFall.tif); }
    tokens.push({ card, lang, displayLabel: etiquette(amzFall, fallbackDr, fallbackAr, fallbackFr) });
  }

  const sentenceFr = frParts
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const sentenceDr = drParts.join(' ').replace(/\s+/g, ' ').trim();
  const sentenceAr = arParts.join(' ').replace(/\s+/g, ' ').trim();

  const amzLatJoined = amzLatParts.join(' ').replace(/\s+/g, ' ').trim();
  const sentenceAmazighLat = amzLatJoined.charAt(0).toUpperCase() + amzLatJoined.slice(1);
  const sentenceAmazighTif = amzTifParts.join(' ').replace(/\s+/g, ' ').trim();
  const sentenceAmazigh = amazighCode
    ? formatAmazighText({ lat: sentenceAmazighLat, tif: sentenceAmazighTif }, scriptMode)
    : '';

  // v10.22 (Lot 2) : phrase dans une langue « extra » (en, es, de, it, pt, nl, tr, zh). Le moteur ne
  // conjugue pas encore ces langues : on assemble leurs mots traduits dans leur forme vocale. Plus
  // jamais de repli silencieux vers le français (exigence du cahier des charges §3.1).
  const extraCodes = stripItems.map((it) => it?.lang).filter(Boolean);
  // Lot AL (A08-10) : dès le premier mot ; avant, un seul mot anglais affichait « le pain » dans le bandeau.
  const extraLang = extraCodes.length === stripItems.length && extraCodes.length >= 1
    && extraCodes.every((l) => l === extraCodes[0]) && extraCodes[0] !== 'fr' && extraCodes[0] !== 'dr' && !isAmazighLang(extraCodes[0])
    ? extraCodes[0] : null;
  const sentenceExtra = extraLang
    ? stripItems.filter((it, i) => !moiDejaDit(stripItems, i)).map((it) => cardSpeechText(it?.card || it, extraLang)).join(' ').replace(/\s+/g, ' ').trim()
    : '';

  return {
    tokens,
    sentenceFr,
    sentenceDr,
    sentenceAr,
    sentenceExtra,
    extraLang,
    sentenceAmazigh,
    sentenceAmazighLat,
    sentenceAmazighTif,
  };
}
