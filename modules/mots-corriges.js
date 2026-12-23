// mots-corriges.js — Lots AJ et AK : anciens mots darija de départ, remplacés par ceux d'Aziz.
// Dépendances : game-words-dr.js, word-key.js, idb-crypto.js.
// API exportée : MOTS_CORRIGES, corrigerMots, CARTES_RENOMMEES, ancienNom, motRenomme.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ak.mjs, tools/test-lot-al-a03.mjs, tools/test-reponses-s.mjs, tools/e2e/lot-aj-lettres.spec.mjs.
// Une carte déjà rangée sur le téléphone garde son ancien mot, alors que les jeux disent le nouveau. Elle est corrigée à l'ouverture.
// Seulement si son français, son latin et son arabe sont ceux de départ : une carte changée par la famille n'est jamais touchée.
// Lot AL (A03-36) : une voix enregistrée par le parent est un changement de la famille : elle dit l'ancien mot, la carte le garde.
import { GAME_WORDS_DR } from './game-words-dr.js';
import { normWord } from './word-key.js';
import { ILLISIBLE } from './idb-crypto.js';

// [identifiant, français, ancien latin, ancien arabe]. Le nouveau mot vient de la liste des jeux : une seule source.
// Une phrase, absente des jeux, écrit aussi son nouveau latin et son nouvel arabe.
const ANCIENS = [
  ['w-lieux-tunnel', 'Tunnel', 'Tunnel', 'التونيل'],
  ['c-actions-sauter', 'Sauter', 'N9fez', 'نقفز'],
  ['w-actions-sauter', 'Sauter', 'N9fez', 'نقفز'],
  ['w-actions-casser', 'Casser', 'Nhbes', 'نحطم'],
  ['w-personnes-maitresse', 'Maîtresse', 'Lmo3allima', 'المعلمة'],
  ['w-animaux-coq', 'Coq', 'Dik', 'ديك'],
  ['w-animaux-dauphin', 'Dauphin', 'Dolfin', 'دولفين'],
  ['w-animaux-crabe', 'Crabe', 'Srtan', 'سرطان'],
  ['w-animaux-escargot', 'Escargot', 'Babbouch', 'بابوش'],
  ['w-animaux-araignee', 'Araignée', '3ankbout', 'عنكبوت'],
  ['w-animaux-loup', 'Loup', 'Dib', 'ذيب'],
  ['w-animaux-coccinelle', 'Coccinelle', 'Coccinelle', 'كوكسينيل'],
  ['w-manger-cerise', 'Cerise', '7abb lmlouk', 'حب الملوك'],
  ['w-manger-mangue', 'Mangue', 'Manga', 'مانجا'],
  ['w-manger-pates', 'Pâtes', 'Pâtes', 'بات'],
  ['w-manger-salade', 'Salade', 'Salada', 'سلاطة'],
  ['w-manger-poulet', 'Poulet', 'Djaj', 'دجاج'],
  ['w-manger-aubergine', 'Aubergine', 'Boudenjel', 'بوضنجل'],
  ['w-manger-citrouille', 'Citrouille', 'Gar3a', 'قرعة'],
  ['w-jouer-peinture', 'Peinture', 'Sbagha', 'صباغة'],
  ['w-jouer-pate-a-modeler', 'Pâte à modeler', 'Pâte', 'عجينة'],
  ['w-jouer-velo', 'Vélo', 'Bisklit', 'بيسكليت'],
  ['w-jouer-piano', 'Piano', 'Piano', 'بيانو'],
  ['w-jouer-guitare', 'Guitare', 'Gitar', 'غيتار'],
  ['w-jouer-toboggan', 'Toboggan', 'Toboggan', 'توبوغان'],
  ['w-decrire-triangle', 'Triangle', 'Muthallath', 'مثلث'],
  ['w-hygiene-papier-toilette', 'Papier toilette', 'Papier', 'ورق التواليت'],
  ['w-hygiene-poubelle', 'Poubelle', 'Poubelle', 'بويبل'],
  ['w-hygiene-ciseaux', 'Ciseaux', 'M9ass', 'مقاص'],
  ['w-vetements-sandales', 'Sandales', 'Sandales', 'صندل'],
  ['w-vetements-pyjama', 'Pyjama', 'Pyjama', 'بيجاما'],
  ['w-vetements-pull', 'Pull', 'Pull', 'پول'],
  ['w-vetements-veste', 'Veste', 'Veste', 'فيست'],
  ['w-vetements-jupe', 'Jupe', 'Jupe', 'جيب'],
  ['w-vetements-casquette', 'Casquette', 'Casquette', 'كاسكيط'],
  ['w-vetements-gants', 'Gants', 'Gants', 'قفافن'],
  ['w-vetements-lunettes', 'Lunettes', 'Nwader', 'نواضر'],
  ['w-vetements-parapluie', 'Parapluie', 'Parapluie', 'بارابلي'],
  ['w-maison-escalier', 'Escalier', 'Draj', 'درج'],
  ['w-maison-couverture', 'Couverture', 'Ghatta', 'غطا'],
  ['w-maison-armoire', 'Armoire', 'Armoire', 'أرموان'],
  ['w-maison-rideau', 'Rideau', 'Rideau', 'ريدو'],
  ['w-maison-lampe', 'Lampe', 'Lampe', 'لامب'],
  ['w-maison-refrigerateur', 'Réfrigérateur', 'Frigo', 'فريجو'],
  ['w-maison-four', 'Four', 'Four', 'فور'],
  ['w-maison-casserole', 'Casserole', 'Casserole', 'كاصطرو'],
  ['w-maison-bol', 'Bol', 'Bol', 'بول'],
  ['w-maison-tasse', 'Tasse', 'Tassa', 'طاسة'],
  ['w-maison-balai', 'Balai', 'Chita', 'شيتة'],
  ['w-maison-bouteille', 'Bouteille', 'Bouteille', 'بوطاي'],
  ['w-ecole-classe', 'Classe', 'Classe', 'كلاس'],
  ['w-ecole-tableau', 'Tableau', 'Tableau', 'طابلو'],
  ['w-ecole-gomme', 'Gomme', 'Gomme', 'گوم'],
  ['w-ecole-taille-crayon', 'Taille-crayon', 'Taille-crayon', 'طي كرايون'],
  ['w-ecole-regle', 'Règle', 'Règle', 'ريگل'],
  ['w-nature-nuage', 'Nuage', 'S7ab', 'سحاب'],
  ['w-nature-herbe', 'Herbe', '3chb', 'عشب'],
  ['w-transport-bateau', 'Bateau', 'Babor', 'بابور'],
  ['w-transport-camion', 'Camion', 'Camion', 'كاميون'],
  ['w-transport-ambulance', 'Ambulance', 'Ambulance', 'أمبولانس'],
  ['w-lieux-pharmacie', 'Pharmacie', 'Pharmacie', 'الفارماسيان'],
  ['w-lieux-gare', 'Gare', 'Gare', 'الگار'],
  ['w-outils-pinceau', 'Pinceau', 'Pinceau', 'بانسو'],
  ['w-manger-aubergine', 'Aubergine', 'Bidnjal', 'باذنجان'],
  ['c-jouer-dessin-anime', 'Dessin animé', 'Rassoum', 'رسوم'],
  ['c-jouer-poupee', 'Poupée', 'Mouna', 'مونة'],
  ['c-jouer-balancoire', 'Balançoire', 'Jelloula', 'جلولة'],
  ['c-personnes-maitresse', 'Maîtresse', 'Lmo3allima', 'المعلمة'],
  ['c-besoins-calin', 'Câlin', 'Tbou9a', 'تبوقة'],
  ['c-pack-cartable', 'Cartable', 'Chkara', 'شكارة'],
  ['c-pack-tableau', 'Tableau', 'Sabboura', 'سبورة'],
  ['c-pack-colle', 'Colle', 'Lsaq', 'لصاق'],
  ['c-pack-gomme', 'Gomme', 'Memsaha', 'ممسحة'],
  ['c-pack-mouchoir', 'Mouchoir', 'Kliniks', 'كلينيكس'],
  ['c-pack-couscous', 'Couscous', 'Ksksou', 'كسكسو'],
  ['c-pack-poulet', 'Poulet', 'Djaj', 'دجاج'],
  ['c-pack-pates', 'Pâtes', 'Les pâtes', 'ليباط'],
  ['c-pack-toboggan', 'Toboggan', 'Toboggan', 'زحليقة'],
  ['c-pack-pate-modeler', 'Pâte à modeler', '3jina', 'عجينة اللعب'],
  ['c-pack-puzzle', 'Puzzle', 'Puzzle', 'بازل'],
  ['c-pack-bulles', 'Bulles de savon', 'Bwawaq', 'فقاعات الصابون'],
  ['c-pack-supermarche', 'Supermarché', 'Marjane / Souq', 'سوبرمارشي'],
  ['w-personnes-mamie', 'Mamie', 'Mima', 'ميمة'],
  ['w-besoins-toilettes', 'Toilettes', 'Bit lma', 'بيت الما'],
  ['w-besoins-dormir', 'Dormir', 'N3es', 'نعس'],
  ['w-besoins-calme', 'Calme', 'Hdou2', 'هدوء'],
  ['w-base-assez', 'Assez', 'Kafi', 'كافي'],
  ['w-base-moi-aussi', 'Moi aussi', 'Ana tani', 'أنا تاني'],
  ['w-base-celui-la', 'Celui-là', 'Dak', 'داك'],
  ['w-base-je-veux-encore', 'Je veux encore', 'Bghit zid', 'بغيت زيد'],
  ['w-base-plus-tard', 'Plus tard', 'Mba3d', 'مبعد'],
  ['w-base-encore-un-peu', 'Encore un peu', 'Chwiya zid', 'شوية زيد'],
  ['w-personnes-grands-parents', 'Grands-parents', 'Jeddi w mima', 'جدي وميمة'],
  ['w-metiers-caissier', 'Caissier', 'Kassay', 'كاصّي'],
  ['w-animaux-pingouin', 'Pingouin', 'Pingwin', 'بنغوين'],
  ['w-besoins-chaleur', 'Chaleur', 'Skhana', 'سخانة'],
  ['w-besoins-silence', 'Silence', 'Sokout', 'سكوت'],
  ['w-besoins-attention', 'Attention', 'Intibah', 'انتباه'],
  ['w-besoins-pause', 'Pause', 'Reste', 'ريست'],
  ['w-besoins-promenade', 'Promenade', 'Tmour', 'تمشور'],
  ['c-personnes-mamie', 'Mamie', 'Mima', 'ميمة'],
  ['c-besoins-toilettes', 'Toilettes', 'Bit lma', 'بيت الما'],
  ['c-besoins-dormir', 'Dormir', 'N3es', 'نعس'],
  ['c-besoins-calme', 'Calme', 'Hdou2', 'هدوء'],
  ['c-actions-dormir', 'Dormir', 'N3es', 'نعس'],
  ['c-pack-ecouter-maitresse', 'Écouter la maîtresse', 'Nsme3 l-mo3allima', 'نسمع للمعلمة', 'Nsme3 l-oustada', 'نسمع للأستاذة'],
  // Aziz, 23/12 : « Do = الضو », « دوا = الدوا », « Fakhour ».
  ['w-besoins-lumiere', 'Lumière', 'Daw', 'ضو'],
  ['c-pack-medicament', 'Médicament / Sirop', 'Dwa', 'دوا', 'Ddwa', 'الدوا'],
  ['c-emotions-fier', 'Fier', 'Fekhour', 'فخور'],
  ['w-emotions-fier', 'Fier', 'Fekhour', 'فخور'],
];
export const MOTS_CORRIGES = ANCIENS.map(([id, fr, dr, ar, latin, arabe]) => { const [neufAr, neufDr] = arabe ? [arabe, latin] : GAME_WORDS_DR[normWord(fr)]; return { id, fr, de: [dr, ar], vers: [neufDr, neufAr] }; });

const voixDeLaFamille = (card) => Boolean(card.audios?.dr || card.audioDr);

// 11.07 (réponse 10) : ici, c'est le mot français qui change : « عطيني » veut dire « Donne-moi ». L'identifiant, la darija, la photo, le journal et
// les objectifs restent. Une carte avec une voix de la famille (toutes langues) ou une phrase écrite par elle garde « Donner ».
export const CARTES_RENOMMEES = [{ ids: ['c-actions-donner', 'w-actions-donner'], de: ['Donner', '3tini', 'عطيني'], fr: 'Donne-moi' }];
const renommee = (id) => CARTES_RENOMMEES.find((mot) => mot.ids.includes(id));
export const ancienNom = (id, fr) => renommee(id)?.de[0] === fr;
// Le lexique livré écrit encore « Donner » tant qu'il n'est pas refait par tools/import-lexique.mjs (il lui faut la liste privée des prénoms).
export const motRenomme = (word) => (ancienNom(word?.wordId, word?.fr) ? { ...word, fr: renommee(word.wordId).fr } : word);
const aLaFamille = (card) => Boolean(card[ILLISIBLE] || card.audioFr || card.audioDr || card.sayFr || card.sayAr || card.sub) || Object.values(card.audios || {}).some(Boolean);
function renommer(card) {
  const mot = renommee(card.id);
  if (!mot || card.fr !== mot.de[0] || card.dr !== mot.de[1] || card.ar !== mot.de[2] || aLaFamille(card)) return null;
  const { lexicon } = card;
  if (!lexicon) return { ...card, fr: mot.fr };
  // Le lexique retient le mot qu'il a posé : sans cela, la carte renommée passerait pour une carte de la famille.
  const suivi = { ...lexicon, ...(lexicon.legacyFr === mot.de[0] ? { legacyFr: mot.fr } : {}), ...(lexicon.applied?.fr === mot.de[0] ? { applied: { ...lexicon.applied, fr: mot.fr } } : {}) };
  return { ...card, fr: mot.fr, lexicon: suivi };
}

export function corrigerMots(cards) {
  const corriges = [];
  const next = cards.map((card) => {
    const nouveau = renommer(card);
    if (nouveau) { corriges.push(nouveau); return nouveau; }
    if (voixDeLaFamille(card)) return card;
    const mot = MOTS_CORRIGES.find((m) => m.id === card.id && card.fr === m.fr && card.dr === m.de[0] && card.ar === m.de[1]);
    if (!mot) return card;
    const copie = { ...card, dr: mot.vers[0], ar: mot.vers[1] };
    corriges.push(copie);
    return copie;
  });
  return { cards: corriges.length ? next : cards, corriges };
}
