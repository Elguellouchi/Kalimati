// test-lot-ag-francais.mjs — « jamais de français en darija ni en arabe », vérifié depuis le code et non depuis les écrans visités.
// Usage : node tools/test-lot-ag-francais.mjs [dossier d'une autre version] [--liste]
// Le contrôle lit toutes les phrases écrites dans le code (même celles d'un écran jamais ouvert) et toutes les tables de langue.
// Il échoue si une seule phrase affichable ou parlée reste en français, en darija ou en arabe.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TROU, phrases } from './phrases-du-code.mjs';

const ICI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || ICI);
const LISTE = process.argv.includes('--liste');
const lire = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const charger = (f) => import(pathToFileURL(path.join(ROOT, 'modules', f)).href);
const modules = fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js'));
const fautes = [];
const faute = (ou, quoi) => fautes.push(`${ou} · ${quoi}`);

const { loadArabicTexts, toArabic, hasFrench } = await charger('texte-arabe.js');
await loadArabicTexts();
const repli = await charger('arabe-repli.js').then((m) => m.arabicFallback).catch(() => null);
const enArabe = (t, l) => { const r = toArabic(t, l); return hasFrench(r) && repli ? repli(t, l) || r : r; };
const LANGUES = [['dr', 'darija'], ['ar', 'arabe']];

// ---------- 1. Toutes les phrases du code ----------
// Fichiers qui ne contiennent que des traductions (vers l'arabe ou une autre langue) ou le dictionnaire : contrôlés plus bas ou ailleurs.
const TRADUCTIONS = /^(?:textes-ar-\d+|i18n-\w\w|section-i18n-.+|clinic-i18n-.+|lexique-words-\d+|darija-lexicon.*|amazigh.*|locales-data)\.js$/;
// Champs d'une autre langue : { fr: …, en: …, dr: … }. « dr » est la darija en lettres latines, choisie par le parent dans les réglages.
const AUTRE_LANGUE = /^(?:en|es|de|it|nl|pt|tr|zh|zgh|shi|tzm|rif|dr|ar|dra|drSay|drAr|drLat|lat|tif)$|_(?:DR|LAT|LATIN)$/;
const AFFICHE = /^(?:label|title|fr|frSay|sayFr|say|ask|hint|sub|who|text|note|help|desc|aria-label|placeholder|alt)$/;
const PETITS_MOTS = /(?:^|[\s'’«(])(?:le|la|les|un|une|des|du|de|mon|ma|mes|ton|ta|tes|son|sa|ses|je|tu|il|elle|on|nous|est|et|ou|pour|avec|dans|sur|sans|au|aux|ce|cette|pas|vous|votre|vos|plus|que|qui)(?=[\s,.!?:)])/i;
const phraseFrancaise = (t) => (/ /.test(t) && PETITS_MOTS.test(t)) || /[éèàêçôûîœ’]/.test(t) || /^\P{L}*[A-ZÀ-Ý][a-zà-ÿ]{2,}/u.test(t);
const code = (t) => /^caught|^\.{0,2}\/|^https?:|^[#.][\w-]+$|=>|^<<|[{};]\s*\n|^\d+px|^[\w-]+\/[\w.-]+$|:error$|2-digit|count-gone/.test(t);

// Laissés tels quels, avec la raison. Une ligne qui ne sert plus fait échouer le contrôle.
const PERMIS = [
  // Jamais montrés, jamais dits.
  [/^(?:Enter|Escape|Esc|Tab|Space|Spacebar|NumpadEnter|Arrow(?:Left|Right|Up|Down))$/, '*', 'touche du clavier'],
  [/^(?:\w*Error|UnhandledRejection|Content-Type|Bearer 5|MacIntel|Mac|TextToSpeech|Haptics|Filesystem|Share|AES-GCM|PBKDF2|HKDF|fr-FR|\w+[A-Z]+15:.*)$/, '*', 'mot technique'],
  [/^(?:code;jour;|switch scan réglage|places modifiées sans|Stockage du journal|liste du site|5\/Kalimati\/|\^|aeiouy|400 5px)/, '*', 'journal des erreurs, export, recherche dans le code'],
  [/^(?:Kalimati|Sergio Palao|Mulberry Symbols|OpenMoji|English|Español|Deutsch|Italiano|Português|Nederlands|Türkçe|hello|Azul|fr)$/, '*', 'nom propre, ou nom d’une langue écrit dans cette langue'],
  [/^(?:Pictogrammes : Sergio Palao|Licence MIT)/, '*', 'mention légale avec des noms propres'],
  [/^(?:Schlosser|Drysdale)/, 'modules/word-of-week.js', 'titre d’une étude, en anglais partout'],
  [/^(?:Daba : 5|Kmelt : 5|Akhir ssimana f 5)/, '*', 'darija en lettres latines, seulement si le parent choisit cette écriture'],
  // Règles de la phrase française : le code prend un autre chemin en darija et en arabe (inArabic, wantsArabic).
  [/./, 'modules/articles-fr.js', 'articles français'],
  [/./, 'modules/morphology-data.js', 'conjugaison française'],
  [/./, 'modules/conjugaison.js', 'conjugaison française (Lot AL, A19-06)'],
  [/^(?:Ana|⏺️ Luxa)$/, 'modules/morphology.js', 'darija latine et amazigh'],
  [/^(?:5 du 5|5 la 5)$/, 'speech.js', 'conjugaison française'],
  [/^(?:écrivent|une:|le:)/, 'modules/contenu-niveaux.js', 'phrases à trous françaises ; la version arabe est dans contenu-arabe.js'],
  [/^(?:Vé|Cha|Mou|Pou|pée|be|pe|de|te)$/, 'modules/content.js', 'syllabes de l’exercice français ; la version arabe est dans contenu-arabe.js'],
  [/^(?:à toi$|papa maman mama )/, 'modules/texte-arabe.js', 'listes internes du traducteur'],
  [/^(?:Voici (?:votre|le) lien|🔑 Code d'accès|🔒 \*Confidentialité|Touchez simplement|En ouvrant ce lien)/, 'modules/admin-beta.js', 'message WhatsApp de l’administrateur, envoyé hors de l’application'],
  [/^(?:past|present|future)$/, 'modules/strip-controller.js', 'clé de table'],
  [/^(?:Montre : 5 5 la boîte|Montre celui qui 5)$/, 'modules/ex-next.js', 'consigne assemblée : contrôlée plus bas avec tous les mots du catalogue'],
  [/^(?:Corriger l’exception JS|Ajuster l’ergonomie tactile sur grille)/, 'modules/error-log.js', 'rapport technique : nom du fichier en cause'],
  [/^b ma dafi$/, 'modules/ecriture-latine.js', 'darija en lettres latines, seulement si le parent choisit cette écriture'],
  [/^(?:Content-Range|Accept-Ranges|Content-Length|Partial Content|Offline|Gateway Timeout)$/, 'sw.js', 'mots du réseau entre le téléphone et le navigateur, jamais montrés'],
  [/^Montre 5 sur fond 5$/, 'modules/ex-next.js', 'consigne assemblée : contrôlée plus bas avec tous les mots du catalogue'],
  [/^Sami Dossier · 5$/, 'modules/pro-cabinet.js', 'le premier trou est un dessin, pas un prénom'],
];
// Phrases dont un trou ne reçoit jamais un prénom (nombre, verbe) : essayées avec un nombre seulement.
// Lot AL (A19, A14-75) : « 5 étapes », « 5 enfants sur ce téléphone » comptent. Le traducteur demande maintenant un vrai nombre devant (« Mon enfant » donnait « عدد الأطفال »).
const SANS_PRENOM = /^(?:Aujourd'hui : 5 essai|et 5$|Montre 5$|un 5$|Je 5|5 : 5 sur 5$|Case 5 : « 5 » ✔$|(?:5 · )?5 (?:essai|échange|dossier|épisode|étape|enfant|vidéo))/;
const servis = new Set();
const permis = (texte, fichier) => {
  const i = PERMIS.findIndex(([re, f]) => (f === '*' || f === fichier) && re.test(texte));
  if (i >= 0) servis.add(i);
  return i >= 0;
};

// Un morceau de page écrit en HTML ou en SVG : on en sort les textes visibles et ceux du lecteur d'écran.
const morceaux = (t) => (/<\/?[a-z][^>]*>/i.test(t)
  ? [...t.replace(/<!--[\s\S]*?-->/g, '').matchAll(/>([^<]+)|(?:aria-label|placeholder|title|alt)="([^"]+)"/g)].map((m) => (m[1] ?? m[2]).trim())
  : [t]);

let lues = 0;
const RACINE = ['app.js', 'speech.js', 'media.js', 'editor.js', 'backup.js', 'data.js', 'boot-guard.js', 'db.js', 'theme-boot.js', 'sw.js'];
if (ROOT === ICI) for (const f of RACINE) if (!fs.existsSync(path.join(ROOT, f))) faute(f, 'fichier attendu, pas lu : il a changé de nom ou de place');
const fichiers = [...modules.filter((f) => !TRADUCTIONS.test(f)).map((f) => `modules/${f}`), ...RACINE.filter((f) => fs.existsSync(path.join(ROOT, f)))];
for (const f of fichiers) {
  const toutes = phrases(lire(f));
  const avecArabe = new Set(toutes.filter((p) => /[\u0600-\u06FF]/.test(p.text)).map((p) => p.boite));
  const premier = new Map();
  for (const p of toutes) if (!premier.has(p.boite) && /[A-Za-zà-ÿ]{2}/.test(p.text)) premier.set(p.boite, p);
  const vues = new Set();
  for (const p of toutes) {
    if (p.champs.some((c) => AUTRE_LANGUE.test(c)) || /(?:[!=]==?|\bcase)\s*$/.test(p.avant)) continue; // autre langue, ou mot comparé dans le code
    if (/(?:logDiagnostic|console\.\w+|querySelector(?:All)?|classList\.\w+|getElementById|addEventListener|import|from|tx|T|ui|clinicT|text|lotLText|exTx)\($/.test(p.avant.replace(/`x`|'x'|"x"/g, '').trimEnd())) { if (!/ /.test(p.text.trim())) continue; }
    // t('close') : un mot simple passé à une fonction qui n'affiche ni ne parle est une clé.
    const appel = /(?:^|[^\w$.])([\w$]+)\($/.exec(p.avant.trimEnd());
    if (appel && /^[a-z]\w*$/.test(p.text) && !/^(?:h|btn|speak|say\w*|toast|praise|askLine|iconLabel)$/.test(appel[1])) continue;
    for (const brut of morceaux(p.text)) {
      const modele = brut.replace(/\{\w+\}|%\w+%/g, TROU).trim();
      // « essai${s} » : une fin de mot. Ailleurs, un trou reçoit un nombre, puis un prénom (un seul à la fois).
      const serre = modele.replace(new RegExp(`(?<=\\p{L}|${TROU})${TROU}`, 'gu'), '');
      const trous = serre.split(TROU);
      const avec = (n) => trous.reduce((dit, bout, i) => dit + (i - 1 === n ? 'Sami' : '5') + bout);
      const t = avec(-1);
      if (vues.has(t) || !/[A-Za-zà-ÿ]{2}/.test(t) || code(t)) continue;
      const champ = p.champs.at(-1) || '';
      const mot = AFFICHE.test(champ) && !/^[a-z]+(?:[A-Z_]\w*)+$/.test(t); // « seeTitle » est une clé de table, pas un mot
      if (!mot && !phraseFrancaise(t)) continue;
      vues.add(t); lues += 1;
      const reste = LANGUES.filter(([l]) => hasFrench(enArabe(t, l)) || (/[←→]/.test(t) && hasFrench(enArabe(t.replace(/[←→]/g, (f) => (f === '←' ? '→' : '←')), l))) || (!SANS_PRENOM.test(t) && trous.slice(1).some((_, n) => hasFrench(enArabe(avec(n), l).replaceAll('Sami', '')))));
      if (!reste.length || permis(t, f)) continue;
      // Darija en lettres latines, avec sa version arabe à côté : jamais le premier texte de la liste, qui est le français.
      if (avecArabe.has(p.boite) && premier.get(p.boite) !== p) continue;
      faute(`${f}:${p.ligne}`, `« ${t.slice(0, 140)} » reste en français en ${reste.map(([, n]) => n).join(' et en ')}`);
    }
  }
}

// La page de départ : ses textes écrits en dur, visibles ou lus par le lecteur d'écran.
if (fs.existsSync(path.join(ROOT, 'index.html'))) {
  const page = lire('index.html').replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|head)\b[\s\S]*?<\/\1>/g, '');
  const textes = new Set([...page.matchAll(/>([^<]+)|\b(?:aria-label|placeholder|title|alt)="([^"]+)"/g)].map((m) => (m[1] ?? m[2]).replaceAll('&amp;', '&').trim()).filter((t) => /[A-Za-zà-ÿ]{2}/.test(t)));
  if (textes.size < 30) faute('index.html', `page illisible par le contrôle (${textes.size} textes)`);
  for (const t of textes) {
    lues += 1;
    if (t === 'FR' || t === 'DR') continue; // le nom court de la langue sur le bouton : le même dans toutes les langues
    const reste = LANGUES.filter(([l]) => hasFrench(enArabe(t, l)));
    if (reste.length) faute('index.html', `« ${t.slice(0, 140)} » reste en français en ${reste.map(([, n]) => n).join(' et en ')}`);
  }
}

// Phrases assemblées : « ${nom}${mis ? ', porté' : ''} » est essayée avec chaque bout écrit dans ses trous.
let assemblees = 0;
for (const f of fichiers) for (const p of phrases(lire(f))) {
  if (!p.options?.some((list) => list.some((o) => /[A-Za-zà-ÿ]{3}/.test(o))) || p.champs.some((c) => AUTRE_LANGUE.test(c)) || /<[a-z]/i.test(p.text)) continue;
  if (/inArabic\(\)\s*\?/.test(p.avant)) continue; // branche française d'un choix fait par le code
  const bouts = p.text.split(TROU);
  p.options.forEach((list, n) => list.forEach((option) => {
    if (!/[A-Za-zà-ÿ]{3}/.test(option) || /[\u0600-\u06FF]/.test(option) || code(option)) return;
    let t = bouts.reduce((dit, bout, i) => dit + (i - 1 === n ? option.replaceAll(TROU, '5') : (/[\p{L})]$/u.test(dit) ? '' : (i === 1 && !bouts[0] ? 'Sami' : '5'))) + bout).trim();
    if (!phraseFrancaise(t) || code(t)) return;
    if (SANS_PRENOM.test(t.replace(/^Sami /, '5 '))) t = t.replace(/^Sami /, '5 '); // un nombre, jamais un prénom
    assemblees += 1;
    const reste = LANGUES.filter(([l]) => hasFrench(enArabe(t, l).replaceAll('Sami', '')));
    if (reste.length && !permis(t, f)) faute(`${f}:${p.ligne}`, `assemblée « ${t.slice(0, 140)} » reste en français en ${reste.map(([, n1]) => n1).join(' et en ')} : ${enArabe(t, reste[0][0]).slice(0, 80)}`);
  }));
}

// ---------- 2. Toutes les tables de langue ----------
// Une table *-i18n.js oubliée dans le filet, une phrase sans darija ou sans arabe, un « fr » reçu par erreur : tout est refusé.
const textesModules = Object.fromEntries(modules.map((f) => [f, lire(`modules/${f}`)]));
const tables = modules.filter((f) => /-i18n\.js$/.test(f));
const filet = textesModules['filet-arabe.js'] || '';
if (!filet) faute('modules/filet-arabe.js', 'le filet des tables de langue n’existe pas');
for (const f of tables) if (filet && !filet.includes(`./${f}`) && !textesModules['lot-x-i18n.js'].includes(f) && f !== 'lot-x-i18n.js') faute(`modules/${f}`, 'table de langue absente du filet (modules/filet-arabe.js)');
const langues = await charger('languages.js');
const section = await charger('section-i18n.js');
const clinic = await charger('clinic-i18n.js');
const lotL = await charger('lot-l-i18n.js');
langues.setDarijaScript?.('arabe');
const cles = (f, racine, sous) => [...new Set(phrases(textesModules[f]).filter((p) => p.champs[0] === racine && (!sous || p.champs[1] === sous)).map((p) => p.champs[sous ? 2 : 1]).filter(Boolean))];
const TABLES = [
  ['section-i18n.js', [...cles('section-i18n.js', 'TX', 'fr'), ...cles('section-i18n.js', 'EX_UI_FR')], section.tx],
  ['clinic-i18n.js', cles('clinic-i18n.js', 'CLINIC_FR'), clinic.clinicT],
  ['lot-l-i18n.js', cles('lot-l-i18n.js', 'LOT_L_TEXT', 'fr'), lotL.lotLText],
];
let entrees = 0;
for (const [f, keys, lire1] of TABLES) {
  if (keys.length < 5) faute(`modules/${f}`, `table illisible par le contrôle (${keys.length} clés)`);
  for (const [code, nom] of LANGUES) {
    section.setActiveLang(code);
    // La langue de l'écran, puis « fr » ou rien reçu par défaut : la table doit rendre la langue de l'enfant.
    for (const langue of [code, 'fr', undefined]) for (const key of keys) {
      entrees += 1;
      const dit = String(lire1(key, langue) ?? '').replace(/\{\w+\}/g, '5');
      if (hasFrench(dit)) faute(`modules/${f}`, `« ${key} » sort en français en ${nom} (langue reçue : ${langue}) : « ${dit.slice(0, 80)} »`);
    }
  }
}
section.setActiveLang('fr');

// Consignes assemblées dans les jeux : essayées avec tous les mots du catalogue.
const exI18n = await charger('ex-i18n.js');
const articles = await charger('articles-fr.js').catch(() => null);
const { CATALOG, GROUPS } = await charger('catalog.js');
if (ROOT === ICI && (!articles || !GROUPS?.length)) faute('modules/articles-fr.js', 'consignes des jeux non essayées : articles ou groupes introuvables');
if (articles) for (const [code, nom] of LANGUES) {
  section.setActiveLang(code);
  const asks = new Set((GROUPS || []).map((g) => `Montre celui qui ${articles.horsGroupe(g)}`));
  for (const c of CATALOG) {
    asks.add(`Montre : ${articles.leMot(c)} derrière la boîte`).add(`Montre ${articles.leGrand('petit', c)}`).add(`Montre ${articles.leGrand('grand', c)} sur fond rose`).add(`Trouve ${articles.leMot(c)}`).add(`Tu veux ${articles.unMot(c)} ?`);
  }
  for (const ask of asks) {
    entrees += 1;
    const dit = enArabe(exI18n.exInstruction(ask, code, { stage: 1, turn: 0 }), code);
    if (hasFrench(dit)) faute('modules/ex-next.js', `consigne « ${ask} » en français en ${nom} : « ${dit} »`);
  }
}
section.setActiveLang('fr');

// ---------- 3. Mots français écrits en lettres arabes ----------
const DEGUISES = /(?:^|[^\u0621-\u06D3])(?:ال|لل|بال|فال|وال|ف|ب|ل|و|د)?(أوتوكولان\S*|بلانينغ|موديل|كونسين\S*|سابليي?\S*|ويكاند|أورتوفون\S*|بروغرام|كونصون\S*|فويال|سكراش|ميسيون|كليك\S*|بونوس|سكور|ليفل|نيفو|لوغات|لوطو|سيانس|كادو|جويي|فيش|بوطون|بارتاجي|أوبجيكتيف|إيموسيون|أكتيفيتي|ريكومبانس)(?![\u0621-\u06D3])/;
for (const f of modules) for (const p of phrases(textesModules[f])) { const m = DEGUISES.exec(p.text); if (m) faute(`modules/${f}:${p.ligne}`, `mot français en lettres arabes « ${m[1]} » dans « ${p.text.slice(0, 80)} »`); }

// ---------- 4. Langue gardée en mémoire ----------
// C'est la cause du défaut du 22 décembre : rewards-kids.js gardait « let rewardsLang = 'fr' » tant qu'aucun jeu n'avait été ouvert.
const GARDEES = { 'section-i18n.js': 'activeLang', 'ecran-arabe.js': 'current|wanted' };
for (const [f, texte] of Object.entries(textesModules)) for (const m of texte.matchAll(/^(?:export )?let (\w+) = 'fr'/gm)) {
  if (GARDEES[f] && new RegExp(`^(?:${GARDEES[f]})$`).test(m[1])) continue;
  faute(`modules/${f}`, `« ${m[1]} » garde le français en mémoire : lire getActiveLang() au moment d'afficher`);
}

// ---------- 5. La voix ----------
const speech = lire('speech.js');
if (!/noterFrancais\(run\.text/.test(speech)) faute('speech.js', 'un texte resté en français est encore lu par la voix française');
// ex-academic.js : le nom d'une lettre latine du prénom (Lot AL, A14-03), comme le tracé d'une lettre dans trace-sound.js.
// stories.js : seulement la phrase que le parent a écrite dans son histoire (Lot AL, A15-50), montrée et dite telle quelle.
// voix-famille.js (11.19) : il ne la demande pas, il laisse passer telle quelle la phrase qu'un autre fichier de cette liste a demandée.
const VOULUS = ['modules/voix-famille.js', 'modules/trace-sound.js', 'modules/ex-academic.js', 'modules/stories.js', 'modules/backup-ui.js', 'modules/dashboard-voix.js', 'modules/admin-files.js'];
// speech.js définit « enFrancais » ; tous les autres fichiers de l'application sont regardés.
for (const f of [...modules.map((m) => `modules/${m}`), ...fichiers.filter((x) => !x.includes('/') && x !== 'speech.js')]) if (/enFrancais/.test(lire(f)) && !VOULUS.includes(f)) faute(f, 'demande la voix française : à justifier dans ce contrôle');
if (ROOT === ICI) for (const f of VOULUS) if (!/enFrancais/.test(lire(f))) faute('contrôle', `exception inutile : ${f} ne demande plus la voix française`);

if (ROOT === ICI) PERMIS.forEach(([re, f, pourquoi], i) => { if (!servis.has(i)) faute('contrôle', `exception inutile : ${re} (${f}, ${pourquoi})`); });
if (LISTE) console.log(fautes.join('\n'));
console.log(`${lues} phrases et ${assemblees} phrases assemblées lues dans ${fichiers.length} fichiers, ${entrees} lectures de tables.`);
if (fautes.length) { console.error(`❌ ${fautes.length} défaut(s) : du français peut sortir en darija ou en arabe :\n${fautes.slice(0, 40).join('\n')}`); process.exit(1); }
console.log('✅ Aucune phrase du code ne sort en français en darija ni en arabe.');
