// lot-q.js — Outils partagés du Lot Q (v10.87) : difficulté par étape, distracteurs proches,
// modèle caché avec bouton « 👀 Revoir », aide plus tardive et lettres/sons proches.
// Dépendances : level-engine.js (fonctions pures), temps-pause.js. Aucun réseau, aucune donnée personnelle.
// API exportée : pickCloseDistractors, repondAussi, modelHideDelayMs, helpDelayBonusMs, autoHelpAllowed,
//   applyStageHelpDelay, modelMemory, confusableLetters, letterFamilyFor, confusableSounds, applyCase, letterCasing,
//   soundPoolForStage, soundForStage.
// État partagé : aucun. Journal erreurs : aucun.

import { minuteurJeu } from './temps-pause.js';

export { FIRST_LOOK_MS } from './trial-engine.js'; // Lot AD : temps laissé à l'enfant avant toute aide

// Lot AL (A10-07, A10-32) : ce mot du catalogue répond-il lui aussi à la question posée ? Si oui, il ne doit jamais
// être proposé comme piège : l'enfant qui le touche a raison et serait noté « raté ».
// `question` : la catégorie demandée (« fruits », « repas »… : target.cat) ou une question de FUNCTION_QUESTIONS
// (« animal », « manger »…). `mot` : un mot de CATALOG ({ id, cat, fn, tag }).
const PETITES_BETES = ['escargot', 'araignee'];
const estAnimal = (m) => ['ferme', 'sauvages'].includes(m.cat) || m.tag === 'insecte' || PETITES_BETES.includes(m.id);
// Lot AL (A11-05) : mots d'une autre catégorie qui répondent eux aussi (la petite voiture est un véhicule, la mer est dans la nature).
const parmi = (m, ...ids) => ids.includes(m.id);
const REPONDENT = {
  repas: (m) => ['repas', 'fruits', 'legumes'].includes(m.cat),
  nature: (m) => m.cat === 'nature' || m.cat === 'fruits' || m.cat === 'legumes' || estAnimal(m) || parmi(m, 'mer', 'foret', 'plage', 'parc', 'rose', 'formes-etoile'),
  ferme: (m) => m.cat === 'ferme' || (m.cat === 'nature' && estAnimal(m)),
  sauvages: (m) => m.cat === 'sauvages' || (m.cat === 'nature' && estAnimal(m)) || parmi(m, 'oiseau', 'tortue', 'perroquet', 'canard', 'lapin'),
  maison: (m) => ['maison', 'cuisine', 'hygiene', 'ecole', 'jouets'].includes(m.cat) || parmi(m, 'lieux-maison', 'maison'),
  cuisine: (m) => ['cuisine', 'repas', 'fruits', 'legumes'].includes(m.cat) || m.tag === 'cuisine' || parmi(m, 'table', 'chaise'),
  hygiene: (m) => m.cat === 'hygiene' || parmi(m, 'serviette', 'eponge', 'poubelle', 'miroir'),
  ecole: (m) => m.cat === 'ecole' || parmi(m, 'sac-a-dos', 'table', 'chaise'),
  vetements: (m) => m.cat === 'vetements' || parmi(m, 'couches'),
  vehicules: (m) => m.cat === 'vehicules' || parmi(m, 'petites-voitures', 'train-electrique'),
  jouets: (m) => m.cat === 'jouets' || parmi(m, 'velo', 'trottinette'),
  formes: (m) => m.cat === 'formes' || parmi(m, 'etoile', 'etoile-de-mer', 'lune', 'soleil', 'cerceau', 'ballon', 'balle'),
  animal: estAnimal,
  fruit: (m) => m.cat === 'fruits',
  vetement: (m) => m.cat === 'vetements',
  vehicule: (m) => m.cat === 'vehicules',
  manger: (m) => m.cat === 'cuisine' && (m.fn === 'manger' || m.id === 'couteau'),
  boire: (m) => m.fn === 'boire',
  dormir: (m) => m.fn === 'dormir',
  ecrire: (m) => m.fn === 'écrire',
};
export function repondAussi(question, mot) {
  if (!mot) return false;
  return Object.prototype.hasOwnProperty.call(REPONDENT, question) ? REPONDENT[question](mot) : mot.cat === question;
}

// Choisit des distracteurs selon l'étape (L Q-01) :
// - étapes 1-2 : loin d'abord, proches seulement s'il n'y a pas assez de loin ;
// - étape 3 : au moins 1 distracteur de la même famille ;
// - étape 4 : la moitié (arrondie au-dessus) de la même famille ;
// - étapes 5-6 : tous de la même famille s'il y en a assez, sinon complétés par des loin.
// family(item) renvoie la famille (chaîne, null si inconnue) ; key(item) identifie un item.
export function pickCloseDistractors(pool, { count, correct, key = (x) => x, family = () => null, stage = 1, rand = Math.random } = {}) {
  const want = Math.max(0, Math.floor(Number(count) || 0));
  const all = Array.isArray(pool) ? pool : [];
  const same = (a, b) => a === b || key(a) === key(b);
  const close = [];
  const far = [];
  const targetFamily = correct ? family(correct) : null;
  // Lot AL (A11-17) : pour « Qu'est-ce qui va avec le savon ? », les mains et la serviette sont justes toutes les deux. Une paire
  // qui part du même objet ({ a, b }, content.js) n'est jamais un piège.
  // R3-01 : dans B.1 sans internet, `a` est le nom d'un dessin, pas un objet : tous passaient pour le même départ, il ne restait qu'une image.
  const memeDepart = (item) => Boolean(correct?.a?.fr && item.a && (item.a.fr === correct.a.fr || item.a.emoji === correct.a.emoji));
  const pushUnique = (arr, item) => {
    if (!arr.some((x) => same(x, item))) arr.push(item);
  };
  for (const item of all) {
    if (!item || same(item, correct) || memeDepart(item)) continue;
    const fam = family(item);
    const isClose = targetFamily !== null && targetFamily !== undefined && fam !== null && fam !== undefined && fam === targetFamily;
    if (isClose) pushUnique(close, item);
    else pushUnique(far, item);
  }
  const farOnly = far.filter((item) => !close.some((x) => same(x, item)));

  const shuffle = (arr) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.max(0, Math.min(0.999999, Number(rand()) || 0)) * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const c = shuffle(close);
  const f = shuffle(farOnly);
  const take = (arr, n) => arr.splice(0, Math.max(0, Math.min(n, arr.length)));
  const available = c.length + f.length;
  const need = Math.min(want, available);
  let picked;
  const s = Number(stage) || 1;
  if (s <= 2) {
    picked = take(f, need);
    if (picked.length < need) picked.push(...take(c, need - picked.length));
  } else if (s === 3) {
    picked = take(c, Math.min(1, need));
    const rest = need - picked.length;
    picked.push(...take(f, rest));
    if (picked.length < need) picked.push(...take(c, need - picked.length));
  } else if (s === 4) {
    const closeNeed = Math.ceil(need / 2);
    picked = take(c, closeNeed);
    if (picked.length < need) picked.push(...take(f, need - picked.length));
    if (picked.length < need) picked.push(...take(c, need - picked.length));
  } else {
    picked = take(c, need);
    if (picked.length < need) picked.push(...take(f, need - picked.length));
  }
  // Les proches restent en tête : si le plateau coupe un choix (niveau ±1), ils sont gardés.
  // La position visuelle des boutons est déjà mélangée par choiceBoard.
  return picked;
}

// Durée d'affichage du modèle avant de le cacher (L Q-02) : étape 4 = 5 s, 5 = 3 s, 6 = 2 s.
export function modelHideDelayMs(stage) {
  const s = Number(stage) || 1;
  if (s >= 6) return 2000;
  if (s === 5) return 3000;
  if (s === 4) return 5000;
  return 0;
}

// Temps d'aide en plus par étape (L Q-03) : +2 s à l'étape 4, +4 s à l'étape 5, rien avant.
export function helpDelayBonusMs(stage) {
  const s = Number(stage) || 1;
  if (s === 4) return 2000;
  if (s === 5) return 4000;
  return 0;
}

// À l'étape 6, aucune main d'aide automatique (L Q-03).
export function autoHelpAllowed(stage) {
  return (Number(stage) || 1) < 6;
}

// Calcule le délai avant la main d'aide à partir du délai de base choisi par l'adulte.
// Un délai de base nul (« Pas d'aide ») reste nul à toutes les étapes.
export function applyStageHelpDelay(baseMs, stage) {
  const base = Number(baseMs) || 0;
  if (base <= 0) return 0;
  const s = Number(stage) || 1;
  if (!autoHelpAllowed(s)) return 0;
  return base + helpDelayBonusMs(s);
}

// Affiche un modèle puis le cache après un délai selon l'étape, avec le bouton « 👀 Revoir ».
// Utiliser Revoir rappelle onReveal (qui marque l'essai « avec aide »). Aucune animation :
// le modèle disparaît simplement (compatible mouvement réduit), sans rouge ni son d'échec.
// options.startHidden : modèle caché dès le départ.
export function modelMemory({ stage, model, onReveal = null, label = '👀 Revoir', startHidden = false } = {}) {
  const delay = modelHideDelayMs(stage);
  const wrap = document.createElement('div');
  wrap.className = 'model-memory';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn ghost tiny model-reveal';
  button.textContent = label;
  let hidden = false;
  let revealed = false;
  let timer = null;
  const clear = () => {
    if (timer !== null) {
      timer();
      timer = null;
    }
  };
  const setHidden = (value) => {
    hidden = value;
    if (model) {
      if (model.classList) model.classList.toggle('model-hidden', value);
      if ('hidden' in model) model.hidden = value;
    }
  };
  const schedule = () => {
    clear();
    if (delay > 0 && !hidden) {
      timer = minuteurJeu(() => { // Lot AL (R3-07) : la pause de l'adulte arrête aussi ce temps, sinon le modèle se cachait derrière l'écran
        timer = null;
        if (!hidden) {
          setHidden(true);
          button.hidden = false;
        }
      }, delay);
    }
  };
  const reveal = () => {
    clear();
    setHidden(false);
    button.hidden = false;
    revealed = true;
    if (typeof onReveal === 'function') onReveal();
    schedule();
  };
  button.addEventListener('click', (event) => {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    reveal();
  });
  if (model) {
    if (model.classList) model.classList.add('model-memory-model');
    wrap.append(model);
  }
  wrap.append(button);
  if (startHidden) {
    setHidden(true);
    button.hidden = false;
  } else if (delay > 0) {
    setHidden(false);
    button.hidden = true;
    schedule();
  } else {
    setHidden(false);
    button.hidden = true;
  }
  return {
    element: wrap,
    modelEl: model,
    button,
    delay,
    reveal,
    cleanup: clear,
    isHidden: () => hidden,
    wasRevealed: () => revealed,
  };
}

// Lettres proches (L Q-18) : b/d/p/q, m/n, e/f, o/q. Une lettre peut être dans deux groupes (Q ressemble à P et à O).
const LETTER_GROUPS = ['BDPQ', 'MN', 'EF', 'OQ', 'بتثني', 'جحخ', 'دذ', 'رزو', 'سش', 'صض', 'طظ', 'عغ', 'فق', 'لاك']; // Lot AE : lettres arabes qui se ressemblent
export function confusableLetters(letter) {
  const c = String(letter || '').toUpperCase();
  if (c.length !== 1) return [];
  return [...new Set(LETTER_GROUPS.filter((g) => g.includes(c)).join(''))].filter((x) => x !== c);
}
// Famille d'une lettre à trouver, pour pickCloseDistractors : elle-même et ses lettres proches. Lot AL (A10-28) : la
// famille part de la bonne réponse ; en comparant deux familles, « Q » n'était jamais un piège choisi pour « O ».
export function letterFamilyFor(answer) {
  const key = String(answer || '').toUpperCase();
  const close = new Set([key, ...confusableLetters(key)]);
  return (letter) => (close.has(String(letter || '').toUpperCase()) ? key : null);
}

// Sons proches (L Q-21 Q.2) : b/p, d/t, f/v, m/n.
const SOUND_GROUPS = [['B', 'P'], ['D', 'T'], ['F', 'V'], ['M', 'N'], ['د', 'ت'], ['م', 'ن'], ['س', 'ش'], ['ل', 'ر']];
export function confusableSounds(sound) {
  const raw = typeof sound === 'string' ? sound : (sound && (sound.letter || sound.id)) || '';
  const c = String(raw).toUpperCase().replace(/[^A-Z\u0621-\u064A]/g, '').slice(0, 1);
  const group = SOUND_GROUPS.find((g) => g.includes(c));
  if (!group) return [];
  return group.filter((x) => x !== c);
}

// Sons à trouver de Q.2 : aux étapes 1-2, seulement les 5 sons d'origine (a, m, s, i, r) ;
// à partir de l'étape 3, les 12 sons (les sons ajoutés peuvent aussi être à trouver).
// La liste des sons est passée par l'appelant (pas d'import de content.js ici : cycle évité).
const BASE_SOUND_IDS = ['a', 'm', 's', 'i', 'r'];
export function soundPoolForStage(stage, sounds = []) {
  const s = Number(stage) || 1;
  const list = Array.isArray(sounds) ? sounds : [];
  if (s >= 3) return [...list];
  return list.filter((x) => x && BASE_SOUND_IDS.includes(String(x.id).toLowerCase()));
}

// Tire le son à trouver dans le pool de l'étape (un seul appel au hasard, comme rPick).
export function soundForStage(rand, stage, sounds = []) {
  const pool = soundPoolForStage(stage, sounds);
  const r = Math.max(0, Math.min(0.999999, Number(rand()) || 0));
  return pool[Math.floor(r * pool.length)];
}

// Écriture des lettres selon l'étape (L Q-18) :
// étapes 1-3 majuscules ; étape 4 minuscules ; étapes 5-6 modèle et réponse en casses opposées.
export function letterCasing(stage, rand = Math.random) {
  const s = Number(stage) || 1;
  if (s >= 5) {
    const flip = (Number(rand()) || 0) < 0.5;
    return flip ? { model: 'lower', answer: 'upper' } : { model: 'upper', answer: 'lower' };
  }
  if (s === 4) return { model: 'lower', answer: 'lower' };
  return { model: 'upper', answer: 'upper' };
}

export function applyCase(text, mode) {
  const value = String(text ?? '');
  return mode === 'lower' ? value.toLowerCase() : value.toUpperCase();
}
