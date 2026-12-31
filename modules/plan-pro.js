// plan-pro.js — Lot AM (v11.09) : ce que le psychologue ou l'orthophoniste ajoute au plan de la famille, en plus des objectifs et des fiches conseils.
// Rôle : listes fermées, contrôle, et textes en français, darija (deux écritures) et arabe. Module pur : ni écran, ni base, ni réseau.
// Dépendances : fiche-detail.js (listes d'identifiants).
// API exportée : PRO_PLANS_KEY, PRO_ANSWERS_KEY, MESSAGES, AIDES_AVANT, AIDES_APRES, FOIS, MINUTES, REVOIR_SEMAINES, JOURS_OBSERVES, MAX_MOTS, PLAN_PRO_TEXT,
//   planProT, lirePlanPro, planProVide, dateAVenir, garderReponse, normalizePlansPro, normalizeReponsesPro, debutDuPlan, finObservation, jourDeReception, reponseDuJour, planRepondu, rangerPlan.
// État partagé : aucun. Réglages IndexedDB « proPlans » (un plan par professionnel) et « proPlanAnswers » (oui / un peu / pas aujourd'hui).
// Journal erreurs : aucun.
// Tests : tools/test-lot-am.mjs, tools/test-relecture-11.11.mjs.
// Aucun texte libre : des identifiants connus seulement. Les jours sans réponse ne sont jamais montrés comme un manque.
import { COMPORTEMENTS, PLACES_SON, REPONSES_PLAN, ROLES_PRO, SONS, decaler } from './fiche-detail.js';
import { bout } from './texte-dit.js';

export const PRO_PLANS_KEY = 'proPlans';
export const PRO_ANSWERS_KEY = 'proPlanAnswers';
export const MESSAGES = ['help', 'break', 'wait', 'done', 'calm', 'want'];
export const AIDES_AVANT = ['choix', 'petits_pas', 'image_suite', 'coin_calme', 'bruit', 'corps'];
export const AIDES_APRES = ['accepter', 'peu_mots', 'securite', 'montrer_message', 'rester', 'bravo_vite'];
export const FOIS = [2, 3, 4, 5]; // séances par semaine
export const MINUTES = [5, 10];
export const REVOIR_SEMAINES = [2, 4, 6, 8];
export const JOURS_OBSERVES = 14;
export const MAX_AIDES = 2;
export const MAX_MOTS = 5;
const MOT = /^(?:w|c)-[a-z0-9-]{1,80}$/;
const JOURS_GARDES = 120;

const t = (fr, dr, drAr, ar) => ({ fr, dr, 'dr-ar': drAr, ar });
export const PLAN_PRO_TEXT = {
  titre_psy: t('🧠 Le plan du psychologue', '🧠 L-khitta dyal l-akhissa2i n-nafsi', '🧠 الخطة ديال الأخصائي النفسي', '🧠 خطة الأخصائي النفسي'),
  titre_ortho: t('🗣️ Le plan de l’orthophoniste', '🗣️ L-khitta dyal l-ortofonist', '🗣️ الخطة ديال أخصائي النطق', '🗣️ خطة أخصائي النطق'),
  message: t('Le message à apprendre : {mot}', 'R-risala li ghadi nt3ellmouha: {mot}', 'الرسالة اللي غادي نتعلموها: {mot}', 'الرسالة التي نتعلمها: {mot}'),
  message_note: t('Montrez cette image avant que ce soit trop difficile. Acceptez la demande tout de suite.', 'Werriw had t-tswira 9bel ma tes3ab l-7ala. 9eblou t-talab dghya.', 'وريو هاد التصويرة قبل ما تصعاب الحالة. قبلو الطلب دغيا.', 'أظهروا هذه الصورة قبل أن يصعب الأمر. اقبلوا الطلب فورا.'),
  avant: t('Avant : {liste}', 'Men 9bel: {liste}', 'من قبل: {liste}', 'قبل ذلك: {liste}'),
  apres: t('Pendant et après : {liste}', 'Felwe9t w men be3d: {liste}', 'فالوقت ومن بعد: {liste}', 'أثناء ذلك وبعده: {liste}'),
  observer: t('À noter dans le journal jusqu’au {jour} : {quoi}', 'Li ghadi nsejjlou f l-journal 7tta l {jour}: {quoi}', 'اللي غادي نسجلو فالدفتر حتى ل {jour}: {quoi}', 'ما نسجله في الدفتر حتى {jour}: {quoi}'),
  observer_fini: t('L’observation est finie. Vous pouvez arrêter de noter.', 'L-moula7ada salat. T9edrou t7ebsou t-tesjil.', 'الملاحظة سالات. تقدرو تحبسو التسجيل.', 'انتهت الملاحظة. يمكنكم التوقف عن التسجيل.'),
  mots: t('Les mots à montrer en parlant : {liste}', 'L-kelmat li nwerriwhom w 7na kanhedrou: {liste}', 'الكلمات اللي نوريوهم وحنا كنهضرو: {liste}', 'الكلمات التي نشير إليها ونحن نتكلم: {liste}'),
  son: t('Le son {son} ({place}) : {fois} fois par semaine, {min} minutes', 'L-7erf {son} ({place}): {fois} merrat f simana, {min} d9aye9', 'الحرف {son} ({place}): {fois} مرات فالسيمانة، {min} دقايق', 'الحرف {son} ({place}): {fois} مرات في الأسبوع، {min} دقائق'),
  son_ou: t('L’exercice est dans Jeux › Atelier Orthophonie › Articulation, avec un adulte.', 'T-temrin kayn f L3ab › Wrcha dyal lhdra › N-notq, m3a chi wa7ed kbir.', 'التمرين كاين فلعب › ورشة النطق › النطق، مع شي واحد كبير.', 'التمرين موجود في ألعاب › ورشة الأرطوفونيا › النطق، مع شخص بالغ.'),
  son_sans: t('Kalimati n’a pas encore cet exercice dans cette langue. Demandez à l’orthophoniste comment le faire à la maison.', 'Had t-temrin mazal ma kaynch f Kalimati b had l-logha. Sewlou l-akhissa2i dyal n-notq kifach tdirouh f ddar.', 'هاد التمرين مازال ما كاينش فكلماتي بهاد اللغة. سولو أخصائي النطق كيفاش تديروه فالدار.', 'هذا التمرين غير متوفر بعد في كلماتي بهذه اللغة. اسألوا أخصائي النطق كيف تقومون به في المنزل.'), // 11.11
  place_debut: t('au début du mot', 'f lewel dyal l-kelma', 'فاللول ديال الكلمة', 'في أول الكلمة'),
  place_milieu: t('au milieu du mot', 'f west l-kelma', 'فوسط الكلمة', 'في وسط الكلمة'),
  place_fin: t('à la fin du mot', 'f lekher dyal l-kelma', 'فاللخر ديال الكلمة', 'في آخر الكلمة'),
  place_mot: t('dans un mot', 'f kelma', 'فكلمة', 'في كلمة'),
  revoir: t('On refait le point le {jour}.', 'N3awdou nchoufou nhar {jour}.', 'نعاودو نشوفو نهار {jour}.', 'نراجع الخطة يوم {jour}.'),
  question: t('Avez-vous pu faire ce plan aujourd’hui ?', 'Wach 9dertou diru had l-khitta l-youm?', 'واش قدرتو ديرو هاد الخطة اليوم؟', 'هل تمكنتم من تطبيق هذه الخطة اليوم؟'),
  rep_oui: t('Oui', 'Iyeh', 'إيه', 'نعم'),
  rep_peu: t('Un peu', 'Chwiya', 'شوية', 'قليلا'),
  rep_non: t('Pas aujourd’hui', 'Machi l-youm', 'ماشي اليوم', 'ليس اليوم'),
  rep_merci: t('C’est noté. Merci.', 'Tsejjel. Choukran.', 'تسجل. شكرا.', 'تم التسجيل. شكرا.'),
  rep_rate: t('La réponse n’a pas été gardée. Réessayez.', 'L-jawab ma tsejjelch. 3awdou.', 'الجواب ما تسجلش. عاودو.', 'لم يُحفظ الجواب. حاولوا مرة أخرى.'),
  ajouter: t('Ajouter sans rien enlever', 'Nzidou bla ma n7eydou walou', 'نزيدو بلا ما نحيدو والو', 'إضافة دون إزالة أي شيء'),
  noter: t('📝 Noter un moment', '📝 Nsejjlou chi we9t', '📝 نسجلو شي وقت', '📝 تسجيل لحظة'),
  retirer: t('Retirer ce plan', '7eydou had l-khitta', 'حيدو هاد الخطة', 'إزالة هذه الخطة'),
  retirer_oui: t('Oui, retirer ce plan', 'Iyeh, 7eydou had l-khitta', 'إيه، حيدو هاد الخطة', 'نعم، إزالة هذه الخطة'),
  // Messages à apprendre : les mêmes mots que le journal ABC et la grille.
  msg_help: t('« Aide-moi »', '« 3awnni »', '«عاوني»', '«ساعدني»'),
  msg_break: t('« Pause »', '« Nrta7 »', '«نرتاح»', '«استراحة»'),
  msg_wait: t('« Attends »', '« Tsenna »', '«تسنى»', '«انتظر»'),
  msg_done: t('« Fini »', '« Safi »', '«صافي»', '«انتهيت»'),
  msg_calm: t('« Calme »', '« Nthedden »', '«نتهدّن»', '«أهدأ»'),
  msg_want: t('« Je veux »', '« Bghit »', '«بغيت»', '«أريد»'),
  av_choix: t('proposer deux choix', 'n3tiw jouj ikhtiyarat', 'نعطيو جوج اختيارات', 'نقترح خيارين'),
  av_petits_pas: t('couper la tâche en petits pas', 'n9essmou l-khedma l merra7il sghar', 'نقسمو الخدمة لمراحل صغار', 'نقسم المهمة إلى خطوات صغيرة'),
  av_image_suite: t('montrer l’image de ce qui vient après', 'nwerriw t-tswira dyal dakchi li jay', 'نوريو التصويرة ديال داكشي اللي جاي', 'نعرض صورة ما سيأتي بعد ذلك'),
  av_coin_calme: t('préparer un coin calme', 'nwejjdou blasa hadya', 'نوجدو بلاصة هادية', 'نجهز ركنا هادئا'),
  av_bruit: t('baisser le bruit et la lumière', 'nne9sou s-sda3 w d-dow', 'ننقصو الصداع والضو', 'نخفف الضجيج والضوء'),
  av_corps: t('regarder la faim, le sommeil et la douleur', 'nchoufou j-jou3, n-n3as w l-wja3', 'نشوفو الجوع، النعاس والوجع', 'ننتبه إلى الجوع والنوم والألم'),
  ap_accepter: t('accepter tout de suite la bonne demande', 'n9eblou dghya t-talab l-mezyan', 'نقبلو دغيا الطلب المزيان', 'نقبل الطلب المناسب فورا'),
  ap_peu_mots: t('parler peu, d’une voix douce', 'nhedrou 9lil b sout hadi', 'نهضرو قليل بصوت هادي', 'نتكلم قليلا وبصوت هادئ'),
  ap_securite: t('éloigner ce qui peut blesser', 'nbe3dou dakchi li y9der ydr', 'نبعدو داكشي اللي يقدر يضر', 'نبعد ما قد يؤذي'),
  ap_montrer_message: t('montrer l’image du message à apprendre', 'nwerriw t-tswira dyal r-risala', 'نوريو التصويرة ديال الرسالة', 'نشير إلى صورة الرسالة'),
  ap_rester: t('rester près de l’enfant, sans insister', 'nb9aw 7da t-tfel bla ma nzeyrou 3lih', 'نبقاو حدا الطفل بلا ما نزيرو عليه', 'نبقى قرب الطفل دون إلحاح'),
  ap_bravo_vite: t('dire bravo dès que ça va mieux', 'ngoulou bravo melli tet7essen l-7ala', 'نقولو برافو ملي تتحسن الحالة', 'نشجع الطفل حين يتحسن الوضع'),
  // Comportements, dits simplement à la famille.
  obs_scream: t('les cris et les pleurs intenses', 'l-ghwat w l-bka l-9wi', 'الغوات والبكا القوي', 'الصراخ والبكاء الشديد'),
  obs_sib: t('quand l’enfant se fait mal', 'melli t-tfel kayder rasso', 'ملي الطفل كيضر راسو', 'حين يؤذي الطفل نفسه'),
  obs_aggression: t('quand l’enfant pousse, tape ou mord', 'melli t-tfel kaydfe3, kaydreb wla kay3edd', 'ملي الطفل كيدفع، كيضرب ولا كيعض', 'حين يدفع الطفل أو يضرب أو يعض'),
  obs_throw: t('quand l’enfant jette ou casse', 'melli t-tfel kayrmi wla kayherres', 'ملي الطفل كيرمي ولا كيهرس', 'حين يرمي الطفل الأشياء أو يكسرها'),
  obs_elope: t('quand l’enfant part en courant', 'melli t-tfel kayhreb', 'ملي الطفل كيهرب', 'حين يبتعد الطفل راكضا'),
  obs_stereo: t('les gestes répétés qui prennent toute la place', 'l-7arakat li kat3awd bezzaf', 'الحركات اللي كتعاود بزاف', 'الحركات المتكررة كثيرا'),
  obs_refusal: t('les refus et les blocages', 'r-refd w melli kaywe99ef kolchi', 'الرفض وملي كيوقف كلشي', 'الرفض والتوقف الكامل'),
};

export function planProT(cle, lang = 'fr', script = 'arabe', vars = {}) {
  const row = PLAN_PRO_TEXT[cle];
  if (!row) return '';
  const colonne = lang === 'ar' ? 'ar' : (lang === 'dr' ? (script === 'latin' ? 'dr' : 'dr-ar') : 'fr');
  return row[colonne].replace(/\{(\w+)\}/g, (tout, nom, place) => (vars[nom] === undefined ? tout : bout(vars[nom], colonne, nom, !place)));
}

// ---------- Contrôle ----------
const objet = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : null);
const jourValide = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && decaler(value, 0) === value;
const connus = (value, cles, max) => [...new Set(Array.isArray(value) ? value : [])].filter((id) => cles.includes(id)).slice(0, max);

function lireSon(raw) {
  if (!objet(raw) || !SONS.includes(raw.son) || !PLACES_SON.includes(raw.place)) return null;
  return { son: raw.son, place: raw.place, fois: FOIS.includes(Number(raw.fois)) ? Number(raw.fois) : 3, min: MINUTES.includes(Number(raw.min)) ? Number(raw.min) : MINUTES[0] };
}

// Rend un ajout propre, avec seulement ce qui existe. `strict` : le fichier reçu par la famille ; une clé inconnue est alors refusée.
export function lirePlanPro(role, raw, { strict = false } = {}) {
  if (!ROLES_PRO.includes(role)) return {};
  const source = objet(raw) || {};
  const champs = role === 'psy' ? ['message', 'avant', 'apres', 'observer', 'revoir'] : ['mots', 'son', 'revoir'];
  if (strict && Object.keys(source).some((cle) => !champs.includes(cle))) throw new Error('Champ inconnu dans le plan.');
  const out = {};
  if (role === 'psy') {
    if (MESSAGES.includes(source.message)) out.message = source.message;
    const avant = connus(source.avant, AIDES_AVANT, MAX_AIDES); if (avant.length) out.avant = avant;
    const apres = connus(source.apres, AIDES_APRES, MAX_AIDES); if (apres.length) out.apres = apres;
    if (COMPORTEMENTS.includes(source.observer)) out.observer = source.observer;
  } else {
    const mots = [...new Set(Array.isArray(source.mots) ? source.mots : [])].filter((id) => typeof id === 'string' && MOT.test(id)).slice(0, MAX_MOTS);
    if (mots.length) out.mots = mots;
    const son = lireSon(source.son); if (son) out.son = son;
  }
  // 11.11 : la date est toujours gardée. Avant, elle disparaissait sans un mot quand elle accompagnait seulement des objectifs ou des conseils.
  if (jourValide(source.revoir)) out.revoir = source.revoir;
  return out;
}
// « Vide » : aucun soutien ni exercice. Une date de rendez-vous seule n'est pas un plan : elle ne part qu'avec autre chose.
// Une date passée n'a plus rien à dire : elle ne s'affiche plus, et ne part plus dans un plan gardé longtemps.
export const dateAVenir = (pro, aujourdhui) => (jourValide(pro?.revoir) && pro.revoir >= aujourdhui ? pro.revoir : null);
export const planProVide = (role, raw) => !Object.keys(lirePlanPro(role, raw)).some((cle) => cle !== 'revoir');

// 11.11 : le plan commence le jour où la famille l'accepte (« recu »), pas le jour où le professionnel l'a préparé.
// Un plan accepté avant la 11.11 n'a pas ce jour : son compte ne change pas.
export const debutDuPlan = (plan) => (jourValide(plan?.recu) ? plan.recu : (jourValide(plan?.day) ? plan.day : null));
export const finObservation = (plan) => (plan?.pro?.observer && debutDuPlan(plan) ? decaler(debutDuPlan(plan), JOURS_OBSERVES) : null);

// ---------- Ce que la famille garde : un plan par professionnel ----------
// 11.11 : un objectif ou un conseil n'a qu'un propriétaire. Avant, le plan de l'orthophoniste recopiait ceux du psychologue et les prenait pour lui.
// Une famille qui a déjà ce mélange : il revient au plan le plus ancien, celui qui l'a donné le premier.
function unSeulProprietaire(plans) {
  const [premier, second] = ROLES_PRO.filter((role) => plans[role]).sort((a, b) => (plans[a].day < plans[b].day ? -1 : 1));
  if (!second || plans[premier].day === plans[second].day) return plans;
  const sans = (cle) => plans[second][cle].filter((id) => !plans[premier][cle].includes(id));
  return { ...plans, [second]: { ...plans[second], focus: sans('focus'), pinned: sans('pinned') } };
}

export function normalizePlansPro(raw) {
  const out = {};
  for (const role of ROLES_PRO) {
    const plan = objet(raw)?.[role];
    if (!objet(plan) || !jourValide(plan.day)) continue;
    const ids = (value) => (Array.isArray(value) ? value : []).filter((id) => typeof id === 'string' && id.length <= 40).slice(0, 3);
    out[role] = { day: plan.day, focus: ids(plan.focus), pinned: ids(plan.pinned), pro: lirePlanPro(role, plan.pro), ...(jourValide(plan.recu) ? { recu: plan.recu } : {}), ...(jourValide(plan.sansReponse) ? { sansReponse: plan.sansReponse } : {}) };
  }
  return unSeulProprietaire(out);
}

// Le même fichier ouvert une deuxième fois garde son premier jour : les 14 jours ne recommencent pas.
const memePlan = (garde, plan, par) => Boolean(garde?.recu) && garde.day === plan.day && JSON.stringify(garde.pro) === JSON.stringify(lirePlanPro(par, plan.pro));
export const jourDeReception = (garde, plan, par, aujourdhui) => (memePlan(garde, plan, par) ? garde.recu : aujourdhui);

// Lot 1 (défaut n° 16) : la réponse du matin parlait de l'ancien plan. Elle comptait pour celui reçu le soir, déjà marqué « Oui » à l'écran et dans la
// fiche. `sansReponse` : ce jour-là, la réponse déjà notée n'est pas pour ce plan. Elle n'est pas effacée ; la réponse suivante lève la marque.
const nouveauJour = (garde, plan, par, { aujourdhui, dejaRepondu }) => {
  if (memePlan(garde, plan, par)) return garde.sansReponse ? { sansReponse: garde.sansReponse } : {};
  return dejaRepondu ? { sansReponse: aujourdhui } : {};
};
export const reponseDuJour = (plan, reponses, jour) => (plan?.sansReponse === jour ? null : reponses?.[jour] || null);
export const planRepondu = (gardes, role) => {
  const plans = normalizePlansPro(gardes);
  if (!plans[role]?.sansReponse) return undefined; // rien à écrire
  const { sansReponse: _, ...plan } = plans[role];
  return { ...plans, [role]: plan };
};

// Range le plan reçu à côté de celui de l'autre professionnel. `avant` : les objectifs et conseils actifs chez la famille juste avant ce plan.
// `dejaRepondu` : une réponse est déjà notée aujourd'hui pour ce professionnel.
export function rangerPlan(gardes, plan, { par, avant = { focus: [], pinned: [] }, aujourdhui, dejaRepondu = false }) {
  const plans = normalizePlansPro(gardes);
  if (!ROLES_PRO.includes(par)) return plans;
  const role = ROLES_PRO.find((un) => un !== par);
  const [mien, autre] = [plans[par], plans[role]];
  const recus = { focus: plan.focus.map((item) => item.goalId), pinned: [...plan.pinned] };
  const aLAutre = (cle, id) => Boolean(autre?.[cle].includes(id)) && avant[cle].includes(id); // déjà en cours, et donné par l'autre : il reste à lui
  // Une liste vide ne touche à rien chez la famille (plan-file.js) : les objectifs déjà donnés restent à ce professionnel.
  const miens = (cle) => (recus[cle].length ? recus[cle].filter((id) => !aLAutre(cle, id)) : mien?.[cle] || []);
  // Des objectifs seuls (avec ou sans date) ne retirent pas le soutien ou l'exercice que ce professionnel avait déjà donné.
  const pro = lirePlanPro(par, plan.pro);
  const suite = planProVide(par, pro) && mien && !planProVide(par, mien.pro) ? { day: mien.day, pro: { ...mien.pro, ...pro }, ...(mien.recu ? { recu: mien.recu } : {}), ...(mien.sansReponse ? { sansReponse: mien.sansReponse } : {}) }
    : { day: plan.day, pro, recu: jourDeReception(mien, plan, par, aujourdhui), ...nouveauJour(mien, plan, par, { aujourdhui, dejaRepondu }) };
  const out = { ...plans, [par]: { ...suite, focus: miens('focus'), pinned: miens('pinned') } };
  if (autre) out[role] = { ...autre, focus: autre.focus.filter((id) => !out[par].focus.includes(id)), pinned: autre.pinned.filter((id) => !out[par].pinned.includes(id)) };
  return out;
}

export function normalizeReponsesPro(raw) {
  const out = {};
  for (const role of ROLES_PRO) {
    const jours = Object.entries(objet(objet(raw)?.[role]) || {}).filter(([jour, reponse]) => jourValide(jour) && REPONSES_PLAN.includes(reponse)).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-JOURS_GARDES);
    if (jours.length) out[role] = Object.fromEntries(jours);
  }
  return out;
}

export function garderReponse(reponses, role, jour, reponse) {
  const base = normalizeReponsesPro(reponses);
  if (!ROLES_PRO.includes(role) || !jourValide(jour) || !REPONSES_PLAN.includes(reponse)) return base;
  return normalizeReponsesPro({ ...base, [role]: { ...base[role], [jour]: reponse } });
}
