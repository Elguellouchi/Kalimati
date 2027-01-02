#!/usr/bin/env node
// Lot 10 (L10-07 / AC-Clin-01) : les mots interdits de G-05 ne doivent jamais apparaître
// dans un texte montré à la famille. On lit le texte affiché (chaînes du code servi,
// textes et libellés de index.html, valeurs du contenu JSON). Les commentaires et les
// identifiants techniques (camelCase, clés, noms de fichiers) ne sont pas des textes affichés.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Lot AL : en JavaScript, « \b » ne connaît pas les lettres accentuées. « validé », « soigné » et « score de gravité » n'étaient donc
// JAMAIS trouvés. Le début et la fin d'un mot sont maintenant de vraies limites de lettres, accents compris.
const mot = (motif) => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${motif})(?![\\p{L}\\p{N}_])`, 'iu');
const FORBIDDEN = [
  { name: 'validé', re: mot(String.raw`valid(?:ées|és|ée|é)`) },
  { name: 'validé médicalement / cliniquement', re: mot(String.raw`valid(?:ées|és|ée|é)\s+(?:m[ée]dicalement|cliniquement)`) },
  { name: 'soigne', re: mot(String.raw`soign(?:ées|és|ée|er|es|é|e)`) },
  { name: 'thérapie', re: mot(String.raw`th[ée]rapies?`) },
  { name: 'therapy / therapies', re: mot(String.raw`therap(?:ies|y)`) },
  { name: 'Therapie / Therapien', re: mot(String.raw`therapien?`) },
  { name: 'terapi', re: mot(String.raw`terapi`) },
  { name: 'traitement', re: mot(String.raw`traitements?`) },
  { name: 'diagnostic', re: mot(String.raw`diagnostics?`) },
  { name: 'dépistage', re: mot(String.raw`d[ée]pistages?`) },
  { name: 'biomarqueur', re: mot(String.raw`biomarqueurs?`) },
  { name: 'score de gravité', re: mot(String.raw`score\s+de\s+gravit[ée]`) },
  { name: 'prescrit par', re: mot(String.raw`prescrit(?:es|e|s)?\s+par`) },
  { name: 'recommandé par un médecin', re: mot(String.raw`recommand[ée](?:es|e|s)?\s+par\s+un\s+m[ée]decin`) },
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
  let i = 0;
  let line = 1;
  // Lot AL : dedans = vrai entre « ${ » et « } ». Avant, ce morceau était sauté : `${ok ? 'texte' : ''}` n'était jamais relu.
  function scan(dedans) {
    let lastSignificant = dedans ? '(' : '';
    let lastWord = '';
    let depth = 0;
    while (i < n) {
      const ch = source[i];
      if (dedans && ch === '}' && depth === 0) { i += 1; return; }
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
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
            scan(true);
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
  }
  scan(false);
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
  // « content » : la description de la page, lue par la famille dans un moteur de recherche ou un lien partagé.
  for (const match of masked.matchAll(/\b(?:aria-label|title|placeholder|alt|content)="([^"]*)"/g)) add(match[1], match.index);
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
  // Lot AL : la page de présentation, la fiche d'installation et les textes traduits sont montrés à la famille aussi.
  const pages = ['decouvrir/index.html', 'decouvrir/ar/index.html', 'manifest.webmanifest'];
  const locales = readdirSync(path.join(ROOT, 'locales')).filter((name) => name.endsWith('.json')).map((name) => `locales/${name}`);
  return [...rootFiles, ...modules, ...content, ...pages, ...locales];
}

// La seule phrase admise : elle dit que Kalimati n'est PAS cela.
const DEMENTI = /Ce n’est ni un diagnostic ni un traitement\./gu;
// 01/01/2027 (n° 704) : et cette consigne exacte de K.2, montrée à Aziz, qui a dit oui au code : au jeu du docteur, on soigne une poupée. Toute autre phrase avec ce mot reste interdite.
const POUPEE = 'On soigne la poupée';
const fautesDe = (texts) => texts.filter((text) => text.value !== POUPEE).flatMap((text) => FORBIDDEN.filter(({ re }) => re.test(text.value.replace(DEMENTI, ' '))).map(({ name }) => ({ ...text, word: name })));

// Témoins : la recherche trouve bien ce qu'elle promet de trouver, et ne crie pas à tort.
const TEMOINS = ['Contenu validé par un médecin', 'Fiche validée.', 'Il est bien soigné', 'Un score de gravité élevé', 'Une thérapie', 'Un traitement', 'Le diagnostic', 'Un dépistage rapide', 'Prescrit par le pédiatre', 'Recommandé par un médecin', 'On soigne l’enfant', 'On soigne la poupée et l’enfant', 'Kalimati soigne'];
for (const phrase of TEMOINS) {
  assert.ok(fautesDe(jsStrings(`const a = '${phrase}';`, 'témoin')).length, `« ${phrase} » doit être trouvé`);
  assert.ok(fautesDe(jsStrings(`const a = \`Ici \${ok ? '${phrase}' : \`\${b}\`} là\`;`, 'témoin')).length, `« ${phrase} » doit être trouvé dans un texte imbriqué`);
  assert.ok(fautesDe(htmlStrings(`<meta name="description" content="${phrase}">`, 'témoin')).length, `« ${phrase} » doit être trouvé dans la description d’une page`);
}
for (const phrase of ['Réponse invalide', 'Rangé soigneusement', 'kalimati-diagnostic', POUPEE]) {
  assert.equal(fautesDe(jsStrings(`const a = '${phrase}'; // validé, thérapie`, 'témoin')).length, 0, `« ${phrase} » ne doit pas être signalé`);
}

const failures = [];
let checked = 0;
for (const relative of appFiles()) {
  const file = path.join(ROOT, relative);
  const source = readFileSync(file, 'utf8');
  let texts;
  if (relative.endsWith('.html')) texts = htmlStrings(source, relative);
  else if (/\.(?:json|webmanifest)$/.test(relative)) texts = jsonStrings(JSON.parse(source), relative);
  else texts = jsStrings(source, relative);
  assert.ok(texts.length > 0 || !/^(?:index\.html|app\.js|contenu|decouvrir|locales|manifest)/.test(relative), `${relative} : aucun texte lu`);
  checked += texts.length;
  failures.push(...fautesDe(texts));
}
assert.ok(checked > 50000, `seulement ${checked} textes lus`);

if (failures.length) {
  console.error(`❌ ${failures.length} texte(s) affiché(s) contiennent un mot interdit (G-05, L10-07) :`);
  for (const failure of failures) console.error(`- ${failure.file}:${failure.line} « ${failure.value} » → ${failure.word}`);
  process.exit(1);
}

console.log(`✅ Textes affichés : aucun mot interdit (G-05, L10-07). ${checked} textes relus.`);
