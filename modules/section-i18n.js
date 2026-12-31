// section-i18n.js — textes des espaces Jeux, Ma journée, Émotions et Cabinet, dans les 11 langues de l'application.
// v10.62 : en-tête LCode-20 ajouté (Lot 17). Lot AL (A19-46) : en-tête remis à jour.
// Dépendances : languages.js, texte-dit.js, accord-enfant.js, section-i18n-dr.js, section-i18n-dr-ar.js, section-i18n-ar.js, section-i18n-monde.js, i18n-en.js, i18n-es.js, i18n-de.js, i18n-it.js…
// API exportée : goalTitle, tx, sectionLabel, routineLabel, emotionLabel, situationLabel, storyLabel, routineText, themeText, setActiveLang…
// État partagé : la langue active (activeLang).
// Journal erreurs : aucun.
// Tests : tools/test-i18n.mjs, tools/test-i18n-ar.mjs, tools/test-i18n-world.mjs, tools/test-lot-al-a19.mjs.
// La darija a deux écritures : lettres arabes par défaut (la voix arabe lit ce qui s'affiche), lettres
// latines si le parent les préfère (Réglages parent → Écriture darija).
// Tables générées hors ligne : section-i18n-dr.js (latin), section-i18n-dr-ar.js (darija en lettres arabes) et
// section-i18n-ar.js (arabe) par tools/gen-darija-i18n.mjs ; i18n-en.js, i18n-es.js… par tools/gen-world-i18n.mjs.
// Les tables sont lues par nom (« TX_DRA », « GOAL_AR »…) : une langue qui en manque une reste
// silencieuse plutôt que de casser l'ouverture de l'application.
import { getDarijaScript } from './languages.js';
import { displayWord } from './word-lang.js';
import { bout, noter } from './texte-dit.js'; // Lot AL (A03-30, A03-31) : la voix saura dans quelle langue est le texte rendu
import * as DR_LATIN from './section-i18n-dr.js';
import * as DR_ARABE from './section-i18n-dr-ar.js';
import * as ARABE from './section-i18n-ar.js';
// v10.28 : langues du monde, générées par tools/gen-world-i18n.mjs (OpenAI, sur le PC).
import * as EN from './i18n-en.js';
import * as ES from './i18n-es.js';
import * as DE from './i18n-de.js';
import * as IT from './i18n-it.js';
import * as PT from './i18n-pt.js';
import * as NL from './i18n-nl.js';
import * as TR from './i18n-tr.js';
import * as ZH from './i18n-zh.js';
import { accordEcran, accordEmotionDarija } from './accord-enfant.js'; // 11.07 (réponse 25)
import { exMonde } from './section-i18n-monde.js'; // Lot AL (A14-11) : consignes d'exercice dans les langues du monde

const TX = {
  fr: {
    home: '🏠 Accueil',
    back: '← Retour',
    starsOfFive: '{n} étoile{s} sur 5',
    loading: 'Chargement…',
    childPlaceholder: 'Mon enfant',
    // Lot AL (A19-42) : écrits et traduits, mais montrés nulle part aujourd'hui : languagesCount, gamesParentHint, orthoSub, orthoKid, peiHeading, nextHeading, daySub, adultsOnly.
    languagesCount: '{n} langues',
    adultLocked: '🔒 Avec un adulte',
    gamesTitle: '🎮 Les jeux pour {name}',
    gamesParentHint: 'Pour l’adulte : choisissez l’intervenant et le lieu, puis un jeu.',
    orthoTitle: 'Atelier Orthophonie',
    orthoSub: 'Articulation, phrases, situations, sons',
    orthoKid: '🔒 Avec un adulte',
    hygieneTitle: 'Pôle Hygiène & Soins (10 routines)',
    hygieneSub: 'Douche, ongles, shampoing, dents, mains, visage, nez, coiffure, wudu',
    peiHeading: '🎯 PEI 3 mois (objectifs prioritaires)',
    nextHeading: '🚀 Prochains niveaux ABA (ABLLS-R complet)',
    noGames: 'Aucun jeu en cours ici. Touchez « Voir tous les jeux ».',
    onlyInProgress: '🔄 Voir seulement les jeux en cours',
    allGames: '📋 Voir tous les jeux',
    levelBadge: 'Niv. {n}/1000',
    criterion: 'Critère : {text}',
    statusDone: '✅ Atteint',
    statusDoneOn: '✅ Atteint le {date}',
    statusConsolidate: 'à consolider',
    statusProgress: '🔄 En cours',
    statusTodo: '○ À commencer',
    exerciseUnavailable: 'Exercice indisponible : {msg}',
    dayTitle: '📅 Ma journée · {name}',
    daySub: 'Ma routine quotidienne : je coche chaque étape.',
    modeSteps: '📋 Pas à pas',
    modeFirstThen: '➡️ Maintenant / Ensuite',
    modeWait: '⏳ J’attends / Calme',
    starsTodayTitle: 'Étoiles gagnées aujourd’hui',
    waitFor: '⏳ J’attends :',
    waitedCalm: '🌟 J’ai bien attendu calme !',
    waitingChoose: '🧘 Pendant que j’attends, je peux choisir :',
    breathText: 'J’inspire doucement… je souffle doucement…',
    countHint: 'Touche chaque chiffre en comptant calme :',
    now: 'Maintenant',
    then: 'Ensuite',
    finished: '✅ J’ai fini !',
    allDone: 'Bravo, tout est fini !',
    noSteps: 'Aucune étape : ajoutez-en dans « ✏️ Modifier les routines ».',
    nextCheck: 'Prochaine coche :',
    alone: '✅ Sans aide',
    withPrompt: '👉 Avec rappel',
    adultChoice: '🔓 Pour l’adulte (adaptation sans frustration)',
    chipChange: '🔀 Changement',
    insteadOf: '🔄 Au lieu de : {text}',
    smallSteps: '👆 petites étapes',
    replace: '🔄 Remplacer',
    notToday: '🙈 Pas aujourd’hui',
    annulled: 'Annulé',
    restoreStep: '↩ Rétablir',
    launchTimer: '▶ Lancer le sablier',
    timeNext: '🌟 C’est l’heure de passer à la suite',
    touchSub: 'Touche chaque petite étape quand elle est faite.',
    otherActivities: '⏳ Autres activités de la journée (sablier, repas, classe, toilettes)',
    tip: '💡 Astuce : sur chaque ligne ci-dessus, touchez « 🔄 Remplacer » (ex. remplacer la plage par le parc ou un jeu à la maison) ou « 🙈 Pas aujourd’hui » avant de montrer le planning à l’enfant.',
    addSurprise: '🔀 Ajouter un imprévu / Surprise',
    editRoutine: '✏️ Modifier toute la routine',
    printBoard: '🖨️ Imprimer le tableau MATIN / SOIR',
    alreadyRead: '📖 Je sais déjà lire :',
    imageText: '🖼️ Image + texte',
    imageFaded: '🌫️ Image estompée',
    textOnly: '🔤 Texte seul',
    loadingPlanning: 'Chargement du planning…',
    planningUnavailable: 'Planning indisponible : {msg}',
    routineMorning: 'Matin',
    routineEvening: 'Soir',
    routineSchool: 'Journée d’école',
    routineWeekend: 'Week-end en famille',
    emotionsTitle: '😊 Mes émotions et ma famille',
    studioTitle: 'Studio des émotions',
    storiesTitle: 'Mes histoires',
    photosTitle: 'Nos vraies photos',
    adultsOnly: '🔒 adultes',
    studioShow: '👉 Montre l’émotion',
    studioLife: '🏠 Dans la vie',
    studioMirror: '🪞 Miroir magique',
    facesTitle: 'Les visages',
    facesSub: 'Regarde et montre le même visage',
    showMeShort: 'MONTRE',
    withAdult: 'avec un adulte',
    familyPhotos: 'photos de la famille',
    showMe: 'Montre-moi : {word}',
    howFeels: 'Comment se sent l’enfant ?',
    adultText: 'Texte pour l’adulte',
    again: '➜ Encore',
    photosStay: 'Les photos restent dans ce téléphone.',
    cameraDenied: 'Caméra refusée ou absente. Autorisez-la dans les réglages du téléphone.',
    openMirror: '🪞 Ouvrir le miroir',
    takePhoto: '📸 Prendre la photo',
    backToDrawing: '↺ Revenir au dessin',
    mirrorPhoto: 'C’est la photo de « {word} » !',
    storiesIntro: 'Des petites histoires pour préparer {name} à ce qui va se passer.',
    allStories: '← Toutes les histoires',
    nextPage: '▶ Page suivante',
    storyFinished: '🌟 Fini !',
    storyFinishedPraise: 'Bravo ! Tu as lu toute l’histoire.',
    photoHint: '📸 Mode parent : touchez le petit 📷 d’une image pour mettre une vraie photo.',
    restoreToday: '↺ Rétablir les étapes d’aujourd’hui',
    doneAria: 'Fait',
    checkAria: 'Cocher',
    pickSay: 'Choisis un autocollant.',
    stickerGoes: 'Il va dans ton jardin !',
    gardenSee: 'Voir mon jardin',
    continue: 'Continuer',
    fiveStars: 'Bravo ! 5 étoiles',
    friendOffer: '{name} t’offre un autocollant.',
    gardenTitle: 'Mon jardin',
    close: 'Fermer',
    gardenEmpty: 'Gagne 5 étoiles pour ton premier autocollant.',
    gardenStats: '{total} étoile{s} gagnée{s} en tout.',
    friendListen: '🔊 Touche {name} pour écouter',
    friendWon: '🌟 Bravo ! Tu as gagné l’autocollant de {name} {species}',
    listenName: '🔊 Écouter {name}',
    openAlbum: '📒 Ouvrir mon Album des Amis',
    albumTitle: '📒 L’Album des Amis ({n} / {total})',
    albumLocked: 'Fais une activité dans cet espace pour réveiller cet ami !',
    albumNote: 'Touchez un ami débloqué pour l’écouter parler en français ou en darija. Aucun point, aucun chrono : chaque mission complétée réveille un ami !',
    startTimer: '▶ Commencer',
    pauseTimer: '⏸ Pause',
    resumeTimer: '▶ Reprendre',
    giveStar: '⭐ Donner une étoile',
    won: 'Bravo, tu as gagné !',
    sessionStartFirst: 'Lancez le timer avant de terminer la séance.',
    sessionValidSpeak: 'Bravo, belle séance !',
    sessionDoneSpeak: 'Merci, la séance est finie.',
    sessionValidText: 'Séance valide enregistrée : {min} min sans rupture. ✅',
    sessionDoneText: 'Séance enregistrée : {min} min, {ruptures} rupture(s). Il faut 10 min sans rupture pour la valider.',
    sessionShortText: 'Séance faite et enregistrée : {min} min sans rupture. Pour l’objectif, il faut 10 min.',
    ruptureBtn: '⚠️ Rupture / opposition',
    rupturesLabel: 'Ruptures : ',
    finishSession: '✔ Terminer et enregistrer la séance',
    // v10.23 (pépites 6 et 4) : quadrillage des émotions 2×2 et moyens pour se sentir mieux.
    moodTitle: '🧭 Mon énergie et mon cœur',
    moodAsk: 'Ça va comment en toi, là, maintenant ?',
    moodAxes: 'En haut mon corps est réveillé, en bas mon corps est posé. À gauche ça ne va pas, à droite ça va bien.',
    moodYellow: '☀️ Réveillé et bien',
    moodRed: '🌋 Réveillé et énervé',
    moodGreen: '🌿 Posé et bien',
    moodBlue: '🌧️ Fatigué et triste',
    moodCoping: 'Quand je suis {word}, je peux :',
    moodChosen: 'On le fait ensemble 🤝',
    moodBack: '← Choisir autre chose',
    moodNote: 'Aucun point, aucun chrono : c’est toi qui sens. Rien ne quitte ce téléphone.',
  },
};

// v10.74 (lot design D) : consignes des exercices Q, R, T, B, C, D et E.
// Elles passent toutes par tx(). On les garde hors de TX.fr pour ne pas casser le contrôle
// qui exige que chaque clé française existe aussi dans les tables darija et arabe générées.
// La darija et l'arabe sont fournis juste après, dans l'écriture darija choisie.
const EX_UI_FR = {
  exShowLetter: 'Montre le {letter}',
  exAskLetter: 'Demandez : « Quelle est cette lettre ? »',
  exLetterSound: 'Quelle lettre fait ce son ?',
  exSlideLetter: 'Glisse une consonne sur une voyelle : elles se collent et se lisent.',
  exQuantity: 'Quantité :',
  exHowMany: 'Combien ?',
  exCloudCount: 'Touchez le nuage suivant à chaque nombre dit par l’enfant.',
  exShowName: 'Montre ton prénom',
  exYesName: 'Oui, c’est ton prénom !',
  exCopyModel: 'Copie sous le modèle',
  exPointLetters: 'L’enfant pointe chaque lettre en la disant.',
  exFindSame: 'Trouve le même',
  exCopyCubes: 'Fais pareil avec tes vrais cubes sur la table.',
  exWhatGoesWith: 'Qu’est-ce qui va avec ?',
  exShowGoesWith: 'Montre-moi ce qui va avec {word}',
  exSortBoxes: 'Range chaque image dans la bonne boîte.',
  exTouchFirstThen: 'Montre d’abord {first}, puis montre {second}',
  exRightOrder: 'Dans le bon ordre !',
  exTryTogether: 'On réessaie ensemble.',
  exNextTry: '➜ Essai suivant',
  exMirrorNote: 'Le miroir montre l’enfant à lui-même. Rien n’est enregistré.',
  exShowSequence: '▶ Montrer la séquence',
  exThreeGestures: '3 gestes',
  exTwoGestures: '2 gestes',
  exListenModel: '🔊 Écouter le modèle',
  exYourTurn: '🎙️ À toi !',
  exStop: '⏹ Stop',
  exListenPhrase: '🔊 Écouter la phrase',
  exSayInstruction: '🔊 Dire la consigne',
  exInstruction: 'Consigne',
  exAdultText: '👁 Texte pour l’adulte',
  exOnScreen: '📱 Sur l’écran',
  exInReal: '🧍 En vrai',
  sessionEnd: 'C’est fini pour aujourd’hui',
  sessionDoneNote: '{n} essais faits ensemble',
  sessionEncore: 'Encore',
  sessionFini: 'Fini',
  sessionRemaining: 'Encore {n} essais et on s’arrête',
  sessionRemainingOne: 'Encore un essai et on s’arrête', // Lot AL (A19-43) : « Encore 1 essais »
  // Lot S (L S-05, L S-07) : libellés adultes des six interrupteurs et du bravo égal.
  lotSSwitchFadeHelp: 'Aide qui s’efface',
  lotSSwitchErrorBlock: 'Après une erreur',
  lotSSwitchSoloPraise: 'Grand bravo réservé aux réussites sans aide',
  lotSSwitchGates: 'Portes de réussite',
  lotSSwitchReviews: 'Révisions',
  lotSSwitchProbes: 'Sondes',
  lotSEqualPraise: 'Bravo égal pour tous les essais',
  lotSEqualPraiseWhy: 'Certains enfants supportent mal la différence entre une réussite sans aide et une réussite avec aide. Avec cette option, chaque essai reçoit le même bravo. L’étoile reste réservée aux réussites sans aide.',
  lotSJournalEmpty: 'Aucun changement noté pour l’instant.',
};

// v10.74 (lot design D) : les tables générées ne contiennent pas encore les consignes d'exercice.
// On les garde ici, hors des fichiers commencés par un outil. La darija suit
// l'écriture choisie dans les réglages : lettres latines ou lettres arabes.
const EX_UI_DR_LATIN = {
  exShowLetter: 'Wri li {letter}',
  exAskLetter: 'Sowlo: « Chno had l7arf ? »',
  exLetterSound: 'Chno l7arf li kaydir had sswt ?',
  exSlideLetter: 'Njerrou 7arf 3la a wla ou wla i : kaylse9o w kayt9raw.',
  exQuantity: 'L-kemmiya :',
  exHowMany: 'Ch7al ?',
  exCloudCount: 'Nkebsou 3la s7aba li jaya m3a kol ra9m kaygolo ttfel.',
  exShowName: 'Wri li smiytek',
  exYesName: 'Iyeh, hada smiytek !',
  exCopyModel: 'Nketbou ta7t nnamoudaj',
  exPointLetters: 'ttfel kaychir 3la kol 7arf w kaygolo.',
  exFindSame: 'Nel9aw li kif kif',
  exCopyCubes: 'Ndirou kif kif bel-koubat l7a9i9yin fo9 tabla.',
  exWhatGoesWith: 'Chno kaymchi m3a ?',
  exShowGoesWith: 'Wri li chno kaymchi m3a {word}',
  exSortBoxes: 'N7ettou kol tsawra f sandou9 lme9ada.',
  exTouchFirstThen: 'Nkebsou 3la {first} lwel, 3ad nkebsou 3la {second}',
  exRightOrder: 'B t-tertib l-m9ad !',
  exTryTogether: 'N3awdo m3a b3adna.',
  exNextTry: '➜ L-mo7awala l-jaya',
  exMirrorNote: 'Lmraya kaywri ttfel rasso. Ma kaytsjjel walo.',
  exShowSequence: '▶ Wri t-tasalsol',
  exThreeGestures: '3 icharat',
  exTwoGestures: '2 icharat',
  exListenModel: '🔊 Nsem3ou nnamoudaj',
  exYourTurn: '🎙️ Dawrek !',
  exStop: '⏹ 7bess',
  exListenPhrase: '🔊 Nsem3ou ljomla',
  exSayInstruction: '🔊 Nsem3ou sso2al',
  exInstruction: 'T-ta3lima',
  exAdultText: '👁 Nness l lkbir',
  exOnScreen: '📱 F ch-chacha',
  exInReal: '🧍 F l7a9i9a',
  sessionEnd: 'Salina lyoum',
  sessionDoneNote: '{n} mo7awalat m3a b3dna',
  sessionEncore: 'Zid merra',
  sessionFini: 'Salina',
  sessionRemaining: 'Ba9i {n} mo7awalat w nweqfo',
  sessionRemainingOne: 'Ba9i mo7awala we7da w nweqfo',
  // Lot S (L S-05, L S-07) : libellés adultes proposés, à faire relire par un locuteur natif.
  lotSSwitchFadeHelp: 'L-mossa3ada li katkhef',
  lotSSwitchErrorBlock: 'Men ba3d ghelta',
  lotSSwitchSoloPraise: 'Bravo kbir ghir l najah bla mosa3ada',
  lotSSwitchGates: 'Biban n-najah',
  lotSSwitchReviews: 'Moraja3at',
  lotSSwitchProbes: 'Ikhtibarat sri3a',
  lotSEqualPraise: 'Bravo kif kif l kol l mo7awalat',
  lotSEqualPraiseWhy: 'Ba3d l wlad kay7ess bih l far9 bin najah bla mosa3ada w najah b l3awn. M3a had l option, kol mo7awala katakhod nafs l bravo. N-najma katb9a ghir l najah bla mosa3ada.',
  lotSJournalEmpty: 'Ma kayn 7ta taghyir msejjel daba.',
};

const EX_UI_DR_ARABE = {
  exShowLetter: 'وري لي {letter}',
  exAskLetter: 'سولو: « شنو هاد الحرف؟ »',
  exLetterSound: 'شنو الحرف لي كيدير هاد الصوت؟',
  exSlideLetter: 'نجرو حرف على ا ولا و ولا ي: كيتلاصقو وكيتقراو.',
  exQuantity: 'الكمية:',
  exHowMany: 'شحال؟',
  exCloudCount: 'نكبسو على السحابة لي جاية مع كل رقم كيڭولو الطفل.',
  exShowName: 'وري لي سميتك',
  exYesName: 'إيه، هادا سميتك!',
  exCopyModel: 'نكتبو تحت النموذج',
  exPointLetters: 'الطفل كيشير على كل حرف وكيڭولو.',
  exFindSame: 'نلقاو لي كيف كيف',
  exCopyCubes: 'نديرو كيف كيف بالكوبات الحقيقيين فوق الطابلة.', // 11.07 (réponses 2 et 5) : les trois mêmes phrases qu'avec internet, un seul son chacune
  exWhatGoesWith: 'شنو كيمشي مع؟',
  exShowGoesWith: 'وري لي شنو كيمشي مع {word}',
  exSortBoxes: 'نحطو كل تصويرة ف الصندوق المقاد.',
  exTouchFirstThen: 'نكبسو على {first} الأول، عاد نكبسو على {second}', // 11.07 (réponse 3) : pour une fille comme pour un garçon
  exRightOrder: 'بالترتيب المقاد!',
  exTryTogether: 'نعاودو مع بعضنا.',
  exNextTry: '➜ المحاولة الجاية',
  exMirrorNote: 'المرايا كتوري الطفل راسو. ما كيتسجل والو.',
  exShowSequence: '▶ وري التسلسل',
  exThreeGestures: '3 إشارات',
  exTwoGestures: '2 إشارات',
  exListenModel: '🔊 نسمعو النموذج',
  exYourTurn: '🎙️ دورك!',
  exStop: '⏹ حبس',
  exListenPhrase: '🔊 نسمعو الجملة',
  exSayInstruction: '🔊 نسمعو السؤال',
  exInstruction: 'التعليمة',
  exAdultText: '👁 النص للكبير',
  exOnScreen: '📱 ف الشاشة',
  exInReal: '🧍 ف الحقيقة',
  sessionEnd: 'سالينا ليوم',
  sessionDoneNote: '{n} محاولات مع بعضنا',
  sessionEncore: 'زيد مرة',
  sessionFini: 'سالينا',
  sessionRemaining: 'باقي {n} محاولات ونوقفو',
  sessionRemainingOne: 'باقي محاولة وحدة ونوقفو',
  // Lot S (L S-05, L S-07) : libellés adultes proposés, à faire relire par un locuteur natif.
  lotSSwitchFadeHelp: 'المساعدة لي كتخف',
  lotSSwitchErrorBlock: 'من بعد الغلط',
  lotSSwitchSoloPraise: 'برافو كبير غير للنجاح بلا مساعدة',
  lotSSwitchGates: 'بيبان النجاح',
  lotSSwitchReviews: 'مراجعات',
  lotSSwitchProbes: 'اختبارات سريعة',
  lotSEqualPraise: 'برافو كيف كيف لكل المحاولات',
  lotSEqualPraiseWhy: 'بعض الولاد كيحس بالفرق بين النجاح بلا مساعدة والنجاح بالمساعدة. مع هاد الاختيار، كل محاولة كتاخد نفس البرافو. النجمة كتبقى غير للنجاح بلا مساعدة.',
  lotSJournalEmpty: 'ما كاين حتى تغيير مسجل دابا.',
};

const EX_UI_AR = {
  exShowLetter: 'نشير إلى {letter}',
  exAskLetter: 'اسألوا: « ما هذا الحرف؟ »',
  exLetterSound: 'أي حرف يصدر هذا الصوت؟',
  exSlideLetter: 'نسحب حرفاً ساكناً على حرف علة: يلتصقان ويُقرآن.',
  exQuantity: 'الكمية:',
  exHowMany: 'كم؟',
  exCloudCount: 'المسوا السحابة التالية مع كل رقم يقوله الطفل.',
  exShowName: 'أين اسمك؟',
  exYesName: 'نعم، هذا اسمك!',
  exCopyModel: 'ننسخ تحت النموذج',
  exPointLetters: 'يشير الطفل إلى كل حرف وهو يقوله.',
  exFindSame: 'نبحث عن نفس الشيء',
  exCopyCubes: 'نفعل الشيء نفسه بالمكعبات الحقيقية على الطاولة.',
  exWhatGoesWith: 'ما الذي يناسب هذا؟',
  exShowGoesWith: 'نشير إلى ما يناسب {word}',
  exSortBoxes: 'نضع كل صورة في الصندوق المناسب.',
  exTouchFirstThen: 'نلمس {first} أولاً، ثم نلمس {second}',
  exRightOrder: 'بالترتيب الصحيح!',
  exTryTogether: 'لنجرب معاً مرة أخرى.',
  exNextTry: '➜ المحاولة التالية',
  exMirrorNote: 'المرآة تُظهر الطفل لنفسه. لا يُسجَّل أي شيء.',
  exShowSequence: '▶ عرض التسلسل',
  exThreeGestures: '3 إشارات',
  exTwoGestures: 'إشارتان',
  exListenModel: '🔊 الاستماع إلى النموذج',
  exYourTurn: '🎙️ دورك!',
  exStop: '⏹ توقف',
  exListenPhrase: '🔊 الاستماع إلى الجملة',
  exSayInstruction: '🔊 سماع التعليمات',
  exInstruction: 'التعليمة',
  exAdultText: '👁 نص للبالغ',
  exOnScreen: '📱 على الشاشة',
  exInReal: '🧍 في الواقع',
  sessionEnd: 'انتهينا لهذا اليوم',
  sessionDoneNote: '{n} محاولات معاً',
  sessionEncore: 'مرة أخرى',
  sessionFini: 'انتهى',
  sessionRemaining: 'بقيت {n} محاولات ثم نتوقف',
  sessionRemainingOne: 'بقيت محاولة واحدة ثم نتوقف',
  sessionRemainingTwo: 'بقيت محاولتان ثم نتوقف', // l'arabe a un mot pour « deux essais »
  // Lot S (L S-05, L S-07) : libellés adultes proposés, à faire relire par un locuteur natif.
  lotSSwitchFadeHelp: 'مساعدة تتلاشى',
  lotSSwitchErrorBlock: 'بعد الخطأ',
  lotSSwitchSoloPraise: 'تشجيع كبير للنجاح من غير مساعدة فقط',
  lotSSwitchGates: 'بوابات النجاح',
  lotSSwitchReviews: 'المراجعات',
  lotSSwitchProbes: 'اختبارات سريعة',
  lotSEqualPraise: 'تشجيع متساوٍ لكل المحاولات',
  lotSEqualPraiseWhy: 'بعض الأطفال يشعرون بالفرق بين النجاح من غير مساعدة والنجاح بمساعدة. مع هذا الخيار، كل محاولة تأخذ نفس التشجيع. النجمة تبقى للنجاح من غير مساعدة فقط.',
  lotSJournalEmpty: 'لا يوجد أي تغيير مسجل الآن.',
};

// Le pluriel darija et arabe ne prennent pas de « s » latin : les appelants passent s = '' pour elles.

// Les trois fichiers générés nomment leurs tables d'après la langue : *_DR (darija latine),
// *_DRA (darija en lettres arabes), *_AR (arabe standard).
const LANGUES = {
  dr: () => (getDarijaScript() === 'latin' ? { mod: DR_LATIN, suf: 'DR' } : { mod: DR_ARABE, suf: 'DRA' }),
  ar: () => ({ mod: ARABE, suf: 'AR' }),
  en: () => ({ mod: EN, suf: 'EN' }),
  es: () => ({ mod: ES, suf: 'ES' }),
  de: () => ({ mod: DE, suf: 'DE' }),
  it: () => ({ mod: IT, suf: 'IT' }),
  pt: () => ({ mod: PT, suf: 'PT' }),
  nl: () => ({ mod: NL, suf: 'NL' }),
  tr: () => ({ mod: TR, suf: 'TR' }),
  zh: () => ({ mod: ZH, suf: 'ZH' }),
};

// v10.74 (lot design D) : consignes d'exercice écrites à la main, dans l'écriture darija choisie. Lot AL (A14-11) : et dans les langues du monde.
const consignesDe = (lang) => (lang === 'dr'
  ? (getDarijaScript() === 'latin' ? EX_UI_DR_LATIN : EX_UI_DR_ARABE)
  : (lang === 'ar' ? EX_UI_AR : exMonde(lang)));

const LOTS = new Map();
function tablesFor(lang) {
  const cle = `${lang}|${getDarijaScript()}`;
  if (!LOTS.has(cle)) {
    const t = LANGUES[lang] ? LANGUES[lang]() : null;
    LOTS.set(cle, !t ? null : {
      ui: t.mod[`TX_${t.suf}`] || {},
      goal: t.mod[`GOAL_${t.suf}`] || {},
      section: t.mod[`SECTION_${t.suf}`] || {},
      emotion: t.mod[`EMOTION_${t.suf}`] || {},
      situation: t.mod[`SITUATION_${t.suf}`] || {},
      story: t.mod[`STORY_${t.suf}`] || {},
      routine: t.mod[`ROUTINE_TEXT_${t.suf}`] || {},
      theme: t.mod[`THEME_${t.suf}`] || {},
    });
  }
  return LOTS.get(cle);
}

const ecritureLatine = (lang) => lang === 'dr' && getDarijaScript() === 'latin';

// Titre d'un objectif ABA : dans la langue de l'enfant si elle existe, sinon le titre français
// (référence clinique du PEI, que l'orthophoniste retrouve).
export function goalTitle(goal, lang) {
  const t = tablesFor(lang);
  return (t && t.goal[goal.id]) || goal.title;
}

const ROUTINE_KEYS = { matin: 'routineMorning', soir: 'routineEvening', ecole: 'routineSchool' };

// Langue active : miroir global pour les widgets partagés qui ne reçoivent pas ctx.lang.
let activeLang = 'fr';
export const setActiveLang = (code) => { activeLang = code || 'fr'; };
export const getActiveLang = () => activeLang;

// Lot AG : un écran ouvert sans langue (autocollants, fenêtres communes) recevait « fr » par défaut et parlait français
// à un enfant en darija ou en arabe. Dans ces deux modes, le français n'est jamais une réponse.
export const langueEcran = (lang) => ((!lang || lang === 'fr') && (activeLang === 'ar' || activeLang === 'dr') ? activeLang : lang); // 11.21 : dans les deux écritures

// 11.21 : un mot glissé dans une phrase de darija en lettres latines s'y écrit en darija (« … m3a ndadr », plus « … m3a lunettes »). Un prénom ({name}) reste.
const motGlisse = (nom, mot, lang, auDebut) => (nom === 'word' && lang === 'dr' && getDarijaScript() === 'latin' ? displayWord(mot, 'dr', 'latin').replace(/^\p{Lu}(?=\p{Ll})/u, (l) => l.toLowerCase()) : bout(mot, lang, nom, auDebut));

export function tx(key, langue, vars) {
  const lang = langueEcran(langue);
  const t = tablesFor(lang);
  const extra = consignesDe(lang);
  // Lot AD (règle d'Aziz) : darija en lettres arabes sans traduction → arabe classique, jamais le français.
  const arabe = lang === 'dr' && getDarijaScript() !== 'latin' && !((extra && extra[key]) || (t && t.ui[key]))
    ? (EX_UI_AR[key] || (tablesFor('ar') && tablesFor('ar').ui[key])) : null;
  const accord = accordEcran(key, lang, ecritureLatine(lang)); // 11.07 (réponse 25) : fille ou garçon, si le parent l'a dit
  const raw = accord || arabe || ((extra && extra[key]) || (t && t.ui[key]) || EX_UI_FR[key] || TX.fr[key] || key);
  const useVars = vars ? { ...vars } : {};
  const out = Object.keys(useVars).length
    ? raw.replace(/\{(\w+)\}/g, (match, name, place) => (useVars[name] === undefined ? match : motGlisse(name, String(useVars[name]), lang, !place)))
    : raw;
  return noter(out, lang, { traduit: Boolean(accord || (extra && extra[key]) || (t && t.ui[key])), refaire: () => tx(key, lang, vars) });
}

// L S-13 : indique si une clé a une vraie traduction pour cette langue (sinon tx() retombe sur le français).
export function hasTxTranslation(key, lang) {
  if (!lang || lang === 'fr') return true;
  const t = tablesFor(lang);
  const extra = consignesDe(lang);
  return Boolean((extra && extra[key]) || (t && t.ui && t.ui[key]));
}

export function sectionLabel(section, lang) {
  const t = tablesFor(lang);
  return (t && t.section[section.id]) || section.name;
}

export function routineLabel(routine, lang) {
  const t = tablesFor(lang);
  if (!t) return routine.title;
  if (routine.id === 'weekend') {
    const city = /^Week-end à (.+)$/.exec(routine.title || '');
    // Le nom de la ville est un mot que la famille a tapé : on le garde tel quel, seule la formule change.
    // Lot AL (A19-24) : chaque langue sa formule (l'anglais et l'espagnol recevaient la darija).
    if (city && lang === 'dr') return ecritureLatine(lang) ? `Akhir ssimana f ${city[1]}` : `آخر السيمانة ف ${city[1]}`;
    if (city && lang === 'ar') return `عطلة نهاية الأسبوع في ${city[1]}`;
    if (city) return `${tx('routineWeekend', lang)} · ${city[1]}`;
    return tx('routineWeekend', lang);
  }
  return tx(ROUTINE_KEYS[routine.id] || 'routineMorning', lang);
}

export function emotionLabel(emotion, lang) {
  const t = tablesFor(lang);
  if (!t) return emotion.fr;
  // Une émotion écrite à la main par la famille garde sa priorité dans son écriture d'origine.
  const accord = lang === 'dr' ? accordEmotionDarija(emotion.id, ecritureLatine(lang)) : ''; // 11.07 (réponse 25)
  return noter((ecritureLatine(lang) ? emotion.dr : '') || accord || t.emotion[emotion.id] || emotion.fr, lang, { traduit: Boolean(t.emotion[emotion.id]), refaire: () => emotionLabel(emotion, lang) });
}

export function situationLabel(situation, lang) {
  const t = tablesFor(lang);
  if (!t) return situation.text;
  return noter((ecritureLatine(lang) ? situation.dr : '') || t.situation[situation.id] || situation.text, lang, { traduit: Boolean(t.situation[situation.id]), refaire: () => situationLabel(situation, lang) });
}

export function storyLabel(story, lang) {
  const t = tablesFor(lang);
  if (!t) return story.title;
  return (ecritureLatine(lang) ? story.drTitle : '') || t.story[story.id] || story.title;
}

// Lignes des routines de la vraie vie (espace Jeux) et thèmes du jardin d'autocollants : tables indexées
// par la phrase française, avec la darija latine d'origine en secours pour la darija seule.
export function routineText(lang, fr, drFallback = '') {
  const t = tablesFor(lang);
  if (!t) return fr;
  return noter(t.routine[fr] || (ecritureLatine(lang) ? drFallback : fr), lang, { traduit: Boolean(t.routine[fr]), refaire: () => routineText(lang, fr, drFallback) });
}

export function themeText(lang, fr) {
  const t = tablesFor(lang);
  if (!t) return fr;
  return noter(t.theme[fr] || fr, lang, { traduit: Boolean(t.theme[fr]), refaire: () => themeText(lang, fr) });
}
export const TX_FR_KEYS = Object.keys(TX.fr);

// Lot AG : filet de sécurité pour texte-arabe.js. Toute phrase française de ces tables, même arrivée ici par erreur, a sa version arabe.
export function phrasesTraduites() {
  const out = [];
  const add = (fr, dr, ar) => { if (fr && (dr || ar)) out.push([fr, dr || ar, ar || dr]); };
  // Lot AL (A19-47) : la table en lettres arabes est lue directement, quelle que soit l'écriture choisie à cet instant (le filet n'est chargé qu'une fois).
  for (const [key, fr] of Object.entries({ ...TX.fr, ...EX_UI_FR })) add(fr, EX_UI_DR_ARABE[key] || DR_ARABE.TX_DRA[key], EX_UI_AR[key] || ARABE.TX_AR[key]);
  return out;
}
