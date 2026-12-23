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
    title: t('Montrer avant de demander', 'Werriw 9bel ma t6lbou', 'وريو قبل ما تطلبو', 'أظهروا قبل أن تطلبوا'),
    points: {
      fr: ['Touchez deux ou trois images en parlant.', 'L’enfant apprend en vous regardant faire.', 'Puis attendez sa réponse, sans forcer.'],
      dr: ['9issou 3la jouj wla tlata tsawer w ntouma kat-hedrou.', 'Ttfel kiy3ellem melli kichoufkoum.', 'Men be3d tsennaw jaweb, bla ma tzidou.'],
      'dr-ar': ['قيسو على جوج ولا تلاتة تصاور و نتوما كتهضرو.', 'الطفل كيتعلم ملي كيشوفكم.', 'من بعد تسناو جواب، بلا ما تزيدو.'],
      ar: ['المسوا صورتين أو ثلاثاً وأنتم تتكلمون.', 'الطفل يتعلم حين يراكم تفعلون.', 'ثم انتظروا جوابه دون إلحاح.'],
    },
    example: t(
      'Avant de demander « Eau », touchez l’image de l’eau et dites le mot.',
      '9bel ma t6lbou « lma », 9issou 3la tswira dyal lma w 9oulou l-kelma.',
      'قبل ما تطلبو « الماء »، قيسو على تصويرة ديال الماء و قولو الكلمة.',
      'قبل أن تطلبوا « الماء »، المسوا صورة الماء وقولوا الكلمة.',
    ),
  },
  {
    id: 'attendre',
    icon: '⏳',
    title: t('Attendre 5 secondes en silence', 'Tsennaw 5 tawani b skat', 'تسناو 5 ثواني بسكات', 'انتظروا 5 ثوانٍ بصمت'),
    points: {
      fr: ['Posez la question avec vos images.', 'Comptez 5 secondes sans rien dire.', 'Puis aidez seulement si besoin.'],
      dr: ['Sowlou b tsawer dyalkoum.', '7esbou 5 tawani bla ma thedrou.', 'Men be3d 3awnou ghir ila 7taj.'],
      'dr-ar': ['سولو بالتصاور ديالكم.', 'حسبو 5 ثواني بلا ما تهضرو.', 'من بعد عاونو غير الا حتاج.'],
      ar: ['اطرحوا السؤال بصوركم.', 'عدّوا خمس ثوانٍ دون كلام.', 'ثم ساعدوا فقط إن احتاج.'],
    },
    example: t(
      'Après « Qu’est-ce que tu veux ? », comptez doucement jusqu’à cinq.',
      'Men be3d « chno bghiti? », 7esbou b chwiya 7ta 5.',
      'من بعد « شنو بغيتي؟ »، حسبو بشوية حتى 5.',
      'بعد « ماذا تريد؟ »، عدّوا بهدوء حتى خمسة.',
    ),
  },
  {
    id: 'feliciter',
    icon: '👏',
    title: t('Féliciter tout de suite et précisément', 'Chejj3ou f l-7in b kelma wad7a', 'شجّعو فالحين بكلمة واضحة', 'امدحوا فوراً وبوضوح'),
    points: {
      fr: ['Dites tout de suite ce qui est réussi.', 'Montrez le mot ou l’image utilisée.', 'Une voix douce suffit, sans surplus.'],
      dr: ['9oulou daba chno nje7.', 'Werriw l-kelma wla tswira.', 'Sout hani kafi, bla zyada.'],
      'dr-ar': ['قولو دابا شنو نجح.', 'وريو الكلمة ولا التصويرة.', 'صوت هاني كافي، بلا زيادة.'],
      ar: ['قولوا فوراً ما نجح.', 'أظهروا الكلمة أو الصورة.', 'صوت هادئ يكفي دون زيادة.'],
    },
    example: t(
      'Quand il touche « Encore », dites : « Tu as demandé encore, bravo ! »',
      'Melli i9iss « Zid », 9oulou : « Tlebti zid, mzyan ! »',
      'ملي يقيس « زيد »، قولو: « طلبتي زيد، مزيان! »',
      'عندما يلمس « المزيد »، قولوا: « طلبت المزيد، أحسنت! »',
    ),
  },
  {
    id: 'ajouter_mot',
    icon: '💬',
    title: t('Ajouter un mot à la phrase', 'Zidou kelma 3la jomla', 'زيدو كلمة على الجملة', 'أضيفوا كلمة إلى الجملة'),
    points: {
      fr: ['Partez de ce que l’enfant montre.', 'Ajoutez un mot court devant.', 'Dites la phrase complète, simplement.'],
      dr: ['Bdaw mn li kaywri t-tfel.', 'Zidou kelma 9sira 9dama.', '9oulou jomla kamla b sohoula.'],
      'dr-ar': ['بداو من اللي كيوري الطفل.', 'زيدو كلمة قصيرة قدامه.', 'قولو جملة كاملة بسهولة.'],
      ar: ['ابدؤوا مما يظهر الطفل.', 'أضيفوا كلمة قصيرة في البداية.', 'قولوا الجملة كاملة ببساطة.'],
    },
    example: t(
      'Il touche « Eau » : dites « Je veux de l’eau ».',
      'Ki9iss « Lma », 9oulou « Bghit lma ».',
      'كيقيس « الماء »، قولو « بغيت الماء ».',
      'يلمس « الماء »: قولوا « أريد الماء ».',
    ),
  },
  {
    id: 'prevenir',
    icon: '🔔',
    title: t('Prévenir avant un changement', 'Khabbrou 9bel t-taghyir', 'خبّرو قبل التغيير', 'أخبروا قبل التغيير'),
    points: {
      fr: ['Montrez l’image de l’activité suivante.', 'Nommez le changement avec peu de mots.', 'Laissez un court temps avant de passer.'],
      dr: ['Werriw tswira dyal chi haja jaya.', 'Semmiw t-taghyir b chwiya klam.', 'Khelliw chwiya wa9t 9bel.'],
      'dr-ar': ['وريو تصويرة ديال شي حاجة جاية.', 'سميو التغيير بشوية كلام.', 'خليو شوية وقت قبل.'],
      ar: ['أظهروا صورة النشاط التالي.', 'سمّوا التغيير بكلمات قليلة.', 'اتركوا وقتاً قصيراً قبل الانتقال.'],
    },
    example: t(
      'Avant de quitter le parc : montrez « Maison » et dites « On rentre ».',
      '9bel ma tkherjou mn l-jarda: werriw « Dar » w 9oulou « Ghadi nrj3ou ».',
      'قبل ما تخرجو من الجردة: وريو « الدار » و قولو « غادي نرجعو ».',
      'قبل مغادرة الحديقة: أظهروا « البيت » وقولوا « نعود ».',
    ),
  },
  {
    id: 'moment_difficile',
    icon: '🕊️',
    title: t('Pendant un moment difficile', 'F wa9t sa3ib', 'فوقت صعيب', 'خلال لحظة صعبة'),
    points: {
      fr: ['Parlez moins et baissez la voix.', 'Proposez le coin calme.', 'Reprenez ensemble après un temps.'],
      dr: ['Hedrou 9lil w n9sou sout.', '3erdou rokn l-hdou2.', 'Rj3ou b jouj men be3d chwiya.'],
      'dr-ar': ['هضرو قليل و نقصو الصوت.', 'عرضو ركن الهدوء.', 'رجعو بجوج من بعد شوية.'],
      ar: ['تكلموا أقل واخفضوا صوتكم.', 'اعرضوا الركن الهادئ.', 'ثم عودوا معاً بعد قليل.'],
    },
    example: t(
      'Il crie : montrez le coin calme, restez près, puis reprenez doucement.',
      'Ila srekh: werriw rokn l-hdou2, b9aw 7dah, men be3d rj3ou b chwiya.',
      'إلا صرخ: وريو ركن الهدوء، بقاو حداه، من بعد رجعو بشوية.',
      'إذا صرخ: أظهروا الركن الهادئ، ابقوا قريبين، ثم عودوا بهدوء.',
    ),
  },
  {
    id: 'meme_mot',
    icon: '🔁',
    title: t('Utiliser le même mot partout', 'Kheddmou nafs l-kelma f koul blasa', 'خدمو نفس الكلمة فكل بلاصة', 'استخدموا الكلمة نفسها في كل مكان'),
    points: {
      fr: ['Choisissez le mot des cartes.', 'Dites-le à la maison, à l’école.', 'Le même mot aide à comprendre.'],
      dr: ['Khtarou l-kelma dyal l-kartat.', '9oulouha f dar w f l-mdrasa.', 'Nafs l-kelma kat3awen 3la l-fhem.'],
      'dr-ar': ['ختارو الكلمة ديال الكارطات.', 'قولوها ف الدار و ف المدرسة.', 'نفس الكلمة كتعاون على الفهم.'],
      ar: ['اختاروا كلمة البطاقات.', 'قولوها في البيت والمدرسة.', 'الكلمة نفسها تساعد على الفهم.'],
    },
    example: t(
      'Si la carte dit « Toilettes », dites « toilettes » partout.',
      'Ila l-karata katgoul « Toilettes », 9oulou « toilettes » f koul blasa.',
      'إلا الكارطة كتقول « طواليط »، قولو « طواليط » فكل بلاصة.',
      'إذا قالت البطاقة « الحمام »، قولوا « الحمام » في كل مكان.',
    ),
  },
  {
    id: 'une_langue',
    icon: '🌍',
    title: t('Une langue à la fois', 'Logha wa7da f kol mera', 'لغة واحدة فكل مرة', 'لغة واحدة في كل مرة'),
    points: {
      fr: ['Montrez l’image dans une langue.', 'Dites le mot dans cette langue.', 'Puis passez à l’autre langue.'],
      dr: ['Werriw tswira b logha wa7da.', '9oulou l-kelma f had l-logha.', 'Men be3d douzou l-logha l-okhra.'],
      'dr-ar': ['وريو التصويرة بلغة واحدة.', 'قولو الكلمة فهاد اللغة.', 'من بعد دوزو للغة الأخرى.'],
      ar: ['أظهروا الصورة بلغة واحدة.', 'قولوا الكلمة بتلك اللغة.', 'ثم انتقلوا إلى اللغة الأخرى.'],
    },
    example: t(
      'Montrez « Lait », dites en français, puis redites en darija.',
      'Werriw « Lait », 9oulou b l-fransiya, men be3d 3awdou b d-darija.',
      'وريو « الحليب »، قولو بالفرنسية، من بعد عاودو بالدارجة.',
      'أظهروا « الحليب »، قولوا بالفرنسية، ثم أعيدوا بالدارجة.',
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
