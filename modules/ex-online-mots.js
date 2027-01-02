// ex-online-mots.js — Jeux de mots du mode connecté : dénommer les images (G.1), reconstituer un mot (T.2), l'épeler (T.3).
// Lot AL (A12) : sorti de ex-online.js, qui touchait le plafond de 800 lignes.
// Dépendances : jeux-outils.js, ex-academic.js, ex-verbal.js, util.js, speech.js, aba.js, widgets.js, timer.js, levels.js…
// API exportée : MOTS_EXERCISES.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a12.mjs et e2e généraux.
import { h, btn, wordDir } from './util.js';
import { COUPE } from '../speech.js';
import { ratingPanel, childName, profile } from './aba.js';
import { praise, bigCard } from './widgets.js';
import { hourglass } from './timer.js';
import { copyCanvas } from './ex-writing.js';
import { siAffiche, boutonEncore, lettersOf, direLettre, direMot } from './ex-academic.js';
import { g1Phrase } from './ex-verbal.js';
import { nextTrialRandom, rPick, rSample, rShuffle, rInt } from './levels.js';
import { CATALOG } from './catalog.js';
import { conceptVisual, prefetch } from './online-bank.js';
import { VERBS } from './content.js';
import * as AR from './contenu-arabe.js'; // Lot AE
import { P as params, pool, motsArabes, visibles, memoryModel, engineTarget } from './jeux-outils.js';
import { tourDuGroupe } from './choice-trial.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

// ---------- G.1 : 15 images à dénommer, sans question (critère 12/15 du PEI) (L Q-17) ----------
// 11.07 (réponse 37) : les 15 mêmes images reviennent à chaque tour jusqu'à être apprises (15 et non 12 : l'objectif est « 12 sur 15 »).
// Deux images apprises, à revoir ce jour-là, passent d'abord ; elles sont notées à part.
const G1_ROUND = 15;
// Lot AL (A12-30) : la petite phrase parle d'un animal (« le chien mange »), jamais d'un objet (« la chaise mange »).
const ANIMAUX = ['ferme', 'sauvages'];
const VERBES_ANIMAUX = VERBS.filter((v) => ['court', 'mange', 'boit', 'dort', 'saute', 'joue', 'nage'].includes(v.id));
const imageDuVerbe = (v) => bigCard(v.emoji, '', '', `verb:${v.id}`); // l'image de l'action, comme hors ligne
function g1(ctx) {
  const stage = h('div', { class: 'stack' });
  const progress = h('p', { class: 'note' });
  let index = 0;
  let tour = null; // { etape, serie: [{ item, genre }] }
  // Attendu pour l'adulte selon l'étape : mot, verbe, catégorie ou petite phrase.
  const expectedFor = (stageN, item, verb) => {
    if (stageN <= 3) return { label: 'Mot attendu (pour l’adulte)', text: item.fr };
    if (stageN === 4) return { label: 'Verbe attendu (pour l’adulte)', text: item.fr };
    if (stageN === 5) return { label: 'Catégorie attendue (pour l’adulte)', text: item.catLabel || item.cat || item.fr };
    return { label: 'Phrase attendue (pour l’adulte)', text: g1Phrase(item, verb) };
  };
  const imagesDe = (stageN) => {
    if (stageN <= 2) return pool('G.1', (c) => c.cat !== 'formes'); // mots fréquents du niveau
    if (stageN === 4) return VERBS.map((v) => ({ id: `verb:${v.id}`, fr: AR.verbForAdult(v), emoji: v.emoji, verb: v })); // actions
    if (stageN === 3) return visibles(CATALOG.filter((c) => c.emoji)); // tout le catalogue, sans les mots masqués (A12-10)
    return visibles(CATALOG.filter((c) => c.emoji && !c.fr.includes(' ') && (stageN === 5 ? c.cat !== 'formes' : ANIMAUX.includes(c.cat)))); // catégorie, phrase
  };
  const newRound = () => { index = 0; tour = null; draw(); };
  const draw = () => {
    const p = params('G.1');
    const rand = nextTrialRandom('G.1');
    if (!tour || tour.etape !== p.stage) { // nouvelle étape au milieu d'un tour : d'autres images, donc un nouveau tour
      const images = imagesDe(p.stage);
      const serie = tourDuGroupe('G.1', images.map((c) => c.id), { taille: G1_ROUND, revisions: 2, rand });
      tour = { etape: p.stage, serie: rShuffle(rand, serie).sort((a, b) => (a.kind === 'review' ? 0 : 1) - (b.kind === 'review' ? 0 : 1)).map((x) => ({ genre: x.kind, item: images.find((c) => c.id === x.id) })) };
      index = 0;
    }
    if (index >= tour.serie.length) { progress.textContent = ''; stage.replaceChildren(praise('Toutes les images sont passées !'), btn('🔀 Recommencer', newRound, 'primary')); return; }
    const { item, genre } = tour.serie[index];
    const verb = p.stage >= 6 ? rPick(rand, VERBES_ANIMAUX) : null;
    if (!item.verb) prefetch([item]);
    const glass = hourglass(5);
    const expected = expectedFor(p.stage, item, verb);
    const suivante = () => { index += 1; draw(); };
    progress.textContent = `Image ${index + 1}/${tour.serie.length}`;
    const image = item.verb ? imageDuVerbe(item.verb) : h('div', { class: 'big-card' }, conceptVisual(item, { style: 'best' }));
    // Lot AL (A10-22) : l'image est là tout de suite, à chaque fois (avant, elle restait cachée 2, 4 ou 5 s). Aucun chrono bloquant.
    stage.replaceChildren(verb ? h('div', { class: 'row center' }, image, imageDuVerbe(verb)) : image, glass.element,
      h('details', { class: 'rating-adult' }, h('summary', {}, expected.label), h('p', { class: 'adult-text' }, expected.text)),
      ratingPanel('G.1', { item: item.id, meta: genre === 'review' ? { kind: 'review' } : {}, labels: { plus: '✅ Dénommé spontanément', prompt: '👉 Après aide', minus: '🌱 Pas de mot' }, onRated: siAffiche(stage, suivante) }),
      boutonEncore(ctx, suivante));
    glass.run();
  };
  newRound();
  return h('div', { class: 'stack' }, h('p', { class: 'note rating-adult' }, 'Ne posez pas de question : attendez que l’enfant nomme l’image.'), progress, stage);
}

// ---------- T.2 / T.3 : mots illustrés de plus en plus longs (PAPA, MAMA et le prénom d'abord) (L Q-02, Q-20) ----------
// Lot AL (A12-09) : « NFC » recolle la hamza ou la madda sur sa lettre ; sinon « أ » donnait deux cases, dont une vide.
const plain = (word) => word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().normalize('NFC');
function wordFor(goalId, rand) {
  const p = params(goalId);
  if (p.level <= 25) {
    return rPick(rand, [{ fr: AR.pickContent('papa', 'بابا'), emoji: '👨' }, { fr: AR.pickContent('mama', 'ماما'), emoji: '👩' },
      ...(lettersOf(profile.name).length ? [{ fr: childName(), dit: profile.name, emoji: '🧒' }] : [])]); // sans prénom dans le profil, on n'épelle pas « mon enfant »
  }
  const maxLen = p.level <= 150 ? 4 : (p.level <= 500 ? 6 : 10);
  // 11.07 (réponse 37) : le moteur choisit le mot (item enregistré = le mot écrit) dans un petit groupe ; avant, un mot au hasard à chaque fois.
  const mots = AR.inArabic() ? motsArabes(goalId, 3, maxLen).map((c) => ({ ...c, mot: c.fr, fr: AR.arabicOneWord(c, 3, maxLen) || c.fr }))
    : pool(goalId, (c) => /^[a-zà-ÿœ]+$/i.test(c.fr) && plain(c.fr).length <= maxLen && plain(c.fr).length >= 3);
  const vise = engineTarget(goalId, mots.map((c) => c.fr), rand, () => rPick(rand, mots).fr);
  return { ...(mots.find((c) => c.fr === vise.id) || rPick(rand, mots)), genre: vise.kind };
}
// Lettres pièges (L Q-20) : 1 ou 2 à l'étape 3, 2 à l'étape 4, 3 aux étapes 5 et 6.
function trapLetterCount(stage, rand) {
  if (stage <= 2) return 0;
  if (stage === 3) return rInt(rand, 1, 2);
  if (stage === 4) return 2;
  return 3;
}
// L'alphabet est celui du mot : un prénom écrit en lettres latines n'a pas de pièges arabes.
const trapsFor = (word, stage, rand) => {
  const n = trapLetterCount(stage, rand);
  if (!n) return [];
  return rSample(rand, (wordDir(word) === 'rtl' ? AR.TRAP_LETTERS_AR : ALPHABET).filter((l) => !word.includes(l)), n);
};

// Ce que T.2 et T.3 ont en commun : le mot, son image, le modèle écrit et la note de l'adulte.
// jeu(essai) → les éléments du jeu ; essai.reussi(dernierSon) = mot fini : on dit le mot, et l'enfant peut recommencer seul.
function motIllustre(goalId, label, jeu) {
  return (ctx) => {
    const stage = h('div', { class: 'stack' });
    let memory = null;
    const clearMemory = () => { if (memory) { memory.cleanup(); memory = null; } };
    ctx?.onCleanup?.(clearMemory);
    const draw = () => {
      clearMemory();
      const stageN = params(goalId).stage;
      const rand = nextTrialRandom(goalId);
      const concept = wordFor(goalId, rand);
      const word = plain(concept.fr);
      let replayed = false;
      const fini = h('div');
      const essai = {
        stageN, rand, word, letters: lettersOf(word), traps: trapsFor(word, stageN, rand),
        reussi: async (son) => {
          fini.replaceChildren(boutonEncore(ctx, draw));
          const dit = await son;
          if (dit !== COUPE && fini.isConnected) direMot({ word: concept.fr, dit: concept.dit });
        },
      };
      // Modèle écrit : visible aux étapes 1 à 3, caché à l'étape 4 avec « 👀 Revoir », absent à l'étape 5 et plus.
      let modelEl = null;
      if (stageN <= 4) {
        const block = memoryModel(stageN, h('div', { class: 'model-word', translate: 'no' }, word), () => { replayed = true; });
        modelEl = block.element;
        memory = block.memory;
      }
      stage.replaceChildren(...[
        h('div', { class: 'big-card' }, concept.id ? conceptVisual(concept, { style: 'best' }) : h('span', { class: 'emoji' }, concept.emoji)),
        modelEl, ...jeu(essai), fini,
        ratingPanel(goalId, { item: concept.dit ? 'prenom' : concept.fr, meta: concept.genre && concept.genre !== 'target' ? { kind: concept.genre } : {}, labels: { plus: label }, onRated: siAffiche(stage, draw), autoHelp: () => replayed }),
      ].filter(Boolean));
    };
    draw();
    return stage;
  };
}
const secouer = (el) => { el.classList.add('wiggle-soft'); setTimeout(() => el.classList.remove('wiggle-soft'), 400); };

const t2 = motIllustre('T.2', 'Mot reconstitué ✅', ({ stageN, rand, word, letters, traps, reussi }) => {
  let filled = 0;
  const slots = letters.map(() => h('span', { class: 'slot' }, ''));
  // Lot AL (A14-06) : les cases suivent les lettres du mot ; « Lina Rose » garde un simple écart entre les deux noms.
  let place = 0;
  const cases = [...word].filter((c) => !/\p{M}/u.test(c)).map((c) => (/\p{L}/u.test(c) ? slots[place++] : h('span', { 'aria-hidden': 'true', style: { width: '18px' } })));
  // Les lettres pièges portent la classe « trap » (comme la version hors ligne), sans style rouge.
  const tiles = rShuffle(rand, [...letters.map((letter) => ({ letter, trap: false })), ...traps.map((letter) => ({ letter, trap: true }))]).map(({ letter, trap }) => {
    const tile = h('button', { type: 'button', class: `magnet${trap ? ' trap' : ''}` }, letter);
    tile.onclick = () => {
      if (letter !== letters[filled]) { secouer(tile); return; }
      slots[filled].textContent = letter; slots[filled].classList.add('on');
      tile.style.visibility = 'hidden';
      filled += 1;
      const nom = direLettre(letter); // Lot AJ : le nom en entier, puis le mot
      if (filled === letters.length) reussi(nom);
    };
    return tile;
  });
  return [h('div', { class: 'slots', dir: wordDir(word) }, cases), h('div', { class: 'magnet-row', dir: wordDir(word) }, tiles),
    stageN <= 3 ? h('details', {}, h('summary', {}, 'Copie sous le modèle'), copyCanvas(word)) : null];
});

const t3 = motIllustre('T.3', 'Épelé correctement ✅', ({ stageN, rand, word, letters, traps, reussi }) => {
  let index = 0;
  const entries = [...letters.map((letter) => ({ letter, trap: false })), ...traps.map((letter) => ({ letter, trap: true }))];
  // Étape 3 et plus : les lettres sont mélangées avec les pièges ; les pièges ne font pas avancer.
  const row = h('div', { class: 'spell-row', dir: wordDir(word) }, (stageN >= 3 ? rShuffle(rand, entries) : entries).map(({ letter, trap }) => h('button', { type: 'button', class: `letter-card small${trap ? ' trap' : ''}`, onclick: (e) => {
    const card = e.currentTarget; // gardé : le navigateur l'efface dès la fin du toucher
    if (trap) { secouer(card); return; }
    // Lot AL (A14-01) : on compare la lettre, pas la carte : les deux « P » de PAPA sont justes.
    if (letter !== letters[index] || card.classList.contains('lit')) return;
    index += 1;
    card.classList.add('lit');
    const nom = direLettre(letter);
    if (index === letters.length) reussi(nom);
  } }, letter)));
  return [h('p', { class: 'note rating-adult' }, 'L’enfant pointe chaque lettre en la disant.'), row];
});

export const MOTS_EXERCISES = { 'G.1': g1, 'T.2': t2, 'T.3': t3 };
