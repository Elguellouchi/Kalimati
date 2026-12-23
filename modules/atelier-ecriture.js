// atelier-ecriture.js — Atelier « Écriture tolérante » (objectifs ABLLS-R S.1 : traits, S.2 : rond et demi-cercle).
// Même moteur que ex-writing.js (traceScore, writingPad, SHAPES), mais avec une tolérance large de 34 px
// et une aide qui s'efface à chaque réussite. Rien d'imposé : l'enfant peut toujours revenir à l'aide.
// Dépendances : util.js, speech.js, ex-writing.js, auto-rating.js, ateliers-n3-logic.js,
//                atelier-demo.js (lot N4 : démonstration muette et consigne lue), error-log.js.
// API exportée : ATELIER_SHAPES, writingWorkshop.
// État partagé : aucun.
// Journal erreurs : essai non écrit.
// Tests : tools/test-lot-n3.mjs et tools/test-lot-n4.mjs.
import { h, btn } from './util.js';
import { speak } from '../speech.js';
import { SHAPES, writingPad } from './ex-writing.js';
import { rateFromOutcome } from './auto-rating.js';
import { goalForShape, writingOutcome, fadeAfterSuccess, guideOpacity } from './ateliers-n3-logic.js';
import { atelierConsigneRow, startAtelierDemo } from './atelier-demo.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const PASS_SCORE = 70;
const WIDE_TOLERANCE = 34; // tolérance large : cette activité est pensée pour la dyspraxie

export const ATELIER_SHAPES = ['h', 'v', 'rond', 'demi'];
const LABELS = { h: 'Trait horizontal', v: 'Trait vertical', rond: 'Rond', demi: 'Demi-cercle' };
const SPOKEN = { h: 'Un trait horizontal', v: 'Un trait vertical', rond: 'Un rond', demi: 'Un pont, un demi-cercle' };

function noteIncident(code) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/atelier-ecriture.js', sev: 'warn' });
}

export function writingWorkshop(ctx = {}) {
  const lang = ctx.lang || 'fr';
  let shapeId = ATELIER_SHAPES[0];
  let helpLevel = 1;
  let successes = 0;
  let pad = null;
  let niveau = 1; // l'aide montrée sur CE tracé : c'est elle qui dit « seul » ou « avec aide »
  let verifie = 0; // traits déjà vérifiés
  let reussi = false;

  const holder = h('div', { class: 'pad-holder n3-pad' });
  const result = h('div');
  const pills = h('div', { class: 'row center wrap' });

  const build = () => {
    niveau = helpLevel;
    verifie = 0;
    reussi = false;
    pad = writingPad({ strokes: SHAPES[shapeId].strokes }, helpLevel, WIDE_TOLERANCE, { sound: () => false });
    const faded = guideOpacity(helpLevel, successes);
    holder.style.setProperty('--guide-opacity', String(faded));
    holder.replaceChildren(pad.element);
    // L'aide reste pâle tant que l'enfant n'a pas commencé : au premier contact, tout reprend sa netteté.
    pad.element.style.opacity = String(faded);
    pad.element.addEventListener('pointerdown', () => { pad.element.style.opacity = '1'; }, { once: true });
    result.replaceChildren();
  };

  const syncPills = () => {
    pills.replaceChildren(...ATELIER_SHAPES.map((id) => {
      const b = btn(LABELS[id], () => {
        shapeId = id;
        helpLevel = 1;
        successes = 0;
        syncPills();
        build();
      }, id === shapeId ? 'primary' : 'ghost');
      b.setAttribute('aria-pressed', id === shapeId ? 'true' : 'false');
      return b;
    }));
  };

  const backToHelp = () => {
    helpLevel = 1;
    successes = 0;
    build();
  };

  const check = async () => {
    if (!pad || !pad.hasInk()) {
      result.replaceChildren(h('p', { class: 'note' }, 'Trace d’abord avec le doigt, sans te presser.'));
      return;
    }
    // Lot AL (A15-34, A14-20) : un tracé = un essai, quel que soit le nombre de touchers sur « J'ai fini ».
    if (reussi || pad.inkCount() === verifie || !pad.hasModel()) return;
    verifie = pad.inkCount();
    const trace = pad;
    const score = pad.score();
    const ok = score >= PASS_SCORE;
    reussi = ok;
    try {
      await rateFromOutcome(goalForShape(shapeId), writingOutcome({ ok, helpLevel: niveau }), {
        item: shapeId,
        meta: { atelier: 'ecriture-tolerante', niveau, precision: score },
      });
    } catch {
      noteIncident('caught_ecriture_essai_non_ecrit');
      if (pad !== trace) return;
      verifie = 0; // « J'ai fini » peut le noter à nouveau
      reussi = false;
      result.replaceChildren(h('p', { class: 'note', role: 'status' }, 'L’essai n’a pas pu être noté. On réessaie.'));
      return;
    }
    if (pad !== trace) return; // l'enfant a déjà choisi une autre forme
    if (!ok) {
      result.replaceChildren(
        h('p', { class: 'note' }, `Précision ${score} %. On recommence doucement, la forme reste la même.`),
        btn('↺ Recommencer', build, 'ghost'));
      return;
    }
    successes += 1;
    helpLevel = fadeAfterSuccess(helpLevel, successes);
    result.replaceChildren(
      h('p', { class: 'note' }, `Beau tracé. Précision ${score} %. L’aide s’efface un peu.`),
      btn('↺ Encore', build, 'ghost'),
      btn('👀 Revoir l’aide', backToHelp, 'ghost'));
  };

  // Après une réussite, « Effacer » ouvre un nouveau tracé avec l'aide du moment (l'ancien modèle restait affiché).
  const effacer = () => {
    if (reussi) { build(); return; }
    pad?.clear();
    result.replaceChildren();
  };

  syncPills();
  requestAnimationFrame(build);

  // Lot N4 : la démonstration désigne la zone de tracé, une seule fois, sans son ni essai.
  // Le pad est enveloppé : le doigt ne se glisse jamais dans le canvas redessiné.
  const demoZone = h('div', { class: 'n4-demo-zone' }, holder);
  const root = h('div', { class: 'stack writing-atelier' });
  const demo = startAtelierDemo({ atelierId: 'ecriture', target: demoZone, root });

  root.append(
    atelierConsigneRow({ id: 'ecriture', lang, replay: () => demo.replay() }),
    pills,
    demoZone,
    h('div', { class: 'row center wrap atelier-actions' },
      btn('🔊 Écouter', () => speak(SPOKEN[shapeId]), 'ghost'),
      btn('🧽 Effacer', effacer, 'ghost'),
      btn('👀 Revoir l’aide', backToHelp, 'ghost'),
      btn('✔ J’ai fini', check, 'primary')),
    result);

  return root;
}
