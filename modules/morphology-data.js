// morphology-data.js — tables statiques de conjugaison, d’accord et de genre (français, darija, arabe).
// v10.62 : tables sorties de morphology.js pour rester sous 800 lignes, sans changer une seule forme.
// Dépendances : aucune (données pures).
// API exportée : VERBS, COPULA_ETRE_FR, COPULA_AVOIR_FR, ADJECTIVES, NOUNS.
// État partagé : aucun.
// Journal erreurs : aucun (module de données).
// Tests : tools/test-lot2-langues.mjs, tools/test-amazigh-qa.mjs.

// ---------- 2. Table de conjugaison bilingue (Français + Darija latine + Darija arabe) ----------
export const VERBS = {
  manger: {
    cardId: 'c-actions-manger',
    infFr: 'manger', ppFr: 'mangé', auxFr: 'avoir',
    presFr: { '1s': 'mange', '3ms': 'mange', '3fs': 'mange' },
    subDr: { '1s': 'nakoul', '3ms': 'yakoul', '3fs': 'takoul' },
    subAr: { '1s': 'ناكل', '3ms': 'ياكل', '3fs': 'تاكل' },
    presDr: { '1s': 'kanakoul', '3ms': 'kayakoul', '3fs': 'katakoul' },
    presAr: { '1s': 'كناكل', '3ms': 'كياكل', '3fs': 'كتاكل' },
    pastDr: { '1s': 'klit', '3ms': 'kla', '3fs': 'klat' },
    pastAr: { '1s': 'كليت', '3ms': 'كلا', '3fs': 'كلات' },
  },
  boire: {
    cardId: 'c-actions-boire',
    infFr: 'boire', ppFr: 'bu', auxFr: 'avoir',
    presFr: { '1s': 'bois', '3ms': 'boit', '3fs': 'boit' },
    subDr: { '1s': 'nchreb', '3ms': 'ychreb', '3fs': 'tchreb' },
    subAr: { '1s': 'نشرب', '3ms': 'يشرب', '3fs': 'تشرب' },
    presDr: { '1s': 'kanchreb', '3ms': 'kaychreb', '3fs': 'katchreb' },
    presAr: { '1s': 'كنشرب', '3ms': 'كيشرب', '3fs': 'كتشرب' },
    pastDr: { '1s': 'chrebt', '3ms': 'chreb', '3fs': 'cherbat' },
    pastAr: { '1s': 'شربت', '3ms': 'شرب', '3fs': 'شربات' },
  },
  jouer: {
    cardId: 'c-actions-jouer',
    infFr: 'jouer', ppFr: 'joué', auxFr: 'avoir',
    presFr: { '1s': 'joue', '3ms': 'joue', '3fs': 'joue' },
    subDr: { '1s': 'nl3eb', '3ms': 'yl3eb', '3fs': 'tl3eb' },
    subAr: { '1s': 'نلعب', '3ms': 'يلعب', '3fs': 'تلعب' },
    presDr: { '1s': 'kanl3eb', '3ms': 'kayl3eb', '3fs': 'katl3eb' },
    presAr: { '1s': 'كنلعب', '3ms': 'كيلعب', '3fs': 'كتلعب' },
    pastDr: { '1s': 'l3ebt', '3ms': 'l3eb', '3fs': 'le3bat' },
    pastAr: { '1s': 'لعبت', '3ms': 'لعب', '3fs': 'لعبات' },
  },
  courir: {
    cardId: 'c-actions-courir',
    infFr: 'courir', ppFr: 'couru', auxFr: 'avoir',
    presFr: { '1s': 'cours', '3ms': 'court', '3fs': 'court' },
    subDr: { '1s': 'njri', '3ms': 'yjri', '3fs': 'tjri' },
    subAr: { '1s': 'نجري', '3ms': 'يجري', '3fs': 'تجري' },
    presDr: { '1s': 'kanjri', '3ms': 'kayjri', '3fs': 'katjri' },
    presAr: { '1s': 'كنجري', '3ms': 'كيجري', '3fs': 'كتجري' },
    pastDr: { '1s': 'jrit', '3ms': 'jra', '3fs': 'jrat' },
    pastAr: { '1s': 'جريت', '3ms': 'جرى', '3fs': 'جرات' },
  },
  donner: {
    cardId: 'c-actions-donner',
    infFr: 'donner', ppFr: 'donné', auxFr: 'avoir',
    presFr: { '1s': 'donne', '3ms': 'donne', '3fs': 'donne' },
    subDr: { '1s': 'n3ti', '3ms': 'y3ti', '3fs': 't3ti' },
    subAr: { '1s': 'نعطي', '3ms': 'يعطي', '3fs': 'تعطي' },
    presDr: { '1s': 'n3ti', '3ms': 'kay3ti', '3fs': 'kat3ti' },
    presAr: { '1s': 'نعطي', '3ms': 'كيعطي', '3fs': 'كتعطي' },
    pastDr: { '1s': '3tit', '3ms': '3ta', '3fs': '3tat' },
    pastAr: { '1s': 'عطيت', '3ms': 'عطى', '3fs': 'عطات' },
    // 11.07 (réponse 10) : la carte dit « عطيني », c'est une demande : « Donne-moi ». Les formes du dessus ne servent plus que si la famille
    // a écrit « نعطي ». moi : la personne qui donne à l'enfant, [français, latin, arabe], au passé, au futur et après « veut ».
    // كنعطي attend son enregistrement : « نعطي » à la place.
    demande: {
      fr: 'donne-moi', dr: '3tini', ar: 'عطيني', veux: 'que tu me donnes',
      moi: {
        past: { '1s': ["on m'a donné", '3tawni', 'عطاوني'], '3ms': ["m'a donné", '3tani', 'عطاني'], '3fs': ["m'a donné", '3tatni', 'عطاتني'] },
        future: { '3ms': ['va me donner', 'ghadi y3tini', 'غادي يعطيني'], '3fs': ['va me donner', 'ghada t3tini', 'غادة تعطيني'] },
        vouloir: { '1s': ['que tu me donnes', 't3tini', 'تعطيني'], '3ms': ['me donner', 'y3tini', 'يعطيني'], '3fs': ['me donner', 't3tini', 'تعطيني'] },
      },
    },
  },
  couper: {
    cardId: 'c-actions-couper',
    infFr: 'couper', ppFr: 'coupé', auxFr: 'avoir',
    presFr: { '1s': 'coupe', '3ms': 'coupe', '3fs': 'coupe' },
    subDr: { '1s': 'n9te3', '3ms': 'y9te3', '3fs': 't9te3' },
    subAr: { '1s': 'نقطع', '3ms': 'يقطع', '3fs': 'تقطع' },
    presDr: { '1s': 'kan9te3', '3ms': 'kay9te3', '3fs': 'kat9te3' },
    presAr: { '1s': 'كنقطع', '3ms': 'كيقطع', '3fs': 'كتقطع' },
    pastDr: { '1s': '9tte3t', '3ms': '9tte3', '3fs': '9ett3at' },
    pastAr: { '1s': 'قطعت', '3ms': 'قطع', '3fs': 'قطعات' },
  },
  sauter: {
    cardId: 'c-actions-sauter',
    infFr: 'sauter', ppFr: 'sauté', auxFr: 'avoir',
    presFr: { '1s': 'saute', '3ms': 'saute', '3fs': 'saute' },
    subDr: { '1s': 'nneqqez', '3ms': 'yneqqez', '3fs': 'tneqqez' },
    subAr: { '1s': 'ننقز', '3ms': 'ينقز', '3fs': 'تنقز' },
    presDr: { '1s': 'kanneqqez', '3ms': 'kayneqqez', '3fs': 'katneqqez' },
    presAr: { '1s': 'كننقز', '3ms': 'كينقز', '3fs': 'كتنقز' },
    pastDr: { '1s': 'neqqezt', '3ms': 'neqqez', '3fs': 'neqqzat' },
    pastAr: { '1s': 'نقزت', '3ms': 'نقز', '3fs': 'نقزات' },
  },
  laver: {
    cardId: 'c-actions-laver',
    infFr: 'laver', ppFr: 'lavé', auxFr: 'avoir',
    presFr: { '1s': 'lave', '3ms': 'lave', '3fs': 'lave' },
    subDr: { '1s': 'nghsel', '3ms': 'yghsel', '3fs': 'tghsel' },
    subAr: { '1s': 'نغسل', '3ms': 'يغسل', '3fs': 'تغسل' },
    presDr: { '1s': 'kanghsel', '3ms': 'kayghsel', '3fs': 'katghsel' },
    presAr: { '1s': 'كنغسل', '3ms': 'كيغسل', '3fs': 'كتغسل' },
    pastDr: { '1s': 'ghselt', '3ms': 'ghsel', '3fs': 'gheslat' },
    pastAr: { '1s': 'غسلت', '3ms': 'غسل', '3fs': 'غسلات' },
  },
  dessiner: {
    cardId: 'c-actions-dessiner',
    infFr: 'dessiner', ppFr: 'dessiné', auxFr: 'avoir',
    presFr: { '1s': 'dessine', '3ms': 'dessine', '3fs': 'dessine' },
    subDr: { '1s': 'nrsem', '3ms': 'yrsem', '3fs': 'trsem' },
    subAr: { '1s': 'نرسم', '3ms': 'يرسم', '3fs': 'ترسم' },
    presDr: { '1s': 'kanrsem', '3ms': 'kayrsem', '3fs': 'katrsem' },
    presAr: { '1s': 'كنرسم', '3ms': 'كيرسم', '3fs': 'كترسم' },
    pastDr: { '1s': 'rsemt', '3ms': 'rsem', '3fs': 'resmat' },
    pastAr: { '1s': 'رسمت', '3ms': 'رسم', '3fs': 'رسمات' },
  },
  ouvrir: {
    cardId: 'c-actions-ouvrir',
    infFr: 'ouvrir', ppFr: 'ouvert', auxFr: 'avoir',
    presFr: { '1s': 'ouvre', '3ms': 'ouvre', '3fs': 'ouvre' },
    subDr: { '1s': 'n7el', '3ms': 'y7el', '3fs': 't7el' },
    subAr: { '1s': 'نحل', '3ms': 'يحل', '3fs': 'تحل' },
    presDr: { '1s': 'kan7el', '3ms': 'kay7el', '3fs': 'kat7el' },
    presAr: { '1s': 'كنحل', '3ms': 'كيحل', '3fs': 'كتحل' },
    pastDr: { '1s': '7ellit', '3ms': '7el', '3fs': '7ellat' },
    pastAr: { '1s': 'حليت', '3ms': 'حل', '3fs': 'حلات' },
  },
  dormir: {
    cardId: 'c-actions-dormir',
    infFr: 'dormir', ppFr: 'dormi', auxFr: 'avoir',
    presFr: { '1s': 'dors', '3ms': 'dort', '3fs': 'dort' },
    subDr: { '1s': 'nn3es', '3ms': 'yn3es', '3fs': 'tn3es' },
    subAr: { '1s': 'ننعس', '3ms': 'ينعس', '3fs': 'تنعس' },
    presDr: { '1s': 'kann3es', '3ms': 'kayn3es', '3fs': 'katn3es' },
    presAr: { '1s': 'كننعس', '3ms': 'كينعس', '3fs': 'كتنعس' },
    pastDr: { '1s': 'n3est', '3ms': 'n3es', '3fs': 'ne3sat' },
    pastAr: { '1s': 'نعست', '3ms': 'نعس', '3fs': 'نعسات' },
  },
  changer: {
    cardId: 'c-besoins-changer',
    infFr: 'me changer', ppFr: 'changé', auxFr: 'avoir',
    presFr: { '1s': 'me change', '3ms': 'se change', '3fs': 'se change' },
    subDr: { '1s': 'nbeddel', '3ms': 'ybeddel', '3fs': 'tbeddel' },
    subAr: { '1s': 'نبدل', '3ms': 'يبدل', '3fs': 'تبدل' },
    presDr: { '1s': 'kanbeddel', '3ms': 'kaybeddel', '3fs': 'katbeddel' },
    presAr: { '1s': 'كنبدل', '3ms': 'كيبدل', '3fs': 'كتبدل' },
    pastDr: { '1s': 'beddelt', '3ms': 'beddel', '3fs': 'beddlat' },
    pastAr: { '1s': 'بدلت', '3ms': 'بدل', '3fs': 'بدلات' },
  },
  lire: {
    cardId: 'c-actions-lire',
    infFr: 'lire', ppFr: 'lu', auxFr: 'avoir',
    presFr: { '1s': 'lis', '3ms': 'lit', '3fs': 'lit' },
    subDr: { '1s': 'n9ra', '3ms': 'y9ra', '3fs': 't9ra' },
    subAr: { '1s': 'نقرا', '3ms': 'يقرا', '3fs': 'تقرا' },
    presDr: { '1s': 'kan9ra', '3ms': 'kay9ra', '3fs': 'kat9ra' },
    presAr: { '1s': 'كنقرا', '3ms': 'كيقرا', '3fs': 'كتقرا' },
    pastDr: { '1s': '9rit', '3ms': '9ra', '3fs': '9rat' },
    pastAr: { '1s': 'قريت', '3ms': 'قرا', '3fs': 'قرات' },
  },
  ecrire: {
    cardId: 'c-actions-ecrire',
    infFr: 'écrire', ppFr: 'écrit', auxFr: 'avoir',
    presFr: { '1s': 'écris', '3ms': 'écrit', '3fs': 'écrit' },
    subDr: { '1s': 'nkteb', '3ms': 'ykteb', '3fs': 'tkteb' },
    subAr: { '1s': 'نكتب', '3ms': 'يكتب', '3fs': 'تكتب' },
    presDr: { '1s': 'kankteb', '3ms': 'kaykteb', '3fs': 'katkteb' },
    presAr: { '1s': 'كنكتب', '3ms': 'كيكتب', '3fs': 'كتكتب' },
    pastDr: { '1s': 'ktebt', '3ms': 'kteb', '3fs': 'ketbat' },
    pastAr: { '1s': 'كتبت', '3ms': 'كتب', '3fs': 'كتبات' },
  },
  regarder: {
    cardId: 'c-actions-regarder',
    infFr: 'regarder', ppFr: 'regardé', auxFr: 'avoir',
    presFr: { '1s': 'regarde', '3ms': 'regarde', '3fs': 'regarde' },
    subDr: { '1s': 'nchouf', '3ms': 'ychouf', '3fs': 'tchouf' },
    subAr: { '1s': 'نشوف', '3ms': 'يشوف', '3fs': 'تشوف' },
    presDr: { '1s': 'kanchouf', '3ms': 'kaychouf', '3fs': 'katchouf' },
    presAr: { '1s': 'كنشوف', '3ms': 'كيشوف', '3fs': 'كتشوف' },
    pastDr: { '1s': 'cheft', '3ms': 'chaf', '3fs': 'chaft' },
    pastAr: { '1s': 'شفت', '3ms': 'شاف', '3fs': 'شافت' },
  },
  ecouter: {
    cardId: 'c-actions-ecouter',
    infFr: 'écouter', ppFr: 'écouté', auxFr: 'avoir',
    presFr: { '1s': 'écoute', '3ms': 'écoute', '3fs': 'écoute' },
    subDr: { '1s': 'nsme3', '3ms': 'ysme3', '3fs': 'tsme3' },
    subAr: { '1s': 'نسمع', '3ms': 'يسمع', '3fs': 'تسمع' },
    presDr: { '1s': 'kansme3', '3ms': 'kaysme3', '3fs': 'katsme3' },
    presAr: { '1s': 'كنسمع', '3ms': 'كيسمع', '3fs': 'كتسمع' },
    pastDr: { '1s': 'sme3t', '3ms': 'sme3', '3fs': 'sem3at' },
    pastAr: { '1s': 'سمعت', '3ms': 'سمع', '3fs': 'سمعات' },
  },
  aller: {
    cardId: null,
    infFr: 'aller', ppFr: 'allé', auxFr: 'être',
    presFr: { '1s': 'vais', '3ms': 'va', '3fs': 'va' },
    subDr: { '1s': 'nmchi', '3ms': 'ymchi', '3fs': 'tmchi' },
    subAr: { '1s': 'نمشي', '3ms': 'يمشي', '3fs': 'تمشي' },
    presDr: { '1s': 'kanmchi', '3ms': 'kaymchi', '3fs': 'katmchi' },
    presAr: { '1s': 'كنمشي', '3ms': 'كيمشي', '3fs': 'كتمشي' },
    pastDr: { '1s': 'mchit', '3ms': 'mcha', '3fs': 'mchat' },
    pastAr: { '1s': 'مشيت', '3ms': 'مشى', '3fs': 'مشات' },
  },
};


export const COPULA_ETRE_FR = {
  present: { '1s': 'suis', '3ms': 'est', '3fs': 'est' },
  past: { '1s': 'étais', '3ms': 'était', '3fs': 'était' },
  future: { '1s': 'serai', '3ms': 'sera', '3fs': 'sera' },
};

export const COPULA_AVOIR_FR = {
  present: { '1s': 'ai', '3ms': 'a', '3fs': 'a' },
  past: { '1s': 'avais', '3ms': 'avait', '3fs': 'avait' },
  future: { '1s': 'aurai', '3ms': 'aura', '3fs': 'aura' },
};

export const ADJECTIVES = {
  content: {
    fr: { m: 'content', f: 'contente' },
    auxType: 'etre',
    dr: { m: 'fer7an', f: 'fer7ana' },
    ar: { m: 'فرحان', f: 'فرحانة' },
  },
  triste: {
    fr: { m: 'triste', f: 'triste' },
    auxType: 'etre',
    dr: { m: 'hazine', f: 'hazina' },
    ar: { m: 'حزين', f: 'حزينة' },
  },
  'en-colere': {
    fr: { m: 'en colère', f: 'en colère' },
    auxType: 'etre',
    dr: { m: 'mqelle9', f: 'mqell9a' },
    ar: { m: 'مقلق', f: 'مقلقة' },
  },
  peur: {
    fr: { m: 'peur', f: 'peur' },
    auxType: 'avoir',
    dr: { m: 'khayef', f: 'khayfa' },
    ar: { m: 'خايف', f: 'خايفة' },
  },
  fatigue: {
    fr: { m: 'fatigué', f: 'fatiguée' },
    auxType: 'etre',
    dr: { m: '3eyyan', f: '3eyyana' },
    ar: { m: 'عيان', f: 'عيانة' },
  },
  fier: {
    fr: { m: 'fier', f: 'fière' },
    auxType: 'etre',
    dr: { m: 'fakhour', f: 'fakhoura' },
    ar: { m: 'فخور', f: 'فخورة' },
  },
  grand: { fr: { m: 'grand', f: 'grande' }, dr: { m: 'kbir', f: 'kbira' }, ar: { m: 'كبير', f: 'كبيرة' } },
  petit: { fr: { m: 'petit', f: 'petite' }, dr: { m: 'sghir', f: 'sghira' }, ar: { m: 'صغير', f: 'صغيرة' } },
  rouge: { fr: { m: 'rouge', f: 'rouge' }, dr: { m: '7mer', f: '7emra' }, ar: { m: 'حمر', f: 'حمرا' } },
  bleu: { fr: { m: 'bleu', f: 'bleue' }, dr: { m: 'zre9', f: 'zer9a' }, ar: { m: 'زرق', f: 'زرقا' } },
  jaune: { fr: { m: 'jaune', f: 'jaune' }, dr: { m: 'sfer', f: 'sefra' }, ar: { m: 'صفر', f: 'صفرا' } },
  vert: { fr: { m: 'vert', f: 'verte' }, dr: { m: 'khder', f: 'khedra' }, ar: { m: 'خضر', f: 'خضرا' } },
  chaud: { fr: { m: 'chaud', f: 'chaude' }, dr: { m: 'skhoun', f: 'skhouna' }, ar: { m: 'سخون', f: 'سخونة' } },
  froid: { fr: { m: 'froid', f: 'froide' }, dr: { m: 'bared', f: 'barda' }, ar: { m: 'بارد', f: 'باردة' } },
  rond: { fr: { m: 'rond', f: 'ronde' }, dr: { m: 'mdewwer', f: 'mdewwra' }, ar: { m: 'مدور', f: 'مدورة' } },
};

// ---------- 4. Genre et déterminants des noms (Aliments, Boissons, Jouets, Lieux) ----------
// 11.07 (réponse 15) : gender est le genre français. genreDr : le genre du mot darija quand il est différent (« الما بارد », « الكورة حمرا »).
// defDr, defAr : le mot avec « ال », sans « ب » ni « ل » (« الدار كبيرة », « الكورة حمرا »). Sans eux, le mot de la carte.
export const NOUNS = {
  pain: { gender: 'm', partFr: 'du pain', defFr: 'le pain', dr: 'l-khobz', ar: 'الخبز', impliedVerb: 'manger' },
  pomme: { gender: 'f', partFr: 'une pomme', defFr: 'la pomme', dr: 'teffa7a', ar: 'تفاحة', defDr: 't-teffa7a', defAr: 'التفاحة', impliedVerb: 'manger' },
  banane: { gender: 'f', partFr: 'une banane', defFr: 'la banane', dr: 'banana', ar: 'بنانة', defDr: 'l-banana', defAr: 'البنانة', impliedVerb: 'manger' },
  gateau: { gender: 'm', partFr: 'du gâteau', defFr: 'le gâteau', dr: 'l-gato', ar: 'الگاطو', impliedVerb: 'manger' },
  yaourt: { gender: 'm', partFr: 'un yaourt', defFr: 'le yaourt', dr: 'danone', ar: 'دانون', impliedVerb: 'manger' },
  riz: { gender: 'm', partFr: 'du riz', defFr: 'le riz', dr: 'r-rouz', ar: 'الروز', impliedVerb: 'manger' },
  biscuit: { gender: 'm', partFr: 'un biscuit', defFr: 'le biscuit', dr: 'biskwi', ar: 'بيسكوي', impliedVerb: 'manger' },
  '-uf': { gender: 'm', genreDr: 'f', partFr: 'un œuf', defFr: "l'œuf", dr: 'bida', ar: 'بيضة', defDr: 'l-bida', defAr: 'البيضة', impliedVerb: 'manger' },
  oeuf: { gender: 'm', genreDr: 'f', partFr: 'un œuf', defFr: "l'œuf", dr: 'bida', ar: 'بيضة', defDr: 'l-bida', defAr: 'البيضة', impliedVerb: 'manger' },
  chips: { gender: 'f', genreDr: 'm', partFr: 'des chips', defFr: 'les chips', dr: 'chips', ar: 'شيبس', impliedVerb: 'manger' },
  fromage: { gender: 'm', partFr: 'du fromage', defFr: 'le fromage', dr: 'l-frmaj', ar: 'الفرماج', impliedVerb: 'manger' },
  pancake: { gender: 'm', partFr: 'un pancake', defFr: 'le pancake', dr: 'pancake', ar: 'بانكيك', impliedVerb: 'manger' },
  mcdo: { gender: 'm', partFr: 'McDo', defFr: 'McDo', dr: 'makdo', ar: 'ماكدو', impliedVerb: 'manger' },
  eau: { gender: 'f', genreDr: 'm', partFr: "de l'eau", defFr: "l'eau", dr: 'l-ma', ar: 'الما', impliedVerb: 'boire' },
  lait: { gender: 'm', partFr: 'du lait', defFr: 'le lait', dr: 'l-7lib', ar: 'الحليب', impliedVerb: 'boire' },
  jus: { gender: 'm', partFr: 'du jus', defFr: 'le jus', dr: 'l-3assir', ar: 'العصير', impliedVerb: 'boire' },
  'coca-cola': { gender: 'm', genreDr: 'f', partFr: 'du Coca', defFr: 'le Coca', dr: 'koka', ar: 'كوكا', impliedVerb: 'boire' },
  trampoline: { gender: 'm', partFr: 'du trampoline', locFr: 'au trampoline', dr: 'f trampoline', ar: 'ف الترامبولين', defDr: 'trampoline', defAr: 'الترامبولين', impliedVerb: 'jouer' },
  ballon: { gender: 'm', genreDr: 'f', partFr: 'le ballon', locFr: 'au ballon', dr: 'b l-kora', ar: 'بالكورة', defDr: 'l-kora', defAr: 'الكورة', impliedVerb: 'jouer' },
  tablette: { gender: 'f', partFr: 'la tablette', locFr: 'à la tablette', dr: 'f t-tablette', ar: 'ف الطابليط', defDr: 't-tablette', defAr: 'الطابليط', impliedVerb: 'jouer' },
  'dessin-anime': { gender: 'm', genreDr: 'f', partFr: 'le dessin animé', defFr: 'le dessin animé', dr: 'r-rassoum', ar: 'الرسوم', impliedVerb: 'regarder' },
  poupee: { gender: 'f', partFr: 'la poupée', locFr: 'à la poupée', dr: 'b l-mounika', ar: 'بالمونيكا', defDr: 'l-mounika', defAr: 'المونيكا', impliedVerb: 'jouer' },
  musique: { gender: 'f', partFr: 'de la musique', defFr: 'la musique', dr: 'l-mousi9a', ar: 'الموسيقى', impliedVerb: 'ecouter' },
  balancoire: { gender: 'f', partFr: 'de la balançoire', locFr: 'à la balançoire', dr: 'f t-teyacha', ar: 'ف الطياشة', defDr: 't-teyacha', defAr: 'الطياشة', impliedVerb: 'jouer' },
  dehors: { gender: 'm', partFr: 'dehors', locFr: 'dehors', dr: 'berra', ar: 'برا', impliedVerb: 'aller' },
  maison: { gender: 'f', partFr: 'la maison', locFr: 'à la maison', dr: 'l-dar', ar: 'لدار', defDr: 'd-dar', defAr: 'الدار', impliedVerb: 'aller' },
  voiture: { gender: 'f', partFr: 'la voiture', locFr: 'en voiture', dr: 'f t-tomobil', ar: 'ف الطوموبيل', defDr: 't-tomobil', defAr: 'الطوموبيل', impliedVerb: 'aller' },
  parc: { gender: 'm', genreDr: 'f', partFr: 'le parc', locFr: 'au parc', dr: 'l-jarda', ar: 'للجردة', defDr: 'l-jarda', defAr: 'الجردة', impliedVerb: 'aller' },
  ecole: { gender: 'f', partFr: "l'école", locFr: "à l'école", dr: 'l-madrasa', ar: 'للمدرسة', defDr: 'l-madrasa', defAr: 'المدرسة', impliedVerb: 'aller' },
  bain: { gender: 'm', partFr: 'un bain', locFr: 'au bain', dr: 'l-7ammam', ar: 'للحمام', defDr: 'l-7ammam', defAr: 'الحمام', impliedVerb: 'aller' },
};

// ---------- 4 bis. v10.7 : conjugaison amazighe (shi, tzm, rif, zgh) — déplacée de morphology.js (Lot 17, LCode-03).
export const AMAZIGH_SUBJECTS = {
  'c-personnes-moi': {
    shi: { lat: 'Nekk', tif: 'ⵏⴽⴽ' }, tzm: { lat: 'Nekk', tif: 'ⵏⴽⴽ' },
    rif: { lat: 'Nečč', tif: 'ⵏⵛⵛ' }, zgh: { lat: 'Nekk', tif: 'ⵏⴽⴽ' },
  },
  'c-personnes-papa': {
    shi: { lat: 'Baba', tif: 'ⴱⴰⴱⴰ' }, tzm: { lat: 'Baba', tif: 'ⴱⴰⴱⴰ' },
    rif: { lat: 'Baba', tif: 'ⴱⴰⴱⴰ' }, zgh: { lat: 'Baba', tif: 'ⴱⴰⴱⴰ' },
  },
  'c-personnes-papi': {
    shi: { lat: 'Jddi', tif: 'ⵊⴷⴷⵉ' }, tzm: { lat: 'Jeddi', tif: 'ⵊⴷⴷⵉ' },
    rif: { lat: 'Jeddi', tif: 'ⵊⴷⴷⵉ' }, zgh: { lat: 'Jddi', tif: 'ⵊⴷⴷⵉ' },
  },
  'c-personnes-maman': {
    shi: { lat: 'Immi', tif: 'ⵉⵎⵎⵉ' }, tzm: { lat: 'Imma', tif: 'ⵉⵎⵎⴰ' },
    rif: { lat: 'Yemma', tif: 'ⵢⵎⵎⴰ' }, zgh: { lat: 'Imma', tif: 'ⵉⵎⵎⴰ' },
  },
  'c-personnes-mamie': {
    shi: { lat: 'Jdda', tif: 'ⵊⴷⴷⴰ' }, tzm: { lat: 'Ḥenna', tif: 'ⵃⵏⵏⴰ' },
    rif: { lat: 'Ḥenna', tif: 'ⵃⵏⵏⴰ' }, zgh: { lat: 'Jdda', tif: 'ⵊⴷⴷⴰ' },
  },
  'c-personnes-maitresse': {
    shi: { lat: 'Taselmadt', tif: 'ⵜⴰⵙⵍⵎⴰⴷⵜ' }, tzm: { lat: 'Taselmadt', tif: 'ⵜⴰⵙⵍⵎⴰⴷⵜ' },
    rif: { lat: 'Taselmadt', tif: 'ⵜⴰⵙⵍⵎⴰⴷⵜ' }, zgh: { lat: 'Taselmadt', tif: 'ⵜⴰⵙⵍⵎⴰⴷⵜ' },
  },
};

export const AMAZIGH_VERBS = {
  manger: {
    aor: { '1s': ['ččeɣ', 'ⵛⵛⵖ'], '3ms': ['ičč', 'ⵉⵛⵛ'], '3fs': ['tečč', 'ⵜⵛⵛ'] },
    pres: {
      shi: { '1s': ['ar tetteɣ', 'ⴰⵔ ⵜⵜⵜⵖ'], '3ms': ['ar itett', 'ⴰⵔ ⵉⵜⵜⵜ'], '3fs': ['ar tett', 'ⴰⵔ ⵜⵜⵜ'] },
      tzm: { '1s': ['da tetteɣ', 'ⴷⴰ ⵜⵜⵜⵖ'], '3ms': ['da itett', 'ⴷⴰ ⵉⵜⵜⵜ'], '3fs': ['da tett', 'ⴷⴰ ⵜⵜⵜ'] },
      rif: { '1s': ['tetteɣ', 'ⵜⵜⵜⵖ'], '3ms': ['itett', 'ⵉⵜⵜⵜ'], '3fs': ['tett', 'ⵜⵜⵜ'] },
      zgh: { '1s': ['ar tetteɣ', 'ⴰⵔ ⵜⵜⵜⵖ'], '3ms': ['ar itett', 'ⴰⵔ ⵉⵜⵜⵜ'], '3fs': ['ar tett', 'ⴰⵔ ⵜⵜⵜ'] },
    },
    past: { '1s': ['ččiɣ', 'ⵛⵛⵉⵖ'], '3ms': ['ičča', 'ⵉⵛⵛⴰ'], '3fs': ['tečča', 'ⵜⵛⵛⴰ'] },
  },
  boire: {
    aor: { '1s': ['suɣ', 'ⵙⵓⵖ'], '3ms': ['isu', 'ⵉⵙⵓ'], '3fs': ['tsu', 'ⵜⵙⵓ'] },
    aorRif: { '1s': ['sweɣ', 'ⵙⵡⵖ'], '3ms': ['isw', 'ⵉⵙⵡ'], '3fs': ['tesw', 'ⵜⵙⵡ'] },
    pres: {
      shi: { '1s': ['ar ssaɣ', 'ⴰⵔ ⵙⵙⴰⵖ'], '3ms': ['ar issa', 'ⴰⵔ ⵉⵙⵙⴰ'], '3fs': ['ar tssa', 'ⴰⵔ ⵜⵙⵙⴰ'] },
      tzm: { '1s': ['da ssaɣ', 'ⴷⴰ ⵙⵙⴰⵖ'], '3ms': ['da issa', 'ⴷⴰ ⵉⵙⵙⴰ'], '3fs': ['da tssa', 'ⴷⴰ ⵜⵙⵙⴰ'] },
      rif: { '1s': ['sesseɣ', 'ⵙⵙⵙⵖ'], '3ms': ['isess', 'ⵉⵙⵙⵙ'], '3fs': ['tsess', 'ⵜⵙⵙⵙ'] },
      zgh: { '1s': ['ar ssaɣ', 'ⴰⵔ ⵙⵙⴰⵖ'], '3ms': ['ar issa', 'ⴰⵔ ⵉⵙⵙⴰ'], '3fs': ['ar tssa', 'ⴰⵔ ⵜⵙⵙⴰ'] },
    },
    past: { '1s': ['swiɣ', 'ⵙⵡⵉⵖ'], '3ms': ['iswa', 'ⵉⵙⵡⴰ'], '3fs': ['teswa', 'ⵜⵙⵡⴰ'] },
  },
  jouer: {
    aor: { '1s': ['urarɣ', 'ⵓⵔⴰⵔⵖ'], '3ms': ['yurar', 'ⵢⵓⵔⴰⵔ'], '3fs': ['turar', 'ⵜⵓⵔⴰⵔ'] },
    aorRif: { '1s': ['irarɣ', 'ⵉⵔⴰⵔⵖ'], '3ms': ['yirar', 'ⵢⵉⵔⴰⵔ'], '3fs': ['tirar', 'ⵜⵉⵔⴰⵔ'] },
    pres: {
      shi: { '1s': ['ar tturarɣ', 'ⴰⵔ ⵜⵜⵓⵔⴰⵔⵖ'], '3ms': ['ar itturar', 'ⴰⵔ ⵉⵜⵜⵓⵔⴰⵔ'], '3fs': ['ar tturar', 'ⴰⵔ ⵜⵜⵓⵔⴰⵔ'] },
      tzm: { '1s': ['da tturarɣ', 'ⴷⴰ ⵜⵜⵓⵔⴰⵔⵖ'], '3ms': ['da itturar', 'ⴷⴰ ⵉⵜⵜⵓⵔⴰⵔ'], '3fs': ['da tturar', 'ⴷⴰ ⵜⵜⵓⵔⴰⵔ'] },
      rif: { '1s': ['ttirareɣ', 'ⵜⵜⵉⵔⴰⵔⵖ'], '3ms': ['ittirir', 'ⵉⵜⵜⵉⵔⵉⵔ'], '3fs': ['ttirir', 'ⵜⵜⵉⵔⵉⵔ'] },
      zgh: { '1s': ['ar tturarɣ', 'ⴰⵔ ⵜⵜⵓⵔⴰⵔⵖ'], '3ms': ['ar itturar', 'ⴰⵔ ⵉⵜⵜⵓⵔⴰⵔ'], '3fs': ['ar tturar', 'ⴰⵔ ⵜⵜⵓⵔⴰⵔ'] },
    },
    past: { '1s': ['urarɣ', 'ⵓⵔⴰⵔⵖ'], '3ms': ['yurar', 'ⵢⵓⵔⴰⵔ'], '3fs': ['turar', 'ⵜⵓⵔⴰⵔ'] },
  },
  aller: {
    aor: { '1s': ['dduɣ', 'ⴷⴷⵓⵖ'], '3ms': ['iddu', 'ⵉⴷⴷⵓ'], '3fs': ['tddu', 'ⵜⴷⴷⵓ'] },
    aorRif: { '1s': ['raḥeɣ', 'ⵔⴰⵃⵖ'], '3ms': ['iraḥ', 'ⵉⵔⴰⵃ'], '3fs': ['traḥ', 'ⵜⵔⴰⵃ'] },
    pres: {
      shi: { '1s': ['ar ttduɣ', 'ⴰⵔ ⵜⵜⴷⵓⵖ'], '3ms': ['ar ittdu', 'ⴰⵔ ⵉⵜⵜⴷⵓ'], '3fs': ['ar ttdu', 'ⴰⵔ ⵜⵜⴷⵓ'] },
      tzm: { '1s': ['da ttdduɣ', 'ⴷⴰ ⵜⵜⴷⴷⵓⵖ'], '3ms': ['da ittddu', 'ⴷⴰ ⵉⵜⵜⴷⴷⵓ'], '3fs': ['da ttddu', 'ⴷⴰ ⵜⵜⴷⴷⵓ'] },
      rif: { '1s': ['traḥeɣ', 'ⵜⵔⴰⵃⵖ'], '3ms': ['itraḥ', 'ⵉⵜⵔⴰⵃ'], '3fs': ['traḥ', 'ⵜⵔⴰⵃ'] },
      zgh: { '1s': ['ar ttduɣ', 'ⴰⵔ ⵜⵜⴷⵓⵖ'], '3ms': ['ar ittdu', 'ⴰⵔ ⵉⵜⵜⴷⵓ'], '3fs': ['ar ttdu', 'ⴰⵔ ⵜⵜⴷⵓ'] },
    },
    past: { '1s': ['ddiɣ', 'ⴷⴷⵉⵖ'], '3ms': ['idda', 'ⵉⴷⴷⴰ'], '3fs': ['tdda', 'ⵜⴷⴷⴰ'] },
  },
  courir: {
    aor: { '1s': ['azzelɣ', 'ⴰⵣⵣⵍⵖ'], '3ms': ['yazzel', 'ⵢⴰⵣⵣⵍ'], '3fs': ['tazzel', 'ⵜⴰⵣⵣⵍ'] },
    past: { '1s': ['uzzelɣ', 'ⵓⵣⵣⵍⵖ'], '3ms': ['yuzzel', 'ⵢⵓⵣⵣⵍ'], '3fs': ['tuzzel', 'ⵜⵓⵣⵣⵍ'] },
  },
  dormir: {
    aor: { '1s': ['genɣ', 'ⴳⵏⵖ'], '3ms': ['igen', 'ⵉⴳⵏ'], '3fs': ['tgen', 'ⵜⴳⵏ'] },
    aorRif: { '1s': ['ṭṭṣeɣ', 'ⵟⵟⵚⵖ'], '3ms': ['iṭṭeṣ', 'ⵉⵟⵟⵚ'], '3fs': ['tṭṭeṣ', 'ⵜⵟⵟⵚ'] },
    past: { '1s': ['genɣ', 'ⴳⵏⵖ'], '3ms': ['igen', 'ⵉⴳⵏ'], '3fs': ['tgen', 'ⵜⴳⵏ'] },
  },
  laver: {
    aor: { '1s': ['ssirdɣ', 'ⵙⵙⵉⵔⴷⵖ'], '3ms': ['issird', 'ⵉⵙⵙⵉⵔⴷ'], '3fs': ['tssird', 'ⵜⵙⵙⵉⵔⴷ'] },
    past: { '1s': ['ssardɣ', 'ⵙⵙⴰⵔⴷⵖ'], '3ms': ['issard', 'ⵉⵙⵙⴰⵔⴷ'], '3fs': ['tssard', 'ⵜⵙⵙⴰⵔⴷ'] },
  },
  lire: {
    aor: { '1s': ['ɣerɣ', 'ⵖⵔⵖ'], '3ms': ['iɣer', 'ⵉⵖⵔ'], '3fs': ['tɣer', 'ⵜⵖⵔ'] },
    past: { '1s': ['ɣriɣ', 'ⵖⵔⵉⵖ'], '3ms': ['iɣra', 'ⵉⵖⵔⴰ'], '3fs': ['tɣra', 'ⵜⵖⵔⴰ'] },
  },
  ecrire: {
    aor: { '1s': ['aruɣ', 'ⴰⵔⵓⵖ'], '3ms': ['yaru', 'ⵢⴰⵔⵓ'], '3fs': ['taru', 'ⵜⴰⵔⵓ'] },
    past: { '1s': ['uriɣ', 'ⵓⵔⵉⵖ'], '3ms': ['yura', 'ⵢⵓⵔⴰ'], '3fs': ['tura', 'ⵜⵓⵔⴰ'] },
  },
  regarder: {
    aor: { '1s': ['smmeqelɣ', 'ⵙⵎⵎⵇⵍⵖ'], '3ms': ['ismmeqel', 'ⵉⵙⵎⵎⵇⵍ'], '3fs': ['tsmmeqel', 'ⵜⵙⵎⵎⵇⵍ'] },
    aorRif: { '1s': ['xzerɣ', 'ⵅⵣⵔⵖ'], '3ms': ['ixzer', 'ⵉⵅⵣⵔ'], '3fs': ['txzer', 'ⵜⵅⵣⵔ'] },
    past: { '1s': ['smmeqelɣ', 'ⵙⵎⵎⵇⵍⵖ'], '3ms': ['ismmeqel', 'ⵉⵙⵎⵎⵇⵍ'], '3fs': ['tsmmeqel', 'ⵜⵙⵎⵎⵇⵍ'] },
  },
  ecouter: {
    aor: { '1s': ['sfeldɣ', 'ⵙⴼⵍⴷⵖ'], '3ms': ['isfeld', 'ⵉⵙⴼⵍⴷ'], '3fs': ['tsfeld', 'ⵜⵙⴼⵍⴷ'] },
    aorRif: { '1s': ['selɣ', 'ⵙⵍⵖ'], '3ms': ['isel', 'ⵉⵙⵍ'], '3fs': ['tsel', 'ⵜⵙⵍ'] },
    past: { '1s': ['sfeldɣ', 'ⵙⴼⵍⴷⵖ'], '3ms': ['isfeld', 'ⵉⵙⴼⵍⴷ'], '3fs': ['tsfeld', 'ⵜⵙⴼⵍⴷ'] },
  },
};
