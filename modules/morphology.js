// Fichier : modules/morphology.js
// Rôle : moteur morphologique et syntaxique bilingue (français, darija, amazigh), 100 % hors ligne.
// Version : v10.62 (Lot 17) — tables statiques déplacées dans morphology-data.js.
// Dépendances : morphology-data.js, db.js, languages.js, error-log.js.
// API exportée : loadMorphologyState, getTense, setTense, getChildGender, setChildGender, inflectStrip, inflectSentenceStrip, renderMorphologyBar.
// État partagé : aucun state.* ; réglages IndexedDB (childGender, tense).
// Journal : LOG_TYPES.JS_RUNTIME. Tests : tools/test-morphology*.mjs.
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
import { h } from './util.js';
import { isAmazighLang, formatAmazighText, cardSpeechText, getDarijaScript } from './languages.js';
import { amazighEntry } from './amazigh-lexicon.js';
import { VERBS, COPULA_ETRE_FR, COPULA_AVOIR_FR, ADJECTIVES, NOUNS, AMAZIGH_SUBJECTS, AMAZIGH_VERBS } from './morphology-data.js';

// v10.24 : le moteur conjugue déjà la darija dans les deux écritures (les tableaux « dr » et « ar »).
// Le mot affiché sous la carte suit donc le réglage parent « Écriture darija » ; la forme latine ne
// sert plus de secours que si la forme arabe manque.
const drAffiche = (latin, arabe) => (getDarijaScript() === 'latin' ? latin : (arabe || latin));

let currentTense = 'present'; // 'past' | 'present' | 'future'
let childGenderCached = 'girl'; // 'girl' | 'boy' (configurable dans le profil)

export async function loadMorphologyState() {
  const savedGender = await db.getSetting('childGender');
  if (savedGender === 'boy' || savedGender === 'girl') childGenderCached = savedGender;
  setLocaleChildGender(childGenderCached); // v10.40 : les autres langues s'accordent aussi
}

export const getTense = () => currentTense;
export function setTense(tense) {
  if (['past', 'present', 'future'].includes(tense)) currentTense = tense;
}

export const getChildGender = () => childGenderCached;
export async function setChildGender(gender) {
  childGenderCached = gender === 'boy' ? 'boy' : 'girl';
  setLocaleChildGender(childGenderCached);
  await db.setSetting('childGender', childGenderCached);
}

// ---------- 1. Base morphologique des personnes / sujets ----------
const SUBJECTS = {
  'c-personnes-moi': { person: '1s', gender: () => (childGenderCached === 'boy' ? 'm' : 'f'), fr: 'Je', dr: 'Ana', ar: 'أنا' },
  'c-personnes-papa': { person: '3ms', gender: () => 'm', fr: 'Papa', dr: 'Baba', ar: 'بابا' },
  'c-personnes-papi': { person: '3ms', gender: () => 'm', fr: 'Papi', dr: 'Jeddi', ar: 'جدي' },
  'c-personnes-maman': { person: '3fs', gender: () => 'f', fr: 'Maman', dr: 'Mama', ar: 'ماما' },
  'c-personnes-sibling': { person: '3fs', gender: () => 'f', fr: 'Sœur / Frère', dr: 'Khti / Khoya', ar: 'ختي / خويا' },
  'c-personnes-therapist': { person: '3fs', gender: () => 'f', fr: 'Thérapeute', dr: 'Psy', ar: 'المعالج' },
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


function inferImpliedVerbKey(card, key) {
  if (NOUNS[key]?.impliedVerb) return NOUNS[key].impliedVerb;
  if (!card) return null;
  if (card.cat === 'manger') return 'manger';
  if (card.cat === 'boire') return 'boire';
  if (card.cat === 'jouer') return 'jouer';
  if (card.cat === 'lieux') return 'aller';
  return null;
}

const normSlug = (str) => String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function cardSlugKey(card) {
  if (!card) return '';
  if (card.id) {
    const parts = card.id.split('-');
    if (parts.length >= 3) return parts.slice(2).join('-');
  }
  return normSlug(card.fr);
}

function fallbackConjugateFr(infinitive, person, tense) {
  const inf = String(infinitive || '').trim().toLowerCase();
  if (tense === 'future') {
    const aller = person === '1s' ? 'vais' : 'va';
    return `${aller} ${inf}`;
  }
  if (inf.endsWith('er') && inf !== 'aller') {
    const stem = inf.slice(0, -2);
    if (tense === 'past') {
      const avoir = person === '1s' ? 'ai' : 'a';
      return `${avoir} ${stem}é`;
    }
    return `${stem}e`;
  }
  return inf;
}

function conjugateVerbFr(vEntry, infFallback, person, tense, afterModal) {
  if (afterModal) return vEntry ? vEntry.infFr : String(infFallback || '').toLowerCase();
  if (!vEntry) return fallbackConjugateFr(infFallback, person, tense);
  if (tense === 'past') {
    const aux = person === '1s' ? 'ai' : 'a';
    return `${aux} ${vEntry.ppFr}`;
  }
  if (tense === 'future') {
    const aller = person === '1s' ? 'vais' : 'va';
    return `${aller} ${vEntry.infFr}`;
  }
  return vEntry.presFr[person] || vEntry.presFr['1s'];
}

function conjugateVerbDr(vEntry, drFallback, person, tense, afterModal, subjectGender = 'f', langMode = 'dr') {
  const isAr = langMode === 'ar';
  if (!vEntry) return drFallback;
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
  if (tense === 'past' && entry.past) {
    const [pLat, pTif] = entry.past[person] || entry.past['1s'];
    return { lat: pLat, tif: pTif };
  }
  if (entry.pres && entry.pres[code]) {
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
    return { tokens: [], sentenceFr: '', sentenceDr: '', sentenceAr: '', sentenceExtra: '', extraLang: null, sentenceAmazigh: '', sentenceAmazighLat: '', sentenceAmazighTif: '', displayText: '', speechText: '' };
  }
  // v10.7 : variété amazighe de la phrase (celle demandée, sinon celle du premier mot amazigh).
  const amazighCode = isAmazighLang(optLang) ? optLang : (stripItems.find((it) => isAmazighLang(it?.lang))?.lang || null);

  let activePerson = '1s';
  let activeGender = childGenderCached === 'boy' ? 'm' : 'f';
  let hasExplicitSubject = false;
  let afterModalWant = false;
  let lastActionVerb = null;
  let lastNounGender = null;

  const tokens = [];
  const frParts = [];
  const drParts = [];
  const arParts = [];
  const amzLatParts = [];
  const amzTifParts = [];

  for (let i = 0; i < stripItems.length; i += 1) {
    const item = stripItems[i];
    const card = item?.card || item;
    const lang = item?.lang || 'fr';
    const key = cardSlugKey(card);
    const nextItem = stripItems[i + 1];
    const nextCard = nextItem?.card || nextItem || null;

    // Cas 1 : Carte Sujet / Personne (Moi, Papa, Maman, Sœur...)
    if (SUBJECTS[card.id]) {
      const subj = SUBJECTS[card.id];
      const nextIsJeVeux = nextCard && (nextCard.id === 'c-base-je-veux' || cardSlugKey(nextCard) === 'je-veux');
      activePerson = subj.person;
      activeGender = subj.gender();
      hasExplicitSubject = true;
      afterModalWant = false;
      lastNounGender = null;

      // Conserve le sujet tiers (« Maman » + « Je veux » -> « Maman veut... ») ; évite seulement le doublon « Je Je veux »
      const frWord = (nextIsJeVeux && activePerson === '1s') ? '' : (card.id === 'c-personnes-moi' ? subj.fr : (card.fr || subj.fr));
      const drWord = card.id === 'c-personnes-moi' ? subj.dr : (card.dr || subj.dr);
      const arWord = card.id === 'c-personnes-moi' ? subj.ar : (card.ar || subj.ar);

      const amzSub = amazighCode ? (AMAZIGH_SUBJECTS[card.id]?.[amazighCode] || amzCardText(card, amazighCode)) : null;
      const amzWord = (amzSub && !(nextIsJeVeux && activePerson === '1s')) ? amzSub : null;
      if (amzWord) { amzLatParts.push(amzWord.lat); amzTifParts.push(amzWord.tif); }

      if (frWord) frParts.push(frWord);
      drParts.push(drWord);
      arParts.push(arWord);

      tokens.push({
        card,
        lang,
        displayLabel: isAmazighLang(lang)
          ? formatAmazighText(amzSub || amzCardText(card, lang), scriptMode)
          : (lang === 'dr' ? drAffiche(drWord, arWord) : (frWord || 'Je')),
      });
      continue;
    }

    // Cas 2 : Carte modale « Je veux / Bghit » (avec support complet Hier / Maintenant / Après en FR et Darija)
    if (card.id === 'c-base-je-veux' || key === 'je-veux') {
      afterModalWant = true;
      lastActionVerb = 'want';
      const isThird = hasExplicitSubject && activePerson !== '1s';

      let frModal = isThird ? 'veut' : 'Je veux';
      let drModal = activePerson === '3ms' ? 'bgha' : activePerson === '3fs' ? 'bghat' : 'bghit';
      let arModal = activePerson === '3ms' ? 'بغى' : activePerson === '3fs' ? 'بغات' : 'بغيت';

      if (tense === 'past') {
        frModal = isThird ? 'voulait' : 'Je voulais';
        drModal = activePerson === '3ms' ? 'kan bgha' : activePerson === '3fs' ? 'kanet bghat' : 'kount bghit';
        arModal = activePerson === '3ms' ? 'كان بغى' : activePerson === '3fs' ? 'كانت بغات' : 'كنت بغيت';
      } else if (tense === 'future') {
        frModal = isThird ? 'voudra' : 'Je voudrais';
        drModal = activePerson === '3ms' ? 'ghadi ybghi' : activePerson === '3fs' ? 'ghada tbghi' : 'ghadi nbghi';
        arModal = activePerson === '3ms' ? 'غادي يبغي' : activePerson === '3fs' ? 'غادة تبغي' : 'غادي نبغي';
      }

      const amzModal = amazighCode ? amzModalForm(amazighCode, activePerson, tense) : null;
      if (amzModal) { amzLatParts.push(amzModal.lat); amzTifParts.push(amzModal.tif); }

      hasExplicitSubject = true;
      frParts.push(frModal);
      drParts.push(drModal);
      arParts.push(arModal);

      tokens.push({
        card,
        lang,
        displayLabel: isAmazighLang(lang)
          ? formatAmazighText(amzModal || amzModalForm(lang, activePerson, tense), scriptMode)
          : (lang === 'dr' ? drAffiche(drModal, arModal) : frModal),
      });
      continue;
    }

    // Cas 3 : Verbe d'action (Manger, Boire, Jouer, Dormir, Laver...)
    if (card.gram === 'verb' || VERBS[key]) {
      const vEntry = VERBS[key] || null;
      const vFr = conjugateVerbFr(vEntry, card.fr, activePerson, tense, afterModalWant);
      const vDr = conjugateVerbDr(vEntry, card.dr, activePerson, tense, afterModalWant, activeGender, 'dr');
      const vAr = conjugateVerbDr(vEntry, card.ar || card.dr, activePerson, tense, afterModalWant, activeGender, 'ar');

      let fullFrVerb = vFr;
      if (!hasExplicitSubject && !afterModalWant) {
        fullFrVerb = `Je ${vFr}`;
        hasExplicitSubject = true;
      }

      // Amazigh : calculé avant la mise à jour de afterModalWant (après « riɣ » : ad + aoriste).
      const amzVerb = amazighCode ? (amzVerbForm(key, amazighCode, activePerson, tense, afterModalWant) || amzCardText(card, amazighCode)) : null;
      if (amzVerb) { amzLatParts.push(amzVerb.lat); amzTifParts.push(amzVerb.tif); }

      afterModalWant = true;
      lastActionVerb = key;
      lastNounGender = null;

      frParts.push(fullFrVerb);
      drParts.push(vDr);
      arParts.push(vAr);

      tokens.push({
        card,
        lang,
        displayLabel: isAmazighLang(lang)
          ? formatAmazighText(amzVerb || amzCardText(card, lang), scriptMode)
          : (lang === 'dr' ? drAffiche(vDr, vAr) : fullFrVerb),
      });
      continue;
    }

    // Cas 4 : Émotion ou Adjectif (avec support complet Hier « J'étais contente / Kount fer7ana » et Après « Je serai contente / Ghadi nkoun fer7ana »)
    if (card.cat === 'emotions' || ADJECTIVES[key]) {
      const adj = ADJECTIVES[key];
      const targetGender = lastNounGender || activeGender;
      if (adj) {
        const adjFr = adj.fr[targetGender] || adj.fr.m;
        const adjDrBase = adj.dr[targetGender] || adj.dr.m;
        const adjArBase = adj.ar[targetGender] || adj.ar.m;

        let phraseFr = adjFr;
        let phraseDr = adjDrBase;
        let phraseAr = adjArBase;

        if (adj.auxType && !lastNounGender && !afterModalWant) {
          const tableFr = adj.auxType === 'avoir' ? COPULA_AVOIR_FR : COPULA_ETRE_FR;
          const copFr = (tableFr[tense] || tableFr.present)[activePerson] || 'suis';
          phraseFr = hasExplicitSubject ? `${copFr} ${adjFr}` : `Je ${copFr} ${adjFr}`;

          const copDr = copulaDrForState(activePerson, targetGender, tense, false);
          const copAr = copulaDrForState(activePerson, targetGender, tense, true);
          const needSubjDr = !hasExplicitSubject && activePerson === '1s' && tense === 'present';
          phraseDr = [needSubjDr ? 'Ana' : '', copDr, adjDrBase].filter(Boolean).join(' ');
          phraseAr = [needSubjDr ? 'أنا' : '', copAr, adjArBase].filter(Boolean).join(' ');
          hasExplicitSubject = true;
        }

        frParts.push(phraseFr);
        drParts.push(phraseDr);
        arParts.push(phraseAr);

        const amzAdj = amazighCode ? amzCardText(card, amazighCode) : null;
        if (amzAdj) { amzLatParts.push(amzLatParts.length ? amzAdj.lat.toLowerCase() : amzAdj.lat); amzTifParts.push(amzAdj.tif); }

        tokens.push({
          card,
          lang,
          displayLabel: isAmazighLang(lang)
            ? formatAmazighText(amzAdj || amzCardText(card, lang), scriptMode)
            : (lang === 'dr' ? drAffiche(phraseDr, phraseAr) : phraseFr),
        });
        continue;
      }
    }

    // Cas 5 : Nom (Aliment, Boisson, Jouet, Lieu) + Insertion automatique du verbe sous-entendu après « Je veux »
    if (card.gram === 'noun' || NOUNS[key]) {
      const nEntry = NOUNS[key] || {};
      lastNounGender = nEntry.gender || 'm';

      let impliedVerbCardId = null;
      let impliedFrWord = '';
      let impliedDrWord = '';
      let impliedArWord = '';
      if (lastActionVerb === 'want') {
        const impliedKey = inferImpliedVerbKey(card, key);
        const impliedVerb = impliedKey ? VERBS[impliedKey] : null;
        if (impliedVerb) {
          const impFr = impliedVerb.infFr;
          const impDr = impliedVerb.subDr[activePerson] || impliedVerb.subDr['1s'];
          const impAr = impliedVerb.subAr[activePerson] || impliedVerb.subAr['1s'];
          frParts.push(impFr);
          drParts.push(impDr);
          arParts.push(impAr);
          if (amazighCode) {
            const amzImp = amzVerbForm(impliedKey, amazighCode, activePerson, tense, true);
            if (amzImp) { amzLatParts.push(amzImp.lat); amzTifParts.push(amzImp.tif); }
          }
          impliedFrWord = impFr;
          impliedDrWord = impDr;
          impliedArWord = impAr;
          lastActionVerb = impliedKey;
          impliedVerbCardId = impliedVerb.cardId || null;
        }
      }

      const isLocativeContext = ['jouer', 'courir', 'sauter', 'dormir', 'aller'].includes(lastActionVerb) && nEntry.locFr;
      const isPartitiveContext = ['want', 'manger', 'boire', 'donner', 'couper', 'ecouter'].includes(lastActionVerb);

      const frNoun = isLocativeContext
        ? nEntry.locFr
        : isPartitiveContext
          ? (nEntry.partFr || nEntry.defFr || card.fr.toLowerCase())
          : (nEntry.defFr || card.fr.toLowerCase());
      const drNoun = nEntry.dr || card.dr;
      const arNoun = nEntry.ar || card.ar || card.dr;

      frParts.push(frNoun);
      drParts.push(drNoun);
      arParts.push(arNoun);

      const amzNoun = amazighCode ? amzCardText(card, amazighCode) : null;
      if (amzNoun) {
        let prepLat = '';
        let prepTif = '';
        if (['jouer', 'courir', 'sauter', 'dormir', 'aller'].includes(lastActionVerb) && card.cat === 'lieux') {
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
        displayLabel: isAmazighLang(lang)
          ? formatAmazighText(amzNoun || amzCardText(card, lang), scriptMode)
          : (lang === 'dr'
            ? drAffiche([impliedDrWord, drNoun].filter(Boolean).join(' '), [impliedArWord, arNoun].filter(Boolean).join(' '))
            : [impliedFrWord, frNoun].filter(Boolean).join(' ')),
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
    const amzFall = amazighCode ? amzCardText(card, amazighCode) : null;
    if (amzFall) { amzLatParts.push(amzFall.lat); amzTifParts.push(amzFall.tif); }
    tokens.push({
      card,
      lang,
      displayLabel: isAmazighLang(lang)
        ? formatAmazighText(amzFall || amzCardText(card, lang), scriptMode)
        : (lang === 'dr' ? drAffiche(fallbackDr, fallbackAr) : fallbackFr),
    });
  }

  const sentenceFr = frParts
    .join(' ')
    .replace(/\bJe\s+([aàeéèêiîoôuùûh])/gi, "J'$1")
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
    ? stripItems.map((it) => cardSpeechText(it?.card || it, extraLang)).join(' ').replace(/\s+/g, ' ').trim()
    : '';

  // speechText : forme réellement dite par la voix du téléphone. Jamais le français quand l'enfant
  // parle une autre langue (l'amazigh garde le français affiché mais reste muet au téléphone).
  const speechText = extraLang ? sentenceExtra : sentenceFr;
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
    displayText: sentenceAmazigh || sentenceExtra || sentenceFr,
    speechText,
  };
}

// Alias de compatibilité
export const inflectSentenceStrip = inflectStrip;

// ---------- 6. Barre de temps & Aperçu de phrase conjuguée sous la bande de phrase ----------
export function renderMorphologyBar(stripItems, { lang = 'fr', scriptMode = 'both', onTenseChange, onSpeakNatural } = {}) {
  if (!stripItems || !stripItems.length) return null;
  const { sentenceFr, sentenceDr, sentenceAr, sentenceExtra, extraLang, sentenceAmazigh, sentenceAmazighLat, sentenceAmazighTif } = inflectStrip(stripItems, { tense: currentTense, lang, scriptMode });
  const amzActive = isAmazighLang(lang);
  // v10.22 (Lot 2) : plus de sous-titre français imposé. La phrase s'affiche dans la langue active ;
  // le français n'apparaît qu'en écho, et seulement quand la phrase est dite dans une autre langue.
  const textMain = extraLang
    ? (sentenceExtra || sentenceFr)
    : (amzActive ? (sentenceAmazigh || sentenceFr) : (lang === 'dr' ? (getDarijaScript() === 'latin' ? `${sentenceDr}  ·  ${sentenceAr}` : (sentenceAr || sentenceDr)) : sentenceFr));
  const extraEcho = extraLang && extraLang !== 'ar' && sentenceFr && sentenceFr !== sentenceExtra ? `🇫🇷 ${sentenceFr}` : '';
  const textSub = extraLang
    ? extraEcho
    : (amzActive || (lang === 'dr' && getDarijaScript() === 'latin') ? `🇫🇷 ${sentenceFr}` : '');

  // v10.7 : noms des temps en amazigh (à faire relire par des locuteurs natifs).
  const tenses = amzActive
    ? (lang === 'rif'
      ? [['past', '⏪ Iḍennaḍ'], ['present', '⏺️ Luxa'], ['future', '⏩ Deffir']]
      : [['past', '⏪ Iḍelli'], ['present', '⏺️ Dɣi'], ['future', '⏩ Deffir']])
    : [
      ['past', '⏪ Hier'],
      ['present', '⏺️ Maintenant'],
      ['future', '⏩ Après'],
    ];

  return h('div', { class: 'morph-bar' },
    h('div', { class: 'morph-tenses' }, tenses.map(([code, label]) => h('button', {
      type: 'button',
      class: `morph-tense-btn${currentTense === code ? ' active' : ''}`,
      onclick: () => {
        setTense(code);
        if (onTenseChange) onTenseChange(code);
      },
    }, label))),
    h('button', {
      type: 'button',
      class: 'morph-sentence-preview',
      onclick: () => {
        if (onSpeakNatural) onSpeakNatural({ sentenceFr, sentenceDr, sentenceAr, sentenceExtra, extraLang, sentenceAmazigh, sentenceAmazighLat, sentenceAmazighTif, lang });
      },
    },
    h('strong', {}, `✨ ${textMain}`),
    textSub ? h('small', {}, textSub) : null));
}
