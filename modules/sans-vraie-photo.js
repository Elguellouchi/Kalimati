// sans-vraie-photo.js — les étapes qui gardent un dessin : Kalimati n'y propose pas de mettre une vraie photo. Une seule règle, ici.
// Dépendances : aucune.
// API exportée : sansVraiePhoto(cle, ...indices), PAS_DE_VRAIE_PHOTO (la phrase pour l'adulte), parleDeToilette(...textes) (lu par conseil-photo.js).
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-securite-enfant.mjs, partie G : chaque étape de l'application y est rangée, une par une.
// Lu par visuals.js (le bouton de l'image et la fenêtre), donc par tous les écrans, et par la vidéo d'un verbe (widgets-jeux.js).
// Une photo ou une vidéo déjà mise reste ; l'adulte peut l'enlever.

export const PAS_DE_VRAIE_PHOTO = 'Pas de vraie photo pour une étape où l’enfant est déshabillé.';

// ---------- Les étapes de l'application, par la clé de leur image (visuals.js, keyFor) ----------
const SOINS = /^hyg:(?:douche|cheveux):/; // toute la routine : une étape ajoutée plus tard garde un dessin
const SAUF = 'hyg:douche:preparer';
const CLES = new Set([
  'hyg:ongles:apres_bain', 'hyg:soins:sous_vet', 'hyg:soins:sentir_bon',
  'toilet:baisser', 'toilet:asseoir', 'toilet:essuyer', 'toilet:remonter',
  'obj:baisser-le-pantalon', 'obj:s-asseoir-sur-les-toilettes', 'obj:s-essuyer-avec-du-papier', 'obj:remonter-son-pantalon', // les mêmes dans « Nos vraies photos »
  'obj:passer-la-tete', 'obj:passer-un-bras', 'obj:passer-l-autre-bras', 'obj:tirer-en-bas', // U.1
  // Petites étapes de « Ma journée » : la douche, puis les ongles. Deux clés servent aussi aux mains, qui ont leurs propres images (hyg:mains).
  'obj:enlever-mes-vetements-sales', 'obj:verifier-que-l-eau-est-tiede-avec-la-main', 'obj:mouiller-tout-mon-corps', 'obj:mettre-le-savon-sur-le-gant', 'obj:laver-le-cou-les-bras-et-le-ventre',
  'obj:laver-les-jambes-et-les-pieds', 'obj:rincer-toute-la-mousse', 'obj:fermer-le-robinet', 'obj:bien-me-secher-avec-ma-serviette', 'obj:s-installer-au-calme-apres-le-bain',
  'obj:bain', 'scene:a38', 'scene:a39', // A.3, H.3
  'obj:sans-aide-sans-rappel', 'obj:toilettes', 'obj:ar-4645344a-4444374827444a37', // X.4 ; E.2, dont « نمشي للطواليط »
  'bin:corps', // B.6, la boîte « Corps »
]);
const CARTES = /^card:[cw]-besoins-(?:bain|caca|changer|pipi|toilettes)$/; // les cartes de Parler montrées par F.1, F.2 et F.3 (« w- » : mots ajoutés)
const SANS_MOT = /^emo:1f(?:6bf|6c1|6c0|6bd|a72|459|9d6)/; // une image sans mot : 🚿 dans C.2. Les mêmes dessins que plus bas
const VERBES = /^verb:(?:se lave|s’habille)$/; // l'image et la vidéo

// ---------- Les étapes de « Ma journée » : leur texte d'aujourd'hui décide, parce que la famille peut le changer ----------
const ETAPE = /^step:/;
// Le soir, l'image est la brosse à dents. Ces textes d'origine seulement.
const DENTS_DU_SOIR = ['Se brosser les dents / Aller aux toilettes', 'Nghsel snani w nemchi l twalit', 'نغسل سناني ونمشي للطواليط'];
const IMAGES = /[\u{1F6BF}\u{1F6C1}\u{1F6C0}\u{1F6BD}\u{1FA72}\u{1F459}\u{1F9D6}]/u; // 🚿 🛁 🛀 🚽 🩲 👙 🧖
const AU_LIT = / (?:me|te|se) couche | couche toi | couches? de (?:colle|peinture|beurre|confiture|chocolat) /g; // ni « Je me couche » ni « une couche de colle » ne sont une couche
const LATIN = [
  / (?:douches?|doucher|bains?|baignoire|baigner|toilettes?|toilets?|wc|pipi|caca|uriner|pampers|couches?|slips?|culottes?|pyjamas?|hammam|shampooing|shampoing|habiller?|deshabill[a-z]*|rhabill[a-z]*|nue?s?|fesses|zizi|corps) /,
  / (?:sur le|au) pot | (?:me|te|se) changer |^ changer $| fai(?:re|s|t) (?:mes |tes |ses )?besoins | (?:laver|rincer) (?:les |mes |ses )?cheveux /,
  / (?:enlever?|retirer?|oter|(?:re)?mettre|mets|met|enfiler?|changer?|baisser?|remonter?) (?:(?:de )?jean |(?:.* )?(?:mon|ton|son|le|un) jean |(?:.* )?(?:habits?|vetements?|pantalon|culotte|short|tee ?shirt|t shirt|chemise|robe|jupe|pull) )/,
  / (?:me|te|se) (?:laver?|savonner?) (?!(?:bien |tout )?(?:les |le |la |l )?(?:mains?|dents?|visage|figure|menton|oreilles?|nez|bouche|pieds?|bras) )/,
  // La darija en lettres latines
  / (?:l|(?:ka)?[nty])?d+(?:ou|o|u)?w*e?ch(?:ou?|i)? | (?:l |l)?[7h][ae]?m+am | l?t?[ow]+alit | twalet | l?bit l ?ma | (?:l |l|li)kouch | l?koucha | ltoilett?e? | libampers | l?[bp]ijama | champouing | 3e?r[ei]?yan[ae]? | jismi |^ nbeddel $| (?:ka)?nt?[7h]em+e?m /,
  / (?:ka)?n?(?:[7h][ei]?y+e?d|hb[ae]?t|te?lle?3|le?be?ss?|be?dd?e?l)(?:ou?)? (?:.* )?(?:l?[7h]a?waye?j[a-z]*|s?se?rwal[a-z]*) /,
  / (?:ka)?n?ghe?ss?e?l(?:ou?)? (?:cha3r|ras|jism|la?7m)[a-z]* /,
];
const ARABE = [
  / (?:لل|[وفبلك]?(?:ال)?)(?:دوش|حمام|طواليط|تواليت|مرحاض|بيبي|پيپي|كاكا|ليكوش|كوش|حفاض|حفاضة|حفاظة|ليبامبرز|بامبرز|سليپ|سليب|كيلوط|كيلوت|بيجاما|پيجاما|بيجامتي|منامة|شامبوان|شامبو|استحمام|اغتسال|تبول|تبرز|عريان|عريانة|عاري|عارية|عار|جسم|جسمي|جسدي) /,
  / (?:[لفب]?بيت الما|دورة المياه|بلا حوايج|بدون ملابس|ملابس داخلية|الملابس الداخلية) |^ نبدل $| و?ك?[نتي]?دوش[وي]? | و?[انيت]?ا?ستحم | و?ك?[انتي](?:تحمم|غتسل|بول)[وي]? /,
  / و?ك?[انتي]?(?:حيد|هبط|طلع|لبس|بدل|خلع|نزع|رتدي|ارتداء|غير|تغيير)[وي]? (?:.* )?(?:ال)?(?:حوايج|ملابس|ثياب|سروال|قميص|تيشورت|تريكو)(?:ي|و|نا|ها|ه|ك)? /,
  / و?ك?[انتي]?غسل[وي]? (?:.* )?(?:ال)?(?:شعر|راس|لحم|ذات|جسم)(?:ي|و|نا|ها|ه|ك)? /,
];

// ---------- Les mots en plus (01/01/2027) ----------
// Ils s'ajoutent à la règle plus haut, qui ne bouge pas : aucune étape déjà protégée ne peut se perdre ici.
const LATIN_PLUS = [
  / (?:duches?|doushe|douchette|baign[a-z]*|trone|cuvette|cabinets|popo|kaka|pisser|langes?|calecons?|boxers?|sous vetements?|peignoirs?|habil(?:er?|les|lez)|toil+et+e?s?|des?h?abil[a-z]*|deodorant|suppositoire|gommage|braguette|kessa|grenouillere) /,
  / (?:me|te|se) chang(?:e|es|ent) | change toi | (?:au|aux) petits? coins? $| serviettes? (?:hygieniques?|periodiques?) | changer (?:la |ma |de )?protection | (?:enlever?|mettre|retirer?) (?:le |mon |tout le )(?:haut|bas) $| tout enlever | enlever? tout $| (?:grosse|petite) commission $| raser? (?:.* )?aisselles | (?:le|mon|son) derriere $| (?:dans|autour de) (?:la|ma|sa|une) serviette | serviette autour (?!du cou |de mon cou )| savon (?:noir|beldi) | (?:asseoir|assois|assoit|entrer|entre) dans (?:la bassine|l eau) | parties intimes | (?:mettre|mets?) (?:de la |la |ma |de l )?(?:creme|pommade)(?: partout)? $| (?:avec (?:le |du )?)?papier et (?:m |s )?essu(?:yer|ie) $/,
  // La darija en lettres latines
  / (?:l|(?:k[ae]?)?[nty])?d+[aeo]?u?w*e?ch(?:ou?|i|e|ni)? | l?boxer | (?:l |l)?t?[ow]+al[ei]t+ | l?kou?ch[ea]? | la?kou?che | la?couche | l?toilet+e?s? | lwc | l ?pot $| l? ?kabina | l cabina | l?[ck]als+ou?n | k?n[9q]di [7h]ajti | n?kh?ra |^ (?:bibi|bipi) $| (?:ka)?nbe?dd?e?l 3liya | n7e?y+ed ko?u?l ?chi (?!(?:(?:men|mn|mne)(?! 3l[iy]+a )|fo9|f|dyal) )| 7waye?j (?:dyal |d )?n3a?s+ | s+abo?u?n l?beldi | l? ?bano | l?[bp][iy](?:d?j|y)am[a-z]* | l?b+an[iy]o[a-z]* | ch[ao]mp(?:[wo]u?an|oing) /,
  /^ (?:ka)?nt?le?be?ss? $|^ nbe?dd?e?l $| (?:ka)?nt?e?b[ouw][ouwe]{0,2}l | (?:ka)?n3ou?m | (?:ka)?nghts[ae]?l | (?:ka)?nt?3e?r+[aei] | (?:n|kan)dir (?:bibi|pipi|bipi) | (?:ka)?ntg?h?esse?l |^ n?mse7 b ?l?ka?gh?it $| n?mse7 (?:tizi|termti|l?l?our) | (?:mama|baba|maman|papa) (?:k|gh)?a?[ty]?a?(?:le?b+e?s|be?d+e?l|ghe?s+e?l|ne?chef|7em+e?m|dou?ch)(?:ni| lia| liya)(?! (?:ye?d|i?d[ei]|we?j|fo|sn|ni|re?j|we?d|3[iay]|s[aeb]*ba|t9|man|t?cha)) /,
];
const ARABE_PLUS = [
  / (?:لل|[وفبلك]?(?:ال)?)(?:حماما|طواليت|طوالت|تواليط|بانيو|بانو|قصرية|نونية|حفاظ|پيبي|بيپي|[بپ]يجام(?:ا|ة|ه|ات|تي|تو|ته|تها|تنا)|منام(?:تي|ته|تها)|كابينة|كابيني|كابينيه|ميضة|كنيف|استنجاء|بوكسور|كالسون|دش|دشا|عاريا|تحتاني|تحتانيين|تحميلة|قويلبة|تغوط|ختانة|جسم|جسمي|جسد|جسدي) /,
  / (?:[لفب]?بيت (?:الماء|الراحة)|مزيل العرق|صابون بلدي|الصابون البلدي|(?:ملابسي|حوايجي|الحوايج) الداخلية|(?:حوايج|ملابس|لباس) (?:النعاس|النوم|العوم|السباحة)|(?:ندير|نقضي|كندير) حاجتي|دخول الخلاء|نخرا|غسل الجنابة|البول|قضاء الحاجة|(?:فال|ال)بو|نطير الماء?|نبدل عليا|(?:نحيد|كنحيد) كو?لشي(?! (?:من(?! علي[اّيه]* )|فوق|ديال|ف[^ ]+) )|(?:نحك ب|ندير )الكيس|(?:نتلوى|نلوي عليا|الف نفسي|نلف راسي) [فب]ال(?:فوطة|منشفة)) |^ (?:الكيس|حاجتي) $| و?ك?[ان]?عوم |^ و?ك?[انتي]?(?:لبس|تلبس)[وي]? (?:بوحد[يوها]+ |راسي )?$|^ [نا]?مسح بال(?:كاغيط|ورق) $/,
  / و?ك?[انتي](?:تبول|تبرز|تغوط|ستنجى|ستنجي)[وي]? | و?ك?[انتي]?ت?عر(?:ا|ى|ي|او) | و?ك?[انت]?مسح (?:ال)?(?:لور|ترمة|ترمتي|ظهري|كرشي|م[ؤو]خر[ةت]ي?) | و?[انت]?قضي حاجت[يوها]+ | و?ك?[اتيب]?(?:لبس|نشف|غسل|دوش|بدل|حمم)(?:ني| ليا?)(?! (?:ال)?(?:[اي]?يد|وجه|فم|ا?سنان|نيف|رجل|ودن|عين|صباط|سباط|تقاشر|مانطو|معطف|طربوش)) /,
];
// Mettre ou enlever un vêtement porté sur la peau. Ranger un vêtement (« dans le panier ») garde 📷, sauf si l'enfant l'enlève ou en change.
const HABITS = [
  / (?:quitter?|quittes|enlevez|descend(?:re|s)?|ouvrir|ouvre|fermer?|defaire|degrafer|deboutonner) (?:un peu |bien |vite |doucement )?(?:(?:le bouton|les boutons|la fermeture(?: eclair)?|la ceinture|la braguette|le zip) d[ue] )?(?:mon |ton |son |le |votre )?pantalon | (?:quitter?|quittes|enlevez) (?:vite |bien |doucement )?(?:tous |toutes )?(?:mes |tes |ses |les |vos )?(?:habits?|vet+ements?) | enlever? (?:.* )?vet+ements? | (?:enlever?|retirer?|oter|(?:re)?mettre|mets|met|enfiler?|changer?|baisser?|remonter?) (?:.* )?(?:ti?c?s?hi?rt|pentalon|body|maillot(?! d[eu] )|collants?|legging|polo|chemisier|debardeur|tricot|fringues|survetement|jogging|gandoura|soutien gorge|brassiere) /,
  / (?:ka)?n?e?t?(?:[7h][aei]{0,2}y+e?d|[7h][ae]?b+[ae]?t|[7h]ewwed|z[eo]?w+el|9[ea]?l+[ea]?3|te?ll?e?3|le?be?ss?|be?dd?e?l)(?:ou?|ni)? (?:.* )?(?:l?[7h]a?wa?ye?j[a-z]*|s?se?rwal[a-z]*|l?k[ei]?ss?w[ae][a-z]*|trikou?|tricot|ti?s?c?ho?u?i?rt|t shirt|l?[9q]ami[sj]a?|pantalon|robe|short|chort|chemise|saya|survet|l?ma(?:illot|yo)|debardeur|soutien|boxer) /,
  / و?ك?[انتي]?(?:حيد|هبط|طيح|هود|طلع|لبس|بدل|خلع|قلع|زول|نزع|نزل|رفع|رتدي|ارتداء|غير|تغيير|تبديل)(?:ني|[وي])? (?:.* )?و?(?:ال)?(?:حوايج|ملابس|ثياب|سروال|بنطال|بنطلون|شورط|شورت|قميص|قميجة|تيشورت|تريكو|كسوة|كسوت|قندورة|ڭندورة|فستان|فسطان|سورفيط|سورفيت|مايو|روب|صاية|تنورة|صدرية|سليب|سوتيان|ديباردور)(?:ي|و|نا|ها|ه|ك|ا)? /,
];
const RANGER = / (?:dans|au|a) (?:le |la |l |les |mon |ma |mes )?(?:sac|panier|machine|lavage|armoire|placard|tiroir|valise|cartable|linge|sale|feuille|poupee) | sur (?:la |une )feuille | (?:ف|فال|ل|لل)(?:صاك|ماريو|ماكينة|شكارة|سلة|بلاكار) /;
const ENLEVER = / (?:enlev|retir|ot|chang|baiss)(?:er?|es|ons|ez) | (?:ka)?n?(?:[7h][aei]{0,2}y+e?d|[7h][ae]?b+[ae]?t|be?d+e?l)(?:ou?)? | و?ك?[انتي]?(?:حيد|هبط|خلع|قلع|زول|نزع|نزل|بدل|غير|تبديل|تغيير)[وي]? /;

// ---------- La toilette : laver, sécher, rincer, savonner… ----------
// Le corps est nommé (le dos, le ventre) : un dessin, même si une main est nommée à côté. Rien n'est nommé : tout le corps, donc un dessin.
// La main, le visage, la bouche ou les pieds sont nommés, avant ou après : une vraie photo est possible. Un objet (« la table ») : aussi.
const GESTE = /^(?:(?:lav|savonn|sech|rinc|rins|frott|mouill|mass)(?:er?|es|ent|ons|ez)|essu(?:yer|ies?|ient|yez)|(?:sech|rinc|essuy|lav|mass)age)$/;
const GESTE_DARIJA = /^(?:(?:k[ae]|ta)?(?:[nty]e?){0,2}(?:gh?[ae]?ss?[ae]?l|che?l+[ea]?l|s+[ea]?b+[ea]n|f[ea]?z+[ea]?[gk9])|(?:k[ae]|ta)?(?:[nty]e?){0,2}n[ea]?(?:ch|sh)+[ea]?f+|n[7h][eo]?k+|n?dhen)(?:ou?|ni)?$/;
const GESTE_ARABE = /^و?ك?[انتيت]{0,2}(?:غسل|نشف|جفف|شلل|شطف|صبن|صابن|صوبن|فزك|فزڭ|حك|فرك|دهن|دلك)(?:و|ي|ني|نا)?$|^و?(?:ال)?(?:تجفيف|تنشيف|تغسيل|تدليك|ماصاج)$/;
const SECHER = /^(?:sech|essu|(?:k[ae]|ta)?[nty]{0,2}n[ea]?(?:ch|sh)|و?ك?[انتي]?(?:نشف|جفف))/;
const RINCER = /^(?:rin[cs]|(?:k[ae]|ta)?[nty]{0,2}che?l|و?ك?[انتي]?(?:شلل|شطف))/;
// Ces verbes servent aussi pour le linge : seuls, ils ne disent pas qu'on lave l'enfant.
const LINGE = /^(?:k[ae])?n?s+[ea]?b+[ea]n|^و?ك?ن?(?:صبن|صابن|صوبن)/;
const POUPEE = / (?:a|de|du|laver|secher|frotter|essuyer|mouiller) (?:la |le |ma |mon )?(?:poupee|poupon|nounours|doudou) | (?:دمية|الدمية|للدمية|مونيكة|المونيكة) /;
// Mettre la crème ou passer le gant sur le ventre.
const AUSSI_SUR = / (?:creme|pommade|huile|savon|s?s?abo?u?n|gant|lotion|lkrima?|crem|zit|kis|kessa|كريم|الكريم|كريمة|زيت|الزيت|صابون|الصابون|بوماضة|البوماضة) /;
const DE_SOI = /^(?:me|te|se|m|t|s)$/; // « me sécher », « s'essuyer »
const DE_SOI_DARIJA = /^(?:(?:k[ae]|ta)?nt(?:n?[ea]?ch|che?l|s+[ea]?b|gh[ae]?s|f[ea]?z)|و?ك?نت(?:غسل|نشف|شلل|صبن|فزك))/;
const CORPS = /^(?:corps|ventre|dos|cou|nuque|jambes?|cuisses?|tete|cheveux|aisselles?|epaules?|poitrine|torse|hanches?|fesses|intimes?|partout|(?:l )?(?:d[ae]?hr|dhar|kerch|krch|l7am|la?[7h]e?m|lahm|3on9|3n9|s[ae]?d[ae]?r|ktaf|ras|rass|cha?3r|chaar|jism|jesm|dat|lour)(?:i|ou?|na|ha|ek)?|[7h]e?mi|lhemi|tizi|termti)$/;
const CORPS_ARABE = /^(?:[وبلف]{0,2})(?:ال)?(?:ظهر|ضهر|كرش|بطن|لحم|عنق|رقب[ةت]|صدر|كتاف|كتف|فخاض|فخذ|باط|ابط|راس|شعر|جسم|جسد|ذات|بدن|ساق|نفس|لور|ترمة|مؤخر[ةت]|موخر[ةت])(?:ي|و|ها|ه|نا|ك|ين|ا)?$|^قاع[يو]$/;
const MEMBRE = /^(?:mains?|doigts?|ongles?|dents?|visage|figure|menton|oreilles?|nez|bouche|levres?|langue|yeux|joues?|front|pieds?|bras|coudes?|genoux?|larmes?|lunettes|moustache|repas|manger|gouter|mouchoir|(?:i?d+i?y+a|ye?d+i?y*a?|ye?d+[ei]|ye?d+in|i?d+i(?:na)?|we?j[eh]*i|fo?m+i|snani?|nifi|wedni(?:ya)?|re?jl(?:i|iya|in)|sba3i|3[iay]*niya?))$/;
const MEMBRE_ARABE = /^(?:[وبلف]{0,2})(?:ال)?(?:[اي]?يد(?:ي|يا|ين|ينا|يه|يها)?|وجه(?:ي|و|ها|نا|ه)?|فم(?:ي|و|ها|نا)?|ا?سنان(?:ي|و|ها|نا)?|نيف(?:ي|و|ها)?|انف(?:ي|ه|ها)?|ودن(?:ي|يا|ين|ينا)?|رجل(?:ي|يا|ين|ينا)?|قدم(?:ي|ين)?|صباع(?:ي|و|ها)?|اصابع(?:ي)?|عين(?:ي|يا|ين)?|ضفار(?:ي)?|دموع(?:ي)?|ماكلة|اكل)$/;
// Après un verbe seul (« Rincer », « ننشف »), ces mots ne disent pas ce qu'on lave. Tout autre mot est un objet : « la table », « الماعن ».
const VIDES = /^(?:bien|tres|tout|toute|doucement|vite|seule?|encore|d?apres|avec|sans|a|au|aux|de|du|des|la|le|l|les|ma|mon|mes|une?|et|ou|grande?|petite?|propre|gant|eau|l?mous+|tiede|chaude|froide|savon|mousse|maman|papa|moi|toi|je|il|elle|on|sous|w|o|b|bl|f|m3a|men|be?3d|mzya?ne?|mezyan|mli7|ghir|ga3|dyali|kamel|bo7di|bou7di|chwi?ya|be?chwi?ya|l?fo?u?ta|ma|lma|s?s?abo?u?n|mama|baba)$/;
const VIDES_ARABE = /^(?:مزيان|مزيانة|بزاف|كامل|كاملين|كاملة|كلشي|كلي|ديالي|كبيرة|الكبيرة|سخون|دافي|جيدا|بشوية|دابا|عاد|بوحدي|وحدي|انا|مع|من|بعد|ماما|بابا|و?(?:ب|ف|ل)?(?:ال)?(?:فوطة|فوطتي|منشفة|منشفتي|ما|ماء|صابون|رغوة|ليفة))$/;
const SUITE = /^(?:puis|ensuite|avant|virgule|ثم|عاد)$/;
const ET = /^(?:et|w|ou|o)$/;
const VERBE_DARIJA = /^(?:k[ae])?n[a-z0-9]{3,}$/;
const est = (mot, ...listes) => listes.some((re) => re.test(mot));
// Les morceaux de la phrase : « Se laver les mains | et se sécher », « نغسل وجهي | وننشف ».
function morceaux(mots) {
  const tout = [[]];
  mots.forEach((mot, i) => {
    const suivant = mots[i + 1] || '';
    const neuf = SUITE.test(mot) || (ET.test(mot) && (DE_SOI.test(suivant) || suivant === 'je' || GESTE.test(suivant) || (VERBE_DARIJA.test(suivant) && !est(suivant, MEMBRE, CORPS))))
      || (/^و[كنتا]/.test(mot) && mot.length > 4 && !est(mot, MEMBRE_ARABE, CORPS_ARABE));
    if (neuf) tout.push([]);
    tout[tout.length - 1].push(mot);
  });
  return tout;
}
function toilette(texte) {
  const suite = morceaux(texte.trim().split(' ').filter(Boolean)).map((mots) => {
    const ou = mots.findIndex((m) => est(m, GESTE, GESTE_DARIJA, GESTE_ARABE));
    const geste = ou >= 0; const autres = mots.filter((m, i) => i !== ou && !SUITE.test(m) && !DE_SOI.test(m));
    return {
      geste, verbe: mots[ou] || '', corps: autres.some((m) => est(m, CORPS, CORPS_ARABE)), membre: autres.some((m) => est(m, MEMBRE, MEMBRE_ARABE)),
      desoi: geste && (DE_SOI.test(mots[ou - 1] || '') || /^(?:toi|moi)$/.test(mots[ou + 1] || '') || DE_SOI_DARIJA.test(mots[ou])),
      objet: /^(?:l|la|le|les)$/.test(mots[ou - 1] || ''), // « prendre ma brosse et la mouiller »
      vide: geste && !LINGE.test(mots[ou]) && autres.every((m) => est(m, VIDES, VIDES_ARABE)),
      nomme: !geste && autres.every((m) => est(m, VIDES, VIDES_ARABE, CORPS, CORPS_ARABE, MEMBRE, MEMBRE_ARABE)), // « puis le dos »
    };
  });
  return suite.some((x, i) => {
    if (!x.geste) return x.nomme && x.corps && suite.slice(0, i).some((y) => y.geste);
    if (x.corps) return true;
    if (x.membre || x.objet || (!x.desoi && !x.vide)) return false;
    // « Se laver les mains et se sécher », « Mains : rincer, sécher » : les mains. « Se brosser les dents et se rincer » : la bouche. « Se brosser les dents et se laver » : tout le corps.
    if (suite.slice(0, i).some((y) => y.membre && (y.geste || y.nomme || est(x.verbe, SECHER, RINCER)))) return false;
    // « Laver les pinceaux et sécher » : un objet.
    if (!x.desoi && suite.slice(0, i).some((y) => y.geste && !y.desoi && !y.vide && !y.corps)) return false;
    // « Rincer et sécher mes mains » : les mains. « S'essuyer et se laver les mains » : deux choses, comme aux toilettes.
    for (let k = i + 1; x.vide && k < suite.length && suite[k].geste && !(SECHER.test(x.verbe) && !SECHER.test(suite[k].verbe)); k += 1) { if (suite[k].corps) return true; if (suite[k].membre) return false; }
    return true;
  });
}
// Retirés avant de chercher ces mots en plus : « avec la main » n'est pas se laver les mains, et le dos des mains n'est pas le dos.
const SANS_COMPTER = / avec (?:la |ma |sa |une )?(?:grande |petite )?serviette (?!autour |hygien|periodi)| avec (?:la|les|ma|mes|sa|ses|une) mains? /g;
const SOUS_LES_BRAS = / sous (?:les|mes|ses) bras /g;
const DOS_DES_MAINS = / dos (?:de (?:la|ma|sa)|des|de mes) mains? /g;

// Chaque mot entre deux espaces, sans accent ni voyelle : pas besoin de « regarder derrière », qu'un vieil iPhone ne lit pas.
const enMots = (texte) => ` ${String(texte).slice(0, 2000).normalize('NFD').replace(/[\u0300-\u036F\u064B-\u065F\u0670\u0640]/g, '').toLowerCase().replace(/[^a-z0-9\u0621-\u06D3]+/g, ' ').trim()} `;
const dit = (texte) => {
  const mots = enMots(texte).replace(AU_LIT, ' ');
  if (IMAGES.test(texte) || LATIN.some((re) => re.test(mots)) || ARABE.some((re) => re.test(mots))) return true;
  const reste = mots.replace(DOS_DES_MAINS, ' mains ').replace(SOUS_LES_BRAS, ' aisselles ').replace(SANS_COMPTER, ' ');
  if (LATIN_PLUS.some((re) => re.test(reste)) || ARABE_PLUS.some((re) => re.test(reste))) return true;
  if (POUPEE.test(reste)) return false;
  if (HABITS.some((re) => re.test(reste)) && (!RANGER.test(reste) || ENLEVER.test(reste))) return true;
  if (AUSSI_SUR.test(reste) && reste.split(' ').some((m) => est(m, CORPS, CORPS_ARABE))) return true;
  return toilette(enMots(String(texte).replace(/[,;:.!?،؛؟\n]+/g, ' virgule ')).replace(AU_LIT, ' ').replace(DOS_DES_MAINS, ' mains ').replace(SOUS_LES_BRAS, ' aisselles ').replace(SANS_COMPTER, ' '));
};

// 01/01/2027 (partie 2, n° 703) : la même lecture, ouverte aux textes de la famille ailleurs que dans « Ma journée » (une carte, une scène, une histoire, le
// cahier de vie). Là, elle n'interdit rien : elle fait seulement paraître un conseil. Plusieurs écritures du même mot : une seule suffit.
export const parleDeToilette = (...textes) => textes.some((x) => Boolean(x) && dit(x));

// indices : tout ce qu'on sait de l'étape (texte français, darija, arabe, émoji). Ils servent seulement à « Ma journée ».
export function sansVraiePhoto(cle, ...indices) {
  const key = String(cle || '');
  if (ETAPE.test(key)) return indices.some((x) => x && !DENTS_DU_SOIR.includes(x) && dit(x));
  return CLES.has(key) || VERBES.test(key) || CARTES.test(key) || SANS_MOT.test(key) || (SOINS.test(key) && key !== SAUF);
}
