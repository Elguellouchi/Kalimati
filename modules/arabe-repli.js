// arabe-repli.js — Lot AD : en darija, jamais un mélange darija + français dans un texte pour l'enfant.
// Règle d'Aziz (21/12/2026) : « darija fiable, sinon arabe classique ». Les textes ci-dessous sont en
// arabe classique (étapes au nom d'action : « أخذ الملعقة »), tous à relire par Aziz
// (liste : docs/comptes-rendus/lot-AD-arabe-classique.md). Les mots darija des jeux restent ceux d'Aziz.
// Lot AI (22/12/2026) : la phrase darija de phrases-darija.js passe toujours avant l'arabe classique d'ici.
// Dépendances : phrases-darija.js.
// API exportée : hasLatinWords, arabicFallback, arabicPart, stepWord, STEPS_AR, PHRASES_AR, CAT_AR, FN_AR, PLACE_AR, COLOR_AR, PREP_AR.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ad.mjs (L AD-11).

import { phraseDarija } from './phrases-darija.js';

// Étapes des séquences (content.js SEQUENCES, ex-schedule.js) : français → arabe classique.
export const STEPS_AR = {
  'Prendre la cuillère': 'أخذ الملعقة',
  'Nourrir la poupée': 'إطعام الدمية',
  'La coucher avec sa couverture': 'تنويمها وتغطيتها بالغطاء',
  'Ranger son sac au porte-manteau': 'تعليق الحقيبة على المشجب',
  "S'asseoir à sa place": 'الجلوس في المكان',
  'Ranger le dessin': 'ترتيب الرسم',
  'Sortir le cahier': 'إخراج الدفتر',
  'Prendre le tee-shirt': 'أخذ القميص',
  'Passer la tête': 'إدخال الرأس',
  'Passer un bras': 'إدخال ذراع',
  "Passer l'autre bras": 'إدخال الذراع الأخرى',
  'Tirer en bas': 'السحب إلى الأسفل',
  'Prendre la languette': 'أخذ لسان الحذاء',
  'Tirer le scratch': 'سحب اللاصق',
  'Appuyer pour fermer': 'الضغط للإغلاق',
  "S'asseoir": 'الجلوس',
  'Ouvrir la chaussure': 'فتح الحذاء',
  'Mettre le pied': 'إدخال القدم',
  'Fermer le scratch': 'إغلاق اللاصق',
  'Ouvrir l’eau et mouiller mes mains': 'فتح الماء وتبليل يديّ',
  'Mettre le savon': 'وضع الصابون',
  'Frotter les paumes ensemble': 'فرك الكفين معاً',
  'Frotter le dos des mains et entre les doigts': 'فرك ظهر اليدين وبين الأصابع',
  'Rincer toute la mousse': 'شطف كل الرغوة',
  'Fermer le robinet': 'إغلاق الصنبور',
  'Bien sécher mes mains avec la serviette': 'تجفيف يديّ جيداً بالمنشفة',
  'Mouiller mes mains ou mon gant à l’eau tiède': 'تبليل يديّ أو القفاز بالماء الفاتر',
  'Fermer les yeux et laver le coin des yeux': 'إغماض العينين وغسل زاويتي العينين',
  'Laver le front, les joues et le menton': 'غسل الجبين والخدين والذقن',
  'Nettoyer autour de la bouche et du nez': 'تنظيف ما حول الفم والأنف',
  'Tamponner mon visage avec la serviette': 'تجفيف وجهي بالمنشفة بلطف',
  'Prendre et mouiller ma brosse à dents': 'أخذ فرشاة الأسنان وتبليلها',
  'Mettre un petit pois de dentifrice': 'وضع قليل من معجون الأسنان',
  'Brosser les dents du haut': 'تنظيف الأسنان العليا',
  'Brosser les dents du bas': 'تنظيف الأسنان السفلى',
  'Brosser les dents de devant et la langue': 'تنظيف الأسنان الأمامية واللسان',
  'Cracher la mousse dans le lavabo': 'بصق الرغوة في المغسلة',
  'Rincer la bouche avec de l’eau': 'مضمضة الفم بالماء',
  'Rincer la brosse et essuyer ma bouche': 'شطف الفرشاة ومسح فمي',
  'Sauter dans les cerceaux': 'القفز داخل الحلقات',
  'Ramper sous le tunnel': 'الزحف تحت النفق',
  'Lancer la balle dans le panier': 'رمي الكرة في السلة',
  'Se laver les mains': 'غسل اليدين',
  'Se rincer la bouche': 'المضمضة',
  'Se rincer le nez': 'الاستنشاق',
  'Se laver le visage': 'غسل الوجه',
  'Se laver les bras': 'غسل الذراعين',
  'Passer l’eau sur la tête': 'مسح الرأس',
  'Les oreilles': 'مسح الأذنين',
  'Se laver les pieds': 'غسل القدمين',
  'Prier sur le tapis': 'الصلاة على السجادة',
  'Prendre ma brosse douce et mes élastiques': 'أخذ المشط الناعم والأربطة',
  'Mettre un peu d’eau ou de spray démêlant': 'وضع قليل من الماء أو بخاخ فك التشابك',
  'Tenir la mèche et brosser le bas des cheveux': 'إمساك الخصلة وتمشيط أطراف الشعر',
  'Brosser doucement du haut vers le bas': 'التمشيط بلطف من الأعلى إلى الأسفل',
  'Mettre mon élastique ou ma barrette': 'وضع الرباط أو المشبك',
  'Me regarder dans le miroir et ranger la brosse': 'النظر في المرآة وترتيب المشط',
  'Préparer ma serviette et mes habits propres': 'تحضير المنشفة والملابس النظيفة',
  'Enlever mes vêtements sales': 'خلع الملابس المتسخة',
  'Vérifier que l’eau est tiède avec la main': 'التأكد باليد أن الماء فاتر',
  'Mouiller tout mon corps': 'تبليل الجسم كله',
  'Mettre le savon sur le gant': 'وضع الصابون على القفاز',
  'Laver le cou, les bras et le ventre': 'غسل الرقبة والذراعين والبطن',
  'Laver les jambes et les pieds': 'غسل الساقين والقدمين',
  'Bien me sécher avec ma serviette': 'التجفيف جيداً بالمنشفة',
  'S’installer au calme après le bain': 'الجلوس بهدوء بعد الاستحمام',
  'Prendre le coupe-ongles et la lime': 'أخذ قلامة الأظافر والمبرد',
  'Couper les 5 ongles de la première main (1 à 5)': 'قص أظافر اليد الأولى الخمسة (1 إلى 5)',
  'Couper les 5 ongles de l’autre main (6 à 10)': 'قص أظافر اليد الأخرى الخمسة (6 إلى 10)',
  'Couper les ongles des pieds si besoin': 'قص أظافر القدمين عند الحاجة',
  'Passer la lime douce': 'استعمال المبرد الناعم',
  'Jeter les petits bouts et laver mes mains': 'رمي القصاصات الصغيرة وغسل يديّ',
  'Tirer la couverture': 'سحب الغطاء',
  'Poser le coussin': 'وضع الوسادة',
  'Lisser avec les mains': 'تسوية الفراش باليدين',
  'Mettre le cahier': 'وضع الدفتر',
  'Mettre la trousse': 'وضع المقلمة',
  'Mettre le goûter': 'وضع اللمجة',
  'Fermer le cartable': 'إغلاق المحفظة',
};

// Morceaux de consignes des jeux (catégories, fonctions, lieux, couleurs) : français → arabe classique.
export const CAT_AR = {
  'un fruit': 'فاكهة', 'un légume': 'خضرة', 'quelque chose à manger': 'شيئاً يؤكل',
  'un animal de la ferme': 'حيواناً من المزرعة', 'un animal sauvage': 'حيواناً برياً',
  'quelque chose de la nature': 'شيئاً من الطبيعة', 'un vêtement': 'لباساً', 'une partie du corps': 'جزءاً من الجسم',
  'un objet de la maison': 'شيئاً من المنزل', 'un objet de la cuisine': 'شيئاً من المطبخ',
  'un objet de la salle de bain': 'شيئاً من الحمّام', 'un objet de l’école': 'شيئاً من المدرسة',
  'un véhicule': 'وسيلة نقل', 'un jouet': 'لعبة', 'une couleur ou une forme': 'لوناً أو شكلاً',
  'un métier': 'مهنة', 'un lieu': 'مكاناً',
};
export const FN_AR = {
  'sert à manger': 'يُستعمل للأكل', 'sert à boire': 'يُستعمل للشرب', 'sert à couper': 'يُستعمل للقطع',
  'sert à écrire': 'يُستعمل للكتابة', 'sert à laver': 'يُستعمل للغسل', 'sert à brosser les dents': 'يُستعمل لتنظيف الأسنان',
  'sert à se coiffer': 'يُستعمل لتمشيط الشعر', 'sert à essuyer': 'يُستعمل للمسح', 'sert à dormir': 'يُستعمل للنوم',
  'sert à s’asseoir': 'يُستعمل للجلوس', 'sert à ouvrir': 'يُستعمل للفتح', 'sert à rouler': 'يسير على عجلات',
  'vole dans le ciel': 'يطير في السماء', 'va sur l’eau': 'يسير فوق الماء', 'sert à cuire': 'يُستعمل للطبخ',
  'sert à peindre': 'يُستعمل للتلوين', 'sert à ranger': 'يُستعمل للترتيب', 'sert à jouer': 'يُستعمل للعب',
  'nage dans l’eau': 'يسبح في الماء',
};
export const PLACE_AR = {
  'dans la cuisine': 'في المطبخ', 'dans la ferme': 'في المزرعة', 'dans la savane': 'في السافانا', dehors: 'في الخارج',
  'dans la chambre': 'في غرفة النوم', 'dans la maison': 'في المنزل', 'dans la salle de bain': 'في الحمّام', "à l'école": 'في المدرسة',
};
export const COLOR_AR = {
  rouge: 'الأحمر', jaune: 'الأصفر', orange: 'البرتقالي', violet: 'البنفسجي', vert: 'الأخضر', marron: 'البني',
  blanc: 'الأبيض', bleu: 'الأزرق', gris: 'الرمادي', rose: 'الوردي', noir: 'الأسود',
};
export const PREP_AR = { sur: 'فوق', sous: 'تحت', dans: 'داخل', devant: 'أمام', derrière: 'خلف' };

// Phrases entières (titres et boutons vus par l'enfant).
export const PHRASES_AR = {
  Fermer: 'إغلاق',
  'Se brosser les dents': 'تنظيف الأسنان',
  'Prendre sa douche': 'الاستحمام',
  'Laver les cheveux (Shampoing)': 'غسل الشعر بالشامبو',
  'Couper ses ongles': 'قص الأظافر',
  'Se laver les mains (complet)': 'غسل اليدين كاملاً',
  'Se moucher le nez': 'تنظيف الأنف بالمنديل',
  'Se coiffer et démêler': 'تمشيط الشعر وفك تشابكه',
  'Faire les ablutions (Wudu)': 'الوضوء',
  'Oreilles, lèvres & corps propre': 'نظافة الأذنين والشفتين والجسم',
  'Remets les étapes dans l’ordre': 'نرتب الخطوات بالترتيب',
  ...STEPS_AR,
};

const norm = (s) => String(s || '').replace(/[’']/g, '’').replace(/\s+/g, ' ').trim();
const lookup = (dict, s) => {
  const key = norm(s);
  for (const [k, v] of Object.entries(dict)) if (norm(k) === key) return v;
  return null;
};

// Vrai si le texte garde des mots en lettres latines (un mot français au milieu de l'arabe).
export const hasLatinWords = (text) => /[A-Za-zÀ-ÖØ-öø-ÿ]{2,}/.test(String(text || ''));

// Morceau variable d'une consigne (« quelque chose de la nature », « ce qui sert à manger »…) en arabe classique.
// nounAr : traduction d'un mot du catalogue (darija d'Aziz), pour « le petit chat », « le chat sur la boîte ».
export function arabicPart(part, nounAr = () => null) {
  const x = norm(part);
  if (!x) return null;
  const direct = lookup(CAT_AR, x);
  if (direct) return direct;
  let m = /^ce qui (.+)$/.exec(x);
  if (m && lookup(FN_AR, m[1])) return `ما ${lookup(FN_AR, m[1])}`;
  m = /^ce qu’on trouve (.+)$/.exec(x);
  if (m && lookup(PLACE_AR, m[1])) return `ما نجده ${lookup(PLACE_AR, m[1])}`;
  m = /^quelque chose de couleur (.+)$/.exec(x);
  if (m && COLOR_AR[m[1]]) return `شيئاً باللون ${COLOR_AR[m[1]]}`;
  m = /^(.+) de couleur (.+)$/.exec(x);
  if (m && lookup(CAT_AR, m[1]) && COLOR_AR[m[2]]) return `${lookup(CAT_AR, m[1])} باللون ${COLOR_AR[m[2]]}`;
  m = /^(grand|petit) (.+?)(?: sur fond (rose|vert))?$/.exec(x);
  if (m && nounAr(m[2])) {
    const size = m[1] === 'grand' ? 'الكبيرة' : 'الصغيرة';
    const bg = m[3] ? ` ذات الخلفية ${m[3] === 'rose' ? 'الوردية' : 'الخضراء'}` : '';
    return `الصورة ${size}${bg} لـ ${nounAr(m[2])}`;
  }
  m = /^(.+) (sur|sous|dans|devant|derrière) la boîte$/.exec(x);
  if (m && nounAr(m[1])) return `${nounAr(m[1])} ${PREP_AR[m[2]]} الصندوق`;
  return null;
}

// Texte entier dans la langue de l'enfant : en darija, la phrase darija d'abord ; sinon l'arabe classique, ou null.
export function arabicFallback(fr, lang) {
  return (lang === 'dr' && phraseDarija(fr)) || lookup(PHRASES_AR, fr);
}

// Étape de séquence dans la langue de l'enfant. extra : objet de l'étape (toilettes : dr / ar en darija).
// En darija : darija de l'étape, puis phrase darija, sinon arabe classique, sinon le français (noté par le test).
export function stepWord(fr, extra, lang, script = 'arabe') {
  const text = String(fr || '');
  // Lot AL (A13-23) : « Ma journée » donne la traduction de l'étape dans les autres langues du monde.
  if (lang !== 'dr' && lang !== 'ar') return (lang !== 'fr' && extra && typeof extra === 'object' && extra[lang]) || text;
  if (lang === 'dr') {
    // Lot AL (A19-38) : lettres latines choisies par le parent : jamais une étape en lettres arabes au milieu des autres.
    // Sans forme latine, le texte français reste à l'écran ; la voix dit quand même la darija (texte-dit.js).
    if (script === 'latin') return (extra && typeof extra === 'object' && extra.dr) || text;
    const said = (extra && typeof extra === 'object' && extra.ar) || phraseDarija(text);
    if (said) return said;
  }
  return lookup(STEPS_AR, text) || text;
}
