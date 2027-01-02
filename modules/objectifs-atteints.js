// objectifs-atteints.js — La date où chaque objectif a été atteint (11.07, réponse 48 d'Aziz : « Garder "Atteint le…", avec "à consolider" »).
// Dépendances : db.js, util.js, goals.js, progress.js, regles-1106.js, brief-data.js (reachedDayOf), aba.js (essai corrigé), error-log.js.
// API exportée : ATTEINTS_KEY, marquerDepart, chercherAtteints, avecDates. La réunion de deux téléphones : fusionnerAtteints (donnees-famille.js).
// État partagé : aucun ; tout est dans le réglage « goalsReached » (sauvegardé et synchronisé).
// Journal erreurs : dates illisibles ou non enregistrées (JS_RUNTIME).
// Tests : tools/test-reponses-m.mjs, tools/test-securite-enfant.mjs (la date de F.3, P.3 et A.2), tools/test-partie-2-a.mjs (X.3, trop peu de notes).
//
// Le réglage : { v: 1, depuis, vus, jour, lus, atteints: { 'F.2': { jour: '2026-10-24' }, 'U.1': { jour: '2026-11-12', avant: true } } }
//   depuis   : heure de la première ouverture avec cette version (la 11.07) ; les essais d'avant sont jugés aussi avec la règle d'avant.
//   vus      : nombre d'essais d'avant déjà examinés. S'il en arrive d'autres (sauvegarde restaurée, synchro), on regarde de nouveau.
//   jour     : dernier jour examiné ; les jours d'avant ne sont plus relus, sauf si des essais y arrivent encore (lus : leur nombre).
//   avant    : atteint avec la règle de la 11.06. Tant qu'elle reste remplie, l'objectif ne passe pas « à consolider ».
// Une date écrite n'est jamais changée par un calcul. Seule exception : l'adulte corrige ou annule, le jour même, un essai de cet objectif.
// Aucun essai n'est modifié.
import * as db from '../db.js';
import { dayKey } from './util.js';
import { GOALS } from './goals.js';
import { evaluate, aRecule } from './progress.js';
import { evaluer1106 } from './regles-1106.js';
import { reachedDayOf } from './brief-data.js';
import { onTrialCorrection, onTrialRemoved } from './aba.js';
import { fusionnerAtteints } from './donnees-famille.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export const ATTEINTS_KEY = 'goalsReached';
const noter = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/objectifs-atteints.js', sev: 'warn' });
const objet = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const nombre = (x) => (Number.isFinite(x) ? x : -1);
const lire = (brut) => {
  const e = objet(brut);
  const atteints = Object.fromEntries(Object.entries(objet(e.atteints)).filter(([, a]) => JOUR.test(objet(a).jour))); // un fichier abîmé n'invente pas de date
  return { v: 1, depuis: Number(e.depuis) || Date.now(), vus: nombre(e.vus), jour: JOUR.test(e.jour) ? e.jour : null, lus: nombre(e.lus), atteints };
};

// Au démarrage : retient l'heure du premier passage à cette version, avant tout nouvel essai. Rapide, rien d'autre n'est calculé ici.
export function marquerDepart() {
  return db.updateSetting(ATTEINTS_KEY, (garde) => (Number(objet(garde).depuis) ? undefined : { ...lire(garde), depuis: Date.now() }))
    .catch(() => noter('caught_depart_objectifs_non_enregistre'));
}

// Fonction pure : les objectifs atteints qui n'ont pas encore de date. Rend le réglage complété, ou null si rien n'est nouveau.
export function chercherAtteints(garde, essais, { jour = dayKey() } = {}) {
  const etat = lire(garde);
  const anciens = essais.filter((t) => t && t.goalId && (t.ts || 0) <= etat.depuis);
  const revoir = anciens.length > etat.vus;
  const lus = (borne) => essais.filter((t) => t && t.day && borne && t.day < borne).length;
  const from = !revoir && etat.jour && lus(etat.jour) <= etat.lus ? etat.jour : null;
  const atteints = { ...etat.atteints };
  const parObjectif = new Map(GOALS.map((g) => [g.id, []]));
  essais.forEach((t) => parObjectif.get(t?.goalId)?.push(t));
  for (const goal of GOALS) {
    if (atteints[goal.id]) continue;
    const siens = parObjectif.get(goal.id);
    const seul = !['reinforcers', 'envSkills', 'interveners'].includes(goal.rule.type); // calculé avec ses seuls essais
    if (seul && !siens.length) continue;
    if (revoir && !goal.rule.meilleureSuite) { // F.3 : sa règle est plus large que celle d'avant, son vrai premier jour aussi (plus bas)
      // Ce que la famille voyait « Atteint » avant la mise à jour le reste, avec le premier jour où c'était vrai.
      const depart = dayKey(new Date(etat.depuis));
      if (evaluer1106(goal, siens.filter((t) => (t.ts || 0) <= etat.depuis), seul ? [] : anciens, { day: depart }).status === 'done') {
        atteints[goal.id] = { jour: reachedDayOf(goal.id, seul ? siens.filter((t) => (t.ts || 0) <= etat.depuis) : anciens, evaluer1106, depart) || depart, avant: true };
        continue;
      }
    }
    // 31/12/2026 : quand une règle devient plus large (F.3, et P.3 et A.2 où F.3 ne compte plus), un objectif peut être rempli depuis longtemps sans date.
    // S'il y a une date à écrire (un jour pas encore regardé, ou atteint aujourd'hui), c'est donc le vrai premier jour, cherché depuis le début.
    const premier = (depuis) => reachedDayOf(goal.id, seul ? siens : essais, evaluate, jour, { from: depuis });
    const vu = premier(from);
    const debut = from && (vu || evaluate(goal, siens, essais, { day: jour }).status === 'done') ? premier(null) : null;
    const trouve = [vu, debut].filter(Boolean).sort()[0];
    if (trouve) atteints[goal.id] = { jour: trouve };
  }
  if (from === jour && Object.keys(atteints).length === Object.keys(etat.atteints).length) return null;
  return { ...etat, vus: Math.max(etat.vus, anciens.length), jour, lus: lus(jour), atteints };
}

// L'état d'un objectif, avec sa date. status reste « done » ; aConsolider = la règle n'est plus remplie (la barre montre où il en est).
function habiller(goal, resultat, atteint, siens, essais) {
  if (!atteint || !resultat) return resultat;
  if (resultat.status === 'done') return { ...resultat, day: atteint.jour, aConsolider: false };
  // X.3, 01/01/2027 : trop peu de passages notés, un rappel qui vient de commencer… Si on ne sait pas qu'il a reculé, « à consolider » mentirait.
  if (goal.rule.type === 'reduction' && !aRecule(goal.rule, siens, atteint.jour)) return { ...resultat, status: 'done', done: true, pct: 100, sansTaux: false, day: atteint.jour, aConsolider: false };
  if (atteint.avant && evaluer1106(goal, siens, essais).status === 'done') {
    return { ...resultat, status: 'done', done: true, pct: 100, day: atteint.jour, aConsolider: false, detail: [resultat.detail, 'atteint avec la règle d’avant'].filter(Boolean).join(' · ') };
  }
  return { ...resultat, status: 'done', day: atteint.jour, aConsolider: true };
}

// results : Map objectif → evaluate(). Ajoute les dates, et enregistre celles qui manquaient. Une panne du téléphone ne change rien à l'écran.
export async function avecDates(results, essais) {
  let etat;
  try { etat = await db.getSetting(ATTEINTS_KEY); } catch { noter('caught_dates_objectifs_illisibles'); return results; }
  const complet = chercherAtteints(etat, essais);
  if (complet) {
    etat = complet;
    try { etat = await db.updateSetting(ATTEINTS_KEY, (garde) => ({ ...complet, atteints: fusionnerAtteints(garde, complet).atteints })); } catch { noter('caught_dates_objectifs_non_enregistrees'); }
  }
  const { atteints } = lire(etat);
  const parObjectif = new Map(GOALS.map((g) => [g.id, []]));
  essais.forEach((t) => parObjectif.get(t?.goalId)?.push(t));
  return new Map(GOALS.map((g) => [g.id, habiller(g, results.get(g.id), atteints[g.id], parObjectif.get(g.id), essais)]));
}

// L'adulte corrige ou annule un essai aujourd'hui : une date écrite aujourd'hui venait peut-être de cette erreur. Elle est cherchée de nouveau.
const revoirAujourdhui = (trial) => {
  if (!trial?.goalId || trial.day !== dayKey()) return;
  db.updateSetting(ATTEINTS_KEY, (garde) => {
    const date = objet(objet(garde).atteints)[trial.goalId];
    if (!date || date.avant || date.jour !== trial.day) return undefined;
    const atteints = { ...garde.atteints };
    delete atteints[trial.goalId];
    return { ...garde, atteints };
  }).catch(() => noter('caught_date_objectif_non_revue'));
};
onTrialRemoved(revoirAujourdhui);
onTrialCorrection(({ trial }) => revoirAujourdhui(trial));
