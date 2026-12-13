// ex-receptive.js — Section C : langage réceptif (consignes en audio pur, choix par fonction, consignes à deux éléments).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, speech.js, aba.js, widgets.js, ex-visual.js, visuals.js, content.js.
// API exportée : EXERCISES.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// Section C : langage réceptif (consignes en audio pur, choix par fonction, consignes à deux éléments).
import { h, btn, pick, sample, shuffle } from './util.js';
import { speak } from '../speech.js';
import { ratingPanel } from './aba.js';
import { rateFromOutcome, outcomeFromErrors } from './auto-rating.js';
import { choiceBoard, praise, modeTabs, autoNext } from './widgets.js';
import { trialLoop } from './ex-visual.js';
import { renderVisual } from './visuals.js';
import { COMMANDS, FUNCTION_QUESTIONS, TWO_STEP_OBJECTS, TWO_STEP_REAL } from './content.js';
import { tx, getActiveLang } from './section-i18n.js';

// v10.74 (lot design D) : les consignes suivent la langue de l'enfant.
const L = (key, vars) => tx(key, getActiveLang(), vars);

// C.1 : aucune image-indice ; seule la voix donne la consigne.
function c1() {
  let current = pick(COMMANDS);
  const text = h('p', { class: 'adult-text', hidden: true });
  const select = h('select', { 'aria-label': L('exInstruction') }, COMMANDS.map((c, i) => h('option', { value: c.id }, `${i + 1}. ${c.fr}`)));
  const show = () => { select.value = current.id; text.textContent = current.fr; };
  const say = () => speak(current.fr);
  select.onchange = () => { current = COMMANDS.find((c) => c.id === select.value); show(); say(); };
  show();
  return h('div', { class: 'stack' },
    h('button', { type: 'button', class: 'audio-only', onclick: say, 'aria-label': 'Écouter la consigne' }, '🔊'),
    h('div', { class: 'row center' }, select, btn(L('exAdultText'), () => { text.hidden = !text.hidden; }, 'ghost tiny')),
    text,
    ratingPanel('C.1', {
      item: () => current.id, withPrompts: false,
      labels: { plus: 'Sans geste ✅ (valide)', prompt: 'Avec geste 👉', minus: 'Non réussi 🌱' },
      onRated: () => { current = pick(COMMANDS); show(); setTimeout(say, 600); },
    }));
}

function c2() {
  return trialLoop((next) => {
    const q = pick(FUNCTION_QUESTIONS);
    const after = h('div', { class: 'row center' });
    setTimeout(() => speak(q.ask), 300);
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, q.ask, btn('🔊', () => speak(q.ask), 'ghost tiny')),
      choiceBoard({ choices: [{ emoji: q.answer, correct: true }, ...q.others.map((emoji) => ({ emoji, correct: false }))], cols: 2, onAnswer: (first, choice, outcome) => {
        rateFromOutcome('C.2', outcome, { item: q.id });
        after.replaceChildren(autoNext(next));
      } }),
      after);
  });
}

// C.3 : mode écran (ordre des touches vérifié) et mode réel (l'adulte note).
function c3screen() {
  return trialLoop((next) => {
    const objects = sample(TWO_STEP_OBJECTS, 4);
    const [target1, target2] = sample(objects, 2);
    const ask = L('exTouchFirstThen', { first: target1.fr, second: target2.fr });
    const clickOrder = [];
    const after = h('div', { class: 'stack' });
    setTimeout(() => speak(ask, { lang: getActiveLang() }), 300);
    const buttons = shuffle(objects).map((o) => h('button', { type: 'button', class: 'choice', onclick: (e) => {
      if (clickOrder.length >= 2) return;
      clickOrder.push(o.id);
      e.currentTarget.classList.add('picked');
      e.currentTarget.dataset.order = String(clickOrder.length);
      if (clickOrder.length < 2) return;
      const ok = clickOrder[0] === target1.id && clickOrder[1] === target2.id;
      rateFromOutcome('C.3', outcomeFromErrors(ok ? 0 : 1), { item: `${target1.id}>${target2.id}`, meta: { mode: 'ecran', clickOrder: [...clickOrder] } });
      if (ok) speak('Bravo !');
      after.replaceChildren(ok ? praise(L('exRightOrder')) : h('p', { class: 'note' }, L('exTryTogether')), ok ? autoNext(next) : btn(L('exNextTry'), next, 'primary'));
    } }, renderVisual({ emoji: o.emoji, fr: o.fr.replace(/^(la|le) /, '') })));
    return h('div', { class: 'stack' }, h('p', { class: 'ask' }, ask, btn('🔊', () => speak(ask, { lang: getActiveLang() }), 'ghost tiny')),
      h('div', { class: 'choices', style: { '--cols': 2 } }, buttons), after);
  });
}

function c3real() {
  let current = TWO_STEP_REAL[0];
  const select = h('select', { onchange: (e) => { current = e.target.value; } }, TWO_STEP_REAL.map((t) => h('option', { value: t }, t)));
  return h('div', { class: 'stack' },
    h('div', { class: 'row center' }, select, btn(L('exSayInstruction'), () => speak(current), 'primary')),
    ratingPanel('C.3', { item: () => current, meta: { mode: 'reel' }, labels: { plus: 'Deux éléments, bon ordre ✅', minus: 'Ordre faux / incomplet 🌱' } }));
}

const c3 = () => modeTabs([[L('exOnScreen'), c3screen], [L('exInReal'), c3real]]);

export const EXERCISES = { 'C.1': c1, 'C.2': c2, 'C.3': c3 };
