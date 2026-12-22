// lettres-arabe.js — Lot AJ (v11.05) : comment on DIT une lettre arabe dans les jeux.
// Dépendances : aucune. API exportée : NOMS_LETTRES, nomLettre, SONS_TENUS.
// État partagé : aucun. Journal erreurs : aucun. Tests : tools/test-lot-aj.mjs.
// Règle d'Aziz (22 déc. 2026) :
//   - l'enfant épelle ou montre une lettre : on dit son nom, « م » → « حرف الميم » ;
//   - il lit une syllabe : on la lit d'un seul coup, « ما » (jamais lettre par lettre) ;
//   - il joue avec les sons : on tient le son avec force, « مممممم ».
// Une lettre qui est aussi un mot dans une phrase (« و », « ف ») ne passe jamais par ici.
const NOMS = {
  ا: 'الألف', ب: 'الباء', ت: 'التاء', ث: 'الثاء', ج: 'الجيم', ح: 'الحاء', خ: 'الخاء', د: 'الدال', ذ: 'الذال', ر: 'الراء',
  ز: 'الزاي', س: 'السين', ش: 'الشين', ص: 'الصاد', ض: 'الضاد', ط: 'الطاء', ظ: 'الظاء', ع: 'العين', غ: 'الغين', ف: 'الفاء',
  ق: 'القاف', ك: 'الكاف', ل: 'اللام', م: 'الميم', ن: 'النون', ه: 'الهاء', و: 'الواو', ي: 'الياء', ء: 'الهمزة',
};
export const NOMS_LETTRES = {
  ...Object.fromEntries(Object.entries(NOMS).map(([lettre, nom]) => [lettre, `حرف ${nom}`])),
  ة: 'تاء مربوطة', ى: 'ألف مقصورة',
};
for (const [forme, base] of [['آ', 'ا'], ['أ', 'ء'], ['إ', 'ء'], ['ؤ', 'ء'], ['ئ', 'ء'], ['ٱ', 'ا']]) NOMS_LETTRES[forme] = NOMS_LETTRES[base];

// Le nom d'une lettre arabe seule ; tout le reste (lettre française, mot, nombre) revient tel quel.
export function nomLettre(lettre) {
  const seule = String(lettre ?? '').replace(/[\u064B-\u0652\u0640]/g, '');
  return Object.hasOwn(NOMS_LETTRES, seule) ? NOMS_LETTRES[seule] : lettre;
}

// Q.2 : le son tenu avec force. ب ت د ك ne peuvent pas être tenus : trois coups nets.
// L'écriture est celle du son enregistré : les plus longs et les plus stables ont été retenus (tools/mesures-voix.json).
export const SONS_TENUS = {
  ا: 'آآآآآ', م: 'ممممم', س: 'سسسسسس', ي: 'إييي', ر: 'رررر', ن: 'نننننن', ل: 'لللللل', ف: 'فففففف', و: 'أووووو',
  ب: 'بْ بْ بْ', ت: 'تْ تْ تْ', د: 'دْ دْ دْ', ك: 'كْ كْ كْ',
};
