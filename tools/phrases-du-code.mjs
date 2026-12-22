// phrases-du-code.mjs — lit un fichier JavaScript et rend toutes les phrases qu'il contient, même celles d'un écran jamais ouvert.
// Outil des contrôles (tools/test-lot-ag-francais.mjs). Aucune dépendance : pas de module à installer.
// Une phrase à trous `Montre ${mot}` est rendue avec le signe TROU à la place du trou. Les phrases écrites dans un trou sont rendues à part.
// Chaque phrase porte les noms de champs qui la contiennent : { fr: '…', en: '…' } donne ['fr'] et ['en']. « options » : pour chaque trou, les textes écrits dedans.
// « boite » : même numéro = même liste ou même objet.
export const TROU = '\uE000';
const REGEX_AVANT = /(?:^|[(,=:[!&|?{};+\-*%~^<>]|\b(?:return|typeof|case|in|of|delete|void|throw|new|else|do))$/;
const ECHAPPE = { n: '\n', t: '\t', r: '', b: '', f: '', v: '', 0: '' };

function decode(raw) {
  return raw.replace(/\\(u\{([0-9a-fA-F]+)\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|\r?\n|[\s\S])/g, (all, one, a, b, c) => {
    if (a || b || c) return String.fromCodePoint(parseInt(a || b || c, 16));
    if (/^\r?\n$/.test(one)) return '';
    return one in ECHAPPE ? ECHAPPE[one] : one;
  });
}

export function phrases(code, decalage = 1) {
  const out = [];
  const pile = [];
  let i = 0; let ligne = decalage; let avant = ''; let cle = ''; let dernier = ''; let boite = 0; let boites = 0;
  const champs = () => [...pile.map((p) => p.cle), cle].filter(Boolean);
  const noter = (text, l) => { if (text) out.push({ text, ligne: l, champs: champs(), avant: avant.slice(-60), boite }); };
  while (i < code.length) {
    const c = code[i];
    if (c === '\n') { ligne += 1; i += 1; continue; }
    if (/\s/.test(c)) { if (/\w$/.test(avant)) avant += ' '; i += 1; continue; }
    if (c === '/' && code[i + 1] === '/') { while (i < code.length && code[i] !== '\n') i += 1; continue; }
    if (c === '/' && code[i + 1] === '*') { const fin = code.indexOf('*/', i + 2); const bloc = code.slice(i, fin + 2); ligne += (bloc.match(/\n/g) || []).length; i = fin + 2; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1; while (j < code.length && code[j] !== c) j += code[j] === '\\' ? 2 : 1;
      const text = decode(code.slice(i + 1, j)); i = j + 1; dernier = text;
      const suite = /^\s*:/.test(code.slice(i, i + 20)) && /[{,]\s*$/.test(avant);
      if (!suite) noter(text, ligne);
      avant += c + 'x' + c; if (suite) dernier = text;
      continue;
    }
    if (c === '`') {
      const debut = ligne; let j = i + 1; let text = ''; const dedans = [];
      while (j < code.length && code[j] !== '`') {
        if (code[j] === '\\') { text += code.slice(j, j + 2); j += 2; continue; }
        if (code[j] === '$' && code[j + 1] === '{') {
          const l0 = ligne; const k = finTrou(code, j + 2);
          const trou = code.slice(j + 2, k - 1); ligne += (trou.match(/\n/g) || []).length;
          dedans.push([trou, l0]); text += TROU; j = k; continue;
        }
        if (code[j] === '\n') ligne += 1;
        text += code[j]; j += 1;
      }
      i = j + 1; noter(decode(text), debut);
      const contenus = dedans.map(([trou, l]) => phrases(trou, l));
      if (text && out.length) out.at(-1).options = contenus.map((list) => list.filter((p) => !/(?:[!=]==?|\()\s*$/.test(p.avant)).map((p) => p.text));
      for (const list of contenus) for (const p of list) out.push({ ...p, champs: [...champs(), ...p.champs], trou: true, boite: `${boite}t${p.boite}` });
      avant += '`x`'; continue;
    }
    if (c === '/' && REGEX_AVANT.test(avant.trimEnd())) {
      let j = i + 1; let classe = false;
      while (j < code.length && (code[j] !== '/' || classe)) { if (code[j] === '\\') j += 1; else if (code[j] === '[') classe = true; else if (code[j] === ']') classe = false; j += 1; }
      i = j + 1; while (/[a-z]/.test(code[i] || '')) i += 1;
      avant += ')'; continue;
    }
    if ('{[('.includes(c)) { const nom = pile.length ? null : /\b(?:const|let|var) (\w+) ?=$/.exec(avant.trimEnd()); pile.push({ cle: nom ? nom[1] : cle, c, boite }); boites += 1; boite = boites; cle = ''; avant += c; i += 1; continue; }
    if ('}])'.includes(c)) { const p = pile.pop(); cle = p && p.c !== '(' ? '' : (p ? p.cle : ''); boite = p ? p.boite : 0; avant += c; i += 1; continue; }
    if (c === ':') {
      const nom = /([A-Za-z_$][\w$]*)\s*$/.exec(avant);
      if (/['"]x['"]\s*$/.test(avant) && /[{,]\s*['"]x['"]\s*$/.test(avant)) cle = dernier; else if (nom && /[{,]\s*[A-Za-z_$][\w$]*\s*$/.test(avant)) cle = nom[1];
      avant += c; i += 1; continue;
    }
    if (c === ',' || c === ';') { cle = ''; avant += c; i += 1; continue; }
    avant += c; i += 1;
    if (avant.length > 400) avant = avant.slice(-200);
  }
  return out;
}

// Place juste après l'accolade qui ferme un trou : chaînes, gabarits et expressions régulières sont sautés entiers.
function finTrou(code, debut) {
  let fond = 1; let k = debut;
  while (k < code.length && fond) {
    const d = code[k];
    if (d === "'" || d === '"') { k += 1; while (code[k] !== d) k += code[k] === '\\' ? 2 : 1; } else if (d === '`') k = finGabarit(code, k);
    else if (d === '/' && /[(,=:[!&|?{;]\s*$/.test(code.slice(Math.max(0, k - 4), k))) { k += 1; let classe = false; while (code[k] !== '/' || classe) { if (code[k] === '\\') k += 1; else if (code[k] === '[') classe = true; else if (code[k] === ']') classe = false; k += 1; } } else if (d === '{') fond += 1; else if (d === '}') fond -= 1;
    k += 1;
  }
  return k;
}

function finGabarit(code, debut) {
  let k = debut + 1;
  while (k < code.length && code[k] !== '`') {
    if (code[k] === '\\') k += 2; else if (code[k] === '$' && code[k + 1] === '{') k = finTrou(code, k + 2); else k += 1;
  }
  return k;
}
