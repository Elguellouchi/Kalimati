// contenu-niveaux.js — Lot AE (v10.99) : listes de cartes et de phrases des prochains niveaux (sorties de ex-next.js, trop long).
// Dépendances : catalog.js.
// API exportée : LONG_PHRASES, ACTIVITY_CARDS, OBJECT_ACTIONS, VOICES, OBSTACLES, PARTS, G7_ACTIONS, WH_WHERE, WH_WHEN, OPPOSITES, PLAYS, PLAYS_ASK, PHRASES_SANS_SON, SYLLABLES, SENTENCES, WEATHER, pronounVerb.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ae.mjs.
import { CATALOG } from './catalog.js';
export const ACTIVITY_CARDS = [['🧸', 'Jeu'], ['🪑', 'Table'], ['🧩', 'Puzzle'], ['🖍️', 'Dessin'], ['📖', 'Livre'], ['🍽️', 'Repas'], ['🛁', 'Bain'], ['🌳', 'Dehors']];
export const OBJECT_ACTIONS = [['🥄', 'Tourner la cuillère dans le bol'], ['🥁', 'Taper sur le tambour'], ['🧸', 'Faire un câlin à la peluche'], ['🚗', 'Faire rouler la voiture'], ['🧱', 'Poser un cube sur un autre'], ['📖', 'Ouvrir le livre'], ['🎩', 'Mettre le chapeau'], ['🔔', 'Secouer la clochette']];
export const VOICES = [['🤫', 'Voix douce', { rate: 0.8 }], ['📢', 'Voix forte', { rate: 0.85 }], ['🐢', 'Voix lente', { rate: 0.5 }], ['🐇', 'Voix rapide', { rate: 1.3 }]];
export const OBSTACLES = [['🍾', 'La bouteille est fermée'], ['📦', 'La boîte ne s’ouvre pas'], ['🧸', 'La peluche est trop haute'], ['👟', 'Le lacet est défait'], ['🧥', 'La fermeture est coincée'], ['🧃', 'La paille ne rentre pas']];
export const PARTS = [['🐶', 'chien', 'la tête, la queue, les pattes, les oreilles'], ['🐱', 'chat', 'les moustaches, la queue, les pattes'], ['🚗', 'voiture', 'les roues, les portes, le volant'], ['🐟', 'poisson', 'les nageoires, la queue'], ['🌳', 'arbre', 'le tronc, les branches, les feuilles'], ['🪑', 'chaise', 'le dossier, les pieds'], ['🐘', 'éléphant', 'la trompe, les oreilles'], ['🐦', 'oiseau', 'le bec, les ailes, les plumes'], ['🏠', 'maison', 'le toit, la porte, les fenêtres'], ['🧒', 'enfant', 'la tête, les bras, les jambes']];
export const G7_ACTIONS = [['mange', '🍎', 'une pomme'], ['boit', '🥛', 'du lait'], ['lit', '📖', 'un livre'], ['lance', '⚽', 'le ballon'], ['coupe', '✂️', 'le papier'], ['lave', '🧼', 'ses mains'], ['dessine', '🖍️', 'une fleur'], ['porte', '🎒', 'le sac']];
export const WH_WHERE = [['Où on dort ?', '🛏️', 'lit'], ['Où on se lave ?', '🛁', 'baignoire'], ['Où on fait les courses ?', '🛒', 'supermarché'], ['Où vivent les poissons ?', '🌊', 'mer'], ['Où on met les habits ?', '🚪', 'armoire'], ['Qui conduit le bus ?', '🧑‍✈️', 'chauffeur'], ['Qui s’occupe des malades ?', '🧑‍⚕️', 'docteur'], ['Qui éteint le feu ?', '🧑‍🚒', 'pompier'], ['Qui fait le pain ?', '🥖', 'boulanger'], ['Qui travaille à l’école ?', '👩‍🏫', 'maîtresse']];
export const WH_WHEN = [['Quand est-ce qu’on dort ?', '🌙', 'la nuit'], ['Quand prend-on le petit-déjeuner ?', '🌅', 'le matin'], ['Quand met-on un manteau ?', '❄️', 'quand il fait froid'], ['Pourquoi prend-on un parapluie ?', '🌧️', 'parce qu’il pleut'], ['Pourquoi on mange ?', '😋', 'parce qu’on a faim'], ['Pourquoi on boit ?', '🥵', 'parce qu’on a soif'], ['Pourquoi va-t-on au lit ?', '🥱', 'parce qu’on est fatigué'], ['Pourquoi se lave-t-on les mains ?', '🦠', 'parce qu’elles sont sales']];
export const OPPOSITES = [['🔥', 'chaud', '🧊', 'froid'], ['🐘', 'grand', '🐭', 'petit'], ['🚪', 'ouvert', '🔒', 'fermé'], ['☀️', 'jour', '🌙', 'nuit'], ['😊', 'content', '😢', 'triste'], ['⬆️', 'haut', '⬇️', 'bas'], ['🐇', 'rapide', '🐢', 'lent'], ['💡', 'allumé', '🌑', 'éteint'], ['🧼', 'propre', '🟫', 'sale'], ['🍽️', 'plein', '🥣', 'vide']];
export const PLAYS = { 'Le docteur': [['🩺', 'Écouter le cœur'], ['🌡️', 'Prendre la température'], ['🩹', 'Mettre un pansement'], ['💊', 'Donner le médicament']], 'La cuisine': [['🥕', 'Couper les légumes'], ['🍲', 'Mettre dans la casserole'], ['🥄', 'Tourner'], ['🍽️', 'Servir la poupée']], 'L’école': [['🎒', 'Poser le cartable'], ['✏️', 'Écrire'], ['📖', 'Lire une histoire'], ['👏', 'Dire bravo']] };
// 01/01/2027 (partie 2, n° 704) : au « docteur », c'est une poupée qu'on soigne, pas l'enfant. La note garde le nom du jeu : les anciennes et les neuves vont ensemble.
export const PLAYS_ASK = { 'Le docteur': 'On soigne la poupée' };
// Écrite, mais pas encore dite en darija ni en arabe : l'enfant entend la phrase d'avant, qui a son son. Le jour où « نداويو المونيكة » est dans
// tools/sons-valides.json, cette liste devient vide, et rien d'autre ne change (test-partie-2-c.mjs le demande).
export const PHRASES_SANS_SON = new Set(['On soigne la poupée']);
export const SYLLABLES = ['AR', 'AL', 'OR', 'IL', 'UR', 'AS', 'OS', 'MAR', 'SOL', 'PAR', 'LIR', 'MOR', 'SAL', 'POL', 'RAS', 'MUR', 'BOL', 'SAC', 'LAC', 'PIC'];
export const SENTENCES = [['Le chat dort', '🐱', '😴'], ['Le chien mange', '🐶', '🍖'], ['Papa lit', '👨', '📖'], ['Maman boit', '👩', '🥛'], ['La fille court', '👧', '🏃'], ['Le bébé pleure', '👶', '😭'], ['Le poisson nage', '🐟', '🌊'], ['L’oiseau vole', '🐦', '☁️']];
export const WEATHER = [['☀️', 'Il fait chaud', ['👕', '🩴', '🧢'], ['🧥', '🧤']], ['❄️', 'Il fait froid', ['🧥', '🧤', '🧣'], ['🩳', '🩴']], ['🌧️', 'Il pleut', ['☂️', '👢', '🧥'], ['🩴', '🕶️']]];
// C.10 : « elles tirent ». Au pluriel, verbe en -e + -nt ; les autres ont leur forme écrite ici.
const PLURALS = { court: 'courent', boit: 'boivent', dort: 'dorment', lit: 'lisent', rit: 'rient', écrit: 'écrivent', conduit: 'conduisent' };
export const pronounVerb = (pronoun, verb) => (pronoun.endsWith('s') ? `${pronoun} ${PLURALS[verb] || verb.replace(/^(se \S*e|\S*e)\b/, '$1nt')}` : `${pronoun} ${verb}`);
// Lot AE : on mange un aliment, on joue avec un jouet, et chaque mot garde son article.
const LONG_WORDS = { veux: 'une:pomme,banane,orange,fraise,poire,pêche,datte,crêpe;un:yaourt,œuf,gâteau,biscuit;du:pain,fromage,poulet,poisson,riz,couscous,miel', joue: 'le:ballon,puzzle,tambour;la:balle,poupée,peluche;les:cubes' };
export const LONG_PHRASES = () => Object.entries(LONG_WORDS).flatMap(([kind, list]) => list.split(';').flatMap((group) => {
  const [article, names] = group.split(':');
  return names.split(',').map((name) => CATALOG.find((c) => c.fr === name)).filter(Boolean)
    .map((c) => ({ id: `${kind}-${c.id}`, words: ['Je', ...(kind === 'veux' ? ['veux', 'manger'] : ['joue', 'avec']), article, c.fr], fr: c.fr, emoji: c.emoji }));
}));
