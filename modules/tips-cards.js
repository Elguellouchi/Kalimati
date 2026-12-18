// Fichier : modules/tips-cards.js
// Rôle : Lot X — huit fiches conseils pour l'adulte, en français, darija latine, darija arabe et arabe.
// Version : v10.93 (Lot X, L X-13, L X-17).
// Dépendances : aucune (données pures, testables dans Node).
// API exportée : TIPS, TIP_IDS, tipById, tipText.
// État partagé : aucun. Les fiches épinglées vivent dans le réglage « pinnedTips » (focus-goals.js).
// Journal erreurs : aucun.
// Tests : tools/test-lot-x.mjs.
// Textes darija et arabe : à relire par un locuteur natif avant publication.

const t = (fr, dr, drAr, ar) => ({ fr, dr, 'dr-ar': drAr, ar });

export const TIPS = [
  {
    id: 'montrer',
    icon: '👀',
    title: t('Montrer avant de demander', 'Wri 9bel ma t6leb', 'وري قبل ما تطلب', 'أظهر قبل أن تطلب'),
    points: {
      fr: ['Touchez deux ou trois images en parlant.', 'L’enfant apprend en vous regardant faire.', 'Puis attendez sa réponse, sans forcer.'],
      dr: ['9iss 3la jouj wla tlata tsawer w nta kat-hder.', 'Ttfel kiy3ellem melli kichoufek.', 'Men be3d tsenna jaweb, bla ma tzid.'],
      'dr-ar': ['قيس على جوج ولا تلاتة تصاور و نتا كتهضر.', 'الطفل كيتعلم ملي كيشوفك.', 'من بعد تسنى جواب، بلا ما تزيد.'],
      ar: ['المس صورتين أو ثلاثاً وأنت تتكلم.', 'الطفل يتعلم حين يراك تفعل.', 'ثم انتظر جوابه دون إلحاح.'],
    },
    example: t(
      'Avant de demander « Eau », touchez l’image de l’eau et dites le mot.',
      '9bel ma t6leb « lma », 9iss 3la tswira dyal lma w 9oul l-kelma.',
      'قبل ما تطلب « الماء »، قيس على تصويرة ديال الماء و قول الكلمة.',
      'قبل أن تطلب « الماء »، المس صورة الماء وقل الكلمة.',
    ),
  },
  {
    id: 'attendre',
    icon: '⏳',
    title: t('Attendre 5 secondes en silence', 'Tsenna 5 d9ay9 b skout', 'تسنى 5 دقايق بسكوت', 'انتظر 5 ثوانٍ بصمت'),
    points: {
      fr: ['Posez la question avec vos images.', 'Comptez 5 secondes sans rien dire.', 'Puis aidez seulement si besoin.'],
      dr: ['Sowel b tsawer dyalek.', '7seb 5 d9ay9 bla kelma.', 'Men be3d 3awen ghir ila 7taj.'],
      'dr-ar': ['سول بالتصاور ديالك.', 'حسب 5 دقايق بلا كلمة.', 'من بعد عاون غير الا حتاج.'],
      ar: ['اطرح السؤال بصورك.', 'عدّ خمس ثوانٍ دون كلام.', 'ثم ساعد فقط إن احتاج.'],
    },
    example: t(
      'Après « Qu’est-ce que tu veux ? », comptez doucement jusqu’à cinq.',
      'Men be3d « chno bghiti? », 7seb b chwiya 7ta 5.',
      'من بعد « شنو بغيتي؟ »، حسب بشوية حتى 5.',
      'بعد « ماذا تريد؟ »، عدّ بهدوء حتى خمسة.',
    ),
  },
  {
    id: 'feliciter',
    icon: '👏',
    title: t('Féliciter tout de suite et précisément', 'Barrer f l-hin b kelma wad7a', 'برّر فالحين بكلمة واضحة', 'امدح فوراً وبوضوح'),
    points: {
      fr: ['Dites tout de suite ce qui est réussi.', 'Montrez le mot ou l’image utilisée.', 'Une voix douce suffit, sans surplus.'],
      dr: ['9oul daba chno nje7.', 'Wri l-kelma wla tswira.', 'Sout hani kafi, bla zyada.'],
      'dr-ar': ['قول دابا شنو نجح.', 'وري الكلمة ولا التصويرة.', 'صوت هاني كافي، بلا زيادة.'],
      ar: ['قل فوراً ما نجح.', 'أظهر الكلمة أو الصورة.', 'صوت هادئ يكفي دون زيادة.'],
    },
    example: t(
      'Quand il touche « Encore », dites : « Tu as demandé encore, bravo ! »',
      'Melli i9iss « Encore », 9oul: « Tlebti encore, bravo! »',
      'ملي يقيس « Encore »، قول: « طلبتي encore، bravo! »',
      'عندما يلمس « المزيد »، قل: « طلبت المزيد، أحسنت! »',
    ),
  },
  {
    id: 'ajouter_mot',
    icon: '💬',
    title: t('Ajouter un mot à la phrase', 'Zid kelma 3la jomla', 'زيد كلمة على الجملة', 'أضف كلمة إلى الجملة'),
    points: {
      fr: ['Partez de ce que l’enfant montre.', 'Ajoutez un mot court devant.', 'Dites la phrase complète, simplement.'],
      dr: ['Bda mn li kaywri t-tfel.', 'Zid kelma 9sira 9dama.', '9oul jomla kamla b sohoula.'],
      'dr-ar': ['بدا من اللي كيوري الطفل.', 'زيد كلمة قصيرة قدامه.', 'قول جملة كاملة بسهولة.'],
      ar: ['ابدأ مما يظهر الطفل.', 'أضف كلمة قصيرة في البداية.', 'قل الجملة كاملة ببساطة.'],
    },
    example: t(
      'Il touche « Eau » : dites « Je veux de l’eau ».',
      'Ki9iss « Lma », 9oul « Bghit lma ».',
      'كيقيّس « الماء »، قول « بغيت الماء ».',
      'يلمس « الماء »: قل « أريد الماء ».',
    ),
  },
  {
    id: 'prevenir',
    icon: '🔔',
    title: t('Prévenir avant un changement', 'Khabbar 9bel t-taghyir', 'خبّر قبل التغيير', 'أخبر قبل التغيير'),
    points: {
      fr: ['Montrez l’image de l’activité suivante.', 'Nommez le changement avec peu de mots.', 'Laissez un court temps avant de passer.'],
      dr: ['Wri tswira dyal chi haja jaya.', 'Semmi t-taghyir b chwiya klam.', 'Khelli chwiya wa9t 9bel.'],
      'dr-ar': ['وري تصويرة ديال شي حاجة جاية.', 'سمي التغيير بشوية كلام.', 'خلي شوية وقت قبل.'],
      ar: ['أظهر صورة النشاط التالي.', 'سمِّ التغيير بكلمات قليلة.', 'اترك وقتاً قصيراً قبل الانتقال.'],
    },
    example: t(
      'Avant de quitter le parc : montrez « Maison » et dites « On rentre ».',
      '9bel ma tkhrou mn l-mchich: wri « Dar » w 9oul « Ghadi nrj3ou ».',
      'قبل ما تخرجو من المشي: وري « الدار » و قول « غادي نرجعو ».',
      'قبل مغادرة الحديقة: أظهر « البيت » وقل « نعود ».',
    ),
  },
  {
    id: 'moment_difficile',
    icon: '🕊️',
    title: t('Pendant un moment difficile', 'F wa9t sa3ib', 'فوقت صعيب', 'خلال لحظة صعبة'),
    points: {
      fr: ['Parlez moins et baissez la voix.', 'Proposez le coin calme.', 'Reprenez ensemble après un temps.'],
      dr: ['Hder 9lil w n9ess sout.', '3red l-coin calm.', 'Rj3ou b jouj men be3d chwiya.'],
      'dr-ar': ['هضر قليل و نقص الصوت.', 'عرض الكوان كالم.', 'رجعو بجوج من بعد شوية.'],
      ar: ['تكلم أقل واخفض صوتك.', 'اعرض الركن الهادئ.', 'ثم عودا معاً بعد قليل.'],
    },
    example: t(
      'Il crie : montrez le coin calme, restez près, puis reprenez doucement.',
      'Ila srekh: wri l-coin calm, b9a 7dah, men be3d rj3ou b chwiya.',
      'إلا صرخ: وري الكوان كالم، بقا حداه، من بعد رجعو بشوية.',
      'إذا صرخ: أظهر الركن الهادئ، ابقَ قريباً، ثم عودا بهدوء.',
    ),
  },
  {
    id: 'meme_mot',
    icon: '🔁',
    title: t('Utiliser le même mot partout', 'Kheddem nafs l-kelma f koul blasa', 'خدم نفس الكلمة فكل بلاصة', 'استخدم الكلمة نفسها في كل مكان'),
    points: {
      fr: ['Choisissez le mot des cartes.', 'Dites-le à la maison, à l’école.', 'Le même mot aide à comprendre.'],
      dr: ['Khtar l-kelma dyal l-karart.', '9oulha f dar w f l-mdrasa.', 'Nafs l-kelma kat3awen 3la l-fhem.'],
      'dr-ar': ['ختار الكلمة ديال الكارطات.', 'قولها ف الدار و ف المدرسة.', 'نفس الكلمة كتعاون على الفهم.'],
      ar: ['اختر كلمة البطاقات.', 'قلها في البيت والمدرسة.', 'الكلمة نفسها تساعد على الفهم.'],
    },
    example: t(
      'Si la carte dit « Toilettes », dites « toilettes » partout.',
      'Ila l-karata katgoul « Toilettes », 9oul « toilettes » f koul blasa.',
      'إلا الكارطة كتقول « Toilettes »، قول « toilettes » فكل بلاصة.',
      'إذا قالت البطاقة « الحمام »، قل « الحمام » في كل مكان.',
    ),
  },
  {
    id: 'une_langue',
    icon: '🌍',
    title: t('Une langue à la fois', 'Logha wa7da f kol mera', 'لغة واحدة فكل مرة', 'لغة واحدة في كل مرة'),
    points: {
      fr: ['Montrez l’image dans une langue.', 'Dites le mot dans cette langue.', 'Puis passez à l’autre langue.'],
      dr: ['Wri tswira b logha wa7da.', '9oul l-kelma f had l-logha.', 'Men be3d dwez l-logha l-okhra.'],
      'dr-ar': ['وري التصويرة بلغة واحدة.', 'قول الكلمة فهاد اللغة.', 'من بعد دوز للغة الأخرى.'],
      ar: ['أظهر الصورة بلغة واحدة.', 'قل الكلمة بتلك اللغة.', 'ثم انتقل إلى اللغة الأخرى.'],
    },
    example: t(
      'Montrez « Lait », dites en français, puis redites en darija.',
      'Wri « Lait », 9oul b l-fransiya, men be3d 3awd b d-darija.',
      'وري « الحليب »، قول بالفرنسية، من بعد عاود بالدارجة.',
      'أظهر « الحليب »، قل بالفرنسية، ثم أعد بالدارجة.',
    ),
  },
];

export const TIP_IDS = TIPS.map((tip) => tip.id);
export const tipById = (id) => TIPS.find((tip) => tip.id === id) || null;

// Renvoie le texte d'une fiche pour la variante de langue demandée (fr, dr, dr-ar, ar).
export function tipText(tip, langKey = 'fr') {
  if (!tip) return null;
  const pick = (field) => (field && (field[langKey] ?? field.fr)) || '';
  return {
    id: tip.id,
    icon: tip.icon,
    title: pick(tip.title),
    points: Array.isArray(tip.points?.[langKey]) ? tip.points[langKey] : (tip.points?.fr || []),
    example: pick(tip.example),
  };
}
