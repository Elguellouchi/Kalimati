// Lot design G : finitions typographiques, RTL et thème sombre.
// Contrôles statiques : une famille par rôle, chiffres alignés, lettres arabes sans
// interlettrage, ordre stable des espaces, vocabulaire Jeux / Ateliers / Progrès.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '../modules/version.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const has = (source, pattern, message) => assert.match(source, pattern, message);

const css = read('style.css');
const views = read('modules/views.js');
const fr = JSON.parse(read('locales/fr.json'));
const clinic = read('modules/clinic-i18n.js');
const pkg = JSON.parse(read('package.json'));

// 1. Typographie : une seule famille par rôle, sans police distante.
has(css, /--font-child:\s*"Nunito Sans"/, 'la famille enfant doit être définie');
has(css, /--font-adult:\s*"Atkinson Hyperlegible Next"/, 'la famille adulte doit être définie');
has(css, /body \{\s*font-family: var\(--font-adult\)/s, 'le corps doit utiliser la famille adulte');
has(css, /:is\(\.card \.label[^}]*font-family: var\(--font-child\)/s,
  'les libellés de cartes doivent utiliser la famille enfant');
has(css, /--text-adult:\s*15px/, 'le corps adulte doit partir de 15 px');
has(css, /--leading-adult:\s*1\.45/, 'l’interligne adulte doit être 1,45');

// 2. RTL fin : liaison arabe et ordre stable des espaces.
has(css, /\[dir="rtl"\] :is\([^)]*\.card \.label[^)]*\) \{\s*letter-spacing: 0/s,
  'l’interlettrage doit être annulé sur les libellés arabes');
has(css, /\[dir="rtl"\] #spaces \{ direction: ltr; \}/, 'les espaces doivent garder leur ordre physique');
has(css, /\[dir="rtl"\] #spaces > \* \{ direction: rtl; \}/, 'le texte des espaces doit rester RTL');

// 3. Chiffres : même système et colonnes alignées.
has(css, /font-variant-numeric: tabular-nums/, 'les compteurs doivent aligner leurs chiffres');
has(css, /\[dir="rtl"\] :is\([^)]*\.talk-board-count[^)]*\) \{\s*unicode-bidi: isolate/s,
  'les chiffres doivent être isolés du sens de lecture');
has(views, /formatNumber\(boardCards\.filter\(\(card\) => visibleFor\(card\) && grammarFor\(card\)\)\.length, state\.lang\)/,
  'le compteur du tableau doit passer par formatNumber');

// 4. Thème sombre : les nouveaux états restent lisibles, sans rouge.
has(css, /:root\[data-theme="contraste"\] \.fatal-screen/, 'l’écran fatal doit être prévu en contraste');
has(css, /:root\[data-theme="contraste"\] \.grid-empty/, 'l’état vide doit être prévu en contraste');
has(css, /:root\[data-theme="contraste"\] \.fallback-banner \{[^}]*background: #3A2A00 !important;/,
  'le bandeau de secours doit rester ambre sur fond noir');

// 5. Vocabulaire unique : Jeux, Ateliers, Progrès.
assert.equal(fr.ui.session, 'Jeux', 'l’espace enfant doit rester « Jeux »');
assert.equal(fr.ui.progress, 'Progrès', 'le suivi doit rester « Progrès »');
has(clinic, /clinic: 'Ateliers'/, 'les ateliers cliniques doivent rester « Ateliers »');

// 6. La chaîne de tests inclut ce contrôle et la version suit.
has(pkg.scripts.test, /node tools\/test-design-g\.mjs/, 'package.json doit lancer test-design-g.mjs');
assert.equal(`v${pkg.version}`, APP_VERSION, 'package.json doit suivre la version de l’application');

console.log('✅ Lot design G : typographie par rôle, RTL arabe, chiffres alignés et thème contraste vérifiés.');
