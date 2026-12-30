// messages-adultes.js — Lot 1 (v11.18) : les phrases nouvelles des écrans d'adulte, chacune en quatre écritures.
// Rôle : une seule table pour le français, la darija en lettres latines, la darija en lettres arabes et l'arabe. Le tableau à relire en vient.
// Dépendances : lot-x-i18n.js, section-i18n.js (langue ouverte), languages.js (écriture de la darija).
// API exportée : MESSAGES_ADULTES, msg.
// État partagé : aucun. Journal erreurs : par lot-x-i18n.js si une clé manque.
// Tests : tools/test-lot-1-reparations.mjs.
// Les noms de boutons suivent l'écran : en darija latine, la plupart restent en français, et ceux de la grille restent en lettres arabes. Vérifié par l'essai.
// Darija et arabe : à relire par une personne de la langue. Aucun texte ici n'est montré à l'enfant.
import { getDarijaScript } from './languages.js';
import { makeText } from './lot-x-i18n.js';
import { getActiveLang } from './section-i18n.js';

const t = (fr, dr, drAr, ar) => ({ fr, dr, 'dr-ar': drAr, ar });

export const MESSAGES_ADULTES = {
  // ---------- 1.a : un ancien lien d'équipe, un code écrit au mauvais endroit ----------
  lien_titre: t('Ce lien ne contient pas de progrès', 'Had r-rabit ma fihch t-taqaddom dyal t-tfel', 'هاد الرابط ما فيهش التقدم ديال الطفل', 'هذا الرابط لا يحتوي على تقدم الطفل'),
  lien_role: t('Il a seulement réglé ce téléphone sur « {role} ». Ce nom sera écrit à côté des essais notés ici.',
    'Ghir dbet had t-tilifoun 3la « {role} ». Had s-smiya ghadi tktteb 7da l-mo7awalat li tsejjlou hna.',
    'غير ظبط هاد التيليفون على « {role} ». هاد السمية غادي تكتب حدا المحاولات اللي تسجلو هنا.',
    'ضبط هذا الهاتف فقط على « {role} ». سيُكتب هذا الاسم بجانب المحاولات المسجلة هنا.'),
  lien_pro: t('Pour recevoir les progrès de l’enfant :', 'Bach ywesslkoum t-taqaddom dyal t-tfel:', 'باش يوصلكم التقدم ديال الطفل:', 'لتصلكم معلومات تقدم الطفل:'),
  lien_pro_1: t('Gardez le doigt 3 secondes sur le cadenas. Sur l’Accueil, touchez « Espace thérapeute ».',
    'B9aw daghtin 3 tawani 3la l-9fel. F « Dar », dghtou 3la « Espace thérapeute ».',
    'بقاو ضاغطين 3 ثواني على القفل. ف « الدار »، ضغطو على « فضاء الأخصائي / الأخصائية ».',
    'أبقوا الإصبع 3 ثوان على القفل. في الرئيسية، المسوا « فضاء الأخصائي / الأخصائية ».'),
  lien_pro_2: t('Créez un dossier. Kalimati donne un code : envoyez-le à la famille.',
    'Sawbou milf. Kalimati kat3ti code: siftouh l l-3aila.',
    'صاوبو ملف. كلماتي كتعطي رمز: صيفطوه للعائلة.',
    'أنشئوا ملفا. يعطيكم كلماتي رمزا: أرسلوه إلى العائلة.'),
  lien_pro_3: t('La famille ouvre Progrès › Partage avec le thérapeute, écrit ce code, puis vous envoie la fiche.',
    'L-3aila kat7ell Taqaddum › Partage avec le thérapeute, katkteb had l-code, w katsift likoum l-wer9a.',
    'العائلة كتحل تقدم › المشاركة مع الأخصائي / الأخصائية، كتكتب هاد الرمز، وكتصيفط ليكم الورقة.',
    'تفتح العائلة التقدم › المشاركة مع الأخصائي / الأخصائية، وتكتب هذا الرمز، ثم ترسل إليكم الورقة.'),
  lien_autre: t('Pour avoir les cartes et les progrès de l’enfant :', 'Bach ykounou 3endkoum l-kartat w t-taqaddom dyal t-tfel:', 'باش يكونو عندكم البطاقات والتقدم ديال الطفل:', 'للحصول على بطاقات الطفل وتقدمه:'),
  lien_autre_1: t('La famille ouvre Réglages parent › Sauvegarde et restauration, puis touche « Sauvegarder ».',
    'L-3aila kat7ell Réglages parent › Sauvegarde et restauration, w katdghet 3la « Sauvegarder ».',
    'العائلة كتحل إعدادات الوالدين › النسخ الاحتياطي والاسترجاع، وكتضغط على « حفظ ».',
    'تفتح العائلة إعدادات الوالدين › النسخ الاحتياطي والاسترجاع، ثم تلمس « حفظ ».'),
  lien_autre_2: t('Elle vous envoie le fichier, si elle est d’accord. Il contient tout le dossier de l’enfant.',
    'Katsift likoum l-milf, ila kanet mwaf9a. Fih kolchi dyal t-tfel.',
    'كتصيفط ليكم الملف، إلا كانت موافقة. فيه كلشي ديال الطفل.',
    'ترسل إليكم الملف إن وافقت. فيه كل ملف الطفل.'),
  lien_autre_3: t('Sur votre téléphone, ouvrez la même page et touchez « Restaurer ».',
    'F t-tilifoun dyalkoum, 7ellou nefs s-saf7a w dghtou 3la « Restaurer ».',
    'فالتيليفون ديالكم، حلو نفس الصفحة وضغطو على « استرجاع ».',
    'على هاتفكم، افتحوا الصفحة نفسها والمسوا « استرجاع ».'),
  compris: t('J’ai compris', 'Fhemt', 'فهمت', 'فهمت'),
  code_deja_la: t('Le code {code} est déjà écrit dans ce téléphone. Est-ce le code donné par le thérapeute ?',
    'L-code {code} mktoub mn 9bel f had t-tilifoun. Wach howa l-code li 3tah l-akhissa2i?',
    'الرمز {code} مكتوب من قبل فهاد التيليفون. واش هو الرمز اللي عطاه الأخصائي؟',
    'الرمز {code} مكتوب من قبل في هذا الهاتف. هل هو الرمز الذي أعطاه الأخصائي؟'),
  code_utiliser: t('Oui, utiliser ce code', 'Iyeh, khedmou b had l-code', 'إيه، خدمو بهاد الرمز', 'نعم، استعمال هذا الرمز'),

  // ---------- 1.b : ce qui a été reçu ----------
  recu_vide: t('Ce fichier est vide.', 'Had l-milf khawi.', 'هاد الملف خاوي.', 'هذا الملف فارغ.'),
  recu_rien: t('Rien n’est collé ici.', 'Ma mlesse9 walou hna.', 'ما ملصق والو هنا.', 'لم يُلصق شيء هنا.'),
  recu_fiche: t('C’est une fiche de suivi, pour le thérapeute.', 'Hadi wer9a dyal t-tatabbo3, l l-akhissa2i.', 'هادي ورقة ديال التتبع، للأخصائي.', 'هذه ورقة متابعة، للأخصائي.'),
  recu_plan: t('C’est un plan, pour la famille.', 'Hadi khitta, l l-3aila.', 'هادي خطة، للعائلة.', 'هذه خطة، للعائلة.'),
  recu_sauvegarde: t('C’est une sauvegarde de Kalimati.', 'Hadi nouskha 7tiyatiya dyal Kalimati.', 'هادي نسخة احتياطية ديال كلماتي.', 'هذه نسخة احتياطية من كلماتي.'),
  recu_fermee: t('C’est une sauvegarde de Kalimati, fermée par un mot de passe.', 'Hadi nouskha 7tiyatiya dyal Kalimati, msedouda b kelmat s-ser.', 'هادي نسخة احتياطية ديال كلماتي، مسدودة بكلمة السر.', 'هذه نسخة احتياطية من كلماتي، مغلقة بكلمة سر.'),
  recu_cle: t('C’est la clé d’une sauvegarde, pas la sauvegarde.', 'Hada s-sarout dyal n-nouskha, machi n-nouskha.', 'هادا الساروت ديال النسخة، ماشي النسخة.', 'هذا مفتاح نسخة احتياطية، وليس النسخة.'),
  recu_grille: t('C’est une grille de mots.', 'Hadi chabaka dyal l-kelmat.', 'هادي شبكة ديال الكلمات.', 'هذه شبكة كلمات.'),
  recu_voix: t('C’est un fichier de voix, « Voix du Douar ».', 'Hada milf dyal l-aswat, « Voix du Douar ».', 'هادا ملف ديال الأصوات، « صوت الدوار ».', 'هذا ملف أصوات، « صوت الدوار ».'),
  recu_reglages: t('C’est la feuille des réglages, à imprimer. Elle ne contient pas de progrès.', 'Hadi l-wer9a dyal l-i3dadat, bach tteba3. Ma fihach t-taqaddom.', 'هادي الورقة ديال الإعدادات، باش تطبع. ما فيهاش التقدم.', 'هذه ورقة الإعدادات، للطباعة. لا تحتوي على التقدم.'),
  recu_pdf: t('C’est un document à lire ou à imprimer.', 'Hadi wati9a bach t9raw wla tteb3ou.', 'هادي وثيقة باش تقراو ولا تطبعو.', 'هذه وثيقة للقراءة أو للطباعة.'),
  recu_image: t('C’est une image.', 'Hadi tswira.', 'هادي تصويرة.', 'هذه صورة.'),
  recu_son: t('C’est un son.', 'Hada sout.', 'هادا صوت.', 'هذا صوت.'),
  recu_video: t('C’est une vidéo.', 'Hada fidyo.', 'هادا فيديو.', 'هذا فيديو.'),
  recu_lien_equipe: t('C’est un ancien lien. Il ne contient pas de progrès.', 'Hada rabit 9dim. Ma fihch t-taqaddom.', 'هادا رابط قديم. ما فيهش التقدم.', 'هذا رابط قديم. لا يحتوي على التقدم.'),
  recu_lien_grille: t('C’est un lien pour une grille de mots.', 'Hada rabit dyal chabaka dyal l-kelmat.', 'هادا رابط ديال شبكة ديال الكلمات.', 'هذا رابط لشبكة كلمات.'),
  recu_lien: t('C’est un lien, pas un fichier.', 'Hada rabit, machi milf.', 'هادا رابط، ماشي ملف.', 'هذا رابط، وليس ملفا.'),
  recu_nom: t('C’est seulement le nom du fichier.', 'Hadi ghir s-smiya dyal l-milf.', 'هادي غير السمية ديال الملف.', 'هذا اسم الملف فقط.'),
  recu_code: t('C’est seulement le code du dossier.', 'Hada ghir l-code dyal l-milf.', 'هادا غير الرمز ديال الملف.', 'هذا رمز الملف فقط.'),
  recu_abime_fiche: t('C’est bien une fiche, mais elle est coupée ou abîmée.', 'Hadi wer9a b s-s7i7, walakin m9ettou3a wla fasda.', 'هادي ورقة بالصح، ولكن مقطوعة ولا فاسدة.', 'هذه ورقة فعلا، لكنها مقطوعة أو تالفة.'),
  recu_abime_plan: t('C’est bien un plan, mais il est coupé ou abîmé.', 'Hadi khitta b s-s7i7, walakin m9ettou3a wla fasda.', 'هادي خطة بالصح، ولكن مقطوعة ولا فاسدة.', 'هذه خطة فعلا، لكنها مقطوعة أو تالفة.'),
  recu_abime_sauvegarde: t('C’est bien une sauvegarde, mais elle est coupée ou abîmée.', 'Hadi nouskha 7tiyatiya b s-s7i7, walakin m9ettou3a wla fasda.', 'هادي نسخة احتياطية بالصح، ولكن مقطوعة ولا فاسدة.', 'هذه نسخة احتياطية فعلا، لكنها مقطوعة أو تالفة.'),
  recu_abime_grille: t('C’est bien une grille, mais elle est coupée ou abîmée.', 'Hadi chabaka b s-s7i7, walakin m9ettou3a wla fasda.', 'هادي شبكة بالصح، ولكن مقطوعة ولا فاسدة.', 'هذه شبكة فعلا، لكنها مقطوعة أو تالفة.'),
  recu_abime: t('Ce fichier est coupé ou abîmé.', 'Had l-milf m9ettou3 wla fased.', 'هاد الملف مقطوع ولا فاسد.', 'هذا الملف مقطوع أو تالف.'),
  recu_recent: t('Ce fichier vient d’une version plus récente de Kalimati.', 'Had l-milf jay mn nouskha jdida dyal Kalimati.', 'هاد الملف جاي من نسخة جديدة ديال كلماتي.', 'هذا الملف من نسخة أحدث من كلماتي.'),
  recu_inconnu: t('Kalimati ne reconnaît pas ce fichier.', 'Kalimati ma 3erfetch had l-milf.', 'كلماتي ما عرفاتش هاد الملف.', 'لم يتعرف كلماتي على هذا الملف.'),
  recu_texte_inconnu: t('Kalimati ne reconnaît pas ce texte.', 'Kalimati ma 3erfetch had n-noss.', 'كلماتي ما عرفاتش هاد النص.', 'لم يتعرف كلماتي على هذا النص.'),
  importer_aide: t('Choisissez le fichier reçu : son nom commence par kalimati-fiche-. Ou collez le texte, si vous l’avez reçu par message.',
    'Khtarou l-milf li wsselkoum: s-smiya dyalo katbda b kalimati-fiche-. Wla lesse9ou n-noss, ila wsselkoum f risala.',
    'ختارو الملف اللي وصلكم: السمية ديالو كتبدا ب kalimati-fiche-. ولا لصقو النص، إلا وصلكم فرسالة.',
    'اختاروا الملف الذي وصلكم: يبدأ اسمه بـ kalimati-fiche-. أو ألصقوا النص، إذا وصلكم في رسالة.'),
  // Le geste suivant, selon l'écran où l'on est.
  geste_coller: t('Collez d’abord le texte reçu, ou choisissez le fichier.', 'Lesse9ou n-noss li wsselkoum, wla khtarou l-milf.', 'لصقو النص اللي وصلكم، ولا ختارو الملف.', 'ألصقوا النص الذي وصلكم أولا، أو اختاروا الملف.'),
  geste_cabinet: t('Demandez la fiche à la famille. Chez elle : Progrès › Partage avec le thérapeute.', 'Tlbou l-wer9a mn l-3aila. 3endha: Taqaddum › Partage avec le thérapeute.', 'طلبو الورقة من العائلة. عندها: تقدم › المشاركة مع الأخصائي / الأخصائية.', 'اطلبوا الورقة من العائلة. عندها: التقدم › المشاركة مع الأخصائي / الأخصائية.'),
  geste_choisir: t('Touchez « Choisir un fichier », puis choisissez ce fichier.', 'Dghtou 3la « Choisir un fichier », w khtarou had l-milf.', 'ضغطو على « اختيار ملف »، وختارو هاد الملف.', 'المسوا « اختيار ملف »، ثم اختاروا هذا الملف.'),
  geste_pas_texte: t('Demandez à la famille d’envoyer le fichier, pas le texte.', 'Goulou l l-3aila tsift l-milf, machi n-noss.', 'قولو للعائلة تصيفط الملف، ماشي النص.', 'اطلبوا من العائلة إرسال الملف، لا النص.'),
  geste_renvoyer: t('Demandez qu’on vous le renvoie.', 'Tlbou y3awdou ysiftouh likoum.', 'طلبو يعاودو يصيفطوه ليكم.', 'اطلبوا إعادة إرساله إليكم.'),
  geste_plan: t('Demandez le plan au thérapeute. Le nom du fichier commence par plan-KALI-.', 'Tlbou l-khitta mn l-akhissa2i. S-smiya dyal l-milf katbda b plan-KALI-.', 'طلبو الخطة من الأخصائي. السمية ديال الملف كتبدا ب plan-KALI-.', 'اطلبوا الخطة من الأخصائي. يبدأ اسم الملف بـ plan-KALI-.'),
  geste_sauvegarde: t('Cherchez un fichier dont le nom commence par kalimati-sauvegarde- ou kalimati-dossier-.', '9ellbou 3la milf s-smiya dyalo katbda b kalimati-sauvegarde- wla kalimati-dossier-.', 'قلبو على ملف السمية ديالو كتبدا ب kalimati-sauvegarde- ولا kalimati-dossier-.', 'ابحثوا عن ملف يبدأ اسمه بـ kalimati-sauvegarde- أو kalimati-dossier-.'),
  geste_autre_copie: t('Essayez une autre sauvegarde. Rien n’a changé sur ce téléphone.', 'Jarrbou nouskha khra. Walou ma tbeddel f had t-tilifoun.', 'جربو نسخة أخرى. والو ما تبدل فهاد التيليفون.', 'جربوا نسخة أخرى. لم يتغير شيء في هذا الهاتف.'),
  geste_grille: t('Cherchez un fichier de grille : son nom finit par .obf ou .obz.', '9ellbou 3la milf dyal chabaka: s-smiya dyalo katsali b .obf wla .obz.', 'قلبو على ملف ديال شبكة: السمية ديالو كتسالي ب .obf ولا .obz.', 'ابحثوا عن ملف شبكة: ينتهي اسمه بـ .obf أو .obz.'),
  geste_voix: t('Cherchez un fichier dont le nom commence par voix-du-douar-.', '9ellbou 3la milf s-smiya dyalo katbda b voix-du-douar-.', 'قلبو على ملف السمية ديالو كتبدا ب voix-du-douar-.', 'ابحثوا عن ملف يبدأ اسمه بـ voix-du-douar-.'),
  geste_qr: t('Sur l’autre téléphone, touchez « Partager la grille », puis collez ici le lien reçu.', 'F t-tilifoun l-akhor, dghtou 3la « مشاركة الشبكة », w lesse9ou hna r-rabit li wsselkoum.', 'فالتيليفون الآخر، ضغطو على « مشاركة الشبكة »، ولصقو هنا الرابط اللي وصلكم.', 'على الهاتف الآخر، المسوا « مشاركة الشبكة »، ثم ألصقوا هنا الرابط الذي وصلكم.'),
  geste_maj: t('Mettez Kalimati à jour, puis recommencez.', 'Jeddedou Kalimati, w 3awdou.', 'جدّدو كلماتي، وعاودو.', 'حدّثوا كلماتي ثم أعيدوا المحاولة.'),
  // Où ouvrir ce qui n'est pas au bon endroit.
  ouvrir_fiche: t('Envoyez-la au thérapeute : elle s’ouvre dans son espace.', 'Siftouha l l-akhissa2i: kat7ell f l-fada2 dyalo.', 'صيفطوها للأخصائي: كتحل فالفضاء ديالو.', 'أرسلوها إلى الأخصائي: تُفتح في فضائه.'),
  ouvrir_plan: t('Pour l’ouvrir : Réglages parent › Enfant et profil › J’ai reçu un plan.', 'Bach t7ellouha: Réglages parent › Enfant et profil › Tawassalt b khitta.', 'باش تحلوها: إعدادات الوالدين › الطفل والملف الشخصي › توصلت بخطة.', 'لفتحها: إعدادات الوالدين › الطفل والملف الشخصي › تلقيت خطة.'),
  ouvrir_sauvegarde: t('Pour l’ouvrir : Réglages parent › Sauvegarde et restauration › Restaurer.', 'Bach t7ellouha: Réglages parent › Sauvegarde et restauration › Restaurer.', 'باش تحلوها: إعدادات الوالدين › النسخ الاحتياطي والاسترجاع › استرجاع.', 'لفتحها: إعدادات الوالدين › النسخ الاحتياطي والاسترجاع › استرجاع.'),
  ouvrir_grille: t('Pour l’ouvrir : Réglages parent › Partage › Importer une grille.', 'Bach t7ellouha: Réglages parent › Partage › دخّلو شبكة.', 'باش تحلوها: إعدادات الوالدين › المشاركة › دخّلو شبكة.', 'لفتحها: إعدادات الوالدين › المشاركة › استيراد شبكة.'),
  ouvrir_voix: t('Pour l’ouvrir : Progrès › Voix amazighes.', 'Bach t7ellouh: Taqaddum › Voix amazighes.', 'باش تحلوه: تقدم › الأصوات الأمازيغية.', 'لفتحه: التقدم › الأصوات الأمازيغية.'),

  // ---------- 1.f : un fichier donné au téléphone. Kalimati ne voit pas où le téléphone le range. ----------
  donne: t('Kalimati a donné ce fichier au téléphone :', 'Kalimati 3tat had l-milf l t-tilifoun:', 'كلماتي عطات هاد الملف للتيليفون:', 'سلّم كلماتي هذا الملف إلى الهاتف:'),
  donne_chercher: t('Vérifiez qu’il est bien là : cherchez-le dans « Téléchargements » ou « Fichiers ».', 'T2ekkdou annaho kayn: 9ellbou 3lih f « Téléchargements » wla « Fichiers ».', 'تأكدو أنه كاين: قلبو عليه ف « التنزيلات » ولا « الملفات ».', 'تأكدوا من وجوده: ابحثوا عنه في « التنزيلات » أو « الملفات ».'),
  donne_trouve: t('Je l’ai trouvé', 'L9itou', 'لقيتو', 'وجدته'),
  donne_encore: t('Je ne le trouve pas, recommencer', 'Ma l9itouch, n3awdou', 'ما لقيتوش، نعاودو', 'لم أجده، إعادة المحاولة'),
  donne_fait: t('✅ Sauvegarde faite. Gardez aussi une copie ailleurs que sur ce téléphone.', '✅ N-nouskha wajda. Khelliw 7tta nouskha f blassa khra, machi ghir f had t-tilifoun.', '✅ النسخة واجدة. خليو حتى نسخة فبلاصة أخرى، ماشي غير فهاد التيليفون.', '✅ النسخة الاحتياطية جاهزة. احتفظوا أيضا بنسخة في مكان غير هذا الهاتف.'),
  donne_envoyer: t('Puis envoyez-le au thérapeute, par exemple dans WhatsApp, comme document.', 'Mn be3d siftouh l l-akhissa2i, matalan f WhatsApp, b7al wati9a.', 'من بعد صيفطوه للأخصائي، مثلا فواتساب، بحال وثيقة.', 'ثم أرسلوه إلى الأخصائي، مثلا عبر واتساب، كوثيقة.'),
  donne_a_envoyer: t('Puis envoyez-le.', 'Mn be3d siftouh.', 'من بعد صيفطوه.', 'ثم أرسلوه.'),
  medias_oui: t('Les photos et les voix des cartes sont dedans.', 'T-tsawer w l-aswat dyal l-kartat fih.', 'التصاور والأصوات ديال البطاقات فيه.', 'صور البطاقات وأصواتها موجودة فيه.'),
  medias_non: t('Les photos et les voix ne sont pas dedans.', 'T-tsawer w l-aswat ma kayninch fih.', 'التصاور والأصوات ما كاينينش فيه.', 'الصور والأصوات غير موجودة فيه.'),
  medias_revenues: t('Les photos et les voix du fichier sont revenues.', 'T-tsawer w l-aswat li f l-milf rej3ou.', 'التصاور والأصوات اللي فالملف رجعو.', 'عادت الصور والأصوات الموجودة في الملف.'),
  medias_absentes: t('Ce fichier n’avait ni photo ni voix. Celles de ce téléphone restent.', 'Had l-milf ma kan fih la tswira la sout. Li f had t-tilifoun kayb9aw.', 'هاد الملف ما كان فيه لا تصويرة لا صوت. اللي فهاد التيليفون كيبقاو.', 'لم يكن في هذا الملف صور ولا أصوات. ما في هذا الهاتف يبقى.'),

  // ---------- 1.h : une sauvegarde sans les photos ni les voix le dit partout, même le lendemain ----------
  sauv_sans: t('Sauvegardé, sans les photos ni les voix', 'N-nouskha kayna, bla tsawer w bla aswat', 'النسخة كاينة، بلا تصاور وبلا أصوات', 'نسخة احتياطية من دون الصور والأصوات'),
  sauv_sans_fiche: t('Sauvegardé, sans la fiche « Sur moi »', 'N-nouskha kayna, bla l-wer9a « عليا »', 'النسخة كاينة، بلا الورقة « عليا »', 'نسخة احتياطية من دون ورقة « عني »'),
  sauv_medias_vieux: t('Photos et voix sauvegardées {quand}', 'T-tsawer w l-aswat: akher nouskha {quand}', 'التصاور والأصوات: آخر نسخة {quand}', 'الصور والأصوات: آخر نسخة {quand}'),
  sauv_jour_0: t('aujourd’hui', 'l-youm', 'اليوم', 'اليوم'),
  sauv_jour_1: t('hier', 'l-bare7', 'البارح', 'أمس'),
  sauv_jour_2: t('il y a 2 jours', 'hadi youmayn', 'هادي يوماين', 'منذ يومين'),
  sauv_jours_peu: t('il y a {n} jours', 'hadi {n} iyyam', 'هادي {n} أيام', 'منذ {n} أيام'),
  sauv_jours: t('il y a {n} jours', 'hadi {n} youm', 'هادي {n} يوم', 'منذ {n} يوما'),
  sauv_jours_cent: t('il y a {n} jours', 'hadi {n} youm', 'هادي {n} يوم', 'منذ {n} يوم'), // 100, 101, 102, 200…
  sauv_barre_sans: t('Dernière sauvegarde : {quand}, sans les photos ni les voix.', 'Akher nouskha: {quand}, bla tsawer w bla aswat.', 'آخر نسخة: {quand}، بلا تصاور وبلا أصوات.', 'آخر نسخة احتياطية: {quand}، من دون الصور والأصوات.'),
  sauv_barre_sans_fiche: t('Dernière sauvegarde : {quand}, sans la fiche « Sur moi ».', 'Akher nouskha: {quand}, bla l-wer9a « عليا ».', 'آخر نسخة: {quand}، بلا الورقة « عليا ».', 'آخر نسخة احتياطية: {quand}، من دون ورقة « عني ».'),
  sauv_barre_medias: t('Dernière sauvegarde : {quand}. Photos et voix : {medias}.', 'Akher nouskha: {quand}. T-tsawer w l-aswat: {medias}.', 'آخر نسخة: {quand}. التصاور والأصوات: {medias}.', 'آخر نسخة احتياطية: {quand}. الصور والأصوات: {medias}.'),
  sauv_pastille: t('Sauvegarde · partielle', 'N-nouskha · na9ssa', 'النسخة · ناقصة', 'النسخة · ناقصة'),
  sauv_progres_sans: t('Sans les photos ni les voix', 'Bla tsawer w bla aswat', 'بلا تصاور وبلا أصوات', 'من دون الصور والأصوات'),
  sauv_progres_sans_fiche: t('Sans la fiche « Sur moi »', 'Bla l-wer9a « عليا »', 'بلا الورقة « عليا »', 'من دون ورقة « عني »'),
  sauv_progres_medias: t('Photos et voix à refaire', 'T-tsawer w l-aswat khasshoum nouskha jdida', 'التصاور والأصوات خاصهم نسخة جديدة', 'الصور والأصوات تحتاج إلى نسخة جديدة'),
  // Progrès : le nombre seul, sans « il y a ». Le « j » français restait en darija et en arabe, et « 5 يوم » n'existe pas : le mot suit le nombre.
  sauv_duree_1: t('1 j', 'youm wa7ed', 'يوم واحد', 'يوم واحد'),
  sauv_duree_2: t('2 j', 'youmayn', 'يوماين', 'يومان'),
  sauv_durees_peu: t('{n} j', '{n} iyyam', '{n} أيام', '{n} أيام'),
  sauv_durees: t('{n} j', '{n} youm', '{n} يوم', '{n} يوما'),
  sauv_durees_cent: t('{n} j', '{n} youm', '{n} يوم', '{n} يوم'),
  // Rien ne manque : la date seule. En français, les mots de toujours.
  sauv_jour_1_compte: t('il y a 1 jour', 'l-bare7', 'البارح', 'أمس'),
  sauv_accueil_date: t('Sauvegarde {quand}', 'Akher nouskha: {quand}', 'آخر نسخة: {quand}', 'آخر نسخة احتياطية: {quand}'),
  sauv_pastille_date: t('Sauvegarde · {quand}', 'N-nouskha · {quand}', 'النسخة · {quand}', 'النسخة · {quand}'),
  sauv_barre_date: t('Dernière sauvegarde : {quand}.', 'Akher nouskha: {quand}.', 'آخر نسخة: {quand}.', 'آخر نسخة احتياطية: {quand}.'),
  sauv_rappel_date: t('Dernière sauvegarde {quand}.', 'Akher nouskha: {quand}.', 'آخر نسخة: {quand}.', 'آخر نسخة احتياطية: {quand}.'),
  sauv_ajouter: t('Ajouter et sauvegarder', 'Zidou w 7efdou', 'زيدو وحفظو', 'إضافة وحفظ'),
  sauv_plus_tard: t('Plus tard', 'Mba3d', 'مبعد', 'لاحقا'),
  sauv_note_sans: t('Sans les photos, les voix, les vidéos et la fiche « Sur moi ». Pour les garder, cochez la case des photos et des voix.',
    'Bla tsawer, bla aswat, bla fidyowat w bla l-wer9a « عليا ». Bach tkhelliwhom, 3llmou 3la l-khana dyal t-tsawer w l-aswat.',
    'بلا تصاور، بلا أصوات، بلا فيديوات وبلا الورقة « عليا ». باش تخليوهم، علّمو على الخانة ديال التصاور والأصوات.',
    'من دون الصور والأصوات والفيديوهات وورقة « عني ». للاحتفاظ بها، ضعوا علامة على خانة الصور والأصوات.'),
  sauv_note_avec: t('Ce fichier contient vos photos et vos voix. Gardez-le en lieu sûr, et ne l’envoyez qu’à une personne de confiance.',
    'Had l-milf fih t-tsawer w l-aswat dyalkoum. Khelliwh f blassa amina, w ma tsiftouh ghir l chi wa7ed katti9ou fih.',
    'هاد الملف فيه التصاور والأصوات ديالكم. خليوه فبلاصة آمنة، وما تصيفطوه غير لشي واحد كتيقو فيه.',
    'هذا الملف يحتوي على صوركم وأصواتكم. احتفظوا به في مكان آمن، ولا ترسلوه إلا إلى شخص تثقون به.'),

  // ---------- 1.g : les petits défauts ----------
  retirer_objectifs: t('Ce plan a aussi ajouté : {liste}.', 'Had l-khitta zadet 7tta: {liste}.', 'هاد الخطة زادت حتى: {liste}.', 'أضافت هذه الخطة أيضا: {liste}.'),
  retirer_tout: t('Retirer le plan et tout cela', '7eydou l-khitta w hadchi kamel', 'حيدو الخطة وهادشي كامل', 'إزالة الخطة وكل ذلك'),
  retirer_plan_seul: t('Retirer le plan, garder le reste', '7eydou l-khitta w khelliw l-ba9i', 'حيدو الخطة وخليو الباقي', 'إزالة الخطة والاحتفاظ بالباقي'),
  retirer_non: t('Ne rien retirer', 'Ma n7eydou walou', 'ما نحيدو والو', 'عدم إزالة أي شيء'),
  marche_enlever: t('Pour enlever une marche notée aujourd’hui, touchez-la encore.', 'Bach t7eydou darja tsejjlat l-youm, dghtou 3liha 3awtani.', 'باش تحيدو درجة تسجلات اليوم، ضغطو عليها عاوتاني.', 'لإزالة درجة سُجلت اليوم، المسوها مرة أخرى.'),
};

const texte = makeText(MESSAGES_ADULTES, 'modules/messages-adultes.js');
// Un guillemet, « › », « : » ou « ? » ne reste jamais seul au bout ou au début d'une ligne : sur un petit téléphone, le nom d'un bouton se lisait en deux morceaux.
const unir = (phrase) => phrase.replace(/([«]) | ([»›:?!;])/g, (_, apres, avant) => (apres ? `${apres}\u00a0` : `\u00a0${avant}`));
// Au milieu d'une phrase arabe, « kalimati-fiche-. » s'affichait à l'envers et coupé en deux : le nom d'un fichier est tenu à part, de gauche à droite.
const isoler = (phrase) => (/[\u0600-\u06ff]/.test(phrase)
  ? phrase.replace(/\b(?:kalimati|plan-KALI|voix-du-douar)-[\w-]*|\.ob[fz]\b/g, (nom) => `\u2066${nom.replace(/^kalimati-/, 'kalimati-\u2060')}\u2069`) : phrase);
// La phrase dans la langue ouverte. `lang` : seulement pour un écran qui garde sa propre langue.
export const msg = (cle, vars = {}, lang = getActiveLang()) => isoler(unir(texte(cle, lang, getDarijaScript(), vars)));
