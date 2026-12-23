// articles-fr.js — Lot AE (v11.00) : les phrases françaises gardent leur petit mot (« Tu veux du jus ? », « C'est une tomate »).
// Dépendances : aba.js (personnes de la vie de l'enfant), contenu-arabe.js (langue de l'enfant).
// API exportée : unMot (un / une / des / du), leMot (le / la / l' / les), leGrand (« la petite fourmi »), horsGroupe, personne, dePersonne, enTete.
// État partagé : aucun. En darija et en arabe, le mot reste seul : l'article français ne sert à rien.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ae.mjs.
import { midSister, profile } from './aba.js';
import { inArabic } from './contenu-arabe.js';

const words = (text) => new Set(text.split(','));
const FEMININE = words('pomme,banane,orange,fraise,poire,pastèque,pêche,cerise,mangue,datte,figue,grenade,clémentine,framboise,carotte,tomate,pomme de terre,salade,courgette,aubergine,citrouille,olive,eau,viande,soupe,crêpe,glace,confiture,vache,chèvre,poule,dinde,oie,tortue,girafe,baleine,pieuvre,étoile de mer,grenouille,abeille,coccinelle,fourmi,araignée,fleur,feuille,herbe,lune,étoile,pluie,robe,jupe,veste,casquette,écharpe,tête,bouche,langue,main,couverture,armoire,lampe,table,chaise,télévision,porte,fenêtre,clé,horloge,assiette,tasse,gourde,bouteille,cuillère,fourchette,casserole,poêle,serviette,éponge,poubelle,brosse à dents,serviette de bain,brosse à cheveux,baignoire,douche,gomme,règle,colle,peinture,feuille de papier,trousse,craie,voiture,trottinette,moto,ambulance,fusée,balle,poupée,peluche,balançoire,corde à sauter,pâte à modeler,guitare,flûte,maîtresse,maison,école,classe,cour de récréation,plage,mer,forêt,boulangerie,pharmacie,mosquée,gare');
const PLURAL = words('petits pois,pâtes,chaussettes,chaussures,bottes,sandales,chaussons,gants,lunettes,cheveux,yeux,dents,oreilles,joues,épaules,doigts,couches,ciseaux,cubes,petites voitures,bulles de savon');
// Ce qu'on ne compte pas : du pain, de la soupe, de l'eau.
const MASS = words('pain,lait,eau,jus,fromage,poulet,poisson,viande,riz,couscous,soupe,chocolat,miel,beurre,confiture,maïs,brocoli,chou-fleur,salade,raisin,savon,shampoing,dentifrice,colle,peinture,papier toilette,herbe,pâte à modeler');
const COLOURS = words('rouge,bleu,jaune,vert,orange,violet,noir,blanc,marron,rose');
const ONLY_ONE = words('soleil,lune,pluie,mer');
const mute = (word) => /^[aeiouàâéèêëîïôöùûüœ]/i.test(word) || /^(?:h[eéoô]|hi|hu)/i.test(word); // haricot, hamster : h aspiré
const has = (set, card) => set.has(card.fr);
const alone = (card) => inArabic() || (card.cat === 'formes' && has(COLOURS, card));

export function leMot(card) {
  if (alone(card)) return card.fr;
  if (has(PLURAL, card)) return `les ${card.fr}`;
  return mute(card.fr) ? `l’${card.fr}` : `${has(FEMININE, card) ? 'la' : 'le'} ${card.fr}`;
}

export function unMot(card) {
  if (alone(card)) return card.fr;
  if (card.cat === 'corps' || has(ONLY_ONE, card)) return leMot(card);
  if (has(PLURAL, card)) return `des ${card.fr}`;
  if (has(MASS, card) && ['repas', 'legumes', 'fruits', 'hygiene', 'ecole', 'jouets', 'nature'].includes(card.cat)) return mute(card.fr) ? `de l’${card.fr}` : `${has(FEMININE, card) ? 'de la' : 'du'} ${card.fr}`;
  return `${has(FEMININE, card) ? 'une' : 'un'} ${card.fr}`;
}

// C.5 : la taille s'accorde (« la petite fourmi », « les grandes bottes »).
const PLURAL_F = words('pâtes,chaussettes,chaussures,bottes,sandales,lunettes,dents,oreilles,joues,épaules,couches,bulles de savon');
export function leGrand(size, card) {
  if (inArabic()) return `le ${size} ${card.fr}`;
  if (has(PLURAL, card)) return `les ${size}${has(PLURAL_F, card) ? 'e' : ''}s ${card.fr}`;
  return has(FEMININE, card) ? `la ${size}e ${card.fr}` : `le ${size} ${card.fr}`;
}

// C.7 : « Montre celui qui n'est pas un métier » au lieu de « n'est PAS : métiers ».
const GROUP = { fruits: 'un fruit', legumes: 'un légume', repas: 'quelque chose à manger ou à boire', ferme: 'un animal de la ferme', sauvages: 'un animal sauvage', nature: 'dans la nature', vetements: 'un vêtement', corps: 'une partie du corps', maison: 'un objet de la maison', cuisine: 'un objet de la cuisine', hygiene: 'un objet de la salle de bain', ecole: 'un objet de l’école', vehicules: 'un véhicule', jouets: 'un jouet', formes: 'une forme ou une couleur', metiers: 'un métier', lieux: 'un lieu', 'tag-boisson': 'une boisson', 'tag-marin': 'un animal de la mer', 'tag-insecte': 'un insecte', 'tag-ciel': 'dans le ciel', 'tag-meuble': 'un meuble', 'tag-musique': 'un instrument de musique', 'tag-pieds': 'pour les pieds', 'tag-secours': 'un véhicule de secours' };
export const horsGroupe = (group) => (inArabic() || !GROUP[group.id] ? `n’est PAS : ${group.label.toLowerCase()}` : `n’est pas ${GROUP[group.id]}`);

// Une personne au milieu d'une phrase : « le thérapeute », « la maîtresse », « mon frère ou ma sœur », « Papa ».
export function personne(person) {
  if (inArabic()) return person.name;
  if (person.id === 'sibling') return midSister();
  if (person.id === 'therapist' && !profile.psy) return 'le thérapeute';
  return person.name.replace(/^(La|Le|Un|Une) /, (article) => article.toLowerCase());
}
// Lot AL (A10-29) : « de Youssef », « de Yasmine » (y suivi d'une voyelle), mais « d’Yves ».
export const dePersonne = (name) => {
  if (name.startsWith('le ')) return `du ${name.slice(3)}`;
  return /^(?:[aeiouàâäéèêëîïôöùûüœ]|y(?![aeiouàâäéèêëîïôöùûü]))/i.test(name) ? `d’${name}` : `de ${name}`;
};
export const enTete = (text) => text.charAt(0).toUpperCase() + text.slice(1);
