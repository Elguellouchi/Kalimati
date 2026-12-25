// ortho-sons.js — 11.11 : les sons que l'atelier Articulation travaille vraiment, langue par langue, avec leurs mots et la place du son.
// Rôle : une seule liste pour l'atelier de la famille (ex-ortho.js), pour le plan de l'orthophoniste (cabinet-plan-ajout.js) et pour sa lecture
//   chez la famille (plan-famille.js). Avant, le cabinet proposait des exercices qui n'existaient pas. Mots déplacés tels quels depuis ex-ortho.js.
// Dépendances : ortho-mots-arabe.js, fiche-detail.js (listes). Module pur : ni écran, ni base, ni réseau.
// API exportée : PHONEMES, banque, sonsTravailles, placesDuSon.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-relecture-11.11.mjs, tools/test-reponses-o.mjs.
import { articulationMontree, CIBLES_ARABE, CIBLES_DARIJA } from './ortho-mots-arabe.js';
import { PLACES_SON } from './fiche-detail.js';

export const PHONEMES = ['/p/', '/b/', '/m/', '/t/', '/k/', '/ʃ/', '/s/', '/r/', '/l/', '/f/'];
// Tous les mots français de la liste commencent par leur son. La syllabe, elle, n'a pas de place.
const T = (phoneme, level, fr, emoji) => ({ phoneme, level, fr, emoji, lang: 'fr', ...(level > 1 ? { position: 'debut' } : {}) });
// Niveau 1 : syllabe CV ; 2 : mot court ; 3 : mot plus complexe.
const TARGETS_FR = [
  T('/p/', 1, 'pa', '👄'), T('/p/', 2, 'papa', '👨'), T('/p/', 2, 'pomme', '🍎'), T('/p/', 3, 'pantalon', '👖'),
  T('/b/', 1, 'ba', '👄'), T('/b/', 2, 'bébé', '👶'), T('/b/', 2, 'ballon', '⚽'), T('/b/', 3, 'banane', '🍌'),
  T('/m/', 1, 'ma', '👄'), T('/m/', 2, 'maman', '👩'), T('/m/', 2, 'maison', '🏠'), T('/m/', 3, 'musique', '🎵'),
  T('/t/', 1, 'ta', '👄'), T('/t/', 2, 'tasse', '🍵'), T('/t/', 2, 'tortue', '🐢'), T('/t/', 3, 'tomate', '🍅'),
  T('/k/', 1, 'ka', '👄'), T('/k/', 2, 'café', '☕'), T('/k/', 2, 'canard', '🦆'), T('/k/', 3, 'camion', '🚚'),
  T('/ʃ/', 1, 'cha', '👄'), T('/ʃ/', 2, 'chat', '🐱'), T('/ʃ/', 2, 'chaussure', '👟'), T('/ʃ/', 3, 'chocolat', '🍫'),
  T('/s/', 1, 'sa', '👄'), T('/s/', 2, 'sac', '🎒'), T('/s/', 2, 'soleil', '☀️'), T('/s/', 3, 'salade', '🥗'),
  T('/r/', 1, 'ra', '👄'), T('/r/', 2, 'riz', '🍚'), T('/r/', 2, 'robot', '🤖'), T('/r/', 3, 'radio', '📻'),
  T('/l/', 1, 'la', '👄'), T('/l/', 2, 'lit', '🛏️'), T('/l/', 2, 'lapin', '🐰'), T('/l/', 3, 'lunettes', '👓'),
];
// 11.07 (réponse 34) : en darija, la lettre au début, au milieu, puis à la fin du mot (ortho-mots-arabe.js). « خبز » pour /k/, « طوموبيل »
// pour /t/ et « صافي » pour /s/ ne commençaient pas par ce son. Les essais déjà notés avec les anciens mots restent dans le dossier.
export const banque = (lang) => (lang === 'dr' ? CIBLES_DARIJA : (lang === 'ar' ? CIBLES_ARABE : TARGETS_FR));
// Les sons que l'atelier propose dans cette langue : le dossier montre ceux-là, et ceux qui ont déjà des essais.
export const sonsTravailles = (lang) => (articulationMontree(lang) ? PHONEMES.filter((p) => banque(lang).some((t) => t.phoneme === p)) : []);
// Les places où l'atelier a au moins un mot pour ce son. « mot » : la syllabe, ou le son sans place précise.
export const placesDuSon = (son, lang) => {
  const mots = banque(lang).filter((mot) => mot.phoneme === son);
  return PLACES_SON.filter((place) => mots.length && (place === 'mot' || mots.some((mot) => (mot.place || mot.position) === place)));
};
