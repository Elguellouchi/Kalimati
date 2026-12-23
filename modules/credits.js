// credits.js — Chaque voix utilisée par Kalimati est citée avec sa provenance et sa licence.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js.
// API exportée : creditsBox.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// Lot 11 (L11-03) : page parent « Crédits des voix ».
// Chaque voix utilisée par Kalimati est citée avec sa provenance et sa licence.
// Cette page est entièrement statique : aucune connexion réseau, aucun son lu.
import { h } from './util.js';

const VOICES = [
  // Lot AL (A06-39) : d'où vient chaque son livré. voix/dr : Achird. voix/fr : Éloïse (cartes) et Shimmer (les 14 phrases des amis).
  ['Voix mp3 des cartes (français, « Éloïse »)', 'Voix de synthèse Éloïse de Microsoft Edge, fabriquée une fois sur le PC puis rangée dans l’application. Aucun appel réseau au toucher.', 'Usage selon les conditions de Microsoft'],
  ['Voix mp3 des cartes et des jeux (darija, « Achird »)', 'Voix de synthèse Achird de Google (Gemini), fabriquée une fois sur le PC puis rangée dans l’application. Aucun appel réseau au toucher.', 'Usage selon les conditions de Google'],
  ['Voix mp3 des amis (français, « Shimmer »)', 'Voix de synthèse Shimmer d’OpenAI, fabriquée une fois sur le PC puis rangée dans l’application. Aucun appel réseau au toucher.', 'Usage selon les conditions d’OpenAI'],
  ['Voix Piper', 'Synthèse vocale libre qui tourne sur le PC pour fabriquer les mp3. Elle n’est pas utilisée sur le téléphone.', 'Licence MIT (Piper, rhasspy)'],
  ['Voix MMS amazigh', 'Voix de recherche de Meta (MMS) transformée en petits mp3. Le parent choisit de la télécharger ; elle reste ensuite dans le téléphone.', 'CC BY-NC 4.0 (Meta MMS) — usage non commercial'],
  ['Voix du parent', 'Voix enregistrée par le parent avec le micro du téléphone pour une carte ou une phrase.', 'Aucune licence : la voix reste la propriété de la famille'],
  ['Voix de l’enfant', 'Voix enregistrée par l’enfant pour les exercices. Kalimati ne l’envoie jamais : elle n’est ni dans la sauvegarde Kalimati ni dans la synchronisation.', 'Aucune licence : la voix reste la propriété de la famille'],
  ['Voix du téléphone (synthèse du système)', 'Voix gratuite déjà présente sur le téléphone (iOS ou Android). Elle peut ne pas exister en mode silencieux.', 'Fournie par le système du téléphone'],
];

export function creditsBox() {
  return h('details', { class: 'card-box' },
    h('summary', {}, '🎙️ Crédits des voix'),
    h('div', { class: 'stack' },
      h('p', { class: 'note' }, 'Chaque voix de Kalimati est citée ici avec son origine et sa licence. Cette page ne fait aucune connexion : tout est dans le téléphone.'),
      h('ul', { class: 'credits' }, VOICES.map(([voice, origin, licence]) => h('li', {},
        h('strong', {}, voice), ' : ', origin, ' ', 'Licence :', ' ', licence, '.'))),
      h('p', { class: 'note' }, 'Les photos et les voix enregistrées restent dans ce téléphone. Kalimati ne les envoie pas sans votre accord.')));
}
