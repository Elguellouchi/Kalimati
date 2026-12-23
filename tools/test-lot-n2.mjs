// Lot N2 : contrôles sans navigateur du défilement pour contacteurs.
// 1. Les fichiers du lot existent, entrent dans le précache et le CSS est lié dans index.html.
// 2. La logique pure est juste : vitesses, normalisation, boucle 0 → n-1 → 0, marche arrière.
// 3. Le moteur avance avec Espace (2 contacteurs), choisit avec Entrée, s'arrête sur Échap,
//    et ne vole jamais les touches en mode parent, dans un champ ou devant un dialogue.
// 4. Aucun rouge, aucune animation en boucle : l'anneau est stable et suit « mouvement réduit ».
// 5. Les trois écrans demandés portent une portée de défilement : Parler, Ma journée, jeux.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- 1. Fichiers du lot ----------
const NEW_MODULES = ['modules/switch-scan.js', 'modules/switch-scan-ui.js'];
const NEW_CSS = ['css/lot-n-contacteurs.css'];
for (const file of [...NEW_MODULES, ...NEW_CSS]) assert.ok(exists(file), `${file} doit exister`);

const sw = read('sw.js');
for (const file of [...NEW_MODULES, ...NEW_CSS]) {
  assert.match(sw, new RegExp(`\\./${escapeRe(file)}`), `${file} doit être dans la liste de précache de sw.js`);
}
const indexHtml = read('index.html');
assert.ok(indexHtml.includes('css/lot-n-contacteurs.css'), 'index.html doit lier css/lot-n-contacteurs.css');

// ---------- 2. Logique pure ----------
const {
  SCAN_DELAYS_MS,
  DEFAULT_SCAN_SETTINGS,
  SCAN_SETTING_KEY,
  SCAN_FOCUS_CLASS,
  normalizeScanSettings,
  scanDelayMs,
  nextScanIndex,
} = await import(new URL('../modules/switch-scan.js', import.meta.url).href);

const { createSwitchScan } = await import(new URL('../modules/switch-scan.js', import.meta.url).href);

assert.ok(Array.isArray(SCAN_DELAYS_MS), 'SCAN_DELAYS_MS doit être une liste');
assert.ok(SCAN_DELAYS_MS.length >= 6, 'au moins six vitesses doivent être proposées');
assert.deepEqual([...SCAN_DELAYS_MS], [...SCAN_DELAYS_MS].sort((a, b) => a - b), 'les vitesses doivent être croissantes');
for (const ms of [1200, 1800, 2500, 3500, 5000, 7000]) assert.ok(SCAN_DELAYS_MS.includes(ms), `${ms} ms doit être une vitesse proposée`);
assert.equal(scanDelayMs({ delayMs: 7000 }), 7000, 'la vitesse très très lente (7 s) est acceptée');
assert.match(read('modules/switch-scan-ui.js'), /7000: 'Très très lent — 7 s'/, 'l’adulte voit le libellé de la vitesse 7 s');
assert.equal(SCAN_SETTING_KEY, 'switchScan', 'le réglage doit s’appeler switchScan');
assert.equal(SCAN_FOCUS_CLASS, 'scan-focus', 'la classe de surlignage doit s’appeler scan-focus');
assert.equal(DEFAULT_SCAN_SETTINGS.enabled, false, 'le défilement doit être désactivé par défaut');

assert.deepEqual(normalizeScanSettings(null), { ...DEFAULT_SCAN_SETTINGS }, 'un réglage absent redonne les valeurs par défaut');
assert.deepEqual(normalizeScanSettings({ enabled: 'oui', switches: 7, delayMs: 42, sound: 1 }), { ...DEFAULT_SCAN_SETTINGS }, 'un réglage invalide est corrigé, jamais accepté tel quel');
assert.deepEqual(normalizeScanSettings({ enabled: true, switches: 2, delayMs: 3500, sound: true }), { enabled: true, switches: 2, delayMs: 3500, sound: true }, 'un réglage valide est gardé');
assert.equal(normalizeScanSettings({ switches: 3 }).switches, 1, 'trois contacteurs ne sont pas prévus : on revient à un');
assert.equal(normalizeScanSettings({ delayMs: 900 }).delayMs, DEFAULT_SCAN_SETTINGS.delayMs, 'une vitesse hors liste revient au confort');
assert.equal(scanDelayMs({ delayMs: 1800 }), 1800, 'scanDelayMs rend le délai courant');

assert.equal(nextScanIndex(-1, 4, 1), 0, 'le premier pas tombe sur 0');
assert.equal(nextScanIndex(0, 4, 1), 1, 'on avance d’une cible');
assert.equal(nextScanIndex(3, 4, 1), 0, 'après la dernière, on revient à la première');
assert.equal(nextScanIndex(0, 4, -1), 3, 'la marche arrière repart de la fin');
assert.equal(nextScanIndex(1, 4, -1), 0, 'la marche arrière recule d’une cible');
assert.equal(nextScanIndex(9, 4, 1), 0, 'un indice hors liste repart à zéro');
assert.equal(nextScanIndex(9, 4, -1), 3, 'un indice hors liste en arrière repart de la fin');
assert.equal(nextScanIndex(0, 0, 1), -1, 'sans cible, il n’y a pas d’indice');

// ---------- 3. Moteur : faux écran, fausses touches ----------
function makeEl(name) {
  const classes = new Set();
  return {
    name,
    isConnected: true,
    tabIndex: 0,
    dataset: {},
    style: {},
    parentElement: null,
    textContent: name,
    classList: {
      add: (value) => classes.add(value),
      remove: (value) => classes.delete(value),
      contains: (value) => classes.has(value),
    },
    hasClass: (value) => classes.has(value),
    getAttribute: () => null,
    closest: () => null,
    getClientRects: () => [{ width: 4, height: 4 }],
    scrollIntoView: () => {},
    clicks: 0,
    click() { this.clicks += 1; },
  };
}

function makeWorld(targetCount = 3) {
  const scope = makeEl('scope');
  const targets = Array.from({ length: targetCount }, (_, i) => makeEl(`cible-${i + 1}`));
  scope.querySelectorAll = () => targets;
  const root = makeEl('view');
  root.querySelectorAll = () => [scope];

  const listeners = new Map();
  const pending = new Map();
  let timerId = 0;

  const win = {
    matchMedia: () => ({ matches: false }),
    addEventListener: (type, fn) => listeners.set(`win:${type}`, fn),
    removeEventListener: (type) => listeners.delete(`win:${type}`),
    setTimeout: (fn) => { pending.set((timerId += 1), fn); return timerId; },
    clearTimeout: (id) => { pending.delete(id); },
  };
  const doc = {
    documentElement: { classList: { contains: () => false } },
    visibilityState: 'visible',
    addEventListener: (type, fn) => listeners.set(`doc:${type}`, fn),
    removeEventListener: (type) => listeners.delete(`doc:${type}`),
    querySelector: () => null,
  };

  const press = (key, extra = {}) => {
    const handler = listeners.get('win:keydown');
    assert.ok(handler, 'le moteur doit écouter le clavier');
    const event = {
      key,
      code: extra.code || '',
      defaultPrevented: false,
      prevented: false,
      stopped: false,
      target: extra.target || {},
      preventDefault() { this.prevented = true; },
      stopPropagation() { this.stopped = true; },
    };
    handler(event);
    return event;
  };

  // Le moteur programme un timeout par pas : on le déclenche à la main, sans attendre.
  const flush = () => {
    const last = [...pending.entries()].pop();
    if (!last) return false;
    pending.delete(last[0]);
    last[1]();
    return true;
  };

  const blocked = { value: false };
  const announced = [];
  const engine = createSwitchScan({
    window: win,
    document: doc,
    getRoot: () => root,
    isBlocked: () => blocked.value,
    announce: (text) => announced.push(text),
  });
  return { engine, targets, scope, root, press, flush, blocked, announced, doc, win, listeners };
}

// Deux contacteurs : Espace avance, Entrée choisit.
const two = makeWorld(3);
two.engine.setSettings({ enabled: true, switches: 2, delayMs: 1200 });
assert.equal(two.engine.isActive(), true, 'le moteur actif doit le dire');
assert.equal(two.engine.getIndex(), 0, 'le premier pas surligne la première cible');
assert.equal(two.targets[0].hasClass('scan-focus'), true, 'la classe scan-focus doit être posée');
assert.equal(two.targets[1].hasClass('scan-focus'), false, 'une seule cible surlignée à la fois');

two.flush();
assert.equal(two.targets[1].hasClass('scan-focus'), true, 'le pas suivant change de cible');
assert.equal(two.targets[0].hasClass('scan-focus'), false, 'l’ancienne cible perd la classe');
two.flush();
assert.equal(two.engine.getIndex(), 2, 'troisième cible atteinte');
two.flush();
assert.equal(two.engine.getIndex(), 0, 'après la dernière, on revient à la première');
assert.equal(two.targets[0].hasClass('scan-focus'), true, 'la boucle revient bien au début');

const advanceEvent = two.press(' ', { code: 'Space' });
assert.equal(advanceEvent.prevented, true, 'Espace est consommé pour avancer');
assert.equal(two.engine.getIndex(), 1, 'Espace avance d’une cible');

const chooseEvent = two.press('Enter', { code: 'Enter' });
assert.equal(chooseEvent.prevented, true, 'Entrée est consommée pour choisir');
assert.equal(two.targets[1].clicks, 1, 'Entrée choisit la cible surlignée');
assert.equal(two.targets[0].clicks, 0, 'les autres cibles ne sont pas touchées');

// F1 / F2 pour deux contacteurs Bluetooth.
two.press('F1');
assert.equal(two.engine.getIndex(), 2, 'F1 avance');
two.press('F2');
assert.equal(two.targets[2].clicks, 1, 'F2 choisit');

// Un contacteur : Espace choisit directement.
const one = makeWorld(2);
one.engine.setSettings({ enabled: true, switches: 1, delayMs: 2500 });
one.press(' ', { code: 'Space' });
assert.equal(one.targets[0].clicks, 1, 'avec un contacteur, Espace choisit la cible surlignée');
assert.equal(one.targets[1].clicks, 0, 'une seule cible choisie');

// Échap arrête tout et nettoie l'anneau.
const stopEvent = one.press('Escape');
assert.equal(one.engine.isActive(), false, 'Échap arrête le défilement');
assert.equal(one.targets[0].hasClass('scan-focus'), false, 'Échap retire l’anneau');
assert.equal(stopEvent.prevented, false, 'Échap n’est pas consommé : les dialogues restent utilisables');

// Mode parent : aucune touche volée, aucun anneau.
const parent = makeWorld(2);
parent.engine.setSettings({ enabled: true, switches: 2, delayMs: 1200 });
parent.blocked.value = true;
const parentEvent = parent.press(' ', { code: 'Space' });
assert.equal(parentEvent.prevented, false, 'en mode parent, Espace n’est pas consommé');
assert.equal(parent.targets[0].clicks, 0, 'en mode parent, rien n’est choisi');
parent.flush();
assert.equal(parent.targets.some((el) => el.hasClass('scan-focus')), false, 'en mode parent, aucun anneau');

// Champ de saisie : les touches restent à l’adulte.
const typing = makeWorld(2);
typing.engine.setSettings({ enabled: true, switches: 1, delayMs: 1200 });
const typingEvent = typing.press(' ', { target: { closest: (sel) => (String(sel).includes('input') ? {} : null) } });
assert.equal(typingEvent.prevented, false, 'dans un champ, Espace n’est pas consommé');
assert.equal(typing.targets[0].clicks, 0, 'dans un champ, rien n’est choisi');

// Dialogue ouvert : rien n’est volé.
const dialog = makeWorld(2);
dialog.engine.setSettings({ enabled: true, switches: 1, delayMs: 1200 });
const originalQuery = dialog.doc.querySelector;
dialog.doc.querySelector = (sel) => (String(sel).includes('dialog') ? {} : originalQuery(sel));
const dialogEvent = dialog.press(' ', { code: 'Space' });
assert.equal(dialogEvent.prevented, false, 'devant un dialogue, Espace n’est pas consommé');
assert.equal(dialog.targets[0].clicks + dialog.targets[1].clicks, 0, 'devant un dialogue, la carte cachée derrière n’est jamais choisie');
dialog.doc.querySelector = originalQuery;

// Écran sans portée (accueil, progrès) : le clavier normal garde ses touches.
const noScope = makeWorld(2);
noScope.root.querySelectorAll = () => [];
noScope.engine.setSettings({ enabled: true, switches: 2, delayMs: 1200 });
const noScopeEvent = noScope.press(' ', { code: 'Space' });
assert.equal(noScopeEvent.prevented, false, 'hors portée, Espace n’est pas consommé');
assert.equal(noScope.targets[0].clicks + noScope.targets[1].clicks, 0, 'hors portée, rien n’est choisi');
assert.equal(noScope.engine.isActive(), true, 'le moteur reste armé pour le prochain écran');

// Défilement sonore : le nom de la cible est annoncé, et seulement si l'option est cochée.
const silent = makeWorld(1);
silent.engine.setSettings({ enabled: true, switches: 1, delayMs: 1200, sound: false });
assert.deepEqual(silent.announced, [], 'sans option sonore, rien n’est annoncé');
const speaking = makeWorld(1);
speaking.engine.setSettings({ enabled: true, switches: 1, delayMs: 1200, sound: true });
assert.deepEqual(speaking.announced, ['cible-1'], 'avec l’option sonore, le nom de la cible est annoncé');

// Lot O : la catégorie est dite une seule fois quand l'écran change, puis seulement les images.
const withCategory = makeWorld(3);
withCategory.scope.dataset.scanLabel = 'Fruits';
withCategory.engine.setSettings({ enabled: true, switches: 1, delayMs: 7000, sound: true });
assert.deepEqual(withCategory.announced, ['Fruits', 'cible-1'], 'la catégorie est dite avant la première image');
withCategory.flush();
withCategory.flush();
assert.deepEqual(withCategory.announced, ['Fruits', 'cible-1', 'cible-2', 'cible-3'], 'ensuite, seuls les noms d’images sont dits');

// Réglage coupé : plus rien ne tourne.
speaking.engine.setSettings({ enabled: false });
assert.equal(speaking.engine.isActive(), false, 'couper le réglage arrête le moteur');
speaking.press(' ', { code: 'Space' });
assert.equal(speaking.targets[0].clicks, 0, 'moteur coupé, aucune touche ne choisit');

// ---------- 4. CSS doux : aucun rouge, aucune animation en boucle ----------
const css = read('css/lot-n-contacteurs.css');
assert.match(css, /\.scan-focus\s*\{/, 'la classe scan-focus doit être stylée');
assert.match(css, /prefers-reduced-motion:\s*reduce/, 'le CSS doit respecter prefers-reduced-motion');
assert.match(css, /motion-reduced/, 'le CSS doit respecter le réglage « mouvement réduit » de l’application');
assert.doesNotMatch(css, /@keyframes|animation\s*:/i, 'aucune animation : l’anneau ne clignote pas');
assert.doesNotMatch(css, /\bblink\b|flash/i, 'aucun clignotement');

const hexToHsl = (hex) => {
  const m = hex.replace('#', '');
  const r = parseInt(m.slice(0, 2), 16) / 255;
  const g = parseInt(m.slice(2, 4), 16) / 255;
  const b = parseInt(m.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  return { h, s: (d ? d / (1 - Math.abs(2 * l - 1)) : 0) * 100, l: l * 100 };
};
const colorFiles = [...NEW_CSS, ...NEW_MODULES];
for (const file of colorFiles) {
  const text = read(file);
  for (const hex of text.match(/#[0-9a-fA-F]{6}\b/g) || []) {
    const { h, s, l } = hexToHsl(hex);
    const red = (h <= 18 || h >= 340) && s > 22 && l > 18 && l < 88;
    assert.ok(!red, `${file} ne doit pas contenir de rouge (${hex})`);
  }
  for (const word of ['#f00', '#ff0000', 'crimson', 'red']) {
    assert.ok(!new RegExp(`(^|[^a-z])${escapeRe(word)}([^a-z]|$)`, 'i').test(text.replace(/#[0-9a-fA-F]{6}/g, ' ')), `${file} ne doit pas nommer le rouge (${word})`);
  }
}

// ---------- 5. Les trois écrans demandés portent une portée ----------
const views = read('modules/views.js');
assert.match(views, /'data-scan-scope':\s*'talk'/, 'la grille de Parler doit être une portée de défilement');
assert.match(views, /'data-scan-label':\s*boardTitle/, 'la grille de Parler porte le nom de la catégorie pour la voix');
assert.match(views, /switch-scan-on/, 'views.js doit couper l’ancien balayage quand le défilement contacteurs est actif');
const schedule = read('modules/ex-schedule.js');
assert.match(schedule, /'data-scan-scope':\s*'day'/, 'les étapes de Ma journée doivent être une portée de défilement');
const widgets = read('modules/widgets.js');
assert.match(widgets, /'data-scan-scope':\s*'games'/, 'les boutons de choix des jeux doivent être une portée de défilement');

// Branchement unique depuis app.js, et aucune nouvelle requête réseau.
const app = read('app.js');
assert.match(app, /import\s*\{\s*setupSwitchScan\s*\}\s*from\s*'\.\/modules\/switch-scan-ui\.js'/, 'app.js doit importer setupSwitchScan');
assert.equal((app.match(/setupSwitchScan\(/g) || []).length, 1, 'setupSwitchScan doit être appelé une seule fois dans app.js');
for (const file of NEW_MODULES) {
  const text = read(file);
  assert.doesNotMatch(text, /\bfetch\s*\(|XMLHttpRequest|new WebSocket|https?:\/\/(?!www\.w3\.org)/, `${file} ne doit pas ajouter de requête réseau`);
}
const ui = read('modules/switch-scan-ui.js');
assert.ok(ui.includes("SCAN_SETTING_KEY"), 'l’interface doit ranger le réglage sous switchScan');
assert.ok(!/db\.saveCard|db\.putCard|DB_VERSION/.test(ui), 'aucune nouvelle table : le réglage passe par settings');

console.log('✅ Lot N2 : fichiers, précache, logique pure, moteur contacteurs, anneau doux sans rouge, portées Parler / journée / jeux vérifiés.');
