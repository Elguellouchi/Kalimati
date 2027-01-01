// content.js — Contenus des exercices du PEI (images = emojis par défaut ; le parent peut filmer des modèles).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : catalog.js, content-plus.js.
// API exportée : REINFORCERS, ACTIVITIES, DISTRACTORS, FUNCTION_BASKETS, CATEGORY_BOXES, FUNCTION_QUESTIONS, TWO_STEP_OBJECTS, TWO_STEP_REAL, SONGS…
//   Sécurité de l'enfant : COMMANDS, GESTURE_SEQUENCE et TWO_STEP_REAL sont les listes sûres, les seules pour un jeu. TOUTES_LES_CONSIGNES,
//   TOUS_LES_GESTES et TOUTES_LES_CONSIGNES_DOUBLES gardent aussi les ordres retirés, pour lire d'anciennes notes ou photos, jamais pour un jeu.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-securite-enfant.mjs (ordres retirés) et les e2e généraux.
// Contenus des exercices du PEI (images = emojis par défaut ; le parent peut filmer des modèles).
import { CATALOG, syllables, syllabesEntendues } from './catalog.js';
import { MORE_COMMANDS, MORE_GESTURES, MORE_FINE_GESTURES, MORE_VERBS, MORE_RHYMES, MORE_ASSOCIATIONS, MORE_PAIRS, MORE_PHRASES } from './content-plus.js';

export const REINFORCERS = [
  { id: 'chatouilles', kind: 'social', emoji: '🤭', fr: 'Chatouilles' },
  { id: 'highfive', kind: 'social', emoji: '🙌', fr: 'High-five' },
  { id: 'chanson', kind: 'social', emoji: '🎶', fr: 'Chanson' },
  { id: 'calin', kind: 'social', emoji: '🤗', fr: 'Câlin' },
  { id: 'danse', kind: 'social', emoji: '💃', fr: 'Danse en famille' },
  { id: 'figurine', kind: 'tangible', emoji: '🦖', fr: 'Figurine' },
  { id: 'bulles', kind: 'tangible', emoji: '🫧', fr: 'Bulles de savon' },
  // 11.07 (réponse 11) : 🎈 n'est pas le ballon de foot. vkey : la photo déjà mise par la famille sous « Ballon » reste.
  { id: 'ballon', kind: 'tangible', emoji: '🎈', fr: 'Ballon gonflable', vkey: 'obj:ballon' },
  { id: 'tablette', kind: 'tangible', emoji: '📱', fr: 'Tablette' },
  { id: 'gommettes', kind: 'tangible', emoji: '⭐', fr: 'Gommettes' },
];

export const ACTIVITIES = [
  { id: 'jeu', emoji: '🧸', fr: 'Jeu libre' }, { id: 'table', emoji: '🪑', fr: 'Travail à table' },
  { id: 'puzzle', emoji: '🧩', fr: 'Puzzle' }, { id: 'dessin', emoji: '🖍️', fr: 'Dessin' },
  { id: 'livre', emoji: '📖', fr: 'Livre' }, { id: 'repas', emoji: '🍽️', fr: 'Repas' },
  { id: 'bain', emoji: '🛁', fr: 'Bain' }, { id: 'dehors', emoji: '🌳', fr: 'Dehors' },
  { id: 'tablette', emoji: '📱', fr: 'Tablette' }, { id: 'dodo', emoji: '😴', fr: 'Dodo' },
];

export const DISTRACTORS = ['🚲', '🧦', '📘', '🔑', '🪑', '🍌', '⚽', '🛏️', '✂️', '🐟', '🎈', '🚪'];

// B.4 et C.4 : paires logiques
const BASE_PAIRS = [
  { id: 'dents', a: { emoji: '🪥', fr: 'brosse à dents' }, b: { emoji: '🧴', fr: 'dentifrice' } },
  { id: 'pied', a: { emoji: '🧦', fr: 'chaussette' }, b: { emoji: '👟', fr: 'chaussure' } },
  { id: 'bol', a: { emoji: '🥄', fr: 'cuillère' }, b: { emoji: '🥣', fr: 'bol' } },
  { id: 'ecrire', a: { emoji: '✏️', fr: 'crayon' }, b: { emoji: '📓', fr: 'cahier' } },
  { id: 'mains', a: { emoji: '🧼', fr: 'savon' }, b: { emoji: '🙌', fr: 'mains' } },
  { id: 'porte', a: { emoji: '🔑', fr: 'clé' }, b: { emoji: '🚪', fr: 'porte' } },
  { id: 'lit', a: { emoji: '🛏️', fr: 'lit' }, b: { emoji: '🛌', fr: 'oreiller' } },
  { id: 'eau', a: { emoji: '🥛', fr: 'verre' }, b: { emoji: '💧', fr: 'eau' } },
  { id: 'poupee', a: { emoji: '🍼', fr: 'biberon' }, b: { emoji: '🪆', fr: 'poupée' } },
  { id: 'foot', a: { emoji: '⚽', fr: 'ballon' }, b: { emoji: '🦶', fr: 'pied' } },
  { id: 'froid', a: { emoji: '🧥', fr: 'manteau' }, b: { emoji: '🧢', fr: 'bonnet' } },
  { id: 'menage', a: { emoji: '🧹', fr: 'balai' }, b: { emoji: '🗑️', fr: 'poubelle' } },
];

// B.5 : paniers fonctionnels (servent aujourd'hui à la seule galerie de photos)
export const FUNCTION_BASKETS = [
  { id: 'couper', fr: 'Sert à couper', emoji: '✂️', items: [{ emoji: '✂️', fr: 'ciseaux' }, { emoji: '🔪', fr: 'couteau' }] },
  { id: 'ecrire', fr: 'Sert à écrire', emoji: '✏️', items: [{ emoji: '✏️', fr: 'crayon' }, { emoji: '🖊️', fr: 'stylo' }, { emoji: '🖍️', fr: 'feutre' }] },
  { id: 'manger', fr: 'Sert à manger', emoji: '🍽️', items: [{ emoji: '🥄', fr: 'cuillère' }, { emoji: '🍴', fr: 'fourchette' }, { emoji: '🍽️', fr: 'assiette' }] },
  { id: 'boire', fr: 'Sert à boire', emoji: '🥤', items: [{ emoji: '🥛', fr: 'verre' }, { emoji: '🧋', fr: 'gourde' }, { emoji: '☕', fr: 'tasse' }] },
  { id: 'laver', fr: 'Sert à laver', emoji: '🫧', items: [{ emoji: '🧼', fr: 'savon' }, { emoji: '🧴', fr: 'shampoing' }, { emoji: '🧽', fr: 'gant' }] },
];

// B.6 : boîtes de catégories (galerie de photos aussi)
export const CATEGORY_BOXES = [
  { id: 'fruits', fr: 'Fruits', emoji: '🍎', items: [{ emoji: '🍌', fr: 'banane' }, { emoji: '🍇', fr: 'raisin' }, { emoji: '🍐', fr: 'poire' }, { emoji: '🍊', fr: 'orange' }] },
  { id: 'animaux', fr: 'Animaux', emoji: '🐱', items: [{ emoji: '🐶', fr: 'chien' }, { emoji: '🐮', fr: 'vache' }, { emoji: '🐔', fr: 'poule' }, { emoji: '🐟', fr: 'poisson' }] },
  { id: 'vetements', fr: 'Vêtements', emoji: '👕', items: [{ emoji: '👖', fr: 'pantalon' }, { emoji: '🧦', fr: 'chaussettes' }, { emoji: '👗', fr: 'robe' }, { emoji: '🧢', fr: 'casquette' }] },
  { id: 'vehicules', fr: 'Véhicules', emoji: '🚗', items: [{ emoji: '🚌', fr: 'bus' }, { emoji: '🚲', fr: 'vélo' }, { emoji: '✈️', fr: 'avion' }, { emoji: '🚂', fr: 'train' }] },
];

// C.1 : 10 consignes en audio pur. Le numéro vient de la place dans la liste : ne jamais effacer ni déplacer une ligne (voir CONSIGNES_RETIREES).
const BASE_COMMANDS = [
  'Tape des mains', 'Touche ta tête', 'Donne-moi le crayon', 'Assieds-toi', 'Lève-toi',
  'Viens ici', 'Ouvre la porte', 'Range le jouet', 'Montre ton nez', 'Fais coucou',
].map((fr, i) => ({ id: `cmd${i + 1}`, fr }));

// C.2 : désigner par fonction ou catégorie (4 choix)
export const FUNCTION_QUESTIONS = [
  { id: 'manger', ask: "Montre-moi ce qu'on utilise pour manger", answer: '🥄', others: ['🚗', '👟', '⚽'] },
  { id: 'animal', ask: 'Montre-moi un animal', answer: '🐶', others: ['🍌', '🚲', '🪑'] },
  { id: 'boire', ask: "Montre-moi ce qu'on utilise pour boire", answer: '🥛', others: ['✂️', '🧸', '🔑'] },
  { id: 'fruit', ask: 'Montre-moi un fruit', answer: '🍎', others: ['🚌', '🧦', '📘'] },
  { id: 'dormir', ask: "Montre-moi où l'on dort", answer: '🛏️', others: ['🍽️', '🚗', '🎈'] },
  { id: 'ecrire', ask: "Montre-moi ce qu'on utilise pour écrire", answer: '✏️', others: ['🍌', '👕', '🐟'] },
  { id: 'vetement', ask: 'Montre-moi un vêtement', answer: '👕', others: ['🍪', '🚲', '🔑'] },
  { id: 'vehicule', ask: 'Montre-moi un véhicule', answer: '🚌', others: ['🐱', '🥛', '🧼'] },
];

// C.3 : objets de l'écran et consignes réelles à deux éléments
export const TWO_STEP_OBJECTS = [
  { id: 'balle', emoji: '⚽', fr: 'la balle' }, { id: 'chaise', emoji: '🪑', fr: 'la chaise' },
  { id: 'livre', emoji: '📘', fr: 'le livre' }, { id: 'chat', emoji: '🐱', fr: 'le chat' },
  { id: 'pomme', emoji: '🍎', fr: 'la pomme' }, { id: 'voiture', emoji: '🚗', fr: 'la voiture' },
];
export const TOUTES_LES_CONSIGNES_DOUBLES = [
  'Donne-moi la balle et assieds-toi', 'Prends le crayon et viens ici', 'Touche ta tête et tape des mains',
  'Ferme la porte et assieds-toi', 'Range le jouet et lève les bras', 'Range le crayon et assieds-toi',
];
// 01/01/2027 : quatre consignes neuves. Les mots sont acceptés (phrases 628 à 631), le son en darija n'est pas encore rangé. Une phrase de cette
// liste n'est proposée par aucun jeu, dans aucune langue. Son son arrivé, sa ligne part d'ici (test-securite-enfant.mjs le demande).
export const CONSIGNES_SANS_SON = new Set(['Ouvre le livre', 'Tourne sur toi-même', 'Donne la main pour traverser', 'Range le crayon et assieds-toi']);
// 31/12/2026, sécurité de l'enfant : une séance se fait porte ouverte. « Range le crayon et assieds-toi » remplace la consigne retirée.
export const doublesDesJeux = (sansSon) => TOUTES_LES_CONSIGNES_DOUBLES.filter((texte) => texte !== 'Ferme la porte et assieds-toi' && !sansSon.has(texte));
export const TWO_STEP_REAL = doublesDesJeux(CONSIGNES_SANS_SON);

// D : gestes
const BASE_GESTURE_SEQUENCE = [
  { id: 'taper', emoji: '👏', fr: 'Taper des mains' }, { id: 'tete', emoji: '🙆', fr: 'Toucher sa tête' },
  { id: 'bras', emoji: '🙌', fr: 'Lever les bras' }, { id: 'ventre', emoji: '🫃', fr: 'Toucher son ventre' },
  { id: 'pieds', emoji: '🦶', fr: 'Taper des pieds' }, { id: 'coucou', emoji: '👋', fr: 'Faire coucou' },
];
const BASE_FINE_GESTURES = [
  { id: 'pince', emoji: '🤏', fr: 'Pince pouce-index' }, { id: 'croiser', emoji: '🤞', fr: 'Croiser les doigts' },
  { id: 'pouce', emoji: '👍', fr: 'Lever le pouce' }, { id: 'index', emoji: '☝️', fr: "Pointer l'index" },
  { id: 'poing', emoji: '✊', fr: 'Fermer le poing', alt: '🖐️' },
];
export const SONGS = [
  { id: 'tete', fr: 'Tête, épaules, genoux, pieds', lines: [
    ['🙆', 'Tête'], ['🤷', 'Épaules'], ['🦵', 'Genoux'], ['🦶', 'Pieds'], ['👂', 'Les oreilles'], ['👀', 'Les yeux'], ['👃', 'Le nez'], ['👄', 'La bouche'],
  ] },
  { id: 'marionnettes', fr: 'Ainsi font, font, font', lines: [
    ['🖐️', 'Ainsi font, font, font'], ['🔄', 'Les petites marionnettes'], ['🖐️', 'Ainsi font, font, font'], ['🙈', 'Trois p’tits tours et puis s’en vont'],
  ] },
  { id: 'tape', fr: 'Tape, tape, petites mains', lines: [
    ['👏', 'Tape, tape, petites mains'], ['🔄', 'Tourne, tourne, petits moulins'], ['🐟', 'Nage, nage, petit poisson'], ['🕊️', 'Vole, vole, petit oiseau'],
  ] },
];

// E
const BASE_ECHO_WORDS = [
  ['vélo', '🚲'], ['gâteau', '🍰'], ['chapeau', '👒'], ['ballon', '⚽'], ['mouton', '🐑'],
  ['pomme', '🍎'], ['banane', '🍌'], ['poupée', '🪆'], ['camion', '🚚'], ['lapin', '🐰'],
];

const BASE_ECHO_PHRASES = [
  { id: 'jeveux', words: [['🙋', 'Je veux'], ['👉', 'ça']] },
  { id: 'eau', words: [['🫴', 'Donne'], ['💧', "l'eau"]] },
  { id: 'gateau', words: [['➕', 'Encore'], ['🍰', 'gâteau']] },
  { id: 'fini', words: [['👉', "C'est"], ['✋', 'fini']] },
  { id: 'jouer', words: [['🧑‍🤝‍🧑', 'Viens'], ['🧸', 'jouer']] },
];

export const PHONEMES = [
  { id: 't', label: '/t/', cue: 'Le bout de la langue tape derrière les dents du haut.', emoji: '👅', words: ['tasse', 'tapis', 'tomate', 'tortue', 'bateau'] },
  { id: 'd', label: '/d/', cue: 'Langue derrière les dents du haut, et la gorge vibre.', emoji: '🦷', words: ['dos', 'dodo', 'doudou', 'dent', 'radis'] },
  { id: 'k', label: '/k/', cue: 'Le fond de la langue monte au fond de la bouche.', emoji: '😮', words: ['cadeau', 'cube', 'coq', 'canard', 'sac'] },
];

// G
export const TACT_ITEMS = [
  ['ballon', '⚽'], ['chaise', '🪑'], ['porte', '🚪'], ['chat', '🐱'], ['chien', '🐶'], ['voiture', '🚗'], ['pomme', '🍎'], ['lit', '🛏️'],
  ['livre', '📘'], ['verre', '🥛'], ['chaussure', '👟'], ['fleur', '🌷'], ['arbre', '🌳'], ['clé', '🔑'], ['téléphone', '📱'],
].map(([fr, emoji]) => ({ id: fr, fr, emoji }));

const BASE_VERBS = [
  ['court', '🏃'], ['mange', '😋'], ['boit', '🥤'], ['dort', '😴'], ['saute', '🦘'],
  ['pleure', '😭'], ['nage', '🏊'], ['dessine', '🖍️'], ['se lave', '🧼'], ['joue', '🧸'],
].map(([fr, emoji]) => ({ id: fr, fr, emoji }));

// H
// Les réponses viennent du profil rempli par le parent (gardé dans le téléphone, jamais dans le code).
export const PERSONAL_QUESTIONS = [
  { id: 'nom', ask: "Comment tu t'appelles ?", field: 'name', emoji: '👧', vkey: 'person:child' },
  { id: 'age', ask: 'Quel âge as-tu ?', field: 'age', emoji: '🎂' },
  { id: 'papa', ask: "Comment s'appelle ton papa ?", field: 'father', emoji: '👨', vkey: 'person:papa' },
  { id: 'soeur', ask: "Comment s'appelle ta sœur ?", field: 'sister', emoji: '👩‍🦰', vkey: 'person:sibling' },
  { id: 'ville', ask: 'Où habites-tu ?', field: 'city', emoji: '🏠' },
];

// scene = grande image de la comptine ; emoji = image du mot à trouver (remplaçables par des photos).
const BASE_RHYMES = [
  { id: 'tours', start: 'Trois petits tours et puis s’en…', end: 'vont', scene: '🎭', emoji: '👋', sceneLabel: 'marionnettes' },
  { id: 'bois', start: 'Un, deux, trois, nous irons au…', end: 'bois', scene: '🧺', emoji: '🌳', sceneLabel: 'panier' },
  { id: 'bateau', start: 'Bateau sur…', end: "l'eau", scene: '⛵', emoji: '🌊', sceneLabel: 'bateau' },
  { id: 'jacques', start: 'Frère Jacques, dormez-…', end: 'vous', scene: '🔔', emoji: '🛌', sceneLabel: 'cloche' },
  { id: 'fontaine', start: 'À la claire…', end: 'fontaine', scene: '🌙', emoji: '⛲', sceneLabel: 'lune' },
];

const BASE_ASSOCIATIONS = [
  ['Le dodo, c’est dans le…', 'lit', '🛏️', '😴', 'dodo'], ['Le jus, ça se…', 'boit', '🧃', '👄', 'bouche'], ['Le pain, ça se…', 'mange', '🍞', '🍽️', 'assiette'],
  ['Les chaussures, on les met aux…', 'pieds', '🦶', '👟', 'chaussures'], ['Le bonnet, on le met sur la…', 'tête', '🧒', '🧢', 'bonnet'],
  ['On se lave les mains avec du…', 'savon', '🧼', '👐', 'mains'], ['On coupe avec des…', 'ciseaux', '✂️', '📄', 'papier'],
  ['On dessine avec un…', 'crayon', '✏️', '🎨', 'dessin'], ['On roule dans une…', 'voiture', '🚗', '🛣️', 'route'], ['On joue avec un…', 'ballon', '⚽', '🥅', 'but'],
].map(([start, end, emoji, scene, sceneLabel]) => ({ id: end, start, end, emoji, scene, sceneLabel }));

// Situations de vie pour le studio des émotions ({sister} = prénom de la sœur, {name} = prénom de l'enfant).
export const SITUATIONS = [
  { id: 'partage', label: 'jouet', scene: '🧸', text: '{sister} partage son jouet avec {name}', who: '{who} joue avec le nouveau jouet', emotion: 'content' },
  { id: 'glace', label: 'glace', scene: '🍦', text: 'La glace est tombée par terre', who: 'La glace {of} est tombée par terre', emotion: 'triste' },
  { id: 'bruit', label: 'bruit', scene: '📢', text: 'Il y a un très gros bruit', who: '{who} entend un très gros bruit', emotion: 'peur' },
  { id: 'dodo', label: 'dormir', scene: '🌙', text: "C'est l'heure de dormir", who: '{who} bâille et veut dormir', emotion: 'fatigue' },
  { id: 'casse', label: 'puzzle', scene: '🧩', text: 'Quelqu’un a cassé mon puzzle', who: 'Quelqu’un a cassé le puzzle {of}', emotion: 'colere' },
  { id: 'genou', label: 'genou', scene: '🩹', text: '{name} a mal au genou', who: '{who} a mal au genou', emotion: 'mal' },
  { id: 'bravo', label: 'médaille', scene: '🏅', text: '{name} a fini son travail sans aide', who: '{who} a fini son travail sans aide', emotion: 'fier' },
  { id: 'calin', label: 'câlin', scene: '🤗', text: 'Un câlin avec Maman sur le canapé', who: '{who} fait un câlin sur le canapé', emotion: 'calme' },
];

// Q
export const LETTERS = ['A', 'B', 'I', 'R', 'M', 'P', 'S', 'L', 'O', 'U'];
export const SOUNDS = [
  { id: 'a', letter: 'A', say: 'aaa' }, { id: 'm', letter: 'M', say: 'mmmm' }, { id: 's', letter: 'S', say: 'ssss' },
  { id: 'i', letter: 'I', say: 'iii' }, { id: 'r', letter: 'R', say: 'rrrr' },
  // Lot Q (Q.2) : sons proches b/p, d/t, f/v, m/n pour les distracteurs de l'étape 3 et plus.
  // b, p, d, t sont dits en syllabe courte (« be », « pe », « de », « te ») : répéter la lettre
  // (« bbb », « ttt ») sonne faux ou est épelé par la voix du téléphone.
  { id: 'b', letter: 'B', say: 'be' }, { id: 'p', letter: 'P', say: 'pe' },
  { id: 'd', letter: 'D', say: 'de' }, { id: 't', letter: 'T', say: 'te' },
  { id: 'f', letter: 'F', say: 'fff' }, { id: 'v', letter: 'V', say: 'vvv' },
  { id: 'n', letter: 'N', say: 'nnn' },
];
export const CONSONANTS = ['M', 'P', 'S', 'L', 'R'];
export const VOWELS = ['A', 'I', 'O', 'U'];

// Toilettes (X.2) : la séquence complète, en français et en darija (lettres latines et arabes pour la voix du téléphone).
export const TOILET_STEPS = [
  ['baisser', '🩲', 'Baisser le pantalon', 'Nhebbet s-serwal', 'نهبط السروال'],
  ['asseoir', '🚽', 'S’asseoir sur les toilettes', 'Gles f twalit', 'جلس فالطواليط'],
  ['essuyer', '🧻', 'S’essuyer avec du papier', 'Nmse7 b l papier', 'نمسح بالورق'],
  ['remonter', '👖', 'Remonter son pantalon', 'Ntelle3 s-serwal', 'نطلع السروال'],
  ['chasse', '💦', 'Tirer la chasse d’eau', 'Ntle9 lma', 'نطلق الما'],
  ['mouiller', '💧', 'Mouiller les mains', 'N7ell robini w nfezzeg idiya', 'نحل الروبيني ونفزك يديا'],
  ['savon', '🧴', 'Mettre le savon', 'Ndir s-sabon f idi', 'ندير الصابون فيدي'],
  ['frotter', '🧼', 'Frotter les mains avec le savon', 'N7okk yeddi m3a yeddi', 'نحك يدي مع يدي'],
  ['rincer', '🚿', 'Rincer et essuyer les mains', 'Nchellel w nnechef idiya', 'نشلل وننشف يديا'],
].map(([id, emoji, fr, dr, ar]) => ({ id, emoji, fr, dr, ar, vkey: `toilet:${id}` }));

// Séquences (analyse de tâche) : [emoji, étape]
export const SEQUENCES = {
  'K.1': [['🥄', 'Prendre la cuillère'], ['🪆', 'Nourrir la poupée'], ['🛏️', 'La coucher avec sa couverture']],
  'N.1': [['🎒', 'Ranger son sac au porte-manteau'], ['🪑', "S'asseoir à sa place"]],
  'N.3': [['🖍️', 'Ranger le dessin'], ['📓', 'Sortir le cahier']],
  'U.1': [['👕', 'Prendre le tee-shirt'], ['🙆', 'Passer la tête'], ['💪', 'Passer un bras'], ['💪', "Passer l'autre bras"], ['⬇️', 'Tirer en bas']],
  'U.2': [['👟', 'Prendre la languette'], ['➡️', 'Tirer le scratch'], ['👇', 'Appuyer pour fermer']],
  'U.3': [['🪑', "S'asseoir"], ['👟', 'Ouvrir la chaussure'], ['🦶', 'Mettre le pied'], ['👇', 'Fermer le scratch']],
  'W.1': [
    ['🚰', 'Ouvrir l’eau et mouiller mes mains'],
    ['🧴', 'Mettre le savon'],
    ['👐', 'Frotter les paumes ensemble'],
    ['🙌', 'Frotter le dos des mains et entre les doigts'],
    ['💦', 'Rincer toute la mousse'],
    ['🛑', 'Fermer le robinet'],
    ['🧻', 'Bien sécher mes mains avec la serviette'],
  ],
  'W.2': [
    ['💧', 'Mouiller mes mains ou mon gant à l’eau tiède'],
    ['😌', 'Fermer les yeux et laver le coin des yeux'],
    ['😊', 'Laver le front, les joues et le menton'],
    ['👄', 'Nettoyer autour de la bouche et du nez'],
    ['🚰', 'Fermer le robinet'],
    ['🧖‍♀️', 'Tamponner mon visage avec la serviette'],
  ],
  'W.3': [
    ['🪥', 'Prendre et mouiller ma brosse à dents'],
    ['🧴', 'Mettre un petit pois de dentifrice'],
    ['🦷', 'Brosser les dents du haut'],
    ['😁', 'Brosser les dents du bas'],
    ['👄', 'Brosser les dents de devant et la langue'],
    ['💦', 'Cracher la mousse dans le lavabo'],
    ['💧', 'Rincer la bouche avec de l’eau'], // Lot AL (R3-06) : de l'eau, pas un verre de lait
    ['✨', 'Rincer la brosse et essuyer ma bouche'],
  ],
  // X.2 : 9 étapes [emoji, français, détails] ; détails.vkey = photo de la vraie salle de bain (visual_overrides « toilet:<id> »).
  'X.2': TOILET_STEPS.map((step) => [step.emoji, step.fr, step]),
  'Y.1': [['⭕', 'Sauter dans les cerceaux'], ['🐛', 'Ramper sous le tunnel'], ['🏀', 'Lancer la balle dans le panier']],
};

// ---------- Banques étendues (v4) : les exemples d'origine d'abord, puis les nouveaux ----------
// Lot Q (L Q-13) : famille de chaque paire existante (même famille = distracteur proche).
// Aucune nouvelle paire n'est ajoutée ; chaque paire reçoit seulement son champ fam.
const PAIR_FAMILIES = {
  dents: 'hygiene', mains: 'hygiene', poupee: 'jouets',
  pied: 'vetements', froid: 'vetements', bol: 'cuisine', eau: 'cuisine', ecrire: 'ecole',
  porte: 'maison', lit: 'maison', menage: 'maison', foot: 'sport',
  p13: 'cuisine', p14: 'cuisine', p15: 'maison', p16: 'hygiene', p17: 'hygiene', p18: 'hygiene', p19: 'vetements', p20: 'vetements',
  p21: 'hygiene', p22: 'meteo', p23: 'meteo', p24: 'meteo', p25: 'sport', p26: 'sport', p27: 'sport', p28: 'ecole',
  p29: 'maison', p30: 'fete', p31: 'fete', p32: 'cuisine', p33: 'hygiene', p34: 'transport', p35: 'transport', p36: 'transport',
  p37: 'transport', p38: 'maison', p39: 'maison', p40: 'maison', p41: 'maison', p42: 'ecole', p43: 'ecole', p44: 'vetements',
  p45: 'animaux', p46: 'animaux', p47: 'animaux', p48: 'animaux', p49: 'animaux', p50: 'animaux', p51: 'animaux', p52: 'animaux',
  p53: 'animaux', p54: 'animaux', p55: 'animaux', p56: 'animaux', p57: 'animaux', p58: 'animaux', p59: 'animaux', p60: 'animaux',
  p61: 'animaux', p62: 'animaux', p63: 'metiers', p64: 'metiers', p65: 'metiers', p66: 'metiers', p67: 'metiers', p68: 'metiers',
  p69: 'metiers', p70: 'metiers', p71: 'metiers', p72: 'metiers', p73: 'metiers', p74: 'metiers', p75: 'metiers', p76: 'metiers',
  p77: 'metiers', p78: 'metiers', p79: 'metiers', p80: 'metiers',
};
export const PAIRS = [...BASE_PAIRS, ...MORE_PAIRS].map((p) => ({ ...p, fam: p.fam || PAIR_FAMILIES[p.id] || 'quotidien' }));
// 31/12/2026, sécurité de l'enfant : dans ces jeux, une voix ordonne et l'enfant obéit. Aucun ordre ne lui apprend à donner son corps ou son
// affection, à se déshabiller, à s'allonger, à ne plus voir, à ouvrir la bouche, à se taire, à venir tout contre un adulte, à ouvrir la porte
// ou à la fermer sur lui et un adulte.
// Les lignes retirées sont masquées, pas effacées : les autres gardent leur numéro, donc les notes des familles restent sur la bonne consigne.
// Une phrase qui remplace l'une d'elles prend un numéro neuf, à la fin : « Ouvre le livre » (cmd51) pour « Ouvre la porte », « Tourne sur toi-même »
// (cmd52) pour « Tourne-toi », « Donne la main pour traverser » (cmd53) pour « Donne la main ».
const CONSIGNES_RETIREES = new Set(['cmd7', 'cmd14', 'cmd15', 'cmd19', 'cmd24', 'cmd28', 'cmd33', 'cmd34', 'cmd44', 'cmd47', 'cmd50']);
export const TOUTES_LES_CONSIGNES = [...BASE_COMMANDS, ...MORE_COMMANDS.map((fr, i) => ({ id: `cmd${i + 11}`, fr }))];
// « Donne la main » (cmd32) reste tant que la phrase qui la remplace n'a pas son son : jamais les deux, jamais aucune.
const remplacee = (c, sansSon) => c.id === 'cmd32' && !sansSon.has('Donne la main pour traverser');
export const consignesDesJeux = (sansSon) => TOUTES_LES_CONSIGNES.filter((c) => !CONSIGNES_RETIREES.has(c.id) && !sansSon.has(c.fr) && !remplacee(c, sansSon));
export const COMMANDS = consignesDesJeux(CONSIGNES_SANS_SON);
export const TOUS_LES_GESTES = [...BASE_GESTURE_SEQUENCE, ...MORE_GESTURES];
export const GESTURE_SEQUENCE = TOUS_LES_GESTES.filter((g) => g.id !== 'bisou'); // un bisou ne se demande pas
export const FINE_GESTURES = [...BASE_FINE_GESTURES, ...MORE_FINE_GESTURES];
export const VERBS = [...BASE_VERBS, ...MORE_VERBS];
export const RHYMES = [...BASE_RHYMES, ...MORE_RHYMES];
export const ASSOCIATIONS = [...BASE_ASSOCIATIONS, ...MORE_ASSOCIATIONS];
export const ECHO_PHRASES = [...BASE_ECHO_PHRASES, ...MORE_PHRASES];
// E.1 et aimants syllabes : tous les mots de 2 syllabes du catalogue, puis ceux de 3.
// Lot AL (A11-15, A11-43) : la liste coupée à 120 ne gardait aucun mot de 3 syllabes, et « étoile » et « orange » y étaient deux fois.
// 11.07 (réponse 38) : tous coupés par la même règle (catalog.js). « trot-ti-net-te » s'écrit en 4 et se dit en 3 : il reste dans la liste.
const vus = new Set(BASE_ECHO_WORDS.map(([fr]) => fr));
const motsDe = (n) => CATALOG.filter((c) => !c.fr.includes(' ') && c.syllables.length === n && syllabesEntendues(c.fr) <= 3 && !vus.has(c.fr) && vus.add(c.fr));
export const ECHO_WORDS = [...BASE_ECHO_WORDS, ...[2, 3, 4].flatMap(motsDe).map((c) => [c.fr, c.emoji])]
  .map(([fr, emoji]) => ({ id: fr, fr, syllables: syllables(fr).map((s, i) => (i ? s : s.charAt(0).toUpperCase() + s.slice(1))), emoji }));
