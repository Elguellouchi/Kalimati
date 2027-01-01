// progres-chiffres.js — Lot AL (A16) : les calculs de l'écran Progrès, sans écran, pour pouvoir les vérifier à la main.
// Dépendances : util.js (addDays), compte-messages.js (messages et relectures), essais-comptes.js.
// API exportée : septJours, motsDe, semaineDesMots, moyenneParJour.
// État partagé : aucun. Le jour est toujours passé en paramètre.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a16.mjs, tools/test-relecture-11.11.mjs.
import { addDays } from './util.js';
import { trierMessages } from './compte-messages.js';
import { dansUnTaux } from './essais-comptes.js';

const compte = (t, day) => Boolean(t) && t.day === day && dansUnTaux(t);

// Essais des 7 derniers jours, aujourd'hui compris. maximum : le vrai plus grand nombre d'essais d'un jour (A16-36).
export function septJours(trials, today) {
  const jours = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((day) => {
    const list = trials.filter((t) => compte(t, day));
    const plus = list.filter((t) => t.result === 'plus').length;
    const prompt = list.filter((t) => t.result === 'prompt').length;
    return { day, total: list.length, plus, prompt, rate: list.length ? Math.round((100 * plus) / list.length) : 0 };
  });
  return { jours, maximum: Math.max(...jours.map((j) => j.total)) };
}

// Lot AL (A16-34) : une phrase est une seule ligne du journal, avec tous ses mots. Même compte que « Mots dits ».
export const motsDe = (entry) => (Array.isArray(entry && entry.wordIds) ? entry.wordIds.length : 0);

// Mots dits par l'enfant depuis lundi, et les mêmes jours de la semaine d'avant.
//   jours : jours déjà arrivés (1 le lundi, 7 le dimanche) ; parJour : ces jours seulement (A16-35, la courbe ne tombe plus à zéro) ;
//   comparable : le journal couvrait déjà toute la semaine d'avant (11.11 ; sinon une famille qui commence se lisait « en hausse ») ;
//   recul : jours d'utilisation parmi les 7 derniers, depuis le premier mot du journal (A16-33 : un jour sans parler compte aussi).
export function semaineDesMots(logs, today) {
  const entries = trierMessages((Array.isArray(logs) ? logs : []).filter((e) => e && e.source === 'enfant' && e.day)).messages;
  const total = (day) => entries.reduce((n, e) => (e.day === day ? n + motsDe(e) : n), 0);
  const [y, m, d] = today.split('-').map(Number);
  const jours = new Date(y, m - 1, d).getDay() || 7; // lundi = 1 … dimanche = 7
  const lundi = addDays(today, 1 - jours);
  const parJour = Array.from({ length: jours }, (_, i) => total(addDays(lundi, i)));
  const parJourAvant = Array.from({ length: 7 }, (_, i) => total(addDays(lundi, i - 7)));
  const somme = (list) => list.reduce((n, x) => n + x, 0);
  const premier = entries.reduce((min, e) => (!min || e.day < min ? e.day : min), '');
  const recul = premier ? Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).filter((day) => day >= premier).length : 0;
  return { mots: somme(parJour), avant: somme(parJourAvant.slice(0, jours)), jours, parJour, parJourAvant, recul, comparable: Boolean(premier) && premier <= addDays(lundi, -7) };
}

// Lot AL (A16-37) : une décimale, sinon 3 essais dans la semaine donnent « 0 par jour ».
export const moyenneParJour = (total, jours = 7) => Math.round((10 * total) / jours) / 10;
