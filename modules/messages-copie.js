// messages-copie.js — « Copie claire » (01/01/2027) : les phrases neuves de la sauvegarde, chacune en quatre écritures.
// Rôle : dire à l'adulte si la sauvegarde est finie, le geste qui reste, et si ses photos sont dedans. Le ✅ n'est dans aucune phrase d'ici : il
//   vient seulement à la fin, avec « donne_fait » (messages-adultes.js). Le début et la fin ne se ressemblent donc plus, en arabe non plus.
// Dépendances : aucune. messages-adultes.js ajoute cette table à la sienne : on les lit toutes avec msg().
// API exportée : MESSAGES_COPIE.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-copie-claire.mjs, tools/test-lot-1-reparations.mjs (noms des boutons cités, quatre écritures).
// Darija et arabe : phrases n° 650 à 687, à lire par Aziz. Les mots viennent des phrases qu'il a déjà acceptées (n° 293 à 404). Jamais montrées à l'enfant.
const t = (fr, dr, drAr, ar) => ({ fr, dr, 'dr-ar': drAr, ar });

export const MESSAGES_COPIE = {
  // ---------- Le fichier est fabriqué, rien n'est encore gardé ----------
  copie_un_geste: t('La sauvegarde n’est pas encore finie : il reste une étape.', 'N-nouskha mazal ma salat: ba9ia khotwa we7da.', 'النسخة مازال ما سالات: باقية خطوة وحدة.', 'النسخة الاحتياطية لم تنته بعد: بقيت خطوة واحدة.'),
  copie_deux_gestes: t('La sauvegarde n’est pas encore finie : il reste deux étapes. Après la première, revenez dans Kalimati.',
    'N-nouskha mazal ma salat: ba9yin jouj khotwat. Mn be3d l-lowla, rej3ou l Kalimati.',
    'النسخة مازال ما سالات: باقيين جوج خطوات. من بعد اللولة، رجعو لكلماتي.',
    'النسخة الاحتياطية لم تنته بعد: بقيت خطوتان. بعد الأولى، ارجعوا إلى كلماتي.'),
  copie_telecharger: t('Touchez « Télécharger le fichier » : il ira dans ce téléphone.', 'Dghtou 3la « Nezzlou l-milf »: ghadi yemchi l had t-tilifoun.', 'ضغطو على « نزّلو الملف »: غادي يمشي لهاد التيليفون.', 'المسوا « تنزيل الملف »: سيذهب إلى هذا الهاتف.'),
  copie_b_telecharger: t('Télécharger le fichier', 'Nezzlou l-milf', 'نزّلو الملف', 'تنزيل الملف'),
  copie_choisir: t('Touchez « Choisir où garder le fichier », puis choisissez un endroit, par exemple Drive ou Fichiers.',
    'Dghtou 3la « Khtarou fin t7ettou l-milf », mn be3d khtarou blassa, matalan Drive wla Fichiers.',
    'ضغطو على « ختارو فين تحطو الملف »، من بعد ختارو بلاصة، مثلا درايف ولا الملفات.',
    'المسوا « اختيار مكان الملف »، ثم اختاروا مكانا، مثلا درايف أو الملفات.'),
  copie_b_choisir: t('Choisir où garder le fichier', 'Khtarou fin t7ettou l-milf', 'ختارو فين تحطو الملف', 'اختيار مكان الملف'),
  copie_annule_partage: t('Aucun endroit n’a été choisi : le fichier n’est pas gardé.', 'Ma khtartou 7tta blassa: l-milf ma te7fedch.', 'ما ختارتو حتى بلاصة: الملف ما تحفظش.', 'لم تختاروا أي مكان: الملف لم يُحفظ.'),

  // ---------- Le fichier est parti : l'adulte vérifie ----------
  copie_trouver: t('Vous le voyez ? Touchez « Je l’ai trouvé ». La date changera à ce moment-là.', 'Cheftouh? Dghtou 3la « L9itou ». 3ad ghadi ytbeddel t-tarikh.', 'شفتوه؟ ضغطو على « لقيتو ». عاد غادي يتبدل التاريخ.', 'هل ترونه؟ المسوا « وجدته ». عندها فقط يتغير التاريخ.'),
  copie_trouver_date: t('Vous le voyez ? Touchez « Je l’ai trouvé ». La date écrite sera celle du fichier : {quand}.',
    'Cheftouh? Dghtou 3la « L9itou ». T-tarikh li ghadi ytktteb howa dyal l-milf: {quand}.',
    'شفتوه؟ ضغطو على « لقيتو ». التاريخ اللي غادي يتكتب هو ديال الملف: {quand}.',
    'هل ترونه؟ المسوا « وجدته ». التاريخ الذي سيُكتب هو تاريخ الملف: {quand}.'),
  copie_appli: t('Kalimati a donné ce fichier à l’application choisie :', 'Kalimati 3tat had l-milf l t-tatbi9 li khtartou:', 'كلماتي عطات هاد الملف للتطبيق اللي ختارتو:', 'سلّم كلماتي هذا الملف إلى التطبيق الذي اخترتموه:'),
  copie_appli_voir: t('Ouvrez l’application où vous l’avez mis, et vérifiez qu’il y est.',
    '7ellou t-tatbi9 fin 7ettitouh, w t2ekkdou annaho kayn temma.',
    'حلو التطبيق فين حطيتوه، وتأكدو أنه كاين تما.',
    'افتحوا التطبيق الذي وضعتموه فيه، وتأكدوا من وجوده هناك.'),
  copie_date_ratee: t('Le fichier est gardé, mais ce téléphone n’a pas pu écrire la date. L’ancienne date reste affichée.',
    'L-milf kayn, walakin t-tarikh ma tktebch f had t-tilifoun. Ba9i kayban t-tarikh l-9dim.',
    'الملف كاين، ولكن التاريخ ما تكتبش فهاد التيليفون. باقي كيبان التاريخ القديم.',
    'الملف موجود، لكن لم نتمكن من كتابة التاريخ في هذا الهاتف. يبقى التاريخ القديم ظاهرا.'),

  // ---------- Les photos et les voix : l'adulte choisit ----------
  copie_question: t('Il y a des photos ou des voix à vous dans Kalimati. Les ajouter à la sauvegarde ?',
    'Kaynin tsawer wla aswat dyalkoum f Kalimati. Bghitou tzidouhom f n-nouskha?',
    'كاينين تصاور ولا أصوات ديالكم فكلماتي. بغيتو تزيدوهم فالنسخة؟',
    'توجد صوركم أو أصواتكم في كلماتي. هل تريدون إضافتها إلى النسخة؟'),
  copie_avec: t('Oui, avec les photos et les voix', 'Iyeh, b t-tsawer w l-aswat', 'إيه، بالتصاور والأصوات', 'نعم، مع الصور والأصوات'),
  copie_sans: t('Non, sans les photos ni les voix', 'La, bla tsawer w bla aswat', 'لا، بلا تصاور وبلا أصوات', 'لا، من دون الصور والأصوات'),

  // ---------- Pourquoi la date est vieille ----------
  copie_explique: t('Kalimati ne fait pas de sauvegarde tout seul. La date change seulement quand une sauvegarde est finie.',
    'Kalimati ma katdirch n-nouskha bou7dha. T-tarikh kaytbeddel ghir melli katsali n-nouskha.',
    'كلماتي ما كتديرش النسخة بوحدها. التاريخ كيتبدل غير ملي كتسالي النسخة.',
    'كلماتي لا ينشئ النسخة وحده. يتغير التاريخ فقط عندما تنتهي النسخة.'),
  copie_refaire: t('Après de nouvelles cartes, photos ou voix, refaites une sauvegarde.',
    'Ila zedtou kartat, tsawer wla aswat jdad, 3awdou n-nouskha.',
    'إلا زدتو بطاقات، تصاور ولا أصوات جداد، عاودو النسخة.',
    'إذا أضفتم بطاقات أو صورا أو أصواتا جديدة، فأنشئوا نسخة جديدة.'),
  copie_garder_aussi: t('Pour les garder aussi, refaites une sauvegarde et touchez « Oui, avec les photos et les voix ».',
    'Bach tkhelliwhom 7tta houma, 3awdou n-nouskha w dghtou 3la « Iyeh, b t-tsawer w l-aswat ».',
    'باش تخليوهم حتى هوما، عاودو النسخة وضغطو على « إيه، بالتصاور والأصوات ».',
    'للاحتفاظ بها أيضا، أنشئوا نسخة جديدة والمسوا « نعم، مع الصور والأصوات ».'),
  copie_un_enfant: t('Cette sauvegarde est pour un seul enfant : celui que Kalimati montre maintenant. Faites-en une pour chaque enfant.',
    'Had n-nouskha dyal tfel wa7ed: li kayban daba f Kalimati. Dirou nouskha l kol tfel.',
    'هاد النسخة ديال طفل واحد: اللي كيبان دابا فكلماتي. ديرو نسخة لكل طفل.',
    'هذه النسخة لطفل واحد: الذي يظهر الآن في كلماتي. أنشئوا نسخة لكل طفل.'),

  // ---------- Commencée, pas finie : dit partout où la date est dite ----------
  copie_commencee: t('Une sauvegarde est commencée, pas finie.', 'Kayna nouskha bditouha w mazal ma salat.', 'كاينة نسخة بديتوها ومازال ما سالات.', 'هناك نسخة بدأتموها ولم تنته بعد.'),
  copie_progres: t('Commencée, pas finie', 'Bdat w ma salatch', 'بدات وما سالاتش', 'بدأت ولم تنته'),
  copie_pastille: t('Sauvegarde · à finir', 'N-nouskha · ma salatch', 'النسخة · ما سالاتش', 'النسخة · لم تنته'),
  copie_finir: t('Finir la sauvegarde', 'Kemmlou n-nouskha', 'كمّلو النسخة', 'إكمال النسخة'),
  copie_reprise: t('Vous l’avez commencée {quand}, avec ce fichier :', 'Bditouha {quand}, b had l-milf:', 'بديتوها {quand}، بهاد الملف:', 'بدأتموها {quand}، بهذا الملف:'),
  copie_perdue: t('Vous l’avez commencée {quand}. Kalimati ne sait pas si le fichier est gardé. Il vaut mieux recommencer.',
    'Bditouha {quand}. Kalimati ma 3erfetch wach l-milf te7fed. 7sen t3awdou.',
    'بديتوها {quand}. كلماتي ما عرفاتش واش الملف تحفظ. حسن تعاودو.',
    'بدأتموها {quand}. كلماتي لا يعرف هل حُفظ الملف. الأفضل أن تعيدوا المحاولة.'),
  copie_recommencer: t('Recommencer la sauvegarde', '3awdou n-nouskha', 'عاودو النسخة', 'إنشاء نسخة جديدة'),
  copie_annuler: t('Annuler cette sauvegarde', 'Ilgha had n-nouskha', 'إلغاء هاد النسخة', 'إلغاء هذه النسخة'),
  copie_annulee: t('Sauvegarde annulée. Rien n’est effacé dans ce téléphone.', 'N-nouskha tlghat. Walou ma tmse7 f had t-tilifoun.', 'النسخة تلغات. والو ما تمسح فهاد التيليفون.', 'أُلغيت النسخة. لم يُمسح شيء من هذا الهاتف.'),

  // ---------- Le détail du fichier, et l'écran « Stockage » ----------
  copie_detail: t('Ce qui est dans le fichier, et ce qui n’y est pas', 'Chno kayn f l-milf w chno ma kaynch', 'شنو كاين فالملف وشنو ما كاينش', 'ما هو موجود في الملف وما ليس فيه'),
  copie_stockage: t('Finissez la sauvegarde avant de nettoyer : Réglages parent › Sauvegarde et restauration.',
    'Kemmlou n-nouskha 9bel t-tendif: I3dadat l-walidin › N-naskh l-i7tiyati w l-istirja3.',
    'كمّلو النسخة قبل التنظيف: إعدادات الوالدين › النسخ الاحتياطي والاسترجاع.',
    'أكملوا النسخة قبل التنظيف: إعدادات الوالدين › النسخ الاحتياطي والاسترجاع.'),
  // ---------- Ce fichier, et ce que la famille a fait depuis ----------
  copie_ajouts: t('Si vous avez ajouté quelque chose après ce fichier, il n’y est pas : refaites une sauvegarde.',
    'Ila zedtou chi 7aja mn be3d had l-milf, raha ma kaynach fih: 3awdou n-nouskha.',
    'إلا زدتو شي حاجة من بعد هاد الملف، راها ما كايناش فيه: عاودو النسخة.',
    'إذا أضفتم شيئا بعد هذا الملف، فهو غير موجود فيه: أنشئوا نسخة جديدة.'),

  // ---------- « Stockage » (02/01/2027) : ce qui est dans un fichier, et ce qui serait perdu ----------
  stock_videos: t('Vidéos à retirer : {n}. Déjà sauvegardées {quand}. Gardez toujours ce fichier.',
    'L-fidyowat li ghadi yt7eydou: {n}. T7efdou {quand}. Khelliw had l-milf dima.',
    'الفيديوات اللي غادي يتحيدو: {n}. تحفظو {quand}. خليو هاد الملف ديما.',
    'الفيديوهات التي ستُزال: {n}. حُفظت {quand}. احتفظوا دائما بهذا الملف.'),
  stock_garder: t('Gardez toujours le fichier que vous avez : le prochain n’aura plus ce que vous venez de retirer.',
    'Khelliw dima l-milf li 3endkoum: l-jay ma ghadich ykoun fih dakchi li 7eyyedtou.',
    'خليو ديما الملف اللي عندكم: الجاي ما غاديش يكون فيه داكشي اللي حيدتو.',
    'احتفظوا دائما بالملف الذي لديكم: الملف القادم لن يحتوي على ما أزلتموه الآن.'),
  stock_restent: t('Vidéos laissées dans ce téléphone, car elles ne sont pas dans ce fichier : {n}.',
    'L-fidyowat li ghadi yb9aw f had t-tilifoun, 7it ma kayninch f had l-milf: {n}.',
    'الفيديوات اللي غادي يبقاو فهاد التيليفون، حيت ما كاينينش فهاد الملف: {n}.',
    'الفيديوهات الباقية في هذا الهاتف، لأنها ليست في هذا الملف: {n}.'),
  stock_absent_videos: t('⚠️ Vidéos absentes de votre dernière sauvegarde : {n}.', '⚠️ L-fidyowat li ma kayninch f akher nouskha: {n}.', '⚠️ الفيديوات اللي ما كاينينش فآخر نسخة: {n}.', '⚠️ الفيديوهات غير الموجودة في آخر نسخة احتياطية: {n}.'),
  stock_inconnu_videos: t('⚠️ Kalimati ne sait pas si ces vidéos sont dans un fichier gardé.', '⚠️ Kalimati ma 3erfetch wach had l-fidyowat me7foudin f chi milf.', '⚠️ كلماتي ما عرفاتش واش هاد الفيديوات محفوظين فشي ملف.', '⚠️ كلماتي لا يعرف هل هذه الفيديوهات محفوظة في ملف.'),
  stock_essais: t('Essais à supprimer : {n}. Déjà sauvegardés {quand}. Gardez toujours ce fichier. Ils manqueront dans les courbes.',
    'L-mo7awalat li ghadi ytms7ou: {n}. T7efdou {quand}. Khelliw had l-milf dima. Ma ghadich ybanou f l-mibyanat.',
    'المحاولات اللي غادي يتمسحو: {n}. تحفظو {quand}. خليو هاد الملف ديما. ما غاديش يبانو فالمبيانات.',
    'المحاولات التي ستُحذف: {n}. حُفظت {quand}. احتفظوا دائما بهذا الملف. لن تظهر في المنحنيات.'),
  stock_absent_essais: t('⚠️ Essais absents de votre dernière sauvegarde : {n}.', '⚠️ L-mo7awalat li ma kayninch f akher nouskha: {n}.', '⚠️ المحاولات اللي ما كاينينش فآخر نسخة: {n}.', '⚠️ المحاولات غير الموجودة في آخر نسخة احتياطية: {n}.'),
  stock_inconnu_essais: t('⚠️ Kalimati ne sait pas si ces essais sont dans un fichier gardé.', '⚠️ Kalimati ma 3erfetch wach had l-mo7awalat me7foudin f chi milf.', '⚠️ كلماتي ما عرفاتش واش هاد المحاولات محفوظين فشي ملف.', '⚠️ كلماتي لا يعرف هل هذه المحاولات محفوظة في ملف.'),
};
