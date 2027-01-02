// ex-receptive.js — Section C : langage réceptif (consignes en audio pur, choix par fonction, consignes à deux éléments).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, jeux-outils.js, util.js, speech.js, aba.js, widgets.js, ex-visual.js, visuals.js, content.js, catalog.js, lot-q.js.
// API exportée : EXERCISES, c2Choices, c3Onglets.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (essais de C.1 illisibles).
// Tests : tools/test-lot-al-a12.mjs et e2e généraux.
// Section C : langage réceptif (consignes en audio pur, choix par fonction, consignes à deux éléments).
import * as db from '../db.js';
import { h, btn, pick, sample, shuffle } from './util.js';
import { speak, direBientot } from '../speech.js';
import { ratingPanel } from './aba.js';
import { rateFromOutcome, outcomeFromErrors } from './auto-rating.js';
import { choiceBoard, praise, ongletsEcranEtAdulte, autoNext } from './widgets.js';
import { trialLoop } from './ex-visual.js';
import { renderVisual } from './visuals.js';
import { COMMANDS, FUNCTION_QUESTIONS, TWO_STEP_OBJECTS, TWO_STEP_REAL, DISTRACTORS } from './content.js';
import { CATALOG, isConceptHidden } from './catalog.js';
import { pickCloseDistractors, repondAussi } from './lot-q.js';
import { siAffiche, boutonEncore } from './ex-academic.js';
import { P, choixVoulus, consigneOrdre, visibles } from './jeux-outils.js';
import { exTx } from './ex-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { tx, getActiveLang } from './section-i18n.js';
import { noter } from './texte-dit.js';

// v10.74 (lot design D) : les consignes suivent la langue de l'enfant.
const L = (key, vars) => tx(key, getActiveLang(), vars);

// C.1 : aucune image-indice ; seule la voix donne la consigne.
// Lot AL (A16-13) : le but demande 8/10 sur 10 consignes. Tirées parmi 50, il fallait plus de mille essais. On reste sur les
// 10 premières pas encore acquises ; l'adulte peut toujours en choisir une autre dans la liste.
const C1_GROUPE = 10;
const acquise = (essais) => { const dix = essais.slice(-10); return dix.length === 10 && dix.filter((t) => t.result === 'plus').length >= 8; };
async function c1ATravailler() {
  try {
    const essais = (await db.getTrialsOf('C.1')).sort((a, b) => a.ts - b.ts);
    const reste = COMMANDS.filter((c) => !acquise(essais.filter((t) => t.item === c.id)));
    return (reste.length ? reste : COMMANDS).slice(0, C1_GROUPE);
  } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_essais_c1_illisibles', { module: 'modules/ex-receptive.js', sev: 'warn' }); return null; }
}
function c1(ctx) {
  let groupe = COMMANDS.slice(0, C1_GROUPE);
  let current = pick(groupe);
  let choisie = false; // l'adulte a déjà écouté ou choisi : on ne change pas la consigne sous ses doigts
  const text = h('p', { class: 'adult-text rating-adult', hidden: true });
  // Le numéro et la phrase sont deux textes : la phrase entière est alors reconnue et traduite (A12-28).
  // Le numéro est celui de la consigne, pas sa place dans la liste : le fichier des essais (dashboard.js) écrit « cmd16 », et cette liste est la seule
  // clé pour le lire. Il manque donc les numéros des consignes retirées.
  const select = h('select', { 'aria-label': L('exInstruction') }, COMMANDS.map((c) => h('option', { value: c.id }, `${c.id.slice(3)}. `, c.fr)));
  const show = () => { select.value = current.id; text.textContent = current.fr; };
  const say = () => { choisie = true; speak(current.fr); };
  select.onchange = () => { current = COMMANDS.find((c) => c.id === select.value); show(); say(); };
  const tirer = () => { const autres = groupe.filter((c) => c !== current); current = pick(autres.length ? autres : groupe); show(); };
  const relire = async () => { groupe = (await c1ATravailler()) || groupe; };
  const suivante = async () => { await relire(); if (!text.isConnected) return; choisie = true; tirer(); direBientot(current.fr, {}, 600); };
  show();
  relire().then(() => { if (!choisie && !groupe.includes(current)) tirer(); });
  return h('div', { class: 'stack' },
    h('button', { type: 'button', class: 'audio-only', onclick: say, 'aria-label': 'Écouter la consigne' }, '🔊'),
    h('div', { class: 'row center' }, select, btn(L('exAdultText'), () => { text.hidden = !text.hidden; }, 'ghost tiny rating-adult')),
    text,
    ratingPanel('C.1', {
      item: () => current.id, withPrompts: false,
      labels: { plus: 'Sans geste ✅ (valide)', prompt: 'Avec geste 👉', minus: 'Non réussi 🌱' },
      onRated: siAffiche(text, suivante),
    }),
    boutonEncore(ctx, suivante));
}

// C.2 (Lot Q, L Q-15) hors ligne. Lot AL (A10-07, A11-04) : les images proches sont voisines de la question, jamais une autre
// bonne réponse (avant, « Montre-moi un fruit » refusait le raisin). `mot` : le mot du catalogue montré par la bonne image.
const C2 = {
  manger: { mot: 'cuillere', proches: ['🪥', '🖌️', '🪮', '🧹', '🧽', '🗑️', '🧴'], doute: ['🪑', '🧻', '👄', '👅', '🦷', '✋', '🖐️', '🧑‍🍳', '🥖', '🍳', '🍲', '🥤'] },
  boire: { mot: 'verre', proches: ['🥄', '🍴', '🍽️', '🧽', '🧹', '🪥', '🗑️'], doute: ['🥤', '🥣', '🍲', '🚰', '👄', '🧊', '🍼', '🍉', '🌧️', '🌊'] },
  dormir: { mot: 'lit', proches: ['🚪', '💡', '🪟', '📺', '🕰️', '🪞', '🪑'], doute: ['🛋️', '🏠', '🏥', '🟥', '👚', '🌙'] },
  ecrire: { mot: 'crayon', proches: ['📏', '✂️', '🎒', '👝', '🧽', '🧴', '🪥'], doute: ['🖌️', '🎨', '📘', '📱', '✋', '🖐️', '👩‍🏫', '🧑‍🏫', '🏫', '🧑‍🎨'] },
  fruit: { mot: 'pomme', proches: ['🥕', '🥔', '🥦', '🥒', '🌽', '🧅', '🫑'], doute: ['🍅', '🫒', '🧃', '🍰', '🍦', '🥣', '🎃'] },
  animal: { mot: 'chien', proches: ['🌳', '🌷', '🍃', '🌱', '☁️', '☀️', '🌙'], doute: ['🐟', '🧸', '🍗', '🥩', '🥚', '🛝'] },
  vetement: { mot: 'tee-shirt', proches: ['🧼', '🪮', '🪥', '🧴', '🪞', '🚿', '🛏️'], doute: ['🧺', '🧷', '👝', '🟥'] },
  vehicule: { mot: 'bus', proches: ['🏠', '🏫', '🏥', '🕌', '🌳', '🛏️', '🪑'], doute: ['🏎️', '🚂', '🚉', '🛒', '🧑‍✈️', '🧑‍🚀', '🧑‍🚒'] },
};
const motsDe = (emoji) => CATALOG.filter((c) => c.emoji === emoji);
const C2_IMAGES = [...new Set([...FUNCTION_QUESTIONS.flatMap((q) => q.others), ...DISTRACTORS, ...CATALOG.map((c) => c.emoji)])].filter(Boolean);
const aliment = (c) => ['fruits', 'legumes', 'repas'].includes(c.cat);
// Une image peut servir de piège si aucun des mots qu'elle montre ne répond à la question, et si la famille n'a pas masqué ce mot.
function c2Piege(q, emoji) {
  if (emoji === q.answer || C2[q.id].doute.includes(emoji)) return false;
  const mots = motsDe(emoji);
  if (mots.length && mots.every((c) => isConceptHidden(c))) return false;
  return !mots.some((c) => repondAussi(q.id, c) || (q.id === 'manger' && aliment(c)));
}
// Les images de C.2 : la bonne réponse, des proches (étapes 3 et plus) et des images éloignées, autant que le niveau en demande.
export function c2Choices(q, p) {
  const { proches } = C2[q.id];
  const images = [...new Set([...proches, ...C2_IMAGES])].filter((emoji) => c2Piege(q, emoji));
  return [q.answer, ...pickCloseDistractors(images, { count: choixVoulus(p) - 1, correct: q.answer, family: (e) => (e === q.answer || proches.includes(e) ? q.id : null), stage: p.stage })];
}

function c2() {
  return trialLoop((next) => {
    const p = P('C.2'); // Lot AL (A12-32) : même nombre d'images qu'en ligne
    const q = pick(visibles(FUNCTION_QUESTIONS, (x) => CATALOG.find((c) => c.id === C2[x.id].mot) || ''));
    const cible = C2[q.id].mot; // le même nom qu'en ligne : le suivi du mot se rejoint
    const nom = (emoji) => (emoji === q.answer ? cible : (motsDe(emoji)[0] || {}).id || emoji);
    const after = h('div', { class: 'row center' });
    direBientot(q.ask);
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, q.ask, btn('🔊', () => speak(q.ask), 'ghost tiny')),
      choiceBoard({ gameId: 'C.2', targetId: cible, choices: c2Choices(q, p).map((emoji) => ({ emoji, targetId: nom(emoji), correct: emoji === q.answer })), cols: 2, onAnswer: (first, choice, outcome) => {
        rateFromOutcome('C.2', outcome, { item: cible, meta: { question: q.id, stage: p.stage, level: p.level, target: cible } });
        after.replaceChildren(autoNext(next));
      } }),
      after);
  });
}

// C.3 (Lot Q, L Q-16) : 2 à 4 éléments à toucher dans l'ordre, sur 4 ou 6 images (le contenu hors ligne
// propose 6 objets ; la grille de 8 est donc plafonnée à 6). Aux étapes 5-6, la consigne écrite disparaît :
// l'enfant l'entend seulement, et le bouton 🔊 la rejoue sans compter comme une aide.
// Lot AL (A03-29) : en darija, la même phrase qu'en ligne : ses morceaux sont enregistrés, « كبسي على » ne l'était pas.
const sansArticle = (mot) => mot.replace(/^(la|le) /, '');
// Lot AL (A19, demande de A14-11) : la suite de la consigne dans les langues du monde.
const C3_THEN = {
  fr: 'puis montre', en: 'then touch', es: 'luego toca', de: 'dann auf', it: 'poi tocca', pt: 'depois toca em', nl: 'dan op', tr: 'sonra', zh: '再点',
};
function c3Instruction(targets) {
  const lang = getActiveLang();
  if (lang === 'dr' || lang === 'ar') return exTx(consigneOrdre(targets.map((t) => sansArticle(t.fr))), lang);
  const base = L('exTouchFirstThen', { first: targets[0].fr, second: targets[1].fr });
  if (targets.length <= 2) return base;
  const suite = C3_THEN[lang] || C3_THEN.fr;
  // Lot AL (A03-31) : la phrase complète est notée, comme le fait tx() pour la phrase à deux images ; sinon la voix française lit l'anglais.
  return noter(`${base}, ${suite} ${targets.slice(2).map((t) => t.fr).join(`, ${suite} `)}`, lang, { traduit: Boolean(C3_THEN[lang]) });
}

// C.3 : mode écran (ordre des touches vérifié) et mode réel (l'adulte note).
function c3screen() {
  return trialLoop((next) => {
    const p = P('C.3');
    const visiblesIci = visibles(TWO_STEP_OBJECTS, (o) => sansArticle(o.fr), 4);
    const objects = sample(visiblesIci, Math.min(p.gridSize, visiblesIci.length));
    const steps = Math.min(p.steps, objects.length);
    const targets = sample(objects, steps);
    const ask = c3Instruction(targets);
    const clickOrder = [];
    const after = h('div', { class: 'stack' });
    direBientot(ask);
    const speaker = btn('🔊', () => speak(ask), 'ghost tiny');
    const askLine = p.stage >= 5
      ? h('p', { class: 'ask', 'aria-label': L('exInstruction'), dataset: { dit: ask } }, speaker)
      : h('p', { class: 'ask' }, ask, speaker);
    const buttons = shuffle(objects).map((o) => h('button', { type: 'button', class: 'choice', onclick: (e) => {
      if (clickOrder.length >= steps || clickOrder.includes(o.id)) return; // Lot AL (A12-04) : un double toucher n'est pas un deuxième choix
      clickOrder.push(o.id);
      e.currentTarget.classList.add('picked');
      e.currentTarget.dataset.order = String(clickOrder.length);
      if (clickOrder.length < steps) return;
      const ok = targets.every((t, i) => clickOrder[i] === t.id);
      rateFromOutcome('C.3', outcomeFromErrors(ok ? 0 : 1), { item: targets.map((t) => t.id).join('>'), meta: { mode: 'ecran', steps, clickOrder: [...clickOrder] } });
      if (ok) speak('Bravo !');
      after.replaceChildren(ok ? praise(L('exRightOrder')) : h('p', { class: 'note' }, L('exTryTogether')), ok ? autoNext(next) : btn(L('exNextTry'), next, 'primary'));
    } }, renderVisual({ emoji: o.emoji, fr: sansArticle(o.fr) })));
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

// `ecran` : le premier onglet, plus riche avec internet (ex-online.js). « En vrai » est le même dans les deux versions.
export const c3Onglets = (ecran) => (ctx) => ongletsEcranEtAdulte([L('exOnScreen'), ecran], [L('exInReal'), c3real], ctx);

export const EXERCISES = { 'C.1': c1, 'C.2': c2, 'C.3': c3Onglets(c3screen) };
