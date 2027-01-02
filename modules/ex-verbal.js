// ex-verbal.js — Sections F, G, H : demandes avec le PECS (phases 1-2, délai vocal), dénomination et intraverbal.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, media.js, capteurs.js, aba.js, widgets.js, drag.js, timer.js…
// API exportée : answerKey, autresImages, g1Phrase, comptinesATravailler, EXERCISES.
// État partagé : aucun.
// Journal erreurs : essai non enregistré (JS_RUNTIME).
// Tests : tools/test-lot-al-a14.mjs, tools/test-securite-enfant.mjs (F.3) et les e2e généraux.
// Sections F, G, H : demandes avec le PECS (phases 1-2, délai vocal), dénomination et intraverbal.
import * as db from '../db.js';
import { h, btn, shuffle, pick, sleep } from './util.js';
import { speak, direBientot, sayCard, sayCards, recognizeSpeech, canRecognizeSpeech, SPEECH_CLOUD_NOTE } from '../speech.js';
import { canRecord, playClap } from '../media.js';
import { creerMicro } from './capteurs.js';
import { deuxTouchers } from './deux-touchers.js';
import { recordTrial, removeTrial, corrigerEssai, ratingPanel, profile } from './aba.js';
import { boutonEncore, siAffiche } from './ex-academic.js';
import { rateFromOutcome } from './auto-rating.js';
import { bigCard, videoModel, praise, choiceBoard, autoNext } from './widgets.js';
import { draggable, hitTest } from './drag.js';
import { hourglass } from './timer.js';
import { nour, setBubbleLevel } from './nour.js';
import { renderVisual, photoVisual, hasPhoto, cleDuMot } from './visuals.js';
import { sansVraiePhoto } from './sans-vraie-photo.js';
import { visualKeyOf } from '../data.js';
import { TACT_ITEMS, VERBS, PERSONAL_QUESTIONS, RHYMES, ASSOCIATIONS } from './content.js';
import { CATALOG, attendSonMot, isConceptHidden } from './catalog.js';
import { levelOf, levelParams } from './levels.js';
import { arabicText } from './ecran-arabe.js';
import { inArabic, nounVerb, pickContent, verbForAdult, RHYMES_AR } from './contenu-arabe.js'; // Lot AE
import { leMot } from './articles-fr.js';
import { tourDuGroupe } from './choice-trial.js';
import { cardWord } from './languages.js';
import { adulteLa } from './ecrans-adulte.js';
import { tx, getActiveLang } from './section-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const VOCAL_DELAY_MS = 2500;
const PECS_CATS = ['manger', 'boire', 'jouer', 'besoins', 'lieux'];

// Lot AL (A14-82) : un essai qui ne s'écrit pas est dit à l'adulte ; le jeu, lui, continue.
const NON_NOTE = 'L’essai n’a pas pu être noté. On réessaie.';
const nonNote = () => {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_essai_non_ecrit', { module: 'modules/ex-verbal.js', sev: 'error' });
  return h('p', { class: 'note note-warn', role: 'status' }, NON_NOTE);
};

// Lot AL (A14-41, A14-42) : dans le classeur et sur la carte à apporter, la même image et le même mot que dans Parler.
const cardLabel = (card, ctx) => h('span', { class: 'label' }, cardWord(card, ctx.lang));
function cardImage(card) {
  const key = visualKeyOf(card);
  const item = { visualKey: key, emoji: card.emoji || '📷', label: card.fr, gram: card.gram, lexicon: card.lexicon };
  // « Toilettes » : la photo de la famille se change et s'enlève dans Parler. Ici, pas de bouton : l'enlever la ferait disparaître de Parler aussi.
  if (!card.photo || hasPhoto(key)) return renderVisual(item, { button: !sansVraiePhoto(key) }); // une photo mise avec 📷 passe en premier
  const img = photoVisual(URL.createObjectURL(card.photo), { key, item });
  img.onload = () => URL.revokeObjectURL(img.src);
  return h('span', { class: 'visual has-photo' }, img);
}
const cardVisual = (card, ctx) => h('div', { class: 'big-card' }, cardImage(card), cardLabel(card, ctx));

const pecsCards = (ctx) => ctx.cards.filter((c) => PECS_CATS.includes(c.cat) && !c.hidden);
const iWant = (ctx) => ctx.cards.find((c) => c.fr === 'Je veux') || { fr: 'Je veux', audios: {}, ar: 'بغيت' };

// 31/12/2026, sécurité de l'enfant : se taire n'est pas une erreur. Un échange sans son est un simple passage (« log ») : ni raté, ni score, ni
// niveau. Avant, le téléphone écrivait « non réussi » tout seul au bout de 2,5 secondes. auto : la mesure vient du micro, pas de l'adulte.
const noterEchange = (card, vocalized, avecMicro) => {
  const essai = { item: card.id, meta: { vocalized, micro: avecMicro } };
  if (!vocalized) return recordTrial('F.3', 'log', avecMicro ? { ...essai, meta: { ...essai.meta, auto: true } } : essai);
  return avecMicro ? rateFromOutcome('F.3', { erred: false, helped: false }, essai) : recordTrial('F.3', 'plus', essai);
};

// F.3 : délai constant de 2,5 s — « Je veux… », micro ouvert, puis le nom de l'objet.
// Lot AL (A03-44) : `encoreLa` dit si l'échange est toujours à l'écran. Quitté en route, rien n'est écouté ni noté.
async function vocalDelay(card, ctx, box, micro, encoreLa) {
  await sayCard(iWant(ctx), ctx.lang);
  if (!encoreLa()) return;
  const otter = nour({ pose: 'bubbles', size: 90, says: 'À toi…' });
  setBubbleLevel(otter, 0);
  box.replaceChildren(otter);
  let heard = null; // ce que le micro a vraiment mesuré ; null : pas de micro, ou micro refusé
  try {
    if (canRecord() && await micro.ecouter({ onLevel: (l) => setBubbleLevel(otter, l) })) {
      await sleep(VOCAL_DELAY_MS);
      heard = await micro.arreter();
    }
  } catch { heard = null; }
  if (!encoreLa()) return;
  if (!heard) await sleep(VOCAL_DELAY_MS);
  if (!encoreLa()) return;
  await sayCard(card, ctx.lang);
  if (!encoreLa()) return;
  const status = h('p', { class: 'note' });
  const show = (v) => { status.textContent = v ? 'Vocalisation entendue ✅' : 'Pas de vocalisation entendue'; };
  if (!heard) {
    // Lot AL (A14-30) : sans mesure, le téléphone ne note rien tout seul ; l'adulte dit ce qu'il a entendu.
    let busy = false;
    const row = h('div', { class: 'stack rating-adult' }, h('p', { class: 'note' }, 'Micro indisponible'));
    const note = (v) => async () => {
      if (busy) return;
      busy = true;
      try {
        await noterEchange(card, v, false);
        show(v); row.replaceChildren(status);
      } catch { busy = false; row.append(nonNote()); }
    };
    row.append(h('div', { class: 'row center' }, btn('Vocalisation entendue ✅', note(true), 'rate-plus'), btn('Pas de vocalisation entendue', note(false), 'rate-minus')));
    box.replaceChildren(row);
    return;
  }
  // Lot N1 : le micro du téléphone mesure seul la vocalisation, sans geste de l'adulte.
  const vocalized = heard.voiced;
  let trial = null;
  try {
    trial = await noterEchange(card, vocalized, true);
  } catch { box.replaceChildren(nonNote()); return; }
  // Lot AL (A16-17) : corriger change l'essai au lieu de l'effacer et d'en écrire un deuxième.
  let busy = false;
  const fix = btn('Corriger', async () => {
    if (busy) return;
    busy = true;
    const v = !trial.meta.vocalized;
    try { trial = await corrigerEssai(trial, v ? 'plus' : 'log', { vocalized: v, corrected: true }); show(v); } catch { box.append(nonNote()); }
    busy = false;
  }, 'ghost tiny');
  show(vocalized);
  // Ce que le micro a entendu est pour l'adulte. Cadenas fermé, l'enfant voit et entend la même chose, qu'il ait parlé ou non.
  box.replaceChildren(h('div', { class: 'row center rating-adult' }, status, fix));
}

function pecsSettings(ctx, onChange, delayOn) {
  const cards = pecsCards(ctx);
  const select = h('select', { 'aria-label': 'Objet désiré' }, cards.map((c) => h('option', { value: c.id }, `${c.emoji || '📷'} ${cardWord(c, ctx.lang)}`)));
  const delay = h('input', { type: 'checkbox', checked: delayOn });
  select.onchange = () => onChange(cards.find((c) => c.id === select.value), delay.checked);
  delay.onchange = select.onchange;
  return { element: h('div', { class: 'row center' }, select, h('label', { class: 'check rating-adult' }, delay, ' Délai vocal 2,5 s (F.3)')), current: () => [cards.find((c) => c.id === select.value), delay.checked] };
}

// Un échange à la fois : changer de carte ou quitter l'écran coupe le micro et arrête la suite.
function exchangeGuard(ctx) {
  const micro = creerMicro();
  let turn = 0;
  const stop = () => { turn += 1; micro.fermer(); };
  ctx.onCleanup(stop);
  return { micro, start: () => { stop(); const mine = turn; return () => mine === turn; } };
}

// F.1 : une seule grande carte à glisser dans la main de l'adulte.
// only : écran F.3, la mesure est allumée à l'ouverture et la note F.1 n'est demandée que si elle est éteinte (A14-39).
function f1(ctx, { only = false } = {}) {
  const stage = h('div', { class: 'stack' });
  const settings = pecsSettings(ctx, () => draw(), only);
  const guard = exchangeGuard(ctx);
  function draw() {
    const here = guard.start();
    const [card, withDelay] = settings.current();
    if (!card) { stage.replaceChildren(h('p', {}, 'Ajoutez des cartes dans Parler.')); return; }
    const hand = h('div', { class: 'pecs-hand' }, '🤲', h('span', {}, 'Main de l’adulte'));
    const visual = cardVisual(card, ctx);
    visual.classList.add('pecs-card');
    const after = h('div', { class: 'stack' });
    draggable(visual, { onDrop: ({ x, y }) => {
      if (!hitTest(x, y, [hand])) return false;
      visual.style.visibility = 'hidden';
      hand.classList.add('received');
      (async () => {
        if (withDelay) await vocalDelay(card, ctx, after, guard.micro, here);
        else await sayCards([{ card: iWant(ctx), lang: ctx.lang }, { card, lang: ctx.lang }]);
        if (!here()) return;
        if (only && withDelay) { after.append(h('div', { class: 'row center' }, btn(tx('again', getActiveLang()), draw, 'primary'))); return; }
        after.append(ratingPanel('F.1', { item: card.id, labels: { plus: 'Échange spontané ✅' }, onRated: () => setTimeout(siAffiche(stage, draw), 600) }));
        const encore = boutonEncore(ctx, draw);
        if (encore) after.append(encore);
      })();
      return true;
    } });
    stage.replaceChildren(hand, h('div', { class: 'pecs-center' }, visual), after);
  }
  draw();
  return h('div', { class: 'stack' }, settings.element, stage);
}

// F.2 : prendre la carte dans le classeur puis l'apporter à l'adulte (≥ 2 m).
function f2(ctx) {
  const stage = h('div', { class: 'stack' });
  const delay = h('input', { type: 'checkbox' });
  const guard = exchangeGuard(ctx);
  const book = () => {
    guard.start();
    const cards = shuffle(pecsCards(ctx)).slice(0, 6);
    stage.replaceChildren(h('p', { class: 'ask' }, 'Classeur de communication'),
      h('div', { class: 'choices', style: { '--cols': 3 } }, cards.map((card) => h('button', { type: 'button', class: 'choice', onclick: () => walk(card) },
        cardImage(card), cardLabel(card, ctx)))));
  };
  const walk = (card) => {
    const here = guard.start();
    const after = h('div', { class: 'stack' });
    // Lot AL (A14-32) : un trajet = un essai. L'essai est écrit tout de suite, puis le téléphone parle.
    let done = false;
    const arrive = async (result, distance) => {
      if (done || !adulteLa()) return; // le cadenas vient de se fermer : plus rien ne s'écrit
      done = true;
      const lock = (on) => buttons.querySelectorAll('button').forEach((b) => { b.disabled = on; });
      lock(true);
      let failed = null;
      try { await recordTrial('F.2', result, { item: card.id, meta: { distance } }); } catch { failed = nonNote(); }
      if (!here()) return;
      if (failed) { done = false; lock(false); after.replaceChildren(failed); return; }
      if (result === 'plus') {
        if (delay.checked) await vocalDelay(card, ctx, after, guard.micro, here);
        else await sayCards([{ card: iWant(ctx), lang: ctx.lang }, { card, lang: ctx.lang }]);
      }
      if (!here()) return;
      after.append(praise(result === 'plus' ? 'Bravo !' : 'On réessaie.'), btn('📖 Retour au classeur', book, 'primary'));
    };
    // Lot AL (A14-31) : la note est celle de l'adulte, cachée quand le cadenas est fermé.
    const buttons = h('div', { class: 'row center rating-adult' },
      btn('Arrivée à ≥ 2 m ✅', () => arrive('plus', '>=2m'), 'rate-plus'),
      btn('Avec aide 👉', () => arrive('prompt', '>=2m'), 'rate-prompt'),
      btn('Moins de 2 m / abandon 🌱', () => arrive('minus', '<2m'), 'rate-minus'));
    stage.replaceChildren(cardVisual(card, ctx), h('p', { class: 'ask big' }, '🚶‍♀️ Apporte la carte à l’adulte (≥ 2 m)'),
      buttons, after, boutonEncore(ctx, book));
  };
  book();
  return h('div', { class: 'stack' }, h('label', { class: 'check rating-adult' }, delay, ' Délai vocal 2,5 s (F.3)'), stage);
}

// F.3 vu seul : la mesure se fait pendant les échanges PECS.
function f3(ctx) {
  return h('div', { class: 'stack' },
    h('p', { class: 'note rating-adult' }, 'Cochez « Délai vocal 2,5 s » pendant un échange PECS. Le téléphone dit « Je veux… », écoute 2,5 s, puis dit le mot.'),
    f1(ctx, { only: true }));
}

// G.1 (Lot Q, L Q-17) : chaque image en grand, sans son ni question, fenêtre de 5 s.
// L'étape du niveau est relue au début de chaque essai : mots fréquents (1-2), tout le catalogue (3),
// actions (4), catégorie attendue (5), courte phrase de 2-3 mots (6). L'enfant ne voit que l'image ;
// le texte attendu (mot, action, catégorie ou phrase) est réservé à l'adulte.
// Lot AL (A14-38) : des animaux seulement (une poupée ne mange pas), avec le bon petit mot et l'image de l'action.
const G1_PHRASE_CATS = ['ferme', 'sauvages'];
const G1_PHRASE_VERBS = VERBS.filter((v) => ['court', 'mange', 'boit', 'dort', 'saute', 'joue', 'nage'].includes(v.id));
const g1WithArticle = (label) => {
  const text = String(label || '').trim();
  return /^(un|une|le|la|les|des|du|de|quelque)\b/i.test(text) ? text : `un ${text}`;
};
export const g1Phrase = (item, verb) => (inArabic() ? nounVerb(item.fr, verb) : nounVerb(item.fr, verb, `${leMot(item)} ${verb.fr}`));
const g1Pools = new Map();
function g1Pool(step) {
  const key = `${step}|${getActiveLang()}`; // A14-40 : les verbes sont écrits dans la langue de l'enfant
  if (g1Pools.has(key)) return g1Pools.get(key);
  const catalog = CATALOG.filter((c) => c.emoji && !attendSonMot(c));
  let pool;
  if (step <= 2) pool = TACT_ITEMS;
  else if (step === 3) pool = [...TACT_ITEMS, ...catalog.filter((c) => !TACT_ITEMS.some((t) => t.fr === c.fr))];
  else if (step === 4) pool = VERBS.map((v) => ({ id: v.id, fr: verbForAdult(v), emoji: v.emoji, action: true }));
  else if (step === 5) pool = catalog;
  else pool = catalog.filter((c) => G1_PHRASE_CATS.includes(c.cat));
  g1Pools.set(key, pool);
  return pool;
}
function g1Summary(step) {
  if (step === 4) return 'Action attendue (pour l’adulte)';
  if (step === 5) return 'Catégorie attendue (pour l’adulte)';
  if (step === 6) return 'Phrase attendue (pour l’adulte)';
  return 'Mot attendu (pour l’adulte)';
}
function g1Note(step) {
  if (step === 4) return 'Ne posez pas de question : attendez que l’enfant nomme l’action.';
  if (step === 5) return 'Ne posez pas de question : attendez que l’enfant nomme la catégorie (« un fruit »).';
  if (step === 6) return 'Ne posez pas de question : attendez que l’enfant dise une courte phrase (« le chien mange »).';
  return 'Ne posez pas de question : attendez que l’enfant nomme l’image.';
}
function g1(ctx) {
  const stageEl = h('div', { class: 'stack' });
  const progress = h('p', { class: 'note' });
  const note = h('p', { class: 'note rating-adult' });
  const seen = new Map(); // étape -> le tour en cours : ses images et celles déjà montrées
  // 11.07 (réponse 37) : comme en mode connecté, les 15 mêmes images jusqu'à ce qu'elles soient apprises, et deux révisions dues en plus.
  // Étape 6 : l'essai porte le nom de la phrase entière, donc aucune image n'y est « apprise » ; elle garde son tour complet.
  const tourDe = (step) => {
    const pool = g1Pool(step);
    const serie = step === 6 ? pool.map((x) => ({ id: x.id })) : tourDuGroupe('G.1', pool.map((x) => x.id), { taille: 15, revisions: 2 });
    const genres = new Map(serie.map((x) => [x.id, x.kind]));
    return { images: pool.filter((x) => genres.has(x.id)), genres, shown: new Set() };
  };
  const draw = () => {
    const p = levelParams(levelOf('G.1').currentLevel);
    const step = p.stage;
    if (!seen.has(step)) seen.set(step, tourDe(step));
    const { images, genres, shown } = seen.get(step);
    const remaining = images.filter((x) => !shown.has(x.id));
    if (!remaining.length) {
      progress.textContent = '';
      stageEl.replaceChildren(praise(`Les ${images.length} images sont passées !`), btn('🔀 Recommencer', () => { seen.delete(step); draw(); }, 'primary'));
      return;
    }
    const item = pick(remaining);
    shown.add(item.id);
    const verb = step === 6 ? pick(G1_PHRASE_VERBS) : null;
    const expected = step === 4 ? item.fr
      : (step === 5 ? g1WithArticle(item.catLabel || item.cat) : (step === 6 ? g1Phrase(item, verb) : item.fr));
    const itemId = step === 6 ? `${item.id}|${verb.id}` : item.id;
    const meta = step === 6 ? { stage: step, verbe: verb.id, attendu: expected }
      : { stage: step, attendu: expected, ...(genres.get(item.id) === 'review' ? { kind: 'review' } : {}) };
    const glass = hourglass(5);
    progress.textContent = `Image ${shown.size}/${images.length}`;
    note.textContent = g1Note(step);
    stageEl.replaceChildren(
      verb ? h('div', { class: 'row center' }, bigCard(item.emoji, ''), bigCard(verb.emoji, '', '', `verb:${verb.id}`))
        : bigCard(item.emoji, '', '', item.action ? `verb:${item.id}` : null),
      glass.element,
      h('details', { class: 'rating-adult' }, h('summary', {}, g1Summary(step)), h('p', { class: 'adult-text' }, expected)),
      ratingPanel('G.1', { item: itemId, meta, labels: { plus: '✅ Dénommé spontanément', prompt: '👉 Après aide', minus: '🌱 Pas de mot' }, onRated: siAffiche(stageEl, draw) }),
      boutonEncore(ctx, draw));
    glass.run();
  };
  draw();
  return h('div', { class: 'stack' }, note, progress, stageEl);
}

function g2(ctx) {
  let verb = VERBS[0];
  const stage = h('div');
  const draw = () => stage.replaceChildren(videoModel(`verb:${verb.id}`, verb.emoji, { canEdit: true }), h('p', { class: 'adult-text rating-adult' }, `Réponse attendue : « ${verbForAdult(verb)} »`));
  draw();
  const select = h('select', { onchange: (e) => { verb = VERBS.find((v) => v.id === e.target.value); draw(); } }, VERBS.map((v, i) => h('option', { value: v.id }, `${i + 1}. ${verbForAdult(v)}`)));
  const next = () => { verb = VERBS[(VERBS.indexOf(verb) + 1) % VERBS.length]; select.value = verb.id; draw(); };
  return h('div', { class: 'stack' }, select, stage, ratingPanel('G.2', { item: () => verb.id, onRated: next }), boutonEncore(ctx, next));
}

// G.3 : pointage maison / classe par les parents et l'enseignant.
// Lot AL (A14-31) : seul l'adulte note ; cadenas fermé, la liste est cachée (l'enfant atteignait l'objectif en touchant l'écran).
function g3(ctx) {
  const list = h('div', { class: 'stack' });
  const total = h('p', { class: 'note' });
  let busy = false;
  // Lot AL (A14-43) : une case déjà cochée s'enlève en deux touchers (« Supprimer ? »), au lieu d'ajouter un essai de plus.
  const mark = (item, place, label, done) => {
    const garde = deuxTouchers();
    const cell = h('button', { type: 'button', class: `pill-btn${done.length ? ' on' : ''}`, 'aria-pressed': String(Boolean(done.length)) }, label);
    cell.onclick = async () => {
      if (busy || !adulteLa()) return;
      if (done.length && !garde.confirme({ montrer: () => { cell.textContent = 'Supprimer ?'; }, cacher: () => { cell.textContent = label; } })) return;
      busy = true;
      try {
        if (done.length) await removeTrial(done[done.length - 1]); // Lot AL (A16-17) : le niveau suit l'annulation
        else await recordTrial('G.3', 'plus', { item: item.id, meta: { place } });
        await draw();
      } catch { cell.textContent = label; total.before(nonNote()); }
      busy = false;
    };
    return cell;
  };
  const draw = async () => {
    const trials = (await db.getTrialsOf('G.3')).sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const done = new Set(trials.map((t) => t.item)).size;
    total.textContent = `${done}/15 images dénommées hors séance (but : 8, à la maison et en classe).`; // 11.07 (réponse 47)
    list.replaceChildren(...TACT_ITEMS.map((item) => h('div', { class: 'g3-row' },
      renderVisual({ emoji: item.emoji, fr: item.fr }), h('span', {}, item.fr),
      ...[['home', '🏠 Maison'], ['school', '🏫 Classe']].map(([place, label]) => mark(item, place, label,
        trials.filter((t) => t.item === item.id && t.meta && t.meta.place === place))))));
  };
  draw().catch(() => { total.textContent = ''; list.replaceChildren(nonNote()); });
  return h('div', { class: 'stack' },
    h('p', { class: 'ask enfant-seul' }, tx('adultLocked', ctx.lang)),
    h('div', { class: 'stack rating-adult' },
      h('p', { class: 'note' }, 'Touchez quand l’enfant nomme spontanément l’objet à la maison ou en classe.'), total, list));
}

// H.1 : questions personnelles, indice visuel estompé progressivement.
// Lot AL (A14-44) : en français, la question ne suppose pas une sœur. En darija et en arabe, la phrase garde son son enregistré.
const askOf = (q) => (q.id === 'soeur' && !inArabic() ? 'Comment s’appelle ton frère ou ta sœur ?' : q.ask);
function h1(ctx) {
  let index = 0;
  let level = 'full';
  const stage = h('div', { class: 'stack' });
  const draw = () => {
    const q = PERSONAL_QUESTIONS[index];
    const answer = String(profile[q.field] || '');
    // « 5… » donnait toute la réponse : pour l'âge, l'indice est seulement « … ans ».
    const part = q.field === 'age' ? pickContent('… ans', '… سنوات') : `${[...answer].slice(0, 1).join('')}…`;
    let hint = null;
    if (!answer) hint = h('p', { class: 'note rating-adult' }, 'Remplissez le profil (📊 Progrès ➜ 👧 Profil, en mode parent) pour cette réponse.');
    else if (level === 'full') hint = bigCard(q.emoji, answer, '', q.vkey || `question:${q.id}`);
    else if (level === 'partial') hint = bigCard(q.emoji, part, '', q.vkey || `question:${q.id}`);
    stage.replaceChildren(h('p', { class: 'ask' }, askOf(q), btn('🔊', () => speak(askOf(q)), 'ghost tiny')), hint,
      ratingPanel('H.1', { item: q.id, meta: { hint: level }, onRated: siAffiche(stage, next) }), boutonEncore(ctx, next));
  };
  const next = () => { index = (index + 1) % PERSONAL_QUESTIONS.length; draw(); direBientot(askOf(PERSONAL_QUESTIONS[index]), {}, 500); };
  const levels = h('select', { onchange: (e) => { level = e.target.value; draw(); } },
    h('option', { value: 'full' }, 'Indice complet'), h('option', { value: 'partial' }, 'Indice partiel'), h('option', { value: 'none' }, 'Sans indice'));
  draw();
  direBientot(askOf(PERSONAL_QUESTIONS[index]), {}, 500); // A14-09 : la première question aussi est dite
  return h('div', { class: 'stack' }, h('div', { class: 'row center rating-adult' }, h('span', {}, 'Estompage :'), levels), stage);
}

// H.2 / H.3 : aucune lecture demandée. Une grande image, la voix dit le début, puis :
//  - 🎙️ mode vocal : l'enfant dit le mot (jauge du micro), l'image du mot apparaît ;
//  - 🖼️ mode choix visuel (aide) : grandes images, noté « avec aide » car l'image aide ; « non réussi » après une erreur (11.07, réponse 42).
export const answerKey = (item) => cleDuMot(item.end); // Lot AL (A11-23) : une clé par mot, en lettres arabes aussi

// Lot AL (A14-36) : les mauvaises réponses n'ont ni l'image ni le mot de la bonne, et ne se répètent pas entre elles.
export function autresImages(items, current, count) {
  const seen = new Set([current.emoji, arabicText(current.end)]);
  return shuffle(items).filter((i) => {
    const word = arabicText(i.end);
    if (i === current || seen.has(i.emoji) || seen.has(word)) return false;
    seen.add(i.emoji).add(word);
    return true;
  }).slice(0, count);
}

// Lot AL (A16-13) : le but de H.2 est 5 comptines, à 4 réussites sur 5. Tirées parmi 25, il fallait des centaines d'essais. L'enfant reste sur
// les 5 premières pas encore sues ; une nouvelle entre quand une autre est sue.
const H2_GROUPE = 5;
const sue = (essais) => { const cinq = essais.slice(-5); return cinq.length === 5 && cinq.filter((t) => t.result === 'plus').length >= 4; };
export async function comptinesATravailler(items) {
  try {
    const essais = (await db.getTrialsOf('H.2')).sort((a, b) => a.ts - b.ts);
    const reste = items.filter((i) => !sue(essais.filter((t) => t.item === i.id)));
    return (reste.length > 1 ? reste : items).slice(0, H2_GROUPE);
  } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_essais_h2_illisibles', { module: 'modules/ex-verbal.js', sev: 'warn' }); return items.slice(0, H2_GROUPE); }
}

// aTravailler (facultatif) : rend le petit groupe du moment, relu à chaque question.
function completion(goalId, toutes, aTravailler = null) {
  return (ctx) => {
    // R3-05 : un mot masqué par la famille n'est ni demandé ni proposé ; proposé, il était effacé et il ne restait qu'une image.
    const permises = toutes.filter((i) => !isConceptHidden({ fr: i.end }));
    const items = permises.length >= 4 ? permises : toutes;
    let groupe = aTravailler ? items.slice(0, H2_GROUPE) : items;
    const relire = async () => { if (aTravailler) groupe = await aTravailler(items); };
    let current = items[0];
    let mode = 'vocal';
    // Lot AL (A14-33, A14-34, A21-04, A21-15) : une écoute appartient à sa question. Question suivante, autre onglet ou
    // écran quitté : le micro se ferme, la minuterie est annulée et la réponse n'est ni dite ni notée.
    const micro = creerMicro();
    let limit = 0;
    let turn = 0;
    let annulerDebut = () => {}; // la première question peut être remplacée avant d'être dite (H.2)
    const cut = () => { turn += 1; clearTimeout(limit); annulerDebut(); micro.fermer(); };
    ctx.onCleanup(cut);
    const stage = h('div', { class: 'stack' });
    const reveal = (box) => { playClap(); speak(current.end); box.replaceChildren(bigCard(current.emoji, current.end, 'reveal-card', answerKey(current))); };
    const next = () => { current = pick(groupe.filter((i) => i !== current)); draw(); void relire(); };
    const finishTurn = async (srPromise, answer, gauge, rating, here) => {
      const [result, sr] = await Promise.all([micro.arreter(), srPromise]);
      if (!here()) return;
      gauge.firstChild.style.width = '0%';
      if (!(sr.match || result?.voiced)) return;
      reveal(answer);
      if (!sr.match) return;
      // Lot AL (A14-35) : le mot reconnu est noté une seule fois ; les boutons de note laissent la place à la suite.
      const panel = [...rating.children];
      rating.replaceChildren();
      try {
        await recordTrial(goalId, 'plus', { item: current.id, meta: { target: current.id, autoSpeech: sr.transcript } });
        if (here()) rating.replaceChildren(h('p', { class: 'note' }, 'Noté ✅'), autoNext(siAffiche(stage, next), { delay: 2500 }));
      } catch { rating.replaceChildren(nonNote(), ...panel); }
    };
    const voiceTurn = async (answer, gauge, info, rating) => {
      if (!canRecord()) { info.textContent = 'Micro non disponible. Autorisez le micro dans les réglages du téléphone.'; return; } // A14-45
      if (micro.occupe) return;
      const mine = turn;
      const here = () => mine === turn;
      try {
        if (!await micro.ecouter({ onLevel: (l) => { gauge.firstChild.style.width = `${Math.round(l * 100)}%`; } })) return;
      } catch {
        if (here()) window.alert('Le micro est refusé. Autorisez-le dans les réglages du téléphone.');
        return;
      }
      const srPromise = canRecognizeSpeech() ? recognizeSpeech({ expected: current.end, lang: 'fr', timeoutMs: 3800 }) : Promise.resolve({ match: false });
      limit = setTimeout(() => finishTurn(srPromise, answer, gauge, rating, here), 4000);
    };
    function draw() {
      cut();
      const answer = h('div', { class: 'answer-slot' }, h('span', { class: 'mystery' }, '❓'));
      const gauge = h('div', { class: 'gauge' }, h('span'));
      const body = h('div', { class: 'stack' });
      if (mode === 'vocal') {
        const info = h('p', { class: 'note', role: 'status' });
        const rating = h('div', {}, ratingPanel(goalId, { item: () => current.id, meta: () => ({ target: current.id, mode: 'expressif' }), labels: { plus: 'Mot dit sans aide ✅' }, onRated: siAffiche(stage, next) }));
        const mic = btn('🎙️ À toi !', () => voiceTurn(answer, gauge, info, rating), 'primary');
        body.append(h('div', { class: 'row center' }, mic, btn('✨ Montrer l’image', () => reveal(answer), 'ghost')), gauge, info,
          canRecognizeSpeech() ? h('p', { class: 'note rating-adult' }, SPEECH_CLOUD_NOTE) : null, rating, boutonEncore(ctx, next));
      } else {
        // Lot Q (L Q-21) : le nombre d'images du mode choix suit le niveau (2 à 8), relu à chaque essai.
        const p = levelParams(levelOf(goalId).currentLevel);
        const othersCount = Math.max(1, Math.min(items.length - 1, p.choices - 1));
        const others = autresImages(items, current, othersCount).map((i) => ({ emoji: i.emoji, vkey: answerKey(i), targetId: i.id, fr: i.end, correct: false }));
        body.append(choiceBoard({ gameId: goalId, targetId: current.id, choices: [{ emoji: current.emoji, vkey: answerKey(current), targetId: current.id, fr: current.end, correct: true }, ...others], cols: 3, praise: current.end, onAnswer: (first, choix, resultat) => {
          playClap();
          answer.replaceChildren(bigCard(current.emoji, current.end, 'reveal-card', answerKey(current)));
          // 11.07 (réponse 42) : une erreur au premier essai = « non réussi », comme dans les autres jeux. Sans erreur, l'image aide : « avec aide ».
          const erreur = resultat?.erred === true;
          recordTrial(goalId, erreur ? 'minus' : 'prompt', { item: current.id, prompt: erreur ? null : 'visuel',
            meta: erreur ? { choix: 'visuel', first, erred: true, status: 'apres_erreur', score: 0 } : { aide: 'choix-visuel', first } }).catch(() => { body.append(nonNote()); });
          body.append(autoNext(siAffiche(stage, next), { delay: 2500 }));
        } }));
      }
      const say = () => speak(current.start);
      stage.replaceChildren(
        h('div', { class: 'scene' }, bigCard(current.scene, current.sceneLabel || '', 'scene-card', `scene:${current.id}`), h('span', { class: 'scene-plus fleche-sens' }, '➜'), answer),
        h('div', { class: 'row center' }, btn('🔊 Écouter', say, 'primary')),
        body,
        h('details', { class: 'rating-adult' }, h('summary', {}, 'Texte pour l’adulte'), h('p', { class: 'adult-text' }, `${arabicText(current.start)} ${arabicText(current.end)}`)));
      annulerDebut = direBientot(current.start, {}, 400);
    }
    const tabs = h('div', { class: 'seg' });
    const drawTabs = () => tabs.replaceChildren(...[['vocal', '🎙️ Je dis le mot'], ['choix', '🖼️ Je choisis l’image']].map(([id, label]) =>
      h('button', { type: 'button', class: id === mode ? 'active' : '', onclick: () => { mode = id; drawTabs(); draw(); } }, label)));
    drawTabs();
    draw();
    // Rien n'a encore été touché et la première est déjà sue : on commence par une comptine à apprendre.
    void relire().then(() => { if (turn === 1 && !groupe.includes(current)) { [current] = groupe; draw(); } });
    return h('div', { class: 'stack' }, tabs, stage);
  };
}

export const EXERCISES = {
  'F.1': f1, 'F.2': f2, 'F.3': f3, 'G.1': g1, 'G.2': g2, 'G.3': g3,
  'H.1': h1, 'H.2': (ctx) => completion('H.2', pickContent(RHYMES, RHYMES_AR), comptinesATravailler)(ctx), 'H.3': completion('H.3', ASSOCIATIONS),
};
