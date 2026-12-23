// conjugaison.js — Lot AL (A19-06, A19-08) : conjuguer un verbe que morphology-data.js ne connaît pas, accorder et placer un mot français.
// Français : règles du premier et du deuxième groupe, liste des verbes irréguliers de tous les jours. Un verbe
// inconnu n'est jamais inventé : la phrase garde alors l'infinitif, sans « Je ».
// Darija : seulement ce qui est régulier (« نطيح » → « كيطيح »), pour les verbes du lexique relus un par un. Le passé n'est pas deviné.
// Dépendances : aucune.
// API exportée : verbeFr, formeFr, avecJe, reprise, etreFr, avecAdjectif, sansArticle, genreEcrit, plusieurs, genreMotDarija, formeDarija.
// État partagé : aucun.
// Journal erreurs : aucun (calcul pur).
// Tests : tools/test-lot-al-a19.mjs.

const liste = (texte) => new Set(texte.split(' '));
const DOUBLE = liste('appeler rappeler épeler jeter rejeter projeter feuilleter ficeler renouveler'); // j'appelle, je jette
const EN_IS = liste('finir choisir grandir grossir maigrir remplir réussir rougir jaunir guérir obéir désobéir punir applaudir ralentir salir vomir refroidir réchauffir réfléchir nourrir vieillir bondir atterrir agrandir avertir bâtir unir réunir fleurir mûrir');
const ETRE = liste('aller venir revenir devenir partir repartir sortir entrer rentrer arriver rester tomber retomber monter remonter descendre redescendre retourner naître mourir');
const H_ASPIRE = /^(?:hurl|hoch|hiss|hach|harcel|hauss|heurt|haï|hal[eè]t|hériss|hant)/i; // « je hurle », pas « j'hurle »
// infinitif : je, il, participe. Les composés (« apprendre ») prennent la même ligne avec leur préfixe.
const IRREGULIERS = Object.fromEntries(`aller vais va allé;venir viens vient venu;tenir tiens tient tenu;partir pars part parti;sortir sors sort sorti;dormir dors dort dormi
sentir sens sent senti;servir sers sert servi;mentir mens ment menti;courir cours court couru;mourir meurs meurt mort;ouvrir ouvre ouvre ouvert;offrir offre offre offert
couvrir couvre couvre couvert;cueillir cueille cueille cueilli;voir vois voit vu;savoir sais sait su;pouvoir peux peut pu;vouloir veux veut voulu;devoir dois doit dû
recevoir reçois reçoit reçu;asseoir assois assoit assis;avoir ai a eu;être suis est été;prendre prends prend pris;attendre attends attend attendu;entendre entends entend entendu
étendre étends étend étendu;tendre tends tend tendu;descendre descends descend descendu;rendre rends rend rendu;répondre réponds répond répondu;vendre vends vend vendu;perdre perds perd perdu
mordre mords mord mordu;fondre fonds fond fondu;pendre pends pend pendu;tondre tonds tond tondu;mettre mets met mis;battre bats bat battu;dire dis dit dit;lire lis lit lu;rire ris rit ri
écrire écris écrit écrit;décrire décris décrit décrit;conduire conduis conduit conduit;cuire cuis cuit cuit;construire construis construit construit;détruire détruis détruit détruit;faire fais fait fait
boire bois boit bu;croire crois croit cru;connaître connais connaît connu;naître nais naît né;peindre peins peint peint;éteindre éteins éteint éteint;craindre crains craint craint;joindre joins joint joint
suivre suis suit suivi;vivre vis vit vécu;coudre couds coud cousu;plaire plais plaît plu;taire tais tait tu;tordre tords tord tordu`.split(/[;\n]/).map((ligne) => { const [inf, je, il, pp] = ligne.split(' '); return [inf, { je, il, pp }]; }));

function troisForme(inf) {
  if (IRREGULIERS[inf]) return IRREGULIERS[inf];
  // « revenir », « apprendre », « remettre », « disparaître »… : le préfixe puis le verbe connu.
  const m = /^(re|r|de|dé|ap|com|sur|en|per|pro|dis|par|sou|re-?con|recon)(venir|tenir|partir|sortir|dormir|sentir|servir|courir|ouvrir|couvrir|prendre|vendre|descendre|mettre|battre|dire|lire|rire|faire|coudre|naître|cueillir|cuire|connaître)$/.exec(inf);
  if (m && IRREGULIERS[m[2]]) { const v = IRREGULIERS[m[2]]; return { je: m[1] + v.je, il: m[1] + v.il, pp: m[1] + v.pp }; }
  if (EN_IS.has(inf)) { const base = inf.slice(0, -1); return { je: `${base}s`, il: `${base}t`, pp: base }; }
  if (!/^[a-zà-ÿœ]{2,}er$/.test(inf)) return null;
  const radical = inf.slice(0, -2);
  let present;
  if (DOUBLE.has(inf)) present = radical + radical.slice(-1);
  else if (/[aou]y$/.test(radical)) present = radical.replace(/y$/, 'i'); // je nettoie, j'essuie
  else if (/e[bcdfghjklmnpqrstvwxz]$/.test(radical)) present = radical.replace(/e(?=.$)/, 'è'); // je lève, j'achète
  else present = radical.replace(/é(?=(?:[bcdfghjklmnpqrstvwxz]{1,2}|qu|gu)$)/, 'è'); // je sèche, je préfère
  return { je: `${present}e`, il: `${present}e`, pp: `${radical}é` };
}

// Lit l'infinitif écrit sur la carte : « Se laver les mains » → { inf: 'laver', se: true, reste: 'les mains', … }. null : verbe inconnu.
export function verbeFr(texte) {
  const m = /^(s['’]|se )?([a-zà-ÿœ]+)(?: (.+))?$/i.exec(String(texte || '').trim());
  if (!m) return null;
  const inf = m[2].toLowerCase();
  const formes = troisForme(inf);
  if (!formes) return null;
  const reste = m[3] || '';
  const objet = /^(?:le|la|les|un|une|des|du|mon|ma|mes) |^l['’]/i.test(reste);
  return { inf, se: Boolean(m[1]), reste, objet, etre: Boolean(m[1]) || (ETRE.has(inf) && !objet), ...formes };
}

const voyelle = (mot) => /^[aàâeéèêëiîïoôuùûœ]/i.test(mot) || (/^h/i.test(mot) && !H_ASPIRE.test(mot));
// « Je mange », « J'ai mangé », « J'habille », « Je hurle ».
export const avecJe = (forme, je = 'Je') => (voyelle(forme) ? `${je.slice(0, 1)}'${forme}` : `${je} ${forme}`);

// Une forme juste pour « je » (1s), « il » (3ms), « elle » (3fs). apresVouloir : « je veux me laver ».
export function formeFr(verbe, personne, temps, genre, apresVouloir = false) {
  const moi = personne === '1s';
  const lie = (avant, mot) => (voyelle(mot) ? `${avant.slice(0, 1)}'${mot}` : `${avant} ${mot}`);
  const pronom = moi ? 'me' : 'se';
  const fin = verbe.reste ? ` ${verbe.reste}` : '';
  const infinitif = (verbe.se ? lie(pronom, verbe.inf) : verbe.inf) + fin;
  if (apresVouloir) return infinitif;
  if (temps === 'future') return `${moi ? 'vais' : 'va'} ${infinitif}`;
  if (temps === 'past') {
    // « Je me suis lavé les mains » : pas d'accord quand l'objet suit.
    const participe = verbe.pp + (verbe.etre && genre === 'f' && !verbe.objet ? 'e' : '');
    if (!verbe.etre) return `${moi ? 'ai' : 'a'} ${participe}${fin}`;
    return `${verbe.se ? (moi ? 'me suis' : "s'est") : (moi ? 'suis' : 'est')} ${participe}${fin}`;
  }
  const present = moi ? verbe.je : verbe.il;
  return (verbe.se ? lie(pronom, present) : present) + fin;
}

// « … et je suis contente », « … et elle dort » : le sujet revient après une phrase déjà complète.
export const reprise = (forme, personne) => (personne === '1s' ? `et ${avecJe(forme, 'je')}` : `et ${personne === '3fs' ? 'elle' : 'il'} ${forme}`);
// Après « Je veux » : « être contente », « avoir peur ».
export const etreFr = (adjectif, auxiliaire) => `${auxiliaire === 'avoir' ? 'avoir' : 'être'} ${adjectif}`;
export const sansArticle = (mots) => mots.replace(/^(?:de l'|l'|du |de la |des |les |le |la |une? |me )/, '');

// « un petit gâteau », « au petit ballon », « du lait chaud », « des chips chaudes » : l'adjectif posé avant son nom.
export function avecAdjectif(nom, { key, fr }, genre, pluriel) {
  const adj = pluriel ? `${fr}s` : fr;
  if (key !== 'grand' && key !== 'petit') return `${nom} ${adj}`;
  const f = genre === 'f';
  const [, article = '', mot] = /^(de l'|à l'|l'|du |de la |des |les |le |la |une |un |au |aux |à la |en )?(.*)$/.exec(nom);
  const devant = { "de l'": f ? 'une ' : 'un ', 'du ': 'un ', 'de la ': 'une ', "l'": f ? 'la ' : 'le ', "à l'": f ? 'à la ' : 'au ' }[article] ?? article;
  return `${devant}${adj} ${mot}`;
}

// Une personne : la phrase s'accorde avec elle. Le genre vient du mot écrit (« Mon frère », « خويا », « الطبيبة »), jamais deviné d'un prénom.
const MOT = (mots) => new RegExp(`(?:^|[^a-zà-ÿœ])(?:${mots})(?![a-zà-ÿœ])`, 'i');
const HOMMES = MOT('fr[èe]re|grand-fr[èe]re|papa|p[èe]re|grand-p[èe]re|papi|papy|oncle|tonton|cousin|garçon|fils|ami|voisin|copain|monsieur|neveu|jumeau');
const FEMMES = MOT('s(?:œ|oe)ur|maman|m[èe]re|grand-m[èe]re|mamie|mamy|tante|tata|cousine|fille|amie|voisine|copine|madame|nièce|jumelle|nounou|nourrice|[a-zà-ÿ]+(?:euse|ière|trice|esse)');
const HOMMES_AR = /(?:^|\s)(?:ال)?(?:خويا|خي|بابا|با|عمي|خالي|جدي|ولد|طبيب|معالج|أستاذ|صاحبي|جاري|راجل)(?=\s|$)/;
const FEMMES_AR = /(?:ة|تي)(?=\s|$)|(?:^|\s)(?:ماما|بنت|أخت|مي)(?=\s|$)/;
export function genreEcrit(card) {
  for (const [texte, hommes, femmes] of [[card.fr, HOMMES, FEMMES], [card.ar, HOMMES_AR, FEMMES_AR]]) {
    const [m, f] = [hommes.test(texte || ''), femmes.test(texte || '')];
    if (m !== f) return m ? 'm' : 'f';
    if (m) return null; // « Sœur / Frère » : les deux
  }
  return null;
}
const PLUSIEURS = /\bparents\b|\benfants\b|\bet\b|^les |\/|(?:frère|sœur|ami|amie|copain|copine|cousin|cousine|voisin|voisine)s$/i;
export const plusieurs = (mots) => PLUSIEURS.test(mots || '');

// 11.07 (réponse 15) : le genre d'un nom darija, pour son adjectif (« البيضة صغيرة », « السوق كبير »). Le premier mot compte (« شيتة سنان »).
// Finale « ة », « ا » ou « ى » : féminin, sauf quelques mots. Les autres féminins sont dans la liste : le corps, les mots pris au français, les pluriels de choses.
const FEMININS_DR = liste('دار عين ودن يد رجل شمس شمش كرش أرض طريق نار روح عقرب طابليط طوموبيل باغيط بريوش كريپ أومليت تروتينيت كونسول كرافاط مونطر فاليز سالوبيت بانيوار فرماسيان لابيلانص بوسيت برويت بريز كويت ناب سيرور سونيت كوزينيار كانتين ريكرياسيون سورتي لسيف بينس بيرسوز بيوش فيس سي راب ليم فيزيل سماء رسوم حوايج تقاشر كارطات كورات فقاعات نضاضر ليڭات دروج رفوف مناديل سنان ألعاب');
const MASCULINS_DR = liste('ما ماء شوكولا غنى برا غدا بعد عشا هوا دوا ضو شتاء ميناء ببغاء');
export function genreMotDarija(mot) {
  const premier = sansVoyelles(mot).split(/\s+/)[0].replace(/^(?:بال|لل|ال)(?=.{2})/, '');
  if (!premier || MASCULINS_DR.has(premier)) return premier ? 'm' : null;
  return /[ةاى]$/.test(premier) || FEMININS_DR.has(premier) || FEMININS_DR.has(premier.replace(/^ا/, 'أ')) ? 'f' : 'm';
}

// Verbes du lexique écrits à « je » (« نطيح ») dont les autres personnes sont régulières en darija : ن → ي (il), ت (elle).
// Écartés exprès : نفخ، نشف، نجح، نوّر (écrits sans le « ن » de la personne) et les verbes écrits au passé (جا، خدا…).
const REGULIERS = liste('نفيق نقوم نلبس نعري نشيط نمشط نتمخ نتنفس نكحب نعطس ندوق نبلع نمضغ نوجد نخلط نفرغ نعمر نسخن نبرد نشطف نمسح نحك نرجع ننقي نكنس نپاسي نخيط ندعز نجبد نحمل نعلي نحط نرمي نقبط نشد نطلق نقبل نخلص نبيع نقلب نلقى نربح نعيط نجاوب نسول نفسر نشم نقيس نفكر نعرف نفهم نتعلم ننسى نعقل نقرر نختار نجرب نبدا نكمل نحبس نمشي نطلع نهبط نزلق نطيح ننام نحلم نبتسم نصيح نحسب نصبغ نلون نلصق نقطع نطوي نبني نهرس نصلح نقاسم نعير نسلف نشكر نسلم نبوس نحن نطيب نبغي نعوم نهز نجمع نعرض نسالي نخوي');
const sansVoyelles = (mot) => String(mot || '').replace(/[\u064B-\u0652\u0640]/g, '').trim();

// Darija d'un verbe hors des tables. mots : { ar, dr } de la carte. Ce qui n'est pas sûr garde le mot de la carte.
export function formeDarija({ ar = '', dr = '' }, personne, temps, apresVouloir = false, latin = false) {
  const mot = latin ? dr : ar;
  if (!mot || (temps === 'past' && !apresVouloir)) return mot;
  const futur = temps === 'future' && !apresVouloir;
  if (personne === '1s') {
    if (!futur || !/^ن/.test(sansVoyelles(ar))) return mot;
    return latin ? `ghadi ${mot.charAt(0).toLowerCase()}${mot.slice(1)}` : `غادي ${mot}`;
  }
  if (!REGULIERS.has(sansVoyelles(ar)) || (latin && !/^n/i.test(mot))) return mot;
  const elle = personne === '3fs';
  const base = latin ? `${elle ? 't' : 'y'}${mot.slice(1)}` : `${elle ? 'ت' : 'ي'}${mot.slice(1)}`;
  if (apresVouloir) return base;
  if (futur) return latin ? `${elle ? 'ghada' : 'ghadi'} ${base}` : `${elle ? 'غادة' : 'غادي'} ${base}`;
  return latin ? `ka${base}` : `ك${base}`;
}
