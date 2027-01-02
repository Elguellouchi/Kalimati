// ecrans-adulte.js — Partie 2 (02/01/2027) : ce que l'enfant voit cadenas fermé. Quels jeux sont réservés à l'adulte, et les titres de l'enfant.
// Une seule liste, lue par tous les chemins vers un jeu (spaces.js) : « Jeux », « Ma journée », l'ouverture directe, et le garde-fou de l'écran lui-même.
// Dépendances : goals.js (par l'appelant), section-i18n.js, languages.js, ecran-arabe.js.
// API exportée : ECRANS_RESERVES, ouvertA, titreDuJeu, CARTE_VIENS_JOUER, motViensJouer, PHRASE_RESERVE, suivreLeCadenas, adulteLa.
// État partagé : qui lit le cadenas (posé une fois par spaces.js).
// Journal erreurs : aucun.
// Tests : tools/test-partie-2-b1.mjs.
import { goalTitle, routineText } from './section-i18n.js';
import { cardWord, isAmazighLang } from './languages.js';
import { texteEcran } from './ecran-arabe.js';

// Neuf écrans sans jeu : des carnets (toilettes), des tableaux (lieux, personnes), un écran fermé (G.3), une image et une feuille à imprimer (Z.1, Z.2).
// L'adulte les garde à la même place. Aucune note n'est perdue.
export const ECRANS_RESERVES = Object.freeze(['X.1', 'X.3', 'X.4', 'P.1', 'P.2', 'P.3', 'G.3', 'Z.1', 'Z.2']);
export const ouvertA = (goalId, parent) => Boolean(parent) || !ECRANS_RESERVES.includes(goalId);
export const PHRASE_RESERVE = "Cadenas fermé, l'enfant ne voit pas cet écran."; // n° 702

// La carte de Parler. Le dessin et la photo viennent de la carte de la famille quand elle y est ; le mot, lui, est toujours celui-ci.
export const CARTE_VIENS_JOUER = Object.freeze({ id: 'c-base-viens-jouer', fr: 'Viens jouer', dr: 'Aji nl3bou', ar: 'أجي نلعبو', emoji: '🧑‍🤝‍🧑', gram: 'social' });
// En français et en arabe de l'école, la phrase du jeu (celle qui est dite). Ailleurs, le mot de la carte de Parler, dans la langue et l'écriture de l'enfant.
export const motViensJouer = (lang) => (['fr', 'ar'].includes(lang) ? texteEcran('Viens jouer', lang) : cardWord(CARTE_VIENS_JOUER, lang));

// L'enfant lit un titre pour lui, dans la liste et en haut du jeu. L'adulte garde le titre du suivi.
const TITRES_ENFANT = {
  'X.2': (lang) => routineText(lang, 'Après les toilettes', 'Men be3d twalit'),
  'L.2': (lang) => motViensJouer(isAmazighLang(lang) ? 'fr' : lang), // en amazigh, les titres attendent un relecteur : français, comme les autres
};
export const titreDuJeu = (goal, lang, parent) => (!parent && TITRES_ENFANT[goal.id] ? TITRES_ENFANT[goal.id](lang) : goalTitle(goal, lang));

// Le cadenas tel qu'il est maintenant, pas à l'ouverture du jeu. style.css cache déjà les boutons de l'adulte (rating-adult) ; cette question protège
// aussi l'écriture : une note ne part pas quand le cadenas vient de se fermer.
let lire = () => document.body.classList.contains('parent');
export const suivreLeCadenas = (fn) => { lire = fn; };
export const adulteLa = () => Boolean(lire());
