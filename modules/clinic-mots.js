// clinic-mots.js — Lot AL (A07-35) : les mots des ateliers en anglais, espagnol, allemand, italien, portugais, néerlandais, turc et chinois.
// Avant, ces enfants lisaient et entendaient les mots français (« J’ai mal : Head. »).
// Un mot qui existe déjà sur une carte vient de la carte (languages.js) ; ce fichier n'ajoute que ceux qui n'ont pas de carte.
// Français, darija, arabe et amazighe : rien ici, ces mots restent où ils sont.
// Dépendances : languages.js, texte-dit.js.
// API exportée : aSesMots, motAtelier, motDit, complementAtelier.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a07.mjs.
import { cardSpeechText, cardWord } from './languages.js';
import { noter } from './texte-dit.js';

const CARTES = {
  Pain: 'c-manger-pain', Pomme: 'c-manger-pomme', Banane: 'c-manger-banane',
  Eau: 'c-boire-eau', Lait: 'c-boire-lait', Jus: 'c-boire-jus',
  Ballon: 'c-jouer-ballon', 'Poupée': 'c-jouer-poupee', Musique: 'c-jouer-musique',
  'Aide-moi': 'c-base-aide-moi', 'J’ai mal': 'c-base-j-ai-mal', 'J’ai peur': 'c-emotions-peur', Toilettes: 'c-besoins-toilettes',
  Maman: 'c-personnes-maman', Papa: 'c-personnes-papa', 'Câlin': 'c-besoins-calin',
  Manger: 'c-actions-manger', Boire: 'c-actions-boire', Dormir: 'c-actions-dormir', Calme: 'c-besoins-calme',
  Oui: 'c-base-oui', Non: 'c-base-non', Attends: 'c-base-attends', Encore: 'c-base-encore', Fini: 'c-base-fini',
  Chaud: 'c-decrire-chaud', Froid: 'c-decrire-froid',
};

const FR = ['Chaussures', 'Manteau', 'Chapeau', 'Chaussettes', 'Bonnet', 'Nez', 'Oreille', 'Pied', 'Stop', 'Pause', 'Casque', 'Malade', 'Docteur'];
const MOTS = {
  en: ['Shoes', 'Coat', 'Hat', 'Socks', 'Beanie', 'Nose', 'Ear', 'Foot', 'Stop', 'Break', 'Headphones', 'Sick', 'Doctor'],
  es: ['Zapatos', 'Abrigo', 'Sombrero', 'Calcetines', 'Gorro', 'Nariz', 'Oreja', 'Pie', 'Para', 'Descanso', 'Auriculares', 'Me encuentro mal', 'Doctor'],
  de: ['Schuhe', 'Mantel', 'Hut', 'Socken', 'Mütze', 'Nase', 'Ohr', 'Fuß', 'Stopp', 'Pause', 'Kopfhörer', 'Krank', 'Arzt'],
  it: ['Scarpe', 'Cappotto', 'Cappello', 'Calze', 'Berretto', 'Naso', 'Orecchio', 'Piede', 'Stop', 'Pausa', 'Cuffie', 'Sto male', 'Dottore'],
  pt: ['Sapatos', 'Casaco', 'Chapéu', 'Meias', 'Gorro', 'Nariz', 'Orelha', 'Pé', 'Para', 'Pausa', 'Auscultadores', 'Doente', 'Médico'],
  nl: ['Schoenen', 'Jas', 'Hoed', 'Sokken', 'Muts', 'Neus', 'Oor', 'Voet', 'Stop', 'Pauze', 'Koptelefoon', 'Ziek', 'Dokter'],
  tr: ['Ayakkabı', 'Mont', 'Şapka', 'Çorap', 'Bere', 'Burun', 'Kulak', 'Ayak', 'Dur', 'Mola', 'Kulaklık', 'Hasta', 'Doktor'],
  zh: ['鞋子', '大衣', '帽子', '袜子', '毛线帽', '鼻子', '耳朵', '脚', '停', '休息', '耳机', '生病', '医生'],
};

// La fin de « Je mange {x} », « Je bois {x} »… (clinic-i18n), dans l'ordre des trois images de chaque verbe (clinique.js, MATRICES).
const COMPLEMENTS = {
  en: { eat: ['bread', 'an apple', 'a banana'], drink: ['water', 'milk', 'juice'], play: ['the ball', 'the doll', 'the music'], put: ['on my shoes', 'on my coat', 'on my hat'], takeoff: ['my socks', 'my beanie', 'my coat'], touch: ['my nose', 'my ear', 'my foot'] },
  es: { eat: ['pan', 'una manzana', 'un plátano'], drink: ['agua', 'leche', 'zumo'], play: ['la pelota', 'la muñeca', 'la música'], put: ['los zapatos', 'el abrigo', 'el sombrero'], takeoff: ['los calcetines', 'el gorro', 'el abrigo'], touch: ['la nariz', 'la oreja', 'el pie'] },
  de: { eat: ['Brot', 'einen Apfel', 'eine Banane'], drink: ['Wasser', 'Milch', 'Saft'], play: ['dem Ball', 'der Puppe', 'der Musik'], put: ['die Schuhe', 'den Mantel', 'den Hut'], takeoff: ['die Socken', 'die Mütze', 'den Mantel'], touch: ['die Nase', 'das Ohr', 'den Fuß'] },
  it: { eat: ['il pane', 'una mela', 'una banana'], drink: ['l’acqua', 'il latte', 'il succo'], play: ['la palla', 'la bambola', 'la musica'], put: ['le scarpe', 'il cappotto', 'il cappello'], takeoff: ['le calze', 'il berretto', 'il cappotto'], touch: ['il naso', 'l’orecchio', 'il piede'] },
  pt: { eat: ['pão', 'uma maçã', 'uma banana'], drink: ['água', 'leite', 'sumo'], play: ['a bola', 'a boneca', 'a música'], put: ['os sapatos', 'o casaco', 'o chapéu'], takeoff: ['as meias', 'o gorro', 'o casaco'], touch: ['no nariz', 'na orelha', 'no pé'] },
  nl: { eat: ['brood', 'een appel', 'een banaan'], drink: ['water', 'melk', 'sap'], play: ['de bal', 'de pop', 'de muziek'], put: ['mijn schoenen', 'mijn jas', 'mijn hoed'], takeoff: ['mijn sokken', 'mijn muts', 'mijn jas'], touch: ['mijn neus', 'mijn oor', 'mijn voet'] },
  tr: { eat: ['Ekmek', 'Elma', 'Muz'], drink: ['Su', 'Süt', 'Meyve suyu'], play: ['Top', 'Bebek', 'Müzik'], put: ['Ayakkabılarımı', 'Montumu', 'Şapkamı'], takeoff: ['Çoraplarımı', 'Beremi', 'Montumu'], touch: ['Burnuma', 'Kulağıma', 'Ayağıma'] },
  zh: { eat: ['面包', '苹果', '香蕉'], drink: ['水', '牛奶', '果汁'], play: ['球', '娃娃', '音乐'], put: ['鞋子', '大衣', '帽子'], takeoff: ['袜子', '毛线帽', '大衣'], touch: ['鼻子', '耳朵', '脚'] },
};

export const aSesMots = (lang) => Object.hasOwn(MOTS, lang);
const horsCarte = (fr, lang) => MOTS[lang]?.[FR.indexOf(fr)];
// Le mot affiché, puis le mot dit (le même, sauf si la carte demande une autre forme à la voix).
// « noter » : quand le plateau de jeu dit « Foot », il prend la voix anglaise et non la voix française.
export const motAtelier = (fr, lang) => (aSesMots(lang) ? noter(horsCarte(fr, lang) || (CARTES[fr] ? cardWord({ id: CARTES[fr], fr }, lang) : fr), lang) : fr);
export const motDit = (fr, lang) => horsCarte(fr, lang) || (CARTES[fr] ? cardSpeechText({ id: CARTES[fr], fr }, lang) : fr);
export const complementAtelier = (lang, verbe, rang) => COMPLEMENTS[lang]?.[verbe]?.[rang] || '';
