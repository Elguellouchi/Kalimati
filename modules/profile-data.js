// Fichier : modules/profile-data.js
// Rôle : Lot U — les profils d'usage de Kalimati (parent, orthophoniste, pédopsychiatre/psy, AVS/école),
//        leurs textes en français, darija et arabe, et la mémoire du profil choisi sur cet appareil.
// Version : v10.91 (Lot U).
// Dépendances : aucune (module pur, lisible par les tests Node).
// API exportée : USAGE_PROFILE_KEY, PROFILE_IDS, DEFAULT_PROFILE, PROFILES, profileStrings, isProfileId,
//   cleanProfileId, readUsageProfile, writeUsageProfile, defaultMeasurePlace, profileDestinations,
//   profileHomeDoors.
// État partagé : aucun. Le profil vit dans le stockage local de l'appareil (clé « usageProfile »,
//   préfixée « essai- » dans la version d'essai). Il ne part jamais sur le réseau, n'entre ni dans la
//   sauvegarde ni dans la fiche de suivi : c'est un réglage de l'appareil, pas une donnée d'enfant.
// Journal erreurs : aucun (lecture/écriture protégées, retour au profil « parent » en cas de souci).
// Tests : tools/test-lot-u.mjs.
//
// Textes darija et arabe : écrits pour ce lot, à faire relire par un locuteur natif avant publication.

export const USAGE_PROFILE_KEY = 'usageProfile';
export const PROFILE_IDS = ['parent', 'ortho', 'psy', 'ecole'];
export const DEFAULT_PROFILE = 'parent';

export const isProfileId = (id) => PROFILE_IDS.includes(id);
export const cleanProfileId = (id) => (isProfileId(id) ? id : DEFAULT_PROFILE);

// Icônes : noms du jeu local modules/ui-icons.js (jamais d'emoji pour une commande).
export const PROFILES = {
  parent: { id: 'parent', icon: 'heart', pro: false, measurePlace: 'maison' },
  ortho: { id: 'ortho', icon: 'chat', pro: true, measurePlace: 'cabinet' },
  psy: { id: 'psy', icon: 'stethoscope', pro: true, measurePlace: 'cabinet' },
  ecole: { id: 'ecole', icon: 'book', pro: true, measurePlace: 'ecole' },
};

// Où chaque profil peut commencer. « space » = espace de l'application ; « screen » = écran adulte.
// adult = true : l'espace demande le mode adulte (cadenas ouvert).
const DESTINATIONS = {
  ortho: [
    { id: 'cabinet', space: 'cabinet', adult: true, icon: 'stethoscope' },
    { id: 'ateliers', space: 'clinique', adult: false, icon: 'sparkle' },
    { id: 'grille', space: 'talk', adult: false, icon: 'chat' },
  ],
  psy: [
    { id: 'cabinet', space: 'cabinet', adult: true, icon: 'stethoscope' },
    { id: 'suivi', space: 'progress', adult: true, icon: 'chart' },
    { id: 'grille', space: 'talk', adult: false, icon: 'chat' },
  ],
  ecole: [
    { id: 'grille', space: 'talk', adult: false, icon: 'chat' },
    { id: 'journee', space: 'routines', adult: false, icon: 'calendar' },
    { id: 'seance', space: 'progress', adult: true, icon: 'clock' },
  ],
  parent: [],
};

export function profileDestinations(id) {
  return (DESTINATIONS[cleanProfileId(id)] || []).map((item) => ({ ...item }));
}

// Lot X (L X-08) : porte supplémentaire « Résumé pour le rendez-vous » pour les profils psy et ortho.
// Elle ne change pas les départs (DESTINATIONS) : elle s'ajoute seulement aux portes de l'Accueil.
const HOME_EXTRA = {
  ortho: [{ id: 'resume', space: 'resume', adult: true, icon: 'printer' }],
  psy: [{ id: 'resume', space: 'resume', adult: true, icon: 'printer' }],
};
export const profileHomeDoors = (id) => [
  ...profileDestinations(id),
  ...(HOME_EXTRA[cleanProfileId(id)] || []).map((item) => ({ ...item })),
];

export const defaultMeasurePlace = (id) => PROFILES[cleanProfileId(id)].measurePlace;

const STRINGS = {
  fr: {
    proQuestion: 'Vous êtes professionnel ?',
    pickTitle: 'Qui utilise Kalimati sur cet appareil ?',
    pickNote: 'Chaque profil a son propre démarrage. Vous pourrez changer plus tard.',
    name_parent: 'Parent ou famille',
    sub_parent: 'La grille de mon enfant, à la maison',
    name_ortho: 'Orthophoniste',
    sub_ortho: 'Ateliers guidés, cabinet de plusieurs enfants',
    name_psy: 'Pédopsychiatre ou psychologue',
    sub_psy: 'Fiches de suivi des familles, bilans',
    name_ecole: 'AVS, enseignant ou éducateur',
    sub_ecole: 'La grille de l’enfant en classe, la journée',
    stepLang: '1 sur 3 · Langue',
    stepStart: '2 sur 3 · Par où commencer',
    stepReady: '3 sur 3 · Votre espace est prêt',
    langTitle: 'Dans quelle langue voulez-vous l’application ?',
    startTitle: 'Par où voulez-vous commencer ?',
    readyTitle: 'Votre espace est prêt',
    readyHome: 'Sur l’accueil, vous trouverez :',
    dest_cabinet: 'Mon cabinet · plusieurs enfants',
    destNote_cabinet: 'Fiches pseudonymisées, sans prénom ni photo.',
    dest_ateliers: 'Ateliers guidés',
    destNote_ateliers: 'Séance du jour, verbes, attendre, cahier de vie, cartes d’urgence.',
    dest_suivi: 'Suivi et bilans',
    destNote_suivi: 'Objectifs, graphiques, questionnaire trimestriel.',
    dest_grille: 'La grille de l’enfant',
    destNote_grille: 'Les images pour parler.',
    dest_journee: 'La journée en images',
    destNote_journee: 'Routine et étapes de la classe.',
    dest_seance: 'Noter une séance à l’école',
    destNote_seance: 'Compter les demandes, lieu « école » déjà choisi.',
    dest_resume: 'Résumé pour le rendez-vous',
    destNote_resume: 'Une feuille A4 sur 8 semaines, à imprimer ou montrer.',
    studyLabel: 'Cacher les jeux pendant la classe',
    studyNote: 'Seules la grille, la journée et les émotions restent visibles.',
    privacy: 'Tout reste sur cet appareil. Aucun compte n’est créé.',
    open: 'Ouvrir mon espace',
    next: 'Suivant',
    back: 'Retour',
    later: 'Plus tard',
    homeTitle_ortho: 'Espace orthophoniste',
    homeTitle_psy: 'Espace pédopsychiatre',
    homeTitle_ecole: 'Espace école',
    homeLocked: 'Restez appuyé 3 secondes sur le cadenas pour ouvrir les espaces adultes.',
    profileLine: 'Profil de cet appareil : ',
    change: 'Changer',
    changeTitle: 'Changer le profil de cet appareil',
    changeNote: 'Rien n’est effacé : les cartes, voix, photos et essais restent en place.',
    saved: 'Profil enregistré.',
  },
  dr: {
    proQuestion: 'واش نتا مهني؟',
    pickTitle: 'شكون اللي كيخدم بكاليماتي ف هاد الجهاز؟',
    pickNote: 'كل بروفيل عندو البداية ديالو. تقدر تبدل من بعد.',
    name_parent: 'الوالدين ولا العائلة',
    sub_parent: 'الشبكة ديال ولدي، ف الدار',
    name_ortho: 'أرطوفونيست',
    sub_ortho: 'ورشات موجهة، عيادة فيها بزاف ديال الدراري',
    name_psy: 'طبيب نفسي ديال الأطفال ولا أخصائي نفسي',
    sub_psy: 'بطاقات التتبع ديال العائلات، الحصيلة',
    name_ecole: 'مرافق، أستاذ ولا مربي',
    sub_ecole: 'الشبكة ديال الطفل ف القسم، النهار',
    stepLang: '1 من 3 · اللغة',
    stepStart: '2 من 3 · منين نبداو',
    stepReady: '3 من 3 · الفضاء ديالك واجد',
    langTitle: 'بأشمن لغة بغيتي التطبيق؟',
    startTitle: 'منين بغيتي تبدا؟',
    readyTitle: 'الفضاء ديالك واجد',
    readyHome: 'ف الصفحة الرئيسية غادي تلقى:',
    dest_cabinet: 'العيادة ديالي · بزاف ديال الدراري',
    destNote_cabinet: 'بطاقات بلا سمية بلا تصويرة.',
    dest_ateliers: 'ورشات موجهة',
    destNote_ateliers: 'حصة اليوم، الأفعال، نتسنى دوري، كناش الحياة، بطاقات الاستعجال.',
    dest_suivi: 'التتبع والحصيلة',
    destNote_suivi: 'الأهداف، المبيانات، الاستمارة كل تلت شهور.',
    dest_grille: 'الشبكة ديال الطفل',
    destNote_grille: 'التصاور باش يهضر.',
    dest_journee: 'النهار بالتصاور',
    destNote_journee: 'الروتين والمراحل ديال القسم.',
    dest_seance: 'نسجل حصة ف المدرسة',
    destNote_seance: 'نحسبو الطلبات، المكان « المدرسة » مختار من قبل.',
    dest_resume: 'ملخص للموعد',
    destNote_resume: 'ورقة A4 على 8 أسابيع، للطبع ولا للعرض.',
    studyLabel: 'خبي اللعب ف وقت القسم',
    studyNote: 'غير الشبكة، النهار والمشاعر اللي كيبقاو باينين.',
    privacy: 'كلشي كيبقى ف هاد الجهاز. ما كيتصاوب حتى حساب.',
    open: 'حل الفضاء ديالي',
    next: 'التالي',
    back: 'رجوع',
    later: 'من بعد',
    homeTitle_ortho: 'فضاء الأرطوفونيست',
    homeTitle_psy: 'فضاء الطبيب النفسي',
    homeTitle_ecole: 'فضاء المدرسة',
    homeLocked: 'بقا ضاغط 3 ثواني على القفل باش تحل فضاءات الكبار.',
    profileLine: 'البروفيل ديال هاد الجهاز: ',
    change: 'بدل',
    changeTitle: 'بدل البروفيل ديال هاد الجهاز',
    changeNote: 'والو ما كيتمسح: الكارطات، الأصوات، التصاور والمحاولات كيبقاو.',
    saved: 'البروفيل تسجل.',
  },
  ar: {
    proQuestion: 'هل أنت مهني؟',
    pickTitle: 'من يستخدم كاليماتي على هذا الجهاز؟',
    pickNote: 'لكل ملف بداية خاصة به. يمكنك التغيير لاحقًا.',
    name_parent: 'الوالدان أو العائلة',
    sub_parent: 'شبكة طفلي، في المنزل',
    name_ortho: 'أخصائي تقويم النطق',
    sub_ortho: 'ورشات موجهة، عيادة لعدة أطفال',
    name_psy: 'طبيب نفسي للأطفال أو أخصائي نفسي',
    sub_psy: 'بطاقات متابعة العائلات، التقييمات',
    name_ecole: 'مرافق مدرسي، مدرّس أو مربٍّ',
    sub_ecole: 'شبكة الطفل في القسم، اليوم',
    stepLang: '١ من ٣ · اللغة',
    stepStart: '٢ من ٣ · من أين نبدأ',
    stepReady: '٣ من ٣ · فضاؤك جاهز',
    langTitle: 'بأي لغة تريد التطبيق؟',
    startTitle: 'من أين تريد أن تبدأ؟',
    readyTitle: 'فضاؤك جاهز',
    readyHome: 'ستجد في الصفحة الرئيسية:',
    dest_cabinet: 'عيادتي · عدة أطفال',
    destNote_cabinet: 'بطاقات بأسماء مستعارة، بلا اسم ولا صورة.',
    dest_ateliers: 'ورشات موجهة',
    destNote_ateliers: 'حصة اليوم، الأفعال، انتظار الدور، دفتر الحياة، بطاقات الطوارئ.',
    dest_suivi: 'المتابعة والتقييمات',
    destNote_suivi: 'الأهداف، الرسوم البيانية، الاستبيان الفصلي.',
    dest_grille: 'شبكة الطفل',
    destNote_grille: 'الصور للتواصل.',
    dest_journee: 'اليوم بالصور',
    destNote_journee: 'روتين القسم ومراحله.',
    dest_seance: 'تسجيل حصة في المدرسة',
    destNote_seance: 'عدّ الطلبات، والمكان « المدرسة » مختار مسبقًا.',
    dest_resume: 'ملخص للموعد',
    destNote_resume: 'ورقة A4 عن ثمانية أسابيع، للطباعة أو العرض.',
    studyLabel: 'إخفاء الألعاب أثناء القسم',
    studyNote: 'تبقى الشبكة واليوم والمشاعر فقط ظاهرة.',
    privacy: 'كل شيء يبقى على هذا الجهاز. لا يُنشأ أي حساب.',
    open: 'افتح فضائي',
    next: 'التالي',
    back: 'رجوع',
    later: 'لاحقًا',
    homeTitle_ortho: 'فضاء تقويم النطق',
    homeTitle_psy: 'فضاء الطبيب النفسي',
    homeTitle_ecole: 'فضاء المدرسة',
    homeLocked: 'اضغط مطولًا 3 ثوانٍ على القفل لفتح فضاءات الكبار.',
    profileLine: 'ملف هذا الجهاز: ',
    change: 'تغيير',
    changeTitle: 'تغيير ملف هذا الجهاز',
    changeNote: 'لا يُحذف شيء: البطاقات والأصوات والصور والمحاولات تبقى.',
    saved: 'تم حفظ الملف.',
  },
};

export const PROFILE_STRING_LANGS = Object.keys(STRINGS);

export function profileStrings(code) {
  // Un texte absent dans une langue retombe sur le français : jamais de trou à l'écran.
  return { ...STRINGS.fr, ...(STRINGS[code] || {}) };
}

function storage() {
  return globalThis.KalimatiStorage || null;
}

export function readUsageProfile() {
  try {
    const value = storage()?.getItem(USAGE_PROFILE_KEY);
    return cleanProfileId(value);
  } catch {
    return DEFAULT_PROFILE;
  }
}

// Renvoie true si le profil est bien gardé. Un identifiant inconnu n'est jamais écrit.
export function writeUsageProfile(id) {
  if (!isProfileId(id)) return false;
  try {
    return Boolean(storage()?.setItem(USAGE_PROFILE_KEY, id));
  } catch {
    return false;
  }
}
