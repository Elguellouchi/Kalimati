// Fichier : modules/carnet-i18n.js
// Rôle : Lot X — textes du carnet du jour en français, darija latine, darija arabe et arabe.
// Version : v10.93 (Lot X, L X-17).
// Dépendances : lot-x-i18n.js.
// API exportée : CARNET_TEXT, carnetT.
// État partagé : aucun.
// Journal erreurs : via lot-x-i18n.js si une clé manque.
// Tests : tools/test-lot-x.mjs.
// Textes darija et arabe : à relire par un locuteur natif avant publication.

import { makeText } from './lot-x-i18n.js';

const t = (fr, dr, drAr, ar) => ({ fr, dr, 'dr-ar': drAr, ar });

export const CARNET_TEXT = {
  quickBtn: t('＋ Noter', '＋ Sajjlou', '＋ سجلو', '＋ تسجيل'),
  quickAria: t('Noter un moment du jour', 'Sajjlou lahda mn nhar', 'سجلو لحظة من النهار', 'تسجيل لحظة من اليوم'),
  chooseTitle: t('Que voulez-vous noter ?', 'Chno bghitou tsajjlou?', 'شنو بغيتو تسجلو؟', 'ماذا تريدون أن تسجّلوا؟'),
  sectionTags: t('Le quotidien, en un toucher', 'Nhar, b lamsa wa7da', 'النهار، بلمسة واحدة', 'اليوم، بلمسة واحدة'),
  sectionMarks: t('Un changement (repère sur les graphiques)', 'Taghyir (3alama f l-mibayanat)', 'تغيير (علامة فالمبيانات)', 'تغيير (علامة على الرسوم)'),
  whoLabel: t('Qui note ?', 'Chkoun kaysajjel?', 'شكون كيسجل؟', 'من يسجّل؟'),
  who_parents: t('Parents', 'L-walidin', 'الوالدين', 'الوالدان'),
  who_psy: t('Psy', 'Ikhtissai', 'أخصائي', 'أخصائي'),
  who_ortho: t('Orthophoniste', 'Ortofonist', 'أخصائي النطق', 'أخصائي النطق'), // Lot AL (A06-50) : mêmes mots que le profil et les jeux
  who_teacher: t('École / AVS', 'L-mdrasa / l-murafik', 'المدرسة / المرافق', 'المدرسة / المرافق'),
  who_doctor: t('Santé', 'S-s7a', 'الصحة', 'الصحة'),
  who_other: t('Autre', 'Akhor', 'آخر', 'آخر'),
  tag_sommeil_bien: t('Bien dormi', 'N3es mzyan', 'نعس مزيان', 'نام جيداً'),
  tag_sommeil_dur: t('Nuit difficile', 'Lila s3iba', 'ليلة صعيبة', 'ليلة صعبة'),
  tag_moment_difficile: t('Moment difficile', 'Lahda s3iba', 'لحظة صعيبة', 'لحظة صعبة'),
  tag_nouveau_mot: t('Nouveau mot', 'Kelma jdida', 'كلمة جديدة', 'كلمة جديدة'),
  tag_echange: t('Bel échange', 'Tawassol mzyan', 'تواصل مزيان', 'تواصل جميل'),
  tag_ecole: t('École', 'L-mdrasa', 'المدرسة', 'المدرسة'),
  tag_repas: t('Repas', 'L-makla', 'الماكلة', 'الوجبة'),
  tag_sante: t('Santé', 'S-s7a', 'الصحة', 'الصحة'),
  mark_repere_sante: t('Changement santé (médicament, rythme)', 'Taghyir f s-s7a (dwa, routin)', 'تغيير فالصحة (دوا، روتين)', 'تغيير صحي (دواء، روتين)'),
  mark_repere_ecole: t('Changement école (rentrée, nouvelle AVS)', 'Taghyir f l-mdrasa (dokhoul, murafik jdid)', 'تغيير فالمدرسة (دخول، مرافق جديد)', 'تغيير مدرسي (دخول، مرافق جديد)'),
  mark_repere_maison: t('Changement maison (déménagement, naissance, voyage)', 'Taghyir f dar (na9la, mawloud, safar)', 'تغيير فالدار (نقلة، مولود، سفر)', 'تغيير في البيت (انتقال، مولود، سفر)'),
  mark_repere_vacances: t('Vacances', 'L-3otla', 'العطلة', 'العطلة'),
  mark_repere_autre: t('Autre changement', 'Taghyir akhor', 'تغيير آخر', 'تغيير آخر'),
  saved: t('Noté.', 'Tsajjel.', 'تسجل.', 'تم التسجيل.'),
  addWord: t('Ajouter un mot ?', 'Tzidou kelma?', 'تزيدو كلمة؟', 'إضافة كلمة؟'),
  // Lot AL (A21-02, A21-08, A21-09, A21-10) : messages et choix de période du carnet.
  notSaved: t('Pas enregistré. Réessayez.', 'Ma tsajjelch. 3awdou jarrbou.', 'ما تسجلش. عاودو جربو.', 'لم يتم الحفظ. حاولوا مرة أخرى.'),
  dayRefused: t('Choisissez un jour entre aujourd’hui et 120 jours en arrière.', 'Khtarou nhar bin l-youm w 120 nhar l-lour.', 'ختارو نهار بين اليوم و 120 نهار للور.', 'اختاروا يوماً بين اليوم و120 يوماً للخلف.'),
  emptyFilter: t('Rien pour ce filtre.', 'Walou f had l-filter.', 'والو فهاد الفلتر.', 'لا شيء في هذه التصفية.'),
  emptyAll: t('Rien de noté.', 'Ma kayn chi 7aja.', 'ما كاين شي حاجة.', 'لا شيء مسجلاً.'),
  periodLabel: t('Période', 'L-fatra', 'الفترة', 'الفترة'),
  period14: t('14 jours', '14 nhar', '14 نهار', '14 يوماً'),
  period120: t('120 jours', '120 nhar', '120 نهار', '120 يوماً'),
  periodAll: t('Tout le carnet', 'Daftar kamel', 'الدفتر كامل', 'الدفتر كاملاً'),
  screenSub120: t('Les 120 derniers jours, sur cet appareil.', 'Akhir 120 nhar, f had jihaz.', 'آخر 120 نهار، فهاد الجهاز.', 'آخر 120 يوماً، على هذا الجهاز.'),
  screenSubAll: t('Tout le carnet, sur cet appareil.', 'Daftar kamel, f had jihaz.', 'الدفتر كامل، فهاد الجهاز.', 'الدفتر كاملاً، على هذا الجهاز.'),
  notePlaceholder: t('Un mot sur ce moment', 'Kelma 3la had lahda', 'كلمة على هاد اللحظة', 'كلمة عن هذه اللحظة'),
  saveNote: t('Enregistrer le mot', 'Sajjlou l-kelma', 'سجلو الكلمة', 'حفظ الكلمة'),
  skip: t('Non merci', 'La chokran', 'لا شكرا', 'لا شكراً'),
  abcLink: t('Remplir l’ABC complet', 'Kemmlou l-ABC kamel', 'كملو الـ ABC كامل', 'ملء سجل ABC كاملاً'),
  markDateTitle: t('Quel jour ?', 'Achmen nhar?', 'أشمن نهار؟', 'أي يوم؟'),
  today: t('Aujourd’hui', 'L-youm', 'اليوم', 'اليوم'),
  pastDay: t('Un jour passé', 'Nhar fat', 'نهار فات', 'يوم سابق'),
  dayLabel: t('Date du repère', 'Tarikh l-3alama', 'تاريخ العلامة', 'تاريخ العلامة'),
  maxDays: t('Jusqu’à 120 jours en arrière.', '7ta 120 nhar l-lour.', 'حتى 120 نهار للور.', 'حتى 120 يوماً للخلف.'),
  confirm: t('Valider', 'Akkdou', 'أكدو', 'تأكيد'),
  cancel: t('Annuler', 'Ilgha', 'إلغاء', 'إلغاء'),
  close: t('Fermer', 'Sed', 'سد', 'إغلاق'),
  screenTitle: t('Carnet du jour', 'Daftar nhar', 'دفتر النهار', 'دفتر اليوم'),
  screenSub: t('Les 14 derniers jours, sur cet appareil.', 'Akhir 14 nhar, f had jihaz.', 'آخر 14 نهار، فهاد الجهاز.', 'آخر 14 يوماً، على هذا الجهاز.'),
  filterLabel: t('Filtrer par élément', 'Filter 7asab l-3onsor', 'فلتر حسب العنصر', 'تصفية حسب العنصر'),
  filterAll: t('Tous', 'Koulchi', 'الكل', 'الكل'),
  filterMarks: t('Changements', 'T-taghyirat', 'التغييرات', 'التغييرات'),
  exportCsv: t('Exporter en CSV', 'Saddrou CSV', 'صدّرو CSV', 'تصدير CSV'),
  includeNotes: t('Inclure les notes', 'Zidou l-mola7adat', 'زيدو الملاحظات', 'تضمين الملاحظات'),
  exported: t('Export CSV préparé.', 'Tasdir CSV wajed.', 'تصدير CSV واجد.', 'تم تجهيز ملف CSV.'),
  empty: t('Rien de noté sur ces 14 jours.', 'Ma kayn chi 7aja f had 14 nhar.', 'ما كاين شي حاجة فهاد 14 نهار.', 'لا شيء مسجلاً في هذه الأيام الـ14.'),
  edit: t('Modifier le mot', 'Beddlou l-kelma', 'بدلو الكلمة', 'تعديل الكلمة'),
  delete: t('Retirer', '7ayydou', 'حيّدو', 'إزالة'),
  deleted: t('Retiré.', 'T7ayyad.', 'تحيّد.', 'تمت الإزالة.'),
  notedBy: t('noté par {who}', 'sajjlo {who}', 'سجلو {who}', 'سجّله {who}'),
  csvDate: t('date', 'Tarikh', 'التاريخ', 'التاريخ'),
  csvElement: t('élément', 'L-3onsor', 'العنصر', 'العنصر'),
  csvType: t('type', 'N-no3', 'النوع', 'النوع'),
  csvWho: t('qui', 'Chkoun', 'شكون', 'من'),
  csvNote: t('note', 'Mola7ada', 'ملاحظة', 'ملاحظة'),
  typeTag: t('note du jour', 'Mola7adat n-nhar', 'ملاحظة النهار', 'ملاحظة اليوم'),
  typeMark: t('repère', '3alama', 'علامة', 'علامة'),
  noteMax: t('140 caractères au plus', '140 7arf 3la l-akther', '140 حرف على الأكثر', '140 حرفاً كحد أقصى'),
  save: t('Enregistrer', 'Sajjlou', 'سجلو', 'حفظ'),
  changed: t('Carnet mis à jour.', 'Daftar tbeddel.', 'الدفتر تبدل.', 'تم تحديث الدفتر.'),
  loadError: t('Le carnet n’a pas pu s’ouvrir.', 'Ma 9derch daftar yt7al.', 'ما قدرش الدفتر يتحل.', 'تعذّر فتح الدفتر.'),
};

export const carnetT = makeText(CARNET_TEXT, 'modules/carnet-i18n.js');
