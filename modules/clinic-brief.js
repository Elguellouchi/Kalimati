// clinic-brief.js — Maquette T05 : la fiche « avant de commencer » d’un atelier.
// Aucune donnée inventée : les trois étapes décrivent exactement le jeu OK Stop
// (coffre ouvert, coffre fermé, trois cycles). L’adulte lit, puis lance l’atelier.
// Dépendances : util.js, ui-icons.js.
// API exportée : stopBrief.
// État partagé : aucun.
// Journal erreurs : aucun.
import { h } from './util.js';
import { appIcon } from './ui-icons.js';

export function stopBrief({ onStart, onBack }) {
  const back = h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Retour aux ateliers', onclick: () => onBack() }, appIcon('arrow-left', 18));
  const start = h('button', { type: 'button', class: 'pro-btn pro-btn--primary clinic-start', onclick: () => onStart() },
    appIcon('play', 18), h('span', {}, 'Commencer l’atelier'));
  return h('div', { class: 'screen clinic clinic-brief' },
    h('div', { class: 'pro-head' },
      back,
      h('div', { class: 'pro-titles' },
        h('h2', {}, 'Attendre son tour'),
        h('p', { class: 'pro-sub' }, 'Social · sans erreur')),
      h('span', { class: 'pro-chip pro-chip--info' }, appIcon('book', 14), '3 étapes')),
    h('section', { class: 'pro-card' },
      h('p', { class: 'cab-eyebrow' }, 'Objectif'),
      h('p', { class: 'clinic-brief-text' }, 'L’enfant touche le coffre quand il est ouvert, puis s’arrête quand il se ferme.')),
    h('p', { class: 'cab-eyebrow' }, 'Déroulé'),
    h('div', { class: 'pro-steps' },
      h('div', { class: 'pro-step' }, h('span', { class: 'pro-step-num' }, '1'),
        h('div', {}, h('b', {}, 'Montrer le coffre ouvert'), h('p', {}, 'L’enfant touche, un point s’affiche.'))),
      h('div', { class: 'pro-step' }, h('span', { class: 'pro-step-num' }, '2'),
        h('div', {}, h('b', {}, 'Refermer le coffre'), h('p', {}, 'La voix douce dit que l’on s’arrête.'))),
      h('div', { class: 'pro-step' }, h('span', { class: 'pro-step-num' }, '3'),
        h('div', {}, h('b', {}, 'Répéter trois cycles'), h('p', {}, 'Le coffre se rouvre à chaque fois.')))),
    h('section', { class: 'pro-card' },
      h('p', { class: 'cab-eyebrow' }, 'Réussi si'),
      h('p', { class: 'clinic-brief-text' }, 'L’enfant ne touche pas pendant la fermeture, sur au moins 2 des 3 cycles. C’est vous qui observez.')),
    start,
    h('p', { class: 'note clinic-brief-note' }, '3 cycles maximum. Aucun son d’échec.'));
}
