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
const AU_LIT = / (?:me|te|se) couche | couche toi /g; // « Je me couche » n'est pas une couche
// Un geste de toilette (se sécher, se rincer…) : tout le corps, sauf si la main, le visage, la bouche ou les pieds sont nommés dans les quatre mots qui suivent.
const MEMBRE = '(?:[^ ]+ ){0,3}(?:l )?(?:mains?|doigts?|dents?|visage|figure|menton|oreilles?|nez|bouche|levres?|yeux|joues?|front|pieds?|bras) ';
const MEMBRE_DARIJA = '(?:[^ ]+ ){0,3}(?:l )?(?:i?d+i?y+a|ye?d+i?y*a?|ye?d+[ei]|i?d+i(?:na)?|we?j[eh]*i|fo?m+i|snani?|nifi|wedni(?:ya)?|rejliya?|sba3i) ';
const MEMBRE_ARABE = '(?:[^ ]+ ){0,3}و?(?:ال)?(?:[اي]?يد(?:ي|يا|ين|ينا|يه|يها)?|وجه(?:ي|و|ها|نا)?|فم(?:ي|و|ها|نا)?|ا?سنان(?:ي|و|ها|نا)?|نيف(?:ي|و|ها)?|انف(?:ي|ه|ها)?|ودن(?:ي|يا|ين|ينا)?|رجل(?:ي|يا|ين|ينا)?|صباع(?:ي|و|ها)?|عين(?:ي|يا|ين)?) ';
const CORPS_ARABE = '(?:مزيان|كامل|كاملين|جيدا|راسي?|راسو|شعر(?:ي|و|ها|نا)?|لحم(?:ي|و|ها|نا)?|ذات(?:ي|و)?|نفس(?:ي|ه|ها)?|ظهر(?:ي|و|ها)?|كرش(?:ي|و|ها)?|ب(?:ال)?(?:فوطة|منشفة|ما|ماء)|ال(?:صابون|رغوة)) ';
const LATIN = [
  / (?:douches?|doucher|bains?|baignoire|baigner|toilettes?|toilets?|wc|pipi|caca|uriner|pampers|couches?|slips?|culottes?|pyjamas?|hammam|shampooing|shampoing|habiller?|deshabill[a-z]*|rhabill[a-z]*|nue?s?|fesses|zizi|corps) /,
  / (?:sur le|au) pot | (?:me|te|se) changer |^ changer $| change toi | popo | (?:au|aux) petits? coins? $| deodorant | serviettes? hygieniques? | dans (?:la|ma|sa) serviette | fai(?:re|s|t) (?:mes |tes |ses )?besoins | (?:laver|rincer|secher|mouiller) (?:les |mes |ses )?cheveux /,
  / (?:enlever?|retirer?|oter|(?:re)?mettre|mets|met|enfiler?|changer?|baisser?|remonter?) (?:(?:de )?jean |(?:.* )?(?:mon|ton|son|le|un) jean |(?:.* )?(?:habits?|vetements?|pantalon|culotte|short|tee ?shirt|t shirt|chemise|robe|jupe|pull|body|maillot|collants?|legging|peignoir|salopette|combinaison|survetement|jogging|djellaba|gandoura|tenue|uniforme|soutien gorge|brassiere) )| peignoir /,
  new RegExp(` (?:(?:me|te|se) (?:lav|savonn|sech|rinc|frott|mouill)(?:er?|es|ent)|[mts] essu(?:yer|ies?|ient)|(?:lave|savonne|seche|rince|frotte|mouille|essuie) toi) (?!${MEMBRE})`),
  /^ (?:bien )?(?:secher|rincer|savonner)(?: bien| partout)? $| rincer (?:toute )?(?:la mousse|le savon) /,
  // La darija en lettres latines
  / (?:l|(?:ka)?[nty])?d+(?:ou|o|u)?w*e?ch(?:ou?|i)? | (?:l |l)?[7h][ae]?m+am | l?t?[ow]+alit | twalet | l?bit l ?ma | (?:l |l|li)kouch | l?koucha | ltoilett?e? | libampers | l?[bp]i(?:d?j|y)am[a-z]* | l?b+anyo[a-z]* | champouing | 3e?r[ei]?yan[ae]? | jismi |^ nbeddel $|^ (?:ka)?nt?le?be?ss? $| (?:ka)?nt?[7h]em+e?m /,
  / (?:ka)?n?(?:[7h][ei]?y+e?d|hb[ae]?t|te?lle?3|le?be?ss?|be?dd?e?l)(?:ou?)? (?:.* )?(?:l?[7h]a?waye?j[a-z]*|s?se?rwal[a-z]*|l?k[ei]?ss?wa[a-z]*|dj?ellaba|jell?aba) /,
  / (?:ka)?n?ghe?ss?e?l(?:ou?)? (?:cha3r|ras|jism|la?7m)[a-z]* /,
  // « Nnechef » (je m'essuie), « nchellel » (je rince), « nsebben » (je savonne), « nfezzeg » (je mouille)
  new RegExp(` (?:ka)?n{0,2}t?(?:n?[ea]?ch+[ea]?f|che?ll?e?l|s+[ea]b+[ea]n|f[ea]z+[ea]?[gk9])(?:ou?)? (?!${MEMBRE_DARIJA})(?:$|(?:mzya?n|mezyan|kamel|ras+i?|jism[a-z]*|l?[7h]mi|cha3r[a-z]*|(?:b |bl|b l )(?:l)?(?:fouta|ma)|s+ ?sabo?u?n) )`),
];
const ARABE = [
  / (?:لل|[وفبلك]?(?:ال)?)(?:دوش|حمام|طواليط|طواليت|تواليط|تواليت|مرحاض|بيبي|پيپي|كاكا|ليكوش|كوش|بانيو|قصرية|نونية|حفاض|حفاضة|حفاظة|ليبامبرز|بامبرز|سليپ|سليب|كيلوط|كيلوت|[بپ]يجام(?:ا|ة|ه|ات|تي|تو|ته|تها|تنا)|منامة|شامبوان|شامبو|استحمام|اغتسال|تبول|تبرز|عريان|عريانة|عاري|عارية|عار|جسم|جسمي|جسدي) /,
  / (?:[لفب]?بيت (?:الما|الماء|الراحة)|دورة المياه|مزيل العرق|بلا حوايج|بدون ملابس|ملابس داخلية|الملابس الداخلية) |^ نبدل $|^ و?ك?[انتي]?لبس[وي]? (?:بوحد[يوهاا]+ |راسي )?$| و?ك?[نتي]?دوش[وي]? | و?[انيت]?ا?ستحم | و?ك?[انتي](?:تحمم|غتسل|بول)[وي]? /,
  / و?ك?[انتي]?(?:حيد|هبط|طلع|لبس|بدل|خلع|نزع|رتدي|ارتداء|غير|تغيير)[وي]? (?:.* )?(?:ال)?(?:حوايج|ملابس|ثياب|سروال|قميص|قميجة|تيشورت|تريكو|كسوة|كسوت|جلابة|جلابية|قندورة|ڭندورة|فستان|سورفيط|مايو)(?:ي|و|نا|ها|ه|ك)? /,
  / و?ك?[انتي]?غسل[وي]? (?:.* )?(?:ال)?(?:شعر|راس|لحم|ذات|جسم)(?:ي|و|نا|ها|ه|ك)? /,
  // « ننشف », « نشلل », « نصبن », « نفزك » et l'arabe de l'école : tout le corps quand rien ne suit, ou le corps, les cheveux, la serviette, l'eau
  new RegExp(` و?ك?[انتي]?ت?(?:نشف|جفف|شلل|شطف|صبن|صابن|صوبن|فزك|فزڭ)[وي]? (?!${MEMBRE_ARABE})(?:$|${CORPS_ARABE})`),
  new RegExp(` (?:ال)?(?:تجفيف|تنشيف|شطف) (?!${MEMBRE_ARABE})(?:$|${CORPS_ARABE})`),
];
// Chaque mot entre deux espaces, sans accent ni voyelle : pas besoin de « regarder derrière », qu'un vieil iPhone ne lit pas.
const enMots = (texte) => ` ${String(texte).normalize('NFD').replace(/[\u0300-\u036F\u064B-\u065F\u0670\u0640]/g, '').toLowerCase().replace(/[^a-z0-9\u0621-\u06D3]+/g, ' ').trim()} `;
const dit = (texte) => {
  const mots = enMots(texte).replace(AU_LIT, ' ');
  return IMAGES.test(texte) || LATIN.some((re) => re.test(mots)) || ARABE.some((re) => re.test(mots));
};

// indices : tout ce qu'on sait de l'étape (texte français, darija, arabe, émoji). Ils servent seulement à « Ma journée ».
export function sansVraiePhoto(cle, ...indices) {
  const key = String(cle || '');
  if (ETAPE.test(key)) return indices.some((x) => x && !DENTS_DU_SOIR.includes(x) && dit(x));
  return CLES.has(key) || VERBES.test(key) || CARTES.test(key) || SANS_MOT.test(key) || (SOINS.test(key) && key !== SAUF);
}
