// catalog.js — Méga-catalogue de mots illustrés (300+) pour le mode connecté.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : section-i18n.js (langue de l'enfant).
// API exportée : syllables, syllabesEntendues, syllabeDite, setHiddenConceptSlugs, isConceptHidden, attendSonMot, conceptsForLevel, slug, CATEGORIES, CATALOG, FUNCTIONS, GROUPS,
//   memeCouleur, memeFonction, memeLieu.
// État partagé : les mots masqués par l'adulte dans Parler (hiddenConceptSlugs).
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a11.mjs et les e2e généraux.
// Méga-catalogue de mots illustrés (300+) pour le mode connecté.
import { getActiveLang } from './section-i18n.js';

// Chaque mot : catégorie, lieu, fonction (« sert à… »), couleur, sous-groupe, première lettre, syllabes.
// L'emoji sert d'image de secours ; en ligne, les pictogrammes ARASAAC et les photos Wikipédia le remplacent.

// [mot, emoji, couleur?, fonction?, sous-groupe?, titre Wikipédia?]
// Lot AE : la couleur est celle de l'image montrée (assets/mulberry/index.json). Vide = plusieurs couleurs ou couleur douteuse :
// ces mots ne sont ni la réponse ni un piège d'une question de couleur (Lot AL, A11-03).
const CATS = [
  { id: 'fruits', label: 'un fruit', plural: 'Fruits', place: 'cuisine', fn: 'manger', items: [
    ['pomme', '🍎', 'vert'], ['banane', '🍌', 'jaune'], ['orange', '🍊', 'orange', '', '', 'Orange (fruit)'], ['fraise', '🍓', 'rouge'], ['raisin', '🍇', 'vert'],
    ['poire', '🍐', 'vert'], ['pastèque', '🍉', 'vert'], ['melon', '🍈', 'vert'], ['pêche', '🍑', 'orange', '', '', 'Pêche (fruit)'], ['abricot', '🍑', 'orange'],
    ['cerise', '🍒', 'rouge'], ['citron', '🍋', 'jaune'], ['ananas', '🍍', 'jaune'], ['kiwi', '🥝', 'vert', '', '', 'Kiwi (fruit)'], ['mangue', '🥭', 'vert'],
    ['datte', '🌴', 'marron'], ['figue', '🟣', 'vert'], ['grenade', '🔴', 'rouge', '', '', 'Grenade (fruit)'], ['clémentine', '🍊', 'orange'], ['framboise', '🍓', 'rose'],
  ] },
  { id: 'legumes', label: 'un légume', plural: 'Légumes', place: 'cuisine', fn: 'manger', items: [
    ['carotte', '🥕', 'orange'], ['tomate', '🍅', 'rouge'], ['pomme de terre', '🥔', ''], ['brocoli', '🥦', 'vert'], ['concombre', '🥒', 'vert'],
    ['salade', '🥬', 'vert', '', '', 'Laitue'], ['oignon', '🧅', 'jaune'], ['courgette', '🥒', 'vert'], ['aubergine', '🍆', 'violet'], ['poivron', '🫑', 'rouge'],
    ['petits pois', '🫛', 'vert', '', '', 'Petit pois'], ['haricot', '🫘', 'vert'], ['maïs', '🌽', 'jaune'], ['citrouille', '🎃', 'orange'], ['radis', '🔴', 'rose'],
    ['chou-fleur', '🥦', 'blanc'], ['navet', '🥔', 'blanc'], ['olive', '🫒', 'vert'],
  ] },
  { id: 'repas', label: 'quelque chose à manger', plural: 'Repas et boissons', place: 'cuisine', fn: 'manger', items: [
    ['pain', '🍞', ''], ['lait', '🥛', 'blanc', 'boire', 'boisson'], ['eau', '💧', '', 'boire', 'boisson'], ['jus', '🧃', 'orange', 'boire', 'boisson', 'Jus de fruits'],
    ['yaourt', '🥣', 'bleu'], ['fromage', '🧀', 'jaune'], ['œuf', '🥚', '', '', '', 'Œuf (cuisine)'], ['poulet', '🍗', '', '', '', 'Poulet (viande)'],
    ['poisson', '🐟', 'bleu', '', '', 'Poisson (aliment)'], ['viande', '🥩', ''], ['riz', '🍚', ''], ['pâtes', '🍝', '', '', '', 'Pâtes alimentaires'],
    ['couscous', '🍲', ''], ['soupe', '🥣', ''], ['gâteau', '🍰', 'marron'], ['biscuit', '🍪', 'marron'], ['chocolat', '🍫', 'marron'],
    ['miel', '🍯', 'jaune'], ['beurre', '🧈', 'jaune'], ['crêpe', '🥞', 'jaune'], ['glace', '🍦', '', '', '', 'Crème glacée'], ['confiture', '🍓', 'rouge'],
  ] },
  { id: 'ferme', label: 'un animal de la ferme', plural: 'Animaux de la ferme', place: 'ferme', fn: '', items: [
    ['chat', '🐱', ''], ['chien', '🐶', 'marron'], ['lapin', '🐰', 'marron'], ['cheval', '🐴', 'marron'], ['vache', '🐮', ''],
    ['mouton', '🐑', 'blanc'], ['chèvre', '🐐', 'marron'], ['poule', '🐔', 'marron'], ['coq', '🐓', ''], ['poussin', '🐤', 'jaune'],
    ['canard', '🦆', ''], ['âne', '🫏', ''], ['dinde', '🦃', ''], ['oie', '🪿', 'blanc'], ['cochon', '🐷', 'rose'],
    ['tortue', '🐢', ''], ['oiseau', '🐦', 'marron'], ['poisson rouge', '🐠', ''], ['hamster', '🐹', ''], ['perroquet', '🦜', 'bleu'],
  ] },
  { id: 'sauvages', label: 'un animal sauvage', plural: 'Animaux sauvages', place: 'savane', fn: '', items: [
    ['lion', '🦁', 'jaune'], ['éléphant', '🐘', 'gris'], ['girafe', '🦒', 'jaune'], ['singe', '🐒', 'marron'], ['zèbre', '🦓', ''],
    ['tigre', '🐯', 'orange'], ['ours', '🐻', 'marron'], ['loup', '🐺', 'gris'], ['renard', '🦊', ''], ['crocodile', '🐊', ''],
    ['hippopotame', '🦛', 'gris'], ['rhinocéros', '🦏', 'gris'], ['kangourou', '🦘', 'marron'], ['panda', '🐼', '', '', '', 'Panda géant'], ['chameau', '🐫', ''],
    ['dauphin', '🐬', 'gris', 'nager', 'marin'], ['baleine', '🐋', 'bleu', 'nager', 'marin'], ['requin', '🦈', 'gris', 'nager', 'marin'],
    ['pieuvre', '🐙', 'rouge', 'nager', 'marin'], ['crabe', '🦀', '', 'nager', 'marin'], ['étoile de mer', '⭐', '', 'nager', 'marin'], ['grenouille', '🐸', 'vert', 'nager'],
  ] },
  { id: 'nature', label: 'quelque chose de la nature', plural: 'Insectes et nature', place: 'dehors', fn: '', items: [
    ['papillon', '🦋', 'orange', 'voler', 'insecte'], ['abeille', '🐝', 'jaune', 'voler', 'insecte'], ['coccinelle', '🐞', 'rouge', 'voler', 'insecte'],
    ['fourmi', '🐜', 'rouge', '', 'insecte'], ['escargot', '🐌', ''], ['araignée', '🕷️', 'marron'], ['arbre', '🌳', 'vert'], ['fleur', '🌷', ''],
    ['feuille', '🍃', 'vert', '', '', 'Feuille (botanique)'], ['herbe', '🌱', 'vert'], ['soleil', '☀️', 'jaune', '', 'ciel'], ['lune', '🌙', 'jaune', '', 'ciel'],
    ['étoile', '⭐', 'jaune', '', 'ciel'], ['nuage', '☁️', 'gris', '', 'ciel'], ['pluie', '🌧️', 'gris', '', 'ciel'],
  ] },
  { id: 'vetements', label: 'un vêtement', plural: 'Vêtements', place: 'chambre', fn: 'habiller', items: [
    ['tee-shirt', '👕', 'bleu'], ['pantalon', '👖', 'gris'], ['robe', '👗', 'bleu'], ['jupe', '👗', 'bleu'], ['pull', '🧥', 'vert'],
    ['manteau', '🧥', 'rouge'], ['veste', '🧥', 'marron'], ['pyjama', '👚', 'bleu'], ['chaussettes', '🧦', 'orange'], ['chaussures', '👟', 'gris', '', 'pieds'],
    ['bottes', '👢', 'marron', '', 'pieds'], ['sandales', '🩴', 'marron', '', 'pieds'], ['chaussons', '🥿', 'bleu', '', 'pieds'], ['casquette', '🧢', '', '', 'tete'],
    ['bonnet', '🧶', 'orange', '', 'tete'], ['écharpe', '🧣', 'bleu'], ['gants', '🧤', 'marron'], ['lunettes', '👓', ''], ['sac à dos', '🎒', 'bleu'], ['parapluie', '☂️', 'violet'],
  ] },
  { id: 'corps', label: 'une partie du corps', plural: 'Corps', place: '', fn: '', items: [
    ['tête', '🙆', ''], ['cheveux', '💇', ''], ['yeux', '👀', ''], ['nez', '👃', ''], ['bouche', '👄', ''], ['dents', '🦷', 'blanc'],
    ['langue', '👅', 'rouge'], ['oreilles', '👂', ''], ['visage', '😊', ''], ['cou', '🧣', ''], ['épaules', '🤷', ''], ['bras', '💪', ''],
    ['coude', '💪', ''], ['main', '✋', ''], ['doigts', '🖐️', ''], ['ventre', '🫃', ''], ['genou', '🦵', ''], ['pied', '🦶', ''],
  ] },
  { id: 'maison', label: 'un objet de la maison', plural: 'Maison', place: 'maison', fn: '', items: [
    ['lit', '🛏️', '', 'dormir', 'meuble'], ['oreiller', '🛌', 'blanc', 'dormir'], ['couverture', '🛌', 'rose', 'dormir'], ['armoire', '🚪', 'jaune', 'ranger', 'meuble'],
    ['lampe', '💡', '', 'éclairer'], ['table', '🍽️', 'marron', '', 'meuble'], ['chaise', '🪑', '', 's’asseoir', 'meuble'], ['fauteuil', '🛋️', '', 's’asseoir', 'meuble'],
    ['canapé', '🛋️', 'vert', 's’asseoir', 'meuble'], ['tapis', '🟥', 'violet'], ['télévision', '📺', 'noir', 'regarder'], ['téléphone', '📱', '', 'appeler'],
    ['porte', '🚪', 'vert', 'ouvrir'], ['fenêtre', '🪟', '', 'ouvrir'], ['clé', '🔑', 'orange', 'ouvrir'], ['escalier', '🪜', 'jaune'],
    ['horloge', '🕰️', ''], ['miroir', '🪞', '', 'regarder'], ['rideau', '🪟', 'violet'], ['coussin', '🛋️', ''], ['réfrigérateur', '🧊', 'blanc', '', 'cuisine'], ['four', '🔥', '', 'cuire', 'cuisine'],
  ] },
  { id: 'cuisine', label: 'un objet de la cuisine', plural: 'Cuisine et vaisselle', place: 'cuisine', fn: '', items: [
    ['assiette', '🍽️', 'blanc', 'manger'], ['bol', '🥣', 'gris', 'manger'], ['verre', '🥛', 'blanc', 'boire'], ['tasse', '☕', 'blanc', 'boire'],
    ['gourde', '🧋', 'bleu', 'boire'], ['bouteille', '🍾', 'bleu', 'boire'], ['cuillère', '🥄', 'gris', 'manger'], ['fourchette', '🍴', 'gris', 'manger'],
    ['couteau', '🔪', 'gris', 'couper'], ['casserole', '🍲', 'gris', 'cuire'], ['poêle', '🍳', 'gris', 'cuire', '', 'Poêle (cuisine)'], ['plateau', '🟫', 'marron', 'porter'],
    ['serviette', '🧻', '', 'essuyer'], ['éponge', '🧽', 'jaune', 'laver'], ['poubelle', '🗑️', '', 'jeter'], ['balai', '🧹', 'marron', 'nettoyer'],
  ] },
  { id: 'hygiene', label: 'un objet de la salle de bain', plural: 'Salle de bain', place: 'salle de bain', fn: 'laver', items: [
    ['savon', '🧼', 'rose', 'laver'], ['shampoing', '🧴', 'bleu', 'laver'], ['brosse à dents', '🪥', 'vert', 'brosser'], ['dentifrice', '🧴', 'bleu', 'brosser'],
    ['serviette de bain', '🧺', 'bleu', 'essuyer'], ['gant de toilette', '🧽', 'bleu', 'laver'], ['peigne', '🪮', 'vert', 'coiffer'], ['brosse à cheveux', '🪮', 'rouge', 'coiffer'],
    ['mouchoir', '🤧', '', 'moucher'], ['papier toilette', '🧻', 'blanc', 'essuyer'], ['baignoire', '🛁', '', 'laver'], ['douche', '🚿', '', 'laver'],
    ['lavabo', '🚰', '', 'laver'], ['robinet', '🚰', 'gris', 'laver'], ['couches', '🧷', 'blanc'],
  ] },
  { id: 'ecole', label: 'un objet de l’école', plural: 'École', place: 'école', fn: 'écrire', items: [
    ['crayon', '✏️', 'bleu', 'écrire'], ['stylo', '🖊️', 'bleu', 'écrire'], ['feutre', '🖍️', '', 'dessiner'], ['gomme', '🧽', 'rose', 'effacer'],
    ['taille-crayon', '✏️', 'vert', 'tailler'], ['règle', '📏', 'gris', 'mesurer'], ['ciseaux', '✂️', 'gris', 'couper'], ['colle', '🧴', 'blanc', 'coller'],
    ['pinceau', '🖌️', 'bleu', 'peindre'], ['peinture', '🎨', 'violet', 'peindre'], ['cahier', '📓', '', 'écrire'], ['livre', '📘', 'bleu', 'lire'],
    ['feuille de papier', '📄', '', 'écrire'], ['cartable', '🎒', 'bleu', 'ranger'], ['trousse', '👝', 'violet', 'ranger'], ['tableau', '🟩', 'noir', 'écrire'],
    ['craie', '🖍️', 'blanc', 'écrire'], ['bureau', '🪑', 'jaune', '', 'meuble'],
  ] },
  { id: 'vehicules', label: 'un véhicule', plural: 'Véhicules', place: 'dehors', fn: 'rouler', items: [
    ['voiture', '🚗', 'bleu', 'rouler'], ['bus', '🚌', 'jaune', 'rouler'], ['camion', '🚚', 'blanc', 'rouler'], ['vélo', '🚲', '', 'rouler'],
    ['trottinette', '🛴', '', 'rouler'], ['moto', '🏍️', 'bleu', 'rouler'], ['train', '🚆', 'bleu', 'rouler'], ['tramway', '🚊', 'gris', 'rouler'],
    ['avion', '✈️', 'bleu', 'voler', 'ciel'], ['hélicoptère', '🚁', 'vert', 'voler', 'ciel'], ['bateau', '🚢', 'jaune', 'naviguer', 'mer'], ['voilier', '⛵', '', 'naviguer', 'mer'],
    ['ambulance', '🚑', '', 'rouler', 'secours'], ['camion de pompiers', '🚒', 'rouge', 'rouler', 'secours'], ['tracteur', '🚜', 'vert', 'rouler'], ['fusée', '🚀', '', 'voler', 'ciel'],
  ] },
  { id: 'jouets', label: 'un jouet', plural: 'Jouets et musique', place: 'chambre', fn: 'jouer', items: [
    ['ballon', '⚽', ''], ['balle', '🎾', ''], ['poupée', '🪆', 'rose'], ['peluche', '🧸', 'orange'], ['puzzle', '🧩', 'bleu'],
    ['cubes', '🧱', ''], ['petites voitures', '🏎️', 'rouge'], ['train électrique', '🚂', 'vert'], ['toboggan', '🛝', ''], ['balançoire', '🛝', ''],
    ['cerceau', '⭕', 'rouge'], ['corde à sauter', '🪢', ''], ['bulles de savon', '🫧', 'bleu'], ['pâte à modeler', '🟢', ''],
    ['tambour', '🥁', 'rouge', 'jouer', 'musique'], ['piano', '🎹', '', 'jouer', 'musique'], ['guitare', '🎸', '', 'jouer', 'musique'], ['flûte', '🪈', 'gris', 'jouer', 'musique'],
  ] },
  { id: 'formes', label: 'une couleur ou une forme', plural: 'Couleurs et formes', place: '', fn: '', items: [
    ['rond', '⚪', 'blanc', '', 'forme', 'Cercle'], ['carré', '🟥', 'rouge', '', 'forme', 'Carré'], ['triangle', '🔺', 'rouge', '', 'forme'], ['étoile', '⭐', 'jaune', '', 'forme', 'Étoile (figure)'],
    ['cœur', '❤️', 'rouge', '', 'forme', 'Cœur (symbole)'], ['losange', '🔷', 'bleu', '', 'forme'], ['rouge', '🔴', 'rouge', '', 'couleur', 'Rouge'], ['bleu', '🔵', 'bleu', '', 'couleur', 'Bleu'],
    ['jaune', '🟡', 'jaune', '', 'couleur', 'Jaune'], ['vert', '🟢', 'vert', '', 'couleur', 'Vert'], ['orange', '🟠', 'orange', '', 'couleur', 'Orange (couleur)'], ['violet', '🟣', 'violet', '', 'couleur', 'Violet'],
    ['noir', '⚫', 'noir', '', 'couleur', 'Noir'], ['blanc', '⚪', 'blanc', '', 'couleur', 'Blanc'], ['marron', '🟤', 'marron', '', 'couleur', 'Marron (couleur)'], ['rose', '🌸', 'rose', '', 'couleur', 'Rose (couleur)'],
  ] },
  { id: 'metiers', label: 'un métier', plural: 'Métiers', place: '', fn: '', items: [
    ['docteur', '🧑‍⚕️', 'blanc', '', '', 'Médecin'], ['pompier', '🧑‍🚒', '', '', '', 'Sapeur-pompier'], ['policier', '👮', 'bleu'], ['cuisinier', '🧑‍🍳', 'blanc'],
    ['boulanger', '🥖', ''], ['maîtresse', '👩‍🏫', '', '', '', 'Enseignant'], ['pilote', '🧑‍✈️', '', '', '', 'Pilote d’aéronef'], ['facteur', '📬', ''],
    ['jardinier', '🧑‍🌾', ''], ['coiffeur', '💇', ''], ['dentiste', '🦷', ''], ['peintre', '🧑‍🎨', '', '', '', 'Artiste peintre'],
    ['mécanicien', '🧑‍🔧', 'bleu'], ['astronaute', '🧑‍🚀', ''],
  ] },
  { id: 'lieux', label: 'un lieu', plural: 'Lieux', place: '', fn: '', items: [
    ['maison', '🏠', ''], ['école', '🏫', ''], ['classe', '🧑‍🏫', ''], ['cour de récréation', '🛝', ''], ['parc', '🌳', ''], ['plage', '🏖️', ''], ['mer', '🌊', 'bleu'],
    ['forêt', '🌲', 'vert'], ['supermarché', '🛒', ''], ['boulangerie', '🥖', ''], ['pharmacie', '💊', 'vert'], ['hôpital', '🏥', ''], ['mosquée', '🕌', ''], ['gare', '🚉', ''],
  ] },
];

// Lot AL (A11-05, A10-32) : le lieu d'un mot, quand ce n'est pas celui de sa catégorie. Vide = on le trouve à plusieurs endroits (un chat
// vit à la ferme et dans la maison, le dauphin ne vit pas dans la savane) : ni la réponse ni un piège d'une question de lieu.
const LIEUX = {
  lit: 'chambre', oreiller: 'chambre', couverture: 'chambre', armoire: 'chambre', réfrigérateur: 'cuisine', four: 'cuisine',
  toboggan: 'dehors', balançoire: 'dehors',
  ...Object.fromEntries(['chat', 'chien', 'hamster', 'poisson rouge', 'perroquet', 'tortue', 'oiseau',
    'singe', 'tigre', 'ours', 'loup', 'renard', 'crocodile', 'kangourou', 'panda', 'chameau', 'grenouille',
    'dauphin', 'baleine', 'requin', 'pieuvre', 'crabe', 'étoile de mer',
    'sac à dos', 'parapluie', 'ballon', 'balle', 'cerceau', 'corde à sauter', 'bulles de savon'].map((fr) => [fr, ''])),
};
// Lot AL (A11-21) : ce que le mot fait ou sert à faire en plus de sa fonction principale. L'oiseau vole, même si ce n'est pas écrit.
const FAIT_AUSSI = {
  oiseau: ['voler'], perroquet: ['voler'], canard: ['voler', 'nager'], oie: ['voler', 'nager'],
  poisson: ['nager'], 'poisson rouge': ['nager'], tortue: ['nager'], crocodile: ['nager'], hippopotame: ['nager'],
  crayon: ['dessiner'], stylo: ['dessiner'], feutre: ['écrire'], craie: ['dessiner'], pinceau: ['dessiner'], peinture: ['dessiner'],
  'feuille de papier': ['dessiner'], cahier: ['dessiner'], tableau: ['dessiner'],
  bol: ['boire'], couteau: ['manger'], lit: ['s’asseoir'], canapé: ['dormir'], fauteuil: ['dormir'],
  éponge: ['essuyer'], 'gant de toilette': ['essuyer'], mouchoir: ['essuyer'], 'serviette de bain': ['laver'],
  'brosse à dents': ['laver'], dentifrice: ['laver'], 'sac à dos': ['ranger'], ballon: ['rouler'], balle: ['rouler'],
  'petites voitures': ['rouler'], 'train électrique': ['rouler'], voiture: ['jouer'], vélo: ['jouer'], trottinette: ['jouer'],
};
// Lieux où l'on trouve souvent les mêmes choses : jamais un piège l'un pour l'autre.
const LIEUX_PROCHES = {
  cuisine: ['maison', 'salle de bain'], 'salle de bain': ['maison', 'cuisine'], chambre: ['maison', 'salle de bain', 'école'],
  maison: ['cuisine', 'chambre', 'salle de bain', 'école'], école: ['maison', 'chambre'],
  ferme: ['dehors', 'cuisine'], savane: ['dehors'], dehors: ['ferme', 'savane'],
};
// Ce mot répond-il (ou peut-il répondre) à la question ? Alors il n'est jamais un piège.
export const memeCouleur = (couleur, mot) => !mot.color || mot.color === couleur;
export const memeFonction = (fn, mot) => mot.fn === fn || mot.aussi.includes(fn);
export const memeLieu = (lieu, mot) => !mot.place || mot.place === lieu || (LIEUX_PROCHES[lieu] || []).includes(mot.place);

export const slug = (text) => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// 11.07 (réponse 38) : une seule règle pour toute la liste, les syllabes écrites comme à l'école.
//   - le « e » de la fin compte avec sa consonne : man-gue, pom-me, ta-ble ; après une voyelle il ne compte pas : fu-sée, roues ;
//   - deux consonnes se séparent (pas-tè-que, bal-lon), sauf celles qui se disent ensemble : ch, gn, br, bl… (é-char-pe, ta-ble) ;
//   - deux voyelles qui se disent l'une après l'autre se séparent : nu-a-ge, ma-ïs, tri-an-gle ; pas « ou, oi, ion, ier, ui » (ca-mion) ;
//   - un « y » entre deux voyelles commence une syllabe : cra-yon ;
//   - un mot composé : chaque morceau est coupé (tail-le-cra-yon).
const V = 'aeiouyàâäéèêëîïôöùûüœ';
const ENSEMBLE = /[bcfgkpz]l|[bcdfgkptv]r|(?:ch|ph|th)[lr]/;
// Dans ces deux modèles, V est une voyelle et E deux consonnes dites ensemble. Le premier : « tri-an-gle ». Le second : tout le reste.
const SYLLABE = new RegExp([
  /(?:E)i(?=[V])(?!es?$)/,
  /(?:E|ch|ph|th|gn|qu(?=[V])|gu(?=[eéèêiîy])|y(?=[V])|[^V])?(?:i?(?:eau|œu|(?:ou|eu)i(?=l)|[ae]u|[aeo]y(?![V])|o[uùûiîê]|[ae][iî]|ui)|i[aàâeéèêoôu]|[V])(?:e(?=s?$))?/,
].map((r) => r.source.replaceAll('V', V).replaceAll('E', ENSEMBLE.source)).join('|'), 'g');
const MUETTE = new RegExp(/^(?:qu|gu|[^V])+es?$/.source.replace('V', V));
const morceaux = (word) => word.toLowerCase().split(/[ -]+/);
const couper = (mot) => {
  const debuts = [...mot.matchAll(SYLLABE)].map((m) => m.index);
  return debuts.length < 2 ? [mot] : debuts.map((d, i) => mot.slice(i ? d : 0, debuts[i + 1]));
};
export const syllables = (word) => morceaux(word).flatMap(couper);
// Les syllabes qu'on entend : sans celle du « e » muet de la fin (« ba-na-ne » : trois écrites, deux entendues).
export const syllabesEntendues = (word) => morceaux(word).map(couper)
  .reduce((n, s) => n + s.length - (s.length > 1 && MUETTE.test(s.at(-1)) ? 1 : 0), 0);
// Ce que la voix dit pour chaque morceau : « pâ-tes » se dit « te » (« tes » donnait « pâté »), « ce-ri-se » se dit « ze »,
// et « feuil-le » se dit « ye ». Les syllabes arabes sont dites telles quelles.
export function syllabeDite(liste, i) {
  const [avant, s] = [String(liste[i - 1] || '').toLowerCase(), liste[i]];
  if (!avant) return s;
  const dite = i === liste.length - 1 && MUETTE.test(s) ? s.replace(/s$/, '') : s;
  if (avant.endsWith('il') && dite.startsWith('l')) return `y${dite.slice(1)}`;
  return dite[0] === 's' && [avant.at(-1), dite[1]].every((c) => V.includes(c)) ? `z${dite.slice(1)}` : dite;
}

export const CATEGORIES = CATS.map(({ items, ...c }) => c);

// Un même mot dans deux catégories (« orange » fruit et couleur) reçoit un identifiant distinct.
const usedIds = new Set();
const uniqueId = (fr, cat) => {
  const base = slug(fr);
  const id = usedIds.has(base) ? `${cat}-${base}` : base;
  usedIds.add(id);
  return id;
};

export const CATALOG = CATS.flatMap((c) => c.items.map(([fr, emoji, color = '', fn = '', tag = '', wiki = '']) => ({
  id: uniqueId(fr, c.id), fr, emoji, cat: c.id, catLabel: c.label, catPlural: c.plural, place: LIEUX[fr] ?? c.place,
  fn: fn || c.fn, aussi: FAIT_AUSSI[fr] || [], color, tag, wiki: wiki || fr.charAt(0).toUpperCase() + fr.slice(1),
  letter: fr.normalize('NFD').charAt(0).toUpperCase(), syllables: syllables(fr),
})));

// === [DEBUT MODIF v10.9-lot-A : Pépite 2 — Filtrage des mots masqués dans Parler pour les jeux] ===
let hiddenConceptSlugs = new Set();

export function setHiddenConceptSlugs(slugsOrSet) {
  hiddenConceptSlugs = new Set(Array.from(slugsOrSet || [], (s) => slug(s)));
}

export function isConceptHidden(concept) {
  if (!concept) return false;
  if (concept.hidden === true) return true;
  const s = slug(concept.fr || concept.label || concept.id || '');
  return Boolean(s && hiddenConceptSlugs.has(s)) || attendSonMot(concept);
}
// 11.07 (réponse 8) : le mot « joues » (😊), qui disait « لعب » (jeu), est devenu « visage » : « وجه » en darija, avec son son d'Achird.
// Un mot écrit dans cette liste n'est proposé par aucun jeu en darija tant que son son n'est pas livré.
// 11.19 : « triangle ». Aziz a refusé son ancien son le 30/12/2026. Il revient avec le nouveau : l'enlever d'ici et de tools/attendent-leur-son.mjs.
const ATTENDENT_LEUR_SON = new Set(['triangle']);
export const attendSonMot = (concept) => getActiveLang() === 'dr' && ATTENDENT_LEUR_SON.has(slug(concept?.fr || concept?.id || ''));
// === [FIN MODIF v10.9-lot-A] ===

// Les mots les plus quotidiens d'abord : les petits niveaux tirent dans le début de chaque catégorie.
export function conceptsForLevel(share, filter = () => true) {
  const raw = CATS.flatMap((c) => {
    const n = Math.max(3, Math.ceil(c.items.length * share));
    return CATALOG.filter((x) => x.cat === c.id).slice(0, n);
  }).filter(filter);
  // === [DEBUT MODIF v10.9-lot-A : Pépite 2 — Exclure les cartes masquées sans jamais vider l'écran] ===
  const visible = raw.filter((c) => !isConceptHidden(c));
  return visible.length > 0 ? visible : raw.slice(0, 1);
  // === [FIN MODIF v10.9-lot-A] ===
}

// Fonctions (« sert à… ») et sous-groupes utilisés par le tri et les consignes.
export const FUNCTIONS = [
  ['manger', 'Sert à manger'], ['boire', 'Sert à boire'], ['couper', 'Sert à couper'], ['écrire', 'Sert à écrire'], ['dessiner', 'Sert à dessiner'],
  ['laver', 'Sert à laver'], ['brosser', 'Sert à brosser les dents'], ['coiffer', 'Sert à se coiffer'], ['essuyer', 'Sert à essuyer'], ['dormir', 'Sert à dormir'],
  ['s’asseoir', 'Sert à s’asseoir'], ['ouvrir', 'Sert à ouvrir'], ['rouler', 'Sert à rouler'], ['voler', 'Vole dans le ciel'], ['naviguer', 'Va sur l’eau'],
  ['cuire', 'Sert à cuire'], ['peindre', 'Sert à peindre'], ['ranger', 'Sert à ranger'], ['jouer', 'Sert à jouer'], ['nager', 'Nage dans l’eau'],
].map(([id, label]) => ({ id, label, items: CATALOG.filter((c) => c.fn === id) })).filter((f) => f.items.length >= 2);

export const GROUPS = [
  ...CATEGORIES.map((c) => ({ id: c.id, label: c.plural, items: CATALOG.filter((x) => x.cat === c.id) })),
  ...[['boisson', 'Boissons'], ['marin', 'Animaux de la mer'], ['insecte', 'Insectes'], ['ciel', 'Dans le ciel'], ['meuble', 'Meubles'],
    ['musique', 'Instruments de musique'], ['pieds', 'Pour les pieds'], ['secours', 'Véhicules de secours']]
    .map(([tag, label]) => ({ id: `tag-${tag}`, label, items: CATALOG.filter((x) => x.tag === tag) })),
].filter((g) => g.items.length >= 2);
