// fiche-famille.js — Lot AM (v11.09) : chez la famille, prépare le détail de la fiche pour la personne choisie (psychologue, orthophoniste, ou les deux).
// Dépendances : db.js, data.js, lexique-core.js, lexique-data.js (à la demande), utterance-log.js, utterance-stats.js, measure-session.js, fiche-detail.js, plan-pro.js, languages.js.
// API exportée : FICHE_POUR_KEY, FICHE_MOTS_KEY, POUR_QUI, lirePourQui, motsDeLaFiche, detailsPourLaFiche.
// État partagé : aucun. Réglages « ficheFor » (pour qui) et « ficheWords » (liste des mots jointe ou non).
// Journal erreurs : aucun (une lecture ratée arrête la préparation : un manque ne doit jamais ressembler à un zéro).
// Tests : tools/test-lot-am.mjs.
// Vie privée : les cartes sont lues seulement pour reconnaître les mots de Kalimati. Un mot ajouté ou renommé par la famille est compté, jamais nommé.
import * as db from '../db.js';
import { defaultCards } from '../data.js';
import { legacyIdOf } from './lexique-core.js';
import { validateUtteranceLogEntry } from './utterance-log.js';
import { resolveWordCards } from './utterance-stats.js';
import { validateMeasureSession, calculateMeasureSummary } from './measure-session.js';
import { detailPsy, detailOrtho } from './fiche-detail.js';
import { PRO_PLANS_KEY, PRO_ANSWERS_KEY, normalizePlansPro, normalizeReponsesPro, planProVide } from './plan-pro.js';
import { dayKey } from './util.js';

export const FICHE_POUR_KEY = 'ficheFor';
export const FICHE_MOTS_KEY = 'ficheWords';
export const POUR_QUI = ['psy', 'ortho', 'deux'];
export const lirePourQui = (value) => (POUR_QUI.includes(value) ? value : null);

// Ces trois cartes portent le prénom écrit par la famille ; leur identifiant, lui, est neutre (« Moi », « Sœur / Frère », « Thérapeute »).
const PRENOMS_ATTENDUS = new Set(['c-personnes-moi', 'c-personnes-sibling', 'c-personnes-therapist']);
const MOTS_DE_L_APPLI = /^(?:req|emotion)-/;
const plat = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').trim();

// Identifiant du journal → { id, fonction, role, famille }. Un même mot noté sous deux numéros (avant et après le lexique) ne compte qu'une fois.
export function motsDeLaFiche(cards, lexique = []) {
  // La fonction du mot vient aussi de l'usine : une carte supprimée par la famille ne sort plus du tableau « À quoi servent les mots ».
  const deBase = resolveWordCards(defaultCards(), { lang: 'fr' });
  const usine = new Map(defaultCards().map((card) => [card.id, { fr: card.fr, role: card.gram, fonction: deBase.get(card.id)?.fonction }]));
  for (const mot of lexique) {
    const id = mot.legacyId || legacyIdOf(mot.wordId);
    const connu = usine.get(id);
    usine.set(id, { fr: connu?.fr || mot.fr, aussi: mot.fr, role: mot.role || connu?.role, fonction: mot.fonction || connu?.fonction });
  }
  const canon = (id) => (/^w-/.test(id) ? legacyIdOf(id) : id);
  const parId = new Map();
  const out = new Map();
  const resolus = resolveWordCards(cards, { lang: 'fr' });
  for (const [cle, detail] of resolus) {
    const id = MOTS_DE_L_APPLI.test(cle) ? cle : canon(cle);
    const connu = usine.get(id);
    const { card } = detail;
    const renomme = Boolean(card && connu) && !PRENOMS_ATTENDUS.has(id) && ![connu.fr, connu.aussi].some((fr) => fr && plat(fr) === plat(card.fr));
    const famille = MOTS_DE_L_APPLI.test(id) ? false : (!connu || renomme);
    const mot = { id: famille ? `famille:${id}` : id, fonction: detail.fonction === 'non classé' && !famille ? (connu?.fonction || 'non classé') : detail.fonction, role: card?.gram || connu?.role || (id.startsWith('emotion-') ? 'adj' : 'social'), famille };
    out.set(cle, mot);
    parId.set(id, mot);
  }
  // Une carte supprimée depuis : son numéro dit encore quel mot de Kalimati c'était. Et le même mot a pu être noté sous son numéro du lexique (w-…).
  for (const [id, connu] of usine) {
    const mot = parId.get(id) || { id, fonction: connu.fonction || 'non classé', role: connu.role, famille: false };
    for (const cle of [id, `w-${id.slice(2)}`]) if (!out.has(cle)) out.set(cle, mot);
  }
  return out;
}

const semaineDe = (session) => dayKey(new Date(session.startTs));

async function detailsOrtho({ avecMots, orthoLogs, plan, reponses, langue, day }) {
  const [entrees, seances, cards, actif, { LEXIQUE }] = await Promise.all([
    db.getAllUtteranceLogs(), db.getAllMeasureSessions(), db.getAllCards(), db.getSetting('utteranceJournalEnabled'), import('./lexique-data.js'),
  ]);
  const propres = (entrees || []).map(validateUtteranceLogEntry).filter(Boolean);
  const mesures = (seances || []).map(validateMeasureSession).filter((session) => session && session.endTs !== null && !session.abandonnee)
    .sort((a, b) => a.startTs - b.startTs)
    .map((session) => {
      const compte = calculateMeasureSummary(session, propres);
      return { day: semaineDe(session), type: session.type, lieu: session.place, activite: session.activity, secondes: compte.dureeReelleSec, enfant: compte.messagesEnfant, adulte: compte.messagesModele, mots: compte.motsDifferentsEnfant };
    });
  return detailOrtho({ entrees: propres, seances: mesures, orthoLogs, mots: motsDeLaFiche(cards || [], LEXIQUE.words), journal: actif !== false, avecMots, langue, plan, reponses, day });
}

// Le détail demandé, et rien de plus : la fiche du psychologue ne porte pas les mots, celle de l'orthophoniste ne porte pas les comportements.
export async function detailsPourLaFiche({ pour, avecMots = true, abcLogs, orthoLogs, carnet, day }) {
  const choix = lirePourQui(pour);
  if (!choix) return {};
  const [plansBruts, reponsesBrutes, langue] = await db.getSettings([PRO_PLANS_KEY, PRO_ANSWERS_KEY, 'lang']);
  const plans = normalizePlansPro(plansBruts);
  const reponses = normalizeReponsesPro(reponsesBrutes);
  // 11.11 : des objectifs seuls ne posent pas de question par jour ; les réponses d'un ancien plan ne sont pas comptées pour eux.
  const quiQuestionne = (role) => (plans[role] && !planProVide(role, plans[role].pro) ? plans[role] : null);
  const out = {};
  if (choix !== 'ortho') out.psy = detailPsy({ abcLogs, carnet, plan: quiQuestionne('psy'), reponses: reponses.psy, day });
  if (choix !== 'psy') out.ortho = await detailsOrtho({ avecMots, orthoLogs, plan: quiQuestionne('ortho'), reponses: reponses.ortho, langue, day });
  return out;
}
