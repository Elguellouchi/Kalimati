// mots-connus.js — Lot AM (v11.08) : du numéro d'un mot de Kalimati à son nom, dans les trois écritures.
// Sert à la famille (mots joints à la fiche, mots du plan) et au cabinet (mots reçus, mots à choisir). Aucune carte de la famille n'est lue.
// Dépendances : data.js, lexique-core.js, languages.js, ecran-arabe.js ; lexique-data.js chargé à la demande.
// API exportée : chargerMotsConnus, nomDuMot, MOTS_NEUTRES.
// État partagé : la liste, chargée une seule fois.
// Journal erreurs : aucun (l'appelant décide).
// Tests : tools/test-lot-am.mjs.
import { defaultCards } from '../data.js';
import { legacyIdOf } from './lexique-core.js';
import { formatDarijaText } from './languages.js';
import { arabicText } from './ecran-arabe.js';

// Cartes qui portent un prénom sur le téléphone de la famille : ici, toujours leur nom neutre.
export const MOTS_NEUTRES = {
  'c-personnes-moi': { fr: 'Moi', dr: 'Ana', ar: 'أنا', emoji: '🧒' },
  'c-personnes-sibling': { fr: 'Sœur / Frère', dr: 'Khti / Khoya', ar: 'ختي / خويا', emoji: '👧' },
  'c-personnes-therapist': { fr: 'Thérapeute', dr: 'Tbiba', ar: 'الطبيبة', emoji: '👩‍⚕️' },
};
const MOTS_DE_L_APPLI = {
  'req-pause': { fr: 'Pause', dr: 'Nerta7', ar: 'نرتاح', emoji: '⏸️' },
  'req-aide': { fr: 'Aide', dr: '3awnni', ar: 'عاوني', emoji: '🆘' },
  'req-mal': { fr: 'J’ai mal', dr: 'Kayderni', ar: 'كيضرني', emoji: '🤕' },
  'req-boire': { fr: 'Boire', dr: 'Nchreb', ar: 'نشرب', emoji: '🥤' },
  'emotion-content': { fr: 'Content', dr: 'Ferhan', ar: 'فرحان', emoji: '😊' },
  'emotion-triste': { fr: 'Triste', dr: 'Hazine', ar: 'حزين', emoji: '😢' },
  'emotion-colere': { fr: 'En colère', dr: 'Mqele9', ar: 'مقلق', emoji: '😠' },
  'emotion-peur': { fr: 'Peur', dr: 'Khayef', ar: 'خايف', emoji: '😨' },
  'emotion-fatigue': { fr: 'Fatigué', dr: '3iyan', ar: 'عيان', emoji: '🥱' },
};

let promesse = null;
export function chargerMotsConnus() {
  promesse ||= import('./lexique-data.js').then(({ LEXIQUE }) => {
    const mots = new Map();
    for (const mot of LEXIQUE.words) mots.set(mot.legacyId || legacyIdOf(mot.wordId), { fr: mot.fr, dr: mot.drLat, ar: mot.drAr, emoji: mot.emoji, role: mot.role, palier: mot.palier, categorie: mot.categorie });
    for (const card of defaultCards()) {
      const connu = mots.get(card.id);
      mots.set(card.id, { ...connu, fr: connu?.fr || card.fr, dr: connu?.dr || card.dr, ar: connu?.ar || card.ar, emoji: connu?.emoji || card.emoji, role: connu?.role || card.gram, categorie: card.cat });
    }
    for (const [id, mot] of Object.entries({ ...MOTS_NEUTRES, ...MOTS_DE_L_APPLI })) mots.set(id, { ...mots.get(id), ...mot });
    return mots;
  }).catch((error) => { promesse = null; throw error; });
  return promesse;
}

// En arabe : le mot arabe de l'application ; à défaut, celui de la darija, jamais le français.
const enArabe = (mot) => { const traduit = arabicText(mot.fr, 'ar'); return traduit === mot.fr ? (mot.ar || mot.fr) : traduit; };

// « 💧 Eau ». Un numéro que cette version ne connaît pas (mot plus récent) est dit comme tel, jamais inventé.
export function nomDuMot(mots, id, lang = 'fr', script = 'arabe', { image = true } = {}) {
  const mot = mots?.get(/^w-/.test(id) ? legacyIdOf(id) : id);
  if (!mot) return null;
  const nom = lang === 'dr' ? formatDarijaText({ ar: mot.ar, dr: mot.dr }, script) : (lang === 'ar' ? enArabe(mot) : mot.fr);
  return `${image && mot.emoji ? `${mot.emoji} ` : ''}${nom}`;
}
