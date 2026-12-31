// vieux-iphone.mjs — lit le code servi comme un navigateur le lit, et dit ce qu'un vieil iPhone ne comprend pas. Outil de tools/test-vieux-iphone.mjs.
// Pourquoi : une seule écriture trop récente rend un fichier illisible, donc toute l'application. « Regarder derrière » dans une recherche de texte,
// (?<=…) ou (?<!…), n'existe que depuis iOS 16.4 : de la 11.01 à la 11.21, un iPhone plus ancien montrait une page vide.
// Une recherche de texte ne suffit pas : un commentaire ou une phrase peuvent citer ces signes. Le lecteur sépare donc noms, textes, gabarits,
// commentaires, expressions régulières et divisions. S'il se perd, il s'arrête avec une erreur : jamais un « rien trouvé » faux.
// Aucune dépendance. Numéros d'iOS relus le 31/12/2026 dans les notes de version d'Apple (Safari 14, 14.1 = iOS 14.5, 15, 15.4, 16, 16.2, 16.4) et de WebKit (15.5) ;
// ceux de la 17 et d'après, « drapeau d » et ce que ces notes ne citent pas sont écrits de mémoire. 99 : sur aucun iPhone, ou pas vérifié.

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
 * `texte` d'une chaîne ou d'un gabarit : son contenu décodé. Un motif porte aussi `corps` et `drapeaux`.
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
  const gabarit = () => { // du texte d'un gabarit jusqu'à son ` ou jusqu'au prochain ${
    const debut = i; let j = i;
    while (j < n && code[j] !== '`' && !(code[j] === '$' && code[j + 1] === '{')) j += code[j] === '\\' ? 2 : 1;
    if (j >= n) throw perdu('gabarit sans fin');
    const trou = code[j] === '$';
    poser('gabarit', decoder(code.slice(debut, j)), debut, { suite: trou });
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
    if (c === '`') { i += 1; gabarit(); continue; }
    if (c === '/' && motifPossible()) { motif(); continue; }
    if (c === '#') { i += 1; const nom = prendre(NOM); if (!nom) throw perdu('signe inconnu'); poser('prive', `#${nom}`, i - 1); i += nom.length; continue; }
    if (/\d/.test(c) || (c === '.' && /\d/.test(d || ''))) { const nombre = prendre(NOMBRE); poser('nombre', nombre, i); i += nombre.length; continue; }
    const nom = prendre(NOM);
    if (nom) {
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
      if (ici.signe === '${') { pile.pop(); i += 1; gabarit(); continue; }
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
export function formesDuMotif(corps, drapeaux = '') {
  const formes = []; const noms = new Set(); let classe = false;
  for (let i = 0; i < corps.length; i += 1) {
    const c = corps[i];
    if (c === '\\') { i += 1; continue; }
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
const LARGEUR_MAX = 400; // une table de textes n'est pas un motif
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
  const trouve = [];
  const dire = (m, quoi, depuis) => { if (depuis > plancher) trouve.push({ ligne: m.ligne, quoi, depuis }); };
  morceaux.forEach((m, k) => {
    const [avant, apres] = [morceaux[k - 1], morceaux[k + 1]]; const apresPoint = egal(avant, 'signe', '.') || egal(avant, 'signe', '?.');
    if (m.sorte === 'motif') { for (const [quoi, depuis] of formesDuMotif(m.corps, m.drapeaux)) dire(m, quoi, depuis); return; }
    if (m.sorte === 'prive') { dire(m, `membre privé ${m.texte}`, egal(apres, 'signe', '(') || egal(apres, 'nom', 'in') ? 15 : 14.5); return; }
    if (m.sorte === 'signe' && ['??=', '||=', '&&='].includes(m.texte)) { dire(m, m.texte, 14); return; }
    if (m.sorte === 'nombre' && m.texte.includes('_')) { dire(m, 'nombre avec des tirets bas', 13); return; }
    if (m.sorte !== 'nom') return;
    const appel = egal(apres, 'signe', '(') ? morceaux.slice(k + 2, apres.fin) : null;
    if (appel && ((m.texte === 'RegExp' && !apresPoint) || (CHERCHENT.has(m.texte) && apresPoint && !appel.some((x) => x.sorte === 'motif')))) {
      const texte = texteDe(appel, fichier, tables);
      for (const [quoi, depuis] of formesDuMotif(texte)) dire(m, `${quoi}, fabriqué par ${m.texte}()`, depuis);
      const fin = appel[appel.length - 1]; const virgule = appel[appel.length - 2];
      if (m.texte === 'RegExp' && fin?.sorte === 'texte' && egal(virgule, 'signe', ',')) for (const [quoi, depuis] of formesDuMotif('', fin.texte)) dire(m, `${quoi}, fabriqué par RegExp()`, depuis);
    }
    if (apresPoint) { if (m.texte === 'resolve' && egal(morceaux[k - 2], 'nom', 'meta') && egal(morceaux[k - 4], 'nom', 'import')) dire(m, 'import.meta.resolve', 16.4); return; }
    if (m.texte === 'await' && m.dehors && !egal(apres, 'signe', ':')) dire(m, 'await hors de toute fonction', 15);
    if (m.texte === 'static' && egal(apres, 'signe', '{')) dire(m, 'bloc static', 16.4);
    if (m.texte === 'static' && ['nom', 'texte'].includes(apres?.sorte) && ['=', ';'].includes(morceaux[k + 2]?.texte)) dire(m, 'champ static', 14.5);
    if (['with', 'assert'].includes(m.texte) && avant?.sorte === 'texte' && egal(apres, 'signe', '{')) dire(m, 'import avec un type (JSON…)', 17.2);
    if (m.texte === 'import' && appel && appel.some((x, j) => egal(x, 'signe', ',') && dehors(appel, j) && appel[j + 1])) dire(m, 'import() avec un type', 17.2);
    if (m.texte === 'as' && egal(avant, 'signe', '*') && egal(morceaux[k - 2], 'nom', 'export')) dire(m, 'export * as', 14.5);
    if (m.texte === 'using' && apres?.sorte === 'nom' && !['in', 'of', 'instanceof'].includes(apres.texte)) dire(m, 'using', 99);
    if (m.texte === 'accessor' && apres?.sorte === 'nom') dire(m, 'accessor', 99);
  });
  return trouve;
}
// Le morceau j est-il hors de toute parenthèse de cette liste ?
function dehors(liste, j) { let p = 0; for (let k = 0; k < j; k += 1) if (liste[k].sorte === 'signe') p += '([{'.includes(liste[k].texte) ? 1 : ')]}'.includes(liste[k].texte) ? -1 : 0; return p === 0; }

// ---------- Les fonctions absentes ----------
// Elles n'empêchent pas de lire le fichier : l'application s'arrête quand elle arrive dessus. [depuis, noms écrits « Objet.nom », ou « .nom » pour une méthode, ou « nom »]
export const FONCTIONS = [
  [15.4, 'Object.hasOwn .at .findLast .findLastIndex .showModal .randomUUID .throwIfAborted .locks structuredClone BroadcastChannel'],
  [15.5, '.inert'],
  [16, '.toSorted .toReversed .toSpliced .with AbortSignal.timeout .requestSubmit .roundRect .showPicker'],
  [16.4, 'Array.fromAsync .isWellFormed .toWellFormed CompressionStream DecompressionStream OffscreenCanvas .wakeLock Notification .setAppBadge Atomics.waitAsync'],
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
