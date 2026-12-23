// Tableau de bord qualité (LCode-17) : longueurs de fichiers et de fonctions, imbrication,
// console.*, catch vides. Utilisé par tools/test-lot4-qualite.mjs (ajouté à `npm test`).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Une barre « / » ouvre une expression régulière après ces signes ou ces mots ; ailleurs, c'est une division.
const REGEX_AVANT = /(?:^|[(,=:[!&|?{};+\-*%~^<>]|(?<![\w$.])(?:return|typeof|case|in|of|delete|void|throw|new|else|do|await|yield))$/;

/** Fin d'une expression régulière ouverte en i (juste après ses lettres finales). */
function endOfRegex(src, start) {
  let j = start + 1;
  let inClass = false;
  while (j < src.length && src[j] !== '\n' && (src[j] !== '/' || inClass)) {
    if (src[j] === '\\') j += 1;
    else if (src[j] === '[') inClass = true;
    else if (src[j] === ']') inClass = false;
    j += 1;
  }
  if (src[j] !== '/') throw new Error('expression régulière sans fin');
  j += 1;
  while (/[a-z]/.test(src[j] || '')) j += 1;
  return j;
}

// Remplace commentaires, chaînes et expressions régulières par des espaces : les accolades comptées sont celles du code.
// Lot AL (A23-19) : les expressions régulières n'étaient pas reconnues ; un guillemet dedans faisait passer tout le reste
// du fichier pour du texte (error-log.js : 8 accolades vues sur 113). Le code écrit dans un ${…} est lu lui aussi.
export function strip(src) {
  const out = src.split('');
  const n = src.length;
  const blank = (from, to) => { for (let k = from; k < to && k < n; k += 1) if (out[k] !== '\n') out[k] = ' '; };
  const holes = []; // pour chaque ${ ouvert : combien d'accolades sont ouvertes dedans
  let before = '';
  let i = 0;
  const template = (from) => { // lit le texte d'un gabarit jusqu'à son ` ou jusqu'au prochain ${
    let j = from;
    while (j < n && src[j] !== '`') {
      if (src[j] === '\\') { j += 2; continue; }
      if (src[j] === '$' && src[j + 1] === '{') { blank(from, j + 2); holes.push(0); before = '('; return j + 2; }
      j += 1;
    }
    if (j >= n) throw new Error('gabarit sans fin');
    blank(from, j + 1); before = ')';
    return j + 1;
  };
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') { let j = src.indexOf('\n', i); if (j < 0) j = n; blank(i, j); i = j; continue; }
    if (c === '/' && d === '*') { const end = src.indexOf('*/', i + 2); if (end < 0) throw new Error('commentaire sans fin'); blank(i, end + 2); i = end + 2; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      if (src[j] !== c) throw new Error('texte sans guillemet de fin');
      blank(i, j + 1); i = j + 1; before = ')'; continue;
    }
    if (c === '`') { blank(i, i + 1); i = template(i + 1); continue; }
    if (c === '/' && REGEX_AVANT.test(before.trimEnd())) { const j = endOfRegex(src, i); blank(i, j); i = j; before = ')'; continue; }
    if (holes.length && c === '{') holes[holes.length - 1] += 1;
    if (holes.length && c === '}') {
      if (holes.at(-1) === 0) { holes.pop(); blank(i, i + 1); i = template(i + 1); continue; }
      holes[holes.length - 1] -= 1;
    }
    if (!/\s/.test(c)) before = (before + c).slice(-20);
    else if (/[\w$]$/.test(before)) before = `${before} `.slice(-20); // « a in b » garde ses espaces, « return /…/ » aussi
    i += 1;
  }
  return out.join('');
}

/** Lit un fichier ; refuse de compter si les accolades ne tombent pas juste (mieux vaut une erreur qu'un « 0 défaut » faux). */
export function lire(src, file) {
  let clean;
  try { clean = strip(src); } catch (error) { throw new Error(`${file} : fichier mal lu par le contrôle qualité (${error.message}).`, { cause: error }); }
  for (const [open, close] of ['{}', '()', '[]'].map((p) => p.split(''))) {
    const a = clean.split(open).length - 1;
    const b = clean.split(close).length - 1;
    if (a !== b) throw new Error(`${file} : ${a} « ${open} » pour ${b} « ${close} » ; le contrôle qualité a mal lu ce fichier, rien n'est compté.`);
  }
  return clean;
}

function lineOf(src, pos) { let line = 1; for (let i = 0; i < pos; i += 1) if (src[i] === '\n') line += 1; return line; }

function matchBrace(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i += 1) {
    if (s[i] === '{') depth += 1;
    else if (s[i] === '}') { depth -= 1; if (depth === 0) return i; }
  }
  return -1;
}

const CONTROL = /(?<![A-Za-z0-9_$.])(if|for|while|switch|try|catch|else|do)\b/g;

function maxControlDepth(s, start, end) {
  const stack = [];
  let max = 0;
  let i = start;
  while (i < end) {
    if (s[i] === '{') { stack.push(false); i += 1; continue; }
    if (s[i] === '}') { stack.pop(); i += 1; continue; }
    CONTROL.lastIndex = i;
    const m = CONTROL.exec(s);
    if (m && m.index === i) {
      let j = i + m[0].length;
      let par = 0;
      while (j < end) {
        if (s[j] === '(') par += 1;
        else if (s[j] === ')') par -= 1;
        else if (s[j] === '{' && par === 0) break;
        else if (s[j] === ';' && par === 0) break;
        j += 1;
      }
      if (s[j] === '{') {
        const close = matchBrace(s, j);
        if (close > 0) {
          max = Math.max(max, stack.length + 1);
          i = j + 1;
          continue;
        }
      }
      i = m.index + m[0].length;
      continue;
    }
    i += 1;
  }
  return max;
}

function findFunctions(s, src) {
  const defs = [];
  const patterns = [
    /\b(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z0-9_$]*)\s*\(/g,
    /\b(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?(?:function\s*)?(?:\([^()]*\)|[A-Za-z0-9_$]+)\s*=>\s*\{/g,
    /^[ \t]*(?:async\s+)?(?:static\s+)?([A-Za-z_$][\w$]*)\s*\([^()]*\)\s*\{/gm,
  ];
  const seen = new Set();
  for (const re of patterns) {
    let m;
    while ((m = re.exec(s))) {
      const name = m[1] || '(anonyme)';
      if (['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'constructor'].includes(name)) continue;
      let j = re === patterns[2] ? m.index + m[0].length - 1 : m.index;
      if (re !== patterns[2]) { while (j < s.length && s[j] !== '{' && s[j] !== ';') j += 1; }
      if (s[j] !== '{') continue;
      const close = matchBrace(s, j);
      if (close < 0 || seen.has(j)) continue;
      seen.add(j);
      defs.push({ name, line: lineOf(src, m.index), length: lineOf(src, close) - lineOf(src, m.index) + 1, nesting: maxControlDepth(s, j + 1, close) });
    }
  }
  return defs;
}

// Fichiers de données générés : exemptés (annexe A6, LCode-03).
const EXEMPT_FILES = new Set(['modules/locales-data.js', 'data.js']);

export function analyze(extraFiles = []) {
  const files = ['app.js', ...fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js')).map((f) => `modules/${f}`), ...extraFiles];
  return files.filter((rel) => fs.existsSync(path.join(ROOT, rel))).map((rel) => {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const clean = lire(src, rel);
    const fns = findFunctions(clean, src);
    return {
      file: rel,
      exempt: EXEMPT_FILES.has(rel),
      lines: src.split('\n').length,
      consoleCount: (clean.match(/console\s*\./g) || []).length,
      emptyCatch: (clean.match(/catch\s*(?:\([^)]*\))?\s*\{\s*\}/g) || []).length,
      longFunctions: fns.filter((f) => f.length > 50),
      deepFunctions: fns.filter((f) => f.nesting > 4),
      functions: fns,
    };
  });
}

export function dashboard(results) {
  const real = results.filter((r) => !r.exempt);
  return {
    filesOver800: real.filter((r) => r.lines > 800).map((r) => `${r.file} (${r.lines})`),
    modulesOver400: real.filter((r) => r.file.startsWith('modules/') && r.lines > 400).map((r) => `${r.file} (${r.lines})`),
    functionsOver50: real.reduce((n, r) => n + r.longFunctions.length, 0),
    functionsOver40: real.reduce((n, r) => n + r.functions.filter((f) => f.length > 40).length, 0),
    deepFunctions: real.flatMap((r) => r.deepFunctions.map((f) => `${r.file}:${f.line} ${f.name} (${f.nesting})`)),
    consoleCount: real.reduce((n, r) => n + r.consoleCount, 0),
    // error-log.js ne peut pas se journaliser lui-même (boucle infinie) : ses catch restent muets par conception.
    emptyCatch: real.reduce((n, r) => n + (r.file === 'modules/error-log.js' ? 0 : r.emptyCatch), 0),
    totalFunctions: real.reduce((n, r) => n + r.functions.length, 0),
  };
}
