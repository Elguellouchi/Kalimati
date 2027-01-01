// messages-copie.js — « Copie claire » (01/01/2027) : les phrases neuves de la sauvegarde, chacune en quatre écritures.
// Rôle : dire à l'adulte si la sauvegarde est finie, le geste qui reste, et si ses photos sont dedans. Le ✅ n'est dans aucune phrase d'ici : il
//   vient seulement à la fin, avec « donne_fait » (messages-adultes.js). Le début et la fin ne se ressemblent donc plus, en arabe non plus.
// Dépendances : aucune. messages-adultes.js ajoute cette table à la sienne : on les lit toutes avec msg().
// API exportée : MESSAGES_COPIE.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-copie-claire.mjs, tools/test-lot-1-reparations.mjs (noms des boutons cités, quatre écritures).
// Darija et arabe : phrases n° 650 à 677, à lire par Aziz. Les mots viennent des phrases qu'il a déjà acceptées (n° 293 à 404). Jamais montrées à l'enfant.
const t = (fr, dr, drAr, ar) => ({ fr, dr, 'dr-ar': drAr, ar });

export const MESSAGES_COPIE = {
  // ---------- Le fichier est fabriqué, rien n'est encore gardé ----------
  copie_un_geste: t('La sauvegarde n’est pas encore finie : il reste un geste.', 'N-nouskha mazal ma salat: ba9a khotwa we7da.', 'النسخة مازال ما سالات: باقا خطوة وحدة.', 'النسخة الاحتياطية لم تنته بعد: بقيت خطوة واحدة.'),
  copie_deux_gestes: t('La sauvegarde n’est pas encore finie : il reste deux gestes.', 'N-nouskha mazal ma salat: ba9yin jouj khotwat.', 'النسخة مازال ما سالات: باقيين جوج خطوات.', 'النسخة الاحتياطية لم تنته بعد: بقيت خطوتان.'),
  copie_telecharger: t('Touchez « Télécharger le fichier » : il ira dans ce téléphone.', 'Dghtou 3la « Nezzlou l-milf »: ghadi yemchi l had t-tilifoun.', 'ضغطو على « نزّلو الملف »: غادي يمشي لهاد التيليفون.', 'المسوا « تنزيل الملف »: سيذهب إلى هذا الهاتف.'),
  copie_b_telecharger: t('Télécharger le fichier', 'Nezzlou l-milf', 'نزّلو الملف', 'تنزيل الملف'),
  copie_choisir: t('Touchez « Choisir où garder le fichier », puis choisissez une place : Fichiers, Drive ou e-mail.',
    'Dghtou 3la « Khtarou fin t7ettou l-milf », mn be3d khtarou blassa: Fichiers, Drive wla l-email.',
    'ضغطو على « ختارو فين تحطو الملف »، من بعد ختارو بلاصة: الملفات، درايف ولا البريد الإلكتروني.',
    'المسوا « اختيار مكان الملف »، ثم اختاروا مكانا: الملفات أو درايف أو البريد الإلكتروني.'),
  copie_b_choisir: t('Choisir où garder le fichier', 'Khtarou fin t7ettou l-milf', 'ختارو فين تحطو الملف', 'اختيار مكان الملف'),
  copie_annule_partage: t('Aucune place n’a été choisie : le fichier n’est pas gardé.', 'Ma khtartou 7tta blassa: l-milf ma te7fedch.', 'ما ختارتو حتى بلاصة: الملف ما تحفظش.', 'لم تختاروا أي مكان: الملف لم يُحفظ.'),

  // ---------- Le fichier est parti : l'adulte vérifie ----------
  copie_trouver: t('Vous le voyez ? Touchez « Je l’ai trouvé ». La date changera à ce moment-là.', 'Cheftouh? Dghtou 3la « L9itou ». 3ad ghadi ytbeddel t-tarikh.', 'شفتوه؟ ضغطو على « لقيتو ». عاد غادي يتبدل التاريخ.', 'هل ترونه؟ المسوا « وجدته ». عندها فقط يتغير التاريخ.'),
  copie_appli: t('Kalimati a donné ce fichier à l’application choisie :', 'Kalimati 3tat had l-milf l t-tatbi9 li khtartou:', 'كلماتي عطات هاد الملف للتطبيق اللي ختارتو:', 'سلّم كلماتي هذا الملف إلى التطبيق الذي اخترتموه:'),
  copie_appli_voir: t('Ouvrez cette application et vérifiez qu’il y est bien.', '7lou dak t-tatbi9 w t2ekkdou annaho kayn temma.', 'حلو داك التطبيق وتأكدو أنه كاين تما.', 'افتحوا ذلك التطبيق وتأكدوا من وجوده هناك.'),
  copie_date_ratee: t('Le fichier est gardé, mais la date n’a pas pu s’écrire dans ce téléphone. L’ancienne date reste affichée.',
    'L-milf kayn, walakin t-tarikh ma tktebch f had t-tilifoun. Ghadi yb9a t-tarikh l-9dim.',
    'الملف كاين، ولكن التاريخ ما تكتبش فهاد التيليفون. غادي يبقى التاريخ القديم.',
    'الملف موجود، لكن لم نتمكن من كتابة التاريخ في هذا الهاتف. سيبقى التاريخ القديم ظاهرا.'),

  // ---------- Les photos et les voix : l'adulte choisit ----------
  copie_question: t('Il y a des photos ou des voix à vous dans Kalimati. Les ajouter à la sauvegarde ?', 'Kaynin tsawer wla aswat dyalkoum f Kalimati. Bghitou tzidouhom f n-nouskha?', 'كاينين تصاور ولا أصوات ديالكم فكلماتي. بغيتو تزيدوهم فالنسخة؟', 'توجد صور أو أصوات لكم في كلماتي. هل تريدون إضافتها إلى النسخة؟'),
  copie_avec: t('Oui, avec les photos et les voix', 'Iyeh, b t-tsawer w l-aswat', 'إيه، بالتصاور والأصوات', 'نعم، مع الصور والأصوات'),
  copie_sans: t('Non, sans les photos ni les voix', 'La, bla tsawer w bla aswat', 'لا، بلا تصاور وبلا أصوات', 'لا، من دون الصور والأصوات'),

  // ---------- Pourquoi la date est vieille ----------
  copie_explique: t('Kalimati ne sauvegarde pas tout seul. La date change seulement quand une sauvegarde est finie.', 'Kalimati ma kat7fedch bou7dha. T-tarikh kaytbeddel ghir melli katsali n-nouskha.', 'كلماتي ما كتحفظش بوحدها. التاريخ كيتبدل غير ملي كتسالي النسخة.', 'كلماتي لا ينشئ النسخة وحده. يتغير التاريخ فقط عندما تنتهي النسخة.'),
  copie_refaire: t('Après de nouvelles photos ou de nouvelles voix, refaites une sauvegarde.', 'Ila zedtou tsawer wla aswat jdad, 3awdou n-nouskha.', 'إلا زدتو تصاور ولا أصوات جداد، عاودو النسخة.', 'إذا أضفتم صورا أو أصواتا جديدة، فأعيدوا النسخة.'),
  copie_un_enfant: t('Cette sauvegarde est pour un seul enfant, celui qui est ouvert. Faites-en une pour chaque enfant.', 'Had n-nouskha dyal tfel wa7ed, li m7loul daba. Dirou nouskha l kol tfel.', 'هاد النسخة ديال طفل واحد، اللي محلول دابا. ديرو نسخة لكل طفل.', 'هذه النسخة لطفل واحد، وهو المفتوح الآن. أنشئوا نسخة لكل طفل.'),

  // ---------- Commencée, pas finie : dit partout où la date est dite ----------
  copie_commencee: t('Une sauvegarde est commencée, pas finie.', 'Kayna nouskha bditouha w mazal ma salat.', 'كاينة نسخة بديتوها ومازال ما سالات.', 'هناك نسخة بدأتموها ولم تنته بعد.'),
  copie_progres: t('Commencée, pas finie', 'Bdat w ma salatch', 'بدات وما سالاتش', 'بدأت ولم تنته'),
  copie_pastille: t('Sauvegarde · à finir', 'N-nouskha · ma salatch', 'النسخة · ما سالاتش', 'النسخة · لم تنته'),
  copie_finir: t('Finir la sauvegarde', 'Kemmlou n-nouskha', 'كمّلو النسخة', 'إكمال النسخة'),
  copie_reprise: t('Vous l’avez commencée {quand}, avec ce fichier :', 'Bditouha {quand}, b had l-milf:', 'بديتوها {quand}، بهاد الملف:', 'بدأتموها {quand}، بهذا الملف:'),
  copie_perdue: t('Vous l’avez commencée {quand}, mais le fichier n’a pas été gardé. Il faut recommencer.', 'Bditouha {quand}, walakin l-milf ma te7fedch. Khasskoum t3awdou.', 'بديتوها {quand}، ولكن الملف ما تحفظش. خاصكم تعاودو.', 'بدأتموها {quand}، لكن الملف لم يُحفظ. يجب أن تعيدوا المحاولة.'),
  copie_recommencer: t('Recommencer la sauvegarde', '3awdou n-nouskha', 'عاودو النسخة', 'إعادة النسخة'),
  copie_annuler: t('Annuler cette sauvegarde', 'Ilgha had n-nouskha', 'إلغاء هاد النسخة', 'إلغاء هذه النسخة'),
  copie_annulee: t('Sauvegarde annulée. Rien n’est effacé dans ce téléphone.', 'N-nouskha tlghat. Walou ma tmse7 f had t-tilifoun.', 'النسخة تلغات. والو ما تمسح فهاد التيليفون.', 'أُلغيت النسخة. لم يُمسح شيء من هذا الهاتف.'),

  // ---------- Le détail du fichier, et l'écran « Stockage » ----------
  copie_detail: t('Ce qu’il y a dans le fichier', 'Chno kayn f l-milf', 'شنو كاين فالملف', 'ما يوجد في الملف'),
  copie_stockage: t('La sauvegarde se prépare. Finissez-la avant de nettoyer : Réglages parent › Sauvegarde et restauration.',
    'N-nouskha katwejjed. Kemmlouha 9bel ma tne99iw: I3dadat l-walidin › N-naskh l-i7tiyati w l-istirja3.',
    'النسخة كتوجد. كمّلوها قبل ما تنقيو: إعدادات الوالدين › النسخ الاحتياطي والاسترجاع.',
    'النسخة قيد التحضير. أكملوها قبل التنظيف: إعدادات الوالدين › النسخ الاحتياطي والاسترجاع.'),
};
