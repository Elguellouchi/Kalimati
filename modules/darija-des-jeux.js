// darija-des-jeux.js — 11.19 (retour d'une orthophoniste, 30/12/2026) : les verbes et les phrases des jeux en vraie darija.
// Problème : en darija, « Qui applaudit ? » disait « شكون يصفق؟ », un verbe d'arabe classique. Personne ne le dit ainsi à la maison.
// Textes : les 45 verbes et les 38 phrases relus et acceptés par Aziz le 30/12/2026 (tableau « Darija des jeux », n° 1 à 66).
// Règles :
//   1) ce que l'enfant entend passe en darija seulement si la vraie voix peut le dire. Sans son, l'ancienne phrase reste, et le jour où le son
//      arrive, la darija prend sa place sans autre changement ;
//   2) une question n'est jamais moitié darija, moitié arabe classique : c'est la phrase entière qui change, ou rien ;
//   3) ce qui est seulement écrit pour l'adulte (la réponse attendue) est toujours en darija : aucun son n'est demandé ;
//   4) les lettres, les syllabes et les mots à lire restent en arabe de l'école (contenu-arabe.js).
// Dépendances : ../speech.js (aUnSonDarija), section-i18n.js, languages.js, texte-dit.js, word-lang.js.
// API exportée : enDarija, enArabeDe, ecritEnDarija, ouClassique, VERBES_DR, verbeEntendu, verbeEcrit, verbesPrets, auFeminin, nomEtVerbe, PRONOMS_DR, pronomsVerbes,
//   SITUATIONS_DR, SENTIMENT_DR, DEMANDES_DR, chansonsDarija, G7_DR, formeDarija.
// État partagé : les textes en lettres latines déjà rendus, avec leur texte en lettres arabes (pour la voix).
// Journal erreurs : aucun.
// Tests : tools/test-darija-des-jeux.mjs.
import { aUnSonDarija } from '../speech.js';
import { getActiveLang } from './section-i18n.js';
import { isDarijaArabicScript } from './languages.js';
import { noter } from './texte-dit.js';
import { darijaOf } from './word-lang.js';

export const enDarija = () => getActiveLang() === 'dr';

// ---------- Les deux écritures ----------
const arabeDuLatin = new Map(); // « kayseffe9 » → « كيصفق »
export const enArabeDe = (latin) => arabeDuLatin.get(String(latin ?? '').trim()) || '';
// [lettres arabes, lettres latines] → le texte dans l'écriture choisie par la famille. En lettres latines, la voix dit le texte en lettres arabes.
export function ecritEnDarija([ar, lat]) {
  if (isDarijaArabicScript() || !lat) return ar;
  arabeDuLatin.set(lat, ar);
  return noter(lat, 'dr', { refaire: () => ar });
}
// Ce que l'enfant entend : la darija si son son existe, sinon ce qui était dit avant. `avec` : la phrase entière où ce morceau sera dit.
export const ouClassique = (paire, avant, avec = (ar) => ar) => (enDarija() && paire && aUnSonDarija(avec(paire[0])) ? ecritEnDarija(paire) : avant);

// ---------- Les verbes (n° 1 à 28, et les 17 déjà acceptés à l'écoute) ----------
export const VERBES_DR = {
  court: ['كيجري', 'kayjri'], mange: ['كياكل', 'kayaakol'], boit: ['كيشرب', 'kaychreb'], dort: ['كينعس', 'kayn3ess'], saute: ['كينقز', 'kayne99ez'],
  pleure: ['كيبكي', 'kaybki'], nage: ['كيعوم', 'kay3oum'], dessine: ['كيرسم', 'kayrssem'], 'se lave': ['كيغسل', 'kayghssel'], joue: ['كيلعب', 'kayl3eb'],
  lit: ['كيقرا', 'kay9ra'], écrit: ['كيكتب', 'kaykteb'], chante: ['كيغني', 'kayghenni'], danse: ['كيشطح', 'kaychte7'], marche: ['كيمشي', 'kaymchi'],
  tombe: ['كيطيح', 'kayti7'], rit: ['كيضحك', 'kayd7ek'], crie: ['كيغوت', 'kayghewwet'], pousse: ['كيدفع', 'kaydfe3'], tire: ['كيجبد', 'kayjbed'],
  lance: ['كيرمي', 'kayrmi'], attrape: ['كيشد', 'kaychedd'], coupe: ['كيقطع', 'kay9te3'], colle: ['كيلصق', 'kaylesse9'], peint: ['كيصبغ', 'kaysbegh'],
  cuisine: ['كيطيب', 'kaytayyeb'], balaie: ['كيشطب', 'kaychetteb'], 's’habille': ['كيلبس حوايجو', 'kaylbess 7wayjo'],
  'se brosse les dents': ['كيغسل سنانو', 'kayghssel snano'], 'se coiffe': ['كيمشط شعرو', 'kaymchet ch3ro'], 'fait du vélo': ['راكب فالبيكالا', 'rakeb f l-pikala'],
  grimpe: ['كيطلع', 'kaytle3'], glisse: ['كيزلق', 'kayzle9'], 'se balance': ['كيلعب ف الطياشة', 'kayl3eb f t-teyacha'], ouvre: ['كيحل', 'kay7ell'], ferme: ['كيسد', 'kaysedd'],
  porte: ['كيهز', 'kayhezz'], donne: ['كيعطي', 'kay3ti'], embrasse: ['كيبوس', 'kaybouss'], applaudit: ['كيصفق', 'kayseffe9'],
  téléphone: ['كيهضر فالتيليفون', 'kayhder f t-tilifoun'], regarde: ['كيشوف', 'kaychouf'], écoute: ['كيسمع', 'kaysme3'], souffle: ['كينفخ', 'kaynfekh'], arrose: ['كيسقي', 'kays9i'],
};
// « Qui colle ? » et « Qui téléphone ? » ont leur phrase entière enregistrée, pas le verbe seul : les deux façons comptent.
const QUI = (ar) => `شكون ${ar}؟`;
export const verbeEntendu = (id, avant) => (enDarija() && VERBES_DR[id] && aUnSonDarija(QUI(VERBES_DR[id][0])) ? ecritEnDarija(VERBES_DR[id]) : avant);
// C.9 en lettres latines : « porte » donnait « Chkoun bab ? » (la porte), et d'autres verbes une question en lettres arabes. Ici, un verbe
// attend d'avoir son mot de darija et son son. En lettres arabes, l'ancienne question reste juste : tous les verbes sont gardés.
export const verbesPrets = (verbes) => {
  const prets = enDarija() && !isDarijaArabicScript() ? verbes.filter(({ id }) => VERBES_DR[id] && aUnSonDarija(QUI(VERBES_DR[id][0]))) : verbes;
  return prets.length >= 6 ? prets : verbes; // les sons ne sont pas encore là : le jeu s'ouvre quand même
};
export const verbeEcrit = (id, avant) => (enDarija() && VERBES_DR[id] ? ecritEnDarija(VERBES_DR[id]) : avant);

// « البقرة كتاكل » : le verbe suit le nom, et « ses dents » aussi (سنانها).
const FEMININ = [[/^كي/, 'كت'], [/^راكب/, 'راكبة'], [/(سنان|شعر|حوايج)و$/, '$1ها'], [/يديه$/, 'يديها']];
const FEMININ_LATIN = [[/^kay/, 'kat'], [/^rakeb/, 'rakba'], [/(snan)o$/, '$1ha'], [/(ch3r)o$/, '$1ha'], [/(7wayj)o$/, '$1ha'], [/yeddih$/, 'yeddiha']];
const accorder = (texte, regles) => regles.reduce((t, [de, vers]) => t.replace(de, vers), texte);
export const auFeminin = ([ar, lat]) => [accorder(ar, FEMININ), accorder(lat, FEMININ_LATIN)];
// G.1, étape 6 : « la vache mange », écrit pour l'adulte. En lettres latines, seulement si le nom a son mot en lettres latines.
export function nomEtVerbe(nomArabe, nomFrancais, verbe, feminin, avant) {
  const paire = VERBES_DR[verbe];
  if (!enDarija() || !paire) return avant;
  const [ar, lat] = feminin ? auFeminin(paire) : paire;
  if (isDarijaArabicScript()) return `${nomArabe} ${ar}`;
  const nom = darijaOf(nomFrancais)?.lat;
  return nom ? `${nom} ${lat}` : avant;
}

// ---------- C.10 : il, elle, ils (n° 29 à 37). « ils » et « elles » se disent pareil : trois réponses, pas quatre ----------
export const PRONOMS_DR = { il: ['هو', 'howa'], elle: ['هيا', 'hiya'], ils: ['هوما', 'houma'] };
const PLURIELS = { كيجري: ['كيجريو', 'kayjriw'], كياكل: ['كياكلو', 'kayaaklo'], كيشرب: ['كيشربو', 'kaycherbo'], كينعس: ['كينعسو', 'kayne3so'], كيعوم: ['كيعومو', 'kay3oumo'], كيلعب: ['كيلعبو', 'kayle3bo'], كيرسم: ['كيرسمو', 'kayressmo'] };
const IMAGES = { court: '🏃', mange: '😋', boit: '🥤', dort: '😴', nage: '🏊', joue: '🧸', dessine: '🖍️' };
// { pronom → [{ image, paire }] } : seulement ce que la vraie voix peut dire. null si un des trois pronoms a moins de deux phrases :
// le jeu garde alors ses quatre pronoms d'avant, plutôt qu'un mélange.
export function pronomsVerbes() {
  if (!enDarija()) return null;
  const out = {};
  for (const [pronom, [pAr, pLat]] of Object.entries(PRONOMS_DR)) {
    out[pronom] = Object.entries(IMAGES).map(([id, image]) => {
      const verbe = VERBES_DR[id];
      const [ar, lat] = pronom === 'il' ? verbe : pronom === 'elle' ? auFeminin(verbe) : PLURIELS[verbe[0]];
      return { image, paire: [`${pAr} ${ar}`, `${pLat} ${lat}`] };
    }).filter((x) => aUnSonDarija(x.paire[0]));
    if (out[pronom].length < 2) return null;
  }
  return out;
}

// ---------- L.4 et L.6 (n° 38 à 52) ----------
export const SENTIMENT_DR = ['شنو هو الإحساس؟', 'chnou houwa l-i7sass ?'];
export const SITUATIONS_DR = {
  partage: ['كنلعبو بجوج بنفس اللعبة', 'kanle3bo b-jouj b-nefss l-le3ba'], glace: ['طاحت لاڭلاس فالأرض', 'ta7et la glace f l-ard'], bruit: ['كاين صداع كبير بزاف', 'kayn sda3 kbir bezzaf'],
  dodo: ['جا وقت النعاس', 'ja we9t n-n3ass'], casse: ['شي واحد خسر الپازل', 'chi wa7ed khesser l-puzzle'], genou: ['طحت على ركبتي', 'te7t 3la rkebti'],
  bravo: ['ساليت كلشي بوحدي', 'salit kolchi bou7di'], calin: ['تعنيقة مع ماما فوق الكانابي', 't3ni9a m3a mama fou9 l-canapé'],
};
export const DEMANDES_DR = [
  ['بابا كيسول: «نلعبو؟»', 'baba kaysewwel : « nle3bo ? »'], ['ماما كتسول: «ناكلو؟»', 'mama katsewwel : « naaklo ? »'], ['بابا كيسول: «نشربو الما؟»', 'baba kaysewwel : « ncherbo l-ma ? »'],
  ['ماما كتسول: «نخرجو؟»', 'mama katsewwel : « nkherjo ? »'], ['بابا كيسول: «ننعسو؟»', 'baba kaysewwel : « nne3so ? »'], ['ماما كتسول: «نقراو قصة؟»', 'mama katsewwel : « n9raw 9issa ? »'],
];

// L.6 : dès que trois demandes ont leur son, une demande sans son n'est pas posée. Sinon l'enfant passait d'une langue à l'autre, d'une question à la suivante.
export const demandesPretes = () => { const p = enDarija() ? DEMANDES_DR.flatMap(([ar], i) => (aUnSonDarija(ar) ? [i] : [])) : []; return p.length >= 3 ? p : DEMANDES_DR.map((_, i) => i); };

// ---------- D.3 : chansons à gestes (n° 53 à 56). Une chanson passe en darija quand toutes ses lignes ont leur son ----------
const CHANSONS = [
  { id: 'ar-corps', titre: ['راس، كتف، ركبة، رجل', 'rass, ktef, rekba, rjel'], lines: [['🙆', ['راس', 'rass']], ['🤷', ['كتف', 'ktef']], ['🦵', ['ركبة', 'rekba']], ['🦶', ['رجل', 'rjel']], ['👂', ['ودن', 'wden']], ['👀', ['عين', '3in']], ['👃', ['نيف', 'nif']], ['👄', ['فم', 'fomm']]] },
  { id: 'ar-mains', titre: ['نصفقو بيدينا', 'nseff9o b-yeddina'], lines: [['👏', ['نصفقو بيدينا', 'nseff9o b-yeddina']], ['🔄', ['ندورو بحال الطاحونة', 'ndouro b7al t-ta7ouna']], ['🐟', ['نعومو بحال الحوتة', 'n3oumo b7al l-7outa']], ['🕊️', ['نطيرو بحال الطويير', 'ntiro b7al t-twiyer']]] },
];
export function chansonsDarija(avant) {
  if (!enDarija()) return avant;
  const pretes = CHANSONS.filter((c) => c.lines.every(([, [ar]]) => aUnSonDarija(ar))).map((c) => ({ id: c.id, fr: ecritEnDarija(c.titre), lines: c.lines.map(([image, paire]) => [image, ecritEnDarija(paire)]) }));
  // Lettres latines : les chansons d'avant sont en français. Dès qu'une chanson est prête en darija, il n'y a plus qu'elles.
  if (!isDarijaArabicScript()) return pretes.length ? pretes : avant;
  return avant.map((c) => pretes.find((p) => p.id === c.id) || c);
}

// ---------- B.12 et B.15 : forme, couleur, taille, sens (n° 57 et 58, et le même modèle pour les autres) ----------
const FORMES = { rond: ['دوّارة', 'dewwara', 1], triangle: ['موتلّات', 'motllat', 0], carré: ['مربع', 'mrebba3', 0], étoile: ['نجمة', 'nejma', 1] };
const COULEURS = { rouge: [['حمر', '7mer'], ['حمرا', '7mra']], bleu: [['زرق', 'zre9'], ['زرقا', 'zer9a']], jaune: [['صفر', 'sfer'], ['صفرا', 'sefra']], vert: [['خضر', 'khder'], ['خضرا', 'khedra']], orange: [['ليموني', 'limouni'], ['ليمونية', 'limouniya']] };
const TAILLES = { grand: [['كبير', 'kbir'], ['كبيرة', 'kbira']], petit: [['صغير', 'sghir'], ['صغيرة', 'sghira']] };
const ENVERS = [['مقلوب', 'me9loub'], ['مقلوبة', 'me9louba']];
export function formeDarija(forme, couleur, taille = '', envers = false, avant = '') {
  if (!FORMES[forme] || !COULEURS[couleur] || (taille && !TAILLES[taille])) return avant;
  const [ar, lat, g] = FORMES[forme];
  const mots = [[ar, lat], COULEURS[couleur][g], taille ? TAILLES[taille][g] : null, envers ? ENVERS[g] : null].filter(Boolean);
  return ouClassique([0, 1].map((k) => mots.map((m) => m[k]).join(' ')), avant);
}

// ---------- G.7 : qui fait quoi, écrit pour l'adulte (n° 59 à 66) ----------
const G7 = [['🍎', 'كياكل تفاحة', 'kayaakol teffa7a'], ['🥛', 'كيشرب الحليب', 'kaychreb l-7lib'], ['📖', 'كيقرا كتاب', 'kay9ra kteb'], ['⚽', 'كيرمي الكورة', 'kayrmi l-koura'],
  ['✂️', 'كيقطع الورقة', 'kay9te3 l-wer9a'], ['🧼', 'كيغسل يديه', 'kayghssel yeddih'], ['🖍️', 'كيرسم وردة', 'kayrssem werda'], ['🎒', 'كيهز الشكارة', 'kayhezz ch-chkara']];
export const G7_DR = G7.map(([image, ar, lat]) => ({ image, papa: [`بابا ${ar}`, `baba ${lat}`], maman: auFeminin([ar, lat]).map((t, k) => `${['ماما', 'mama'][k]} ${t}`) }));
