// sans-vraie-photo.js — les étapes qui gardent un dessin : Kalimati n'y propose pas de mettre une vraie photo. Une seule règle, ici.
// Dépendances : aucune.
// API exportée : sansVraiePhoto(cle, ...indices), PAS_DE_VRAIE_PHOTO (la phrase pour l'adulte).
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
// Retirés avant de lire : « Je me couche » n'est pas une couche, « avec la main » n'est pas se laver les mains,
// on se brosse les dents dans la salle de bain, et un pyjama qu'on prépare se photographie.
const SANS_COMPTER = / (?:me|te|se) couch(?:e|er|es|ent) | couche toi | couches? de (?:colle|peinture|beurre|confiture|chocolat) | avec (?:la|les|ma|mes|sa|ses|une) mains? | dans la salle de bains? | (?:fermer?|ouvrir|eteindre|allumer|nettoyer|ranger) (?:la |les |le )?(?:porte |lumiere )?(?:(?:de|des|du) )?(?:la |l )?(?:toilettes?|wc|douche|salle de bains?|bain|baignoire) | avant (?:le |la |mon |ma )(?:bain|douche) | (?:habiller?|deshabiller?|(?:donner|faire) le bain|laver|changer(?: la couche)?) (?:a |de )?(?:la |le |ma |mon )?(?:poupee|poupon|nounours) | (?:ranger?|preparer?|plier?|choisir) (?:mon |ma |mes |le |la |les )?(?:pyjama|peignoir|slip|culotte|maillot) | mettre (?:mon |ma |le |la )?(?:pyjama|peignoir|slip|culotte|serviette|maillot)(?= (?:dans (?:le|la|l|mon|ma) (?:sac|panier|machine|armoire|placard|tiroir|valise)|au (?:lavage|sale)) )/g;
// « Après les toilettes, se laver les mains » : retiré seulement si la main ou le visage est nommé.
const APRES = / (?:apres|avant) (?:etre alle |aller )?(?:les |aux |la |le )?(?:toilettes?|wc|pipi|caca) | (?:من )?(?:بعد|قبل) (?:ما )?(?:من )?(?:ال)?(?:طواليط|تواليت|مرحاض|حمام|بيت الما) | (?:men )?(?:be?3d|9be?l) (?:men )?(?:l |t |l)?(?:twalit|toilette?s?|7?[ea]?mmam) /g;
// Un vêtement qu'on range n'est pas un vêtement qu'on met.
const RANGER = / (?:dans|sur|au|a) (?:le |la |l |les |mon |ma |mes )?(?:sac|panier|machine|lavage|armoire|placard|tiroir|valise|cintre|cartable|linge|chaise|sale|feuille|poupee) | (?:ف|فال|ل|لل)(?:صاك|ماريو|ماكينة|شكارة|سلة|بلاكار) /;
const LATIN = [
  / (?:d(?:ou|u)ches?|douchette|doucher|bains?|baign[a-z]*|toilettes?|toilets?|trone|cabinets?|wc|pipi|popo|caca|kaka|pisser|uriner|pampers|couches?|langes?|slips?|culottes?|calecons?|boxers?|sous vetements?|pyjamas?|peignoirs?|massages?|corps|hammam|shampooing|shampoing|habille[rsz]?|des?h?abill[a-z]*|rhabill[a-z]*|nue?s?|fesses|zizi|deodorant|suppositoire|gommage|bassine) /,
  / (?:sur le|au) pot | (?:me|te|se) chang(?:er?|es|ent) |^ changer $| change toi | (?:au|aux) petits? coins? $| serviettes? (?:hygieniques?|periodiques?) | changer (?:la |ma |de )?protection | grenouillere | (?:enlever?|mettre|retirer?) (?:le |mon |tout le )(?:haut|bas) $| enlever? tout $| commission | (?:le|mon|son) derriere $| mettre (?:de la |la |ma |de l )?(?:creme|pommade|huile)(?: partout)? $| (?:dans|autour de) (?:la|ma|sa|une) serviette | sous (?:les|mes|ses) bras | savon noir | entrer dans l eau | fai(?:re|s|t) (?:mes |tes |ses )?besoins | parties intimes /,
  // La darija en lettres latines
  / (?:l|(?:ka)?[nty])?d+[aeo]?u?w*e?ch(?:ou?|i|e)? | (?:l |l)?[7h][ae]?m+am | l?t?[ow]+alit+ | twalet | l?bit l ?ma | (?:l |l|li)kou?che? | l?koucha | la?couche | l?toilett?e?s? | lwc | l ?pot | l? ?kabina | l cabina | l?boxer | l?calss?on | k?n[9q]di [7h]ajti | n?kh?ra | bibi $| (?:ka)?nbe?dd?e?l 3liya | n7ey+ed ko?u?l ?chi | 7waye?j (?:dyal |d )?n3a?s+ | s+abo?u?n l?beldi | l? ?bano | jismi | l?[7h]mi | libampers | l?[bp][iy](?:d?j|y)am[a-z]* | l?b+anyo[a-z]* | ch[ao]mp[wo]u?an | champouing | 3e?r[ei]?yan[ae]? /,
  /^ nbeddel $|^ (?:ka)?nt?le?be?ss? $| (?:ka)?nt?[7h]em+e?m | (?:ka)?nt?e?bo(?:ul|ol|wel) | (?:ka)?nt?3er+[aei] | (?:n|kan)dir (?:bibi|pipi) | (?:ka)?ntg?h?esse?l /,
];
const ARABE = [
  / (?:لل|[وفبلك]?(?:ال)?)(?:دوش|حماما?|طواليط|طواليت|طوالت|تواليط|تواليت|مرحاض|[بپ]ي[بپ]ي|كاكا|ليكوش|كوش|بانيو|قصرية|نونية|حفاض|حفاضة|حفاظ|حفاظة|ليبامبرز|بامبرز|سليپ|سليب|كيلوط|كيلوت|[بپ]يجام(?:ا|ة|ه|ات|تي|تو|ته|تها|تنا)|منام(?:ة|تي|ته|تها)|شامبوان|شامبو|استحمام|اغتسال|كابينة|كابيني|كابينيه|ميضة|خلاء|كنيف|بانو|استنجاء|بوكسور|كالسون|تحتاني|تحتانيين|ماصاج|تدليك|تحميلة|قويلبة|تغوط|ختانة|تبول|تبرز|عريان|عريانة|عاري|عارية|عار) /,
  / (?:[لفب]?بيت (?:الما|الماء|الراحة)|دورة المياه|مزيل العرق|صابون بلدي|بلا حوايج|بدون ملابس|ملابس داخلية|(?:ملابسي|الملابس|الحوايج|حوايجي) الداخلية|(?:حوايج|ملابس|لباس) (?:النعاس|النوم|العوم|السباحة)|جسم|جسمي|الجسم|جسدي|الجسد|[لف]?لحمي|حاجتي|نخرا|غسل الجنابة|البول|قضاء الحاجة|(?:فال|ال)بو|نطير الما|نطير الماء|نبدل عليا|(?:نحيد|كنحيد) كو?لشي|(?:نحك ب|ندير )الكيس|الصابون البلدي) |^ نبدل $|^ و?ك?[انتي]?(?:لبس|تلبس)[وي]? (?:بوحد[يوها]+ |راسي )?$| و?ك?[انتي]?دوش[وي]? | و?[انيت]?ا?ستحم | و?ك?[انتي](?:تحمم|غتسل|بول|تبول|تغوط|ستنجى|ستنجي)[وي]? | و?ك?[انتي]?ت?عر(?:ا|ى|ي|او) | و?[انت]?قضي حاجت[يوها]+ | و?ك?[اتيب]?(?:لبس|نشف|غسل|دوش|بدل|حمم)(?:ني| ليا?) | (?:mama|baba|maman|papa) k?a?t?y?a?(?:le?b+e?s|be?d+e?l|ghe?s+e?l|nechef|7em+e?m)(?:ni| lia| liya) /,
];
// Mettre, enlever, changer un vêtement qui laisse l'enfant déshabillé.
const HABITS = [
  / (?:enlever?|retirer?|oter|(?:re)?mettre|mets|met|enfiler?|changer?|baisser?|remonter?) (?:(?:de )?jean |(?:.* )?(?:mon|ton|son|le|un) jean |(?:.* )?(?:habits?|vetements?|pantalon|short|tee ?shirt|ti?c?s?hi?rt|t ?shirt|chemise|robe|jupe|pull|body|maillot(?! de foot)|collants?|legging|boxer|polo|chemisier|debardeur|tricot|fringues|survetement|jogging|djellaba|gandoura|soutien gorge|brassiere) )/,
  / (?:ka)?n?e?t?(?:[7h][aei]{0,2}y+e?d|[7h][ae]?b+[ae]?t|[7h]ewwed|ze?w+el|9el+e?3|te?ll?e?3|le?be?ss?|be?dd?e?l)(?:ou?)? (?:.* )?(?:l?[7h]a?wa?ye?j[a-z]*|s?se?rwal[a-z]*|l?k[ei]?ss?w[ae][a-z]*|dj?ellaba|jell?aba|trikou?|tricot|ti?s?c?ho?u?i?rt|t shirt|l?[9q]ami[sj]a?|pantalon|robe|short|chort|chemise|saya|survet|l?ma(?:illot|yo)|debardeur|soutien|boxer) /,
  / و?ك?[انتي]?(?:حيد|هبط|طيح|هود|طلع|لبس|بدل|خلع|نزع|نزل|رفع|رتدي|ارتداء|غير|تغيير|تبديل|خلع|نزع)[وي]? (?:.* )?(?:ال)?(?:حوايج|ملابس|ثياب|سروال|بنطال|بنطلون|شورط|شورت|قميص|قميجة|تيشورت|تريكو|كسوة|كسوت|جلابة|جلابية|قندورة|ڭندورة|فستان|فسطان|سورفيط|سورفيت|مايو|روب|صاية|تنورة|صدرية|سليب|سوتيان|ديباردور)(?:ي|و|نا|ها|ه|ك)? /,
];

// ---------- La toilette : laver, sécher, rincer, savonner… ----------
// Le corps est nommé (le dos, le ventre, sous les bras) : un dessin, même si une main est nommée à côté. Rien n'est nommé : tout le corps, donc un dessin.
// La main, le visage, la bouche ou les pieds sont nommés, avant ou après : une vraie photo est possible. Un objet (« la table ») : aussi.
const GESTE = /^(?:(?:lav|savonn|sech|rinc|rins|frott|mouill|mass)(?:er?|es|ent|ons|ez)|essu(?:yer|ies?|ient|yez)|(?:sech|rinc|essuy|lav)age)$/;
const GESTE_DARIJA = /^(?:(?:k[ae]|ta)?[nty]{0,2}(?:gh[ae]?ss?[ae]?l|che?l+[ea]?l|s+[ea]?b+[ea]n|f[ea]?z+[ea]?[gk9])|(?:k[ae]|ta)?[nty]{0,2}n[ea]?(?:ch|sh)+[ea]?f+|n[7h][eo]?k+|n?dhen)(?:ou?|ni)?$/;
const GESTE_ARABE = /^و?ك?[انتيت]{0,2}(?:غسل|نشف|جفف|شلل|شطف|صبن|صابن|صوبن|فزك|فزڭ|حك|فرك|دهن|دلك)(?:و|ي|ني|نا|ها|ه|وه|هم)?$|^و?(?:ال)?(?:تجفيف|تنشيف|تغسيل)$/;
// Ces verbes servent aussi pour le linge : seuls, ils ne disent pas qu'on lave l'enfant.
const LINGE = /^(?:k[ae])?n?s+[ea]?b+[ea]n|^و?ك?ن?(?:صبن|صابن|صوبن)/;
const DE_SOI = /^(?:me|te|se|m|t|s)$/; // « me sécher », « s'essuyer »
const DE_SOI_DARIJA = /^(?:(?:k[ae]|ta)?nt(?:n?[ea]?ch|che?l|s+[ea]?b|gh[ae]?s|f[ea]?z)|و?ك?نت(?:غسل|نشف|شلل|صبن|فزك))/;
const CORPS = /^(?:corps|ventre|dos|cou|nuque|jambes?|cuisses?|tete|cheveux|aisselles?|epaules?|poitrine|torse|hanches?|intimes?|partout|(?:l )?(?:dahr|dhar|kerch|krch|l7am|la?[7h]m|lahm|3on9|3n9|s[ae]?d[ae]?r|ktaf|ras|rass|cha3r|chaar|jism|jesm|dat|lour)(?:i|ou?|na|ha|ek)?|[7h]mi)$/;
const CORPS_ARABE = /^(?:[وبلف]{0,2})(?:ال)?(?:ظهر|كرش|بطن|لحم|عنق|رقب[ةت]|صدر|كتاف|كتف|فخاض|فخذ|باط|ابط|راس|شعر|جسم|جسد|ذات|بدن|ساق|نفس|لور|مؤخر[ةت]|موخر[ةت]|باطي)(?:ي|و|ها|ه|نا|ك|ين|ا)?$/;
const MEMBRE = /^(?:mains?|doigts?|ongles?|dents?|visage|figure|menton|oreilles?|nez|bouche|levres?|langue|yeux|joues?|front|pieds?|bras|coudes?|genoux?|larmes?|lunettes|moustache|repas|manger|gouter|mouchoir|(?:i?d+i?y+a|ye?d+i?y*a?|ye?d+[ei]|ye?d+in|i?d+i(?:na)?|we?j[eh]*i|fo?m+i|snani?|nifi|wedni(?:ya)?|re?jl(?:i|iya|in)|sba3i|3[iay]*niya?))$/;
const MEMBRE_ARABE = /^(?:[وبلف]{0,2})(?:ال)?(?:[اي]?يد(?:ي|يا|ين|ينا|يه|يها)?|وجه(?:ي|و|ها|نا|ه)?|فم(?:ي|و|ها|نا)?|ا?سنان(?:ي|و|ها|نا)?|نيف(?:ي|و|ها)?|انف(?:ي|ه|ها)?|ودن(?:ي|يا|ين|ينا)?|رجل(?:ي|يا|ين|ينا)?|قدم(?:ي|ين)?|صباع(?:ي|و|ها)?|اصابع(?:ي)?|عين(?:ي|يا|ين)?|ضفار(?:ي)?|دموع(?:ي)?|ماكلة|اكل)$/;
// Après un verbe seul (« Rincer », « ننشف »), ces mots ne disent pas ce qu'on lave. Tout autre mot est un objet : « la table », « الماعن ».
const VIDES = /^(?:bien|tres|tout|toute|doucement|vite|seule?|encore|d?apres|avec|sans|a|au|aux|de|du|la|le|l|les|ma|mon|mes|une?|et|ou|grande?|petite?|propre|serviette|gant|eau|tiede|chaude|froide|savon|mousse|maman|papa|moi|toi|je|il|elle|on|sous|w|o|b|bl|f|m3a|men|be?3d|mzya?ne?|mezyan|mli7|ghir|ga3|dyali|kamel|bo7di|bou7di|chwi?ya|be?chwi?ya|l?fo?u?ta|ma|lma|s?s?abo?u?n|mama|baba)$/;
const VIDES_ARABE = /^(?:مزيان|مزيانة|بزاف|كامل|كاملين|كاملة|كلشي|كلي|ديالي|كبيرة|الكبيرة|سخون|دافي|جيدا|بشوية|دابا|عاد|بوحدي|وحدي|انا|مع|من|بعد|ماما|بابا|و?(?:ب|ف|ل)?(?:ال)?(?:فوطة|فوطتي|منشفة|منشفتي|ما|ماء|صابون|رغوة|ليفة))$/;
const SUITE = /^(?:puis|ensuite|avant|ثم|عاد)$/;
const ET = /^(?:et|w|ou|o)$/;
const VERBE_DARIJA = /^(?:k[ae])?n[a-z0-9]{3,}$/;
const est = (mot, ...listes) => listes.some((re) => re.test(mot));
// Les morceaux de la phrase : « Se laver les mains | et se sécher », « نغسل وجهي | وننشف ».
function morceaux(mots) {
  const tout = [[]];
  mots.forEach((mot, i) => {
    const suivant = mots[i + 1] || '';
    const neuf = SUITE.test(mot) || (ET.test(mot) && (DE_SOI.test(suivant) || suivant === 'je' || GESTE.test(suivant) || (VERBE_DARIJA.test(suivant) && !est(suivant, MEMBRE, CORPS))))
      || (/^و[كنت]/.test(mot) && mot.length > 4 && !est(mot, MEMBRE_ARABE, CORPS_ARABE));
    if (neuf) tout.push([]);
    tout.at(-1).push(mot);
  });
  return tout;
}
function toilette(texte) {
  const suite = morceaux(texte.trim().split(' ').filter(Boolean)).map((mots) => {
    const ou = mots.findIndex((m) => est(m, GESTE, GESTE_DARIJA, GESTE_ARABE));
    const geste = ou >= 0; const autres = mots.filter((_, i) => i !== ou);
    return {
      geste, corps: autres.some((m) => est(m, CORPS, CORPS_ARABE)), membre: autres.some((m) => est(m, MEMBRE, MEMBRE_ARABE)),
      desoi: geste && (DE_SOI.test(mots[ou - 1] || '') || /^(?:toi|moi)$/.test(mots[ou + 1] || '') || DE_SOI_DARIJA.test(mots[ou])),
      vide: geste && !LINGE.test(mots[ou]) && autres.every((m) => est(m, VIDES, VIDES_ARABE, SUITE, DE_SOI)),
    };
  });
  return suite.some((x, i) => {
    if (!x.geste) return false;
    if (x.corps) return true;
    if (x.membre || (!x.desoi && !x.vide) || suite.slice(0, i).some((y) => y.membre)) return false;
    for (let k = i + 1; k < suite.length && suite[k].geste; k += 1) { if (suite[k].corps) return true; if (suite[k].membre) return false; } // « rincer et sécher mes mains »
    return true;
  });
}
// Chaque mot entre deux espaces, sans accent ni voyelle : pas besoin de « regarder derrière », qu'un vieil iPhone ne lit pas.
const enMots = (texte) => ` ${String(texte).slice(0, 400).normalize('NFD').replace(/[\u0300-\u036F\u064B-\u065F\u0670\u0640]/g, '').toLowerCase().replace(/[^a-z0-9\u0621-\u06D3]+/g, ' ').trim()} `;
const dit = (texte) => {
  let mots = enMots(texte).replace(/ dos (?:de (?:la|ma|sa)|des|de mes) mains? /g, ' mains ').replace(SANS_COMPTER, ' ');
  if (mots.split(' ').some((m) => est(m, MEMBRE, MEMBRE_ARABE))) mots = mots.replace(APRES, ' ');
  return IMAGES.test(texte) || [...LATIN, ...ARABE].some((re) => re.test(mots)) || (!RANGER.test(mots) && HABITS.some((re) => re.test(mots))) || toilette(mots);
};

// indices : tout ce qu'on sait de l'étape (texte français, darija, arabe, émoji). Ils servent seulement à « Ma journée ».
export function sansVraiePhoto(cle, ...indices) {
  const key = String(cle || '');
  if (ETAPE.test(key)) return indices.some((x) => x && !DENTS_DU_SOIR.includes(x) && dit(x));
  return CLES.has(key) || VERBES.test(key) || CARTES.test(key) || SANS_MOT.test(key) || (SOINS.test(key) && key !== SAUF);
}
