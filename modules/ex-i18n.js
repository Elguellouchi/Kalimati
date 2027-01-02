// ex-i18n.js — Traduction des consignes d'exercices (Lot R, L R-13).
// Lot S (L S-11 et L S-13) : consignes et bravos traduits, variantes par étape.
// Les consignes restent en français si aucune traduction n'est encore relue : jamais de texte vide.
// L S-13 : les clés sans traduction sont notées une seule fois dans le journal local, sans donnée personnelle
// (la tournure ou un code court, jamais la phrase : A17-01).
// Dépendances : section-i18n.js, languages.js, error-log.js, word-lang.js, arabe-repli.js, consignes-darija.js, phrases-darija.js,
//   texte-dit.js, ecran-arabe.js, texte-arabe.js.
// API exportée : exTx, exInstruction, exPraise, EX_TABLES (lu par filet-arabe.js) ;
//   missingExTranslations et clearMissingExTranslations ne servent qu'aux essais (tools/).
import { tx, hasTxTranslation, langueEcran } from './section-i18n.js';
import { getDarijaScript } from './languages.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { displayWord, darijaOf } from './word-lang.js';
import { enArabeDe } from './darija-des-jeux.js';
import { hasLatinWords, arabicFallback, arabicPart } from './arabe-repli.js';
import { partieDarija } from './consignes-darija.js';
import { bout, noter, enLettresArabes } from './texte-dit.js';
import { phraseDarija } from './phrases-darija.js';
import { arabicText } from './ecran-arabe.js';
import { loadArabicTexts } from './texte-arabe.js';
const nounMsa = (word) => { const found = arabicText(word, 'ar'); return hasLatinWords(found) ? null : found; };

// Dictionnaire court : consignes très fréquentes des jeux (FR → darija latine, darija arabe, arabe).
// Les textes darija et arabe sont à faire relire par un locuteur natif (question au rapport).
const DICT = {
  'Trouve le même :': { dr: 'Nel9aw li kif kif :', dra: 'نلقاو لي كيف كيف :', ar: 'نبحث عن نفس الشيء:' },
  'Trouve le même': { dr: 'Nel9aw li kif kif', dra: 'نلقاو لي كيف كيف', ar: 'نبحث عن نفس الشيء' },
  'Qu’est-ce qui vient après ?': { dr: 'Chno kayji men ba3d ?', dra: 'شنو كيجي من بعد؟', ar: 'ما الذي يأتي بعد؟' },
  'Trouve l’intrus': { dr: 'Nel9aw li mkhalef', dra: 'نلقاو لي مخالف', ar: 'نبحث عن المختلف' },
  'Remets dans l’ordre : avant, pendant, après': { dr: 'Nrej3ouhom f tertib : 9bel, f lwest, men b3d', dra: 'نرجعوهم ف الترتيب: قبل، فالوسط، من بعد', ar: 'نرتبها: قبل، أثناء، بعد' },
  'Qu’est-ce qui manque ?': { dr: 'Chno n9ess ?', dra: 'شنو نقص؟', ar: 'ما الناقص؟' },
  'Regarde, puis fais pareil': { dr: 'Nchoufou, w ndirou kif kif', dra: 'نشوفو، ونديرو كيف كيف', ar: 'ننظر ثم نفعل مثله' },
  'Qu’est-ce qui se passe ?': { dr: 'Chno kaywe9e3 ?', dra: 'شنو كيوقع؟', ar: 'ماذا يحدث؟' },
  'Montre-moi': { dr: 'Wri li', dra: 'وري لي', ar: 'نشير' },
  'Montre': { dr: 'Wri', dra: 'وري', ar: 'نشير' },
  'Bravo': { dr: 'Bravo', dra: 'برافو', ar: 'أحسنت' },
  'Bravo !': { dr: 'Bravo !', dra: 'برافو!', ar: 'أحسنت!' },
  'On réessaie ensemble.': { dr: 'N3awdo m3a b3adna.', dra: 'نعاودو مع بعضنا.', ar: 'لنجرب معاً مرة أخرى.' },
  'Dans le bon ordre !': { dr: 'F tertib lme9ada !', dra: 'بالترتيب المقاد!', ar: 'بالترتيب الصحيح!' },
  // L S-11 (Lot S-bis) : mot neutre fixe « ttfel » / « الطفل », sans prénom, pour garder l'accord des verbes.
  'Ne posez pas de question : attendez que l’enfant nomme l’image.': { dr: 'Ma tsewwlouch : tsennaw ttfel isemmi tsawra.', dra: 'ما تسولوش: تسناو الطفل يسمي التصويرة.', ar: 'لا تسألوا: انتظروا أن يسمي الطفل الصورة.' },
  'Toutes les images sont passées !': { dr: 'Kamlhom t-tsawer dazou !', dra: 'كاملهم التصاور دازو!', ar: 'كل الصور مرت!' },
  'Nouvelles images': { dr: 'Tsawer jdad', dra: 'تصاور جداد', ar: 'صور جديدة' },
  '🔀 Nouvelles images': { dr: '🔀 Tsawer jdad', dra: '🔀 تصاور جداد', ar: '🔀 صور جديدة' },
  'Autre exemple': { dr: 'Mital akhor', dra: 'مثال آخر', ar: 'مثال آخر' },
  'Essai suivant': { dr: 'Lmo7awala ljaya', dra: 'المحاولة الجاية', ar: 'المحاولة التالية' },
  'Retrouve l’image': { dr: 'Nel9aw tsawra', dra: 'نلقاو التصويرة', ar: 'نبحث عن الصورة' },
  'Retrouve les images': { dr: 'Nel9aw tsawer', dra: 'نلقاو التصاور', ar: 'نبحث عن الصور' },
  'Regarde bien…': { dr: 'Nchoufou mzyan…', dra: 'نشوفو مزيان…', ar: 'ننظر جيداً…' },
  'Puzzle terminé !': { dr: 'Puzzle kmel !', dra: 'البازل كمل!', ar: 'اكتمل اللغز!' },
  'Tout est rangé !': { dr: 'Kolchi trettab !', dra: 'كلشي ترتب!', ar: 'كل شيء مرتب!' },
  'Bravo, tout est rangé !': { dr: 'Bravo, kolchi trettab !', dra: 'برافو، كلشي ترتب!', ar: 'أحسنت، كل شيء مرتب!' },
  'Réponse attendue (pour l’adulte)': { dr: 'Jawab lmontader (l kbir)', dra: 'الجواب المنتظر (للكبير)', ar: 'الإجابة المتوقعة (للبالغ)' },
  'Fais pareil avec tes vrais cubes sur la table.': { dr: 'Ndirou kif kif bel-koubat l7a9i9yin fo9 tabla.', dra: 'نديرو كيف كيف بالكوبات الحقيقيين فوق الطابلة.', ar: 'نفعل مثله بالمكعبات الحقيقية على الطاولة.' },
  'Range chaque image dans la bonne boîte.': { dr: 'N7ettou kol tsawra f sandou9 lme9ada.', dra: 'نحطو كل تصويرة ف الصندوق المقاد.', ar: 'نضع كل صورة في الصندوق الصحيح.' },
  'Qu’est-ce qui va avec ?': { dr: 'Chno kaymchi m3a ?', dra: 'شنو كيمشي مع؟', ar: 'ما الذي يتوافق معها؟' },
  'Il en reste combien ?': { dr: 'Ch7al b9a ?', dra: 'شحال بقى؟', ar: 'كم بقي؟' },
  'Combien en tout ?': { dr: 'Ch7al b koll ?', dra: 'شحال بالكل؟', ar: 'كم في المجموع؟' },
  'Combien ?': { dr: 'Ch7al ?', dra: 'شحال؟', ar: 'كم؟' },
  'Montre-moi ce qui ne se mange pas': { dr: 'Wri li ma kayttekelsch', dra: 'وري لي ما كيتاكلش', ar: 'نشير إلى ما لا يؤكل' },
  '🔀 Autre exemple': { dr: '🔀 Mital akhor', dra: '🔀 مثال آخر', ar: '🔀 مثال آخر' },
  // L S-13 : consignes fixes des générateurs ex-next.js et ex-online.js.
  'Du plus petit au plus grand': { dr: 'Men sghir l kbir', dra: 'من صغير لكبير', ar: 'من الأصغر إلى الأكبر' },
  'À qui est cette ombre ?': { dr: 'Lmen had ddel ?', dra: 'لمن هاد الضل؟', ar: 'لمن هذا الظل؟' },
  'Regarde ce que je fais avec les objets': { dr: 'Nchoufou chno kandir b l7wayej', dra: 'نشوفو شنو كندير بالحوايج', ar: 'ننظر: هكذا نفعل بالأشياء' },
  'Comment on appelle tout ça ?': { dr: 'Chno smiyat hadchi kaml ?', dra: 'شنو سميات هادشي كامل؟', ar: 'ماذا نسمي كل هذا؟' },
  'Memory : chacun son tour !': { dr: 'Memory : kol wa7ed b dor !', dra: 'ميموري: كل واحد بدور!', ar: 'لعبة الذاكرة: كل واحد بدوره!' },
  'Trouve le même en dessin': { dr: 'Nel9aw li kif kif f rrasm', dra: 'نلقاو لي كيف كيف فالرسم', ar: 'نبحث عن نفس الشيء في الرسم' },
  'Quelle image va avec ce mot ?': { dr: 'Chno tsawra li katmchi m3a had lkelma ?', dra: 'شنو التصويرة لي كتمشي مع هاد الكلمة؟', ar: 'أي صورة تناسب هذه الكلمة؟' },
  'Lis la phrase et montre l’image': { dr: 'N9raw ljomla w nwerriw tsawra', dra: 'نقراو الجملة ونوريو التصويرة', ar: 'نقرأ الجملة ونشير إلى الصورة' },
  'Compte en touchant chaque objet': { dr: 'N7esbou w nkebsou 3la kol 7aja', dra: 'نحسبو ونكبسو على كل حاجة', ar: 'نعدّ ونلمس كل شيء' },
  'Montre le groupe qui en a autant': { dr: 'Wri li 3ndo b7al hada', dra: 'وري لي عنده بحال هادا', ar: 'نشير إلى المجموعة التي لها نفس العدد' },
  'Quel nombre manque ?': { dr: 'Chno r-r9em n-na9ess ?', dra: 'شنو الرقم الناقص؟', ar: 'ما الرقم الناقص؟' },
  // 11.07 (réponses 2 et 5) : consignes nouvellement dites. En darija, les mots des cartes (طبلة، طبسيل، كاس، معيلقة، فرشيطة) et la forme
  // « nous » pour tous. À relire par Aziz avant l'enregistrement.
  'On met la table : assiette, verre, cuillère, fourchette': { dr: 'Nwejdo tabla: tbsil, kass, m3il9a, frchiTa', dra: 'نوجدو الطبلة: طبسيل، كاس، معيلقة، فرشيطة', ar: 'نجهز المائدة: صحن، كأس، ملعقة، شوكة' },
  'Assiette, verre, cuillère, fourchette': { dr: 'Tbsil, kass, m3il9a, frchiTa', dra: 'طبسيل، كاس، معيلقة، فرشيطة', ar: 'صحن، كأس، ملعقة، شوكة' },
  'On se trompe, ce n’est pas grave. On recommence !': { dr: 'Ghletna, la bas. N3awdo !', dra: 'غلطنا، لا بأس. نعاودو!', ar: 'أخطأنا، لا بأس. نعيد من جديد!' },
  'Ce n’est pas grave.': { dr: 'La bas.', dra: 'لا بأس.', ar: 'لا بأس.' },
  'On soigne la poupée': { dr: 'Ndawiw l-mounika', dra: 'نداويو المونيكة', ar: 'نعالج الدمية' }, // n° 704 : K.2, « Le docteur »
  'Suis le trait avec ton doigt.': { dr: 'Ntab3o lkhett b sbe3.', dra: 'نتبعو الخط بالصبع.', ar: 'نتبع الخط بالإصبع.' },
  'Fais pareil': { dr: 'Ndirou kif kif', dra: 'نديرو كيف كيف', ar: 'نفعل مثله' },
  'Cherche la même image': { dr: 'N9elbou 3la nafs tsawra', dra: 'نقلبو على نفس التصويرة', ar: 'نبحث عن الصورة نفسها' },
  'Bravo, tout est trouvé !': { dr: 'Bravo, kolchi tel9a !', dra: 'برافو، كلشي تلقى!', ar: 'أحسنت، كل شيء وُجد!' },
  'La table est mise !': { dr: 'Tabla wjdat !', dra: 'الطابلة وجدت!', ar: 'الطاولة جاهزة!' },
  // Questions de compréhension (ex-next.js, jeu H.2) : le libellé des choix reste celui du vocabulaire.
  'Où on dort ?': { dr: 'Fin kanemchiw n3esso ?', dra: 'فين كانمشيو نعسو؟', ar: 'أين ننام؟' },
  'Où on se lave ?': { dr: 'Fin kanghasslo ?', dra: 'فين كانغسلو؟', ar: 'أين نغتسل؟' },
  'Où on fait les courses ?': { dr: 'Fin kandiro chra ?', dra: 'فين كنديرو الشراء؟', ar: 'أين نتسوق؟' },
  'Où vivent les poissons ?': { dr: 'Fin kay3icho l7out ?', dra: 'فين كيعيشو الحوت؟', ar: 'أين تعيش الأسماك؟' },
  'Où on met les habits ?': { dr: 'Fin kan7etto l7wayej ?', dra: 'فين كنحطو الحوايج؟', ar: 'أين نضع الملابس؟' },
  'Qui conduit le bus ?': { dr: 'Chkoun kayso9 ttobis ?', dra: 'شكون كيسوق الطوبيس؟', ar: 'من يقود الحافلة؟' },
  'Qui s’occupe des malades ?': { dr: 'Chkoun kay3ellej lmrda ?', dra: 'شكون كيعالج المرضى؟', ar: 'من يعتني بالمرضى؟' },
  'Qui éteint le feu ?': { dr: 'Chkoun kaytfi n-nar ?', dra: 'شكون كيطفي النار؟', ar: 'من يطفئ النار؟' },
  'Qui fait le pain ?': { dr: 'Chkoun kaydir lkhobz ?', dra: 'شكون كيدير الخبز؟', ar: 'من يصنع الخبز؟' },
  'Qui travaille à l’école ?': { dr: 'Chkoun kaykhdem f lmdrassa ?', dra: 'شكون كيخدم ف المدرسة؟', ar: 'من يعمل في المدرسة؟' },
  'Quand est-ce qu’on dort ?': { dr: 'Fu9ach kanemchiw n3esso ?', dra: 'فوقاش كانمشيو نعسو؟', ar: 'متى ننام؟' },
  'Quand prend-on le petit-déjeuner ?': { dr: 'Fu9ach kanftro ?', dra: 'فوقاش كنفطرو؟', ar: 'متى نفطر؟' },
  'Quand met-on un manteau ?': { dr: 'Fu9ach kanelbsso manto ?', dra: 'فوقاش كنلبسو المانطو؟', ar: 'متى نلبس معطفاً؟' },
  'Pourquoi prend-on un parapluie ?': { dr: '3lach kanakhdo l-mDll ?', dra: 'علاش كناخدو المضلّ؟', ar: 'لماذا نأخذ مظلة؟' },
  'Pourquoi on mange ?': { dr: '3lach kanaklo ?', dra: 'علاش كناكلو؟', ar: 'لماذا نأكل؟' },
  'Pourquoi on boit ?': { dr: '3lach kancharbou ?', dra: 'علاش كنشربو؟', ar: 'لماذا نشرب؟' },
  'Pourquoi va-t-on au lit ?': { dr: '3lach kanemchiw l namousia ?', dra: 'علاش كانمشيو للناموسية؟', ar: 'لماذا نذهب إلى السرير؟' },
  'Pourquoi se lave-t-on les mains ?': { dr: '3lach kanghasslo yedina ?', dra: 'علاش كنغسلو يدينا؟', ar: 'لماذا نغسل أيدينا؟' },
};

// L S-13 : clés manquantes notées une seule fois par session (langue + clé), pour la relecture.
const missingKeys = new Set();
// Lot AL (A17-01, A15-27) : une phrase peut contenir un prénom que l'application ne connaît pas. Le journal reçoit donc la
// tournure sans ses mots (« Touche « … » … ») ou, pour une phrase entière, un code : sa longueur et une empreinte.
const tournure = (re) => re.source.replace(/^\^|\$$/g, '').replace(/\(\.\+\??\)|\(\.\*\)/g, '…').replace(/\\/g, '');
const empreinte = (texte) => `${texte.length}-${[...texte].reduce((n, c) => (Math.imul(n, 31) + c.codePointAt(0)) >>> 0, 7).toString(36)}`;
function noteMissing(kind, lang, key, re = null) {
  // Lot AL (T01-41) : une consigne déjà écrite en arabe (jeux de lettres) n'a rien à traduire.
  if (kind === 'consigne' && (lang === 'ar' || arabeScript(lang)) && /\p{Script=Arabic}/u.test(key) && !hasLatinWords(key)) return;
  const texte = re ? tournure(re) : String(key || '');
  const code = `${kind}:${lang || '?'}:${texte.slice(0, 120)}`;
  if (missingKeys.has(code)) return;
  missingKeys.add(code);
  logDiagnostic(LOG_TYPES.JS_RUNTIME, `ex_i18n_manquant ${kind}:${lang || '?'}:${re ? texte : empreinte(texte)}`, { module: 'modules/ex-i18n.js', sev: 'info' });
}

// Pour les essais de tools/ : aucun écran ne montre cette liste.
export function missingExTranslations() {
  return [...missingKeys];
}

export function clearMissingExTranslations() {
  missingKeys.clear();
}

// Remplace les variables passées (lettre, mot, nombre…).
function withVars(text, lang, vars) {
  let out = String(text === undefined || text === null ? '' : text);
  const use = vars ? { ...vars } : {};
  if (!Object.keys(use).length) return out;
  return out.replace(/\{(\w+)\}/g, (match, name, place) => (use[name] === undefined ? match : bout(use[name], lang, name, !place)));
}

function pickLang(obj, lang) {
  if (!obj) return null;
  if (lang === 'dr') return getDarijaScript() === 'latin' ? obj.dr : obj.dra;
  if (lang === 'ar') return obj.ar;
  return null;
}

// L S-13 : exTx(fr, lang, vars?) reste compatible avec les appels à deux arguments.
// Lot AD : consignes dont la partie variable est un nom d'objet du catalogue (traduisible en darija).
const OBJECT_TEMPLATES = new Set([
  '^Puzzle : (.+)$', '^Montre-moi ce qui va avec : (.+)$', '^Compte seulement les (.+)$', '^Compte les (.+)$',
  '^Montre : (.+)$', '^Montre « (.+) »$', '^Montre celui qui n’est PAS : (.+)$', '^Montre et dis les parties : (.+)$',
  '^Montre le (.+)$', '^Montre-moi (.+)$', '^Trouve (.+)$', '^Tu veux (.+) \\?$', '^Le contraire de « (.+) », c’est…$',
]);

// Lot AD (règle d'Aziz, 21/12) : en darija écrite en lettres arabes, jamais un mot français au milieu.
// Darija si elle existe, sinon arabe classique (arabe-repli.js), sinon le français, noté pour la relecture.
const arabeScript = (lang) => lang === 'dr' && getDarijaScript() !== 'latin';
// Quand le mot EST l'exercice (« écris le mot : eau »), il garde sa langue.
const MOT_EXERCICE = /^(?:Écris le mot|Par quelle lettre|Trouve la petite lettre)/;
const nounAr = (word) => { const d = displayWord(word, 'dr', 'arabe'); return hasLatinWords(d) ? null : d; };
function noFrench(text, lang, raw, entry = null, re = null) {
  if (!arabeScript(lang) || !hasLatinWords(text)) return text;
  const said = phraseDarija(raw); // Lot AI : la darija avant l'arabe classique, toujours
  if (said) return said;
  if (entry && entry.ar && !hasLatinWords(entry.ar)) return entry.ar;
  const classic = arabicFallback(raw, lang);
  if (classic) return classic;
  if (MOT_EXERCICE.test(raw)) return text; // le mot français est l'exercice : ce n'est pas un manque
  // Lot AL (A15-27) : « قيس «pomme» » est complété ici ; avant, il l'était à l'écran seulement, et le journal se remplissait de faux manques.
  const complet = arabicText(text, lang);
  if (!hasLatinWords(complet)) return complet;
  noteMissing('melange', lang, raw, re);
  return text;
}

const serre = (text) => text.replace(/«\s+/g, '«').replace(/\s+»/g, '»'); // guillemets arabes collés au mot

// Lot AL (A15-31) : darija écrite en lettres latines. Le mot du lexique en lettres latines, ou null s'il manque.
// Un nombre, une lettre ou un prénom restent tels quels. « …, puis « pomme » » : chaque mot entre guillemets.
function motLatin(part) {
  if (enArabeDe(part)) return part; // 11.19 : déjà de la darija en lettres latines
  if (!hasLatinWords(part)) return part;
  if (/^, .*«/.test(part)) {
    let complet = true;
    const suite = part.replace(/« (.+?) »/g, (tout, mot) => {
      const lat = motLatin(mot);
      if (lat === null) complet = false;
      return `« ${lat} »`;
    });
    return complet ? suite : null;
  }
  const trouve = darijaOf(part);
  if (trouve) return trouve.lat || null;
  return /^\p{Lu}[\p{Ll}'’-]+$/u.test(part) ? part : null;
}
// Sans ce mot, toute la consigne passe en lettres arabes : jamais « Wri li ce qui sert à couper ».
// Les textes arabes ne sont pas chargés avec l'application quand la famille a choisi les lettres latines : on les demande ici.
function toutEnArabe(fr, vars) {
  loadArabicTexts();
  const sansArticle = String(fr).replace(/^(Montre : )(?:le |la |l[’'])(?=.+ la boîte$)/, '$1');
  const out = enLettresArabes(() => consigne(sansArticle, 'dr', vars));
  return hasLatinWords(out) ? null : out;
}

// Lot AL (A03-30, A03-31) : la consigne rendue est notée avec sa langue et son texte en lettres arabes ; la voix les suit.
export function exTx(fr, langue, vars) {
  if (enArabeDe(fr)) return noter(fr, 'dr', { refaire: () => enArabeDe(fr) }); // 11.19 : une phrase de darija-des-jeux.js, en lettres latines
  const out = consigne(fr, langue, vars);
  const lang = langueEcran(langue);
  if (!out || !lang || lang === 'fr') return out;
  return noter(out, lang, { traduit: hasTxTranslation(String(fr), lang), refaire: () => consigne(fr, lang, vars), mots: !MOT_EXERCICE.test(String(fr)) });
}

// Deux verbes de « Qui fait quoi ? » dits en darija : ce sont les phrases qu'Aziz a acceptées à l'écoute (10e passage).
const QUI_DARIJA = { يلصق: 'كيلصق', 'يتكلم في الهاتف': 'كيهضر فالتيليفون' };

function consigne(fr, langue, vars) {
  const lang = langueEcran(langue); // Lot AG : une langue oubliée ne donne plus du français en darija ou en arabe
  const raw = fr === undefined || fr === null ? fr : String(fr);
  if (!raw || lang === 'fr' || !lang) return withVars(raw, lang || 'fr', vars);
  const key = withVars(raw, lang, vars);
  const entry = DICT[key];
  if (entry) {
    const out = pickLang(entry, lang);
    if (out !== null && out !== undefined) return noFrench(withVars(out, lang, vars), lang, key, entry);
  }
  const templates = [
    [/^Puzzle : (.+)$/, (x) => ({ dr: 'Puzzle : ' + x, dra: 'پازل: ' + x, ar: 'لعبة تركيب: ' + x })], // 11.07 (réponse 5) : le titre de B.2 est dit
    [/^Montre-moi ce qui va avec : (.+)$/, (x) => ({ dr: 'Wri li chno kaymchi m3a : ' + x, dra: 'وري لي شنو كيمشي مع: ' + x, ar: 'نشير إلى ما يتوافق مع: ' + x })],
    [/^Par quelle lettre commence « (.+) » \?$/, (x) => ({ dr: 'Bina 7erf kaybda « ' + x + ' » ?', dra: 'بينا حرف كيبدا «' + x + '»؟', ar: 'بأي حرف تبدأ «' + x + '»؟' })],
    [/^Compte seulement les (.+)$/, (x) => ({ dr: 'N7esbou ghir ' + x, dra: 'نحسبو غير ' + x, ar: 'نعدّ فقط ' + x })],
    [/^Compte les (.+)$/, (x) => ({ dr: 'N7esbou ' + x, dra: 'نحسبو ' + x, ar: 'نعدّ ' + x })],
    [/^Montre d'abord l'image « (.+?) »(.*)$/, (x, rest) => { // mots d'Aziz (23/12, 21:59) : on montre d'abord l'image
      const tr = (word) => rest.replace(/, puis «/g, word);
      return { dr: 'Nwerriw tesswira f l-awal « ' + x + ' »' + tr(', mn ba3d «'), dra: 'نوريو التصويرة فالأول «' + x + '»' + serre(tr('، من بعد «')), ar: 'نشير أولاً إلى الصورة «' + x + '»' + serre(tr('، ثم «')) };
    }],
    [/^Touche « (.+?) »(.*)$/, (x, rest) => {
      const tr = (word) => rest.replace(/, puis «/g, word);
      return { dr: 'N9isso « ' + x + ' »' + tr(', mn ba3d «'), dra: 'نقيسو «' + x + '»' + serre(tr('، من بعد «')), ar: 'نلمس «' + x + '»' + serre(tr('، ثم «')) };
    }],
    [/^Montre : (.+)$/, (x) => ({ dr: 'Wri : ' + x, dra: 'وري: ' + x, ar: 'نشير إلى: ' + x })],
    [/^Montre « (.+) »$/, (x) => ({ dr: 'Wri « ' + x + ' »', dra: 'وري «' + x + '»', ar: 'نشير إلى «' + x + '»' })],
    [/^Montre celui qui n’est PAS : (.+)$/, (x) => ({ dr: 'Wri lia li machi mn : ' + x, dra: 'وري ليا اللي ماشي من: ' + x, ar: 'نشير إلى الذي ليس: ' + x })],
    [/^Montre et dis les parties : (.+)$/, (x) => ({ dr: 'Wri w gol l7wayej : ' + x, dra: 'وري وڭول الأجزاء ديال: ' + x, ar: 'نشير إلى الأجزاء ونسميها: ' + x })],
    [/^Montre le (.+)$/, (x) => ({ dr: 'Wri ' + x, dra: 'وري ' + x, ar: 'نشير إلى ' + x })],
    [/^Montre-moi (.+)$/, (x) => ({ dr: 'Wri li ' + x, dra: 'وري لي ' + x, ar: 'نشير إلى ' + x })],
    [/^Trouve la petite lettre de (.+)$/, (x) => ({ dr: 'Nel9aw l7erf sghir dyal ' + x, dra: 'نلقاو الحرف الصغير ديال ' + x, ar: 'نبحث عن الحرف الصغير لـ ' + x })],
    [/^Trouve (.+)$/, (x) => ({ dr: 'Nel9aw ' + x, dra: 'نلقاو ' + x, ar: 'نبحث عن ' + x })],
    [/^Retrouve les (.+) images$/, (x) => ({ dr: 'Nel9aw ' + x + ' tsawer', dra: 'نلقاو ' + x + ' تصاور', ar: 'نبحث عن ' + x + ' صور' })],
    [/^Regarde bien(.+)$/, () => ({ dr: 'Nchoufou mzyan…', dra: 'نشوفو مزيان…', ar: 'ننظر جيداً…' })],
    [/^Combien (.+)$/, () => ({ dr: 'Ch7al ?', dra: 'شحال؟', ar: 'كم؟' })],
    [/^Qui (.+) \?$/, (x) => ({ dr: 'Chkoun ' + x + ' ?', dra: 'شكون ' + (QUI_DARIJA[x] || x) + '؟', ar: 'من ' + x + '؟' })],
    [/^Fais comme moi : (.+)$/, (x) => ({ dr: 'Ndirou b7al b7al : ' + x, dra: 'نديرو بحال بحال: ' + x, ar: 'نقلد: ' + x })],
    [/^Dis « Bonjour » avec une (.+)$/, (x) => ({ dr: 'Gol « Sbah lkhir » b ' + x, dra: 'ڭول « صباح الخير » ب ' + x, ar: 'نقول « صباح الخير » بـ ' + x })],
    [/^Tu veux (.+) \?$/, (x) => ({ dr: 'Bghiti ' + x + ' ?', dra: 'بغيتي ' + x + '؟', ar: x + '، نعم أم لا؟' })],
    [/^Dis-moi 3 mots : (.+)$/, (x) => ({ dr: 'Gol liya 3 klmat : ' + x, dra: 'ڭول ليا 3 كلمات: ' + x, ar: 'نقول 3 كلمات: ' + x })],
    [/^Le contraire de « (.+) », c’est…$/, (x) => ({ dr: '3aks « ' + x + ' » howa…', dra: 'عكس «' + x + '» هو…', ar: 'عكس «' + x + '» هو…' })],
    [/^On joue : (.+)$/, (x) => ({ dr: 'Nl3bo : ' + x, dra: 'نلعبو: ' + x, ar: 'نلعب: ' + x })],
    [/^(.+)\. Comment se sent (.+) \?$/, (x, y) => ({ dr: x + '. Chno kay7ess ' + y + ' ?', dra: x + '. شنو كيحس ' + y + '؟', ar: x + '. كيف يشعر ' + y + '؟' })],
    [/^On partage avec (.+), chacun son tour$/, (x) => ({ dr: 'Nt9asmo m3a ' + x + ', kol wa7ed b dor', dra: 'نتقاسمو مع ' + (phraseDarija(x) || x) + '، كل واحد بدور', ar: 'نتقاسم مع ' + x + '، كل واحد بدوره' })],
    // R3-03 : « moins » arrive ici déjà traduit en arabe ; comparé à « moins », il donnait « où il y en a le plus ».
    [/^Où y en a-t-il le moins \?$/, () => ({ dr: 'Fin kayn 9ell ?', dra: 'فين كاين قل؟', ar: 'أين يوجد عدد أقل؟' })],
    [/^Où y en a-t-il le plus \?$/, () => ({ dr: 'Fin kayn kter ?', dra: 'فين كاين كتر؟', ar: 'أين يوجد عدد أكبر؟' })],
    [/^(.+) moins (.+), combien il en reste \?$/, (x, y) => ({ dr: x + ' na9es ' + y + ', ch7al b9a ?', dra: x + ' ناقص ' + y + '، شحال بقى؟', ar: x + ' ناقص ' + y + '، كم بقي؟' })],
    [/^(.+) plus (.+), combien en tout \?$/, (x, y) => ({ dr: x + ' zayed ' + y + ', ch7al b koll ?', dra: x + ' زايد ' + y + '، شحال بالكل؟', ar: x + ' زائد ' + y + '، كم في المجموع؟' })],
    [/^Écris le mot : (.+)$/, (x) => ({ dr: 'Nketbou l-kelma : ' + x, dra: 'نكتبو الكلمة: ' + x, ar: 'نكتب الكلمة: ' + x })],
    [/^(.+)\. Qu’est-ce qu’on met \?$/, (x) => ({ dr: x + '. Chno kan7etto ?', dra: x + '. شنو كنحطو؟', ar: x + '. ماذا نضع؟' })],
    [/^On gagne (.+) étoiles, puis la récompense !$/, (x) => ({ dr: 'Kanrba7o ' + x + ' njom, w men ba3d lmo9ada !', dra: 'كنربحو ' + x + ' نجوم، ومن بعد المكافأة!', ar: 'نربح ' + x + ' نجمة، ثم المكافأة!' })],
  ];
  for (const [re, make] of templates) {
    const m = key.match(re);
    if (m) {
      // Lot AD : en darija, le nom d'objet glissé dans la consigne (« Montre : verre ») devient son mot
      // darija (« وري: كاس ») quand le lexique le connaît. Jamais pour un prénom, une lettre à écrire
      // ou un mot à épeler : seulement les consignes de la liste OBJECT_TEMPLATES.
      const latins = new Map(); // darija en lettres latines : morceau français → mot du lexique, ou null
      const parts = m.slice(1).map((part) => {
        if (lang === 'dr' && arabeScript(lang) && enArabeDe(part)) return enArabeDe(part); // le même mot, pour la voix
        if (lang === 'dr' && !arabeScript(lang)) { // 11.21 : le mot à écrire aussi (« Nketbou l-kelma : rass », plus « tête ») ; ses lettres restent arabes
          latins.set(part, motLatin(part));
          return latins.get(part) || part;
        }
        // Lot AL (A12-03) : « le chat sur la boîte » a sa phrase exacte ; mot à mot, elle devenait « d'une boîte ».
        const exact = lang === 'ar' && / la boîte$/.test(part) ? arabicPart(part, nounMsa) : null;
        if (exact) return exact;
        if (lang === 'ar' && hasLatinWords(part)) { const word = arabicText(part, 'ar'); return hasLatinWords(word) ? (arabicPart(part, nounMsa) || word) : word; } // Lot AE
        if (lang !== 'dr' || !OBJECT_TEMPLATES.has(re.source)) return part;
        const word = displayWord(part, 'dr', getDarijaScript());
        // Lot AD : « quelque chose de la nature », « ce qui sert à manger »… → arabe classique, jamais en français.
        return arabeScript(lang) && hasLatinWords(word) ? (partieDarija(part, nounAr) || arabicPart(part, nounAr) || word) : word;
      });
      const out = make(...parts);
      if ([...latins].some(([part, mot]) => mot === null && (/^, /.test(part) || out.dr.includes(part)))) {
        const arabe = toutEnArabe(fr, vars);
        if (arabe) return arabe;
      }
      const translated = pickLang(out, lang);
      if (translated !== null && translated !== undefined) return noFrench(withVars(translated, lang, vars), lang, key, out, re);
    }
  }
  // L S-13 : pas de traduction trouvée → on note la clé et on garde la phrase française.
  if (!hasTxTranslation(raw, lang)) {
    if (arabeScript(lang) && arabicFallback(key, lang)) return arabicFallback(key, lang);
    if (arabeScript(lang) && hasTxTranslation(raw, 'ar')) return withVars(tx(raw, 'ar', vars), lang, vars);
    const arabe = lang === 'dr' && !arabeScript(lang) ? toutEnArabe(fr, vars) : null; // Lot AL (A15-31)
    if (arabe) return arabe;
    noteMissing('consigne', lang, raw);
    return key;
  }
  const translated = tx(raw, lang, vars);
  if (!translated || translated === raw) {
    noteMissing('consigne', lang, raw);
    return key;
  }
  return withVars(translated, lang, vars);
}

// L S-13 : variantes de consignes et de bravos selon l'étape (1-2 courtes, 3-4 normales, 5-6 trois formulations).
// Les textes darija et arabe sont proposés et restent à relire par un locuteur natif.
const INSTRUCTION_VARIANTS = {
  'Trouve le même': {
    short: { fr: 'Trouve le même', dr: 'Nel9aw li kif kif', dra: 'نلقاو لي كيف كيف', ar: 'نبحث عن نفس الشيء' },
    normal: { fr: 'Trouve le même :', dr: 'Nel9aw li kif kif :', dra: 'نلقاو لي كيف كيف :', ar: 'نبحث عن نفس الشيء:' },
    long: [
      { fr: 'Cherche la même image', dr: 'N9elbou 3la nafs tsawra', dra: 'نقلبو على نفس التصويرة', ar: 'نبحث عن الصورة نفسها' },
      { fr: 'Montre-moi la même image', dr: 'Wri liya nafs tsawra', dra: 'وري ليا نفس التصويرة', ar: 'نشير إلى الصورة نفسها' },
      { fr: 'Où est la même image ?', dr: 'Fin kayna nafs tsawra ?', dra: 'فين كاينة نفس التصويرة؟', ar: 'أين الصورة نفسها؟' },
    ],
  },
  'Montre-moi': {
    short: { fr: 'Montre', dr: 'Wri', dra: 'وري', ar: 'نشير' },
    normal: { fr: 'Montre-moi', dr: 'Wri li', dra: 'وري لي', ar: 'نشير' },
    long: [
      { fr: 'Montre-moi l’image', dr: 'Wri li tsawra', dra: 'وري لي التصويرة', ar: 'نشير إلى الصورة' },
      { fr: 'Montre bien avec ton doigt', dr: 'Wri mzyan b seba3ek', dra: 'وري مزيان بصباعك', ar: 'نشير جيداً بالإصبع' },
      { fr: 'Où est l’image ?', dr: 'Fin kaynat t-tesswira ?', dra: 'فين كاينة التصويرة؟', ar: 'أين الصورة؟' },
    ],
  },
  'Regarde bien…': {
    short: { fr: 'Regarde', dr: 'Chouf', dra: 'شوف', ar: 'ننظر' },
    normal: { fr: 'Regarde bien…', dr: 'Nchoufou mzyan…', dra: 'نشوفو مزيان…', ar: 'ننظر جيداً…' },
    long: [
      { fr: 'Regarde bien l’image', dr: 'Nchoufou tsawra mzyan', dra: 'نشوفو التصويرة مزيان', ar: 'ننظر إلى الصورة جيداً' },
      { fr: 'Prends ton temps et regarde', dr: 'Nchoufou b-chwia', dra: 'نشوفو بشوية', ar: 'ننظر على مهل' },
      { fr: 'Observe bien avant de choisir', dr: 'Nchoufou mzyan 9bel ma nkhtarou', dra: 'نشوفو مزيان قبل ما نختارو', ar: 'ننظر جيداً قبل أن نختار' },
    ],
  },
  'Qu’est-ce qui vient après ?': {
    short: { fr: 'Et après ?', dr: 'W men ba3d ?', dra: 'ومن بعد؟', ar: 'ثم ماذا؟' },
    normal: { fr: 'Qu’est-ce qui vient après ?', dr: 'Chno kayji men ba3d ?', dra: 'شنو كيجي من بعد؟', ar: 'ما الذي يأتي بعد؟' },
    long: [
      { fr: 'Quelle image vient après ?', dr: 'Chno tsawra li kayji men ba3d ?', dra: 'شنو التصويرة لي كتجي من بعد؟', ar: 'أي صورة تأتي بعد ذلك؟' },
      { fr: 'Continue la suite : et ensuite ?', dr: 'Nkemmlou : w men ba3d chno ?', dra: 'نكملو: ومن بعد شنو؟', ar: 'نكمل المتتالية: ثم ماذا؟' },
      { fr: 'Que se passe-t-il ensuite ?', dr: 'Chno kaywe9e3 men ba3d ?', dra: 'شنو كيوقع من بعد؟', ar: 'ماذا يحدث بعد ذلك؟' },
    ],
  },
  'Qu’est-ce qui manque ?': {
    short: { fr: 'Il manque quoi ?', dr: 'Chno n9ess ?', dra: 'شنو نقص؟', ar: 'ما الناقص؟' },
    normal: { fr: 'Qu’est-ce qui manque ?', dr: 'Chno n9ess ?', dra: 'شنو نقص؟', ar: 'ما الناقص؟' },
    long: [
      { fr: 'Quelle image manque ?', dr: 'Chno t-tesswira n-na9essa ?', dra: 'شنو التصويرة الناقصة؟', ar: 'أي صورة ناقصة؟' },
      { fr: 'Cherche ce qui manque', dr: 'N9elbou 3la li n9ess', dra: 'نقلبو على لي نقص', ar: 'نبحث عن الناقص' },
      { fr: 'Qu’est-ce qu’on a oublié ?', dr: 'Chno nsina ?', dra: 'شنو نسينا؟', ar: 'ماذا نسينا؟' },
    ],
  },
  'Qu’est-ce qui va avec ?': {
    short: { fr: 'Avec quoi ?', dr: 'M3a chno ?', dra: 'مع شنو؟', ar: 'مع ماذا؟' },
    normal: { fr: 'Qu’est-ce qui va avec ?', dr: 'Chno kaymchi m3a ?', dra: 'شنو كيمشي مع؟', ar: 'ما الذي يتوافق معها؟' },
    long: [
      { fr: 'Quelle image va avec celle-ci ?', dr: 'Chno tsawra li katmchi m3a hadi ?', dra: 'شنو التصويرة لي كتمشي مع هادي؟', ar: 'أي صورة تناسب هذه؟' },
      { fr: 'Trouve ce qui va ensemble', dr: 'Nel9aw li kaymchio b jouj', dra: 'نلقاو لي كيمشيو بجوج', ar: 'نبحث عما يناسب بعضه' },
      { fr: 'Montre-moi ce qui va avec', dr: 'Wri li chno kaymchi m3a', dra: 'وري لي شنو كيمشي مع', ar: 'نشير إلى ما يتوافق معه' },
    ],
  },
  'Range chaque image dans la bonne boîte.': {
    short: { fr: 'Range les images', dr: 'Ndekhlou tsawer', dra: 'ندخلو التصاور', ar: 'نرتب الصور' },
    normal: { fr: 'Range chaque image dans la bonne boîte.', dr: 'N7ettou kol tsawra f sandou9 lme9ada.', dra: 'نحطو كل تصويرة ف الصندوق المقاد.', ar: 'نضع كل صورة في الصندوق الصحيح.' },
    long: [
      { fr: 'Mets chaque image dans la boîte qui lui convient.', dr: 'N7ettou kol tsawra f sandou9 li kaymchi m3aha.', dra: 'نحطو كل تصويرة ف الصندوق لي كيمشي معاها.', ar: 'نضع كل صورة في الصندوق المناسب لها.' },
      { fr: 'Classe les images une par une dans les boîtes.', dr: 'Njem3o tsawer wa7da wa7da f snade9.', dra: 'نجمعو التصاور واحدة واحدة ف الصنادق.', ar: 'نصنف الصور واحدة واحدة في الصناديق.' },
      { fr: 'Chaque image va dans sa boîte.', dr: 'Kol tsawra katmchi f sandou9ha.', dra: 'كل تصويرة كتمشي ف الصندوق ديالها.', ar: 'كل صورة تذهب إلى صندوقها.' },
    ],
  },
  'Regarde, puis fais pareil': {
    short: { fr: 'Fais pareil', dr: 'Ndirou kif kif', dra: 'نديرو كيف كيف', ar: 'نفعل مثله' },
    normal: { fr: 'Regarde, puis fais pareil', dr: 'Nchoufou, w ndirou kif kif', dra: 'نشوفو، ونديرو كيف كيف', ar: 'ننظر ثم نفعل مثله' },
    long: [
      { fr: 'Regarde bien, puis reproduis la même chose.', dr: 'Nchoufou mzyan, w men ba3d ndirou nafs chi.', dra: 'نشوفو مزيان، ومن بعد نديرو نفس الشي.', ar: 'ننظر جيداً ثم نعيد الشيء نفسه.' },
      { fr: 'Observe le modèle et imite-le.', dr: 'Nchoufou n-namoudaj w ndirou b7alo.', dra: 'نشوفو النموذج ونديرو بحالو.', ar: 'ننظر إلى النموذج ونقلده.' },
      { fr: 'À ton tour de faire comme moi.', dr: 'Daba ddor dyalek. Ndirou b7al b7al.', dra: 'دابا الدور ديالك. نديرو بحال بحال.', ar: 'حان الدور. نفعل نفس الشيء.' },
    ],
  },
  'Retrouve l’image': {
    short: { fr: 'Trouve l’image', dr: 'Nel9aw tsawra', dra: 'نلقاو التصويرة', ar: 'نبحث عن الصورة' },
    normal: { fr: 'Retrouve l’image', dr: 'Nel9aw tsawra', dra: 'نلقاو التصويرة', ar: 'نبحث عن الصورة' },
    long: [
      { fr: 'Retrouve la même image', dr: 'Nel9aw nafs tsawra', dra: 'نلقاو نفس التصويرة', ar: 'نبحث عن الصورة نفسها' },
      { fr: 'Cherche l’image parmi les autres', dr: 'N9elbou 3la tsawra bin lkhrin', dra: 'نقلبو على التصويرة بين الآخرين', ar: 'نبحث عن الصورة بين الأخريات' },
      { fr: 'Montre-moi où est l’image', dr: 'Wri liya fin kayna tsawra', dra: 'وري ليا فين كاينة التصويرة', ar: 'نشير إلى مكان الصورة' },
    ],
  },
  'Dans le bon ordre !': {
    short: { fr: 'Dans l’ordre !', dr: 'F tertib !', dra: 'ف الترتيب!', ar: 'بالترتيب!' },
    normal: { fr: 'Dans le bon ordre !', dr: 'F tertib lme9ada !', dra: 'بالترتيب المقاد!', ar: 'بالترتيب الصحيح!' },
    long: [
      { fr: 'Mets-les dans le bon ordre !', dr: 'N7ettouhom f tertib lme9ada !', dra: 'نحطوهم ف الترتيب المقاد!', ar: 'نضعها بالترتيب الصحيح!' },
      { fr: 'Remets la suite dans l’ordre.', dr: 'Nrej3ou t-tasalsol f tertibo.', dra: 'نرجعو التسلسل ف ترتيبو.', ar: 'نعيد المتتالية إلى ترتيبها.' },
      { fr: 'Place chaque image au bon moment.', dr: 'N7ettou kol tsawra f wa9tha.', dra: 'نحطو كل تصويرة ف وقتها.', ar: 'نضع كل صورة في وقتها الصحيح.' },
    ],
  },
  // Utilisée comme consigne de reprise par certains jeux (ex-online C.3).
  'On réessaie ensemble.': {
    short: { fr: 'On réessaie.', dr: 'N3awdo.', dra: 'نعاودو.', ar: 'لنجرب من جديد.' },
    normal: { fr: 'On réessaie ensemble.', dr: 'N3awdo m3a b3adna.', dra: 'نعاودو مع بعضنا.', ar: 'لنجرب معاً مرة أخرى.' },
    long: [
      { fr: 'On réessaie ensemble.', dr: 'N3awdo m3a b3adna.', dra: 'نعاودو مع بعضنا.', ar: 'لنجرب معاً مرة أخرى.' },
      { fr: 'Pas grave, on recommence ensemble.', dr: 'Ma3lihch, n3awdo m3a b3adna.', dra: 'ماعليش، نعاودو مع بعضنا.', ar: 'لا بأس، لنعد معاً.' },
      { fr: 'On refait un essai ensemble.', dr: 'N3awdo wa7d lmo7awala m3a b3adna.', dra: 'نعاودو وحدة المحاولة مع بعضنا.', ar: 'لنعد محاولة معاً.' },
    ],
  },
};

const PRAISE_VARIANTS = {
  'Bravo !': {
    short: { fr: 'Bravo !', dr: 'Bravo !', dra: 'برافو!', ar: 'أحسنت!' },
    normal: { fr: 'Bravo !', dr: 'Bravo !', dra: 'برافو!', ar: 'أحسنت!' },
    long: [
      { fr: 'Bravo, c’est bien !', dr: 'Bravo, mzyan !', dra: 'برافو، مزيان!', ar: 'أحسنت، هذا جيد!' },
      { fr: 'Très bien !', dr: 'Mzyan bzzaf !', dra: 'مزيان بزاف!', ar: 'ممتاز!' },
      { fr: 'Super !', dr: 'Zwin !', dra: 'زوين!', ar: 'رائع!' },
    ],
  },
  'Bravo': {
    short: { fr: 'Bravo', dr: 'Bravo', dra: 'برافو', ar: 'أحسنت' },
    normal: { fr: 'Bravo', dr: 'Bravo', dra: 'برافو', ar: 'أحسنت' },
    long: [
      { fr: 'Bravo, tu as réussi', dr: 'Bravo, mzyan', dra: 'برافو، مزيان', ar: 'أحسنت، نجحت' },
      { fr: 'C’est bien', dr: 'Mzyan', dra: 'مزيان', ar: 'هذا جيد' },
      { fr: 'Joli travail', dr: '3mel zwin', dra: 'عمل زوين', ar: 'عمل جميل' },
    ],
  },
  'Puzzle terminé !': {
    short: { fr: 'Fini !', dr: 'Kmelt !', dra: 'كملت!', ar: 'انتهى!' },
    normal: { fr: 'Puzzle terminé !', dr: 'Puzzle kmel !', dra: 'البازل كمل!', ar: 'اكتمل اللغز!' },
    long: [
      { fr: 'Le puzzle est terminé !', dr: 'Lpuzzle kmel !', dra: 'البازل كمل!', ar: 'اكتمل اللغز!' },
      { fr: 'Tu as complété le puzzle !', dr: 'Kemmelti lpuzzle !', dra: 'كملتي البازل!', ar: 'أكملت اللغز!' },
      { fr: 'Toutes les pièces sont en place !', dr: 'Kol l9et3at f blasthom !', dra: 'كل القطع ف بلاصتهم!', ar: 'كل القطع في مكانها!' },
    ],
  },
  'Tout est rangé !': {
    short: { fr: 'Bien rangé !', dr: 'Mrtteb !', dra: 'مرتب!', ar: 'مرتب!' },
    normal: { fr: 'Tout est rangé !', dr: 'Kolchi trettab !', dra: 'كلشي ترتب!', ar: 'كل شيء مرتب!' },
    long: [
      { fr: 'Tout est bien rangé !', dr: 'Kolchi mrtteb mzyan !', dra: 'كلشي مرتب مزيان!', ar: 'كل شيء مرتب جيداً!' },
      { fr: 'Chaque chose est à sa place !', dr: 'Kol chi f blasto !', dra: 'كل شي ف بلاصتو!', ar: 'كل شيء في مكانه!' },
      { fr: 'Le rangement est terminé !', dr: 'Trettab kolchi !', dra: 'ترتب كلشي!', ar: 'انتهى الترتيب!' },
    ],
  },
  'Bravo, tout est rangé !': {
    short: { fr: 'Bravo, rangé !', dr: 'Bravo, mrtteb !', dra: 'برافو، مرتب!', ar: 'أحسنت، مرتب!' },
    normal: { fr: 'Bravo, tout est rangé !', dr: 'Bravo, kolchi trettab !', dra: 'برافو، كلشي ترتب!', ar: 'أحسنت، كل شيء مرتب!' },
    long: [
      { fr: 'Bravo, tout est bien rangé !', dr: 'Bravo, kolchi mrtteb mzyan !', dra: 'برافو، كلشي مرتب مزيان!', ar: 'أحسنت، كل شيء مرتب جيداً!' },
      { fr: 'Bravo, chaque chose est à sa place !', dr: 'Bravo, kol chi f blasto !', dra: 'برافو، كل شي ف بلاصتو!', ar: 'أحسنت، كل شيء في مكانه!' },
      { fr: 'Bravo, le rangement est terminé !', dr: 'Bravo, trettab kolchi !', dra: 'برافو، ترتب كلشي!', ar: 'أحسنت، انتهى الترتيب!' },
    ],
  },
  'Toutes les images sont passées !': {
    short: { fr: 'Toutes passées !', dr: 'Dazoo kolhom !', dra: 'دازو كاملهم!', ar: 'كلها مرت!' },
    normal: { fr: 'Toutes les images sont passées !', dr: 'Kamlhom t-tsawer dazou !', dra: 'كاملهم التصاور دازو!', ar: 'كل الصور مرت!' },
    long: [
      { fr: 'Toutes les images sont passées !', dr: 'Kamlhom t-tsawer dazou !', dra: 'كاملهم التصاور دازو!', ar: 'كل الصور مرت!' },
      { fr: 'Tu as vu toutes les images !', dr: 'Chofti kollhom tsawer !', dra: 'شفتي كاملهم التصاور!', ar: 'رأيت كل الصور!' },
      { fr: 'Toutes les images sont terminées !', dr: 'Kollhom tsawer kmlo !', dra: 'كاملهم التصاور كملو!', ar: 'انتهت كل الصور!' },
    ],
  },
  'On réessaie ensemble.': {
    short: { fr: 'On réessaie', dr: 'N3awdo', dra: 'نعاودو', ar: 'لنجرب مرة أخرى' },
    normal: { fr: 'On réessaie ensemble.', dr: 'N3awdo m3a b3adna.', dra: 'نعاودو مع بعضنا.', ar: 'لنجرب معاً مرة أخرى.' },
    long: [
      { fr: 'On réessaie ensemble.', dr: 'N3awdo m3a b3adna.', dra: 'نعاودو مع بعضنا.', ar: 'لنجرب معاً مرة أخرى.' },
      { fr: 'On recommence tranquillement.', dr: 'N3awdo b-chwia.', dra: 'نعاودو بشوية.', ar: 'لنعد بهدوء.' },
      { fr: 'On refait avec plaisir.', dr: 'N3awdo b mzyan.', dra: 'نعاودو بمزيان.', ar: 'لنعد من جديد برحابة صدر.' },
    ],
  },
};

// L S-13 : applique les variantes selon l'étape. À défaut, retombe sur exTx() en notant la clé.
// Quelques consignes proches partagent les mêmes variantes (apostrophe ou deux-points en plus).
const VARIANT_ALIASES = {
  instruction: { 'Trouve le même :': 'Trouve le même' },
};

// Lot AK : formulations dites à voix haute qui attendent leur enregistrement. L'enlever d'ici quand le son arrive (test L AK-09).
// Vide depuis le 11e passage (23/12) : toutes les formulations ont leur son.
const SANS_SON = new Set();
function variantTx(kind, table, fr, langue, stage, turn) {
  const lang = langueEcran(langue);
  const key = String(fr === undefined || fr === null ? '' : fr);
  if (!key) return key;
  const alias = VARIANT_ALIASES[kind] && VARIANT_ALIASES[kind][key];
  const entry = table[key] || (alias ? table[alias] : null);
  if (!entry) {
    // Pas de variantes par étape : on traduit la phrase telle quelle. exTx note la clé
    // seulement si la traduction manque vraiment (jamais de faux manque).
    return exTx(key, lang);
  }
  const s = Math.max(1, Math.min(6, Math.round(Number(stage) || 1)));
  let chosen;
  if (s <= 2) chosen = entry.short;
  else if (s <= 4) chosen = entry.normal;
  else {
    const list = Array.isArray(entry.long) && entry.long.length ? entry.long : [entry.normal];
    const t = Math.abs(Math.round(Number(turn) || 0));
    chosen = list[t % list.length];
  }
  // Lot AK : en darija, une formulation sans enregistrement laisse la place à une autre, déjà dite par la vraie voix.
  if (lang === 'dr' && SANS_SON.has(chosen.dra)) {
    chosen = [entry.normal, ...(entry.long || []), entry.short].find((v) => !SANS_SON.has(v.dra)) || PRAISE_VARIANTS['Bravo !'].normal;
  }
  // En français aussi, la variante courte / normale / longue doit s'appliquer.
  const out = !lang || lang === 'fr' ? chosen.fr : pickLang(chosen, lang);
  if (out !== null && out !== undefined) return noter(String(out), lang, { refaire: () => chosen.dra });
  if (lang && lang !== 'fr') noteMissing(`${kind}-variante`, lang, `${key} (étape ${s})`);
  return exTx(key, lang);
}

// L S-13 : consigne adaptée à l'étape (1-2 courte, 3-4 normale, 5-6 trois formulations qui tournent).
export function exInstruction(fr, lang, { stage = 1, turn = 0 } = {}) {
  return variantTx('instruction', INSTRUCTION_VARIANTS, fr, lang, stage, turn);
}

// L S-13 : bravo adapté à l'étape (même principe : court, normal, puis trois formulations).
export function exPraise(fr, lang, { stage = 1, turn = 0 } = {}) {
  return variantTx('bravo', PRAISE_VARIANTS, fr, lang, stage, turn);
}

export const EX_TABLES = { DICT, INSTRUCTION_VARIANTS, PRAISE_VARIANTS }; // Lot AG : lu par filet-arabe.js
