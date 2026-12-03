#!/usr/bin/env node
// Lot 10 (L10-07 / AC-Clin-01) : les mots interdits de G-05 ne doivent jamais apparaître
// dans un texte montré à la famille. On lit le texte affiché (chaînes du code servi,
// textes et libellés de index.html, valeurs du contenu JSON). Les commentaires et les
// identifiants techniques (camelCase, clés, noms de fichiers) ne sont pas des textes affichés.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const FORBIDDEN = [
  { name: 'validé', re: /\bvalid(?:ées|és|ée|é)\b/iu },
  { name: 'validé médicalement / cliniquement', re: /\bvalid(?:ées|és|ée|é)\s+(?:m[ée]dicalement|cliniquement)\b/iu },
  { name: 'soigne', re: /\bsoign(?:ées|és|ée|er|es|é|e)\b/iu },
  { name: 'thérapie', re: /\bth[ée]rapies?\b/iu },
  { name: 'therapy / therapies', re: /\btherap(?:ies|y)\b/iu },
  { name: 'Therapie / Therapien', re: /\btherapien?\b/iu },
  { name: 'terapi', re: /\bterapi\b/iu },
  { name: 'traitement', re: /\btraitements?\b/iu },
  { name: 'diagnostic', re: /\bdiagnostics?\b/iu },
  { name: 'dépistage', re: /\bd[ée]pistages?\b/iu },
  { name: 'biomarqueur', re: /\bbiomarqueurs?\b/iu },
  { name: 'score de gravité', re: /\bscore\s+de\s+gravit[ée]\b/iu },
  { name: 'prescrit par', re: /\bprescrit(?:es|e|s)?\s+par\b/iu },
  { name: 'recommandé par un médecin', re: /\brecommand[ée](?:es|e|s)?\s+par\s+un\s+m[ée]decin\b/iu },
];

// Un texte est « affiché » s'il a l'air d'une phrase ou d'un libellé, pas d'un identifiant.
function isDisplayedText(value) {
  const text = String(value).replace(/\s+/gu, ' ').trim();
  if (text.length < 3) return false;
  if (!/\p{L}/u.test(text)) return false;
  if (!/\s/u.test(text)) {
    if (/[_.:/$#@\\-]/u.test(text)) return false; // clé, chemin, classe, événement
    if (/^[a-z]+(?:[A-Z][A-Za-z0-9]*)+$/u.test(text)) return false; // camelCase
    if (/^[A-Z][A-Z0-9_]*$/u.test(text)) return false; // CONSTANTE
  }
  if (/^(?:https?|data|blob):/iu.test(text)) return false;
  if (/^[./]/u.test(text)) return false;
  return true;
}

function lineAt(source, offset) {
  let line = 1;
  for (let i = 0; i < offset; i += 1) if (source.charCodeAt(i) === 10) line += 1;
  return line;
}

function jsStrings(source, file) {
  const out = [];
  const n = source.length;
  const push = (value, line) => {
    if (isDisplayedText(value)) out.push({ file, line, value: String(value).replace(/\s+/gu, ' ').trim() });
  };
  // Un « / » ouvre une expression régulière après un opérateur ou un mot-clé, pas après une valeur.
  const REGEX_AFTER_WORD = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'case', 'delete', 'void', 'new', 'throw', 'do', 'else', 'yield', 'await']);
  const REGEX_AFTER_CHAR = new Set(['=', '(', '[', '{', ',', ':', ';', '!', '&', '|', '?', '+', '-', '*', '%', '^', '~', '<', '>']);
  let lastSignificant = '';
  let lastWord = '';
  let i = 0;
  let line = 1;
  while (i < n) {
    const ch = source[i];
    if (ch === '\n') { line += 1; i += 1; continue; }
    if (/\s/u.test(ch)) { i += 1; continue; }
    if (ch === '/' && source[i + 1] === '/') {
      while (i < n && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') line += 1;
        i += 1;
      }
      i += 2;
      continue;
    }
    if (ch === '/' && (REGEX_AFTER_CHAR.has(lastSignificant) || REGEX_AFTER_WORD.has(lastWord))) {
      i += 1;
      let inClass = false;
      while (i < n) {
        const c = source[i];
        if (c === '\\') { i += 2; continue; }
        if (c === '\n') break;
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) { i += 1; break; }
        i += 1;
      }
      while (i < n && /[a-z]/i.test(source[i])) i += 1;
      lastSignificant = ')';
      lastWord = '';
      continue;
    }
    if (/[A-Za-z_$]/u.test(ch)) {
      let word = '';
      while (i < n && /[A-Za-z0-9_$]/u.test(source[i])) { word += source[i]; i += 1; }
      lastWord = word;
      lastSignificant = word.slice(-1);
      continue;
    }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      const startLine = line;
      let value = '';
      i += 1;
      while (i < n) {
        const c = source[i];
        if (c === '\\') {
          const next = source[i + 1];
          if (next === '\n') line += 1;
          value += next === 'n' ? ' ' : (next || '');
          i += 2;
          continue;
        }
        if (c === quote) { i += 1; break; }
        if (c === '\n') { line += 1; }
        value += c;
        i += 1;
      }
      push(value, startLine);
      lastSignificant = ')';
      lastWord = '';
      continue;
    }
    if (ch === '`') {
      const startLine = line;
      let value = '';
      i += 1;
      while (i < n) {
        const c = source[i];
        if (c === '\\') { value += source[i + 1] || ''; i += 2; continue; }
        if (c === '`') { i += 1; break; }
        if (c === '$' && source[i + 1] === '{') {
          i += 2;
          let depth = 1;
          while (i < n && depth > 0) {
            const d = source[i];
            if (d === '{') depth += 1;
            else if (d === '}') depth -= 1;
            else if (d === '\n') line += 1;
            i += 1;
          }
          value += ' ';
          continue;
        }
        if (c === '\n') line += 1;
        value += c;
        i += 1;
      }
      push(value, startLine);
      lastSignificant = ')';
      lastWord = '';
      continue;
    }
    lastSignificant = ch;
    lastWord = '';
    i += 1;
  }
  return out;
}

function htmlStrings(source, file) {
  const masked = source
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<script[\s\S]*?<\/script>/gi, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<style[\s\S]*?<\/style>/gi, (m) => m.replace(/[^\n]/g, ' '));
  const out = [];
  const add = (value, index) => {
    if (!isDisplayedText(value)) return;
    out.push({ file, line: lineAt(masked, index), value: String(value).replace(/\s+/gu, ' ').trim() });
  };
  for (const match of masked.matchAll(/>([^<>]+)</g)) add(match[1], match.index);
  for (const match of masked.matchAll(/\b(?:aria-label|title|placeholder|alt)="([^"]*)"/g)) add(match[1], match.index);
  return out;
}

function jsonStrings(value, file, trail = '$', out = []) {
  if (typeof value === 'string') {
    if (isDisplayedText(value)) out.push({ file, line: 1, value: value.replace(/\s+/gu, ' ').trim() });
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => jsonStrings(item, file, `${trail}[${index}]`, out));
    return out;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) jsonStrings(item, file, `${trail}.${key}`, out);
  }
  return out;
}

function appFiles() {
  const rootFiles = ['index.html', 'app.js', 'data.js', 'db.js', 'speech.js', 'media.js', 'editor.js', 'backup.js', 'boot-guard.js', 'theme-boot.js'];
  const modules = readdirSync(path.join(ROOT, 'modules')).filter((name) => name.endsWith('.js')).map((name) => `modules/${name}`);
  const content = readdirSync(path.join(ROOT, 'contenu')).filter((name) => name.endsWith('.json')).map((name) => `contenu/${name}`);
  return [...rootFiles, ...modules, ...content];
}

const failures = [];
let checked = 0;
for (const relative of appFiles()) {
  const file = path.join(ROOT, relative);
  const source = readFileSync(file, 'utf8');
  let texts;
  if (relative.endsWith('.html')) texts = htmlStrings(source, relative);
  else if (relative.endsWith('.json')) texts = jsonStrings(JSON.parse(source), relative);
  else texts = jsStrings(source, relative);
  for (const text of texts) {
    checked += 1;
    for (const { name, re } of FORBIDDEN) {
      if (re.test(text.value)) failures.push({ ...text, word: name });
    }
  }
}

if (failures.length) {
  console.error(`❌ ${failures.length} texte(s) affiché(s) contiennent un mot interdit (G-05, L10-07) :`);
  for (const failure of failures) console.error(`- ${failure.file}:${failure.line} « ${failure.value} » → ${failure.word}`);
  process.exit(1);
}

console.log(`✅ Textes affichés : aucun mot interdit (G-05, L10-07). ${checked} textes relus.`);
