// ex-i18n.js — Traduction des consignes d'exercices (Lot R, L R-13).
// Les consignes restent en français si aucune traduction n'est encore relue : jamais de texte vide.
// Dépendances : section-i18n.js (getDarijaScript, tx).
// API exportée : exTx.
import { tx } from './section-i18n.js';
import { getDarijaScript } from './languages.js';

// Dictionnaire court : consignes très fréquentes des jeux (FR → darija latine, darija arabe, arabe).
// Les textes darija et arabe sont à faire relire par un locuteur natif (question au rapport).
const DICT = {
  'Trouve le même :': { dr: 'L9a li kif kif :', dra: 'لقى لي كيف كيف :', ar: 'اعثر على نفس الشيء:' },
  'Trouve le même': { dr: 'L9a li kif kif', dra: 'لقى لي كيف كيف', ar: 'اعثر على نفس الشيء' },
  'Qu’est-ce qui vient après ?': { dr: 'Chno kayji men ba3d ?', dra: 'شنو كيجي من بعد؟', ar: 'ما الذي يأتي بعد؟' },
  'Trouve l’intrus': { dr: 'L9a li mkhalef', dra: 'لقى لي مخالف', ar: 'اعثر على المختلف' },
  'Remets dans l’ordre : avant, pendant, après': { dr: 'Rj3hom f tertib : 9bel, 7in, men ba3d', dra: 'رجعهم ف الترتيب: قبل، حين، من بعد', ar: 'أعدها بالترتيب: قبل، أثناء، بعد' },
  'Qu’est-ce qui manque ?': { dr: 'Chno n9ess ?', dra: 'شنو نقص؟', ar: 'ما الناقص؟' },
  'Regarde, puis fais pareil': { dr: 'Chouf, w dir kif kif', dra: 'شوف، ودير كيف كيف', ar: 'انظر ثم افعل مثله' },
  'Qu’est-ce qui se passe ?': { dr: 'Chno kaywe9e3 ?', dra: 'شنو كيوقع؟', ar: 'ماذا يحدث؟' },
  'Montre-moi': { dr: 'Wri li', dra: 'وري لي', ar: 'أرني' },
  'Montre': { dr: 'Wri', dra: 'وري', ar: 'أرني' },
  'Bravo': { dr: 'Bravo', dra: 'برافو', ar: 'أحسنت' },
  'Bravo !': { dr: 'Bravo !', dra: 'برافو!', ar: 'أحسنت!' },
  'On réessaie ensemble.': { dr: 'N3awdo m3a b3adna.', dra: 'نعاودو مع بعضنا.', ar: 'لنجرب معاً مرة أخرى.' },
  'Dans le bon ordre !': { dr: 'F tertib lme9ada !', dra: 'بالترتيب المقاد!', ar: 'بالترتيب الصحيح!' },
  'Ne posez pas de question : attendez que l’enfant nomme l’image.': { dr: 'Ma tsewwlch : tsenn lwld isemmi tsawra.', dra: 'ما تسولش: تسنى الولد يسمي التصويرة.', ar: 'لا تسأل: انتظر أن يسمي الطفل الصورة.' },
  'Toutes les images sont passées !': { dr: 'Kollhom tsawer dawzo !', dra: 'كاملهم التصاور دازو!', ar: 'كل الصور مرت!' },
  'Nouvelles images': { dr: 'Tsawer jdad', dra: 'تصاور جداد', ar: 'صور جديدة' },
  '🔀 Nouvelles images': { dr: '🔀 Tsawer jdad', dra: '🔀 تصاور جداد', ar: '🔀 صور جديدة' },
  'Autre exemple': { dr: 'Mital akhor', dra: 'مثال آخر', ar: 'مثال آخر' },
  'Essai suivant': { dr: 'Essai li jay', dra: 'المحاولة الجاية', ar: 'المحاولة التالية' },
  'Retrouve l’image': { dr: 'L9a tsawra', dra: 'لقى التصويرة', ar: 'اعثر على الصورة' },
  'Retrouve les images': { dr: 'L9a tsawer', dra: 'لقى التصاور', ar: 'اعثر على الصور' },
  'Regarde bien…': { dr: 'Chouf mzyan…', dra: 'شوف مزيان…', ar: 'انظر جيداً…' },
  'Puzzle terminé !': { dr: 'Puzzle kmel !', dra: 'البازل كمل!', ar: 'اكتمل اللغز!' },
  'Tout est rangé !': { dr: 'Kolchi terta7 !', dra: 'كلشي ترتب!', ar: 'كل شيء مرتب!' },
  'Dans le bon ordre !': { dr: 'F tertib lme9ada !', dra: 'بالترتيب المقاد!', ar: 'بالترتيب الصحيح!' },
  'Bravo, tout est rangé !': { dr: 'Bravo, kolchi terta7 !', dra: 'برافو، كلشي ترتب!', ar: 'أحسنت، كل شيء مرتب!' },
  'Réponse attendue (pour l’adulte)': { dr: 'Jawab lmontader (l kbir)', dra: 'الجواب المنتظر (للكبير)', ar: 'الإجابة المتوقعة (للبالغ)' },
  'Fais pareil avec tes vrais cubes sur la table.': { dr: 'Dir kif kif b les cubes l7a9i9yin fo9 tabla.', dra: 'دير كيف كيف بالكوبات الحقيقيين فوق الطابلة.', ar: 'افعل مثله بمكعباتك الحقيقية على الطاولة.' },
  'Range chaque image dans la bonne boîte.': { dr: '7ett kol tsawra f sandou9 lme9ada.', dra: 'حط كل تصويرة ف الصندوق المقاد.', ar: 'ضع كل صورة في الصندوق الصحيح.' },
  'Qu’est-ce qui va avec ?': { dr: 'Chno kaymchi m3a ?', dra: 'شنو كيمشي مع؟', ar: 'ما الذي يتوافق معها؟' },
  'Il en reste combien ?': { dr: 'Ch7al b9a ?', dra: 'شحال بقى؟', ar: 'كم بقي؟' },
  'Combien en tout ?': { dr: 'Ch7al b koll ?', dra: 'شحال بالكل؟', ar: 'كم في المجموع؟' },
  'Combien ?': { dr: 'Ch7al ?', dra: 'شحال؟', ar: 'كم؟' },
  'Montre-moi ce qui ne se mange pas': { dr: 'Wri li ma kayttekelsch', dra: 'وري لي ما كيتاكلش', ar: 'أرني ما لا يؤكل' },
  'Toutes les images sont passées !': { dr: 'Kollhom tsawer dawzo !', dra: 'كاملهم التصاور دازو!', ar: 'كل الصور مرت!' },
  '🔀 Autre exemple': { dr: '🔀 Mital akhor', dra: '🔀 مثال آخر', ar: '🔀 مثال آخر' },
};

export function exTx(fr, lang) {
  if (!fr || lang === 'fr' || !lang) return fr;
  const key = String(fr);
  const entry = DICT[key];
  if (entry) {
    if (lang === 'dr') return getDarijaScript() === 'latin' ? entry.dr : entry.dra;
    if (lang === 'ar') return entry.ar;
    return fr;
  }
  const templates = [
    [/^Montre-moi ce qui va avec : (.+)$/, (x) => ({ dr: 'Wri li chno kaymchi m3a : ' + x, dra: 'وري لي شنو كيمشي مع: ' + x, ar: 'أرني ما يتوافق مع: ' + x })],
    [/^Par quelle lettre commence « (.+) » \?$/, (x) => ({ dr: 'Bina 7erf kaybda « ' + x + ' » ?', dra: 'بينا حرف كيبدا « ' + x + '»؟', ar: 'بأي حرف تبدأ « ' + x + '»؟' })],
    [/^Compte seulement les (.+)$/, (x) => ({ dr: '7seb ghir ' + x, dra: 'عد غير ' + x, ar: 'عد فقط ' + x })],
    [/^Compte les (.+)$/, (x) => ({ dr: '7seb ' + x, dra: 'عد ' + x, ar: 'عد ' + x })],
    [/^Touche d'abord l'image « (.+?) »(.*)$/, (x, rest) => {
      const tr = (word) => rest.replace(/, puis «/g, word);
      return { dr: '9iss lwel tsawra « ' + x + ' »' + tr(', mn ba3d «'), dra: 'قيس الأول التصويرة « ' + x + '»' + tr('، من بعد «'), ar: 'المس أولاً الصورة « ' + x + '»' + tr('، ثم «') };
    }],
    [/^Touche « (.+?) »(.*)$/, (x, rest) => {
      const tr = (word) => rest.replace(/, puis «/g, word);
      return { dr: '9iss « ' + x + ' »' + tr(', mn ba3d «'), dra: 'قيس « ' + x + '»' + tr('، من بعد «'), ar: 'المس « ' + x + '»' + tr('، ثم «') };
    }],
    [/^Montre le (.+)$/, (x) => ({ dr: 'Wri ' + x, dra: 'وري ' + x, ar: 'أرني ' + x })],
    [/^Montre-moi (.+)$/, (x) => ({ dr: 'Wri li ' + x, dra: 'وري لي ' + x, ar: 'أرني ' + x })],
    [/^Trouve (.+)$/, (x) => ({ dr: 'L9a ' + x, dra: 'لقى ' + x, ar: 'اعثر على ' + x })],
    [/^Retrouve les (.+) images$/, (x) => ({ dr: 'L9a ' + x + ' tsawer', dra: 'لقى ' + x + ' تصاور', ar: 'اعثر على ' + x + ' صور' })],
    [/^Regarde bien(.+)$/, () => ({ dr: 'Chouf mzyan…', dra: 'شوف مزيان…', ar: 'انظر جيداً…' })],
    [/^Combien (.+)$/, () => ({ dr: 'Ch7al ?', dra: 'شحال؟', ar: 'كم؟' })],
  ];
  for (const [re, make] of templates) {
    const m = key.match(re);
    if (m) {
      const out = make(...m.slice(1));
      if (lang === 'dr') return getDarijaScript() === 'latin' ? out.dr : out.dra;
      if (lang === 'ar') return out.ar;
    }
  }
  return tx(key, lang);
}
