// test-vercel.mjs — lot Vercel (aperçu) : ce qui est publié et les réglages de sécurité.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const build = (mode, out) => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'tools/build-vercel.mjs'), '--mode', mode, '--out', out], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, VERCEL_ENV: '' } });
  assert.equal(run.status, 0, run.stderr);
  return path.join(ROOT, out);
};
const has = (dir, rel) => fs.existsSync(path.join(dir, rel));

// 1. Aperçu : l'appli est sous /essai/ (essai = aucune écriture serveur), la racine renvoie vers /essai/.
const preview = build('preview', '.vercel-site-test-apercu');
try {
  for (const rel of ['essai/index.html', 'essai/sw.js', 'essai/app.js', 'essai/modules/app-address.js', 'essai/manifest.webmanifest']) assert.ok(has(preview, rel), rel);
  const home = fs.readFileSync(path.join(preview, 'index.html'), 'utf8');
  assert.match(home, /url=\.\/essai\//);
  assert.doesNotMatch(home, /<script/i);
  for (const rel of ['docs', 'supabase', 'tools', 'AGENTS.md', 'package.json', 'vercel.json', 'essai/docs', 'essai/supabase', 'essai/tools', 'essai/baseline-test.log', 'essai/AGENTS.md']) assert.ok(!has(preview, rel), `ne doit pas être publié : ${rel}`);
  // La CSP de l'application n'est pas modifiée par la publication.
  assert.equal(fs.readFileSync(path.join(preview, 'essai/index.html'), 'utf8'), fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/\r\n/g, '\n'));
} finally { fs.rmSync(preview, { recursive: true, force: true }); }

// 2. Production (après le oui d'Aziz seulement) : l'appli à la racine, sans dossier essai.
const prod = build('production', '.vercel-site-test-prod');
try {
  assert.ok(has(prod, 'index.html') && has(prod, 'sw.js'));
  assert.ok(!has(prod, 'essai'));
  assert.ok(!has(prod, 'docs') && !has(prod, 'supabase'));
} finally { fs.rmSync(prod, { recursive: true, force: true }); }

// 3. Une sortie hors du dépôt est refusée.
const bad = spawnSync(process.execPath, [path.join(ROOT, 'tools/build-vercel.mjs'), '--out', '../ailleurs'], { cwd: ROOT, encoding: 'utf8' });
assert.notEqual(bad.status, 0);

// 4. vercel.json : protections et fraîcheur des mises à jour.
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
assert.equal(config.buildCommand, 'node tools/build-vercel.mjs');
assert.equal(config.outputDirectory, '.vercel-site');
const all = config.headers.find((rule) => rule.source === '/(.*)').headers;
const header = (key) => all.find((h) => h.key === key)?.value;
assert.equal(header('X-Content-Type-Options'), 'nosniff');
assert.equal(header('X-Frame-Options'), 'DENY');
assert.equal(header('Referrer-Policy'), 'no-referrer');
assert.match(header('Permissions-Policy'), /camera=\(self\)/);
assert.match(header('Permissions-Policy'), /microphone=\(self\)/);
assert.match(header('Permissions-Policy'), /geolocation=\(\)/);
// Aucune CSP en en-tête : la CSP reste celle d'index.html (AGENTS.md).
assert.ok(!config.headers.some((rule) => rule.headers.some((h) => /content-security-policy/i.test(h.key))));
const swRule = config.headers.find((rule) => rule.source.includes('sw\\.js'));
assert.equal(swRule.headers.find((h) => h.key === 'Cache-Control').value, 'no-cache');

console.log('test-vercel : OK');
