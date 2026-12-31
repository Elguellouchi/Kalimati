// clinic-i18n.js — Libellés des ateliers cliniques et des ajouts au cœur de communication (v10.15).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : accord-enfant.js, clinic-i18n-dr.js, clinic-i18n-dr-ar.js, clinic-i18n-ar.js, i18n-en.js, i18n-es.js, i18n-de.js, i18n-it.js, i18n-pt.js…
// API exportée : clinicT, nomsDesPortes, phrasesTraduites, CLINIC_FR.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-clinic-i18n.mjs.
// Libellés des ateliers cliniques et des ajouts au cœur de communication (v10.15).
// Le français est la source ; les traductions sont demandées à OpenAI hors ligne par
// tools/gen-clinic-i18n.mjs et rangées dans clinic-i18n-dr.js (arabizi), clinic-i18n-dr-ar.js
// (darija en lettres arabes) et clinic-i18n-ar.js (arabe standard). Rien ne part au serveur à l'usage.
import { accordFrancais } from './accord-enfant.js';
import { CLINIC_DR } from './clinic-i18n-dr.js';
import { CLINIC_DRA } from './clinic-i18n-dr-ar.js';
import { CLINIC_AR } from './clinic-i18n-ar.js';
import { CLINIC_EN } from './i18n-en.js';
import { CLINIC_ES } from './i18n-es.js';
import { CLINIC_DE } from './i18n-de.js';
import { CLINIC_IT } from './i18n-it.js';
import { CLINIC_PT } from './i18n-pt.js';
import { CLINIC_NL } from './i18n-nl.js';
import { CLINIC_TR } from './i18n-tr.js';
import { CLINIC_ZH } from './i18n-zh.js';
import { getDarijaScript } from './languages.js';
import { localeUi } from './locales.js';
import { bout, noter } from './texte-dit.js'; // Lot AL (A03-30, A03-31)
import { langueEcran } from './section-i18n.js';

// v10.24 : l'atelier se lit dans l'écriture choisie au réglage parent, et l'arabe ne tombe plus en français.
const TABLES = { dr: () => (getDarijaScript() === 'latin' ? CLINIC_DR : CLINIC_DRA), ar: () => CLINIC_AR,
  en: () => CLINIC_EN, es: () => CLINIC_ES, de: () => CLINIC_DE, it: () => CLINIC_IT, pt: () => CLINIC_PT, nl: () => CLINIC_NL, tr: () => CLINIC_TR, zh: () => CLINIC_ZH };

export const CLINIC_FR = {
  clinic: 'Ateliers',
  tClinic: 'Mes ateliers',
  sClinic: 'Ma séance de 15 minutes et des jeux calmes',

  daily: 'Ma séance du jour (15 min)',
  dailySub: '5 cartes, un jeu de logique, ma voix, puis des ballons.',
  verbs: 'Verbe + 3 compléments',
  verbsSub: 'Manger, boire, jouer… et choisir quoi.',
  stop: 'OK Stop ! (attendre)',
  stopSub: 'Je touche quand le coffre est ouvert, je m’arrête quand il se ferme.',
  signs: 'L’Attrape-Signes',
  signsSub: 'Je repère vite la même suite de lettres.',
  life: 'Mon cahier de vie',
  lifeSub: 'Ce que j’ai mangé, où je suis allé, ce que j’ai aimé.',
  pain: 'Où j’ai mal ?',
  painSub: 'Je montre l’endroit et la force de la douleur.',
  draw: '🎨 Ardoise magique',
  drawSub: 'Je dessine avec mon doigt.',
  urgent: '🆘 Cartes d’urgence',
  urgentSub: 'Mes 24 mots vitaux, en un seul écran.',

  start: '▶ Commencer',
  next: '➡️ Suivant',
  again: '🔄 Recommencer',
  bravo: 'Bravo !',
  stepOf: 'Étape {n} sur {total}',
  sessionDoneToday: '✅ Séance déjà faite aujourd’hui. Tu peux la refaire.',

  cardsTitle: 'Mes 5 mots du jour',
  cardsHint: 'Touche chaque carte pour l’écouter.',
  matrixTitle: 'Trouve la bonne image',
  voiceTitle: 'Ma voix fait monter le ballon',
  voiceHint: 'Parle ou souffle dans le téléphone : le ballon monte.',
  voiceMicOff: 'Le micro n’est pas disponible. On continue sans lui.',
  balloons: '🎈 Éclate les ballons !',
  balloonsHint: 'Touche les ballons pour les faire éclater.',
  sayEat: 'Je mange {x}',
  sayDrink: 'Je bois {x}',
  sayPlay: 'Je joue avec {x}',
  sayPut: 'Je mets {x}',
  sayTakeOff: 'J’enlève {x}',
  sayTouch: 'Je touche {x}',

  stopOpen: '🟢 Coffre ouvert : touche !',
  stopClosed: '⏸️ Coffre fermé : on s’arrête.',
  stopPoints: '{n} points',
  stopEnd: 'Bravo ! Tu as su t’arrêter.',

  signsFind: 'Trouve la même suite : {letters}',
  signsRound: 'Suite {n} sur {total}',

  lifeSlot1: 'Ce que j’ai mangé',
  lifeSlot2: 'Où je suis allé',
  lifeSlot3: 'Ce que j’ai aimé',
  lifeAddPhoto: '📷 Photo',
  lifeAddVoice: '🎙️ Ma voix',
  lifePlay: '▶ Écouter',
  lifeNoVoice: 'Pas encore de voix.',
  lifeParentOnly: '🔒 Un adulte ajoute la photo ou la voix.',
  lifeRecording: '⏺ Enregistrement… touche pour arrêter.',
  lifeSaved: '✅ Gardé dans ce téléphone.',
  // 11.07 (réponse 51) : une page par jour.
  lifeToday: 'Aujourd’hui',
  lifeYesterday: 'Hier',
  lifePrev: '← Page d’avant',
  lifeNext: 'Page d’après →',
  lifeOld: 'Ancienne page',

  painWhere: 'Où as-tu mal ?',
  painHow: 'C’est fort comment ?',
  painSaid: 'J’ai mal ici.',
  painHead: 'Tête',
  painBelly: 'Ventre',
  painTeeth: 'Dents',
  painThroat: 'Gorge',
  painEars: 'Oreilles',
  painLeg: 'Jambe',
  pain1: 'un peu',
  pain2: 'moyen',
  pain3: 'fort',
  pain4: 'très fort',
  pain5: 'très très fort',

  drawHint: 'Dessine avec ton doigt.',
  drawClear: '🧽 Effacer',
  drawSave: '💾 Garder l’image',

  urgentHint: 'Touche un mot pour le dire.',
  localNote: 'Ce jeu ne note rien et n’envoie rien.', // Lot AL (A21-37) : vrai aussi en Mode équipe

  echoOn: '🎧 Mode écho',
  echoCue: '🎧 À toi !',
  explore: '👁️ Explorer 30 s',
  exploreOn: '👁️ Explorer : toutes les cartes sont visibles.',
  search: '🔎 Chercher un mot',
  searchPlaceholder: 'Écrire un mot…',
  searchNotFound: 'Mot introuvable.',
  searchFound: 'Voici « {word} ».',
  quickWait: 'Attends, je prépare ma phrase !',
  quickOui: 'Oui',
  quickNon: 'Non',
  quickHelp: 'Aide-moi',
  quickJoke: 'C’est une blague !',
  // v10.23 (pépite 2) : le mot qui répare sans rien effacer.
  quickOups: 'Oups, je me suis trompé !',
  askFeel: 'Comment te sens-tu ?',
  askWant: 'Que veux-tu ?',
  askWhere: 'Où veux-tu aller ?',
  askWhat: 'Qu’est-ce qui se passe ?',

  annulled: 'Annulé',
  restoreStep: '↩ Rétablir',
  tremor: '🖐️ Anti-tremblement (toucher au relâchement)',
  clinicMoreInGames: 'Le miroir, les aimants syllabes et l’écriture sont dans {jeux} › {ateliers}.',
};

// Lot AL (A21-36) : les noms écrits sur les deux boutons. « Jeux » vient du menu (locales) ; « Ateliers » est celui de
// l'écran Jeux (spaces.js, KID_COPY : à changer ici aussi si on le change là-bas).
const PORTE_ATELIERS = {
  fr: 'Ateliers', en: 'Workshops', es: 'Talleres', de: 'Werkstätten', it: 'Laboratori', pt: 'Oficinas',
  nl: 'Ateliers', tr: 'Atölyeler', zh: '工作坊', ar: 'ورشات', dr: 'الورشات',
};
export const nomsDesPortes = (lang) => ({
  jeux: localeUi('session', lang, getDarijaScript()), // 11.21 : en lettres latines, le bouton s'écrit « L-warachat » (ecriture-latine.js)
  ateliers: lang === 'dr' && getDarijaScript() === 'latin' ? 'L-warachat' : PORTE_ATELIERS[lang] || PORTE_ATELIERS.fr,
});

export function clinicT(key, langue = 'fr', vars) {
  const lang = langueEcran(langue); // Lot AG : jamais de français par défaut en darija ou en arabe
  const table = TABLES[lang] ? TABLES[lang]() : CLINIC_FR;
  const raw = accordFrancais(table[key] ?? CLINIC_FR[key] ?? key); // 11.07 (réponse 25) : « Où je suis allée » pour une fille
  const values = key === 'clinicMoreInGames'
    ? { ...nomsDesPortes(lang), ...(vars || {}) }
    : vars;
  const out = values ? raw.replace(/\{(\w+)\}/g, (m, name, place) => (values[name] === undefined ? m : bout(values[name], lang, name, !place))) : raw;
  return noter(out, lang, { traduit: Boolean(TABLES[lang]) && table[key] !== undefined, refaire: () => clinicT(key, lang, vars) });
}

// Lot AG : filet de sécurité de texte-arabe.js (voir section-i18n.js).
export const phrasesTraduites = () => Object.entries(CLINIC_FR).filter(([key]) => CLINIC_DRA[key] || CLINIC_AR[key])
  .map(([key, fr]) => [fr, CLINIC_DRA[key] || CLINIC_AR[key], CLINIC_AR[key] || CLINIC_DRA[key]]);
