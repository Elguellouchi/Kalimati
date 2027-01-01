// ecriture-latine.js — 11.21 : écrit en lettres latines un texte de darija en lettres arabes (« شكون كيصفق؟ » → « Chkoun kayseffe9 ? »).
// Rôle : quand la famille choisit les lettres latines, l'enfant entend et voit la même darija qu'en lettres arabes ; seule l'écriture change.
// Avant, chaque écran choisissait son texte selon l'écriture : sans version latine, il restait en français, et la voix française du téléphone le lisait.
// Règles :
//   1) mot par mot, avec la table de section-i18n-dr-latin.js. L'article et les petits mots collés (و، ف، ب، ل) sont écrits à part ;
//   2) un mot absent de la table rend null : l'écran garde alors ce qu'il avait (texte d'adulte), ou l'écrit lettre par lettre (texte de l'enfant) ;
//   3) une lettre seule ou une syllabe à lire (« ب », « كُـ ») reste en lettres arabes : elle EST l'exercice.
// Dépendances : section-i18n-dr-latin.js (chargé seulement dans cette écriture), texte-dit.js, error-log.js.
// API exportée : chargerEcritureLatine, ecritureLatinePrete, enLettresLatines, syllabeLatine.
// État partagé : la table lue une fois ; un cache des textes déjà écrits.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (latin_table_failed : la table n'est pas arrivée).
// Tests : tools/test-lettres-latines.mjs.
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { noterDejaEnDarija } from './texte-dit.js';

let mots = null; // Map : mot en lettres arabes, sans voyelles → lettres latines
let demande = null;
const cache = new Map();

export const ecritureLatinePrete = () => mots !== null;
export function chargerEcritureLatine() {
  demande = demande || import('./section-i18n-dr-latin.js').then(({ MOTS_LATINS, DEJA_EN_DARIJA }) => {
    noterDejaEnDarija(DEJA_EN_DARIJA);
    mots = new Map(MOTS_LATINS.split('|').map((ligne) => { const i = ligne.indexOf(' '); return [ligne.slice(0, i), ligne.slice(i + 1)]; }));
    cache.clear();
    return true;
  }).catch((error) => {
    demande = null; // redemandée au prochain écran
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `latin_table_failed:${error?.name || 'error'}`, { module: 'modules/ecriture-latine.js', sev: 'warn' });
    return false;
  });
  return demande;
}

const sansVoyelles = (mot) => mot.replace(/[\u064B-\u0652\u0670\u0640]/g, '');
// Lettres « solaires » : « الطفل » se dit et s'écrit « t-tfel ».
const SOLAIRES = { ت: 't', ث: 't', د: 'd', ذ: 'd', ر: 'r', ز: 'z', س: 's', ش: 'ch', ص: 's', ض: 'd', ط: 't', ظ: 'd', ل: 'l', ن: 'n' };
const avecArticle = (mot, latin) => (/^l(?:a |-|’)/.test(latin) ? latin : `${SOLAIRES[mot[0]] || 'l'}-${latin}`); // « la glace » a déjà son article
const PETITS_MOTS = { و: 'w', ف: 'f', ب: 'b', ل: 'l' };
function ecrireMot(mot, reste = 2) {
  const direct = mots.get(mot);
  if (direct !== undefined) return direct;
  if (mot.length < 4) return null;
  if (mot.startsWith('لل')) {
    const [court, long] = [mot.slice(2), mot.slice(1)]; // « للطفل » : ل + الطفل ; « للعب » : ل + اللعب
    if (mots.has(court)) return `l ${avecArticle(court, mots.get(court))}`;
    return mots.has(long) ? `l l-${mots.get(long)}` : null;
  }
  if (mot.startsWith('ال')) { const nu = mot.slice(2); return mots.has(nu) ? avecArticle(nu, mots.get(nu)) : null; }
  if (!reste || !PETITS_MOTS[mot[0]]) return null;
  const suite = ecrireMot(mot.slice(1), reste - 1);
  return suite === null ? null : `${PETITS_MOTS[mot[0]]} ${suite}`;
}

const LETTRES = { ا: 'a', أ: 'a', إ: 'i', آ: 'a', ى: 'a', ة: 'a', ء: '2', ؤ: '2', ئ: '2', ب: 'b', ت: 't', ث: 't', ج: 'j', ح: '7', خ: 'kh', د: 'd', ذ: 'd', ر: 'r', ز: 'z',
  س: 's', ش: 'ch', ص: 's', ض: 'd', ط: 't', ظ: 'd', ع: '3', غ: 'gh', ف: 'f', ق: '9', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', و: 'ou', ي: 'i', ڭ: 'g', گ: 'g', پ: 'p', ڤ: 'v' };
// Une syllabe à DIRE (« fa · ra · cha »), avec ses voyelles : elle n'est pas dans la table, et sans ses voyelles « شَـ » restait en lettres arabes à côté de « ra ».
const VOYELLES = { '\u064E': 'a', '\u064F': 'o', '\u0650': 'i', '\u0651': '', '\u0652': '' };
export const syllabeLatine = (syllabe) => [...String(syllabe).replace(/\u0640/g, '').normalize('NFC')].map((c, i, tout) => {
  if (c in VOYELLES) return VOYELLES[c];
  if (c === 'و' || c === 'ي') { // une voyelle longue après une lettre nue (« قي »), sinon une consonne (« يا », « سَيْ »)
    const avant = tout[i - 1];
    if (i && !(avant in VOYELLES) && tout[i + 1] !== '\u0652') return LETTRES[c];
    return c === 'و' ? 'w' : 'y';
  }
  if (c === 'ة') return tout[i - 1] === 'ا' ? 't' : ''; // « فاة » : fat ; « شَة » : cha
  if (c === 'أ' || c === 'إ') return ''; // la voyelle suit
  return LETTRES[c] ?? c;
}).join('');
const MOT_ARABE = /[\u0621-\u065F\u0670-\u06D3\u06D5-\u06FF]+/g;
const signes = (texte) => texte.replace(/ ?؟/g, ' ?').replace(/،/g, ',').replace(/ ?؛/g, ' ;').replace(/ ?!/g, ' !').replace(/ ?:(?=\s|$)/g, ' :').replace(/«\s*/g, '« ').replace(/\s*»/g, ' »')
  .replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).replace(/^ (?=[?!;:])/, '');
const COMPLEMENT = /^[ \u00a0]+ال/;
// Une lettre seule est l'exercice (« فين حرف ب؟ ») et reste. C'est un petit mot quand elle porte la suite : « و3 », « لـ {jeu} », « بـ… », « ب 4 »,
// ou « د » devant un nom. Après « حرف », « لي » (« وري لي ب ») ou « ولا », c'est la lettre.
const PORTE = /^[ \u00a0]*(?:[\d{«"(…▶]|\.?[A-Za-z]|\p{Extended_Pictographic})|^ [\u0621-\u064A]{2}/u;
const NOM_DE_LETTRE = /(?:حرف|لي|ولا) $/;
const lettreSeule = (mot, avant, suite) => {
  const lettre = sansVoyelles(mot);
  const petit = PETITS_MOTS[lettre] || (lettre === 'د' ? 'd' : '');
  const etiree = mot.endsWith('ـ') && mot.length === 2 && suite.trim(); // « بـ : »
  if (petit && (etiree || PORTE.test(suite)) && !NOM_DE_LETTRE.test(avant)) return /^[ \u00a0…]/.test(suite) ? petit : `${petit} `;
  if (lettre === 'ة' && avant.endsWith('(')) return 'a';
  if (/[\d}] ?$/.test(avant) && (lettre === 'م' || lettre === 'ث')) return lettre === 'م' ? 'm' : 's'; // mètres, secondes
  return mot;
};
// Deux mots qui ne s'écrivent pas comme chacun d'eux ailleurs.
const EXPRESSIONS = [[/الـ ?(?=[\dA-Z])/g, 'l-'], [/أو{3,}/g, 'ouuuu'], [/أ أ ب ب/g, 'a a b b'], [/أ ب أ ب/g, 'a b a b'], [/أ ب ج/g, 'a b c'], [/بما دافي/g, 'b ma dafi'],
  [/الطفل ضغط(?= على)/g, 't-tfel dghet'], [/يقدر يضغط/g, 'ye9der yedghet'], [/(بطاقات) معلقة/g, '$1 m3ell9a'], [/(بطاقات) المعلقة/g, '$1 l-m3ell9a'],
  [/(\d) جمل/g, '$1 jomal'], [/جمل (?=قصيرة|لإظهارها)/g, 'jomal '], [/رجل (?=الإطفاء)/g, 'rajol '], [/حلو (?=هاد)/g, '7ellou '], [/سبع (?=خطوات)/g, 'seb3 '], [/نكون لو$/g, 'nkoun lou']];

// « نقطة البداية » : un mot en « ة » suivi de son complément se dit avec un « t » (« no9tat l-bidaya »).
const avecT = (mot, latin, suite) => (mot.endsWith('ة') && !/^[وفبلك]?ال|^لل/.test(mot) && latin.endsWith('a') && COMPLEMENT.test(suite) ? (mot === 'لعبة' ? 'l3bet' : `${latin}t`) : latin);

// Le texte en lettres latines, ou null s'il a un mot inconnu (entier : false → ce mot est écrit lettre par lettre).
export function enLettresLatines(texte, { entier = true } = {}) {
  if (!mots) return null;
  const cle = `${entier ? 1 : 0}|${texte}`;
  if (cache.has(cle)) return cache.get(cle);
  let complet = true;
  const depart = EXPRESSIONS.reduce((t, [de, vers]) => t.replace(de, vers), String(texte));
  const ecrit = signes(depart.replace(MOT_ARABE, (mot, place, tout) => {
    if (sansVoyelles(mot).length < 2) return lettreSeule(mot, tout.slice(0, place), tout.slice(place + mot.length));
    const latin = ecrireMot(sansVoyelles(mot));
    if (latin !== null) return avecT(sansVoyelles(mot), latin, tout.slice(place + mot.length));
    if (!/^(.)\1+$/.test(sansVoyelles(mot))) complet = false; // « آآآآ » : un son tenu n'est pas un mot inconnu
    return [...sansVoyelles(mot)].map((lettre) => LETTRES[lettre] ?? lettre).join('');
  }));
  const rendu = complet || !entier ? ecrit : null;
  if (cache.size > 4000) cache.clear();
  cache.set(cle, rendu);
  return rendu;
}
