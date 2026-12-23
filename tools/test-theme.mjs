#!/usr/bin/env node
// v10.25 : contrôle des thèmes « Cahier d'école », « Simple » et « Noir et blanc ».
// Usage : node tools/test-theme.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, GRAMMAR } from '../data.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOFT = {
  base: '#C9B273', manger: '#C7996C', boire: '#7CA8C0', jouer: '#80B382', actions: '#6BB36E',
  personnes: '#C9B173', besoins: '#B388BF', emotions: '#B98AA0', decrire: '#7C9CC0', lieux: '#74B4AE',
};
const VIVID = {
  base: '#F4B400', manger: '#F57C00', boire: '#0288D1', jouer: '#43A047', actions: '#2E7D32',
  personnes: '#FBC02D', besoins: '#8E24AA', emotions: '#A86386', decrire: '#1565C0', lieux: '#00897B',
};
const GRAMMAR_SOFT = { person: '#C9B173', verb: '#80B382', noun: '#C7996C', adj: '#7CA8C0', social: '#B98AA0' };
const TEXT = '#2F2A25';

function rgb(hex) {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
}
function hsl(hex) {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  if (!delta) return { h: 0, s: 0, l: lightness };
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  let hue = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  return { h: hue, s: saturation, l: lightness };
}
function luminance(hex) {
  const linear = rgb(hex).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}
function contrast(hex) {
  const values = [luminance(hex), luminance(TEXT)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
function hueDistance(left, right) {
  const distance = Math.abs(hsl(left).h - hsl(right).h) % 360;
  return Math.min(distance, 360 - distance);
}
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
let failed = 0;
const check = (ok, message) => { console.log(`${ok ? '✅' : '❌'} ${message}`); if (!ok) failed += 1; };

const html = read('index.html');
const head = html.slice(0, html.indexOf('</head>'));
check(/<script src="theme-boot\.js"><\/script>/.test(head), 'theme-boot.js est chargé dans <head> (aucun éclair de l’ancien thème)');
check(/'\.\/theme-boot\.js'/.test(read('sw.js')), 'theme-boot.js est gardé hors ligne (sw.js)');

const boot = read('theme-boot.js');
check(!/fetch|XMLHttpRequest|sendBeacon|WebSocket/.test(boot), 'theme-boot.js n’envoie rien sur internet');
check(/<script src="modules\/storage\.js"><\/script>[\s\S]*<script src="theme-boot\.js"><\/script>/.test(head), 'storage.js est chargé avant theme-boot.js');
check(/try\s*\{[\s\S]*storage\.getItem\('kalimati-theme'\)[\s\S]*\}\s*catch/.test(boot), 'theme-boot.js lit la clé centralisée et résiste à la navigation privée (try/catch)');
check(/storage\.isTrial\(\)[\s\S]*classList\.add\('trial'\)/.test(boot), 'theme-boot.js marque la version d’essai avant le premier affichage');
check(/<span id="trial-badge" class="trial-badge">Version d’essai<\/span>/.test(html), 'le badge fixe « Version d’essai » est présent dans la barre parent');
check(/html\.trial body\.parent \.trial-badge\s*\{\s*display:\s*inline-flex/.test(read('style.css')), 'le badge d’essai n’est visible qu’en mode parent');
for (const id of ['scolaire', 'simple', 'contraste']) check(boot.includes(`'${id}'`), `theme-boot.js connaît le thème « ${id} »`);

const about = read('modules/about.js');
check(/export function applyTheme/.test(about) && /export const THEMES/.test(about), 'about.js propose le choix du thème');
check(boot.includes("'doux'"), 'theme-boot.js connaît le thème Doux');
check(about.includes("id: 'doux'"), 'about.js propose le thème Doux');
check(about.includes("Couleurs vives (pour l'enfant qui cherche les couleurs)"), 'le thème scolaire garde un libellé parent explicite');
check(about.includes('Nouveau : thème Doux, plus calme pour les yeux. Essayer ?'), 'l’invitation Doux est disponible pour le parent');
check(about.includes('reading-filter-choice-'), 'les filtres de lecture sont accessibles depuis Affichage');

check(CATEGORIES.length === 10, 'les dix catégories sont conservées');
for (const category of CATEGORIES) {
  const vivid = VIVID[category.id];
  const soft = SOFT[category.id];
  check(category.color?.toUpperCase() === vivid, `${category.id} conserve sa couleur vive`);
  check(category.colorSoft?.toUpperCase() === soft, `${category.id} utilise exactement sa couleur Doux acceptée`);
  const palette = hsl(soft);
  check(palette.s <= 0.45, `${category.id} a une saturation Doux ≤ 45 %`);
  check(hueDistance(vivid, soft) <= 3, `${category.id} conserve sa teinte en Doux`);
  check(contrast(soft) >= 4.5, `${category.id} atteint AA avec le texte Doux`);
}
// Lecture T08 : un rôle nouveau sans couleur Doux passait, car « rien » était comparé à « rien ».
check(Object.keys(GRAMMAR).sort().join() === Object.keys(GRAMMAR_SOFT).sort().join(), 'chaque rôle de mot a sa couleur Doux');
for (const [role, gram] of Object.entries(GRAMMAR)) {
  check(gram.colorSoft?.toUpperCase() === GRAMMAR_SOFT[role], `${role} utilise sa couleur grammaticale Doux`);
  if (gram.colorSoft) check(hsl(gram.colorSoft).s <= 0.45 && contrast(gram.colorSoft) >= 4.5, `${role} respecte saturation et contraste AA`);
}

const css = read('style.css');
const v55Start = css.indexOf('v10.55 — Thème Doux');
const v55 = v55Start >= 0 ? css.slice(v55Start, css.indexOf('v10.25 — Thèmes')) : '';
check(v55.length > 100, 'Bloc CSS Doux présent');
check(v55Start >= 0 && v55Start < css.indexOf('v10.25 — Thèmes'), 'le bloc Doux reste hors du contrôle d’animation v10.25');
check(v55.includes('--bg: #F4F1EA') && v55.includes('--surface: #FAF8F3') && v55.includes('--text: #2F2A25'), 'Doux utilise les neutres mats acceptés');
check(!/#(?:fff|ffffff)\b/i.test(v55), 'Doux ne réserve pas de grande surface blanche');
check(!/linear-gradient|radial-gradient|conic-gradient/i.test(v55), 'Doux n’ajoute aucun dégradé brillant');
check(!/#(?:F00|FF0000|E53935|D32F2F|F44336|B3261E|A94A22|B4552B|EFC9C4)\b/i.test(v55), 'Doux ne contient aucun rouge');
check(/\.talk-cat:not\(\.active\)\s*\{[^}]*--cat:\s*var\(--line\)/s.test(v55), 'les onglets de catégorie inactifs restent neutres');
check(/\.talk-cat\.active\s*\{[^}]*--cat:\s*var\(--cat-soft\)/s.test(v55), 'seul l’onglet de catégorie actif est coloré');
check(/\.tab:not\(\.active\)\s*\{[^}]*background:\s*var\(--surface\)[^}]*border-color:\s*var\(--line\)/s.test(v55), 'les onglets secondaires inactifs restent neutres');
check(/\.reading-filter\s*\{[^}]*opacity:\s*0\.12[^}]*pointer-events:\s*none/s.test(v55), 'le filtre de lecture est exactement à 12 % et ne capte aucun toucher');
check(/\.reading-filter\[hidden\]\s*\{[^}]*display:\s*none/s.test(v55), 'le filtre Aucun reste réellement masqué');
check(/@media print\s*\{[^}]*\.reading-filter\s*\{[^}]*display:\s*none/s.test(v55), 'le filtre de lecture est absent des impressions');
check(/\.auto-next-confetti\s*\{[^}]*display:\s*none/s.test(v55), 'les confettis sont désactivés en Doux');
check(/:root\[data-theme="doux"\] \*,\s*:root\[data-theme="doux"\] \*::before,\s*:root\[data-theme="doux"\] \*::after\s*\{[^}]*animation:\s*none\s*!important[^}]*transition:\s*none\s*!important/s.test(v55), 'Doux désactive les animations vives et respecte le mouvement réduit');
for (const filter of ['#E1ECF3', '#E2EBE3', '#E1E1E1', '#EDE2D2']) check(v55.includes(filter), `le filtre ${filter} est disponible`);
const ombres = [...v55.matchAll(/box-shadow:\s*([^;]+);/g)];
check(ombres.length > 0, `règles d’ombre Doux trouvées (${ombres.length}, dont ${ombres.filter((ombre) => /^none/.test(ombre[1].trim())).length} « aucune ombre »)`);
for (const shadow of ombres) {
  const value = shadow[1];
  if (/^none(?:\s+!important)?$/.test(value.trim())) continue;
  const lengths = [...value.matchAll(/(-?\d+(?:\.\d+)?)px/g)].map((match) => Number(match[1]));
  const alpha = Number(value.match(/\/\s*(0?\.\d+)/)?.[1] || 1);
  check((lengths[2] ?? 0) <= 4, `flou Doux ≤ 4 px : ${value.trim()}`);
  if (!/^inset\b/.test(value.trim())) check(alpha <= 0.12, `ombre Doux ≤ 12 % : ${value.trim()}`);
}
check(read('app.js').includes('initReadingFilter()'), 'l’application initialise le filtre sans réécrire les cartes');
check(read('sw.js').includes("'./modules/reading-filter.js'") && read('sw.js').includes("'./modules/theme-history.js'"), 'les modules d’affichage sont gardés hors ligne');
check(read('modules/utterance-journal.js').includes('readThemeHistory()'), 'l’historique local apparaît sous le graphique Mots dits');
check(read('modules/lexique-view.js').includes("'--cat-soft': category.colorSoft") && /\.lexique-cat-label\s*\{[^}]*display:\s*inline-flex/s.test(css) && /\.lexique-cat-dot\s*\{[^}]*background:\s*var\(--cat/s.test(css), 'le Lexique montre un repère de catégorie Doux discret');
check(/\.aac-print-card\s*\{[^}]*border:\s*3px solid var\(--gram/s.test(css), 'l’impression conserve la bordure grammaticale vive sans style inline');
check(/\.aac-print-cat h3\s*\{[^}]*color:\s*var\(--cat/s.test(css.slice(0, v55Start)), 'l’impression conserve le titre de catégorie vive');
// Lot K (K1) : la grille vit désormais dans `.board-scroll` pour laisser défiler les suggestions.
// Lot AL (C01-26) : le cadre de la grille n'existe plus depuis le Lot I (css/lot-i-accueil-parler.css l'éteignait) ; sa règle
// morte est partie. La couleur adoucie de la catégorie est portée par le liseré de chaque carte : c'est lui qu'on contrôle.
const accueilParler = fs.readFileSync(path.join(ROOT, 'css/lot-i-accueil-parler.css'), 'utf8');
check(/\.talk > \.board-scroll > \.grid \.card::before\s*\{[^}]*background:\s*var\(--cat-soft/s.test(accueilParler), 'la grille de Parler utilise la couleur de catégorie adoucie');
const v25 = css.slice(css.indexOf('v10.25 — Thèmes'));
check(v25.length > 100, 'Bloc CSS v10.25 présent');
check(/:root\[data-theme="contraste"\]/.test(v25), 'Thème noir et blanc présent');
check(/:root\[data-theme="contraste"\] :focus-visible/.test(v25), 'Noir et blanc : contour de focus jaune visible');
// Charte sensorielle : aucun rouge vif, aucune animation dans les nouveaux décors.
check(!/#(F00|FF0000|E53935|D32F2F|F44336)\b/i.test(v25), 'Aucun rouge vif dans les décors v10.25');
check(!/animation\s*:/.test(v25), 'Aucune animation dans les décors v10.25');
// Le décor « cahier » ne s'applique qu'au thème scolaire : le thème simple reste sans décor.
const v22 = css.slice(css.indexOf('Habillage « SCOLAIRE »'), css.indexOf('Sens de lecture de droite à gauche (arabe)'));
check(v22.includes(':root[data-theme="scolaire"]'), 'le décor cahier est bien trouvé dans style.css'); // sinon le contrôle suivant lirait du vide
const naked = v22.split('\n').filter((l) => /^[.:a-z]/i.test(l) && l.includes('{') && !l.startsWith(':root[data-theme="scolaire"]') && !l.startsWith(':root {') && !l.startsWith('@media') && !l.startsWith('  :root'));
check(naked.length === 0, `Décor cahier v10.22 limité au thème scolaire${naked.length ? ` (hors thème : ${naked.join(' | ')})` : ''}`);
// Les décors sont dessinés dans la page (data:), jamais chargés sur internet.
check(!/url\(["']?https?:/i.test(v25), 'Décors sans image chargée sur internet');

// Lot I (v10.79) : « Doux » est le thème par défaut, et la migration « i1 » ne se fait qu'une fois.
// Ces cas font tourner le vrai theme-boot.js dans un faux téléphone (aucun navigateur requis).
function runThemeBoot(start = {}) {
  const values = new Map(Object.entries(start.values || {}));
  const attributes = new Map();
  const classes = new Set();
  const documentElement = {
    setAttribute: (name, value) => { attributes.set(name, String(value)); },
    getAttribute: (name) => attributes.get(name) ?? null,
    classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
  };
  const storage = {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => { values.set(key, String(value)); return true; },
    hasInstallationKey: () => start.installed === true,
    isTrial: () => start.trial === true,
  };
  const window = { KalimatiStorage: storage, dispatchEvent: () => true };
  const context = vm.createContext({
    window,
    document: { documentElement },
    setTimeout,
    clearTimeout,
    Promise,
    Object,
    Boolean,
    String,
    CustomEvent: class { constructor() {} },
    console,
  });
  vm.runInContext(boot, context, { filename: 'theme-boot.js' });
  return { attributes, classes, values, api: window.KalimatiThemeBoot };
}

// 1. Téléphone neuf : rien d'enregistré, aucune donnée locale.
const fresh = runThemeBoot({});
await fresh.api.resolve({ hasStoredData: async () => false });
check(fresh.attributes.get('data-theme') === 'doux', 'thème par défaut : un téléphone neuf démarre en Doux');
check(fresh.values.get('kalimati-theme') === 'doux' && fresh.values.get('kalimati-theme-migrated') === 'i1',
  'thème par défaut : le choix et la migration sont écrits une fois');

// 2. Téléphone déjà installé (des données existent) mais aucun thème enregistré.
const installed = runThemeBoot({ installed: true });
await installed.api.resolve({ hasStoredData: async () => true });
check(installed.attributes.get('data-theme') === 'doux', 'téléphone installé sans thème : passage en Doux, pas en cahier d’école');

// 3. Un « scolaire » enregistré avant la v10.79 devient « doux ».
const scol = runThemeBoot({ values: { 'kalimati-theme': 'scolaire', 'kalimati-backup': 'x' } });
await scol.api.resolve({ hasStoredData: async () => true });
check(scol.attributes.get('data-theme') === 'doux', 'migration unique : un « scolaire » enregistré passe en Doux');
check(scol.values.get('kalimati-theme') === 'doux' && scol.values.get('kalimati-theme-migrated') === 'i1',
  'migration unique : le thème migré et son marqueur sont écrits');

// 4. « contraste » ne change jamais.
const dark = runThemeBoot({ values: { 'kalimati-theme': 'contraste' } });
await dark.api.resolve({ hasStoredData: async () => true });
check(dark.attributes.get('data-theme') === 'contraste', 'le thème noir et blanc enregistré est conservé tel quel');
check(dark.values.get('kalimati-theme') === 'contraste', 'le thème noir et blanc n’est jamais réécrit');
const simple = runThemeBoot({ values: { 'kalimati-theme': 'simple' } });
await simple.api.resolve({ hasStoredData: async () => true });
check(simple.attributes.get('data-theme') === 'simple', 'le thème simple enregistré est conservé tel quel');

// 5. Déjà migré, puis le parent rechoisit « scolaire » : on le garde pour de bon.
const again = runThemeBoot({ values: { 'kalimati-theme': 'scolaire', 'kalimati-theme-migrated': 'i1' } });
await again.api.resolve({ hasStoredData: async () => true });
check(again.attributes.get('data-theme') === 'scolaire', 'après migration, un « scolaire » rechoisi par le parent reste actif');
check(again.values.get('kalimati-theme') === 'scolaire', 'après migration, le choix du parent n’est plus réécrit');

// 6. Les deux réglages d'affichage sont appliqués avant le premier pixel.
const display = runThemeBoot({ values: { 'kalimati-large-text': '1', 'kalimati-motion-reduced': '1' } });
await display.api.resolve({ hasStoredData: async () => false });
check(display.classes.has('large-text') && display.classes.has('motion-reduced'),
  'texte plus grand et mouvement réduit sont appliqués avant le premier affichage');
check(about.includes('Texte plus grand') && about.includes('Mouvement réduit'),
  'l’écran Apparence propose « Texte plus grand » et « Mouvement réduit »');
check(about.includes('Ancien thème : cahier d’école'), 'l’ancien thème reste accessible par un lien discret');
const coque = read('css/lot-i-coque.css');
const tuiles = [.../^export const THEME_TILES = \[([\s\S]*?)^\];/m.exec(about)?.[1].matchAll(/\{ id: '(\w+)'/g) || []].map((match) => match[1]);
check(/\.theme-tiles\b/.test(coque) && tuiles.join() === 'doux,simple,contraste', `l’écran Apparence montre ses trois tuiles (${tuiles.join(', ')})`);

if (failed) { console.error(`\n❌ ${failed} contrôle(s) des thèmes en échec.`); process.exit(1); }
console.log('🎉 Thèmes v10.25 (cahier d’école, simple, noir et blanc) : contrôlés.');
