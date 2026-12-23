// lire-donnees.mjs — Lot AL (DON) : lit le TEXTE d'une table de données (JSON, ou « export const X = … » d'un module) et rend ses valeurs avec leur ligne.
// Pourquoi : une clé écrite deux fois disparaît en silence quand le fichier est importé. Ici elle est vue. Outil de tools/test-lot-al-donnees.mjs. Aucune dépendance.
// Rend : doublons [{chemin, ligne, avant}], feuilles [{chemin, ligne, valeur}], cles [{chemin, ligne}], exports { nom: valeur }.
const BLANC = /(?:\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/y;
const NOM = /[\w$]+/y;
const SCALAIRE = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?|true|false|null/iy;
const ECHAPPE = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
const decoder = (brut) => brut.replace(/\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2})|(\r?\n)|([\s\S]))/gi, (tout, a, b, c, suite, un) => {
  if (a || b || c) return String.fromCodePoint(parseInt(a || b || c, 16));
  return suite ? '' : ECHAPPE[un] ?? un;
});

export function lire(source, debut = 0, sortie = { doublons: [], feuilles: [], cles: [], exports: {} }, base = []) {
  let i = debut; let compte = 0; let ligne = 1;
  const ligneA = (p) => { for (; compte < p; compte += 1) if (source.charCodeAt(compte) === 10) ligne += 1; return ligne; };
  const prendre = (re) => { re.lastIndex = i; const m = re.exec(source); if (!m) return ''; i += m[0].length; return m[0]; };
  const erreur = (quoi) => new Error(`${quoi}, ligne ${ligneA(i)} : ${source.slice(i, i + 40)}`);
  const chaine = () => {
    const fin = source[i]; let j = i + 1;
    while (source[j] !== fin) { j += source[j] === '\\' ? 2 : 1; if (j >= source.length) throw erreur('texte jamais fermé'); }
    const brut = source.slice(i + 1, j);
    if (fin === '`' && brut.includes('${')) throw erreur('phrase à trous dans une table');
    i = j + 1; return decoder(brut);
  };
  const separer = (fin) => { prendre(BLANC); if (source[i] === ',') { i += 1; return; } if (source[i] !== fin) throw erreur('virgule attendue'); };
  const valeur = (chemin) => {
    prendre(BLANC); const c = source[i]; const l = ligneA(i);
    if (c === '{') {
      const objet = {}; const vus = new Map(); i += 1;
      for (;;) {
        prendre(BLANC); if (source[i] === '}') { i += 1; return objet; }
        const lk = ligneA(i); const k = /["'`]/.test(source[i]) ? chaine() : prendre(NOM);
        if (!k && source[i - 1] !== '"') throw erreur('clé illisible');
        prendre(BLANC); if (source[i] !== ':') throw erreur('« : » attendu'); i += 1;
        const ici = [...chemin, k];
        if (vus.has(k)) sortie.doublons.push({ chemin: ici, ligne: lk, avant: vus.get(k) });
        vus.set(k, { ligne: lk }); sortie.cles.push({ chemin: ici, ligne: lk });
        objet[k] = valeur(ici); separer('}');
      }
    }
    if (c === '[') {
      const liste = []; i += 1;
      for (;;) { prendre(BLANC); if (source[i] === ']') { i += 1; return liste; } liste.push(valeur([...chemin, liste.length])); separer(']'); }
    }
    let v;
    if (/["'`]/.test(c || '')) v = chaine(); else { const brut = prendre(SCALAIRE); if (!brut) throw erreur('valeur illisible'); v = JSON.parse(brut); }
    sortie.feuilles.push({ chemin, ligne: l, valeur: v }); return v;
  };
  const v = valeur(base);
  return { ...sortie, valeur: v, fin: i };
}

export function lireJson(source) {
  const r = lire(source);
  if (source.slice(r.fin).trim()) throw new Error('texte après la fin du JSON');
  JSON.parse(source); // le vrai lecteur doit l'accepter aussi (guillemets, virgule en trop)
  return { ...r, exports: { json: r.valeur } };
}

export function lireModule(source) {
  const sortie = { doublons: [], feuilles: [], cles: [], exports: {} };
  for (const m of source.matchAll(/^export const (\w+) = /gm)) sortie.exports[m[1]] = lire(source, m.index + m[0].length, sortie, [m[1]]).valeur;
  if (!Object.keys(sortie.exports).length) throw new Error('aucune table trouvée');
  return sortie;
}
