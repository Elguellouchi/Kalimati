// build-lexique-draft.mjs — fabrique le brouillon du lexique (~1 000 mots) à partir des cartes
// publiées, du lexique darija DODa et d'une liste candidat. AUCUN mot n'est publié : tous restent
// « brouillon » (à relire par 2 orthophonistes) et sont donc cachés aux familles (décision du 05/12).
// Outil de fabrication, jamais chargé par l'application.
//
// ANCIEN OUTIL, TRAVAIL FINI (Lot AL, A23-08). La source de vérité est maintenant lexique/lexique-v1.csv : les mots corrigés
// par Aziz, les couleurs et les fonctions y ont été changés à la main, pas dans la liste ci-dessous. Cet outil n'écrit donc
// JAMAIS dans lexique/ : il dit combien de lignes seraient différentes, ou écrit un brouillon dans un autre dossier.
// Usage : node tools/build-lexique-draft.mjs                      → compare, n'écrit rien
//         node tools/build-lexique-draft.mjs --sortie <dossier>   → écrit un brouillon neuf dans ce dossier
//
// À savoir avant de s'en servir : « palier » et « niveau » suivent seulement la place dans la liste (A23-10), ce n'est pas
// un choix pédagogique ; l'emoji est celui de la catégorie (A06-01), pas celui du mot.
// Dépendances : data.js, modules/core-vocabulary-plan.js.
// Tests : tools/test-lexique.mjs (import du CSV produit).

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { defaultCards } from '../data.js';
import { CORE_MOTOR_PLAN_V1 } from '../modules/core-vocabulary-plan.js';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const TODAY = '2026-12-05';
const MAX = 4;

// Nouvelles catégories (les catégories de data.js ne se redéclarent pas).
const NEW_CATEGORIES = [
  ['animaux', 'Animaux', 'Hayawanat', 'الحيوانات', '🐾', '#6D9F71', '#A9C6AC'],
  ['corps', 'Corps', 'Jesm', 'الجسم', '🖐️', '#B58B7A', '#D3B8AC'],
  ['vetements', 'Vêtements', 'Hwayej', 'الحوايج', '👕', '#7E8FB5', '#B4BFD5'],
  ['maison', 'Maison', 'Dar', 'الدار', '🏡', '#A78A6F', '#C9B6A3'],
  ['ecole', 'École', 'Madrasa', 'المدرسة', '🎒', '#7C9CB8', '#B2C7D8'],
  ['temps', 'Temps et dates', 'W9t', 'الوقت', '⏰', '#8A8FB0', '#B9BDD2'],
  ['nature', 'Nature', 'Tbi3a', 'الطبيعة', '🌳', '#5E9E6B', '#A2C6A9'],
  ['transport', 'Transport', 'Na9l', 'النقل', '🚌', '#6F8FA6', '#AFC4D2'],
  ['metiers', 'Métiers', 'Snaye3', 'المهن', '🧑‍🔧', '#9B8AA6', '#C3B8CB'],
  ['hygiene', 'Hygiène', 'Nadafa', 'النظافة', '🧼', '#6FA3A8', '#B0CDD0'],
  ['nombres', 'Nombres', 'Ar9am', 'الأرقام', '🔢', '#8C9E6F', '#BDC9A9'],
  ['outils', 'Outils', 'Adawat', 'الأدوات', '🔨', '#9A8B78', '#C5BAB0'],
];

const CATEGORY_ROLE = {
  base: 'social', actions: 'verb', decrire: 'adj', emotions: 'adj', personnes: 'person',
  metiers: 'person', besoins: 'social', nombres: 'adj',
};

// Emoji de repli : la photo de la carte reste à choisir par le parent.
const CATEGORY_EMOJI = Object.fromEntries(NEW_CATEGORIES.map(([id, , , , emoji]) => [id, emoji]));
Object.assign(CATEGORY_EMOJI, {
  base: '🙋', manger: '🍽️', boire: '🥤', jouer: '🧸', actions: '🏃', personnes: '👨‍👩‍👧',
  besoins: '🛁', emotions: '😊', decrire: '📏', lieux: '🏠',
});

// 'fr|darija latine|darija arabe' — liste candidat, à relire. Les doublons sont ignorés.
const WORDS = {
  base: `
S'il te plaît|3afak|عافاك
Merci|Choukran|شكرا
Pardon|Sme7 liya|سمح ليا
D'accord|Wakha|واخا
Peut-être|Yemken|يمكن
Bien sûr|Bla chak|بلا شك
Plus|Zid|زيد
Moins|N9ess|نقص
Tout|Koulchi|كلشي
Rien|Walo|والو
Ici|Hna|هنا
Là-bas|Temma|تما
Vite|Bzerba|بزربة
Doucement|Bchwiya|بشوية
Assez|Baraka|باراكا
Trop|Bezzaf|بزاف
Regarde|Chouf|شوف
Écoute|Sme3|سمع
Viens|Aji|أجي
Partons|Yallah|يالله
C'est à moi|Dyaly|ديالي
À toi|Dyalk|ديالك
Encore une fois|3awed|عاود
Je ne sais pas|Ma3reftch|معرفتوش
Je ne veux pas|Ma bghitch|ما بغيتش
Qu'est-ce que c'est ?|Chno hada|شنو هادا
Pourquoi ?|3lach|علاش
Qui ?|Chkoun|شكون
Quand ?|Imta|إمتى
Comment ?|Kifach|كيفاش
Combien ?|Bch7al|بشحال
Où ?|Fin|فين
Lequel ?|Ach men wa7ed|أش من واحد
Moi aussi|7ta ana|حتى أنا
Toi|Nta|نتا
Lui|Howa|هوا
Elle|Hiya|هيا
Nous|7na|حنا
Vous|Ntouma|نتوما
Ils|Homa|هوما
Mon|Dyali|ديالي
Ton|Dyalk|ديالك
Son|Dyalou|ديالو
Celui-ci|Hada|هذا
Celui-là|Hadak|هاداك
Bon appétit|Bssa7a|بالصحة
Bonne nuit|Tsbe7 3la khir|تصبح على خير
Bravo|Bravo|برافو
Je t'aime|Kanbghik|كنبغيك
Je suis là|Ana hna|أنا هنا
Attends-moi|Tsennawni|تسناني
Je veux encore|Bghit nzid|بغيت نزيد
C'est fini|Safi|صافي
C'est bon|Mezyan|مزيان
C'est pas bon|Machi mezyan|ماشي مزيان
Je suis prêt|Ana wajed|أنا واجد
Je voudrais|Bghit|بغيت
Je peux|N9der|نقدر
Pas encore|Mazal|مازال
Plus tard|Mn be3d|من بعد
Maintenant|Daba|دابا
Debout|W9ef|وقف
Assis|Gles|گلس
Tout à l'heure|Chwiya|شوية
Encore un peu|Zid chwiya|زيد شوية
`,
  personnes: `
Frère|Khoya|خويا
Sœur|Khti|ختي
Tante|3amti|عمتي
Oncle|3ammi|عمي
Cousin|Weld 3ammi|ولد عمي
Cousine|Bnt 3ammi|بنت عمي
Bébé|Bibi|بيبي
Enfant|Wled|ولد
Garçon|Weld|ولد
Fille|Bnt|بنت
Ami|Sahbi|صاحبي
Amie|Sahbti|صاحبتي
Voisin|Jari|جاري
Voisine|Jarti|جارتي
Docteur|Tbib|طبيب
Infirmière|Moummrida|ممرضة
Dentiste|Tbib snan|طبيب سنان
Coiffeur|7allag|حلاق
Facteur|Faktour|فاكتور
Policier|Bouliss|بوليس
Pompier|Pompiye|بومبيي
Boulanger|Moul lkhobz|مول الخبز
Vendeur|Bay3|بايع
Chauffeur|Chouffour|شوفور
Agriculteur|Fellah|فلاح
Directeur|Mudir|مدير
Nourrice|Daya|داية
Jumeau|Tawam|توأم
Grands-parents|Jeddi w jedda|جدي وجدّة
Élève|Telmiz|تلميذ
`,
  corps: `
Tête|Rass|راس
Main|Yed|يد
Pied|Rjel|رجل
Œil|3in|عين
Oreille|Wden|ودن
Nez|Nif|نيف
Bouche|Fom|فم
Dent|Senna|سنة
Langue|Lsane|لسان
Cheveux|Ch3ar|شعر
Bras|Dra3|دراع
Jambe|Rjel|رجل
Doigt|Sbe3|صبع
Genou|Rkba|ركبة
Dos|Dher|ظهر
Ventre|Karch|كرش
Cœur|9elb|قلب
Cou|3on9|عنق
Épaule|Ktef|كتف
Ongle|Dfer|ضفر
Ventre|Bten|بطن
Front|Jebha|جبهة
Joue|Khadd|خد
Menton|D9en|دقن
`,
  metiers: `
Boucher|Gezzar|گزار
Épicier|Baqal|بقال
Cuisinier|Tayyeb|طياب
Serveur|Khaddam|خدام
Mécanicien|Mekanisyen|ميكانيسيان
Jardinier|Bastani|بستاني
Peintre|Sbbagh|صباغ
Maçon|Bennay|بنّاي
Menuisier|Njar|نجار
Électricien|Kahrbaoui|كهرباوي
Plombier|Sbab|سبّاك
Couturière|Khayyata|خياطة
Caissier|Caissier|كيسيي
Bibliothécaire|Amine lmaktaba|أمين المكتبة
Pêcheur|Syyad|صياد
Berger|Ra3i|راعي
Gardien|Gardi|گاردي
`,
  animaux: `
Chat|Mchich|مشيش
Chien|Kelb|كلب
Âne|7mar|حمار
Cheval|3awd|عود
Vache|B9ra|بقرة
Mouton|Ghnem|غنم
Chèvre|3anz|عنز
Poule|Djaja|دجاجة
Coq|Dik|ديك
Canard|Btta|بطة
Oie|Wazza|وزة
Lapin|Arnab|أرنب
Souris|Far|فار
Lion|Sbe3|سبع
Tigre|Nmer|نمر
Éléphant|Fil|فيل
Singe|Qerd|قرد
Girafe|Zarafa|زرافة
Zèbre|7mar wa7chi|حمار وحشي
Crocodile|Timsa7|تمساح
Serpent|7ancha|حنشة
Tortue|Fekroun|فكرون
Grenouille|Jrana|جرانة
Poisson|7out|حوت
Requin|9arch|قرش
Baleine|7out kbir|حوت كبير
Dauphin|Dolfin|دولفين
Crabe|Srtan|سرطان
Escargot|Babbouch|بابوش
Papillon|Faracha|فراشة
Abeille|N7la|نحلة
Fourmi|Namla|نملة
Mouche|Dbana|ذبابة
Moustique|Namousa|ناموسة
Araignée|3ankbout|عنكبوت
Oiseau|Tir|طير
Pigeon|7mama|حمامة
Aigle|3oqab|عقاب
Hibou|Bouma|بومة
Perroquet|Babbgha|ببغاء
Chameau|Jmel|جمل
Loup|Dib|ذيب
Renard|Ta3leb|تعلب
Ours|Dobb|دب
Gazelle|Ghzal|غزال
Sanglier|7alouf|حلوف
Hérisson|9onfod|قنفذ
Écureuil|Sinjab|سنجاب
Chauve-souris|Khfach|خفاش
Paon|Taous|طاووس
Pingouin|Bitri9|بطريق
Phoque|Fokma|فقمة
Pintade|Dindy|دندي
Poussin|Ktiti|كتيوت
Veau|3jel|عجل
Agneau|7ouli|حولي
Chevreau|Jdi|جدي
Poulain|Flo|فلو
Ânon|Ghiyaye|غياية
Chaton|Bziza|بزيزة
Chiot|Jrow|جرو
Libellule|Libellule|ليبليل
Sauterelle|Jrada|جرادة
Grillon|Bougril|بوقريل
Cigale|Ziz|زيز
Coccinelle|Coccinelle|كوكسينيل
Ver de terre|Douda|دودة
Scorpion|3a9reb|عقرب
Lézard|Zermoumia|زرمومية
Caméléon|Bouhamoush|بوحموش
`,
  manger: `
Abricot|Mochmach|مشماش
Cerise|7abb lmlouk|حب الملوك
Framboise|Frambouaz|فرامبواز
Kiwi|Kiwi|كيوي
Ananas|Ananas|أناناس
Mangue|Manga|مانجا
Noix de coco|Joz lhind|جوز الهند
Avocat|Avocat|أفوكادو
Grenade|Remman|رمان
Figue de barbarie|Lhendia|الهندية
Coing|Safarjel|سفرجل
Prune|Barkouk|برقوق
Raisin sec|Zbib|زبيب
Amande|Loz|لوز
Noix|Karga3|كركاع
Cacahuète|Kawkaw|كاوكاو
Pistache|Fosto9|فستق
Noisette|Bondo9|بندق
Sésame|Jenjlane|جلجلان
Miel|3sel|عسل
Confiture|Konfitir|كونفيتير
Chocolat|Chokolat|شوكولا
Bonbon|Bonbon|بونبون
Chewing-gum|Chewing|شوينغ
Baguette|Baguette|باغيط
Croissant|Croissant|كرواصون
Brioche|Brioche|بريوش
Crêpe|Crêpe|كريپ
Pizza|Pizza|بيتزا
Sandwich|Sandwich|ساندويتش
Hamburger|Hamburger|هامبورغر
Frites|Frites|فريت
Pâtes|Pâtes|بات
Couscous|Kskou|كسكس
Tajine|Tajine|طاجين
Soupe|7rira|حريرة
Salade|Salada|سلاطة
Omelette|Omlette|أومليت
Poulet|Djaj|دجاج
Viande hachée|Kefta|كفتة
Steak|Steak|ستيك
Sardine|Sardine|سردين
Thon|Thon|تون
Crevette|Krevett|قمرون
Calamar|Kalamar|كلامار
Lentilles|3des|عدس
Haricots|Loubia|لوبيا
Pois chiches|7oumous|حمص
Fèves|Foul|فول
Maïs|Dra|درة
Courgette|Koussa|كوسة
Aubergine|Bidnjal|باذنجان
Poivron|Flfla|فلفلة
Radis|Fjel|فجل
Navet|Left|لفت
Chou|Kromb|كرنب
Épinard|Spinaj|سبانخ
Citrouille|Gar3a|قرعة
Ail|Touma|تومة
Gingembre|Skinjbir|سكينجبير
Cumin|Kamoun|كمون
Poivre|Bzar|بزار
Cannelle|Qorfa|قرفة
Huile|Zit|زيت
Vinaigre|Khal|خل
Ketchup|Ketchup|كاتشوب
Farine|Dqiq|دقيق
Semoule|Smida|سميدة
Levure|Khmira|خميرة
Vermicelle|Ch3iria|شعرية
Pastèque|Della3|دلاع
Melon|Battikh|بطيخ
Pêche|Khokh|خوخ
Poire|Ingass|إنجاص
Pomme de terre|Batata|بطاطا
Carotte|Zro3ia|زرعية
Tomate|Tomatem|طماطم
Concombre|Khyar|خيار
Oignon|Bsla|بصلة
Fraise|Fraiz|فرايز
Myrtille|Myrtille|ميرتيل
Datte|Tmer|تمر
Olive|Zitoun|زيتون
Citron|Limon|ليمون
Orange|Limoun|ليمون
Clémentine|Mandarina|ماندرينا
Pamplemousse|Pamplemouss|بامبلموس
`,
  boire: `
Thé|Atay|أتاي
Café|9ahwa|قهوة
Chocolat chaud|Chokolat sakhoun|شوكولا سخون
Limonade|Limonada|ليموناضة
Soda|Soda|صودا
Sirop|Sirou|سيرو
Jus d'orange|3assir limoun|عصير ليمون
Jus de pomme|3assir teffah|عصير تفاح
Lait fraise|7lib fraiz|حليب فرايز
Eau chaude|Ma sakhoun|ما سخون
Infusion|Atay b na3na3|أتاي بالنعناع
Menthe|Na3na3|نعناع
`,
  jouer: `
Voiture jouet|Tomobil|طوموبيل
Train|Tran|تران
Avion jouet|Tiyara|طيارة
Robot|Robot|روبوت
Puzzle|Puzzle|پازل
Cube|K3ba|كعبة
Lego|Lego|ليغو
Coloriage|Coloriage|كولوريام
Peinture|Sbagha|صباغة
Pâte à modeler|Pâte|عجينة
Sable|Rmla|رملة
Ballon de foot|Kora|كورة
Vélo|Bisklit|بيسكليت
Trottinette|Trottinette|تروتينيت
Skateboard|Skate|سكيت
Corde à sauter|7bel|حبل
Cerf-volant|Tiyara wara9ia|طيارة ورقية
Bulles|F9a3at|فقاعات
Jeu de société|L3ba|لعبة
Cartes|Kartat|كارطات
Dominos|Domino|دومينو
Billes|Kouret|كورات
Toupie|Toupie|توبي
Tambour|Tbel|طبل
Piano|Piano|بيانو
Guitare|Gitar|غيتار
Chanson|Ghna|غنى
Danse|R9ess|رقص
Téléphone|Telephone|تيليفون
Ordinateur|Ordinateur|أورديناتور
Console|Console|كونسول
Jeux vidéo|Jeux vidéo|ألعاب فيديو
Toboggan|Toboggan|توبوغان
Piscine|Piscine|مسبح
Plage|B7ar|بحر
Cache-cache|Lakhbech|الخبش
Chat perché|L3ba d l7it|لعبة الحيط
`,
  actions: `
Réveiller|Nfi9|نفيق
Lever|N9oum|نقوم
Habiller|Nlebbes|نلبس
Déshabiller|N3arra|نعري
Brosser|Nchit|نشيط
Peigner|Nmchett|نمشط
Moucher|Ntmekh|نتمخ
Souffler|Nfoukh|نفخ
Respirer|Nteneffes|نتنفس
Tousser|Nk7eb|نكحب
Éternuer|N3tess|نعطس
Goûter|Ndou9|ندوق
Avaler|Nbla3|نبلع
Mâcher|Nmdegh|نمضغ
Préparer|Nwejjd|نوجّد
Mélanger|Nkhellt|نخلط
Verser|Nferegh|نفرغ
Remplir|N3emmer|نعمر
Vider|Nferregh|نفرغ
Chauffer|Nsekhen|نسخن
Refroidir|Nberred|نبرد
Rincer|Nchouf b lma|نشطف
Sécher|Ncheffer|نشف
Essuyer|Nmess7|نمسح
Frotter|N7ekk|نحك
Ranger|Nrejje3|نرجع
Nettoyer|Nn9ess|ننقّي
Balayer|Nkenss|نكنس
Repasser|Npassi|نپاسي
Coudre|Nkhiyyet|نخيط
Pousser|Nd3ez|ندعز
Tirer|Njbed|نجبد
Porter|N7emmel|نحمل
Soulever|N3alli|نعلي
Poser|N7ett|نحط
Lancer|Nremi|نرمي
Attraper|Nqebbet|نقبّط
Tenir|Nchdd|نشد
Lâcher|Ntle9|نطلق
Recevoir|Nqebbel|نقبل
Rendre|Nrejje3|نرجع
Payer|Nkhalles|نخلص
Vendre|Nbi3|نبيع
Chercher|N9elleb|نقلب
Trouver|Nlqa|نلقى
Perdre|Nde3|نديع
Gagner|Nrebe7|نربح
Appeler|N3ayet|نعيط
Répondre|Njjaweb|نجاوب
Demander|Nssewwel|نسوّل
Expliquer|Nfesser|نفسر
Montrer|Nwarr|نوّر
Sentir|Nchchem|نشم
Toucher|Nqiss|نقيس
Penser|Nfkkar|نفكر
Savoir|N3ref|نعرف
Connaître|N3ref|نعرف
Comprendre|Nfehm|نفهم
Apprendre|Nt3ellem|نتعلم
Oublier|Nnssa|ننسى
Se souvenir|N3a9el|نعقل
Décider|Nqerrer|نقرر
Choisir|Nkhtar|نختار
Essayer|Njjerreb|نجرب
Réussir|Nnje7|نجح
Commencer|Nbda|نبدا
Finir|Nkemmel|نكمل
Continuer|Nkemmel|نكمل
Arrêter|N7bes|نحبس
Partir|Nmchi|نمشي
Revenir|Nrje3|نرجع
Monter|Ntle3|نطلع
Descendre|Nhbet|نهبط
Marcher|Nmchi|نمشي
Grimper|Ntle3|نطلع
Glisser|Nze7l9|نزلق
Tomber|Nti7|نطيح
Se lever|N9oum|نقوم
S'asseoir|Ngles|نگلس
Se coucher|Nnam|ننام
Rêver|N7lem|نحلم
Sourire|Nbtessem|نبتسم
Crier|Nsse77et|نصيّح
Chuchoter|Nhder b chwiya|نهدر بشوية
Compter|N7seb|نحسب
Peindre|Nsbegh|نصبغ
Colorier|Nlewwen|نلوّن
Coller|Nlse9|نلصق
Découper|N9te3|نقطع
Plier|Ntiwi|نطوي
Construire|Nbni|نبني
Casser|Nherres|نهرّس
Réparer|Nssewwab|نصلح
Partager|Nqassem|نقاسم
Prêter|N3ir|نعير
Emprunter|Nslef|نسلف
Inviter|N3ayet|نعيط
Remercier|Nchker|نشكر
Saluer|Nsellm|نسلّم
Embrasser|Nbouss|نبوس
Câliner|N7enn|نحنّ
Consoler|Ntayeb|نطيّب
`,
  decrire: `
Gros|Ghleed|غليظ
Mince|Rqi9|رقيق
Long|Twil|طويل
Court|9sir|قصير
Haut|3ali|عالي
Bas|Wat|واط
Large|3rid|عريض
Étroit|Dayye9|ضيق
Épais|Ghleed|غليظ
Fin|Rqi9|رقيق
Carré|Murab3a|مربع
Triangle|Muthallath|مثلث
Lourd|Tqiil|تقييل
Léger|Khfif|خفيف
Tiède|Skhoun chwiya|سخون شوية
Doux|N3em|ناعم
Dur|9as7|قاسح
Mou|Tari|طري
Rugueux|Khchin|خشن
Lisse|Amless|أملس
Collant|Lse9|لصق
Glissant|Menzele9|منزلق
Propre|N9i|نقي
Sale|Mouskh|موسخ
Neuf|Jdid|جديد
Vieux|9dim|قديم
Jeune|Sghir|صغير
Beau|Zwin|زوين
Joli|Zwin|زوين
Laid|Khayeb|خايب
Bon|Mezyan|مزيان
Mauvais|Khayeb|خايب
Gentil|Tayeb|طيب
Méchant|Khayeb|خايب
Drôle|Md7ek|مضحك
Sérieux|Jedd|جد
Bruyant|Sda3|صداع
Silencieux|Saket|ساكت
Rapide|Sari3|سريع
Lent|Btay|بطاي
Fort|9wi|قوي
Faible|D3if|ضعيف
Fâché|M3esseb|معصب
Malade|Mriid|مريض
En forme|Mezyan|مزيان
Mouillé|Mbelel|مبلل
Sec|Nachef|ناشف
Humide|Mbelel chwiya|مبلل شوية
Sombre|Dlam|ظلام
Clair|Dawi|ضاوي
Lumineux|Mch3ch3|مشعشع
Coloré|Mlewwen|ملوّن
Blanc|Byed|بيض
Noir|K7el|كحل
Orange|Limon|ليمون
Rose|Rosa|روزا
Marron|Bnni|بني
Gris|Rmedi|رمادي
Violet|Mouve|موف
Doré|Dhbi|ذهبي
Argenté|Fdhi|فضي
Rond|Mdewwer|مدوّر
`,
  emotions: `
Joie|Far7a|فرحة
Amour|7obb|حب
Colère|Ghdba|غضبة
Peur|Khof|خوف
Surprise|Dahcha|دهشة
Dégoût|Qerf|قرف
Honte|7chouma|حشومة
Fierté|Fakhr|فخر
Jalousie|Ghera|غيرة
Tristesse|7zen|حزن
Solitude|W7da|وحدة
Excitation|7amas|حماس
Ennui|Melal|ملل
Stress|Touster|توتر
Inquiétude|9la9|قلق
Gratitude|Chokr|شكر
Espoir|Amal|أمل
Déception|Khayba|خيبة
Frustration|T9erfis|تقرفيص
Gêne|7chouma|حشومة
Tendresse|7nan|حنان
Sécurité|Aman|أمان
Confiance|Tiqa|ثقة
Courage|Chja3a|شجاعة
Patience|Sabr|صبر
`,
  besoins: `
Faim|Jou3|جوع
Soif|3tach|عطش
Sommeil|N3as|نعاس
Repos|Ra7a|راحة
Pipi|Pipi|بيبي
Caca|Caca|كاكا
Propreté|Nadafa|نظافة
Chaleur|Sehd|الصهد
Fraîcheur|Brouda|برودة
Lumière|Daw|ضو
Obscurité|Dlam|ظلام
Silence|Skat|السكات
Bruit|Sda3|صداع
Mouvement|7araka|حركة
Bisou|Boussa|بوسة
Compagnie|Sohba|صحبة
Aide|3awn|عون
Attention|Redd lbal|رد البال
Encouragement|Tachji3|تشجيع
Pause|Istira7a|استراحة
Promenade|Mssarya|مسارية
Air|Hawa|هوا
`,
  hygiene: `
Savon|Saboun|صابون
Shampoing|Champouing|شامبو
Dentifrice|Dentifrice|معجون الأسنان
Brosse à dents|Chita d snan|شيتة سنان
Serviette|Serviette|منشفة
Éponge|Eponge|سفنجة
Gant|Gant|قفاز
Peigne|Mchta|مشط
Brosse|Chita|شيتة
Papier toilette|Papier|ورق التواليت
Mouchoir|Mouchoir|مناديل
Couche|Kouche|كوش
Baignoire|Baignoire|بانيوار
Douche|Douche|دوش
Robinet|Robinet|روبان
Lavabo|Lavabo|لافابو
Poubelle|Poubelle|بويبل
Lessive|Lessive|لسيف
Parfum|3atar|عطر
Crème|Crème|كريم
Coupe-ongles|M9ass|مقاص
Ciseaux|M9ass|مقاص
Rasoir|Razwar|رازوار
Masque|Masque|ماسك
Gel|Gel|جيل
`,
  vetements: `
Chaussures|Sbat|صباط
Baskets|Baskets|باسكيت
Sandales|Sandales|صندل
Bottes|Bottes|بوط
Pyjama|Pyjama|بيجاما
Pull|Pull|پول
Gilet|Gilet|جيلي
Veste|Veste|فيست
Short|Short|شورت
Jupe|Jupe|جيب
Casquette|Casquette|كاسكيط
Chapeau|Chapeau|شابو
Bonnet|Bonnet|بونيه
Écharpe|Chal|شال
Gants|Gants|قفافن
Ceinture|Ceinture|سنتيرة
Cravate|Cravate|كرافاط
Lunettes|Nwader|نواضر
Montre|Montre|مونطر
Bague|Khatem|خاتم
Collier|Collier|قلادة
Boucles d'oreilles|7ala9|حلق
Sac|Sac|صاك
Cartable|Cartable|كارطابل
Valise|Valise|فاليز
Parapluie|Parapluie|بارابلي
Maillot de bain|Maillot|مايو
Tablier|Tablier|طابلي
Uniforme|Uniforme|أونيفورم
Chaussettes|T9achir|تقاشر
Chaussons|Babbouches|بابوش
Moufles|Moufles|موفل
Salopette|Salopette|سالوبيت
Robe|Roba|روبة
Chemise|9mija|قميجة
T-shirt|T-shirt|تي شيرت
Pantalon|Serrwal|سروال
Blouson|Blouson|بلوزون
`,
  maison: `
Salon|Salon|صالون
Salle de bain|Salle de bain|بيت الحمام
Jardin|Jnana|جنينة
Garage|Garage|كراج
Escalier|Draj|درج
Toit|Sath|سطح
Mur|7it|حيط
Sol|Ard|أرض
Plafond|Plafond|بلافون
Matelas|Matelas|مطرح
Oreiller|Mkhadda|مخدة
Couverture|Ghatta|غطا
Draps|Dra|درا
Armoire|Armoire|أرموان
Commode|Commode|كومود
Étagère|Rfouf|رفوف
Canapé|Canapé|كانابي
Fauteuil|Fauteuil|فوتوي
Tapis|Zarbia|زربية
Rideau|Rideau|ريدو
Lampe|Lampe|لامب
Ampoule|Bola|بولة
Interrupteur|Interrupteur|أنتيروبتور
Prise|Prise|بريز
Réfrigérateur|Frigo|فريجو
Congélateur|Congélateur|كونجولاتور
Four|Four|فور
Micro-ondes|Micro-ondes|ميكرو أوند
Cuisinière|Cuisinière|كوزينيار
Casserole|Casserole|كاصطرو
Poêle|Poêle|مقلة
Bol|Bol|بول
Tasse|Tassa|طاسة
Plateau|Plateau|بلاطو
Balai|Chita|شيتة
Seau|Seau|سيلو
Serrure|Serrure|سيرور
Sonnette|Sonnette|سونيت
Boîte|Boîte|بواطة
Panier|Panier|بانير
Bouteille|Bouteille|بوطاي
Thermos|Thermos|تيرموس
Coussin|Mkhadda|مخدة
Couette|Couette|كويت
Nappe|Nappe|ناب
Assiette|Tebsi|طبق
Verre|Kass|كاس
Fourchette|Fourchette|فورشيط
Couteau|Mous|موس
Cuillère|M3el9a|معلقة
Bouilloire|Bouilloire|بويوار
Mixeur|Mixeur|ميكسور
Grille-pain|Grille-pain|غريل بان
Aspirateur|Aspirateur|أسبيراتور
Fer à repasser|Fer|فير
`,
  ecole: `
Classe|Classe|كلاس
Cour|Cour|كور
Tableau|Tableau|طابلو
Craie|Craie|طباشير
Bureau|Bureau|بيرو
Gomme|Gomme|گوم
Taille-crayon|Taille-crayon|طي كرايون
Règle|Règle|ريگل
Colle|Colle|كول
Feuille|Feuille|ورقة
Image|Taswira|تصويرة
Lettre|7erf|حرف
Chiffre|R9em|رقم
Mot|Kelma|كلمة
Phrase|Jomla|جملة
Histoire|7kaya|حكاية
Conte|7kaya|حكاية
Poésie|Chi3r|شعر
Dessin|Rssam|رسم
Exercice|Tamrin|تمرين
Devoir|Devoir|دفوار
Leçon|Ders|درس
Récréation|Récréation|ريكرياسيون
Cantine|Cantine|كانتين
Bibliothèque|Maktaba|مكتبة
Surveillant|Surveillant|سورفيان
Sortie scolaire|Sortie|سورتي
Livre|Ktab|كتاب
Cahier|Kayer|كاير
Stylo|Stylo|ستيلو
Crayon|Krayon|كرايون
Ardoise|Ardoise|أردواز
Dictionnaire|Dictionnaire|ديكسيونير
Résumé|Résumé|ريسومي
Vacances|3otla|عطلة
`,
  temps: `
Aujourd'hui|Lyoum|اليوم
Demain|Ghdda|غدا
Hier|Lberah|البارح
Matin|Sbah|صباح
Soir|3chiya|عشية
Nuit|Lil|ليل
Semaine|Simana|سيمانة
Heure|Sa3a|ساعة
Midi|Nhar|نهار
Minuit|Noss lil|نص الليل
Après-midi|M3a l3asr|مع العصر
Avant-hier|Lberah lli fat|البارح اللي فات
Après-demain|Ba3d ghdda|بعد غدا
Lundi|Tneen|التنين
Mardi|Tlata|التلاتة
Mercredi|Larba3|الأربعة
Jeudi|Khmis|الخميس
Vendredi|Jem3a|الجمعة
Samedi|Sed|السبت
Dimanche|7edd|الحد
Janvier|Yanayer|يناير
Février|Febrayer|فبراير
Mars|Mars|مارس
Avril|Abril|أبريل
Mai|Mai|ماي
Juin|Younya|يونيو
Juillet|Youlyouz|يوليوز
Août|Ghucht|غشت
Septembre|Choutanbir|شتنبر
Octobre|Oktobir|أكتوبر
Novembre|Nowanbir|نونبر
Décembre|Doujanbir|دجنبر
Printemps|Rbi3|الربيع
Été|Sif|الصيف
Automne|Khrif|الخريف
Hiver|Chta|الشتاء
Minute|D9i9a|دقيقة
Seconde|Tania|ثانية
Mois|Chher|شهر
Année|3am|عام
Anniversaire|3id milad|عيد ميلاد
Fête|3id|عيد
`,
  nature: `
Ciel|Sma|سماء
Nuage|S7ab|سحاب
Vent|Rri7|ريح
Neige|Telj|تلج
Orage|R3d|رعد
Éclair|Barch9|برق
Tonnerre|R3d|رعد
Arc-en-ciel|9aws 9ozah|قوس قزح
Vague|Mouja|موجة
Rivière|Wad|واد
Lac|B7ira|بحيرة
Montagne|Jbel|جبل
Colline|Tl3a|تلعة
Forêt|Ghba|غابة
Fleur|Warda|وردة
Tulipe|Tulipe|توليب
Marguerite|Marguerite|مارغريت
Herbe|3chb|عشب
Feuille|Wra9a|ورقة
Branche|Ferr3|فرع
Racine|Jidr|جذر
Graine|Zerria|زرية
Terre|Ard|أرض
Pierre|7jar|حجر
Caillou|7jira|حجيرة
Boue|Tiin|طين
Feu|3afya|عافية
Air|Hawa|هوا
Désert|S7ra|صحرا
Oasis|Wa7a|واحة
Palmier|Nakhla|نخلة
Cactus|Cactus|صبار
Champ|Ghrsa|غراسة
Ferme|Ferma|فيرما
Insecte|7achra|حشرة
Mer|B7ar|بحر
Sable|Rmla|رملة
Île|Jzira|جزيرة
Vallée|Wad|واد
Ruisseau|Jda|جدا
Étang|Birka|بركة
Prairie|Merg|مرج
Champignon|Fitr|فطر
Rose|Warda 7amra|وردة حمراء
Jasmin|Full|فل
Olivier|Zitouna|زيتونة
Figuier|Karma|كرمة
Oranger|Litchine|ليتشين
Citronnier|7amed|حامض
`,
  transport: `
Bus|Tobis|طوبيس
Taxi|Taxi|طاكسي
Tramway|Tramway|طرامواي
Métro|Métro|ميترو
Avion|Tiyara|طيارة
Hélicoptère|Hélicoptère|هيليكوبتر
Bateau|Babor|بابور
Vélo|Bisklit|بيسكليت
Moto|Moto|موتو
Camion|Camion|كاميون
Ambulance|Ambulance|أمبولانس
Tracteur|Tracteur|تراكتور
Charrette|Karra|كارة
Poussette|Poussette|بوسيت
Fauteuil roulant|Chaise roulante|كرسي متحرك
Scooter|Scooter|سكوتر
`,
  lieux: `
Mosquée|Jama3|جامع
Banque|Banque|بانكة
Poste|Poste|البوسطة
Mairie|Mairie|الميرية
Commissariat|Commissariat|الكوميسارية
Caserne|Caserne|الكازرنة
Musée|Musée|المتحف
Cinéma|Cinéma|السينما
Restaurant|Restaurant|الريستو
Café|Café|القهاوي
Boulangerie|Boulangerie|المخبزة
Boucherie|Boucherie|الگزارة
Pharmacie|Pharmacie|الفارماسيان
Coiffeur|7allag|الحلاق
Piscine|Piscine|المسبح
Stade|Stade|الملعب
Terrain de jeu|Terrain|التران
Jardin public|Jnana|الجنينة
Zoo|Zoo|الزو
Village|Douar|الدوار
Quartier|7ouma|الحومة
Route|Triq|الطريق
Autoroute|Autoroute|الأوتوروت
Pont|9antra|القنطرة
Tunnel|Nafa9|نفق
Gare|Gare|الگار
Aéroport|Aéroport|المطار
Port|Port|الميناء
Parking|Parking|الباركينغ
`,
  nombres: `
Zéro|Zero|زيرو
Un|Wa7ed|واحد
Deux|Jouj|جوج
Trois|Tlata|تلاتة
Quatre|Rb3a|ربعة
Cinq|Khamsa|خمسة
Six|Setta|ستة
Sept|Seb3a|سبعة
Huit|Tmenya|تمنية
Neuf|Tes3a|تسعة
Dix|3achra|عشرة
Onze|7dach|حداش
Douze|Tnach|طناش
Treize|Tlattach|تلاتاش
Quatorze|Rbe3tach|ربعتاش
Quinze|Khmestach|خمستاش
Seize|Settach|ستاش
Dix-sept|Sbe3tach|سبعتاش
Dix-huit|Tmentach|تمنتاش
Dix-neuf|Tes3tach|تسعتاش
Vingt|3achrin|عشرين
Trente|Tlatin|تلاتين
Quarante|Rbe3in|ربعين
Cinquante|Khamsin|خمسين
Soixante|Settin|ستين
Soixante-dix|Seb3in|سبعين
Quatre-vingts|Tmanin|تمانين
Quatre-vingt-dix|Tes3in|تسعين
Cent|Mya|مية
Mille|Alf|ألف
Premier|Lwel|الأول
Dernier|Lakher|الأخير
Moitié|Noss|نص
`,
  outils: `
Marteau|Marteau|مطرقة
Tournevis|Tournevis|تورنيفيس
Pince|Pince|بينس
Vis|Vis|فيس
Clou|Clou|كلو
Perceuse|Perceuse|بيرسوز
Scie|Scie|سي
Râpe|Râpe|راب
Lime|Lime|ليم
Pinceau|Pinceau|بانسو
Rouleau|Rouleau|رولو
Mètre|Mètre|ميتر
Échelle|Sellem|سلّم
Corde|7bel|حبل
Ficelle|Ficelle|فيزيل
Ruban adhésif|Ruban|ريبان
Brouette|Brouette|برويت
Pelle|Pelle|بالة
Pioche|Pioche|بيوش
Arrosoir|Arrosoir|أروازوار
Tuyau|Tuyau|تييو
Serpillière|Serpillière|سربليير
Boîte à outils|Boîte|بواتة
`,
};

// Formes darija connues (à relire aussi). pl = pluriel, pass = passé.
const FORMS = {
  'livre': { pl: 'ktub', plAr: 'كتوب' },
  'maison': { pl: 'dyour', plAr: 'ديور' },
  'porte': { pl: 'biban', plAr: 'بيبان' },
  'main': { pl: 'ydin', plAr: 'يدين' },
  'œil': { pl: '3inin', plAr: 'عينين' },
  'enfant': { pl: 'wlad', plAr: 'ولاد' },
  'chat': { pl: 'qtat', plAr: 'قطاط' },
  'chien': { pl: 'klab', plAr: 'كلاب' },
  'arbre': { pl: 'chjar', plAr: 'شجار' },
  'fleur': { pl: 'wroud', plAr: 'ورود' },
  'voiture': { pl: 'tumubilat', plAr: 'طوموبيلات' },
  'manger': { pass: 'kla', passAr: 'كلا' },
  'boire': { pass: 'chreb', passAr: 'شرب' },
  'dormir': { pass: 'r9ed', passAr: 'رقد' },
  'jouer': { pass: 'l3eb', passAr: 'لعب' },
  'courir': { pass: 'jra', passAr: 'جرا' },
  'aller': { pass: 'mcha', passAr: 'مشى' },
  'venir': { pass: 'ja', passAr: 'جا' },
  'ouvrir': { pass: '7ell', passAr: 'حل' },
  'fermer': { pass: 'sedd', passAr: 'سد' },
  'laver': { pass: 'ghesl', passAr: 'غسل' },
  'donner': { pass: '3ta', passAr: 'عطى' },
  'prendre': { pass: 'khda', passAr: 'خدا' },
  'voir': { pass: 'chaf', passAr: 'شاف' },
  'écouter': { pass: 'sme3', passAr: 'سمع' },
  'parler': { pass: 'hder', passAr: 'هدر' },
  'lire': { pass: 'qra', passAr: 'قرا' },
  'écrire': { pass: 'kteb', passAr: 'كتب' },
  'dessiner': { pass: 'rsem', passAr: 'رسم' },
  'chanter': { pass: 'ghna', passAr: 'غنى' },
  'danser': { pass: 'r9es', passAr: 'رقص' },
  'pleurer': { pass: 'bka', passAr: 'بكى' },
  'rire': { pass: 'd7ek', passAr: 'ضحك' },
  'aider': { pass: '3awen', passAr: 'عاون' },
  'attendre': { pass: 'tsenna', passAr: 'تسنى' },
  'aimer': { pass: 'bgha', passAr: 'بغى' },
  'couper': { pass: '9te3', passAr: 'قطع' },
  'cuisiner': { pass: 'tayyeb', passAr: 'طيب' },
  'nager': { pass: '3am', passAr: 'عام' },
  'je veux': { pass: 'bgha', passAr: 'بغى' },
};

const FUNCTIONS = {
  'je veux': 'demande', "s'il te plaît": 'demande', 'encore': 'demande', 'aide-moi': 'demande',
  'non': 'refus', 'je ne veux pas': 'refus', 'assez': 'refus', "j'ai mal": 'commentaire',
  "c'est quoi ?": 'question', "où est ?": 'question', 'pourquoi ?': 'question', 'qui ?': 'question',
  'quand ?': 'question', 'comment ?': 'question', 'combien ?': 'question', 'où ?': 'question',
  'lequel ?': 'question', 'bonjour': 'social', 'au revoir': 'social', 'merci': 'social',
  'pardon': 'social', 'bravo': 'social', "je t'aime": 'social', "s'il te plaît ": 'demande',
};

function slug(text) {
  return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-+/g, '-');
}

const normFr = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);
const csvCell = (value) => {
  const text = String(value ?? '');
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

// Lot AL (A23-11) : les clés sont comparées sans accent, comme les mots. Avant, « écouter » ou « où ? » n'étaient jamais trouvés.
const parCle = (table) => Object.fromEntries(Object.entries(table).map(([key, value]) => [normFr(key), value]));
const FORMS_CLE = parCle(FORMS);
const FUNCTIONS_CLE = parCle(FUNCTIONS);

const words = [];
const ecartes = [];
const seenIds = new Set();
const seenFr = new Set();
const used = new Map();
const plan = new Map(CORE_MOTOR_PLAN_V1.map((entry) => [entry.id, entry]));

function nextPlace(category, cols) {
  const key = `${category}|${cols}`;
  if (!used.has(key)) used.set(key, new Set());
  const taken = used.get(key);
  let row = 1;
  let col = 1;
  while (taken.has(`${row}:${col}`)) {
    col += 1;
    if (col > cols) { col = 1; row += 1; }
  }
  taken.add(`${row}:${col}`);
  return `${row}:${col}`;
}

function addWord({ wordId, cat, fr, drLat, drAr, arStandard = '', role, emoji, palier, fonction = '' }) {
  if (!/^w-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(wordId) || seenIds.has(wordId)) return false;
  const frKey = normFr(fr);
  // Lot AL (A23-09) : même mot français dans deux catégories (« neuf » le nombre, « neuf » nouveau ; « rose » la fleur…) : le
  // second reste écarté, car l'application cherche un mot par son texte, mais il est dit à la fin au lieu de disparaître.
  if (seenFr.has(frKey)) { ecartes.push(`${fr} (${cat}, ${drAr})`); return false; }
  const forms = FORMS_CLE[frKey] || {};
  const row = {
    wordId, cat, fr, drLat, drAr, arStandard, role, emoji, palier, fonction,
    formePlurielLat: forms.pl || '', formePasseLat: forms.pass || '',
    formePlurielAr: forms.plAr || '', formePasseAr: forms.passAr || '',
  };
  for (const cols of [2, 3, 4, 5]) row[`pos_${cols}`] = nextPlace(cat, cols);
  seenIds.add(wordId);
  seenFr.add(frKey);
  words.push(row);
  return true;
}

// 1) Cartes déjà publiées : elles gardent leur carte et leur texte (legacy).
for (const card of defaultCards()) {
  const base = card.id.slice(2);
  const wordId = `w-${slug(base)}`;
  const planned = plan.get(card.id);
  const palier = planned ? Math.min(4, Math.max(1, planned.stage || 1)) : 1;
  addWord({
    wordId, cat: card.cat, fr: card.fr, drLat: card.dr, drAr: card.ar,
    role: card.gram, emoji: card.emoji || CATEGORY_EMOJI[card.cat] || '🙂',
    palier, fonction: FUNCTIONS_CLE[normFr(card.fr)] || '',
  });
}

// 2) Lexique darija DODa (CC BY-NC 4.0, auteurs cités dans assets/LICENSE), mots non déjà publiés.
const DODA_CAT = {
  food: 'manger', family: 'personnes', house: 'maison', school: 'ecole', emotions: 'emotions',
  body: 'corps', animals: 'animaux', clothes: 'vetements', colors: 'decrire', places: 'lieux',
  time: 'temps', nature: 'nature', adj: 'decrire', verbs: 'actions',
};
const doda = JSON.parse(await readFile(resolve(root, 'assets/darija-lexicon.json'), 'utf8'));
for (const [index, entry] of (doda.words || []).entries()) {
  const cat = DODA_CAT[entry.cat] || 'base';
  const fr = capitalize(entry.fr);
  addWord({
    wordId: `w-${cat}-${slug(fr)}`, cat, fr, drLat: entry.dr_lat, drAr: entry.dr_ar,
    role: entry.cat === 'verbs' ? 'verb' : (entry.cat === 'adj' || entry.cat === 'colors' || entry.cat === 'emotions' ? 'adj' : (entry.cat === 'family' ? 'person' : 'noun')),
    emoji: CATEGORY_EMOJI[cat] || '🙂', palier: 1 + (index % 4), fonction: FUNCTIONS_CLE[normFr(fr)] || '',
  });
}

// 3) Liste candidat « plus de mots », à faire relire par les orthophonistes.
for (const [cat, block] of Object.entries(WORDS)) {
  const lines = block.trim().split('\n').map((line) => line.trim()).filter(Boolean);
  for (const [index, line] of lines.entries()) {
    const [frRaw, drLat, drAr] = line.split('|');
    const fr = capitalize(frRaw);
    addWord({
      wordId: `w-${cat}-${slug(fr)}`, cat, fr, drLat, drAr,
      role: CATEGORY_ROLE[cat] || 'noun', emoji: CATEGORY_EMOJI[cat] || '🙂',
      palier: 1 + (index % 4), fonction: FUNCTIONS_CLE[normFr(fr)] || '',
    });
  }
}

const HEADER = 'wordId;niveau;palier;categorie;role;emoji;fr;dr_lat;dr_ar;ar;dr_lat_pluriel;dr_lat_passe;dr_ar_pluriel;dr_ar_passe;pos_2;pos_3;pos_4;pos_5;relecteur_fr;relecteur_dr;date_relecture;note;fonction';
const rows = words.map((word) => {
  const niveau = word.palier <= 2 ? 'noyau' : 'frange';
  return [
    word.wordId, niveau, word.palier, word.cat, word.role, word.emoji, word.fr, word.drLat, word.drAr,
    word.arStandard, word.formePlurielLat, word.formePasseLat, word.formePlurielAr, word.formePasseAr,
    word.pos_2, word.pos_3, word.pos_4, word.pos_5, '', '', '', '', word.fonction,
  ];
});
const sourceCsv = `${HEADER}\n${rows.map((row) => row.map(csvCell).join(';')).join('\n')}\n`;
const categoriesCsv = `id;fr;dr;ar;emoji;color;colorSoft\n${NEW_CATEGORIES.map((row) => row.map(csvCell).join(';')).join('\n')}\n`;

const sortie = process.argv.includes('--sortie') ? process.argv[process.argv.indexOf('--sortie') + 1] : '';
if (sortie && resolve(sortie) === resolve(root, 'lexique')) {
  console.error('Refusé : lexique/ contient les corrections d’Aziz. Choisir un autre dossier.');
  process.exit(1);
}
console.log(`lexique brouillon : ${words.length} mots, ${NEW_CATEGORIES.length} catégories (relu par 2 orthophonistes : à faire). Date ${TODAY}.`);
if (ecartes.length) console.log(`${ecartes.length} mots écartés, déjà vus dans une autre catégorie : ${ecartes.join(' ; ')}`);
if (sortie) {
  await mkdir(resolve(sortie), { recursive: true });
  await writeFile(resolve(sortie, 'lexique-v1.csv'), sourceCsv, { encoding: 'utf8', flag: 'wx' });
  await writeFile(resolve(sortie, 'categories.csv'), categoriesCsv, { encoding: 'utf8', flag: 'wx' });
  console.log(`Brouillon écrit dans ${resolve(sortie)}. lexique/ n’a pas changé.`);
} else {
  const lignes = (text) => new Set(text.split('\n').filter(Boolean));
  const actuel = lignes(await readFile(resolve(root, 'lexique/lexique-v1.csv'), 'utf8'));
  const differentes = [...lignes(sourceCsv)].filter((line) => !actuel.has(line)).length;
  console.log(`${differentes} lignes diffèrent de lexique/lexique-v1.csv, qui contient les corrections et reste tel quel. Rien n’a été écrit.`);
}
