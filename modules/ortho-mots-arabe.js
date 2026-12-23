// ortho-mots-arabe.js — 11.07 (réponses 33, 34 et 35 d'Aziz) : mots de l'atelier Orthophonie en darija et en arabe classique.
// Dépendances : aucune.
// API exportée : ARTICULATION_EN_ARABE, articulationMontree, PLACES, CIBLES_DARIJA, CIBLES_ARABE, nomDuSon, PAIRES_AR, SONS_A_REFAIRE.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-reponses-o.mjs.
// Les deux listes sont celles qu'Aziz a acceptées le 23/12/2026 (lignes 111 à 128 de sa relecture) : neuf lettres, et pour chacune
// un mot où la lettre est au début, un où elle est au milieu, un où elle est à la fin, « comme à l'école ».

// L'INTERRUPTEUR (réponse 33). En arabe classique, l'onglet Articulation reste caché tant qu'une orthophoniste n'a pas relu CIBLES_ARABE.
// Quand elle a dit oui : écrire true ici, et rien d'autre. L'onglet revient, avec sa liste.
export const ARTICULATION_EN_ARABE = false;
export const articulationMontree = (lang) => lang !== 'ar' || ARTICULATION_EN_ARABE;

// « level » vaut 1 pour la syllabe, puis 2, 3, 4 pour la place de la lettre. `id` est gardé avec chaque essai noté (champ « position »).
export const PLACES = [
  { level: 2, id: 'debut', court: 'Au début', phrase: (lettre) => `La lettre ${lettre} est au début du mot.` },
  { level: 3, id: 'milieu', court: 'Au milieu', phrase: (lettre) => `La lettre ${lettre} est au milieu du mot.` },
  { level: 4, id: 'fin', court: 'À la fin', phrase: (lettre) => `La lettre ${lettre} est à la fin du mot.` },
];

const LETTRES = [['ب', '/b/', 'با', 'ba'], ['م', '/m/', 'ما', 'ma'], ['ت', '/t/', 'تا', 'ta'], ['ك', '/k/', 'كا', 'ka'], ['ش', '/ʃ/', 'شا', 'cha'],
  ['س', '/s/', 'سا', 'sa'], ['ر', '/r/', 'را', 'ra'], ['ل', '/l/', 'لا', 'la'], ['ف', '/f/', 'فا', 'fa']];
const LETTRE_DU_SON = Object.fromEntries(LETTRES.map(([lettre, son]) => [son, lettre]));
// « ب · /b/ » en darija et en arabe : la lettre pour le parent, le signe du dossier pour l'orthophoniste. Ailleurs, le signe seul.
export const nomDuSon = (son, lang) => ((lang === 'dr' || lang === 'ar') && LETTRE_DU_SON[son] ? `${LETTRE_DU_SON[son]} · ${son}` : son);

// Une syllabe (niveau 1), puis les trois mots de la lettre.
// En darija, « dr » est le nom gardé dans le dossier et avec la voix de l'enfant : un mot déjà travaillé garde le sien (« Khobz », « Kas »).
// Une image vide = aucun dessin juste dans l'application (le sucre) : le mot est écrit et dit, il n'est pas proposé « sans aide ».
const cibles = (lang, mots) => LETTRES.flatMap(([letter, phoneme, ar, latin], i) => [
  { phoneme, level: 1, letter, lang, ar, std: ar, dr: latin, fr: latin, emoji: '👄' },
  ...PLACES.map(({ level, id }, j) => {
    const mot = mots[i][j];
    return { phoneme, level, letter, place: id, lang, std: mot.ar, ...mot, dessin: true };
  })]);

export const CIBLES_DARIJA = cibles('dr', [
  [{ ar: 'بابا', dr: 'Baba', fr: 'papa', emoji: '👨' },
    { ar: 'خبز', dr: 'Khobz', fr: 'pain', emoji: '🍞' },
    { ar: 'كلب', dr: 'Kelb', fr: 'chien', emoji: '🐶' }],
  [{ ar: 'ماما', dr: 'Mama', fr: 'maman', emoji: '👩' },
    { ar: 'سمك', dr: 'Smek', fr: 'poisson', emoji: '🐟' },
    { ar: 'فم', dr: 'Fomm', fr: 'bouche', emoji: '👄' }],
  [{ ar: 'تمساح', dr: 'Timsa7', fr: 'crocodile', emoji: '🐊' },
    { ar: 'كتاب', dr: 'Ktab', fr: 'livre', emoji: '📘' },
    { ar: 'بيت', dr: 'Bit', fr: 'chambre', emoji: '🛏️' }],
  [{ ar: 'كتاب', dr: 'Ktab', fr: 'livre', emoji: '📘' },
    { ar: 'سكر', dr: 'Sokkar', fr: 'sucre', emoji: '' },
    { ar: 'سمك', dr: 'Smek', fr: 'poisson', emoji: '🐟' }],
  [{ ar: 'شمس', dr: 'Chems', fr: 'soleil', emoji: '☀️' },
    { ar: 'مشطة', dr: 'Mechta', fr: 'brosse', emoji: '🪮' },
    { ar: 'كرش', dr: 'Kerch', fr: 'ventre', emoji: '🫃' }],
  [{ ar: 'سمك', dr: 'Smek', fr: 'poisson', emoji: '🐟' },
    { ar: 'كرسي', dr: 'Korsi', fr: 'chaise', emoji: '🪑' },
    { ar: 'كاس', dr: 'Kas', fr: 'verre', emoji: '🥛' }],
  [{ ar: 'رجل', dr: 'Rjel', fr: 'pied', emoji: '🦶' },
    { ar: 'كورة', dr: 'Kora', fr: 'ballon', emoji: '⚽' },
    { ar: 'حمار', dr: '7mar', fr: 'âne', emoji: '🫏' }],
  [{ ar: 'ليمون', dr: 'Limoun', fr: 'orange', emoji: '🍊' },
    { ar: 'كلب', dr: 'Kelb', fr: 'chien', emoji: '🐶' },
    { ar: 'جمل', dr: 'Jmel', fr: 'chameau', emoji: '🐫' }],
  [{ ar: 'فروج', dr: 'Ferrouj', fr: 'coq', emoji: '🐓' },
    { ar: 'تفاحة', dr: 'Teffa7a', fr: 'pomme', emoji: '🍎' },
    { ar: 'نيف', dr: 'Nif', fr: 'nez', emoji: '👃' }],
]);

// Arabe classique : prête, montrée seulement avec l'interrupteur ci-dessus.
export const CIBLES_ARABE = cibles('ar', [
  [{ ar: 'بيت', fr: 'maison', emoji: '🏠' },
    { ar: 'خبز', fr: 'pain', emoji: '🍞' },
    { ar: 'كلب', fr: 'chien', emoji: '🐶' }],
  [{ ar: 'موز', fr: 'banane', emoji: '🍌' },
    { ar: 'سمك', fr: 'poisson', emoji: '🐟' },
    { ar: 'قلم', fr: 'crayon', emoji: '✏️' }],
  [{ ar: 'تمساح', fr: 'crocodile', emoji: '🐊' },
    { ar: 'كتاب', fr: 'livre', emoji: '📘' },
    { ar: 'بيت', fr: 'maison', emoji: '🏠' }],
  [{ ar: 'كتاب', fr: 'livre', emoji: '📘' },
    { ar: 'سكر', fr: 'sucre', emoji: '' },
    { ar: 'ديك', fr: 'coq', emoji: '🐓' }],
  [{ ar: 'شمس', fr: 'soleil', emoji: '☀️' },
    { ar: 'مشط', fr: 'peigne', emoji: '🪮' },
    { ar: 'ريش', fr: 'plume', emoji: '🪶' }],
  [{ ar: 'سمك', fr: 'poisson', emoji: '🐟' },
    { ar: 'كرسي', fr: 'chaise', emoji: '🪑' },
    { ar: 'شمس', fr: 'soleil', emoji: '☀️' }],
  [{ ar: 'رمان', fr: 'grenade', emoji: '🔴' },
    { ar: 'كرة', fr: 'ballon', emoji: '⚽' },
    { ar: 'قمر', fr: 'lune', emoji: '🌙' }],
  [{ ar: 'ليمون', fr: 'citron', emoji: '🍋' },
    { ar: 'كلب', fr: 'chien', emoji: '🐶' },
    { ar: 'جمل', fr: 'chameau', emoji: '🐫' }],
  [{ ar: 'فراشة', fr: 'papillon', emoji: '🦋' },
    { ar: 'تفاحة', fr: 'pomme', emoji: '🍎' },
    { ar: 'خروف', fr: 'mouton', emoji: '🐑' }],
]);

// « Deux mots qui se ressemblent » (réponse 35) : une seule lettre change. mot = [lettres arabes, image, lettres latines, picto libre].
// En darija, ex-ortho.js ne montre qu'une paire dont les DEUX mots ont un son enregistré ; les autres arrivent toutes seules avec leurs sons.
// Ni la boue ni l'été n'ont leur propre dessin dans l'application : terre + eau, soleil + plage.
// Aziz a refusé le son de « طين » (23/12, 20:51) : dans un jeu où seule la première lettre change, il doit être juste. En darija, la paire attend le
// nouveau son. Quand il l'accepte, enlever le mot d'ici.
export const SONS_A_REFAIRE = new Set(['طين']);
export const PAIRES_AR = [
  ['ت/ط', ['تين', '🟣', 'tin', 'fig.svg'], ['طين', '🟫💧', 'ttin']],
  ['س/ص', ['سيف', '🗡️', 'sif'], ['صيف', '☀️🏖️', 'ssif']],
  ['ك/ق', ['كلب', '🐶', 'kelb'], ['قلب', '❤️', '9elb']],
];
