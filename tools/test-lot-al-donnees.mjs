// test-lot-al-donnees.mjs — Lot AL (DON) : chaque entrée des tables de données passe ici (mots, traductions, textes arabes, images, sons).
// Node seul, aucune dépendance. Le TEXTE des fichiers est lu, pas seulement l'objet : une clé en double s'écrase en silence.
// Une règle fausse fait échouer l'essai, avec le fichier et la ligne. Une exception qui ne sert plus fait échouer aussi.
// Ce contrôle ne juge pas le sens d'une traduction : cela reste une relecture par une personne qui parle la langue.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { lire, lireJson, lireModule } from './lire-donnees.mjs';
import { compteRendu, controlerDepot, lirePrenoms } from './prenoms-prives.mjs';

for (const nom of ['Element', 'DocumentFragment', 'Document', 'HTMLElement']) globalThis[nom] ??= class {};
globalThis.window ??= globalThis;
globalThis.localStorage ??= { getItem: () => null, setItem() {} };

const RACINE = new URL('../', import.meta.url);
const texte = (p) => readFileSync(new URL(p, RACINE), 'utf8');
const json = (p) => JSON.parse(texte(p));
const existe = (p) => existsSync(new URL(p, RACINE));
const dossier = (p) => readdirSync(new URL(p, RACINE));
const importer = (p) => import(new URL(p, RACINE));

let total = 0; let rates = 0;
// Une règle : son nom, le nombre d'entrées passées, la liste des entrées fausses.
function regle(nom, passees, fausses) {
  total += passees;
  if (!passees) fausses = [...fausses, 'rien n’a été contrôlé : la règle est vide'];
  if (!fausses.length) { console.log(`✅ ${nom} (${passees})`); return; }
  rates += fausses.length;
  console.error(`❌ ${nom} : ${fausses.length} sur ${passees}`);
  for (const f of fausses.slice(0, 25)) console.error(`   ${f}`);
  if (fausses.length > 25) console.error(`   … et ${fausses.length - 25} autres`);
}
// Une liste d'exceptions : chacune doit servir au moins une fois, sinon elle cache un défaut futur.
class Exceptions {
  constructor(nom, valeurs) { this.nom = nom; this.reste = new Set(valeurs); this.tout = new Set(valeurs); }
  a(v) { if (!this.tout.has(v)) return false; this.reste.delete(v); return true; }
  fin() { return [...this.reste].map((v) => `exception inutile (${this.nom}) : ${v}`); }
}
const ARABE = /\p{Script=Arabic}/u;
const LATIN = /\p{Script=Latin}/u;
const TIFINAGH = /\p{Script=Tifinagh}/u;
const HAN = /\p{Script=Han}/u;
const court = (t) => JSON.stringify(t).slice(0, 110);

// ---------- 1. Tous les fichiers : clés en double, valeurs vides, espaces, caractères cassés ----------
const MODULES = [
  ...[1, 2, 3, 4, 5, 6].map((n) => `modules/lexique-words-${n}.js`), 'modules/game-words-dr.js',
  ...dossier('modules/').filter((f) => /^textes-ar-\d+\.js$/.test(f)).sort((a, b) => a.match(/\d+/) - b.match(/\d+/)).map((f) => `modules/${f}`),
  ...['de', 'en', 'es', 'it', 'nl', 'pt', 'tr', 'zh'].map((l) => `modules/i18n-${l}.js`),
  'modules/locales-data.js', 'modules/amazigh-lexicon-data.js', 'modules/morphology-data.js',
];
const jsonDe = (d) => dossier(d).flatMap((f) => (statSync(new URL(d + f, RACINE)).isDirectory() ? jsonDe(`${d}${f}/`) : f.endsWith('.json') ? [d + f] : []));
const JSONS = ['locales/', 'assets/', 'voix/', 'contenu/', 'scripts/voix-openai/', 'mobile/ios/App/App/Assets.xcassets/'].flatMap(jsonDe)
  .concat(dossier('tools/').filter((f) => f.endsWith('.json')).map((f) => `tools/${f}`), 'mobile/package.json', 'mobile/capacitor.config.json', 'package.json', 'vercel.json', 'manifest.webmanifest');
// Vides permis : colonnes facultatives du lexique, relecteur pas encore nommé, lettre muette du modèle de voix rifain.
const VIDE_PERMIS = /^(?:arStandard|dr(?:Lat|Ar)(?:Pluriel|Passe)|relecteur(?:Fr|Dr)?|dateRevision|secondVoice|fonction|legacyId|ɛ)$/;
// Contrôle, trait d'union invisible, espaces sans largeur, sens d'écriture forcé, marque d'ordre, caractère de remplacement, zone privée.
// eslint-disable-next-line no-control-regex
const CASSE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u206f\ue000-\uf8ff\ufeff\ufffd]|Ã[\u0080-\u00bf©¨]|â€/;
const fichiers = new Map();
{
  const fautes = [];
  // Témoin : le lecteur doit voir un doublon et une valeur abîmée, sinon tout le reste ne prouve rien.
  const temoin = lire('{"a":"1","b":"x ","a":"2","c":"caf\u0065\u0301"}');
  if (temoin.doublons.length !== 1 || temoin.feuilles.length !== 4) fautes.push('le lecteur de fichiers ne voit plus les doublons');
  let entrees = 0;
  for (const f of [...MODULES, ...JSONS]) {
    let r;
    try { r = f.endsWith('.js') ? lireModule(texte(f)) : lireJson(texte(f)); } catch (e) { fautes.push(`${f} illisible : ${e.message}`); continue; }
    fichiers.set(f, r);
    const n = f.includes('textes-ar') ? r.exports.TEXTES.length : r.feuilles.length;
    entrees += r.feuilles.length;
    console.log(`   ${f} : ${n} ${f.includes('textes-ar') ? 'textes' : 'valeurs'}`);
    for (const d of r.doublons) fautes.push(`${f}:${d.ligne} clé en double « ${d.chemin.join('/')} » (déjà ligne ${d.avant.ligne})`);
    for (const { chemin, ligne, valeur } of [...r.feuilles, ...r.cles.map((c) => ({ ...c, valeur: c.chemin.at(-1) }))]) {
      if (typeof valeur !== 'string') continue;
      const ou = `${f}:${ligne} ${chemin.slice(-2).join('/').slice(0, 60)}`;
      if (!valeur.trim()) { if (!VIDE_PERMIS.test(chemin.at(-1))) fautes.push(`${ou} valeur vide`); continue; }
      if (valeur !== valeur.trim() || / {2}/.test(valeur)) fautes.push(`${ou} espace en trop : ${court(valeur)}`);
      if (CASSE.test(valeur)) fautes.push(`${ou} caractère invisible ou cassé : ${court(valeur)}`);
      if (valeur !== valeur.normalize('NFC')) fautes.push(`${ou} accent décomposé : ${court(valeur)}`);
    }
  }
  regle(`Fichiers lus en entier : ${fichiers.size} fichiers, aucune clé en double, aucune valeur vide ou abîmée`, entrees, fautes);
}
const valeurDe = (f, nom = 'json') => fichiers.get(f).exports[nom];
const ligneDe = (f, chemin) => fichiers.get(f).feuilles.find((x) => x.chemin.join('/') === chemin.join('/'))?.ligne;

// ---------- 2. Textes arabes (textes-ar-1 à 11) ----------
const textes = MODULES.filter((f) => f.includes('textes-ar')).flatMap((f) => valeurDe(f, 'TEXTES').map((t, i) => ({ f, t, ligne: ligneDe(f, ['TEXTES', i, 0]) })));
const ici = (x) => `${x.f}:${x.ligne}`;
const cleTexte = (t) => t.replace(/[’‘ʼ`]/g, "'").replace(/[\u00a0\u202f\s]+/g, ' ').trim();
const trous = (t) => (String(t).match(/\{\w+\}/g) || []).filter((v) => v !== '{s}').sort().join(' '); // {s} : le « s » du pluriel, inutile hors du français
{
  const fautes = []; const vues = new Map();
  const DEUX_LANGUES = new Exceptions('phrases écrites en deux langues', ['Chiffres locaux (٠١٢٣) en arabe et darija', 'بالعربية · écriture arabe', 'Langue / اللغة / Language']);
  for (const x of textes) {
    const [fr, ...ar] = x.t;
    if (ar.length < 1 || ar.length > 2) fautes.push(`${ici(x)} ${ar.length + 1} colonnes`);
    if (ARABE.test(fr) && !DEUX_LANGUES.a(fr)) fautes.push(`${ici(x)} lettres arabes dans la phrase française : ${court(fr)}`);
    const k = cleTexte(fr);
    if (vues.has(k)) fautes.push(`${ici(x)} déjà dans ${ici(vues.get(k))} : ${court(fr)}`);
    vues.set(k, x);
    // Un trou collé à la fin d'un mot est un accord français (« mot{1} ») : l'arabe peut s'en passer, jamais en inventer un.
    const accord = new Set((fr.match(/(?<=\p{L})\{\d\}(?!\p{L})/gu) || []));
    for (const v of ar) {
      const la = new Set(v.match(/\{\d\}/g) || []); const voulus = new Set(fr.match(/\{\d\}/g) || []);
      if ([...la].some((t) => !voulus.has(t)) || [...voulus].some((t) => !la.has(t) && !accord.has(t))) fautes.push(`${ici(x)} trous différents : ${court(fr)} / ${court(v)}`);
    }
  }
  regle('Textes arabes : une seule valeur par phrase, mêmes trous {0}', textes.length, [...fautes, ...DEUX_LANGUES.fin()]);
}

// ---------- 3. Lettres latines dans une valeur arabe ou darija ----------
// Noms propres, sigles et codes qui s'écrivent en lettres latines partout.
const SIGLES = new Exceptions('sigles', ['ARASAAC', 'PECS', 'ABA', 'PDF', 'QR', 'CSV', 'iPhone', 'Android', 'Safari', 'Chrome', 'WhatsApp', 'Wi', 'Fi', 'OpenAI', 'MIT', 'Piper', 'rhasspy', 'Meta', 'MMS', 'CC', 'BY', 'NC', 'SA', 'Sergio', 'Palao', 'ATEC', 'ABC', 'PMID', 'DOI', 'KALI', 'XXXX', 'PEI', 'ABLLS']);
{
  const fautes = []; let passees = 0;
  const voir = (ou, v) => {
    passees += 1;
    for (const mot of String(v).replace(/\{\w+\}/g, ' ').match(/\p{Script=Latin}+/gu) || []) if (mot.length > 1 && !SIGLES.a(mot)) fautes.push(`${ou} « ${mot} » : ${court(v)}`);
  };
  for (const x of textes) for (const v of x.t.slice(1)) voir(ici(x), v);
  const ar = valeurDe('locales/ar.json'); const dr = valeurDe('locales/dr.json');
  for (const [l, o] of [['ar', ar], ['dr', dr]]) for (const [k, v] of [...Object.entries(o.ui), ...o.categories.entries()]) voir(`locales/${l}.json ${k}`, v);
  for (const [k, e] of Object.entries(ar.lexicon)) { voir(`locales/ar.json ${k}`, e.label); voir(`locales/ar.json ${k}`, e.tts); }
  for (const [k, v] of Object.entries(valeurDe('modules/game-words-dr.js', 'GAME_WORDS_DR'))) voir(`game-words-dr.js ${k}`, v[0]);
  for (const f of ['section-i18n-ar', 'section-i18n-dr-ar', 'clinic-i18n-ar', 'clinic-i18n-dr-ar']) for (const o of Object.values(await importer(`modules/${f}.js`))) if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (typeof v === 'string') voir(`${f} ${k}`, v);
  const verbes = (f, o, p) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') verbes(f, v, [...p, k]); else if (/Ar$/.test(p.at(-1) || '')) voir(`${f} ${p.join('.')}.${k}`, v); };
  verbes('morphology-data', valeurDe('modules/morphology-data.js', 'VERBS'), []);
  regle('Lettres latines dans l’arabe et la darija : seulement les noms propres et sigles admis', passees, [...fautes, ...SIGLES.fin()]);
}

// ---------- 4. Les 8 langues, l'arabe et la darija : mêmes clés, mêmes variables, mêmes images, bonne écriture ----------
const LANGUES = ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh'];
const { SECTIONS, GOALS } = await importer('modules/goals.js');
const { TX_FR_KEYS, tx } = await importer('modules/section-i18n.js');
const { CLINIC_FR } = await importer('modules/clinic-i18n.js');
{
  const FR = { TX: Object.fromEntries(TX_FR_KEYS.map((k) => [k, tx(k, 'fr')])), CLINIC: CLINIC_FR, GOAL: Object.fromEntries(GOALS.map((g) => [g.id, g.title])), SECTION: Object.fromEntries(SECTIONS.map((s) => [s.id, s.name])) };
  const tables = Object.fromEntries(LANGUES.map((l) => [l, Object.fromEntries(Object.entries(fichiers.get(`modules/i18n-${l}.js`).exports).map(([k, v]) => [k.replace(/_\w\w$/, ''), v]))]));
  for (const [nom, suffixe, liste] of [['ar', 'AR', ['section-i18n-ar', 'clinic-i18n-ar']], ['darija', 'DRA', ['section-i18n-dr-ar', 'clinic-i18n-dr-ar']], ['darija latine', 'DR', ['section-i18n-dr', 'clinic-i18n-dr']]]) {
    tables[nom] = {};
    for (const f of liste) for (const [k, v] of Object.entries(await importer(`modules/${f}.js`))) if (k.endsWith(`_${suffixe}`)) tables[nom][k.slice(0, -suffixe.length - 1)] = v;
  }
  const images = (t) => (String(t).match(/\p{Extended_Pictographic}/gu) || []).join('');
  const fautes = []; let passees = 0;
  for (const [l, tt] of Object.entries(tables)) {
    for (const nom of ['TX', 'CLINIC', 'GOAL', 'SECTION', ...Object.keys(tables.en)]) if (!tt[nom]) { if (LANGUES.includes(l) || FR[nom]) fautes.push(`${l} : table ${nom} absente`); }
    for (const [nom, o] of Object.entries(tt)) {
      const reference = FR[nom] || tables.en[nom];
      for (const k of Object.keys(reference)) if (!(k in o)) fautes.push(`${l} ${nom} : clé manquante « ${k} »`);
      for (const [k, v] of Object.entries(o)) {
        passees += 1;
        const ou = `${l} ${nom} « ${String(k).slice(0, 40)} »`;
        if (!(k in reference)) { fautes.push(`${ou} : clé en trop`); continue; }
        if (typeof v !== 'string') continue;
        // Les situations gardent la même clé pour toutes les langues : la référence est l'anglais, dont les trous sont ceux du code.
        const modele = FR[nom] ? FR[nom][k] : nom === 'SITUATION' || nom === 'STORY' || nom === 'EMOTION' ? tables.en[nom][k] : k;
        if (trous(v) !== trous(modele)) fautes.push(`${ou} : variables ${trous(v) || 'aucune'} au lieu de ${trous(modele) || 'aucune'}`);
        if (FR[nom] && images(v) !== images(modele)) fautes.push(`${ou} : images différentes, ${court(v)}`);
        const arabe = l === 'ar' || l === 'darija';
        if (!arabe && ARABE.test(v)) fautes.push(`${ou} : lettres arabes, ${court(v)}`);
        if (arabe && !ARABE.test(v) && /\p{L}/u.test(v)) fautes.push(`${ou} : pas d’arabe, ${court(v)}`);
        if (l === 'zh' && !HAN.test(v) && /\p{L}{3}/u.test(v)) fautes.push(`${ou} : pas de chinois, ${court(v)}`);
      }
    }
  }
  regle('Traductions des écrans et objectifs : mêmes clés, variables et images dans les 11 langues', passees, fautes);
}

// ---------- 5. locales/*.json : menus, catégories, cartes ----------
const { CATEGORIES, defaultCards } = await importer('data.js');
const cartes = defaultCards(); const carteDe = new Map(cartes.map((c) => [c.id, c]));
const { LOCALES } = await importer('modules/locales-data.js');
{
  const fautes = []; let passees = 0; const fr = json('locales/fr.json');
  // Sept mots du lexique, sans carte de départ, ont leur mot arabe ici (A18-23).
  const motsLexique = new Map((await importer('modules/lexique-data.js')).LEXIQUE.words.map((w) => [w.wordId, w.fr]));
  const AMAZIGH = ['rif', 'shi', 'tzm', 'zgh'];
  // Menus amazighs incomplets et connus (relecture d'un locuteur attendue, test-lot4-qualite) : 12 clés, les mêmes dans les 4 variétés.
  const attente = new Exceptions('menus amazighs', Object.keys(fr.ui).filter((k) => !(k in json('locales/shi.json').ui)));
  if (attente.tout.size > 12) fautes.push(`menus amazighs : ${attente.tout.size} clés manquantes, 12 connues`);
  for (const f of dossier('locales/')) {
    const l = f.slice(0, -5); const o = json(`locales/${f}`); const servi = LOCALES[l];
    if (o.code !== l) fautes.push(`${f} : code ${o.code}`);
    const mot = (e) => (typeof e === 'string' ? { label: e } : Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'grammar' && k !== 'disambiguation'))); // les notes de relecture ne sont pas servies
    const lexique = (t) => Object.fromEntries(Object.entries(t || {}).map(([id, e]) => [id, mot(e)]));
    if (JSON.stringify(lexique(o.lexicon)) !== JSON.stringify(lexique(servi?.lexicon))) fautes.push(`${f} : cartes différentes dans modules/locales-data.js (node tools/build-locales.mjs)`);
    for (const k of ['ui', 'uiLatin', 'categories']) if (JSON.stringify(o[k]) !== JSON.stringify(servi?.[k])) fautes.push(`${f} : ${k} différent dans modules/locales-data.js (node tools/build-locales.mjs)`);
    if (o.categories.length !== CATEGORIES.length) fautes.push(`${f} : ${o.categories.length} catégories pour ${CATEGORIES.length}`);
    for (const k of Object.keys(fr.ui)) if (!(k in o.ui) && !(AMAZIGH.includes(l) && attente.a(k))) fautes.push(`${f} : menu « ${k} » manquant`);
    for (const [k, v] of [...Object.entries(o.ui), ...o.categories.entries()]) {
      passees += 1;
      if (typeof k === 'string' && !(k in fr.ui)) fautes.push(`${f} : menu « ${k} » en trop`);
      if (fr.ui[k] && trous(v) !== trous(fr.ui[k])) fautes.push(`${f} ${k} : variables différentes`);
      const attendu = l === 'ar' || l === 'dr' ? ARABE : l === 'zgh' ? TIFINAGH : l === 'zh' ? HAN : LATIN;
      if (/\p{L}{2}/u.test(v) && !attendu.test(v)) fautes.push(`${f} ${k} : mauvaise écriture, ${court(v)}`);
      if (l !== 'ar' && l !== 'dr' && ARABE.test(v)) fautes.push(`${f} ${k} : lettres arabes, ${court(v)}`);
    }
    for (const [k, v] of Object.entries(o.uiLatin || {})) { passees += 1; if (!(k in fr.ui)) fautes.push(`${f} uiLatin ${k} : clé inconnue`); if (ARABE.test(v)) fautes.push(`${f} uiLatin ${k} : lettres arabes`); if (trous(v) !== trous(fr.ui[k])) fautes.push(`${f} uiLatin ${k} : variables différentes`); }
    if (o.uiLatin) for (const k of Object.keys(fr.ui)) if (!(k in o.uiLatin)) fautes.push(`${f} : menu latin « ${k} » manquant`);
    const mots = Object.entries(o.lexicon || {});
    if (mots.length) for (const c of cartes) if (!o.lexicon[c.id]) fautes.push(`${f} : carte ${c.id} sans mot`);
    for (const [id, e] of mots) {
      passees += 1;
      if (l === 'ar' && motsLexique.has(id)) { if (e.whenFr !== motsLexique.get(id)) fautes.push(`${f} ${id} : le mot du lexique est « ${motsLexique.get(id)} », pas « ${e.whenFr} »`); if (!ARABE.test(e.label)) fautes.push(`${f} ${id} : mauvaise écriture`); continue; }
      if (!carteDe.has(id)) { fautes.push(`${f} : carte inconnue ${id}`); continue; }
      if (e.whenFr && e.whenFr !== carteDe.get(id).fr) fautes.push(`${f} ${id} : la carte s’appelle « ${carteDe.get(id).fr} », pas « ${e.whenFr} »`);
      const attendu = l === 'ar' ? ARABE : l === 'zh' ? HAN : LATIN;
      if (!attendu.test(e.label)) fautes.push(`${f} ${id} : mauvaise écriture, ${court(e.label)}`);
      if (l !== 'ar' && ARABE.test(e.label)) fautes.push(`${f} ${id} : lettres arabes, ${court(e.label)}`);
      const genre = typeof e.gender === 'object' ? e.gender : null; const label = (x) => x?.label || x; // « Merci » en portugais et les émotions en arabe suivent l'enfant
      if (genre && (!genre.m || !genre.f || label(genre.f) !== e.label)) fautes.push(`${f} ${id} : il faut la forme garçon et la forme fille, le mot affiché est celle de la fille`);
      if (!genre && ((l === 'ar' && id.startsWith('c-emotions-')) || (l === 'pt' && id === 'c-base-merci'))) fautes.push(`${f} ${id} : une seule forme pour garçon et fille`);
    }
  }
  regle('locales/*.json : menus, 10 catégories et cartes complets, bonne écriture, copie servie à jour', passees, [...fautes, ...attente.fin()]);
}

// ---------- 6. Lexique et mots des jeux ----------
const { LEXIQUE } = await importer('modules/lexique-data.js');
const { GAME_WORDS_DR } = await importer('modules/game-words-dr.js');
const { toArabic, hasFrench, loadArabicTexts } = await importer('modules/texte-arabe.js');
await loadArabicTexts();
const voix = json('voix/index.json');
const nu = (t) => String(t || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"]/g, ' ').replace(/\s+/g, ' ').trim();
const large = (t) => nu(t).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const dits = new Set(Object.values(voix.dr).flatMap((t) => [nu(t), large(t)]));
const muet = (t) => !dits.has(nu(t)) && !dits.has(large(t));
const { TEXTES_ATTENDUS } = await import('./attendent-leur-son.mjs'); // 11.07 : mots relus par Aziz qui attendent le son d'Achird, liste fermée
const MUETS = new Exceptions('mots sans son', ['ختي / خويا', ...TEXTES_ATTENDUS]); // « Sœur / Frère » : deux mots, jamais dits d'un coup
{
  const fautes = []; const vus = new Map();
  const colonnes = { wordId: 'wordId', niveau: 'niveau', palier: 'palier', categorie: 'categorie', role: 'role', emoji: 'emoji', fr: 'fr', dr_lat: 'drLat', dr_ar: 'drAr', dr_lat_pluriel: 'drLatPluriel', dr_lat_passe: 'drLatPasse', dr_ar_pluriel: 'drArPluriel', dr_ar_passe: 'drArPasse', fonction: 'fonction' };
  const [tete, ...lignes] = texte('lexique/lexique-v1.csv').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map((l) => l.split(';'));
  if (lignes.length !== LEXIQUE.words.length) fautes.push(`le tableur a ${lignes.length} mots, les fichiers servis ${LEXIQUE.words.length}`);
  const tableur = new Map(lignes.map((l) => [l[0], Object.fromEntries(tete.map((c, i) => [c, l[i]]))]));
  const categories = new Set([...CATEGORIES, ...LEXIQUE.categories].map((c) => c.id));
  for (const w of LEXIQUE.words) {
    for (const cle of [w.wordId, w.legacyId && `carte ${w.legacyId}`]) { if (cle && vus.has(cle)) fautes.push(`${cle} en double`); vus.set(cle, w); }
    const l = tableur.get(w.wordId);
    if (!l) fautes.push(`${w.wordId} absent du tableur`); else for (const [c, k] of Object.entries(colonnes)) if (String(l[c] ?? '').trim() !== String(w[k] ?? '')) fautes.push(`${w.wordId} ${c} : tableur « ${l[c]} », servi « ${w[k]} »`);
    if (!categories.has(w.categorie)) fautes.push(`${w.wordId} : catégorie inconnue ${w.categorie}`);
    if (w.legacyId && !carteDe.has(w.legacyId)) fautes.push(`${w.wordId} : carte inconnue ${w.legacyId}`);
    for (const k of ['fr', 'drLat', 'drAr', 'emoji', 'role', 'niveau']) if (!w[k]) fautes.push(`${w.wordId} : ${k} vide`);
    for (const k of ['drAr', 'drArPluriel', 'drArPasse']) if (w[k] && (!ARABE.test(w[k]) || LATIN.test(w[k]))) fautes.push(`${w.wordId} ${k} : ${w[k]}`);
    for (const k of ['fr', 'drLat', 'drLatPluriel', 'drLatPasse']) if (ARABE.test(w[k])) fautes.push(`${w.wordId} ${k} : lettres arabes`);
    if (muet(w.drAr) && !MUETS.a(w.drAr)) fautes.push(`${w.wordId} : « ${w.drAr} » n’a pas de son`);
    for (const langue of ['ar', 'dr']) if (hasFrench(toArabic(w.fr, langue))) fautes.push(`${w.wordId} : « ${w.fr} » reste en français (${langue})`);
  }
  regle('Lexique : numéros uniques, catégories connues, égal au tableur, chaque mot a son arabe, sa darija et son son', LEXIQUE.words.length, [...fautes, ...MUETS.fin()]);
}
{
  const { buildMap, loadCorrections } = await importer('tools/generer-mots-jeux-dr.mjs');
  const { normWord } = await importer('modules/word-key.js');
  const { CATALOG } = await importer('modules/catalog.js');
  const attendu = buildMap(LEXIQUE.words, loadCorrections()); const fautes = [];
  const muetsJeux = new Exceptions('mots de jeux sans son', ['ختي / خويا', ...TEXTES_ATTENDUS]);
  // Mots 12 et 13 : le jeu dit maintenant « دجاج » et « ڭرعة » par le son d'une autre carte. Ces deux sons-ci disent encore l'ancien mot, qui sert
  // toujours (« دجاجة » la poule, « قرعة » la bouteille) ; speech.js ne les joue jamais pour le nouveau mot.
  const anciensSons = new Exceptions('sons de jeu d’un ancien mot', ['jeu-courgette', 'jeu-poulet']);
  for (const [k, [ar, lat]] of Object.entries(GAME_WORDS_DR)) {
    if (normWord(k) !== k) fautes.push(`clé « ${k} » jamais retrouvée (attendu « ${normWord(k)} »)`);
    if (JSON.stringify(attendu[k]) !== JSON.stringify([ar, lat])) fautes.push(`« ${k} » différent de sa source`);
    if (!lat || ARABE.test(lat)) fautes.push(`« ${k} » : écriture latine ${court(lat)}`);
    if (muet(ar) && !muetsJeux.a(ar)) fautes.push(`« ${k} » : « ${ar} » n’a pas de son`);
  }
  for (const k of Object.keys(attendu)) if (!GAME_WORDS_DR[k]) fautes.push(`« ${k} » manque`);
  const { mots } = json('scripts/voix-openai/jeux-dr.json');
  if (new Set(mots.map((m) => m.id)).size !== mots.length) fautes.push('jeux-dr.json : numéro en double');
  for (const m of mots) if (voix.dr[m.id] !== m.texte && !(anciensSons.a(m.id) && (!muet(m.texte) || TEXTES_ATTENDUS.includes(m.texte)))) fautes.push(`jeux-dr.json ${m.id} : « ${m.texte} », le son dit « ${voix.dr[m.id]} »`);
  for (const c of CATALOG) for (const langue of ['ar', 'dr']) if (hasFrench(toArabic(c.fr, langue))) fautes.push(`catalogue : « ${c.fr} » reste en français (${langue})`);
  regle('Mots des jeux : clés retrouvables, égaux à leur source, chacun a un son ; catalogue traduit', Object.keys(GAME_WORDS_DR).length + mots.length + CATALOG.length, [...fautes, ...muetsJeux.fin(), ...anciensSons.fin()]);
}

// ---------- 7. Conjugaison et amazigh ----------
{
  const m = await importer('modules/morphology-data.js'); const fautes = []; let passees = 0;
  const AMZ = ['shi', 'tzm', 'rif', 'zgh'];
  const LETTRES = { a: 'ⴰ', b: 'ⴱ', c: 'ⵛ', š: 'ⵛ', č: 'ⵛ', d: 'ⴷ', ḍ: 'ⴹ', f: 'ⴼ', g: 'ⴳ', ɣ: 'ⵖ', h: 'ⵀ', ḥ: 'ⵃ', i: 'ⵉ', j: 'ⵊ', k: 'ⴽ', l: 'ⵍ', m: 'ⵎ', n: 'ⵏ', q: 'ⵇ', r: 'ⵔ', ṛ: 'ⵕ', s: 'ⵙ', ṣ: 'ⵚ', t: 'ⵜ', ṭ: 'ⵟ', u: 'ⵓ', o: 'ⵓ', w: 'ⵡ', x: 'ⵅ', y: 'ⵢ', z: 'ⵣ', ẓ: 'ⵥ', ɛ: 'ⵄ', ε: 'ⵄ', ʷ: 'ⵯ', e: '', p: 'ⵒ', v: 'ⵠ' };
  const muette = (t) => t.replace(/[ⴻⵯ]/g, '').replace(/ⵞ/g, 'ⵛ').replace(/[·\s-]+/g, ' ').trim(); // « e » muet : écrit ou non, même mot
  const forme = (ou, o) => {
    passees += 1;
    if (!o?.lat || !o?.tif) { fautes.push(`${ou} : écriture manquante`); return; }
    if (LATIN.test(o.tif) || TIFINAGH.test(o.lat)) fautes.push(`${ou} : écritures mélangées`);
    if (muette([...o.lat.toLowerCase()].map((c) => LETTRES[c] ?? c).join('')) !== muette(o.tif)) fautes.push(`${ou} : « ${o.lat} » et « ${o.tif} » ne se lisent pas pareil`);
  };
  const { AMAZIGH_ENTRIES } = await importer('modules/amazigh-lexicon-data.js'); const vus = new Set();
  const connus = new Set([...cartes.map((c) => c.fr), ...LEXIQUE.words.map((w) => w.fr)]); const village = texte('modules/eye-and-packs.js').replace(/\\'/g, "'"); // cartes « Vie au village »
  for (const [fr, ...v] of AMAZIGH_ENTRIES) {
    if (vus.has(fr)) fautes.push(`amazigh : « ${fr} » en double`); vus.add(fr);
    if (v.length !== 4) fautes.push(`amazigh : « ${fr} » a ${v.length} variétés`);
    if (!connus.has(fr) && !village.includes(fr)) fautes.push(`amazigh : aucun mot ne s’appelle « ${fr} »`);
    v.forEach((o, i) => o && forme(`${fr} (${AMZ[i]})`, o));
  }
  for (const [id, o] of Object.entries(m.AMAZIGH_SUBJECTS)) for (const l of AMZ) forme(`${id} (${l})`, o[l]);
  for (const [v, o] of Object.entries(m.AMAZIGH_VERBS)) for (const [t, x] of Object.entries(o)) for (const [p, y] of Object.entries(x)) for (const z of Array.isArray(y) ? [y] : Object.values(y)) forme(`${v}.${t}.${p}`, { lat: z[0], tif: z[1] });
  regle('Amazigh : 4 variétés, l’écriture latine et le tifinagh se lisent pareil', passees, fautes.splice(0));
  passees = 0;
  for (const [v, o] of Object.entries(m.VERBS)) {
    if (o.cardId && !carteDe.has(o.cardId)) fautes.push(`verbe ${v} : carte inconnue ${o.cardId}`);
    for (const t of ['presFr', 'subDr', 'subAr', 'presDr', 'presAr', 'pastDr', 'pastAr']) for (const p of ['1s', '3ms', '3fs']) {
      passees += 1; const x = o[t]?.[p];
      if (!x) fautes.push(`verbe ${v} : ${t} ${p} manque`); else if (ARABE.test(x) !== t.endsWith('Ar')) fautes.push(`verbe ${v} : ${t} ${p} mauvaise écriture`);
      if (x && t.endsWith('Ar') && muet(x)) fautes.push(`verbe ${v} : « ${x} » n’a pas de son`);
    }
  }
  for (const [k, o] of Object.entries(m.ADJECTIVES)) for (const g of ['m', 'f']) { passees += 1; if (!ARABE.test(o.ar[g]) || muet(o.ar[g])) fautes.push(`adjectif ${k} ${g} : « ${o.ar[g]} » sans arabe ou sans son`); }
  for (const [k, o] of Object.entries(m.NOUNS)) { passees += 1; if (!ARABE.test(o.ar) || muet(o.ar)) fautes.push(`nom ${k} : « ${o.ar} » sans arabe ou sans son`); }
  regle('Conjugaison : toutes les personnes, bonne écriture, chaque forme darija a un son', passees, fautes);
}

// ---------- 8. Images, sons, chemins ----------
{
  const fautes = []; let passees = 0; const cite = (ou, p) => { passees += 1; if (!existe(p)) fautes.push(`${ou} : ${p} n’existe pas`); };
  const emoji = json('assets/emoji/index.json'); const mulberry = json('assets/mulberry/index.json'); const liste = Object.values(json('assets/manifest.json')).flat();
  const code = (e) => [...e].map((c) => c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).filter((c) => c !== 'FE0F').join('-');
  for (const [e, f] of Object.entries(emoji)) { cite(`emoji ${e}`, `assets/emoji/${f}`); if (code(e) !== f.replace('.svg', '').split('-').filter((c) => c !== 'FE0F').join('-')) fautes.push(`emoji ${e} : montre ${f}`); }
  for (const o of Object.values(mulberry)) for (const [k, f] of Object.entries(o)) cite(`mulberry ${k}`, `assets/mulberry/${f}`);
  // Lot AN : assets/images-mots.json donne un dessin à chaque mot du lexique. Même règle : le dessin existe, et il est gardé hors ligne.
  const mots = json('assets/images-mots.json');
  for (const [k, v] of Object.entries(mots)) { const f = v.split('|')[0]; cite(`mot ${k}`, `assets/${f}`); if (!liste.includes(f)) fautes.push(`mot ${k} : ${f} absent de assets/manifest.json`); }
  for (const f of liste) cite('assets/manifest.json', `assets/${f}`);
  if (new Set(liste).size !== liste.length) fautes.push('assets/manifest.json : fichier cité deux fois');
  const SANS_USAGE = new Exceptions('images orphelines', ['ball.svg', 'bubble_mixture.svg', 'drink_cold.svg']); // rangées, plus montrées : à décider
  const utiles = { emoji: new Set(Object.values(emoji)), mulberry: new Set(Object.values(mulberry).flatMap((o) => Object.values(o))), kalimati: new Set() };
  for (const f of [...Object.values(mulberry).flatMap((o) => Object.values(o)).filter((x) => x.startsWith('../')).map((x) => x.slice(3)), ...Object.values(mots).map((v) => v.split('|')[0])]) utiles[f.split('/')[0]].add(f.split('/')[1]);
  for (const [d, vus] of Object.entries(utiles)) for (const f of dossier(`assets/${d}/`).filter((x) => x.endsWith('.svg'))) { passees += 1; if (!vus.has(f) && !SANS_USAGE.a(f)) fautes.push(`assets/${d}/${f} : aucune entrée ne la montre`); }
  const SANS_IMAGE = new Exceptions('emojis sans image', ['👨‍👩‍👧', '🐾', '🔨']); // dessinés par le téléphone : à décider
  for (const x of [...LEXIQUE.words, ...LEXIQUE.categories]) { passees += 1; if (!emoji[x.emoji] && !SANS_IMAGE.a(x.emoji)) fautes.push(`${x.wordId || x.id} : ${x.emoji} n’a pas d’image`); }
  for (const i of json('manifest.webmanifest').icons) cite('manifest.webmanifest', i.src);
  for (const f of JSONS.filter((x) => /xcassets\/.+\/Contents\.json$/.test(x))) for (const i of json(f).images) cite(f, f.replace('Contents.json', i.filename));
  for (const f of json('package.json').scripts.test.matchAll(/tools\/[\w-]+\.mjs/g)) cite('package.json', f[0]);
  for (const r of json('vercel.json').redirects) { const p = r.destination.replace(/^\/(?:essai\/)?/, ''); cite('vercel.json', `${p}index.html`); }
  for (const s of json('contenu/mot-semaine.json')) { passees += 1; if (!carteDe.has(s.wordId)) fautes.push(`mot de la semaine : carte inconnue ${s.wordId}`); }
  regle('Images et chemins : tout ce qui est cité existe, aucune image oubliée', passees, [...fautes, ...SANS_USAGE.fin(), ...SANS_IMAGE.fin()]);
}
{
  const fautes = []; let passees = 0;
  for (const l of ['fr', 'dr']) {
    const sons = new Set(dossier(`voix/${l}/`).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)));
    for (const id of Object.keys(voix[l])) { passees += 1; if (!sons.has(id)) fautes.push(`voix/${l}/${id}.mp3 cité, absent`); }
    for (const id of sons) if (!(id in voix[l]) && !/^ami-/.test(id)) fautes.push(`voix/${l}/${id}.mp3 jamais cité`); // ami-* : prononcés par modules/friends.js
  }
  for (const l of ['rif', 'shi', 'tzm', 'zgh']) {
    const { entries, count } = json(`voix/amz-${l}-index.json`); const { mots } = json(`voix/amz-${l}-rapport.json`); const sons = new Set(dossier(`voix/${l}/`).map((f) => f.replace(/\.\w+$/, '')));
    if (count !== Object.keys(entries).length) fautes.push(`amz-${l}-index.json : ${count} annoncés, ${Object.keys(entries).length} écrits`);
    for (const id of Object.keys(entries)) { passees += 1; if (!sons.has(id)) fautes.push(`voix/${l}/${id} cité, absent`); if (mots[id]?.ecrit !== entries[id]) fautes.push(`amz-${l} ${id} : le rapport dit « ${mots[id]?.ecrit} »`); }
    for (const id of sons) if (!entries[id]) fautes.push(`voix/${l}/${id} jamais cité`);
  }
  const mesures = json('tools/mesures-voix.json');
  for (const id of Object.keys(voix.dr)) if (!mesures[id]) fautes.push(`mesures-voix.json : ${id} manque`);
  for (const id of Object.keys(mesures)) { passees += 1; if (!voix.dr[id]) fautes.push(`mesures-voix.json : ${id} inconnu`); }
  for (const [id, t] of Object.entries(json('tools/voix-a-refaire.json'))) { passees += 1; if (voix.dr[id] !== t.split(' | ')[0]) fautes.push(`voix-a-refaire.json ${id} : le son dit maintenant « ${voix.dr[id]} »`); }
  // Guide de prononciation : mêmes consonnes que la carte, sinon une voix refaite dirait un autre mot.
  const os = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/kh/g, 'X').replace(/gh/g, 'G').replace(/ch/g, 'C').replace(/7/g, 'h').replace(/9/g, 'q').replace(/8/g, 'd').replace(/[aeiouy' ?-]/g, '').replace(/(.)\1+/g, '$1').toLowerCase();
  for (const [id, guide] of Object.entries(json('scripts/voix-openai/prononciation.json'))) { passees += 1; const c = carteDe.get(id); if (!c) fautes.push(`prononciation.json : carte inconnue ${id}`); else if (os(guide) !== os(c.dr)) fautes.push(`prononciation.json ${id} : « ${guide} » pour la carte « ${c.dr} »`); }
  regle('Sons : chaque son cité existe, chaque son rangé est cité, mesures et guides à jour', passees, fautes);
}

// ---------- 9. Règles de langue d'Aziz ----------
{
  const fautes = [];
  // Ce que montre vraiment le mode darija, pour chaque texte de l'application.
  const REFUS = [[/بيت الما(?:ء)?(?![\u0621-\u06D3])|مرحاض|بيت الراحة/, 'toilettes = طواليط'], [/أنا تاني|أنا أيضا/, 'moi aussi = حتى أنا'], [/نقفز/, 'sauter = ننقز'], [/تونيل/, 'tunnel = نفق'], [/نحطم/, 'casser = نهرّس']];
  const darija = textes.flatMap((x) => ['5', 'Sami'].map((v) => [ici(x), toArabic(x.t[0].replace(/\{\d\}/g, v), 'dr')]));
  for (const [k, v] of Object.entries(GAME_WORDS_DR)) darija.push([`game-words-dr ${k}`, v[0]]);
  for (const w of LEXIQUE.words) darija.push([w.wordId, w.drAr]);
  for (const [k, v] of Object.entries(json('locales/dr.json').ui)) darija.push([`locales/dr.json ${k}`, v]);
  for (const c of cartes) darija.push([c.id, c.ar]);
  for (const [ou, v] of darija) for (const [re, nom] of REFUS) if (re.test(v)) fautes.push(`${ou} (${nom}) : ${court(v)}`);
  const FIXES = [['Toilettes', 'طواليط'], ['toilettes', 'طواليط'], ['Moi aussi', 'حتى أنا'], ['Tunnel', 'نفق'], ['Lumière', 'الضو'], ['Médicament', 'الدوا'], ['médicament', 'الدوا'], ['Médicament / Sirop', 'الدوا'], ['Casser', 'نهرّس'], ['Sauter', 'ننقز']];
  for (const [fr, mot] of FIXES) if (toArabic(fr, 'dr') !== mot) fautes.push(`« ${fr} » donne « ${toArabic(fr, 'dr')} » au lieu de « ${mot} »`);
  regle('Mots choisis par Aziz en darija (toilettes, moi aussi, tunnel, lumière, médicament, casser, sauter)', darija.length + FIXES.length, fautes);
}
{
  // Mode arabe classique : pas de mot darija. Les phrases écrites en darija latine (« Lyoum ghadi… ») gardent leur darija, elles ne servent qu'à elle.
  const DARIJA = /(?:^|[\s«"(/،])[وف]?(?:فين|شكون|فوقاش|علاش|شنو|تسنى|بغيت|بغيتي|بغا|دابا|بزاف|ديال\S*|واخا|هاد|غادي|باش|عافاك|راه|حيت|ماشي|بحال\S*|مزيان|شوية|دير|جيب|خويا|حدا|زيد|قول لي|قولو|واش|جلس)(?=[\s!؟?.،»")/:…]|$)/;
  // À décider par Aziz (constat D-13) : aucune version classique de ces phrases n'existe dans le projet.
  const ATTENTE = new Exceptions('darija en mode arabe', ['Papa demande : « Tu as faim ? »', 'Fais un long son « aaaa » : le ballon grandit tant que la voix dure.', 'Avant de quitter le parc : montrez « Maison » et dites « On rentre ».', '« Encore du ballon ! »', 'Encore du ballon !', 'Encore la chanson.', "Maman, encore, s'il te plaît.", "Faites rouler un ballon. Chaque fois que l'enfant le renvoie, dites « Encore ! » et montrez la carte.", 'Chantez une comptine connue, puis arrêtez-vous. Attendez un peu et montrez la carte « Encore ».']);
  const MOTS_DARIJA = /\d[a-z]|[a-z]\d|\b(?:ghadi|ntsenna|ngles|nb9a|chwiya|kursi|m9ess|zwin|ntqdaw|medrasa|kandir|kayji|khti|bghit|hadi|tsenn|zid|kaydarni|safi)\b/i;
  const fautes = [];
  for (const x of textes) if (DARIJA.test(x.t[1]) && !MOTS_DARIJA.test(x.t[0]) && !ATTENTE.a(cleTexte(x.t[0]))) fautes.push(`${ici(x)} ${court(x.t[0])} : ${court(x.t[1])}`);
  regle('Mode arabe classique : pas de darija dans la colonne arabe', textes.length, [...fautes, ...ATTENTE.fin()]);
}

// ---------- 10. Mots interdits (AGENTS.md) dans toutes les langues ----------
{
  const INTERDITS = [
    /\bsoign(?:ées?|és?|er|es?)\b|\bgu[ée]ri(?:r|t|e|es|son)?\b|\bth[ée]rapies?\b|\btraitements? (?:de|contre|du)\b|\bdiagnosti(?:c|cs|que|quer)\b|\bd[ée]pistages?\b|valid[ée]e?s? (?:m[ée]dicalement|cliniquement)/iu,
    /\btherap(?:y|ies)\b|\btreatments?\b|\bdiagnos\w*|\bheals?\b|\bcures?\b/iu,
    /\b(?:terapia|terapias|terapie|terapi|therapien?|therapie[ën]*)\b|\btratam?ientos?\b|\btratamentos?\b|\btrattament[oi]\b|\bBehandlung\w*|\bbehandeling\w*|\btedavi\w*|\bteşhis\w*/iu,
    /治疗(?!师)|诊断|疗法|医疗/u, /علاج|تشخيص|شفاء/u,
  ];
  // Deux emplois permis : le métier « Thérapeute » n'est pas ici (il ne contient pas ces mots) ; « Curé » et « cure-dent » n'existent pas dans les tables.
  const prenoms = lirePrenoms(texte('tools/prenoms-interdits.txt'));
  const fautes = []; let passees = 0;
  if (!prenoms.length) fautes.push('prenoms-interdits.txt est vide');
  for (const [f, r] of fichiers) for (const { ligne, chemin, valeur } of r.feuilles) {
    if (typeof valeur !== 'string' || !/\p{L}/u.test(valeur)) continue;
    passees += 1;
    for (const re of INTERDITS) if (re.test(valeur)) fautes.push(`${f}:${ligne} ${chemin.at(-1)} : ${court(valeur)}`);
    for (const p of prenoms) if (new RegExp(`(?<!\\p{L})${p}(?!\\p{L})`, 'iu').test(valeur)) fautes.push(`${f}:${ligne} : prénom interdit`);
  }
  regle('Aucun mot médical interdit, aucun nom inventé de la liste publique, dans toutes les langues', passees, fautes);
}

// ---------- 10 bis. Les vrais prénoms (11.07, réponse 73) : liste privée, tout le dépôt, aucun prénom dans le journal ----------
{
  const resultat = controlerDepot();
  const { ok, lignes } = compteRendu(resultat);
  for (const l of lignes) (ok ? console.log : console.error)(l);
  total += resultat.passes; if (!ok) rates += Math.max(1, resultat.endroits.length);
}

// ---------- 11. Clés que le code n'utilise plus ----------
{
  const sources = [...dossier('modules/').filter((f) => f.endsWith('.js') && !/^(?:i18n-\w\w|(?:section|clinic)-i18n-.+|textes-ar-\d+|locales-data)\.js$/.test(f)).map((f) => [f, texte(`modules/${f}`)]), ...['app.js', 'speech.js', 'editor.js', 'backup.js'].map((f) => [f, texte(f)])];
  const cherche = (k, sauf, plus = '') => { const re = new RegExp(`['"\`]${k}['"\`]`); return re.test(plus) || sources.some(([f, t]) => f !== sauf && re.test(t)); };
  const section = texte('modules/section-i18n.js');
  // Connues (audit A19-42) : gardées en attendant la décision, elles ne s'affichent nulle part.
  const ORPHELINES = new Exceptions('clés sans usage', ['languagesCount', 'gamesParentHint', 'orthoSub', 'orthoKid', 'peiHeading', 'nextHeading', 'daySub', 'adultsOnly', 'echoOn', 'quickOui', 'quickNon', 'quickHelp', 'tremor', 'tTalk', 'tPlay', 'tDay', 'tFeel']);
  const fautes = [];
  const listes = [[TX_FR_KEYS, 'section-i18n.js', section.slice(section.indexOf('const LANGUES'))], [Object.keys(CLINIC_FR), 'clinic-i18n.js', ''], [Object.keys(json('locales/fr.json').ui), '', '']];
  for (const [cles, sauf, plus] of listes) for (const k of cles) if (!cherche(k, sauf, plus) && !ORPHELINES.a(k)) fautes.push(`« ${k} » n’est plus utilisée`);
  regle('Clés de traduction : toutes utilisées par le code', listes.reduce((n, [c]) => n + c.length, 0), [...fautes, ...ORPHELINES.fin()]);
}

console.log(`Total : ${total} contrôles d’entrées.`);
if (rates) { console.error(`❌ Lot AL (DON) : ${rates} défaut(s) dans les tables de données.`); process.exit(1); }
console.log('✅ Lot AL (DON) : tables de données propres.');
