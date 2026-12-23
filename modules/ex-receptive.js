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
import { COMMANDS, FUNCTION_QUESTIONS, TWO_STEP_OBJECTS, TWO_STEP_REAL, DISTRACTORS } from './content.js';
import { CATALOG } from './catalog.js';
import { levelOf, levelParams } from './levels.js';
import { pickCloseDistractors } from './lot-q.js';
import { tx, getActiveLang } from './section-i18n.js';
import { getDarijaScript } from './languages.js';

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

// C.2 (Lot Q, L Q-15) : familles proches hors ligne (même catégorie ou même usage).
// Les images viennent du contenu existant : questions, distracteurs et catalogue.
const C2_FAMILIES = {
  manger: ['🥄', '🍴', '🍽️', '🥣', '🍳'],
  boire: ['🥛', '☕', '🧋', '🥤', '🧃'],
  dormir: ['🛏️', '🛌', '🪑', '🚪', '💡'],
  ecrire: ['✏️', '🖊️', '📓', '🎒', '📘', '📏'],
  fruit: ['🍎', '🍌', '🍇', '🍐', '🍊', '🍓'],
  animal: ['🐶', '🐱', '🐮', '🐔', '🐟', '🐰'],
  vetement: ['👕', '👖', '🧦', '👗', '🧢', '👟'],
  vehicule: ['🚌', '🚗', '🚲', '✈️', '🚂', '🚚'],
};
const C2_FAMILY_EMOJIS = new Set(Object.values(C2_FAMILIES).flat());
const C2_FAR_EMOJIS = [...new Set([
  ...FUNCTION_QUESTIONS.flatMap((q) => [q.answer, ...q.others]),
  ...DISTRACTORS,
  ...CATALOG.map((c) => c.emoji),
])].filter((emoji) => emoji && !C2_FAMILY_EMOJIS.has(emoji));

// Construit les images de C.2 : la bonne réponse, des proches de la même famille (étapes 3+)
// et des images éloignées pour compléter le nombre de choix du niveau (2 à 8).
function c2Choices(q, p) {
  const familyList = [...new Set(C2_FAMILIES[q.id] || [q.answer])];
  const inFamily = new Set(familyList);
  const correct = { emoji: q.answer, fam: q.id };
  const close = familyList.map((emoji) => ({ emoji, fam: q.id }));
  const far = [...new Set([...q.others, ...C2_FAR_EMOJIS])]
    .filter((emoji) => emoji && !inFamily.has(emoji))
    .map((emoji) => ({ emoji, fam: null }));
  const distractors = pickCloseDistractors([...close, ...far], {
    count: Math.max(1, p.choices - 1),
    correct,
    key: (x) => x.emoji,
    family: (x) => x.fam,
    stage: p.stage,
  });
  return [q.answer, ...distractors.map((x) => x.emoji)];
}

function c2() {
  return trialLoop((next) => {
    const p = levelParams(levelOf('C.2').currentLevel);
    const q = pick(FUNCTION_QUESTIONS);
    const emojis = c2Choices(q, p);
    const after = h('div', { class: 'row center' });
    setTimeout(() => speak(q.ask), 300);
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, q.ask, btn('🔊', () => speak(q.ask), 'ghost tiny')),
      choiceBoard({ gameId: 'C.2', targetId: q.answer, choices: emojis.map((emoji) => ({ emoji, targetId: emoji, correct: emoji === q.answer })), cols: 2, onAnswer: (first, choice, outcome) => {
        rateFromOutcome('C.2', outcome, { item: q.id, meta: { stage: p.stage, level: p.level, target: q.answer } });
        after.replaceChildren(autoNext(next));
      } }),
      after);
  });
}

// C.3 (Lot Q, L Q-16) : 2 à 4 éléments à toucher dans l'ordre, sur 4 ou 6 images (le contenu hors ligne
// propose 6 objets ; la grille de 8 est donc plafonnée à 6). Aux étapes 5-6, la consigne écrite disparaît :
// l'enfant l'entend seulement, et le bouton 🔊 la rejoue sans compter comme une aide.
const C3_THEN = {
  fr: 'puis touche', ar: 'ثم المس', drLatin: '3ad kebsi 3la', drArabe: 'ثم المس',
  en: 'then touch', es: 'luego toca', de: 'dann auf', it: 'poi tocca', pt: 'depois toca em', nl: 'dan op', tr: 'sonra', zh: '再点', // Lot AL (A19, demande A14-11)
};
function c3Instruction(targets) {
  const base = L('exTouchFirstThen', { first: targets[0].fr, second: targets[1].fr });
  if (targets.length <= 2) return base;
  const lang = getActiveLang();
  const then = lang === 'dr'
    ? (getDarijaScript() === 'latin' ? C3_THEN.drLatin : C3_THEN.drArabe)
    : (C3_THEN[lang] || C3_THEN.fr);
  return `${base}, ${then} ${targets.slice(2).map((t) => t.fr).join(`, ${then} `)}`;
}

// C.3 : mode écran (ordre des touches vérifié) et mode réel (l'adulte note).
function c3screen() {
  return trialLoop((next) => {
    const p = levelParams(levelOf('C.3').currentLevel);
    const objects = sample(TWO_STEP_OBJECTS, Math.min(p.gridSize, TWO_STEP_OBJECTS.length));
    const steps = Math.min(p.steps, objects.length);
    const targets = sample(objects, steps);
    const ask = c3Instruction(targets);
    const clickOrder = [];
    const after = h('div', { class: 'stack' });
    setTimeout(() => speak(ask, { lang: getActiveLang() }), 300);
    const speaker = btn('🔊', () => speak(ask, { lang: getActiveLang() }), 'ghost tiny');
    const askLine = p.stage >= 5
      ? h('p', { class: 'ask', 'aria-label': L('exInstruction') }, speaker)
      : h('p', { class: 'ask' }, ask, speaker);
    const buttons = shuffle(objects).map((o) => h('button', { type: 'button', class: 'choice', onclick: (e) => {
      if (clickOrder.length >= steps) return;
      clickOrder.push(o.id);
      e.currentTarget.classList.add('picked');
      e.currentTarget.dataset.order = String(clickOrder.length);
      if (clickOrder.length < steps) return;
      const ok = targets.every((t, i) => clickOrder[i] === t.id);
      rateFromOutcome('C.3', outcomeFromErrors(ok ? 0 : 1), { item: targets.map((t) => t.id).join('>'), meta: { mode: 'ecran', steps, clickOrder: [...clickOrder] } });
      if (ok) speak('Bravo !');
      after.replaceChildren(ok ? praise(L('exRightOrder')) : h('p', { class: 'note' }, L('exTryTogether')), ok ? autoNext(next) : btn(L('exNextTry'), next, 'primary'));
    } }, renderVisual({ emoji: o.emoji, fr: o.fr.replace(/^(la|le) /, '') })));
    return h('div', { class: 'stack' }, askLine,
      h('div', { class: 'choices', style: { '--cols': p.gridSize > 4 ? 3 : 2 } }, buttons), after);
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
