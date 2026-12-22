// catalog.js — Méga-catalogue de mots illustrés (300+) pour le mode connecté.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : aucune.
// API exportée : syllables, setHiddenConceptSlugs, isConceptHidden, conceptsForLevel, slug, CATEGORIES, CATALOG, conceptById, FUNCTIONS, GROUPS…
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// Méga-catalogue de mots illustrés (300+) pour le mode connecté.
// Chaque mot : catégorie, lieu, fonction (« sert à… »), couleur, sous-groupe, première lettre, syllabes.
// L'emoji sert d'image de secours ; en ligne, les pictogrammes ARASAAC et les photos Wikipédia le remplacent.

// [mot, emoji, couleur?, fonction?, sous-groupe?, titre Wikipédia?]
// Lot AE : la couleur est celle de l'image montrée (assets/mulberry/index.json). Vide = plusieurs couleurs ou couleur douteuse.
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
    ['tortue', '🐢', ''], ['oiseau', '🐦', 'marron'], ['poisson rouge', '🐠', 'orange'], ['hamster', '🐹', ''], ['perroquet', '🦜', 'bleu'],
  ] },
  { id: 'sauvages', label: 'un animal sauvage', plural: 'Animaux sauvages', place: 'savane', fn: '', items: [
    ['lion', '🦁', 'jaune'], ['éléphant', '🐘', 'gris'], ['girafe', '🦒', 'jaune'], ['singe', '🐒', 'marron'], ['zèbre', '🦓', ''],
    ['tigre', '🐯', 'orange'], ['ours', '🐻', 'marron'], ['loup', '🐺', 'gris'], ['renard', '🦊', ''], ['crocodile', '🐊', ''],
    ['hippopotame', '🦛', 'gris'], ['rhinocéros', '🦏', 'gris'], ['kangourou', '🦘', 'marron'], ['panda', '🐼', '', '', '', 'Panda géant'], ['chameau', '🐫', ''],
    ['dauphin', '🐬', 'gris', 'nager', 'marin'], ['baleine', '🐋', 'bleu', 'nager', 'marin'], ['requin', '🦈', 'gris', 'nager', 'marin'],
    ['pieuvre', '🐙', 'rouge', 'nager', 'marin'], ['crabe', '🦀', 'orange', 'nager', 'marin'], ['étoile de mer', '⭐', '', 'nager', 'marin'], ['grenouille', '🐸', 'vert', 'nager'],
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
    ['langue', '👅', 'rose'], ['oreilles', '👂', ''], ['joues', '😊', ''], ['cou', '🧣', ''], ['épaules', '🤷', ''], ['bras', '💪', ''],
    ['coude', '💪', ''], ['main', '✋', ''], ['doigts', '🖐️', ''], ['ventre', '🫃', ''], ['genou', '🦵', ''], ['pied', '🦶', ''],
  ] },
  { id: 'maison', label: 'un objet de la maison', plural: 'Maison', place: 'maison', fn: '', items: [
    ['lit', '🛏️', '', 'dormir', 'meuble'], ['oreiller', '🛌', 'blanc', 'dormir'], ['couverture', '🛌', 'rose', 'dormir'], ['armoire', '🚪', 'jaune', 'ranger', 'meuble'],
    ['lampe', '💡', '', 'éclairer'], ['table', '🍽️', 'marron', '', 'meuble'], ['chaise', '🪑', '', 's’asseoir', 'meuble'], ['fauteuil', '🛋️', '', 's’asseoir', 'meuble'],
    ['canapé', '🛋️', 'vert', 's’asseoir', 'meuble'], ['tapis', '🟥', 'violet'], ['télévision', '📺', 'noir', 'regarder'], ['téléphone', '📱', '', 'appeler'],
    ['porte', '🚪', 'vert', 'ouvrir'], ['fenêtre', '🪟', '', 'ouvrir'], ['clé', '🔑', 'orange', 'ouvrir'], ['escalier', '🪜', 'jaune'],
    ['horloge', '🕰️', ''], ['miroir', '🪞', '', 'regarder'], ['rideau', '🪟', 'violet'], ['coussin', '🛋️', 'orange'], ['réfrigérateur', '🧊', 'blanc', '', 'cuisine'], ['four', '🔥', '', 'cuire', 'cuisine'],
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
    ['trottinette', '🛴', '', 'rouler'], ['moto', '🏍️', 'bleu', 'rouler'], ['train', '🚆', 'bleu', 'rouler'], ['tramway', '🚊', 'bleu', 'rouler'],
    ['avion', '✈️', 'bleu', 'voler', 'ciel'], ['hélicoptère', '🚁', 'vert', 'voler', 'ciel'], ['bateau', '🚢', 'jaune', 'naviguer', 'mer'], ['voilier', '⛵', '', 'naviguer', 'mer'],
    ['ambulance', '🚑', '', 'rouler', 'secours'], ['camion de pompiers', '🚒', 'rouge', 'rouler', 'secours'], ['tracteur', '🚜', 'vert', 'rouler'], ['fusée', '🚀', '', 'voler', 'ciel'],
  ] },
  { id: 'jouets', label: 'un jouet', plural: 'Jouets et musique', place: 'chambre', fn: 'jouer', items: [
    ['ballon', '⚽', ''], ['balle', '🎾', ''], ['poupée', '🪆', 'rose'], ['peluche', '🧸', 'orange'], ['puzzle', '🧩', 'bleu'],
    ['cubes', '🧱', ''], ['petites voitures', '🏎️', 'rouge'], ['train électrique', '🚂', 'vert'], ['toboggan', '🛝', ''], ['balançoire', '🛝', ''],
    ['cerceau', '⭕', 'rouge'], ['corde à sauter', '🪢', ''], ['bulles de savon', '🫧', 'vert'], ['pâte à modeler', '🟢', ''],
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
    ['boulanger', '🥖', ''], ['maîtresse', '👩‍🏫', '', '', '', 'Enseignant'], ['pilote', '🧑‍✈️', 'bleu', '', '', 'Pilote d’aéronef'], ['facteur', '📬', ''],
    ['jardinier', '🧑‍🌾', ''], ['coiffeur', '💇', ''], ['dentiste', '🦷', ''], ['peintre', '🧑‍🎨', '', '', '', 'Artiste peintre'],
    ['mécanicien', '🧑‍🔧', 'bleu'], ['astronaute', '🧑‍🚀', ''],
  ] },
  { id: 'lieux', label: 'un lieu', plural: 'Lieux', place: '', fn: '', items: [
    ['maison', '🏠', ''], ['école', '🏫', ''], ['classe', '🧑‍🏫', ''], ['cour de récréation', '🛝', ''], ['parc', '🌳', ''], ['plage', '🏖️', ''], ['mer', '🌊', 'bleu'],
    ['forêt', '🌲', 'vert'], ['supermarché', '🛒', ''], ['boulangerie', '🥖', ''], ['pharmacie', '💊', 'vert'], ['hôpital', '🏥', ''], ['mosquée', '🕌', ''], ['gare', '🚉', ''],
  ] },
];

export const slug = (text) => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Découpage en syllabes écrites (approximatif, suffisant pour des mots courts) :
// coupe avant une consonne seule entre deux voyelles (ba-nane), et entre deux consonnes (pas-tèque)
// sauf les groupes qui restent ensemble (fr, bl, ch, gn…). Un « e » final muet reste avec la syllabe d'avant.
const VOWELS = 'aeiouyàâäéèêëîïôöùûüœ';
const KEEP = ['bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'pl', 'pr', 'tr', 'vr', 'ch', 'ph', 'gn', 'th', 'qu', 'gu'];
const isV = (c) => VOWELS.includes(c);

export function syllables(word) {
  const w = word.toLowerCase();
  if (w.includes(' ') || w.includes('-')) return w.split(/[ -]+/);
  const cuts = [];
  for (let i = 1; i < w.length - 1; i += 1) {
    if (isV(w[i]) || !isV(w[i - 1])) continue;
    // w[i] est une consonne qui suit une voyelle : on regarde le groupe de consonnes
    let j = i;
    while (j < w.length && !isV(w[j])) j += 1;
    if (j >= w.length) break; // consonnes finales : pas de coupe
    const group = w.slice(i, j);
    let cut = i;
    if (group.length === 2 && !KEEP.includes(group)) cut = i + 1;
    if (group.length >= 3) cut = KEEP.includes(group.slice(-2)) ? j - 2 : j - 1;
    cuts.push(cut);
    i = j - 1;
  }
  const parts = [];
  let start = 0;
  for (const cut of cuts) { parts.push(w.slice(start, cut)); start = cut; }
  parts.push(w.slice(start));
  // « e » final muet (po-mme → pomme) : on le rattache à la syllabe d'avant
  if (parts.length > 1 && /^[^aeiouyàâäéèêëîïôöùûüœ]*e[s]?$/.test(parts[parts.length - 1]) && !w.endsWith('é')) {
    const last = parts.pop();
    parts[parts.length - 1] += last;
  }
  return parts;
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
  id: uniqueId(fr, c.id), fr, emoji, cat: c.id, catLabel: c.label, catPlural: c.plural, place: c.place,
  fn: fn || c.fn, color, tag, wiki: wiki || fr.charAt(0).toUpperCase() + fr.slice(1),
  letter: fr.normalize('NFD').charAt(0).toUpperCase(), syllables: syllables(fr),
})));

export const conceptById = (id) => CATALOG.find((c) => c.id === id) || null;

// === [DEBUT MODIF v10.9-lot-A : Pépite 2 — Filtrage des mots masqués dans Parler pour les jeux] ===
let hiddenConceptSlugs = new Set();

export function setHiddenConceptSlugs(slugsOrSet) {
  hiddenConceptSlugs = new Set(Array.from(slugsOrSet || [], (s) => slug(s)));
}

export function isConceptHidden(concept) {
  if (!concept) return false;
  if (concept.hidden === true) return true;
  const s = slug(concept.fr || concept.label || concept.id || '');
  return Boolean(s && hiddenConceptSlugs.has(s));
}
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

export const COLORS = ['rouge', 'jaune', 'vert', 'bleu', 'orange', 'blanc', 'marron', 'rose', 'violet', 'noir', 'gris'];
