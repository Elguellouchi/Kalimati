// meme-enfant.js — 11.07 (réponse 67) : deux fiches portent le même code. Est-ce bien le même enfant ?
// Avant, elles étaient réunies sans rien dire : deux enfants à qui le praticien avait donné le même code tombaient dans un seul dossier,
// et la deuxième fiche du jour effaçait la première.
// Trois signes font poser la question. Un seul suffit, et rien n'est rangé avant la réponse :
//   1. la tranche d'âge n'est plus la même ;
//   2. le nombre d'essais depuis le début a baissé d'au moins 5 et d'au moins 10 % (il ne fait normalement que monter) ;
//   3. des essais déjà reçus ont disparu : sur les jours que les deux fiches racontent, il manque la moitié des essais, et au moins 5.
// « Non » : un dossier à part, avec un nouveau code. `codeRecu` y garde l'ancien : tant que la famille l'utilise, on demande à qui est la fiche.
// Dépendances : util.js, followup-schema.js.
// API exportée : BAISSE_ESSAIS, BAISSE_PART, ecartEnfant, dossiersDuCode, nouveauCode, questionMemeEnfant, choixDuDossier, separerDossier.
// État partagé : aucun. Journal erreurs : aucun (l'appelant note ses échecs).
// Tests : tools/test-reponses-c.mjs.
import { h, btn, dayKey, addDays } from './util.js';
import { newFollowupCode } from './followup-schema.js';

export const BAISSE_ESSAIS = 5;
export const BAISSE_PART = 0.1;
const JOURS_DUNE_FICHE = 28;

const essais = (card) => Math.max(Number(card?.totals?.trials) || 0, Number(card?.totals?.scored) || 0);
const baisse = (avant, apres) => avant - apres >= BAISSE_ESSAIS && avant - apres >= avant * BAISSE_PART;

// Essais de `avant` (jours déjà finis) que `apres` devrait encore raconter, et combien il en reste.
function joursPerdus(avant, apres) {
  const debut = addDays(apres.day, -(JOURS_DUNE_FICHE - 1));
  const encore = new Map((apres.days || []).map((d) => [d.day, Number(d.trials) || 0]));
  let attendus = 0;
  let restes = 0;
  for (const { day, trials } of avant.days || []) {
    if (day < debut || day >= avant.day) continue;
    attendus += Number(trials) || 0;
    restes += Math.min(Number(trials) || 0, encore.get(day) || 0);
  }
  return attendus - restes >= BAISSE_ESSAIS && restes * 2 < attendus;
}

// Ce qui ne colle pas entre une fiche et le dossier : liste de { signe, avant, apres }, vide si tout va bien.
// La fiche est comparée à ses deux voisines par la date : une fiche plus ancienne a le droit d'avoir moins d'essais.
export function ecartEnfant(record, card) {
  const fiches = [...(record?.snapshots || [])].filter((snap) => snap?.day).sort((a, b) => a.day.localeCompare(b.day));
  const precedente = fiches.filter((snap) => snap.day <= card.day).at(-1) || null;
  const suivante = fiches.find((snap) => snap.day > card.day) || null;
  const ecarts = [];
  const avecAge = fiches.filter((snap) => snap.ageBand);
  const voisine = avecAge.filter((snap) => snap.day <= card.day).at(-1) || avecAge[0];
  if (voisine && card.ageBand && voisine.ageBand !== card.ageBand) ecarts.push({ signe: 'age', avant: voisine.ageBand, apres: card.ageBand });
  if (precedente && baisse(essais(precedente), essais(card))) ecarts.push({ signe: 'essais', avant: essais(precedente), apres: essais(card) });
  else if (!precedente && suivante && baisse(essais(card), essais(suivante))) ecarts.push({ signe: 'essais', avant: essais(suivante), apres: essais(card) });
  if (precedente ? joursPerdus(precedente, card) : suivante && joursPerdus(card, suivante)) ecarts.push({ signe: 'jours' });
  return ecarts;
}

// Les dossiers à qui une fiche portant ce code peut appartenir.
export const dossiersDuCode = (records, code) => records.filter((record) => record.code === code || record.codeRecu === code);

export function nouveauCode(records) {
  const pris = new Set(records.flatMap((record) => [record.code, record.codeRecu]));
  let code = newFollowupCode();
  while (pris.has(code)) code = newFollowupCode();
  return code;
}

const phrase = ({ signe, avant, apres }) => ({
  age: `Tranche d’âge : ${avant} dans le dossier, ${apres} sur cette fiche.`,
  essais: `Essais depuis le début : ${avant} dans le dossier, ${apres} sur cette fiche.`,
  jours: 'Des essais déjà reçus ne sont plus sur cette fiche.',
}[signe]);
// Un surnom tapé n'est jamais traduit ; « Enfant 3 », donné par défaut, l'est.
const nomDe = (record) => h('strong', { translate: /^Enfant \d+$/.test(record.label || '') ? null : 'no' }, record.label || record.code);

// La question, à poser dans la page. Rien n'est écrit ici : chaque bouton appelle la fonction donnée.
export function questionMemeEnfant({ record, ecarts, onOui, onNon, onAnnuler = null }) {
  return h('div', { class: 'card-box meme-enfant', role: 'group', 'aria-label': 'Est-ce bien le même enfant ?' },
    h('h3', {}, 'Est-ce bien le même enfant ?'),
    h('p', {}, nomDe(record), ' · ', h('span', { class: 'cab-code' }, record.code)),
    h('ul', { class: 'note' }, ecarts.map((ecart) => h('li', {}, phrase(ecart)))),
    h('div', { class: 'row wrap' },
      btn('Oui, le même enfant', onOui, 'primary'),
      btn('Non, un autre enfant', onNon),
      onAnnuler ? btn('Annuler', onAnnuler, 'ghost') : null),
    h('p', { class: 'note' }, '« Non » crée un dossier à part, avec un nouveau code. Aucune fiche n’est perdue.'));
}

// Plusieurs enfants ont reçu ce code : à qui est cette fiche ?
export function choixDuDossier({ records, onChoix, onAutre, onAnnuler }) {
  return h('div', { class: 'card-box meme-enfant', role: 'group', 'aria-label': 'À quel enfant est cette fiche ?' },
    h('h3', {}, 'À quel enfant est cette fiche ?'),
    h('div', { class: 'row wrap' },
      records.map((record) => h('button', { type: 'button', class: 'btn', onclick: () => onChoix(record) }, nomDe(record), ' · ', h('span', { class: 'cab-code' }, record.code))),
      btn('Un autre enfant', onAutre),
      btn('Annuler', onAnnuler, 'ghost')));
}

// Le dossier de ce téléphone reçoit un nouveau code et laisse l'ancien à l'autre enfant (celui du serveur). Écrit d'abord, retiré ensuite.
// `store` : db.js. Rend le nouveau dossier.
export async function separerDossier(store, code) {
  const records = await store.getAllFollowups();
  const record = records.find((one) => one.code === code);
  if (!record) return null;
  const neuf = nouveauCode(records);
  const reste = { ...record };
  delete reste.synced; // ce nouveau dossier n’est pas encore sur le serveur
  const separe = { ...reste, code: neuf, codeRecu: code, updatedDay: record.updatedDay || dayKey(), snapshots: (record.snapshots || []).map((card) => ({ ...card, code: neuf })) };
  await store.putFollowup(separe);
  await store.deleteFollowup(code);
  return separe;
}
