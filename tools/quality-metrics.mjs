// Tableau de bord qualité (LCode-17) : longueurs de fichiers et de fonctions, imbrication,
// console.*, catch vides. Utilisé par tools/test-lot4-qualite.mjs (ajouté à `npm test`).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Remplace commentaires et chaînes par des espaces : les accolades comptées sont celles du code.
function strip(src) {
  const out = src.split('');
  let i = 0;
  const n = src.length;
  let state = 'code';
  let quote = '';
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (state === 'code') {
      if (c === '/' && d === '/') { state = 'line'; out[i] = ' '; out[i + 1] = ' '; i += 2; continue; }
      if (c === '/' && d === '*') { state = 'block'; out[i] = ' '; out[i + 1] = ' '; i += 2; continue; }
      if (c === "'" || c === '"' || c === '`') { state = 'str'; quote = c; out[i] = ' '; i += 1; continue; }
      i += 1; continue;
    }
    if (state === 'line') { if (c === '\n') state = 'code'; else out[i] = ' '; i += 1; continue; }
    if (state === 'block') { if (c === '*' && d === '/') { out[i] = ' '; out[i + 1] = ' '; state = 'code'; i += 2; continue; } if (c !== '\n') out[i] = ' '; i += 1; continue; }
    if (state === 'str') {
      if (c === '\\') { out[i] = ' '; if (i + 1 < n && src[i + 1] !== '\n') out[i + 1] = ' '; i += 2; continue; }
      if (c === quote) { state = 'code'; out[i] = ' '; i += 1; continue; }
      if (c !== '\n') out[i] = ' ';
      i += 1; continue;
    }
  }
  return out.join('');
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
    const clean = strip(src);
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
    // error-log.js ne peut pas se journaliser lui-même (boucle infinie) : ses 2 catch restent muets par conception.
    emptyCatch: real.reduce((n, r) => n + (r.file === 'modules/error-log.js' ? 0 : r.emptyCatch), 0),
    totalFunctions: real.reduce((n, r) => n + r.functions.length, 0),
  };
}
