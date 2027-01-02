// rappel-toilettes.js — Le rappel des toilettes (X.3) : quand il sonne, ce que l'enfant a répondu, et la note de l'adulte (01/01/2027, partie 2).
// Dépendances : db.js, util.js, donnees-famille.js, aba.js, error-log.js.
// API exportée : DIX_MINUTES_MS, PREMIERE_SECONDE_MS, NOTE_VISIBLE_MS, identite, sonne, enAttente, vueDuBandeau, RAPPEL_CHANGE, toiletReminder, montrerRappel,
//   remettreADixMinutes, repondreAuRappel, neRienNoter, noterPassage, annulerPassage, remettreAvant, lireRappels, rappelsConnus.
// État partagé : le dernier compte des rappels lu (rappelsConnus), pour que progress.js calcule sans attendre la mémoire du téléphone.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-partie-2-a.mjs.
//
// Deux réglages, hors des notes : rien ne les compte comme des essais.
//   toiletReminder : { interval, next, rappel?, attente? }
//     next    : l'heure où il sonnera ; 0 = arrêté.
//     rappel  : l'identité d'un rappel remis à dix minutes, c'est-à-dire l'heure où il devait sonner la première fois. « Attends » la garde.
//     attente : { id, heure, jour, mot } : l'enfant a touché « Fini » ou « Non », l'adulte n'a pas encore noté. Le dernier seulement, et du même jour.
//   toiletRappels  : { v: 1, jours: { '2027-01-31': [identités] } } : les rappels affichés. « Passages notés » se lit dans les notes (meta.rappel).
// Une note prise dans X.3 va au rappel qui sonne ; sinon à celui que l'enfant a fermé ; sinon au dernier rappel du jour encore sans note (les notes du soir).
// L'écran est ailleurs : bandeau-rappel.js (le bandeau du haut) et ex-autonomy.js (X.3).
import * as db from '../db.js';
import { dayKey } from './util.js';
import { pareil, rappelsPropres } from './donnees-famille.js';
import { recordTrial, removeTrial } from './aba.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const RAPPEL_KEY = 'toiletReminder';
const RAPPELS_KEY = 'toiletRappels';
export const DIX_MINUTES_MS = 10 * 60000;
export const PREMIERE_SECONDE_MS = 1000; // le rappel apparaît tout seul sous le doigt : ce toucher-là dit le mot, mais ne range rien
export const NOTE_VISIBLE_MS = 60000;
const noter = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `caught_${code}:${error?.name || 'error'}`, { module: 'modules/rappel-toilettes.js', sev: 'warn' });

// ---------- Calculs, sans page ni mémoire ----------
const ARRETE = { interval: 0, next: 0 };
const jourDe = (ts) => dayKey(new Date(ts));
export const identite = (r) => Number(r?.rappel) || Number(r?.next) || 0;
export const sonne = (r, maintenant) => Boolean(r?.next) && r.next <= maintenant;
// Le passage qui attend sa note : d'aujourd'hui seulement. Hier est oublié.
export const enAttente = (r, maintenant) => (r?.attente?.id && r.attente.jour === jourDe(maintenant) ? r.attente : null);
// Le rappel sans note, qu'il sonne ou qu'il revienne dans dix minutes (« Attends ») : une note prise maintenant est la sienne.
const ouvertEncore = (r, maintenant) => sonne(r, maintenant) || Boolean(r?.next && r.rappel);

// Ce que montre le bandeau : 'enfant' (trois cartes), 'adulte' (les deux résultats), 'note' (« Noté ✔ »), 'attente' (« À noter : »), ou rien.
export function vueDuBandeau(r, { parent = false, maintenant = Date.now(), note = null } = {}) {
  if (sonne(r, maintenant)) return parent ? 'adulte' : 'enfant';
  if (!parent) return '';
  if (note && maintenant < note.fin) return 'note';
  return enAttente(r, maintenant) ? 'attente' : '';
}

const avecAttente = (r, attente) => ({ interval: Number(r?.interval) || 0, next: Number(r?.next) || 0, ...(attente ? { attente } : {}) });
const suivant = (r, maintenant, attente = null) => avecAttente({ interval: r?.interval, next: r?.interval ? maintenant + r.interval * 60000 : 0 }, attente);

// À quel rappel va une note prise dans X.3 ou dans le bandeau, et ce que devient le rappel.
//   tard : l'adulte répond à « À noter : ». Elle s'écrit alors à l'heure du passage.
//   sansNote : les rappels d'aujourd'hui qui n'ont pas encore leur note, du plus ancien au plus récent.
// Une note après coup ne repousse pas le rappel suivant : passage à 14 h 10, note à 15 h 35, le rappel de 15 h 40 reste à 15 h 40.
// Tant qu'un rappel du jour reste sans note, une note ne relance rien.
function rattacher(r, kind, maintenant, tard, sansNote) {
  const attente = enAttente(r, maintenant);
  const ouvert = ouvertEncore(r, maintenant);
  if (kind === 'request') return { apres: attente || ouvert || sansNote.length ? r : suivant(r, maintenant) }; // jamais rattachée à un rappel
  if (ouvert && !tard) return { id: identite(r), apres: suivant(r, maintenant) };
  if (attente) return { id: attente.id, quand: tard ? attente.heure : null, apres: avecAttente(r) };
  if (sansNote.length) return { id: sansNote[sansNote.length - 1], apres: r };
  return { apres: suivant(r, maintenant) };
}

// ---------- Le rappel, dans la mémoire du téléphone ----------
// Le bandeau et X.3 sont deux écrans du même rappel : chacun se relit quand l'autre a écrit.
export const RAPPEL_CHANGE = 'kalimati-rappel';
const prevenir = () => document.dispatchEvent(new CustomEvent(RAPPEL_CHANGE));
// Change le rappel seulement s'il est encore celui de l'écran : une synchro a pu en apporter un autre. Rend ce qui est gardé.
async function changer(vu, calcul) {
  let garde = vu;
  await db.updateSetting(RAPPEL_KEY, (r) => { garde = r || ARRETE; if (!pareil(garde, vu)) return undefined; garde = calcul(garde); return garde; });
  prevenir();
  return garde;
}

export const toiletReminder = {
  async get() { return (await db.getSetting(RAPPEL_KEY)) || { ...ARRETE }; },
  // Démarrer ou arrêter n'efface pas le passage qui attend sa note.
  async start(minutes) { const value = await db.updateSetting(RAPPEL_KEY, (r) => suivant({ interval: minutes }, Date.now(), enAttente(r, Date.now()))); prevenir(); return value; },
  async stop() { await db.updateSetting(RAPPEL_KEY, (r) => avecAttente(ARRETE, enAttente(r, Date.now()))); prevenir(); },
};

// Le rappel s'affiche : il compte, une seule fois, et il remplace celui qui attendait sa note. Une panne ne l'empêche pas de s'afficher.
export async function montrerRappel(r, maintenant = Date.now()) {
  const id = identite(r);
  await compter(id, maintenant).catch((error) => noter('rappel_non_compte', error));
  if (!r.attente || r.attente.id === id) return r;
  const sans = { ...r };
  delete sans.attente;
  return changer(r, () => sans).catch((error) => { noter('rappel_attente_non_retiree', error); return sans; });
}
export const remettreADixMinutes = (r, maintenant = Date.now()) => changer(r, () => ({ ...avecAttente(r), next: maintenant + DIX_MINUTES_MS, rappel: identite(r) }));
// mot : 'fini' ou 'non'. Rien ne s'écrit dans les notes. Le mot sert à demander à l'adulte ; on n'en fait jamais le compte.
export const repondreAuRappel = (r, mot, maintenant = Date.now()) => changer(r, () => suivant(r, maintenant, { id: identite(r), heure: maintenant, jour: jourDe(maintenant), mot }));
export const neRienNoter = (r) => changer(r, () => avecAttente(r));

// La note de l'adulte : 'dry' (passage sec), 'accident' ou 'request' (demande spontanée, qui compte aussi pour X.1).
// Rend { essais, avant, apres }, à donner à annulerPassage ; rien si le passage à noter est déjà parti (minuit, un autre téléphone).
// Une note à la fois : deux boutons touchés au même instant allaient tous les deux au même rappel.
let avantElle = Promise.resolve();
export function noterPassage(kind, { tard = false } = {}) {
  const fait = avantElle.then(() => ecrirePassage(kind, tard));
  avantElle = fait.catch(() => {}); // une note refusée est dite par celui qui l'a demandée ; la suivante part quand même
  return fait;
}
async function ecrirePassage(kind, tard) {
  const maintenant = Date.now();
  const avant = await toiletReminder.get();
  if (tard && !enAttente(avant, maintenant)) return null;
  const { id = 0, quand = null, apres } = rattacher(avant, kind, maintenant, tard, await rappelsSansNote(maintenant));
  if (id) await compter(id, maintenant).catch((error) => noter('rappel_non_compte', error)); // noté avant d'avoir été affiché (l'écran se relit toutes les 30 secondes)
  const essais = [await recordTrial('X.3', 'log', { item: kind, quand, meta: { kind, ...(id ? { rappel: id } : {}) } })];
  if (kind === 'request') essais.push(await recordTrial('X.1', 'plus', { item: 'spontanee', meta: { source: 'journal' } }));
  await changer(avant, () => apres).catch((error) => noter('rappel_toilettes_non_relance', error)); // la note, elle, est gardée
  return { essais, avant, apres };
}
// « Annuler » : la note part, le passage attend de nouveau la sienne, et le rappel reprend l'heure qu'il avait. S'il a changé depuis, on n'y touche pas.
export const remettreAvant = ({ avant, apres }) => changer(apres, () => avant).catch((error) => noter('rappel_toilettes_non_relance', error));
export async function annulerPassage(fait) {
  for (const essai of fait.essais) await removeTrial(essai);
  await remettreAvant(fait);
}

// ---------- Le compte des rappels affichés ----------
let connus = rappelsPropres(null);
export const rappelsConnus = () => connus;
// À appeler avant de juger X.3 : une restauration ou une synchro a pu apporter des rappels.
export async function lireRappels() {
  try { connus = rappelsPropres(await db.getSetting(RAPPELS_KEY)); } catch (error) { noter('rappels_illisibles', error); }
  return connus;
}
// Ceux d'aujourd'hui seulement : hier est oublié. Une panne de lecture ne bloque pas la note : elle est gardée, sans rappel.
async function rappelsSansNote(maintenant) {
  const duJour = (await lireRappels()).jours[jourDe(maintenant)] || [];
  if (!duJour.length) return [];
  const notes = new Set((await db.getTrialsOf('X.3').catch((error) => { noter('notes_illisibles', error); return []; })).map((t) => t?.meta?.rappel));
  return duJour.filter((id) => !notes.has(id)).sort((a, b) => a - b);
}
async function compter(id, maintenant) {
  await db.updateSetting(RAPPELS_KEY, (garde) => {
    connus = rappelsPropres(garde);
    if (!id || Object.values(connus.jours).some((liste) => liste.includes(id))) return undefined;
    const jour = jourDe(maintenant);
    connus = { ...connus, jours: { ...connus.jours, [jour]: [...(connus.jours[jour] || []), id] } };
    return connus;
  });
}
