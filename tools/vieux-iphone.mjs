// vieux-iphone.mjs — lit le code servi comme un navigateur le lit, et dit ce qu'un vieil iPhone ne comprend pas. Outil de tools/test-vieux-iphone.mjs.
// Pourquoi : une seule écriture trop récente rend un fichier illisible, donc toute l'application. « Regarder derrière » dans une recherche de texte,
// (?<=…) ou (?<!…), n'existe que depuis iOS 16.4 : de la 11.01 à la 11.21, un iPhone plus ancien montrait une page vide.
// Une recherche dans le fichier brut ne suffit pas : un commentaire peut citer ces signes, un texte peut les cacher (« \x3c »). Le lecteur sépare donc
// noms, textes, gabarits, commentaires, expressions régulières et divisions. S'il se perd, il s'arrête avec une erreur : jamais un « rien trouvé » faux.
// « Regarder derrière » est refusé dans tout motif, tout texte et tout gabarit, même s'il ne sert pas de motif : le code servi n'en a aucun besoin.
// Aucune dépendance. Numéros d'iOS relus le 31/12/2026 dans les notes de version d'Apple (Safari 14, 14.1 = iOS 14.5, 15, 15.4, 16, 16.2, 16.4) et de WebKit (15.5) ;
// ceux de la 17 et d'après, « drapeau d » et ce que ces notes ne citent pas sont écrits de mémoire. 99 : sur aucun iPhone, ou pas vérifié.
// Relus le 01/01/2027 dans la table de MDN : champ static (14.5), getDirectory (15.2), Intl.supportedValuesOf, :has() et :focus-visible (15.4), Intl.DurationFormat (16.4).

import path from 'node:path';

// ---------- Les planchers ----------
// Monter un plancher ferme l'application à des familles : c'est une décision d'Aziz, pas un moyen de passer au vert.
export const PLANCHER_LANGAGE = 14; // tout le code servi se lit depuis iOS 14.0 (« ||= » et « ??= » : 11 endroits)
export const PLANCHER_FONCTIONS = 15; // et ne demande aucune fonction plus récente qu'iOS 15.0, sauf les exceptions comptées dans l'essai
export const PLANCHER_STYLE = 15;

// ---------- Le lecteur de JavaScript ----------
const BLANC = /[\s\uFEFF]+/y;
const NOM = /[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*/uy;
const NOMBRE = /(?:0[xX][\da-fA-F_]+|0[oO][0-7_]+|0[bB][01_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?[\d_]+)?)n?/y;
const SIGNE = /\?\?=|\|\|=|&&=|>>>=|\.\.\.|===|!==|\*\*=|<<=|>>=|>>>|=>|\?\?|\?\.(?!\d)|\|\||&&|\+\+|--|\*\*|==|!=|<=|>=|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|<<|>>|[{}()[\];,<>+\-*/%&|^!~?:=.]/y;
const LETTRES_FINALES = /[\p{ID_Continue}$]*/uy;
const MOTS_AVANT_MOTIF = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do', 'await', 'yield', 'instanceof', 'extends']);
const MOTS_A_PARENTHESE = new Set(['if', 'while', 'for', 'with']);
const ECHAPPE = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
const decoder = (brut) => brut.replace(/\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2})|(\r?\n)|([^]))/gi, (tout, a, b, c, suite, un) => {
  if (a || b || c) return String.fromCodePoint(parseInt(a || b || c, 16));
  return suite ? '' : ECHAPPE[un] ?? un;
});

/**
 * Rend les morceaux du code : { sorte, texte, debut, ligne }. Sortes : nom, prive (#x), nombre, texte, gabarit (un bout de `…`), motif, signe.
 * `texte` d'une chaîne ou d'un gabarit : son contenu décodé. Un bout de gabarit porte `tete` (le premier) et `suite` (un trou vient après). Un motif porte aussi `corps` et `drapeaux`.
 * Un signe « ( », « [ » ou « { » porte `fin`, le numéro du morceau qui le ferme ; un nom « await » porte `dehors` : vrai hors de toute fonction.
 */
export function lireJs(code) {
  const out = []; const pile = []; const n = code.length;
  let i = 0; let ligne = 1; let compte = 0;
  const ligneA = (p) => { for (; compte < p; compte += 1) if (code.charCodeAt(compte) === 10) ligne += 1; return ligne; };
  const perdu = (quoi) => new Error(`${quoi}, ligne ${ligneA(i)} : ${code.slice(i, i + 40).split('\n')[0]}`);
  const prendre = (re) => { re.lastIndex = i; return re.exec(code)?.[0] ?? ''; };
  const poser = (sorte, texte, debut, plus) => { out.push({ sorte, texte, debut, ligne: ligneA(debut), ...plus }); };
  const est = (m, texte) => m !== undefined && m.sorte === 'signe' && m.texte === texte;
  const propriete = (k) => est(out[k - 1], '.') || est(out[k - 1], '?.');
  const mot = (k) => (out[k]?.sorte === 'nom' && !propriete(k) ? out[k].texte : '');
  const fichier = { signe: '', ternaires: 0 }; // le niveau du fichier, hors de toute parenthèse
  const haut = () => pile[pile.length - 1] || fichier;

  // Une barre « / » ouvre-t-elle une expression régulière ici, ou est-ce une division ?
  const motifPossible = () => {
    const k = out.length - 1; const m = out[k];
    if (!m || m.suite) return true; // début du fichier, ou début d'un trou « ${ »
    if (m.sorte === 'nom') return MOTS_AVANT_MOTIF.has(m.texte) && !propriete(k);
    if (m.sorte !== 'signe') return false;
    if (m.texte === ')' || m.texte === '}') return m.instruction === true;
    return ![']', '++', '--'].includes(m.texte);
  };
  const apresValeur = () => {
    const k = out.length - 1; const m = out[k];
    if (!m || m.suite) return false;
    if (m.sorte === 'nom') return !MOTS_AVANT_MOTIF.has(m.texte) || propriete(k);
    return m.sorte !== 'signe' || [')', ']', '}'].includes(m.texte);
  };
  // Une accolade ouvre-t-elle des instructions (corps, bloc) ou un objet ? Après un bloc, « / » commence un motif ; après un objet, une division.
  const ouvreBloc = () => {
    const k = out.length - 1; const m = out[k];
    if (!m) return true;
    if (m.sorte === 'nom') return !MOTS_AVANT_MOTIF.has(m.texte) || ['else', 'do'].includes(m.texte) || propriete(k);
    if (m.sorte !== 'signe') return !m.suite;
    if (m.texte === ':') return m.etiquette === true;
    if (m.texte === '{') return haut().bloc !== false;
    return [')', '=>', ';', '}'].includes(m.texte);
  };
  // Le mot « async » est-il devant ces parenthèses de paramètres ? « async function* nom( », « async nom( », « async ( ».
  const asyncDevant = (k) => {
    let j = k - 1;
    if (['nom', 'texte', 'prive', 'nombre'].includes(out[j]?.sorte) && !['async', 'function'].includes(out[j].texte)) j -= 1;
    if (est(out[j], '*')) j -= 1;
    if (out[j]?.sorte === 'nom' && out[j].texte === 'function') j -= 1;
    return out[j]?.sorte === 'nom' && out[j].texte === 'async';
  };
  const corpsAsync = () => { // l'accolade qui s'ouvre suit-elle les paramètres d'une fonction async ?
    const k = out.length - 1;
    if (est(out[k], '=>')) return flecheAsync(k);
    return est(out[k], ')') && asyncDevant(out[k].debutDe);
  };
  const flecheAsync = (k) => (est(out[k - 1], ')') ? out[out[k - 1].debutDe - 1]?.texte === 'async' : out[k - 2]?.sorte === 'nom' && out[k - 2].texte === 'async');

  const ouvrir = (texte, plus) => { poser('signe', texte, i, { fin: -1 }); pile.push({ signe: texte, place: out.length - 1, ternaires: 0, ...plus }); };
  const fermer = (texte, attendu) => {
    const p = pile.pop();
    if (!p || p.signe !== attendu) throw perdu(`« ${texte} » ne ferme rien`);
    if (p.place >= 0) out[p.place].fin = out.length;
    return p;
  };
  const gabarit = (tete) => { // du texte d'un gabarit jusqu'à son ` ou jusqu'au prochain ${
    const debut = i; let j = i;
    while (j < n && code[j] !== '`' && !(code[j] === '$' && code[j + 1] === '{')) j += code[j] === '\\' ? 2 : 1;
    if (j >= n) throw perdu('gabarit sans fin');
    const trou = code[j] === '$';
    poser('gabarit', decoder(code.slice(debut, j)), debut, { suite: trou, tete });
    i = j + (trou ? 2 : 1);
    if (trou) pile.push({ signe: '${', place: -1, ternaires: 0, bloc: false });
  };
  const motif = () => {
    const debut = i; let j = i + 1; let classe = false;
    while (j < n && code[j] !== '\n' && (code[j] !== '/' || classe)) {
      if (code[j] === '\\') j += 1; else if (code[j] === '[') classe = true; else if (code[j] === ']') classe = false;
      j += 1;
    }
    if (code[j] !== '/') throw perdu('expression régulière sans fin');
    const corps = code.slice(debut + 1, j); i = j + 1;
    const drapeaux = prendre(LETTRES_FINALES); i += drapeaux.length;
    poser('motif', `/${corps}/${drapeaux}`, debut, { corps, drapeaux });
  };

  if (code.startsWith('#!')) i = code.indexOf('\n') < 0 ? n : code.indexOf('\n');
  while (i < n) {
    const blanc = prendre(BLANC); if (blanc) { i += blanc.length; continue; }
    const c = code[i]; const d = code[i + 1];
    if (c === '/' && d === '/') { const j = code.indexOf('\n', i); i = j < 0 ? n : j; continue; }
    if (c === '/' && d === '*') { const j = code.indexOf('*/', i + 2); if (j < 0) throw perdu('commentaire sans fin'); i = j + 2; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1; while (j < n && code[j] !== c && code[j] !== '\n') j += code[j] === '\\' ? 2 : 1;
      if (code[j] !== c) throw perdu('texte sans guillemet de fin');
      poser('texte', decoder(code.slice(i + 1, j)), i); i = j + 1; continue;
    }
    if (c === '`') { i += 1; gabarit(true); continue; }
    if (c === '/' && motifPossible()) { motif(); continue; }
    if (c === '#') { i += 1; const nom = prendre(NOM); if (!nom) throw perdu('signe inconnu'); poser('prive', `#${nom}`, i - 1); i += nom.length; continue; }
    if (/\d/.test(c) || (c === '.' && /\d/.test(d || ''))) { const nombre = prendre(NOMBRE); poser('nombre', nombre, i); i += nombre.length; continue; }
    const nom = prendre(NOM);
    if (nom) {
      // « async () => 1 », à la ligne, « await f() » : sans point-virgule, un nom juste après une valeur commence une autre instruction.
      if (haut().fleche && apresValeur() && !['in', 'of', 'instanceof', 'as'].includes(nom)) haut().fleche = false;
      poser('nom', nom, i, nom === 'await' ? { dehors: ![fichier, ...pile].some((p) => p.async || p.fleche) } : undefined);
      i += nom.length; continue;
    }
    const signe = prendre(SIGNE);
    if (!signe) throw perdu('signe inconnu');
    const ici = haut();
    if (signe === '{') { ouvrir('{', { bloc: ouvreBloc(), async: corpsAsync() }); i += 1; continue; }
    if (signe === '(') { const k = out.length - 1; ouvrir('(', { bloc: false, instruction: MOTS_A_PARENTHESE.has(mot(k)) || (mot(k) === 'await' && mot(k - 1) === 'for') }); i += 1; continue; }
    if (signe === '[') { ouvrir('[', { bloc: false }); i += 1; continue; }
    if (signe === ')' || signe === ']') { const p = fermer(signe, signe === ')' ? '(' : '['); poser('signe', signe, i, { instruction: p.instruction === true, debutDe: p.place }); i += 1; continue; }
    if (signe === '}') {
      if (ici.signe === '${') { pile.pop(); i += 1; gabarit(false); continue; }
      const p = fermer('}', '{');
      poser('signe', '}', i, { instruction: p.bloc, debutDe: p.place }); i += 1; continue;
    }
    if (signe === '?') ici.ternaires += 1;
    let etiquette;
    if (signe === ':') { if (ici.ternaires) ici.ternaires -= 1; else etiquette = ici.bloc !== false; } // « case x: » et « nom: », pas « a ? b : c » ni « { a: 1 } »
    if (signe === ',' || signe === ';') ici.fleche = false;
    if (signe === ';') ici.ternaires = 0;
    poser('signe', signe, i, etiquette === undefined ? undefined : { etiquette }); i += signe.length;
    // « async (x) => await y » n'a pas d'accolade : la fonction dure jusqu'à la virgule, au point-virgule ou à la parenthèse qui ferme.
    if (signe === '=>' && flecheAsync(out.length - 1)) ici.fleche = true;
  }
  if (pile.length) throw new Error(`« ${haut().signe} » jamais fermé, ligne ${out[haut().place]?.ligne ?? '?'}`);
  return out;
}

// ---------- Les expressions régulières ----------
// Ce qu'un motif contient de récent. Un signe échappé ou écrit dans une classe […] ne compte pas : /\(\?<=/ et /[(?<=]/ se lisent partout.
// Un alphabet, \p{Script=…}, arrive avec une version d'Unicode, et un iPhone qui ne le connaît pas refuse tout le fichier. Nous ne savons pas dater chacun :
// seuls passent ceux-ci, présents depuis le début. Les raccourcis EBase, EMod, ExtPict… sont refusés aussi : écrivez Emoji_Modifier_Base en entier.
const ALPHABETS = /^(?:sc|scx|Script|Script_Extensions)=(?:Arabic|Common|Cyrillic|Greek|Han|Hebrew|Inherited|Latin|Tifinagh)$|^(?:gc|General_Category)=/;
export function formesDuMotif(corps, drapeaux = '') {
  const formes = []; const noms = new Set(); let classe = false;
  for (let i = 0; i < corps.length; i += 1) {
    const c = corps[i];
    if (c === '\\') {
      const nom = /^p\{([^}]*)\}/i.exec(corps.slice(i + 1, i + 60))?.[1] ?? '';
      if (nom.includes('=') ? !ALPHABETS.test(nom) : /^(?:E(?:Base|Comp|Mod|Pres)|ExtPict)$/.test(nom)) formes.push([`alphabet ou nom absent de la liste sûre, \\p{${nom}}`, 99]);
      i += 1; continue;
    }
    if (classe) { if (c === ']') classe = false; continue; }
    if (c === '[') { classe = true; continue; }
    if (c !== '(' || corps[i + 1] !== '?') continue;
    const suite = corps.slice(i + 2);
    if (/^<[=!]/.test(suite)) formes.push(['regarder derrière, (?<=…) ou (?<!…)', 16.4]);
    else if (/^[a-z]*(?:-[a-z]*)?:/.test(suite) && suite[0] !== ':') formes.push(['drapeau dans un groupe, (?i:…)', 26]);
    else if (suite[0] === '<') { const nom = suite.slice(1, suite.indexOf('>')); if (noms.has(nom)) formes.push([`deux groupes du même nom, (?<${nom}>…)`, 17]); noms.add(nom); }
  }
  if (drapeaux.includes('v')) formes.push(['drapeau v', 17]);
  if (drapeaux.includes('d')) formes.push(['drapeau d', 15]);
  return formes;
}

// ---------- Les textes écrits en morceaux ----------
// Ce que le code servi n'a pas le droit d'écrire dans un texte. Un texte coupé juste avant ou juste après « (? » est un motif en morceaux : la suite
// peut être n'importe quoi, il est refusé lui aussi. « \(? » (une parenthèse qui peut manquer) reste permis.
export function signesInterdits(texte) {
  if (/\(\?<[=!]/.test(texte)) return 'regarder derrière, (?<= ou (?<!, écrit dans un texte ou un motif';
  if (/(?:^|[^\\])(?:\\\\)*\(\?<?$/.test(texte) || /^\?<[=!]/.test(texte)) return 'un motif coupé à « (? » : regarder derrière peut s\'y cacher, écrivez-le en entier';
  return '';
}
const INCONNU = '\uE000'; // ce qui ne se lit pas sans lancer le code : un trou dans le texte
const LARGEUR_MAX = 400; // une table de textes n'est pas un motif
const CHOIX_MAX = 16; // « a ? '<' : '=' » donne deux textes ; au-delà de seize, le lecteur s'arrête là
// Ce que Node calcule ici sur des textes déjà connus, sans lancer une ligne de l'application.
const METHODES = new Set('concat join replace replaceAll slice substring substr trim trimStart trimEnd toString valueOf repeat split reverse flat at charAt padStart padEnd normalize toLowerCase toUpperCase'.split(' '));
const DIRECTES = { String, atob, decodeURIComponent, decodeURI, unescape };
const croiser = (a, b, f) => a.flatMap((x) => b.map((y) => f(x, y))).slice(0, CHOIX_MAX);
const ajouter = (x, y) => ((x === INCONNU && typeof y === 'number') || (y === INCONNU && typeof x === 'number') ? INCONNU : x + y); // un nombre inconnu plus un : un nombre inconnu
const calculer = (f) => { try { const v = f(); return v === undefined || (typeof v === 'string' && v.length > 1e5) ? INCONNU : v; } catch { return INCONNU; } };
const appeler = (v, nom, args) => (!METHODES.has(nom) || args.some((a) => a > 1e4) ? INCONNU : calculer(() => v[nom](...args)));

/**
 * Réunit les textes d'un fichier écrits en plusieurs morceaux, quand tout est écrit dans ce fichier : « + », « += », `…${'<'}…`, .join('<'), .concat(…),
 * .replace('#', '<'), String.fromCharCode(60), un nom, un champ d'objet, un choix « a ? b : c ».
 * Rend `reunis()` → [{ m, texte }], un par texte fait d'au moins deux morceaux ; `chaine(k)` et `expression(k)` → { vals, apres }, ce que vaut le code écrit en k ;
 * `valeurs(nom)`, tout ce qu'un nom ou un « .champ » a reçu dans le fichier.
 */
export function lireTextes(morceaux) {
  const est = (k, texte) => morceaux[k]?.sorte === 'signe' && morceaux[k].texte === texte;
  const point = (k) => est(k, '.') || est(k, '?.');
  const ecrits = new Map(); const parametres = new Set(); // « nom » ou « .champ » → [[place de la valeur, vrai pour « += »]…] ; un paramètre (place -1) peut tout valoir
  const noter = (cle, place, ajout) => { const liste = ecrits.get(cle); if (!liste) ecrits.set(cle, [[place, ajout]]); else if (liste.length <= CHOIX_MAX) liste.push([place, ajout]); };
  morceaux.forEach((m, k) => {
    if (m.sorte === 'nom' && (est(k + 1, '=') || est(k + 1, '+='))) noter(`${point(k - 1) ? '.' : ''}${m.texte}`, k + 2, est(k + 1, '+='));
    else if ((m.sorte === 'nom' || m.sorte === 'texte') && est(k + 1, ':') && (est(k - 1, '{') || est(k - 1, ','))) noter(`.${m.texte}`, k + 2, false);
    else if (est(k, '(') && (est(m.fin + 1, '=>') || est(m.fin + 1, '{'))) for (let j = k + 1; j < m.fin; j += 1) if (morceaux[j].sorte === 'nom' && !parametres.has(morceaux[j].texte)) { parametres.add(morceaux[j].texte); noter(morceaux[j].texte, -1, false); }
  });

  // Aller au morceau suivant du même niveau : une parenthèse et un gabarit se sautent d'un coup.
  const finDuGabarit = (k) => { let j = k; while (morceaux[j]?.suite) { j += 1; while (morceaux[j] && (morceaux[j].sorte !== 'gabarit' || morceaux[j].tete)) j = sauter(j); } return j; };
  const sauter = (k) => (morceaux[k].fin > 0 ? morceaux[k].fin : morceaux[k].tete ? finDuGabarit(k) : k) + 1;
  const seSepare = (k) => morceaux[k]?.sorte === 'signe' && ['?', ':', '||', '&&', '??'].includes(morceaux[k].texte);
  const sArrete = (k) => !morceaux[k] || (morceaux[k].sorte === 'signe' ? [',', ';', ')', ']', '}'].includes(morceaux[k].texte) : morceaux[k].sorte === 'gabarit' ? !morceaux[k].tete : morceaux[k].ligne > morceaux[k - 1].ligne);

  const connus = new Map();
  const valeurs = (cle) => { // tout ce qu'un nom a pu valoir, dans l'ordre du fichier
    if (connus.has(cle)) return connus.get(cle);
    const places = ecrits.get(cle) || []; const toutes = []; let derniere = [INCONNU];
    connus.set(cle, derniere);
    if (places.length <= CHOIX_MAX) for (const [place, ajout] of places) {
      const vals = place < 0 ? [INCONNU] : expression(place).vals;
      derniere = ajout ? croiser(derniere, vals, (x, y) => (typeof x === 'number' ? INCONNU : ajouter(x, y))) : vals; // un compteur (« i += 1 ») vaut n'importe quel nombre
      toutes.push(...derniere); connus.set(cle, derniere);
    }
    connus.set(cle, toutes.length ? toutes.slice(-CHOIX_MAX) : [INCONNU]);
    return connus.get(cle);
  };
  const elements = (k) => { // ce qu'il y a entre les parenthèses ou les crochets ouverts en k : toutes les listes possibles
    const { fin } = morceaux[k]; let listes = [[]];
    if (fin - k > LARGEUR_MAX) return [[INCONNU]];
    for (let j = k + 1; j < fin;) { const { vals, apres } = expression(j); listes = croiser(listes, vals, (l, v) => [...l, v]); j = apres + 1; }
    return listes;
  };
  const gabarit = (k) => { // `a${b}c`
    let vals = [morceaux[k].texte]; let j = k;
    while (morceaux[j].suite) {
      const trou = expression(j + 1); j = trou.apres;
      if (morceaux[j]?.sorte !== 'gabarit') return { vals: [INCONNU], apres: finDuGabarit(k) + 1 };
      const bout = morceaux[j].texte; vals = croiser(vals, trou.vals, (x, y) => `${x}${y}${bout}`);
    }
    return { vals, apres: j + 1 };
  };
  const lus = new Map();
  const operande = (k) => { if (!lus.has(k)) { lus.set(k, null); lus.set(k, lireOperande(k)); } return lus.get(k); };
  const lireOperande = (k) => {
    const m = morceaux[k]; let vals = [INCONNU]; let j = k + 1;
    if (!m || m.sorte === 'prive' || (m.sorte === 'signe' && !['(', '['].includes(m.texte))) return null;
    if (m.sorte === 'texte') vals = [m.texte];
    else if (m.sorte === 'nombre') vals = [Number(m.texte)];
    else if (m.sorte === 'motif') vals = [calculer(() => new RegExp(m.corps, m.drapeaux))];
    else if (m.sorte === 'gabarit') { if (!m.tete) return null; ({ vals, apres: j } = gabarit(k)); }
    else if (m.sorte === 'signe') { j = m.fin + 1; if (m.texte === '[') vals = elements(k); else { const dedans = expression(k + 1); if (dedans.apres === m.fin) vals = dedans.vals; } }
    else if (m.texte === 'String' && point(j) && morceaux[j + 1]?.texte === 'raw' && morceaux[j + 2]?.tete) ({ vals, apres: j } = gabarit(j + 2));
    else if (m.texte === 'String' && point(j) && /^fromC(?:harCode|odePoint)$/.test(morceaux[j + 1]?.texte) && est(j + 2, '(')) { vals = elements(j + 2).map((a) => (a.includes(INCONNU) ? INCONNU : calculer(() => String[morceaux[j + 1].texte](...a)))); j = morceaux[j + 2].fin + 1; }
    else if (Object.hasOwn(DIRECTES, m.texte) && est(j, '(')) { vals = elements(j).map((a) => calculer(() => DIRECTES[m.texte](...a))); j = morceaux[j].fin + 1; }
    else vals = valeurs(ecrits.has(m.texte) ? m.texte : `.${m.texte}`); // « const { debut } = { debut: '(' } »
    for (;;) { // ce qui suit la valeur : .join('<'), .source, [0], (…)
      if (point(j) && est(j + 2, '(')) {
        const nom = morceaux[j + 1].texte; const utile = METHODES.has(nom) && (nom === 'concat' || vals.some((v) => v !== INCONNU));
        vals = utile ? croiser(vals, elements(j + 2), (v, args) => appeler(v, nom, args)) : [INCONNU]; j = morceaux[j + 2].fin + 1;
      } else if (point(j) && morceaux[j + 1]?.sorte === 'nom') { const nom = morceaux[j + 1].texte; vals = nom === 'source' ? vals.map((v) => v?.source ?? INCONNU) : valeurs(`.${nom}`); j += 2; }
      else if (est(j, '[')) { vals = croiser(vals, elements(j), (v, [rang]) => (typeof rang === 'number' ? calculer(() => v[rang]) : INCONNU)); j = morceaux[j].fin + 1; }
      else if (est(j, '(')) { vals = [INCONNU]; j = morceaux[j].fin + 1; }
      else if (morceaux[j]?.tete) { vals = [INCONNU]; j = finDuGabarit(j) + 1; }
      else return { vals, apres: j };
    }
  };
  const suites = new Set(); // les morceaux déjà pris derrière un « + »
  const chaine = (k) => {
    const premier = operande(k); if (!premier) return null;
    let { vals, apres } = premier;
    while (est(apres, '+')) { const suivant = operande(apres + 1); suites.add(apres + 1); if (!suivant) break; vals = croiser(vals, suivant.vals, ajouter); apres = suivant.apres; }
    return { vals, apres };
  };
  const expression = (k) => { // jusqu'à la virgule, au point-virgule ou à la parenthèse qui ferme ; « a ? b : c » : les valeurs de chaque côté
    const vals = [];
    for (let debut = k; ;) {
      const c = chaine(debut); let j = c ? c.apres : debut;
      vals.push(...(c && (sArrete(j) || seSepare(j)) ? c.vals : [INCONNU]));
      while (!sArrete(j) && !seSepare(j)) j = sauter(j);
      if (sArrete(j)) return { vals: vals.slice(-CHOIX_MAX), apres: j };
      debut = j + 1;
    }
  };
  const seProlonge = (k) => ['+', '.', '?.', '[', '('].some((signe) => est(k, signe)) || morceaux[k]?.tete;
  const reunis = () => {
    const trouves = [];
    const garder = (m, vals) => { for (const v of new Set(vals.flat())) if (typeof v === 'string' && v !== INCONNU) trouves.push({ m, texte: v }); };
    morceaux.forEach((m, k) => {
      if (m.sorte === 'nom' && ecrits.has(m.texte) && (est(k + 1, '=') || est(k + 1, '+='))) { const vals = valeurs(m.texte); if (est(k + 1, '+=')) garder(m, vals); }
      if (point(k - 1) || suites.has(k) || !(seProlonge(sauter(k)) || m.suite)) return;
      const c = chaine(k); if (c) garder(m, c.vals);
    });
    return trouves;
  };
  return { expression, chaine, valeurs, reunis };
}

const REUNIS = new WeakMap(); // le même fichier sert au langage, aux fonctions comblées et aux styles : un seul calcul
const textesReunis = (morceaux) => { if (!REUNIS.has(morceaux)) REUNIS.set(morceaux, lireTextes(morceaux).reunis()); return REUNIS.get(morceaux); };

// ---------- Les formes du langage ----------
const egal = (m, sorte, texte) => m !== undefined && m.sorte === sorte && m.texte === texte;

// Un motif fabriqué peut s'écrire en deux fois (« const M = '(?<=…'; new RegExp(M) »), ou dans deux fichiers. Cette table garde, pour un fichier,
// la valeur donnée à chaque nom, et le nom d'origine de ce qu'il importe : { valeurs: nom → [morceaux…], imports: nom → [nom d'origine, fichier] }.
export function nomsDuFichier(morceaux) {
  const valeurs = new Map(); const imports = new Map();
  morceaux.forEach((m, k) => {
    if (egal(m, 'nom', 'import') && egal(morceaux[k + 1], 'signe', '{')) {
      const fin = morceaux[k + 1].fin; const chemin = morceaux[fin + 2]?.texte;
      for (let j = k + 2; j < fin; j += 1) if (morceaux[j].sorte === 'nom' && morceaux[j].texte !== 'as') { const autre = egal(morceaux[j + 1], 'nom', 'as') ? morceaux[j + 2] : null; imports.set((autre || morceaux[j]).texte, [morceaux[j].texte, chemin]); if (autre) j += 2; }
    }
    if (m.sorte !== 'nom' || !(egal(morceaux[k + 1], 'signe', '=') || egal(morceaux[k + 1], 'signe', '+=')) || egal(morceaux[k - 1], 'signe', '.')) return;
    const valeur = []; let j = k + 2;
    for (; j < morceaux.length && !(morceaux[j].sorte === 'signe' && [',', ';', ')', '}', ']'].includes(morceaux[j].texte)); j += 1) {
      const fin = morceaux[j].fin;
      if (fin > 0) { valeur.push(...morceaux.slice(j, fin + 1)); j = fin; } else valeur.push(morceaux[j]);
    }
    if (valeur.length > LARGEUR_MAX) return;
    if (!valeurs.has(m.texte)) valeurs.set(m.texte, []);
    valeurs.get(m.texte).push(valeur);
  });
  return { valeurs, imports };
}
// Tout le texte que ces morceaux peuvent donner, noms suivis. Une expression régulière écrite telle quelle est déjà vue à sa place.
function texteDe(morceaux, fichier, tables, vus = new Set()) {
  return morceaux.map((m) => {
    if (m.sorte === 'texte' || m.sorte === 'gabarit') return m.texte;
    const cle = `${fichier} ${m.texte}`;
    if (m.sorte !== 'nom' || vus.has(cle)) return '';
    vus.add(cle);
    const table = tables.get(fichier); const [nom, chemin] = table?.imports.get(m.texte) || [];
    if (chemin) { const autre = path.posix.join(path.posix.dirname(fichier), chemin); return (tables.get(autre)?.valeurs.get(nom) || []).map((v) => texteDe(v, autre, tables, vus)).join('\u0001'); }
    return (table?.valeurs.get(m.texte) || []).map((v) => texteDe(v, fichier, tables, vus)).join('\u0001');
  }).join('');
}
const CHERCHENT = new Set(['match', 'matchAll', 'search']); // « texte.match('(?<=a)b') » fabrique lui aussi un motif

/** Les formes du langage plus récentes que le plancher : [{ ligne, quoi, depuis }]. Un fichier qui en contient une ne s'ouvre pas du tout. */
export function formesDuCode(morceaux, { fichier = 'essai.js', tables = new Map([[fichier, nomsDuFichier(morceaux)]]), plancher = PLANCHER_LANGAGE } = {}) {
  const trouve = []; const derriere = new Set(); // les lignes où « regarder derrière » est déjà dit
  const dire = (m, quoi, depuis) => { if (depuis > plancher) trouve.push({ ligne: m.ligne, quoi, depuis }); if (quoi.includes('regarder derrière')) derriere.add(m.ligne); };
  const direSignes = (m, texte) => { const quoi = signesInterdits(texte); if (quoi && !derriere.has(m.ligne)) dire(m, quoi, 16.4); };
  morceaux.forEach((m, k) => {
    const [avant, apres] = [morceaux[k - 1], morceaux[k + 1]]; const apresPoint = egal(avant, 'signe', '.') || egal(avant, 'signe', '?.');
    if (m.sorte === 'motif') { for (const [quoi, depuis] of formesDuMotif(m.corps, m.drapeaux)) dire(m, quoi, depuis); direSignes(m, m.texte); return; }
    if (m.sorte === 'texte' || m.sorte === 'gabarit') { direSignes(m, m.texte); return; }
    if (m.sorte === 'prive') { dire(m, `membre privé ${m.texte}`, egal(apres, 'signe', '(') || egal(apres, 'nom', 'in') ? 15 : 14.5); return; }
    if (m.sorte === 'signe' && ['??=', '||=', '&&='].includes(m.texte)) { dire(m, m.texte, 14); return; }
    if (m.sorte === 'nombre' && m.texte.includes('_')) { dire(m, 'nombre avec des tirets bas', 13); return; }
    if (m.sorte !== 'nom') return;
    const appel = egal(apres, 'signe', '(') ? morceaux.slice(k + 2, apres.fin) : null;
    const motifFabrique = m.texte === 'RegExp' && (!apresPoint || ['globalThis', 'window', 'self'].includes(morceaux[k - 2]?.texte));
    if (appel && (motifFabrique || (CHERCHENT.has(m.texte) && apresPoint && !appel.some((x) => x.sorte === 'motif')))) {
      const texte = texteDe(appel, fichier, tables);
      for (const [quoi, depuis] of formesDuMotif(texte)) dire(m, `${quoi}, fabriqué par ${m.texte}()`, depuis);
      const virgule = appel.findIndex((x, j) => egal(x, 'signe', ',') && dehors(appel, j));
      const drapeaux = motifFabrique && virgule >= 0 ? texteDe(appel.slice(virgule + 1), fichier, tables) : ''; // « const d = 'gv'; new RegExp('a', d) »
      if (/^[dgimsuvy\u0001]*$/.test(drapeaux)) for (const [quoi, depuis] of formesDuMotif('', drapeaux)) dire(m, `${quoi}, fabriqué par RegExp()`, depuis);
    }
    if (apresPoint) { if (m.texte === 'resolve' && egal(morceaux[k - 2], 'nom', 'meta') && egal(morceaux[k - 4], 'nom', 'import')) dire(m, 'import.meta.resolve', 16.4); return; }
    if (m.texte === 'await' && m.dehors && !egal(apres, 'signe', ':')) dire(m, 'await hors de toute fonction', 15);
    if (m.texte === 'static' && egal(apres, 'signe', '{')) dire(m, 'bloc static', 16.4);
    if (m.texte === 'static' && (['nom', 'texte', 'nombre'].includes(apres?.sorte) || egal(apres, 'signe', '['))) { // « static x », « static 'x' », « static [x] » : sans parenthèse derrière, c'est un champ
      const fin = egal(apres, 'signe', '[') ? apres.fin : k + 1; const suite = morceaux[fin + 1]; const ailleurs = suite?.ligne > morceaux[fin].ligne && !['get', 'set'].includes(apres.texte);
      if (!egal(suite, 'signe', '(') && (ailleurs || ['=', ';', '}'].some((t) => egal(suite, 'signe', t)))) dire(m, 'champ static', 14.5);
    }
    if (['with', 'assert'].includes(m.texte) && avant?.sorte === 'texte' && egal(apres, 'signe', '{')) dire(m, 'import avec un type (JSON…)', 17.2);
    if (m.texte === 'import' && appel && appel.some((x, j) => egal(x, 'signe', ',') && dehors(appel, j) && appel[j + 1])) dire(m, 'import() avec un type', 17.2);
    if (m.texte === 'as' && egal(avant, 'signe', '*') && egal(morceaux[k - 2], 'nom', 'export')) dire(m, 'export * as', 14.5);
    if (m.texte === 'using' && apres?.sorte === 'nom' && !['in', 'of', 'instanceof'].includes(apres.texte)) dire(m, 'using', 99);
    if (m.texte === 'accessor' && apres?.sorte === 'nom') dire(m, 'accessor', 99);
  });
  for (const { m, texte } of textesReunis(morceaux)) for (const bout of texte.split(INCONNU)) direSignes(m, bout);
  return trouve;
}
// Le morceau j est-il hors de toute parenthèse de cette liste ?
function dehors(liste, j) { let p = 0; for (let k = 0; k < j; k += 1) if (liste[k].sorte === 'signe') p += '([{'.includes(liste[k].texte) ? 1 : ')]}'.includes(liste[k].texte) ? -1 : 0; return p === 0; }

// ---------- Les fonctions absentes ----------
// Elles n'empêchent pas de lire le fichier : l'application s'arrête quand elle arrive dessus. [depuis, noms écrits « Objet.nom », ou « .nom » pour une méthode, ou « nom »]
export const FONCTIONS = [
  [15.2, '.getDirectory'],
  [15.4, 'Intl.supportedValuesOf Object.hasOwn .at .findLast .findLastIndex .showModal .randomUUID .throwIfAborted .locks structuredClone BroadcastChannel'],
  [15.5, '.inert'],
  [16, '.toSorted .toReversed .toSpliced .with AbortSignal.timeout .requestSubmit .roundRect .showPicker'],
  [16.4, 'Intl.DurationFormat Array.fromAsync .isWellFormed .toWellFormed CompressionStream DecompressionStream OffscreenCanvas .wakeLock Notification .setAppBadge Atomics.waitAsync'],
  [17, '.union .intersection .difference .symmetricDifference .isSubsetOf .isSupersetOf .isDisjointFrom .estimate .showPopover .hidePopover .togglePopover URL.canParse Response.json'],
  [17.4, 'Object.groupBy Map.groupBy AbortSignal.any Promise.withResolvers .checkVisibility'],
  [18, 'URL.parse .startViewTransition'],
  [18.2, 'RegExp.escape Promise.try Uint8Array.fromBase64 Uint8Array.fromHex .toBase64 .toHex'],
  [18.4, 'Iterator .toArray'],
  [99, 'requestIdleCallback scheduler BarcodeDetector'], // aucun iPhone, ou seulement les tout derniers
];
const DEPUIS = new Map(FONCTIONS.flatMap(([v, noms]) => noms.split(' ').map((nom) => [nom, v])));

/** Les fonctions plus récentes que le plancher : [{ ligne, nom, depuis }]. Protégées ou non : l'essai dit lesquelles sont connues. */
export function fonctionsRecentes(morceaux, plancher = PLANCHER_FONCTIONS) {
  const trouve = [];
  morceaux.forEach((m, k) => {
    if (m.sorte !== 'nom') return;
    const [avant, apres] = [morceaux[k - 1], morceaux[k + 1]]; let nom = m.texte;
    if (egal(avant, 'signe', '.') || egal(avant, 'signe', '?.')) {
      const objet = morceaux[k - 2]; const direct = objet?.sorte === 'nom' ? `${objet.texte}.${m.texte}` : '';
      nom = DEPUIS.has(direct) ? direct : ['globalThis', 'window', 'self'].includes(objet?.texte) && DEPUIS.has(m.texte) ? m.texte : `.${m.texte}`;
      // « x.at », sans appel, est souvent un champ de nos propres fiches (une heure). « x.at(…) » est la fonction.
      if (nom === '.at' && !egal(apres, 'signe', '(')) return;
    } else if (egal(apres, 'signe', ':') && !apres.etiquette) return; // une clé d'objet
    const depuis = DEPUIS.get(nom);
    if (depuis > plancher) trouve.push({ ligne: m.ligne, nom, depuis });
  });
  return trouve;
}

// ---------- Les fichiers lus avant que les deux fonctions soient comblées ----------
// modules/vieux-iphone.js pose « .at » et « Object.hasOwn » pour l'application qu'app.js ouvre. Un script de la page, le travailleur hors ligne, ou un module
// lu avant lui, n'en profitent pas. La liste se calcule : du premier fichier lu jusqu'au dernier, dans l'ordre où un navigateur les exécute.
const LANCENT = new Set(['register', 'Worker', 'SharedWorker', 'addModule']); // un travailleur a son propre monde : rien n'y est comblé
const EN_SCRIPT = /^[^?#]*\.m?js(?=$|[?#])/;

/**
 * scripts : Map fichier → morceaux. departs : [[fichier, qui le lit]…], dans la page. combleur : le fichier qui comble.
 * Rend { sans, perdus } : `sans`, Map fichier → pourquoi il est lu sans le combleur ; `perdus`, les lancements dont l'adresse ne se lit pas.
 * Un fichier que personne ne lit d'après ce calcul est rangé dans `sans` : dans le doute, il n'a droit à rien.
 */
export function lusSansFilet(scripts, departs, combleur) {
  const perdus = []; const liens = new Map();
  const trouver = (adresse, ...dossiers) => { // les fichiers servis que cette adresse peut désigner ; un trou vaut n'importe quel nom
    const nette = adresse.split(/[?#]/)[0]; const chemins = dossiers.map((d) => path.posix.join(d, nette).replace(/^\//, ''));
    if (!nette.includes(INCONNU)) return chemins.filter((c) => scripts.has(c));
    const formes = chemins.map((c) => new RegExp(`^${c.split(INCONNU).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`));
    return [...scripts.keys()].filter((f) => formes.some((forme) => forme.test(f)));
  };
  const lire = (fichier) => { // ce que ce fichier fait lire : `avant` lui (import), `apres` (import(), balise ajoutée), et ses `ouvriers`
    if (liens.has(fichier)) return liens.get(fichier);
    const morceaux = scripts.get(fichier); const ici = path.posix.dirname(fichier); const lien = { avant: [], apres: [], ouvriers: [] };
    liens.set(fichier, lien);
    if (!morceaux) return lien;
    const signe = (k, t) => egal(morceaux[k], 'signe', t); const textes = lireTextes(morceaux);
    const adresses = (de, a, dossiers) => { // toutes les adresses de script écrites entre ces deux places ; sinon, celles que le fichier écrit ailleurs
      const lues = []; for (let k = de; k < a; k += 1) { const c = textes.chaine(k); if (c) lues.push(...c.vals.flat().filter((v) => typeof v === 'string')); }
      const claires = (liste) => [...new Set(liste.filter((v) => EN_SCRIPT.test(v) || (v.includes(INCONNU) && /[^\uE000./]/.test(v))).flatMap((v) => trouver(v, ...dossiers)))];
      const directes = claires(lues); if (directes.length) return directes;
      const partout = morceaux.flatMap((m, k) => (m.sorte === 'texte' || m.tete ? textes.chaine(k).vals.filter((v) => typeof v === 'string' && EN_SCRIPT.test(v)) : []));
      return claires(partout);
    };
    const lancer = (sorte, quoi, k, de, a, dossiers) => { const f = adresses(de, a, dossiers); lien[sorte].push(...f); if (!f.length) perdus.push(`${fichier}:${morceaux[k].ligne} : ${quoi}, adresse illisible`); };
    morceaux.forEach((m, k) => {
      if (m.sorte !== 'nom') return;
      const apresPoint = signe(k - 1, '.') || signe(k - 1, '?.'); const appel = signe(k + 1, '(') ? morceaux[k + 1].fin : 0;
      if (!apresPoint && (m.texte === 'import' || m.texte === 'export') && !appel && !signe(k + 1, '.') && !signe(k + 1, ':')) {
        let j = k + 1; if (morceaux[j]?.sorte !== 'texte') { if (m.texte === 'export' && !signe(j, '{') && !signe(j, '*')) return; while (morceaux[j] && !egal(morceaux[j], 'nom', 'from') && !signe(j, ';')) j = signe(j, '{') ? morceaux[j].fin + 1 : j + 1; j += egal(morceaux[j], 'nom', 'from') ? 1 : 0; }
        if (morceaux[j]?.sorte === 'texte') { const f = trouver(morceaux[j].texte, ici); lien.avant.push(...f); if (!f.length) perdus.push(`${fichier}:${m.ligne} : import de « ${morceaux[j].texte} », fichier non servi`); }
      } else if (m.texte === 'import' && !apresPoint && appel) lancer('apres', 'import()', k, k + 2, appel, [ici]);
      else if (m.texte === 'importScripts' && appel) lancer('ouvriers', 'importScripts()', k, k + 2, appel, [ici, '']);
      else if (LANCENT.has(m.texte) && appel && (m.texte !== 'register' || morceaux.some((x) => x.texte === 'serviceWorker'))) lancer('ouvriers', `${m.texte}()`, k, k + 2, appel, [ici, '']);
      else if (m.texte === 'createElement' && appel && egal(morceaux[k + 2], 'texte', 'script')) { const f = textes.valeurs('.src').filter((v) => EN_SCRIPT.test(v)).flatMap((v) => trouver(v, '')); if (f.length) lien.apres.push(...f); else lancer('apres', 'balise <script> ajoutée', k, 0, 0, ['', ici]); }
    });
    return lien;
  };
  const ordre = (f, vus = new Set()) => { if (vus.has(f)) return []; vus.add(f); return [...lire(f).avant.flatMap((g) => ordre(g, vus)), f]; }; // un module s'exécute après tous ceux qu'il importe
  const sans = new Map(); const couverts = new Set(); const partis = new Set();
  const couvrir = (f) => { if (couverts.has(f)) return; couverts.add(f); for (const g of [...lire(f).avant, ...lire(f).apres]) couvrir(g); };
  const partir = (f, raison) => {
    if (partis.has(f)) return; partis.add(f);
    const suite = ordre(f); const place = suite.indexOf(combleur);
    for (const g of place < 0 ? suite : suite.slice(0, place)) if (!sans.has(g)) sans.set(g, g === f ? raison : place < 0 ? `importé par ${f}` : `importé par ${f}, avant ${combleur}`);
    if (place < 0) for (const g of suite) for (const x of lire(g).apres) partir(x, `lu par ${g}`); else suite.forEach(couvrir);
  };
  for (const [f, page] of departs) partir(f, `lu par ${page}`);
  for (const f of scripts.keys()) for (const x of lire(f).ouvriers) partir(x, `travailleur lancé par ${f}`);
  for (const f of scripts.keys()) if (!couverts.has(f) && !sans.has(f)) sans.set(f, 'aucun fichier ne le lit, d\'après ce calcul');
  sans.delete(combleur);
  return { sans, perdus };
}

/** « at » et « hasOwn » sous toutes leurs écritures lisibles : x.at(…), x['at'], const { at } = …, 'a' + 't'. Un champ ou un nom à nous qui s'appelle « at » est vu aussi : dans ces quelques fichiers, choisissez un autre nom. */
export function comblesUtilises(morceaux) {
  const vus = [...morceaux.filter((m) => m.sorte !== 'signe' && m.sorte !== 'motif').map((m) => ({ m, texte: m.texte })), ...textesReunis(morceaux)];
  return vus.filter(({ texte }) => texte === 'at' || texte === 'hasOwn').map(({ m, texte }) => ({ ligne: m.ligne, nom: texte }));
}

// ---------- Les pages et les images dessinées (HTML, SVG) ----------
const ENTITES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", lpar: '(', quest: '?', equals: '=', excl: '!', bsol: '\\', Tab: '\t', NewLine: '\n', colon: ':' };
const sansEntites = (t) => t.replace(/&(?:#x([\da-f]+)|#(\d+)|(lt|gt|amp|quot|apos|lpar|quest|equals|excl|bsol|Tab|NewLine|colon));?/gi, (tout, hexa, nombre, nom) => (nom ? ENTITES[nom] ?? ENTITES[nom.toLowerCase()] : calculer(() => String.fromCodePoint(hexa ? parseInt(hexa, 16) : Number(nombre)))));

/**
 * Lit une page comme un navigateur : commentaires à part. Rend { derriere, code, scripts } : `derriere`, vrai si « regarder derrière » y est écrit ;
 * `code`, [{ ligne, quoi }] : le code écrit dans la page elle-même (balise, onclick=…, javascript:…) ; `scripts`, les fichiers qu'elle demande, dans l'ordre.
 */
export function lirePage(source) {
  const code = []; const scripts = []; let texte = ''; let i = 0;
  for (const m of source.matchAll(/<!--(?:-?>|[^]*?(?:--!?>|$))|<([a-z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    if (m.index < i) continue; // une balise écrite dans le contenu d'un script
    texte += source.slice(i, m.index); i = m.index + m[0].length;
    if (m[1] === undefined) continue; // un commentaire
    texte += m[0];
    const dire = (quoi) => code.push({ ligne: source.slice(0, m.index).split('\n').length, quoi });
    const attributs = [...m[2].matchAll(/([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)].map(([, nom, a, b, c]) => [nom.toLowerCase(), sansEntites(a ?? b ?? c ?? '')]);
    for (const [nom, valeur] of attributs) if (/^on/.test(nom) || nom === 'srcdoc' || /^javascript:/i.test(valeur.replace(/[\s\u0000-\u001f]/g, ''))) dire(`${nom}=…`);
    if (m[1].toLowerCase() !== 'script') continue;
    const src = attributs.find(([nom]) => nom === 'src')?.[1]; if (src) scripts.push(src);
    const reste = source.slice(i).search(/<\/script/i); const contenu = reste < 0 ? source.slice(i) : source.slice(i, i + reste);
    if (!src || contenu.trim()) dire('<script> avec du code dedans');
    texte += contenu; i += contenu.length;
  }
  return { derriere: /\(\?<[=!]/.test(decoder(sansEntites(texte + source.slice(i)))), code, scripts };
}

// ---------- Les feuilles de style ----------
// Un sélecteur inconnu fait tomber TOUTE sa règle, les autres sélecteurs de la liste compris (sauf dans :is() et :where(), qui pardonnent).
const SELECTEURS = [[/:has\(/, ':has()', 15.4], [/:focus-visible\b/, ':focus-visible', 15.4], [/::backdrop\b/, '::backdrop', 15.4], [/:modal\b/, ':modal', 15.6], [/:dir\(/, ':dir()', 16.4], [/:user-(?:in)?valid\b/, ':user-valid', 16.5], [/:popover-open\b/, ':popover-open', 17], [/:open\b/, ':open', 99]];
const REGLES = { '@layer': 15.4, '@container': 16, '@property': 16.4, '@scope': 17.4, '@starting-style': 17.5, '@view-transition': 18.2, '@position-try': 26, '@function': 99 };
const VALEURS = [[/\b\d*\.?\d+(?:dvh|svh|lvh|dvw|svw|lvw|dvb|dvi|svb|svi|lvb|lvi)\b/, 'dvh, svh…', 15.4], [/\b\d*\.?\d+cq(?:w|h|i|b|min|max)\b/, 'cqw…', 16], [/\bcolor-mix\(/, 'color-mix()', 16.2], [/\b(?:oklch|oklab)\(/, 'oklch()…', 15.4], [/\b\d*\.?\d+r?lh\b/, 'lh', 16.4], [/\blight-dark\(/, 'light-dark()', 17.5]];
const sansTextes = (t) => t.replace(/"(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'/g, (m) => `"${' '.repeat(m.length - 2)}"`);
const couperDehors = (t, signe) => { const out = []; let p = 0; let debut = 0; for (let i = 0; i < t.length; i += 1) { if (t[i] === '(' || t[i] === '[') p += 1; else if (t[i] === ')' || t[i] === ']') p -= 1; else if (t[i] === signe && !p) { out.push(t.slice(debut, i)); debut = i + 1; } } return [...out, t.slice(debut)]; };
const sansPardon = (t) => { let s = t; for (let avant = ''; avant !== s;) { avant = s; s = s.replace(/:(?:is|where)\((?:[^()]|\([^()]*\))*\)/g, ''); } return s; };

/** Ce qu'une feuille de style contient de plus récent que le plancher, sans repli : [{ ligne, quoi, depuis }]. */
export function formesDuStyle(source, plancher = PLANCHER_STYLE) {
  const css = sansTextes(source.replace(/\/\*[^]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))); const trouve = [];
  if (css.length !== source.length) throw new Error('feuille de style mal lue');
  const ligneA = (p) => css.slice(0, p + 1).split('\n').length;
  const dire = (p, quoi, depuis) => { if (depuis > plancher) trouve.push({ ligne: ligneA(p), quoi, depuis }); };
  const fin = (i) => { let p = 1; let j = i + 1; for (; p && j < css.length; j += 1) p += css[j] === '{' ? 1 : css[j] === '}' ? -1 : 0; if (p) throw new Error(`« { » jamais fermée, ligne ${ligneA(i)}`); return j - 1; };
  const declarations = (de, a, protege) => { // une valeur récente a un repli si la même propriété est déjà écrite juste avant, sans elle
    const vues = new Set(); let p = de;
    for (const d of couperDehors(css.slice(de, a), ';')) {
      const k = d.indexOf(':'); const nom = d.slice(0, k).trim(); const valeur = d.slice(k + 1); const recentes = k < 0 ? [] : VALEURS.filter(([re]) => re.test(valeur));
      if (recentes.length && !protege && !vues.has(nom)) for (const [, quoi, depuis] of recentes) dire(p + d.search(/\S/), `${nom} : ${quoi} sans repli`, depuis);
      if (!recentes.length) vues.add(nom);
      p += d.length + 1;
    }
  };
  const bloc = (de, a, { protege = false, regle = false } = {}) => {
    let i = de; let debut = de;
    while (i < a) {
      if (css[i] === ';') { if (regle) declarations(debut, i, protege); debut = i + 1; i += 1; continue; }
      if (css[i] === '}') throw new Error(`« } » de trop, ligne ${ligneA(i)}`);
      if (css[i] !== '{') { i += 1; continue; }
      const f = fin(i); const tete = css.slice(debut, i); const place = debut + Math.max(0, tete.search(/\S/)); const nom = /^\s*(@[\w-]+)/.exec(tete)?.[1];
      if (regle) dire(place, 'règle dans une règle', 16.5);
      if (nom) {
        if (REGLES[nom]) dire(place, nom, REGLES[nom]);
        if (nom === '@media' && /\([^()]*[<>]/.test(tete)) dire(place, '@media avec < ou >', 16.4);
        if (/^@(?:media|supports|layer|container|scope|starting-style)$/.test(nom)) bloc(i + 1, f, { protege: protege || (nom === '@supports' && !/\bnot\b/.test(tete)), regle });
      } else {
        const liste = couperDehors(tete, ',').map(sansPardon);
        for (const [re, quoi, depuis] of SELECTEURS) if (liste.some((s) => re.test(s)) && !liste.every((s) => re.test(s))) dire(place, `${quoi} dans une liste : toute la règle tombe`, depuis);
        if (css.slice(i + 1, f).includes('{')) bloc(i + 1, f, { protege, regle: true });
        else for (let p = i + 1, corps = css.slice(i + 1, f); corps !== null; corps = null) declarations(p, p + css.slice(p, f).length, protege);
      }
      i = f + 1; debut = i;
    }
    if (regle) declarations(debut, a, protege);
  };
  bloc(0, css.length);
  return trouve;
}

/**
 * Les sélecteurs et les styles écrits dans le code : [{ ligne, quoi, depuis }]. Dans une recherche (« querySelector », « matches », « closest »), un sélecteur
 * inconnu est une erreur, même seul : le code s'arrête là. Tout texte qui en porte un est donc refusé, où qu'il serve. Un texte qui contient des règles,
 * « .a { color: red } », ou une balise <style>, est lu comme une feuille de style, même s'il manque des « } » à la fin ; avec un « } » de trop, il n'est pas lu.
 */
export function stylesDuCode(morceaux, plancher = PLANCHER_STYLE) {
  const trouve = [];
  for (const { m, texte } of [...morceaux.filter((x) => x.sorte === 'texte' || (x.tete && !x.suite)).map((m) => ({ m, texte: m.texte })), ...textesReunis(morceaux)]) {
    const dire = (quoi, depuis) => { if (depuis > plancher && !trouve.some((x) => x.ligne === m.ligne && x.quoi === quoi)) trouve.push({ ligne: m.ligne, quoi, depuis }); };
    if (!/^\s*\{/.test(texte) && /[^\s{}]\s*\{[^{}]*[\w-]\s*:/.test(texte)) { // « { a: 1 } » est un objet, pas un style
      const css = [...texte.matchAll(/<style[^>]*>([^]*?)(?:<\/style|$)/gi)].map((x) => x[1]).join('\n') || texte; const ouvertes = css.split('{').length - css.split('}').length;
      const lues = calculer(() => formesDuStyle(css + '}'.repeat(Math.max(0, ouvertes)), plancher));
      if (lues !== INCONNU) for (const { quoi, depuis } of lues) dire(`${quoi}, dans un style écrit dans le code`, depuis);
    } else if (texte.includes(':') && !/^\s*selector\(/.test(texte)) for (const [re, quoi, depuis] of SELECTEURS) if (re.test(texte)) dire(`${quoi} dans un texte du code`, depuis); // « CSS.supports('selector(:has(a))') » demande seulement
  }
  return trouve;
}
