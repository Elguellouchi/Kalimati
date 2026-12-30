// ex-next-ecole.js — Prochains niveaux, sections Q à T : lettres, lecture, calcul et écriture (sorti de ex-next.js, Lot AL A12).
// Dépendances : jeux-outils.js (moules communs), ex-academic.js, ex-writing.js, levels.js, catalog.js, contenu-arabe.js…
// API exportée : ECOLE_EXERCISES, shapeOptions, s5Options.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a12.mjs et e2e généraux.
import { h } from './util.js';
import { speak, aSaVoix } from '../speech.js';
import { playClap } from '../media.js';
import { profile } from './aba.js';
import { nearDigits } from './ex-academic.js';
import { workshop, SHAPES, LOWER_LETTERS } from './ex-writing.js';
import { rPick, rSample, rShuffle, rInt } from './levels.js';
import { CATALOG, slug } from './catalog.js';
import { SYLLABLES, SENTENCES } from './contenu-niveaux.js';
import { exTx } from './ex-i18n.js';
import { getActiveLang } from './section-i18n.js';
import { arabicText } from './ecran-arabe.js';
import * as AR from './contenu-arabe.js'; import { nomLettre } from './lettres-arabe.js'; // Lots AE, AJ
import { pool, motsArabes, visibles, choicesWant, pickSet, pic, choiceGame, coachGame } from './jeux-outils.js';

// ---------- Q, R, S, T : académique ----------
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const q4 = choiceGame('Q.4', (rand, p, pick) => {
  const ar = AR.inArabic(); const low = (l) => (ar ? AR.startForm(l) : l.toLowerCase()); const ou = getActiveLang() === 'dr' ? 'فين' : 'أين'; // Lot AJ : question en darija, lettre dite par son nom
  const letters = ar ? AR.LETTER_FORMS_AR.slice(0, p.level <= 150 ? 8 : 16) : (p.level <= 150 ? 'AEIOUMLPST'.split('') : ABC);
  // L S-06 : le moteur choisit la lettre-cible.
  const { target: letter, set } = pickSet(pick, rand, letters, (l) => l, Math.min(letters.length, choicesWant('Q.4')));
  return { ask: ar ? `${ou} حرف ${letter} في أول الكلمة؟` : `Trouve la petite lettre de ${letter}`, dit: ar ? `${ou} ${nomLettre(letter)} في أول الكلمة؟` : null, item: letter, word: nomLettre(letter), wrap: 'letters', top: h('div', { class: 'letter-card' }, letter), choices: set.map((l) => ({ correct: l === letter, emoji: low(l), word: l })) };
});
const q5 = choiceGame('Q.5', (rand, p, pick) => {
  const syllables = AR.pickContent(SYLLABLES, AR.SYLLABLES_AR);
  const list = p.level <= 300 ? syllables.slice(0, 7) : syllables;
  // L S-06 : le moteur choisit la syllabe-cible.
  const { target: syl, set } = pickSet(pick, rand, list, (x) => x, Math.min(list.length, choicesWant('Q.5')));
  return { ask: `Montre « ${syl.toLowerCase()} »`, lu: syl, item: syl, word: syl, wrap: 'words', choices: set.map((s) => ({ correct: s === syl, emoji: s })) };
});
const q6 = choiceGame('Q.6', (rand, p, pick) => {
  const maxLen = p.level <= 150 ? 4 : 7;
  // L S-06 : le moteur choisit le mot-cible (image attendue).
  const poolQ6 = AR.inArabic() ? motsArabes('Q.6', 2, maxLen) : pool('Q.6', (c) => /^[a-zà-ÿœ]+$/i.test(c.fr) && c.fr.length <= maxLen);
  const { target, set } = pickSet(pick, rand, poolQ6, (c) => c.id, choicesWant('Q.6'));
  return { item: target.id, word: target.fr, top: h('div', { class: 'model-word', translate: 'no' }, AR.inArabic() ? arabicText(target.fr) : target.fr.toUpperCase()), ask: 'Quelle image va avec ce mot ?', choices: set.map((c) => ({ correct: c === target, render: () => pic(c) })) };
});
const q7 = choiceGame('Q.7', (rand, p, pick) => {
  // L S-06 : le moteur choisit la phrase-cible (item enregistré = texte de la phrase).
  const phrases = AR.pickContent(SENTENCES, AR.SENTENCES_AR);
  const { target: first, set } = pickSet(pick, rand, phrases, (x) => x[0], Math.min(phrases.length, choicesWant('Q.7')));
  return { item: first[0], word: first[0], top: h('div', { class: 'model-word small', translate: 'no' }, first[0].toUpperCase()), ask: 'Lis la phrase et montre l’image', choices: set.map(([text, a, b]) => ({ correct: text === first[0], render: () => h('span', { class: 'pronoun-tile' }, a, h('small', {}, b)) })) };
});
const items = (n, emoji) => h('div', { class: 'object-group' }, Array.from({ length: n }, () => h('span', {}, emoji)));
const thingFor = (goalId, rand) => rPick(rand, pool(goalId, (c) => ['fruits', 'jouets', 'ferme', 'legumes'].includes(c.cat))).emoji;
const r4 = coachGame('R.4', (rand, p) => {
  const n = rInt(rand, 6, Math.min(20, Math.max(8, p.maxCount)));
  const emoji = thingFor('R.4', rand);
  let counted = 0;
  const mat = h('div', { class: 'count-mat' }, Array.from({ length: n }, () => {
    const el = h('button', { type: 'button', class: 'count-token' }, emoji);
    el.onclick = () => { if (el.classList.contains('counted')) return; counted += 1; el.classList.add('counted'); el.append(h('span', { class: 'count-badge' }, String(counted))); speak(String(counted), { garder: true }); }; // Lot AL (A03-18) : un enfant rapide entend tous les nombres
    return el;
  }));
  return { item: String(n), ask: 'Compte en touchant chaque objet', body: [mat], expected: String(n), labels: { plus: 'Compté juste ✅' } };
});
const r5 = choiceGame('R.5', (rand, p, pick) => {
  // R.5 : comparaison de 2 groupes seulement (2 images), le niveau règle le mode et la taille des groupes.
  const max = Math.min(10, Math.max(5, p.maxCount));
  // L S-06 : le moteur choisit le mode-cible (item enregistré).
  const mode = pickSet(pick, rand, p.level <= 150 ? ['plus', 'moins'] : ['plus', 'moins', 'autant'], (x) => x, 1).target;
  const emoji = thingFor('R.5', rand);
  const a = rInt(rand, 1, max);
  if (mode === 'autant') {
    const other = a === max ? a - 1 : a + 1;
    return { ask: 'Montre le groupe qui en a autant', item: 'autant', top: items(a, emoji), choices: [[a, true], [other, false]].map(([n, ok]) => ({ correct: ok, render: () => items(n, emoji) })) };
  }
  let b = rInt(rand, 1, max);
  while (b === a) b = rInt(rand, 1, max);
  const ok = (x, y) => (mode === 'plus' ? x > y : x < y);
  return { ask: `Où y en a-t-il le ${mode} ?`, item: mode, choices: [[a, ok(a, b)], [b, ok(b, a)]].map(([n, good]) => ({ correct: good, render: () => items(n, emoji) })) };
});
const mathGame = (goalId, minus) => choiceGame(goalId, (rand, p, pick) => {
  const max = Math.min(10, Math.max(4, p.maxCount));
  const emoji = thingFor(goalId, rand);
  // L S-06 : le moteur choisit le résultat-cible ; on tire une opération qui donne ce résultat.
  const minTotal = minus ? 1 : 3, maxTotal = minus ? max - 1 : max;
  const totals = []; for (let x = minTotal; x <= maxTotal; x += 1) totals.push(String(x));
  const fbTotal = String(rInt(rand, minTotal, Math.max(minTotal, maxTotal)));
  const pickedM = pick(totals, () => fbTotal);
  const total = totals.includes(pickedM.id) ? Number(pickedM.id) : Number(fbTotal);
  const ask = (x) => (minus ? `${x} moins ${x - total}, combien il en reste ?` : `${x} plus ${total - x}, combien en tout ?`);
  const tous = Array.from({ length: Math.max(1, minus ? max - total : total - 2) }, (_, i) => i + (minus ? total + 1 : 2)), dits = tous.filter((x) => aSaVoix(exTx(ask(x), getActiveLang()))); // Lot AK
  const a = rPick(rand, dits.length ? dits : tous), b = minus ? a - total : total - a;
  const top = minus
    ? h('div', { class: 'object-group' }, Array.from({ length: a }, (_, i) => h('span', { class: i >= a - b ? 'crossed' : '' }, emoji)))
    : h('div', { class: 'addition' }, items(a, emoji), h('span', { class: 'op' }, '+'), items(b, emoji));
  // R.6 / R.7 : 4 nombres proches au plus, donc 5 images au plus.
  // Lot AL (A14-04) : avec −2, −1, +1 et +2, la réponse était toujours le nombre du milieu. Son rang change maintenant.
  const others = nearDigits(total, Math.min(5, choicesWant(goalId)), rand);
  return { ask: ask(a), item: `${a}${minus ? '-' : '+'}${b}`, target: String(total), word: String(total), top, wrap: 'letters', choices: [total, ...others].map((x) => ({ correct: x === total, emoji: String(x) })) };
});
const r8 = choiceGame('R.8', (rand, p, pick) => {
  const max = Math.min(20, Math.max(10, p.maxCount));
  const missing = Number(pick(Array.from({ length: max - 3 }, (_, i) => String(i + 2)), () => String(rInt(rand, 2, max - 2))).id); // L S-06 : nombre manquant choisi par le moteur
  const hole = Math.max(1, Math.min(3, missing - 1)), start = missing - hole;
  const seq = [start, start + 1, start + 2, start + 3, start + 4];
  // R.8 : 4 nombres proches au plus, donc 5 images au plus.
  const others = rSample(rand, [-5, -4, -3, -2, 2, 3, 4, 5].map((d) => missing + d).filter((x) => x > 0 && x <= 20), Math.min(5, choicesWant('R.8')) - 1); // A14-04 : la réponse n'est pas toujours au milieu
  return { ask: 'Quel nombre manque ?', item: String(seq[hole]), word: String(seq[hole]), wrap: 'letters', top: h('div', { class: 'pattern-row number-line' }, seq.map((n, i) => h('span', { class: 'num' }, i === hole ? '❓' : String(n)))), choices: [seq[hole], ...others].map((x) => ({ correct: x === seq[hole], emoji: String(x) })) };
});
export const shapeOptions = (ids) => ids.map((id) => ({ id, label: SHAPES[id].label, spec: () => ({ strokes: SHAPES[id].strokes }) }));
const lowerOptions = Object.keys(LOWER_LETTERS).map((ch) => ({
  id: `min-${ch}`,
  label: `🔤 Lettre minuscule « ${ch} »`,
  spec: () => ({ word: ch, preserveCase: true }),
}));
const s4 = () => workshop({
  goalId: 'S.4',
  options: [
    ...shapeOptions(['zigzag', 'creneaux', 'boucles']),
    ...(AR.inArabic() ? AR.LETTER_FORMS_AR.map((l) => ({ id: `ar-${l}`, label: `🔤 ${l}`, spec: () => ({ word: l }) })) : [...lowerOptions, ...(profile.name ? [{ id: 'prenom-min', label: `✏️ ${profile.name.toLowerCase()} (minuscules)`, spec: () => ({ word: profile.name.toLowerCase(), preserveCase: true }) }] : [])]),
  ],
  plusFromLevel: 2,
});
// Lot AL (A12-05) : chaque mot a son propre nom d'exercice. En arabe, il était vide et le même pour tous : l'enfant traçait
// toujours le premier mot. A12-31 : le prénom de l'enfant ou de sa sœur n'est pas écrit dans les résultats, seulement son rôle.
export function s5Options() {
  const arabe = AR.inArabic();
  const mots = [
    ['prenom', profile.name || (arabe ? 'طفلي' : '')], ['soeur', arabe ? '' : profile.sister],
    ['papa', arabe ? 'بابا' : 'Papa'], ['maman', arabe ? 'ماما' : 'Maman'],
    ...(arabe ? AR.ECHO_WORDS_AR.slice(2).map((w) => [w.id, w.fr]) : visibles(CATALOG).filter((c) => /^[a-z]{4,6}$/.test(c.fr)).slice(0, 20).map((c) => [slug(c.fr), c.fr])),
  ].filter(([, w]) => w); // sans prénom écrit au profil, « MON ENFANT » n'est pas un mot à copier
  return [
    ...mots.map(([id, w]) => ({ id: `maj-${id}`, label: arabe ? w : `${w.toUpperCase()} (MAJ)`, spec: () => ({ word: w.toUpperCase() }) })),
    ...(arabe ? [] : mots.slice(0, 12)).map(([id, w]) => ({ id: `min-${id}`, label: `${w.toLowerCase()} (min)`, spec: () => ({ word: w.toLowerCase(), preserveCase: true }) })),
  ];
}
const s5 = () => workshop({ goalId: 'S.5', options: s5Options(), plusFromLevel: 2 });
const t4 = coachGame('T.4', (rand, p, tour) => {
  const maxLen = p.level <= 150 ? 4 : 6;
  const ar = AR.inArabic();
  const c = tour.viser(ar ? motsArabes('T.4', 3, maxLen) : pool('T.4', (x) => /^[a-z]+$/.test(x.fr) && x.fr.length >= 3 && x.fr.length <= maxLen), (x) => x.id);
  const word = ar ? arabicText(c.fr) : c.fr.toUpperCase();
  let filled = 0;
  const slots = [...word].map(() => h('span', { class: 'slot' }, ''));
  const tiles = rShuffle(rand, [...word]).map((letter) => {
    const t = h('button', { type: 'button', class: 'magnet' }, letter);
    t.onclick = () => {
      if (letter !== word[filled]) { t.classList.add('wiggle-soft'); setTimeout(() => t.classList.remove('wiggle-soft'), 400); return; }
      slots[filled].textContent = letter; slots[filled].classList.add('on'); t.style.visibility = 'hidden'; filled += 1;
      if (filled === word.length) { playClap(); speak(c.fr); }
    };
    return t;
  });
  return { item: c.id, ask: `Écris le mot : ${c.fr}`, montre: ar ? `Écris le mot : ${word}` : null, lu: word, body: [h('div', { class: 'big-card' }, pic(c, 'best')), h('div', { class: 'slots' }, slots), h('div', { class: 'magnet-row' }, tiles)], labels: { plus: 'Mot reconstitué sans aide ✅' } };
});

export const ECOLE_EXERCISES = {
  'Q.4': q4, 'Q.5': q5, 'Q.6': q6, 'Q.7': q7, 'R.4': r4, 'R.5': r5, 'R.6': mathGame('R.6', false), 'R.7': mathGame('R.7', true), 'R.8': r8,
  'S.4': s4, 'S.5': s5, 'T.4': t4,
};
