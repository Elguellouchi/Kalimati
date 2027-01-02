// ex-academic.js — Sections Q, R, T : lettres, sons, syllabes aimantées, dénombrement, chiffres, prénom et épellation.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Lot Q (v10.87) : chaque essai lit l'étape du niveau (levelParams) et adapte la difficulté.
// Dépendances : util.js, speech.js, aba.js, widgets.js, drag.js, ex-visual.js, ex-writing.js, content.js, levels.js, lot-q.js.
// API exportée : EXERCISES, q1Onglets, boutonEncore, siAffiche, lettresPieges, nameDistractors, numberChoices, nearDigits, lettersOf, direLettre, direMot.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a14.mjs et les e2e généraux.
// Sections Q, R, T : lettres, sons, syllabes aimantées, dénombrement, chiffres, prénom et épellation.
import { h, btn, sleep, wordDir } from './util.js';
import { speak, direBientot, COUPE } from '../speech.js';
import { nomLettre } from './lettres-arabe.js'; // Lot AJ
import { ratingPanel, childName, profile } from './aba.js';
import { rateFromOutcome } from './auto-rating.js';
import { choiceBoard, praise, ongletsEcranEtAdulte, autoNext } from './widgets.js';
import { draggable, hitTest } from './drag.js';
import { trialLoop } from './ex-visual.js';
import { copyCanvas } from './ex-writing.js';
import { LETTERS as LETTERS_FR, SOUNDS as SOUNDS_FR, CONSONANTS as CONSONANTS_FR, VOWELS as VOWELS_FR } from './content.js';
import { pickContent, inArabic, LETTERS_AR, SOUNDS_AR, CONSONANTS_AR, VOWELS_AR, FICTIONAL_NAMES_AR, TRAP_LETTERS_AR } from './contenu-arabe.js'; // Lot AE
import { tx, getActiveLang } from './section-i18n.js';
import { hasTxTranslation } from './section-i18n.js'; // ligne à part : tools/test-design-d.mjs lit la précédente mot à mot
import { isAmazighLang } from './languages.js';
import { arabicText } from './ecran-arabe.js';
import { consigneDuJeu } from './consigne-dite.js';
import { levelOf, levelParams, nextTrialRandom, rPick, rInt, rShuffle, rSample } from './levels.js';
import { pickCloseDistractors, modelMemory, letterFamilyFor, confusableLetters, confusableSounds, letterCasing, applyCase, soundForStage } from './lot-q.js';

// v10.74 (lot design D) : les consignes suivent la langue de l'enfant.
const L = (key, vars) => tx(key, getActiveLang(), vars);
// Lot AL (A14-11) : une consigne pas encore traduite (anglais, espagnol…) reste en français : elle est dite par la voix
// française, pas lue avec l'accent de l'autre langue. Un nombre, lui, est dit dans la langue de l'enfant.
const voixDe = (key) => ({ lang: hasTxTranslation(key, getActiveLang()) ? getActiveLang() : 'fr' });
const direNombre = (n) => {
  const lang = getActiveLang();
  return speak(String(n), { garder: true, ...(['fr', 'dr', 'ar'].includes(lang) || isAmazighLang(lang) ? {} : { lang }) });
};
// Darija en lettres arabes : phrase déjà enregistrée ; ailleurs le texte français (mis en arabe par ecran-arabe.js).
const enDarija = (dr, autre) => (getActiveLang() === 'dr' && inArabic() ? dr : autre);
// Lot AL (A14-09, A03-09) : une consigne est dite à l'affichage, sauf si l'écran est déjà quitté, et redite par le bouton 🔊.
const consigne = (texte, options = {}, cls = 'ghost tiny') => {
  direBientot(texte, options);
  return btn('🔊', () => speak(texte, options), cls);
};
// Lot AL (A14-05) : après une montée de niveau, l'ancien jeu est déjà remplacé : il ne se redessine plus et ne parle plus.
export const siAffiche = (el, suite) => () => { if (el.isConnected) suite(); };
// Lot AL (A14-10) : le panneau de note est caché à l'enfant ; sans lui, le jeu s'arrêtait après un tour. Aucun essai n'est noté.
// Partie 2 : toujours dessiné, et montré à l'enfant seulement (enfant-seul). Avant, un jeu ouvert par l'adulte puis laissé à l'enfant, cadenas refermé sur place, n'avait
// plus rien à toucher.
export const boutonEncore = (ctx, suite) => (ctx
  ? h('div', { class: 'row center enfant-seul' }, btn(tx('again', getActiveLang()), suite, 'primary')) : ''); // Lot AL (A12) : replaceChildren(null) écrivait « null » à l'écran du parent

// Étape et paramètres du niveau, relus au début de chaque essai (L Q-04).
const levelFor = (goalId) => {
  const state = levelOf(goalId);
  const p = levelParams(state.currentLevel);
  return { p, stage: p.stage };
};

// Famille de sons proches (L Q-21 Q.2) : B/P, D/T, F/V, M/N.
const soundFamilyFor = (answer) => {
  const key = String(answer || '').toUpperCase();
  const close = new Set([key, ...confusableSounds(key)]);
  const tag = [...close].sort().join('');
  return (l) => (close.has(String(l || '').toUpperCase()) ? tag : null);
};

// Choix d'une lettre : la bonne réponse d'abord, puis les distracteurs proches selon l'étape.
const letterChoices = (answer, { pool = [], family = () => null, stage = 1, count = 2, rand = Math.random, caseMode = 'upper' } = {}) => {
  const want = Math.max(1, Math.min(8, Math.round(Number(count) || 2)));
  const source = [...new Set([answer, ...(Array.isArray(pool) ? pool : [])])];
  const distractors = pickCloseDistractors(source, { count: want - 1, correct: answer, family, stage, rand });
  return [{ emoji: applyCase(answer, caseMode), targetId: answer, correct: true }, ...distractors.map((l) => ({ emoji: applyCase(l, caseMode), targetId: l, correct: false }))];
};
const nextBtn = (next) => autoNext(next); // v10.43 : passage automatique

// Q.1 : réceptif (montre le M) et expressif (comment s'appelle cette lettre ?).
// L Q-18 : étape 3 distracteurs proches, étape 4 minuscules, étapes 5-6 casses opposées.
// Lot AL (A14-12) : modèle et réponses en casses opposées, « I » et « l » ont la même forme : l'un n'est jamais un piège de l'autre.
export function lettresPieges(letter, letters, casing) {
  const sosie = casing.model !== casing.answer ? { I: 'L', L: 'I' }[letter] : null;
  return [...new Set([...letters, ...confusableLetters(letter)])].filter((l) => l !== sosie);
}
const q1receptive = () => trialLoop((next) => {
  const { p, stage } = levelFor('Q.1');
  const rand = nextTrialRandom('Q.1');
  const casing = letterCasing(stage, rand);
  const LETTERS = pickContent(LETTERS_FR, LETTERS_AR);
  const letter = rPick(rand, LETTERS);
  const after = h('div', { class: 'row center' });
  const ask = L('exShowLetter', { letter: applyCase(letter, casing.model) });
  const dire = consigne(L('exShowLetter', { letter: nomLettre(applyCase(letter, casing.model)) }), voixDe('exShowLetter')); // Lot AJ : « وري لي حرف اللام »
  const pool = lettresPieges(letter, LETTERS, casing);
  const choices = letterChoices(letter, {
    pool, family: letterFamilyFor(letter), stage, count: Math.min(8, p.choices + 1), rand, caseMode: casing.answer,
  });
  return h('div', { class: 'stack' }, h('p', { class: 'ask' }, ask, dire),
    h('div', { class: 'letters' }, choiceBoard({ gameId: 'Q.1', targetId: letter, choices, cols: 4, onAnswer: (first, choice, outcome) => {
      rateFromOutcome('Q.1', outcome, { item: letter, meta: { mode: 'receptif', level: p.level, stage } });
      after.replaceChildren(nextBtn(next));
    } })), after);
});

function q1expressive(ctx) {
  const LETTERS = pickContent(LETTERS_FR, LETTERS_AR);
  let letter = rPick(nextTrialRandom('Q.1'), LETTERS);
  const card = h('div', { class: 'letter-card' });
  const show = () => {
    const { stage } = levelFor('Q.1');
    const casing = letterCasing(stage, nextTrialRandom('Q.1'));
    card.textContent = applyCase(letter, casing.model);
  };
  show();
  const suivante = () => { letter = rPick(nextTrialRandom('Q.1'), LETTERS); show(); };
  return h('div', { class: 'stack' }, card, h('p', { class: 'note rating-adult' }, L('exAskLetter')),
    // target : la note va sur la lettre nommée, pas sur la dernière lettre de l'onglet « Montre-moi » (A16-04).
    ratingPanel('Q.1', {
      item: () => letter, meta: () => ({ mode: 'expressif', target: letter }), labels: { plus: 'Lettre nommée ✅' },
      onRated: suivante,
    }), boutonEncore(ctx, suivante));
}

// `ecran` : le premier onglet, plus riche avec internet (ex-online.js). « Nomme » est le même dans les deux versions.
export const q1Onglets = (ecran) => (ctx) => ongletsEcranEtAdulte(['👉 Montre-moi', ecran], ['🗣️ Nomme', q1expressive], ctx);

// Q.2 : son pur → lettre. L Q-21 : le nombre de choix suit le niveau, sons proches dès l'étape 3.
// Correction : étapes 1-2 le son à trouver vient seulement des 5 sons d'origine ; étape 3+ les 12 sons.
const q2 = () => trialLoop((next) => {
  const { p, stage } = levelFor('Q.2');
  const rand = nextTrialRandom('Q.2');
  const LETTERS = pickContent(LETTERS_FR, LETTERS_AR);
  const SOUNDS = pickContent(SOUNDS_FR, SOUNDS_AR);
  const sound = soundForStage(rand, stage, SOUNDS);
  const after = h('div', { class: 'row center' });
  const ecouter = consigne(sound.say, { rate: 0.6 }, 'ghost');
  const pool = [...new Set([...LETTERS, ...SOUNDS.map((s) => s.letter), ...confusableSounds(sound.letter)])];
  const choices = letterChoices(sound.letter, {
    pool, family: soundFamilyFor(sound.letter), stage, count: Math.min(8, p.choices + 1), rand,
  });
  return h('div', { class: 'stack' }, h('p', { class: 'ask' }, L('exLetterSound'), ecouter),
    h('div', { class: 'letters' }, choiceBoard({ gameId: 'Q.2', targetId: sound.letter, choices, cols: 4, onAnswer: (first, choice, outcome) => {
      rateFromOutcome('Q.2', outcome, { item: sound.id, meta: { level: p.level, stage, target: sound.letter } });
      after.replaceChildren(nextBtn(next));
    } })), after);
});

// Q.3 : aimants syllabiques — glisser la consonne sur la voyelle.
// Étapes 1-2 : jeu libre. Dès l'étape 3 : consigne « Fais MA », seule la bonne syllabe est acceptée.
// Lot AL (A14-13) : à toutes les étapes, on peut glisser ou toucher la consonne puis la voyelle (enfant qui ne glisse pas, contacteur).
function q3(ctx) {
  const CONSONANTS = pickContent(CONSONANTS_FR, CONSONANTS_AR);
  const VOWELS = pickContent(VOWELS_FR, VOWELS_AR);
  let syllable = '';
  const prompt = h('div', { class: 'stack' });
  const result = h('div', { class: 'stack' });
  const board = h('div', { class: 'magnets' });
  const draw = () => {
    const { stage } = levelFor('Q.3');
    const rand = nextTrialRandom('Q.3');
    const target = stage >= 3 ? `${rPick(rand, CONSONANTS)}${rPick(rand, VOWELS)}` : null;
    syllable = '';
    result.replaceChildren();
    prompt.replaceChildren(target
      ? h('p', { class: 'ask' }, `Fais ${target}`, consigne(target.toLowerCase(), { rate: 0.7 }))
      : h('p', { class: 'note' }, L('exSlideLetter')));
    let picked = null;
    const resolve = (c, vowelEl, tile) => {
      const attempt = `${c}${vowelEl.dataset.v}`;
      if (target && attempt !== target) {
        // Mauvaise combinaison : simple retour doux, sans rouge ni son d'échec.
        tile.classList.add('wiggle-soft');
        setTimeout(() => tile.classList.remove('wiggle-soft'), 400);
        return false;
      }
      syllable = attempt;
      vowelEl.classList.add('merged');
      vowelEl.textContent = syllable;
      tile.style.visibility = 'hidden';
      speak(syllable.toLowerCase(), { rate: 0.7 });
      result.replaceChildren(h('p', { class: 'ask big' }, syllable),
        ratingPanel('Q.3', { item: syllable, labels: { plus: 'Syllabe lue ✅' }, onRated: siAffiche(board, draw) }), boutonEncore(ctx, draw));
      return true;
    };
    const vowels = VOWELS.map((v) => {
      const el = h('div', { class: 'magnet vowel', dataset: { v } }, v);
      el.onclick = () => {
        if (!picked || syllable) return;
        const tile = picked;
        picked = null;
        tile.classList.remove('picked');
        resolve(tile.dataset.c, el, tile);
      };
      return el;
    });
    const consonants = CONSONANTS.map((c) => {
      const tile = h('div', { class: 'magnet consonant', dataset: { c } }, c);
      draggable(tile, { onDrop: ({ x, y }) => {
        if (syllable) return false;
        const vowelEl = hitTest(x, y, vowels);
        if (!vowelEl) return false;
        return resolve(c, vowelEl, tile);
      } });
      tile.onclick = () => {
        if (syllable) return;
        if (picked === tile) { tile.classList.remove('picked'); picked = null; return; }
        if (picked) picked.classList.remove('picked');
        picked = tile;
        tile.classList.add('picked');
      };
      return tile;
    });
    board.replaceChildren(h('div', { class: 'magnet-row' }, consonants), h('div', { class: 'magnet-row' }, vowels));
  };
  draw();
  return h('div', { class: 'stack' }, prompt, board, result, btn('↺ Remettre les aimants', draw, 'ghost'));
}

// R.1 : tapis de pointage un à un, chaque jeton se verrouille une fois compté.
// L Q-19 : maximum par étape (3 à 20) ; étape 3 jetons éparpillés ; étape 4+ intrus à ignorer.
function r1(ctx) {
  const mat = h('div', { class: 'count-mat' });
  const after = h('div', { class: 'stack' });
  const ask = h('p', { class: 'ask' });
  const ecrire = consigneDuJeu(); // 11.07 (réponse 5) : la consigne est écrite à toutes les étapes et dite dès l'ouverture, comme en ligne
  let quantity = 3;
  const select = h('select', { onchange: (e) => { quantity = Number(e.target.value) || 1; draw(false); } });
  const draw = (fresh = true) => {
    const { p, stage } = levelFor('R.1');
    const rand = nextTrialRandom('R.1');
    const max = Math.max(1, p.maxCount);
    if (fresh) quantity = rInt(rand, 1, max);
    quantity = Math.max(1, Math.min(max, quantity));
    select.replaceChildren(...Array.from({ length: max }, (_, i) => h('option', { value: i + 1, selected: i + 1 === quantity }, `${i + 1}`)));
    mat.classList.toggle('scattered', stage >= 3);
    // En darija, les phrases d'ex-online.js : leurs morceaux sont enregistrés (avant : la voix du téléphone).
    const pomme = arabicText('pomme');
    ecrire(stage >= 4 ? enDarija(`نحسبو غير ${pomme}`, 'Compte seulement les pommes.')
      : enDarija(`شحال من ${pomme}؟`, inArabic() ? `كم ${pomme} هنا؟` : 'Compte les pommes.'), { ligne: ask });
    after.replaceChildren();
    let counted = 0;
    const makeToken = (emoji, isTarget) => {
      const token = { counted: false };
      const el = h('button', { type: 'button', class: `count-token${isTarget ? '' : ' distractor'}` }, emoji);
      el.onclick = () => {
        if (!isTarget) {
          // Intrus : il ne se compte pas, simple retour doux sans son d'échec.
          el.classList.add('wiggle-soft');
          setTimeout(() => el.classList.remove('wiggle-soft'), 400);
          return;
        }
        if (token.counted) return;
        token.counted = true;
        counted += 1;
        el.classList.add('counted');
        el.append(h('span', { class: 'count-badge' }, String(counted)));
        direNombre(counted);
        if (counted === quantity) {
          direBientot(`Il y en a ${quantity}`, {}, 700);
          after.replaceChildren(ratingPanel('R.1', {
            item: String(quantity), meta: { level: p.level, stage }, labels: { plus: 'Compté juste à voix haute ✅' },
            onRated: siAffiche(mat, () => draw(true)),
          }), boutonEncore(ctx, () => draw(true)));
        }
      };
      return el;
    };
    const tokens = [];
    const extras = stage >= 4 ? (stage >= 5 ? 2 : 1 + Math.floor(rand() * 2)) : 0;
    const mid = Math.floor(quantity / 2);
    for (let i = 0; i < quantity; i += 1) {
      if (i === mid && extras > 0) for (let k = 0; k < extras; k += 1) tokens.push(makeToken('🍌', false));
      tokens.push(makeToken('🍎', true));
    }
    mat.replaceChildren(...tokens);
  };
  draw();
  return h('div', { class: 'stack' }, h('div', { class: 'row center' }, h('span', {}, L('exQuantity')), select), ask, mat, after);
}

// Chiffres proches d'une réponse, puis complément dans 1..20 (assez de choix pour tous les niveaux).
// Lot AL (A14-04) : `count` nombres qui se suivent, avec la réponse à un rang tiré au hasard. Avant, les voisins étaient
// toujours −2, −1, +1, +2, +3 : la réponse était toujours le troisième plus petit nombre, trouvée sans compter.
export const nearDigits = (answer, count = 3, rand = Math.random) => {
  const n = Math.max(2, Math.min(8, count));
  const low = Math.max(1, answer - n + 1);
  const start = low + Math.floor(rand() * (Math.min(21 - n, answer) - low + 1));
  return Array.from({ length: n }, (_, i) => start + i).filter((x) => x !== answer);
};
export const numberChoices = (answer, { count = 2, near = [], rand = Math.random } = {}) => {
  const want = Math.max(1, Math.min(8, Math.round(Number(count) || 2)));
  const picked = [];
  const push = (v) => {
    if (picked.length < want - 1 && Number.isInteger(v) && v >= 1 && v <= 20 && v !== answer && !picked.includes(v)) picked.push(v);
  };
  near.forEach(push);
  rShuffle(rand, Array.from({ length: 20 }, (_, i) => i + 1)).forEach(push);
  return [{ emoji: String(answer), targetId: String(answer), correct: true }, ...picked.map((v) => ({ emoji: String(v), targetId: String(v), correct: false }))];
};

// R.2 : constellation → chiffre. L Q-19 : maximum par étape (3 à 20).
// Étape 5 : petite addition. Étape 6 : « Il en reste combien ? » avec des objets barrés en gris (jamais rouges).
const r2 = () => trialLoop((next, ecrire) => {
  const { p, stage } = levelFor('R.2');
  const rand = nextTrialRandom('R.2');
  const max = Math.min(20, Math.max(1, p.maxCount));
  const after = h('div', { class: 'row center' });
  let answer;
  let askText = enDarija('شحال بالكل؟', L('exHowMany'));
  let visual;
  let addition = false;
  if (stage >= 6) {
    const total = rInt(rand, 2, max);
    const gone = rInt(rand, 1, total - 1);
    answer = total - gone;
    askText = enDarija('شحال بقى؟', 'Il en reste combien ?');
    visual = h('div', { class: `dots dots-${total}` }, Array.from({ length: total }, (_, i) => h('span', {
      class: `dot on${i >= answer ? ' count-gone count-crossed' : ''}`,
    })));
  } else if (stage === 5) {
    addition = true;
    const a = rInt(rand, 1, Math.max(1, Math.floor(max / 2)));
    const b = rInt(rand, 1, Math.max(1, max - a));
    answer = a + b;
    askText = enDarija('شحال بالكل؟', 'Combien en tout ?');
    const group = (k) => h('div', { class: 'dots' }, Array.from({ length: k }, () => h('span', { class: 'dot on' })));
    visual = h('div', { class: 'addition' }, group(a), h('span', { class: 'op' }, '+'), group(b));
  } else {
    answer = rInt(rand, 1, max);
    visual = h('div', { class: `dots dots-${answer}` }, Array.from({ length: answer }, () => h('span', { class: 'dot on' })));
  }
  const count = Math.min(8, p.choices + 1);
  const choices = numberChoices(answer, { count, near: nearDigits(answer, count, rand), rand });
  return h('div', { class: 'stack' }, ecrire(askText), visual, // 11.07 (réponse 5) : redite seulement si elle change
    h('div', { class: 'letters' }, choiceBoard({ gameId: 'R.2', targetId: String(answer), choices, cols: 4, onAnswer: (first, choice, outcome) => {
      rateFromOutcome('R.2', outcome, { item: String(answer), meta: { addition, level: p.level, stage } });
      after.replaceChildren(nextBtn(next));
    } })), after);
});

// R.3 : comptine avec des nuages. L Q-21 : étapes 1-3 jusqu'à 10 ; étape 4 jusqu'à 20 ;
// étape 5 départ à un nombre au hasard puis jusqu'à 20 ; étape 6 compte à rebours de 10 à 1.
function r3(ctx) {
  let revealed = 0;
  let sequence = [];
  let currentStage = 1;
  const lead = h('div');
  const clouds = h('div', { class: 'clouds' });
  const after = h('div');
  const paint = () => {
    clouds.replaceChildren(...sequence.map((value, i) => h('button', {
      type: 'button',
      class: `cloud${i < revealed ? ' open' : ''}${i === revealed ? ' next' : ''}`,
      onclick: () => {
        if (i !== revealed) return;
        revealed += 1;
        direNombre(value);
        paint();
        if (revealed === sequence.length) {
          const end = sequence[sequence.length - 1];
          const countdown = currentStage >= 6;
          speak(countdown ? 'Bravo, compte à rebours terminé !' : (getActiveLang() === 'dr' ? `برافو، ${end}!` : `Bravo, jusqu’à ${end} !`)); // Lot AK : deux sons déjà enregistrés
          after.replaceChildren(praise(countdown ? 'Compte à rebours terminé !' : `Jusqu’à ${end} !`), boutonEncore(ctx, draw));
        }
      },
    }, i < revealed ? String(value) : '☁️')));
  };
  const draw = () => {
    const { stage } = levelFor('R.3');
    const rand = nextTrialRandom('R.3');
    currentStage = stage;
    revealed = 0;
    if (stage <= 3) sequence = Array.from({ length: 10 }, (_, i) => i + 1);
    else if (stage === 4) sequence = Array.from({ length: 20 }, (_, i) => i + 1);
    else if (stage === 5) {
      const max = 20;
      const start = rInt(rand, 2, max - 2);
      sequence = Array.from({ length: max - start + 1 }, (_, i) => start + i);
    } else sequence = Array.from({ length: 10 }, (_, i) => 10 - i);
    const depart = stage >= 6 ? 'Compte à rebours depuis 10' : `Commence à ${sequence[0]}`;
    lead.replaceChildren(
      stage >= 5 ? h('p', { class: 'ask' }, depart, consigne(depart)) : null,
      h('p', { class: 'note rating-adult' }, L('exCloudCount')),
    );
    after.replaceChildren();
    paint();
  };
  draw();
  return h('div', { class: 'stack' }, lead, clouds, after,
    ratingPanel('R.3', {
      item: 'comptine',
      meta: () => ({ reached: revealed, total: sequence.length, stage: currentStage }),
      labels: { plus: 'Récitation complète ✅', minus: 'Incomplète 🌱' },
      onRated: siAffiche(clouds, draw),
    }));
}

// T.1 : reconnaître son prénom. L Q-21 : 2, 2, 3, 4, 5, 5 distracteurs selon l'étape ;
// dès l'étape 3, noms inventés de même initiale ou de même longueur que l'enfant (jamais son vrai prénom).
const FICTIONAL_NAMES = [
  'OMAR', 'SARA', 'LINA', 'ADAM', 'NOUR', 'ANIS', 'SALMA', 'RAYAN', 'IMANE', 'YOUSSEF', 'AMIRA', 'KARIM',
  'LEILA', 'HAMZA', 'ZINEB', 'MEHDI', 'SOFIA', 'ILYAS', 'NADA', 'TARIK', 'AMINE', 'HANANE', 'WALID', 'RANIA',
  'BILAL', 'SORAYA', 'NADIR', 'MALAK', 'MOUNA', 'AHLAM', 'YASMINE', 'JIHAD', 'ALI', 'AYA', 'INA', 'LEO', 'TOM',
  'MAX', 'ZOE', 'INES', 'JADE', 'NORA', 'EMMA', 'HUGO', 'ISSA', 'MARIAM', 'YASSIN', 'ASSIA', 'LOUIS', 'SIRINE', 'ANAYA', 'ILIAN',
  // Prénoms inventés en plus pour que l'étape 5-6 garde assez de proches (même initiale ou longueur).
  'MILO', 'MAYA', 'MANEL', 'MOUAD', 'MELINA',
];
const T1_DISTRACTORS = [2, 2, 3, 4, 5, 5];
// Lot AL (A14-02) : INÈS et INES sont le même prénom. On compare sans accent, sans voyelle arabe et sans hamza.
const sansAccent = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f\u064B-\u0655\u0670]/g, '')
  .replace(/ٱ/g, 'ا').replace(/ى/g, 'ي').toUpperCase().trim();
export const nameDistractors = (name, stage, rand) => {
  const key = sansAccent(name);
  const morceaux = key.split(/[^\p{L}]+/u).filter(Boolean); // « Lina Rose » : ni LINA, ni ROSE
  const pool = (/[\u0600-\u06FF]/.test(name) ? FICTIONAL_NAMES_AR : FICTIONAL_NAMES).filter((w) => sansAccent(w) !== key && !morceaux.includes(sansAccent(w)));
  const count = T1_DISTRACTORS[Math.max(0, Math.min(T1_DISTRACTORS.length - 1, stage - 1))];
  if (stage < 3) return rShuffle(rand, pool).slice(0, count);
  const near = pool.filter((w) => (key && sansAccent(w)[0] === key[0]) || w.length === key.length);
  const far = pool.filter((w) => !near.includes(w));
  return [...rShuffle(rand, near), ...rShuffle(rand, far)].slice(0, count);
};
const t1 = () => trialLoop((next) => {
  const { p, stage } = levelFor('T.1');
  const rand = nextTrialRandom('T.1');
  const name = childName();
  const distractors = nameDistractors(name, stage, rand);
  const after = h('div', { class: 'row center' });
  const ask = L('exShowName');
  return h('div', { class: 'stack' }, h('p', { class: 'ask' }, ask, consigne(ask, voixDe('exShowName'))),
    h('div', { class: 'words' }, choiceBoard({ gameId: 'T.1', targetId: 'prenom', choices: [{ emoji: name, targetId: 'prenom', correct: true }, ...distractors.map((w) => ({ emoji: w, targetId: w, correct: false }))], cols: 3, targetCount: distractors.length + 1, praise: L('exYesName'), onAnswer: (first, choice, outcome) => {
      rateFromOutcome('T.1', outcome, { item: 'prenom', meta: { level: p.level, stage } });
      after.replaceChildren(nextBtn(next));
    } })), after);
});

// Lot AL (A14-06) : les lettres à poser, sans l'espace ni le trait d'union de « Lina Rose » ou « عبد الله ».
export const lettersOf = (word) => [...String(word || '').normalize('NFC')].filter((c) => /\p{L}/u.test(c));
// dit : ce que la voix lit. Le prénom est celui du profil, jamais « MON ENFANT » quand le profil est vide.
const familiarWords = () => [
  { id: 'papa', word: pickContent('PAPA', 'بابا'), emoji: '👨' },
  { id: 'mama', word: pickContent('MAMA', 'ماما'), emoji: '👩' },
  { id: 'prenom', word: lettersOf(profile.name).length ? childName() : '', dit: profile.name, emoji: '🧒' },
].filter((w) => w.word);
// Lot AL (A14-03) : en darija et en arabe, un prénom écrit en lettres latines était muet. Une lettre latine n'a de nom
// qu'avec la voix française ; le prénom, écrit par le parent, est dit tel quel.
export const direLettre = (letter) => speak(nomLettre(letter), /[A-Za-z\u00C0-\u024F]/.test(letter) ? { lang: 'fr', enFrancais: true } : {});
export const direMot = (w) => speak(w.dit || w.word.toLowerCase(), { duParent: Boolean(w.dit) });
const wordSelect = (onPick) => h('select', { onchange: (e) => onPick(familiarWords().find((w) => w.id === e.target.value)) },
  familiarWords().map((w) => h('option', { value: w.id }, w.word)));
const wordImage = (w) => h('div', { class: 'big-card' }, h('span', { class: 'emoji' }, w.emoji));

// L Q-20 : lettres pièges (étape 3 : 1 ou 2 ; étape 5 et plus : 3), toujours hors du mot.
const TRAP_ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const trapCount = (stage, rand) => {
  if (stage === 3) return 1 + Math.floor(rand() * 2);
  return stage >= 5 ? 3 : 0;
};
const trapLetters = (word, stage, rand) => {
  const n = trapCount(stage, rand);
  if (!n) return [];
  const used = new Set(lettersOf(word).flatMap((c) => [c.toUpperCase(), sansAccent(c)])); // « E » n'est pas un piège pour ZOÉ
  return rSample(rand, (/[\u0600-\u06FF]/.test(word) ? TRAP_LETTERS_AR : TRAP_ALPHABET).filter((c) => !used.has(c)), n);
};

// T.2 : reconstituer le mot avec des lettres mobiles, puis le copier sous le modèle.
// L Q-20 : étape 3 lettres pièges ; étape 4 modèle caché après 5 s avec « 👀 Revoir » (compte comme aide) ;
// étape 5+ uniquement l'image, sans modèle écrit, avec 3 lettres pièges.
function t2(ctx) {
  let current = familiarWords()[0];
  let cleanupModel = null;
  const stage = h('div', { class: 'stack' });
  const draw = () => {
    if (cleanupModel) { cleanupModel(); cleanupModel = null; }
    const { stage: s } = levelFor('T.2');
    const rand = nextTrialRandom('T.2');
    let replayed = false;
    const word = current.word;
    const letters = lettersOf(word);
    let filled = 0;
    const slots = letters.map(() => h('span', { class: 'slot' }, ''));
    // Les cases suivent le mot ; entre deux mots, un simple écart.
    let place = 0;
    const row = [...word.normalize('NFC')].filter((c) => !/\p{M}/u.test(c))
      .map((c) => (/\p{L}/u.test(c) ? slots[place++] : h('span', { 'aria-hidden': 'true', style: { width: '18px' } })));
    const fini = h('div');
    const entries = letters.map((letter) => ({ letter, trap: false }));
    trapLetters(word, s, rand).forEach((letter) => entries.push({ letter, trap: true }));
    const tiles = rShuffle(rand, entries).map(({ letter, trap }) => {
      const tile = h('button', { type: 'button', class: `magnet${trap ? ' trap' : ''}` }, letter);
      tile.onclick = () => {
        if (trap || letter !== letters[filled]) {
          tile.classList.add('wiggle-soft');
          setTimeout(() => tile.classList.remove('wiggle-soft'), 400);
          return;
        }
        slots[filled].textContent = letter;
        slots[filled].classList.add('on');
        tile.style.visibility = 'hidden';
        filled += 1;
        const nom = direLettre(letter); // Lot AJ : le nom en entier, puis le mot
        if (filled < letters.length) return;
        fini.replaceChildren(boutonEncore(ctx, draw));
        nom.then((dit) => { if (dit !== COUPE && stage.isConnected) direMot(current); });
      };
      return tile;
    });
    let modelPart = null;
    if (s === 4) {
      const mem = modelMemory({
        stage: s, model: h('div', { class: 'model-word', translate: 'no' }, word), onReveal: () => { replayed = true; },
      });
      cleanupModel = mem.cleanup;
      modelPart = mem.element;
    } else if (s <= 3) {
      modelPart = h('div', { class: 'model-word', translate: 'no' }, word);
    }
    const copyPart = s <= 3 ? [h('h3', {}, L('exCopyModel')), copyCanvas(word)] : [];
    stage.replaceChildren(wordImage(current), modelPart, h('div', { class: 'slots', dir: wordDir(word) }, row), // A14-08 : ADAM se remplit de gauche à droite, même en darija
      h('div', { class: 'magnet-row', dir: wordDir(word) }, tiles), fini, ...copyPart,
      ratingPanel('T.2', {
        item: () => current.id, labels: { plus: 'Copie correcte ✅' }, autoHelp: () => replayed, onRated: siAffiche(stage, draw),
      }));
  };
  draw();
  return h('div', { class: 'stack' }, wordSelect((w) => { current = w; draw(); }), stage);
}

// T.3 : épeler en pointant chaque lettre. Même progression que T.2 (lettres pièges et modèle caché).
function t3(ctx) {
  let current = familiarWords()[0];
  let cleanupModel = null;
  const row = h('div', { class: 'spell-row' });
  const extra = h('div', { class: 'stack' });
  const draw = () => {
    if (cleanupModel) { cleanupModel(); cleanupModel = null; }
    const { stage: s } = levelFor('T.3');
    const rand = nextTrialRandom('T.3');
    let replayed = false;
    const word = current.word;
    const letters = lettersOf(word);
    let index = 0;
    const fini = h('div');
    const entries = letters.map((letter) => ({ letter, trap: false }));
    trapLetters(word, s, rand).forEach((letter) => entries.push({ letter, trap: true }));
    row.dir = wordDir(word);
    row.replaceChildren(...rShuffle(rand, entries).map(({ letter, trap }) => h('button', {
      type: 'button',
      class: `letter-card small${trap ? ' trap' : ''}`,
      onclick: async (event) => {
        const el = event.currentTarget;
        if (trap) {
          el.classList.add('wiggle-soft');
          setTimeout(() => el.classList.remove('wiggle-soft'), 400);
          return;
        }
        // Lot AL (A14-01) : on compare la lettre, pas la carte : les deux « P » de PAPA sont justes.
        if (letter !== letters[index] || el.classList.contains('lit')) return;
        index += 1;
        const derniere = index === letters.length;
        el.classList.add('lit');
        if (derniere) fini.replaceChildren(boutonEncore(ctx, draw));
        const dit = await direLettre(letter);
        if (!derniere || dit === COUPE) return;
        await sleep(300);
        if (el.isConnected) direMot(current);
      },
    }, letter)));
    let modelPart = null;
    if (s === 4) {
      const mem = modelMemory({
        stage: s, model: h('div', { class: 'model-word', translate: 'no' }, word), onReveal: () => { replayed = true; },
      });
      cleanupModel = mem.cleanup;
      modelPart = mem.element;
    } else if (s <= 3) {
      modelPart = h('div', { class: 'model-word', translate: 'no' }, word);
    }
    extra.replaceChildren(wordImage(current), modelPart, h('p', { class: 'note rating-adult' }, L('exPointLetters')), row, fini,
      ratingPanel('T.3', {
        item: () => current.id, labels: { plus: 'Épelé correctement ✅' },
        autoHelp: () => replayed, onRated: siAffiche(extra, draw),
      }));
  };
  draw();
  return h('div', { class: 'stack' }, wordSelect((w) => { current = w; draw(); }), extra);
}

export const EXERCISES = { 'Q.1': q1Onglets(q1receptive), 'Q.2': q2, 'Q.3': q3, 'R.1': r1, 'R.2': r2, 'R.3': r3, 'T.1': t1, 'T.2': t2, 'T.3': t3 };
