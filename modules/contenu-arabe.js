// contenu-arabe.js — Lot AE (v10.99) : contenu arabe des jeux où la langue EST l'exercice (lettres, syllabes, mots à lire).
// Dépendances : section-i18n.js (langue de l'enfant), ecran-arabe.js, word-lang.js, darija-des-jeux.js.
// API exportée : inArabic, pickContent, arabicOneWord, lettres / sons / syllabes / mots / phrases arabes.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ae.mjs, tools/test-lot-al-a19.mjs.
// Traduire « vé-lo » n'a pas de sens : en darija et en arabe, ces jeux prennent un vrai contenu arabe,
// en arabe classique simple (celui de l'école), avec les voyelles écrites quand l'enfant lit une syllabe.
import { getActiveLang } from './section-i18n.js';
import { arabicText, ditEnArabe } from './ecran-arabe.js';
import { SONS_TENUS } from './lettres-arabe.js'; // Lot AJ
import { nomEtVerbe, verbeEcrit, verbeEntendu } from './darija-des-jeux.js';
import { darijaOf } from './word-lang.js';

// 11.21 : le contenu d'un jeu suit la langue de l'enfant, pas l'écriture. En lettres latines, l'enfant recevait « Frère Jacques » et des mots français à lire.
export const inArabic = () => ditEnArabe(getActiveLang());
export const pickContent = (french, arabic) => (inArabic() ? arabic : french);

// Q.1, Q.2 : lettres et sons. Les lettres qui se ressemblent servent de pièges dès l'étape 3.
export const LETTERS_AR = ['ا', 'ب', 'م', 'ر', 'س', 'ل', 'د', 'ن', 'ك', 'و'];
// Ordre d'apprentissage : lettres très différentes d'abord, lettres qui se ressemblent ensuite.
export const ALPHABET_AR = [...'ابمرسلدنكوتفيحجشعقصهخطزذثضظغ'];
export const SOUNDS_AR = [
  // Lot AJ : le son tenu (« مممممم »), plus la syllabe (« مَ »).
  { id: 'a', letter: 'ا' }, { id: 'm', letter: 'م' }, { id: 's', letter: 'س' }, { id: 'i', letter: 'ي' },
  { id: 'r', letter: 'ر' }, { id: 'b', letter: 'ب' }, { id: 't', letter: 'ت' }, { id: 'd', letter: 'د' },
  { id: 'n', letter: 'ن' }, { id: 'l', letter: 'ل' }, { id: 'f', letter: 'ف' }, { id: 'k', letter: 'ك' },
].map((s) => ({ ...s, say: SONS_TENUS[s.letter] }));
// Q.3 : consonne + voyelle longue → با، بو، بي.
export const CONSONANTS_AR = ['م', 'ب', 'س', 'ل', 'ن'];
export const VOWELS_AR = ['ا', 'و', 'ي'];
// Q.4 : la lettre seule et sa forme au début d'un mot.
export const LETTER_FORMS_AR = ['ب', 'ت', 'ج', 'ح', 'س', 'ش', 'ص', 'ع', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'ي'];
export const startForm = (letter) => `${letter}ـ`;
// Q.5 : syllabes à reconnaître (7 faciles, puis les autres).
export const SYLLABLES_AR = ['با', 'ما', 'لا', 'سا', 'دا', 'نا', 'را', 'بو', 'مو', 'نو', 'سو', 'بي', 'مي', 'لي', 'سي', 'تي', 'فا', 'كا', 'في', 'كو'];
// Q.7 : phrases à lire (arabe de l'école).
export const SENTENCES_AR = [['القط ينام', '🐱', '😴'], ['الكلب يأكل', '🐶', '🍖'], ['بابا يقرأ', '👨', '📖'], ['ماما تشرب', '👩', '🥛'], ['البنت تجري', '👧', '🏃'], ['الرضيع يبكي', '👶', '😭'], ['السمكة تسبح', '🐟', '🌊'], ['العصفور يطير', '🐦', '☁️']];

const echo = (id, fr, syllables, emoji) => ({ id: `ar-${id}`, fr, syllables, emoji });
// E.1 : mots de 2 puis 3 syllabes ; E.4 : mots de 3 syllabes et plus.
export const ECHO_WORDS_AR = [
  echo('mama', 'ماما', ['ما', 'ما'], '👩'), echo('baba', 'بابا', ['با', 'با'], '👨'), echo('kura', 'كرة', ['كُـ', 'رَة'], '⚽'),
  echo('qitta', 'قطة', ['قِطْـ', 'طَة'], '🐱'), echo('batta', 'بطة', ['بَطْـ', 'طَة'], '🦆'), echo('warda', 'وردة', ['وَرْ', 'دَة'], '🌹'),
  echo('mawza', 'موزة', ['مَوْ', 'زَة'], '🍌'), echo('kitab', 'كتاب', ['كِـ', 'تاب'], '📖'), echo('halib', 'حليب', ['حَـ', 'ليب'], '🥛'),
  echo('arnab', 'أرنب', ['أَرْ', 'نَب'], '🐰'), echo('miftah', 'مفتاح', ['مِفْـ', 'تاح'], '🔑'), echo('kursi', 'كرسي', ['كُرْ', 'سي'], '🪑'),
  echo('saa', 'ساعة', ['سا', 'عَة'], '⌚'), echo('qamar', 'قمر', ['قَـ', 'مَر'], '🌙'), echo('hatif', 'هاتف', ['ها', 'تِف'], '📱'),
  echo('nahla', 'نحلة', ['نَحْـ', 'لَة'], '🐝'), echo('namla', 'نملة', ['نَمْـ', 'لَة'], '🐜'), echo('hisan', 'حصان', ['حِـ', 'صان'], '🐴'),
  echo('battikh', 'بطيخ', ['بَطْـ', 'طيخ'], '🍉'), echo('asir', 'عصير', ['عَـ', 'صير'], '🧃'),
  echo('tuffaha', 'تفاحة', ['تُفْـ', 'فا', 'حَة'], '🍎'), echo('shajara', 'شجرة', ['شَـ', 'جَـ', 'رَة'], '🌳'), echo('samaka', 'سمكة', ['سَـ', 'مَـ', 'كَة'], '🐟'),
  echo('dajaja', 'دجاجة', ['دَ', 'جا', 'جَة'], '🐔'), echo('baqara', 'بقرة', ['بَـ', 'قَـ', 'رَة'], '🐄'), echo('sayyara', 'سيارة', ['سَيْـ', 'يا', 'رَة'], '🚗'),
  echo('tamatim', 'طماطم', ['طَـ', 'ما', 'طِم'], '🍅'), echo('farasha', 'فراشة', ['فَـ', 'را', 'شَة'], '🦋'), echo('milaqa', 'ملعقة', ['مِلْـ', 'عَـ', 'قَة'], '🥄'),
  echo('midhalla', 'مظلة', ['مِـ', 'ظَلْـ', 'لَة'], '☂️'), echo('darraja', 'دراجة', ['دَرْ', 'را', 'جَة'], '🚲'), echo('haqiba', 'حقيبة', ['حَـ', 'قيـ', 'بَة'], '🎒'),
  echo('zarafa', 'زرافة', ['زَ', 'را', 'فَة'], '🦒'), echo('sulhafa', 'سلحفاة', ['سُـ', 'لَحْـ', 'فاة'], '🐢'), echo('madrasa', 'مدرسة', ['مَدْ', 'رَ', 'سَة'], '🏫'),
  echo('jazara', 'جزرة', ['جَـ', 'زَ', 'رَة'], '🥕'), echo('farawla', 'فراولة', ['فَـ', 'را', 'وْ', 'لَة'], '🍓'), echo('taira', 'طائرة', ['طا', 'ئِـ', 'رَة'], '✈️'),
];
export const LONG_WORDS_AR = ECHO_WORDS_AR.filter((w) => w.syllables.length >= 3);

// E.3 : sons travaillés avec l'adulte, mots arabes qui commencent par ce son.
export const PHONEME_WORDS_AR = { t: ['تفاحة', 'توت', 'تاج', 'تمر', 'بيت'], d: ['دجاجة', 'دب', 'دلو', 'دراجة', 'يد'], k: ['كرة', 'كتاب', 'كأس', 'كلب', 'سمك'] };

// H.2 : en arabe, on complète des formules connues de tous, au lieu des comptines françaises.
export const RHYMES_AR = [
  { id: 'ar-salam', start: 'السلام…', end: 'عليكم', scene: '👋', emoji: '🤝', sceneLabel: 'السلام' },
  { id: 'ar-sabah', start: 'صباح…', end: 'الخير', scene: '☀️', emoji: '😊', sceneLabel: 'الصباح' },
  { id: 'ar-layla', start: 'ليلة…', end: 'سعيدة', scene: '🌙', emoji: '😴', sceneLabel: 'الليل' },
  { id: 'ar-bism', start: 'باسم…', end: 'الله', scene: '🍽️', emoji: '🤲', sceneLabel: 'الأكل' },
  { id: 'ar-hamd', start: 'الحمد…', end: 'لله', scene: '😋', emoji: '🙌', sceneLabel: 'بعد الأكل' },
  { id: 'ar-shukran', start: 'شكرا…', end: 'جزيلا', scene: '🎁', emoji: '🙏', sceneLabel: 'هدية' },
  { id: 'ar-milad', start: 'عيد ميلاد…', end: 'سعيد', scene: '🎂', emoji: '🎉', sceneLabel: 'الكعكة' },
  { id: 'ar-salama', start: 'مع…', end: 'السلامة', scene: '🚪', emoji: '👋', sceneLabel: 'الباب' },
];
// Parcours du souffle aux mots (ortho-path.js) : [texte montré, texte dit, image].
export const PATH_TARGETS_AR = {
  souffle: [['ننفخو!', 'ننفخو', '🌬️'], ['شمعة', 'ننفخو على الشمعة', '🕯️'], ['ريشة', 'ننفخو على الريشة', '🪶']], // darija ; arabe : SOUFFLE_AR
  voix: [['آآآآ', SONS_TENUS.ا, '😮'], ['ممممم', SONS_TENUS.م, '😌'], ['ووووو', SONS_TENUS.و, '😯']],
  voyelles: [['آ', 'آ', '😮'], ['إي', 'إي', '😁'], ['أو', 'أو', '😗']],
  syllabes: [['با', 'با', '👄'], ['ما', 'ما', '👄'], ['تا', 'تا', '👅'], ['دا', 'دا', '👅'], ['مو', 'مو', '👄'], ['بي', 'بي', '👄']],
  mots: [['ماما', 'ماما', '👩'], ['بابا', 'بابا', '👨'], ['ماء', 'ماء', '💧'], ['خبز', 'خبز', '🍞'], ['كرة', 'كرة', '⚽'], ['باب', 'باب', '🚪']],
};
// 11.07 (réponse 28) : en arabe classique, « nous » pour tous.
export const SOUFFLE_AR = [['ننفخ!', 'ننفخ', '🌬️'], ['شمعة', 'ننفخ على الشمعة', '🕯️'], ['ريشة', 'ننفخ على الريشة', '🪶']];
// D.3 : gestes à chanter ensemble.
export const SONGS_AR = [
  { id: 'ar-corps', fr: 'رأس، كتف، ركبة، قدم', lines: [['🙆', 'رأس'], ['🤷', 'كتف'], ['🦵', 'ركبة'], ['🦶', 'قدم'], ['👂', 'أذن'], ['👀', 'عين'], ['👃', 'أنف'], ['👄', 'فم']] },
  { id: 'ar-mains', fr: 'صفق، صفق بيديك', lines: [['👏', 'صفق، صفق بيديك'], ['🔄', 'در، در مثل الطاحونة'], ['🐟', 'اسبح، اسبح يا سمكة'], ['🕊️', 'طر، طر يا عصفور']] },
];

// E.5 : phrases de 3 à 5 mots. Darija (mots déjà dans l'application) ou arabe classique.
export const longPhraseWords = (kind, word) => {
  if (getActiveLang() === 'dr') return kind === 'veux' ? ['أنا', 'بغيت', 'ناكل', word] : ['أنا', 'كنلعب', 'ب', word];
  return kind === 'veux' ? ['أنا', 'أريد', 'أن آكل', word] : ['أنا', 'ألعب', 'مع', word];
};
// G.7 : qui fait quoi. Papa et Maman seulement : le verbe s'accorde sans deviner le genre d'un prénom.
export const G7_AR = [['🍎', 'يأكل تفاحة', 'تأكل تفاحة'], ['🥛', 'يشرب الحليب', 'تشرب الحليب'], ['📖', 'يقرأ كتابا', 'تقرأ كتابا'], ['⚽', 'يرمي الكرة', 'ترمي الكرة'], ['✂️', 'يقص الورق', 'تقص الورق'], ['🧼', 'يغسل يديه', 'تغسل يديها'], ['🖍️', 'يرسم وردة', 'ترسم وردة'], ['🎒', 'يحمل الحقيبة', 'تحمل الحقيبة']];
export const ASKS_AR = ['بابا يسأل: «هل نلعب؟»', 'ماما تسأل: «هل نأكل؟»', 'بابا يسأل: «هل نشرب الماء؟»', 'ماما تسأل: «هل نخرج؟»', 'بابا يسأل: «هل ننام؟»', 'ماما تسأل: «هل نقرأ قصة؟»'];
// Verbes des images d'action : « court » est ici le verbe (يجري), pas l'adjectif « court » (قصير).
const VERBS_AR = { court: 'يجري', mange: 'يأكل', boit: 'يشرب', dort: 'ينام', saute: 'يقفز', pleure: 'يبكي', nage: 'يسبح', dessine: 'يرسم', 'se lave': 'يغتسل', joue: 'يلعب', lit: 'يقرأ', écrit: 'يكتب', chante: 'يغني', danse: 'يرقص', marche: 'يمشي', tombe: 'يسقط', rit: 'يضحك', crie: 'يصرخ', pousse: 'يدفع', tire: 'يسحب', lance: 'يرمي', attrape: 'يمسك', coupe: 'يقص', colle: 'يلصق', peint: 'يصبغ', cuisine: 'يطبخ', balaie: 'يكنس', 's’habille': 'يلبس', 'se brosse les dents': 'ينظف أسنانه', 'se coiffe': 'يمشط شعره', 'fait du vélo': 'يركب الدراجة', grimpe: 'يتسلق', glisse: 'يتزحلق', 'se balance': 'يتأرجح', ouvre: 'يفتح', ferme: 'يغلق', porte: 'يحمل', donne: 'يعطي', embrasse: 'يقبّل', applaudit: 'يصفق', téléphone: 'يتكلم في الهاتف', regarde: 'ينظر', écoute: 'يستمع', souffle: 'ينفخ', arrose: 'يسقي' };
// 11.19 : en darija, le verbe que l'enfant entend est en vraie darija dès que son son existe (darija-des-jeux.js). verbForAdult : la réponse
// attendue, seulement écrite, toujours en darija. verbAvant : l'écriture d'avant, sous laquelle d'anciennes photos de famille sont rangées.
export const verbAvant = (verb) => (inArabic() ? VERBS_AR[verb.id] || arabicText(verb.fr) : verb.fr);
export const verbesAvant = (id) => [id, VERBS_AR[id]].filter(Boolean); // dans les deux langues, quelle que soit celle d'aujourd'hui
export const verbLabel = (verb) => verbeEntendu(verb.id, verbAvant(verb));
export const verbForAdult = (verb) => verbeEcrit(verb.id, verbAvant(verb));
// « la vache mange » → بقرة تأكل : le verbe suit le genre du nom. Lot AL (A19-39) : c'est le premier mot qui compte (نجمة البحر),
// un pluriel d'objets est au féminin (مكعبات) et quelques noms féminins n'ont pas de ة. « ses dents » suit aussi : تنظف أسنانها.
const FEMININS_AR = new Set(['مونيكا', 'طوموبيلا', 'ماما', 'بنت', 'أخت', 'شمس', 'سماء', 'أرض', 'نار', 'دار', 'يد', 'عين', 'أذن', 'قدم']);
export const nounVerb = (noun, verb, avant = '') => {
  const word = inArabic() ? arabicText(noun) : darijaOf(noun)?.ar || '';
  const premier = word.split(' ')[0];
  const feminin = /(?:ة|ات)$/.test(premier) || FEMININS_AR.has(premier);
  const said = verbAvant(verb);
  return nomEtVerbe(word, noun, verb.id, feminin, avant || `${word} ${feminin ? said.replace(/^ي/, 'ت').replace(/(أسنان|شعر|يدي)ه$/, '$1ها') : said}`);
};
// C.10 : il / elle / ils / elles avec un verbe accordé.
export const PRONOUN_VERBS_AR = [['🏃', 'يجري', 'تجري', 'يجرون', 'يجرين'], ['😋', 'يأكل', 'تأكل', 'يأكلون', 'يأكلن'], ['🥤', 'يشرب', 'تشرب', 'يشربون', 'يشربن'], ['😴', 'ينام', 'تنام', 'ينامون', 'ينمن'], ['🏊', 'يسبح', 'تسبح', 'يسبحون', 'يسبحن'], ['🧸', 'يلعب', 'تلعب', 'يلعبون', 'يلعبن'], ['🖍️', 'يرسم', 'ترسم', 'يرسمون', 'يرسمن']];
export const PRONOUNS_AR = { il: 'هو', elle: 'هي', ils: 'هم', elles: 'هن' };
// L.4 : situations écrites sans accord de genre avec le prénom.
export const SITUATIONS_AR = { partage: 'نلعب معا بنفس اللعبة', glace: 'سقطت المثلجات على الأرض', bruit: 'هناك ضجيج قوي جدا', dodo: 'حان وقت النوم', casse: 'أحد ما أفسد لعبة التركيب', genou: 'سقوط على الركبة', bravo: 'انتهى العمل كله بدون مساعدة', calin: 'عناق مع ماما على الأريكة' };
// B.12, B.15 : forme + couleur + taille + sens, accordés (دائرة et نجمة sont au féminin).
const SHAPES_AR = { rond: ['دائرة', 1], triangle: ['مثلث', 0], carré: ['مربع', 0], étoile: ['نجمة', 1] };
const COLORS_AR = { rouge: ['أحمر', 'حمراء'], bleu: ['أزرق', 'زرقاء'], jaune: ['أصفر', 'صفراء'], vert: ['أخضر', 'خضراء'], orange: ['برتقالي', 'برتقالية'] };
const SIZES_AR = { grand: ['كبير', 'كبيرة'], petit: ['صغير', 'صغيرة'] };
export function shapeWords(shape, color, size = '', upsideDown = false) {
  const [noun, g] = SHAPES_AR[shape] || [shape, 0];
  return [noun, (COLORS_AR[color] || [color, color])[g], size ? (SIZES_AR[size] || [size, size])[g] : '', upsideDown ? ['مقلوب', 'مقلوبة'][g] : ''].filter(Boolean).join(' ');
}
export const FICTIONAL_NAMES_AR = ['آدم', 'مريم', 'ياسين', 'سلمى', 'عمر', 'هبة', 'أمين', 'نور', 'سامي', 'ليلى'];
// Lettres pièges et mots familiers (T.2, T.3).
export const TRAP_LETTERS_AR = [...'بتجدرسشعفقكلمنهوي'];

// Mot arabe d'un seul tenant (sans espace) pour les jeux de lecture : { id, word } ou null.
export function arabicOneWord(concept, min = 2, max = 7) {
  const word = arabicText(concept.fr);
  return /^[\u0621-\u064A]+$/.test(word) && word.length >= min && word.length <= max ? word : null;
}
