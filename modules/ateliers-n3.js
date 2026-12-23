// ateliers-n3.js — Écran « Ateliers » (lot N3) : trois ateliers courts reliés chacun à un objectif ABLLS-R.
// Le miroir (D.1), les aimants syllabes (Q.3) et l'écriture tolérante (S.1, S.2) vivent ici, dans le même écran :
// les trois tuiles restent visibles et l'enfant revient d'un atelier à l'autre sans quitter la page.
// Dépendances : util.js, ../speech.js, ui-icons.js, error-log.js, atelier-miroir.js, atelier-syllabes.js, atelier-ecriture.js,
//                atelier-demo.js (lot N4 : consigne lue du haut de l'écran).
// API exportée : ATELIERS, ateliersScreen.
// État partagé : aucun.
// Journal erreurs : ouverture impossible, nettoyage déjà fait.
// Tests : tools/test-lot-n3.mjs, tools/test-lot-n4.mjs et tools/e2e/lot-n3.spec.mjs.
import { h } from './util.js';
import { stopSpeaking } from '../speech.js';
import { appIcon } from './ui-icons.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { mirrorWorkshop } from './atelier-miroir.js';
import { syllablesWorkshop } from './atelier-syllabes.js';
import { writingWorkshop } from './atelier-ecriture.js';
import { atelierConsigneRow } from './atelier-demo.js';

const noteIncident = (code) => {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/ateliers-n3.js', sev: 'warn' });
};

// Consigne du haut de l'écran, lisible à voix haute en français et en darija.
const HUB_NOTE_FR = 'Trois ateliers courts. Chacun note tout seul un objectif, jamais avec la caméra.';
const HUB_NOTE_DR = 'تلاتة د الأوراش قصار. كل واحد كيسجل الهدف بوحدو، وعمرو ما كيستعمل الكاميرا.';

export const ATELIERS = [
  {
    id: 'miroir',
    emoji: '🪞',
    title: 'Miroir des émotions',
    sub: 'Imiter un visage · objectif D.1',
    open: (ctx) => mirrorWorkshop(ctx),
  },
  {
    id: 'syllabes',
    emoji: '🧲',
    title: 'Aimants syllabes',
    sub: 'Poser les syllabes dans l’ordre · objectif Q.3',
    open: (ctx) => syllablesWorkshop(ctx),
  },
  {
    id: 'ecriture',
    emoji: '✏️',
    title: 'Écriture tolérante',
    sub: 'Trait, rond, demi-cercle · objectifs S.1 et S.2',
    open: (ctx) => writingWorkshop(ctx),
  },
];

export function ateliersScreen(ctx = {}) {
  const local = [];
  const body = h('div', { class: 'atelier-body' });

  // Fermer un atelier, c'est d'abord couper ce qu'il utilise (caméra, minuteurs) : aucun flux ne survit au changement.
  const closeCurrent = () => {
    local.splice(0).forEach((fn) => {
      try { fn(); } catch { noteIncident('caught_atelier_deja_ferme'); }
    });
  };
  if (typeof ctx.onCleanup === 'function') ctx.onCleanup(closeCurrent);
  // Lot AL (A15-41) : la voix d'un atelier se tait quand on en sort ou qu'on en ouvre un autre.
  const quitter = () => { closeCurrent(); stopSpeaking(); };

  const atelierCtx = () => ({
    lang: ctx.lang || 'fr',
    parent: Boolean(ctx.parent),
    onCleanup: (fn) => local.push(fn),
    back: showHub,
  });

  function showHub() {
    quitter();
    body.replaceChildren(tuiles());
  }

  const tuiles = () => h('div', { class: 'atelier-tiles' },
      ATELIERS.map((atelier) => h('button', {
        type: 'button',
        class: `section-tile big atelier-tile atelier-${atelier.id}`,
        onclick: () => open(atelier),
      },
      h('span', { class: 'ico', 'aria-hidden': 'true' }, atelier.emoji),
      h('span', { class: 'grow' }, h('b', {}, atelier.title), h('span', {}, atelier.sub)),
      h('span', { class: 'tile-chevron', 'aria-hidden': 'true' }, appIcon('chevron', 22)))));

  function open(atelier) {
    quitter();
    let content;
    try {
      content = atelier.open(atelierCtx());
    } catch {
      noteIncident('caught_atelier_ouverture');
      content = h('p', { class: 'ask' }, 'Cet atelier ne s’ouvre pas. On revient aux ateliers.');
    }
    body.replaceChildren(
      h('div', { class: 'row center atelier-top' },
        h('button', { type: 'button', class: 'btn ghost', onclick: showHub }, '← Ateliers'),
        h('b', { class: 'atelier-name' }, atelier.title)),
      content);
  }

  body.replaceChildren(tuiles());

  return h('div', { class: 'screen kid-screen screen-ateliers' },
    h('div', { class: 'screen-head kid-head' },
      h('div', { class: 'nav-btns' },
        h('button', {
          type: 'button',
          class: 'btn ghost kid-back',
          'aria-label': 'Retour',
          onclick: () => { quitter(); if (typeof ctx.back === 'function') ctx.back(); },
        }, appIcon('arrow-left', 22))),
      h('div', { class: 'head-text' },
        h('h2', {}, '🛠️ Ateliers'),
        atelierConsigneRow({ lang: ctx.lang || 'fr', fr: HUB_NOTE_FR, dr: HUB_NOTE_DR }))),
    body);
}
