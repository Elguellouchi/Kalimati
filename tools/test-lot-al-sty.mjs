#!/usr/bin/env node
// test-lot-al-sty.mjs — Lot AL, groupe STY : les feuilles de style (style.css et css/).
// Sans navigateur : un petit lecteur de feuilles, les variables calculées thème par thème, et les textes
// posés par modules/strip-controller.js. Ce test ne remplace pas un vrai téléphone.
// Usage : node tools/test-lot-al-sty.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEXTES_PARLER, texteParler } from '../modules/parler-textes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const ok = (text) => console.log(`✅ ${text}`);

// ---------- 1. Lire les feuilles, dans l'ordre de la page ----------
const html = read('index.html');
const FEUILLES = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual([...FEUILLES].sort(), ['style.css', ...fs.readdirSync(path.join(ROOT, 'css')).map((f) => `css/${f}`)].sort(), 'toutes les feuilles du dossier sont dans la page');

// Coupe une liste à ses virgules, sans couper dans les parenthèses, les crochets ou les guillemets.
function couper(texte, signe = ',') {
  const morceaux = []; let [profondeur, guillemet, debut] = [0, '', 0];
  for (let i = 0; i < texte.length; i += 1) {
    const c = texte[i];
    if (guillemet) { if (c === guillemet) guillemet = ''; continue; }
    if (c === '"' || c === "'") guillemet = c;
    else if (c === '(' || c === '[') profondeur += 1;
    else if (c === ')' || c === ']') profondeur -= 1;
    else if (c === signe && profondeur === 0) { morceaux.push(texte.slice(debut, i)); debut = i + 1; }
  }
  morceaux.push(texte.slice(debut));
  return morceaux.map((m) => m.trim().replace(/\s+/g, ' ')).filter(Boolean);
}
function lire(texte, feuille, contexte = [], regles = []) {
  let i = 0;
  while (i < texte.length) {
    const ouvre = texte.indexOf('{', i);
    if (ouvre < 0) { assert.equal(texte.slice(i).trim(), '', `${feuille} : reste à la fin`); break; }
    let tete = texte.slice(i, ouvre).trim();
    const phrase = tete.lastIndexOf(';'); // @import, @charset
    if (phrase >= 0) tete = tete.slice(phrase + 1).trim();
    let [niveau, fin, guillemet] = [1, ouvre + 1, ''];
    for (; fin < texte.length && niveau; fin += 1) {
      const c = texte[fin];
      if (guillemet) { if (c === guillemet) guillemet = ''; } else if (c === '"' || c === "'") guillemet = c;
      else if (c === '{') niveau += 1; else if (c === '}') niveau -= 1;
    }
    assert.equal(niveau, 0, `${feuille} : une accolade n'est pas fermée après « ${tete.slice(0, 60)} »`);
    const corps = texte.slice(ouvre + 1, fin - 1);
    if (/^@(media|supports)/.test(tete)) lire(corps, feuille, [...contexte, tete.replace(/\s+/g, ' ')], regles);
    else {
      const declarations = tete.startsWith('@keyframes') ? [] : couper(corps, ';').map((d) => {
        const p = d.indexOf(':'); assert.ok(p > 0, `${feuille} : « ${d} » n'est pas une déclaration (${tete})`);
        return { nom: d.slice(0, p).trim(), valeur: d.slice(p + 1).trim() };
      });
      regles.push({ feuille, contexte: contexte.join(' '), selecteurs: tete.startsWith('@') ? [tete] : couper(tete), declarations, corps });
    }
    i = fin;
  }
  return regles;
}
const TEXTES = Object.fromEntries(FEUILLES.map((f) => [f, read(f).replace(/\/\*[\s\S]*?\*\//g, '')]));
const REGLES = FEUILLES.flatMap((f) => lire(TEXTES[f], f));
const TOUT = Object.values(TEXTES).join('\n');
assert.ok(REGLES.length > 2000, 'les feuilles sont lues');

// Les déclarations écrites pour ce sélecteur exact, hors @media sauf demande.
const decl = (selecteur, contexte = '') => {
  const trouvees = REGLES.filter((r) => r.contexte === contexte && r.selecteurs.includes(selecteur));
  assert.ok(trouvees.length, `règle introuvable : ${selecteur} ${contexte}`);
  return Object.fromEntries(trouvees.flatMap((r) => r.declarations.map((d) => [d.nom, d.valeur])));
};
const avecSelecteur = (motif) => REGLES.filter((r) => r.selecteurs.some((s) => motif.test(s)));
const SOMBRE = '@media (prefers-color-scheme: dark)';

// ---------- 2. Règles qui valent pour toutes les feuilles ----------
const racine = fs.readdirSync(ROOT).filter((f) => f.endsWith('.js'));
const code = [...racine, 'index.html', ...fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js')).map((f) => `modules/${f}`)].map(read).join('\n');
{
  // Une variable utilisée sans valeur de secours doit exister (C02-13 : --doux-sand n'existait nulle part).
  const posees = new Set([...TOUT.matchAll(/(--[\w-]+)\s*:/g), ...code.matchAll(/['"`](--[\w-]+)['"`]/g)].map((m) => m[1]));
  const absentes = [...TOUT.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]).filter((v) => !posees.has(v) && !v.startsWith('--safe-area-inset-'));
  assert.deepEqual([...new Set(absentes)], [], 'variables utilisées mais jamais définies');
  // Et une variable définie doit servir (C01-27).
  const servies = new Set([...TOUT.matchAll(/var\(\s*(--[\w-]+)/g), ...code.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
  const inutiles = [...new Set([...TOUT.matchAll(/(?:^|[{;\s])(--[\w-]+)\s*:/g)].map((m) => m[1]))].filter((v) => !servies.has(v) && !code.includes(v));
  assert.deepEqual(inutiles, [], 'variables définies mais jamais utilisées');
  ok('Variables : aucune n’est utilisée sans exister, aucune n’est définie pour rien (C02-13, C01-27)');
}
{
  // Chaque classe ou numéro des feuilles existe dans le code (C01-25, C02-22). Les noms construits par morceaux
  // (« tile-${thème} ») sont reconnus par leur début.
  const mots = new Set(code.match(/[A-Za-z_][\w-]*/g));
  const debuts = [...new Set([...code.matchAll(/([A-Za-z_][\w-]*-)\$\{/g)].map((m) => m[1]))];
  const noms = new Set();
  for (const r of REGLES) for (const s of r.selecteurs) if (!s.startsWith('@')) for (const m of s.replace(/"[^"]*"|'[^']*'/g, '').matchAll(/[.#](-?[A-Za-z_][\w-]*)/g)) noms.add(m[1]);
  const morts = [...noms].filter((n) => !mots.has(n) && !debuts.some((d) => n.startsWith(d)));
  assert.deepEqual(morts, [], 'noms écrits dans les feuilles et absents de l’application');
  // Ceux-ci existent encore comme mots du code, mais plus comme classes posées sur un écran.
  for (const nom of ['.home-lang', '.talk-quick', '.cab-hero', '.ortho-tile', '.morph-tense-btn', '.mini-lock', '.error', '.warning', '.fatal', '.core', '.study']) {
    assert.equal(avecSelecteur(new RegExp(`\\${nom}(?![\\w-])`)).length, 0, `${nom} n’est posé par aucun écran`);
  }
  ok(`Les ${noms.size} noms des feuilles existent dans l’application (C01-25, C01-26, C02-22)`);
}
{
  // Encoche et barre du bas : la coque Android 15 pose --safe-area-inset-* (A22-31).
  const nues = [...TOUT.matchAll(/env\(\s*safe-area-inset-(\w+)/g)].filter((m) => !new RegExp(`var\\(--safe-area-inset-${m[1]},\\s*$`).test(TOUT.slice(0, m.index)));
  assert.equal(nues.length, 0, 'env(safe-area-inset-…) toujours derrière la variable de la coque');
  for (const s of ['.calm-overlay', '.kid-overlay', '.picto-overlay']) assert.match(decl(s).padding, /safe-area-inset-top.*safe-area-inset-bottom/, `${s} évite l’encoche (C02-28)`);
  for (const s of ['.carnet-overlay', '.about-me-overlay', '.calm-overlay.calm-focus']) assert.match(decl(s)['padding-block'], /safe-area-inset-top.*safe-area-inset-bottom/, `${s} évite l’encoche`);
  for (const s of ['.session-end-card', '.ed-undo']) assert.match(decl(s).bottom, /safe-area-inset-bottom/, `${s} reste au-dessus de la barre du téléphone (C01-28)`);
  assert.match(decl('.session-announce').top, /safe-area-inset-top/);
  assert.match(decl('body').padding, /safe-area-inset-bottom/);
  assert.doesNotMatch(REGLES.filter((r) => r.selecteurs.some((s) => /(^|\s)(\.spaces|#spaces)$/.test(s))).map((r) => r.corps).join(' '), /safe-area/, 'la barre du bas n’ajoute pas la marge une deuxième fois (C02-19)');
  // Vieux téléphones : une valeur en dvh a toujours sa sœur en vh juste avant (C02-25, C01-23).
  for (const r of REGLES) r.declarations.forEach((d, i) => {
    if (!/\ddvh/.test(d.valeur)) return;
    const avant = r.declarations.slice(0, i).find((x) => x.nom === d.nom);
    assert.ok(avant && /\dvh/.test(avant.valeur), `${r.feuille} ${r.selecteurs[0]} : ${d.nom} en dvh sans secours en vh`);
  });
  for (const s of ['dialog', '.wizard-dialog', '.kid-modal', '.album-dialog', '.qr-dialog']) assert.match(decl(s)['max-height'], /dvh/, `${s} tient sous la barre de Safari (C01-23)`);
  assert.equal(REGLES.filter((r) => r.declarations.some((d) => d.nom === 'translate')).length, 0, '« translate » seul est ignoré par iOS avant 14.1');
  // color-mix seulement là où le téléphone le connaît (C01-24).
  for (const r of REGLES) if (r.declarations.some((d) => d.valeur.includes('color-mix') && d.nom.startsWith('background') && d.valeur.includes('var('))) assert.match(r.contexte, /@supports \(color: color-mix/, `${r.selecteurs[0]} : color-mix sans secours`);
  ok('Encoche, barre du bas et vieux téléphones : chaque valeur a son secours (A22-31, C02-19, C02-25, C02-28, C01-23, C01-24, C01-28)');
}

// ---------- 3. Couleurs : chaque thème, téléphone en clair et en sombre ----------
const lum = (hex) => {
  const h = hex.replace('#', ''); const n = h.length === 3 ? [...h].map((c) => c + c) : h.match(/../g);
  const [r, g, b] = n.slice(0, 3).map((x) => { const v = parseInt(x, 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
function variables(theme, sombre) {
  const vars = {};
  const posees = [];
  REGLES.forEach((r, ordre) => {
    if (r.contexte && !(sombre && r.contexte === SOMBRE)) return;
    for (const s of r.selecteurs) {
      const poids = s === ':root' ? 1 : s === `:root[data-theme="${theme}"]` || s === ':root[data-theme]' || (/^:root:not\(\[data-theme="(\w+)"\]\)$/.test(s) && !s.includes(`"${theme}"`)) ? 2 : 0;
      if (poids) posees.push({ poids, ordre, r });
    }
  });
  posees.sort((a, b) => a.poids - b.poids || a.ordre - b.ordre).forEach(({ r }) => r.declarations.forEach((d) => { if (d.nom.startsWith('--')) vars[d.nom] = d.valeur; }));
  const resoudre = (v, n = 0) => { const m = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(v || ''); return m && n < 9 ? resoudre(vars[m[1]] ?? m[2], n + 1) : v; };
  return (nom) => resoudre(vars[nom]);
}
{
  const PAIRES = [['--text', '--bg'], ['--text', '--surface'], ['--text', '--surface-mid'], ['--text', '--soft'], ['--text', '--brand-soft'], ['--muted', '--surface'], ['--muted', '--bg'],
    ['--text-on-brand', '--brand'], ['--success-ink', '--success-fill'], ['--amber-ink', '--amber-fill'], ['--peach-ink', '--peach-fill'],
    ['--text', '--accent-soft'], ['--text', '--pastel-verb'], ['--text', '--pastel-social'], ['--text', '--pastel-noun'], ['--text', '--pastel-place'], ['--text', '--plum-fill']];
  let mesures = 0;
  for (const theme of ['doux', 'simple', 'scolaire', 'contraste']) for (const sombre of [false, true]) {
    const v = variables(theme, sombre);
    for (const [encre, fond] of PAIRES) {
      const [a, b] = [v(encre), v(fond)];
      assert.match(a || '', /^#[0-9A-Fa-f]{3,6}$/, `${theme} ${sombre ? 'sombre' : 'clair'} : ${encre} = ${a}`);
      assert.match(b || '', /^#[0-9A-Fa-f]{3,6}$/, `${theme} ${sombre ? 'sombre' : 'clair'} : ${fond} = ${b}`);
      const c = contraste(a, b); mesures += 1;
      assert.ok(c >= 4.5, `${theme} ${sombre ? 'sombre' : 'clair'} : ${encre} ${a} sur ${fond} ${b} = ${c.toFixed(2)}`);
    }
  }
  ok(`${mesures} couples encre et fond lisibles (4,5 au moins) dans les 4 thèmes, en clair et en sombre (C01-06, C01-07, C02-09)`);
}
{
  // Ces éléments suivent le thème : l'encre ET le fond viennent des variables.
  for (const [s, prop, variable] of [
    ['.pause-banner', 'background', '--bg'], ['.goal-filter.on', 'color', '--text-on-brand'], ['.syllable-word', 'color', '--text'], ['.atelier-name', 'color', '--text'],
    ['.atelier-message', 'color', '--text'], ['.atelier-adult', 'background', '--surface-mid'], ['.n4-consigne-fr', 'color', '--text'], ['.n4-consigne-dr', 'color', '--text'],
    ['.wizard-dialog', 'background', '--surface'], ['.kid-modal', 'background', '--surface'], ['.album-dialog', 'background', '--surface'], ['dialog', 'background', '--surface'],
    ['body #parent-bar .hub-privacy-link a', 'color', '--brand'],
  ]) assert.ok(decl(s)[prop]?.includes(`var(${variable}`), `${s} : ${prop} suit ${variable}`);
  assert.equal(decl('.calm-overlay', SOMBRE).background, 'var(--bg)', 'coin calme en sombre (C02-08)');
  assert.equal(decl(':root[data-theme="contraste"] .calm-overlay').background, '#000');
  assert.match(decl(':root:not([data-theme="contraste"]) .talk > .talk-cats .talk-cat.active', SOMBRE).background, /#EDE7DA/, 'onglet ouvert visible en sombre (C01-13)');
  assert.ok(contraste('#22302A', '#EDE7DA') > 7);
  ok('Pause, coin calme, ateliers, fenêtres et onglets suivent le thème (C02-02, C02-07, C02-08, C02-10, C02-12, C02-27, C01-08, C01-13)');
}

// ---------- 4. États qui doivent se voir ----------
{
  const DOUX = ':root[data-theme="doux"]'; const NB = ':root[data-theme="contraste"]';
  // Doux : bonne réponse, aide, choix posé, bouton allumé.
  assert.match(decl(`${DOUX} .choice.right`).outline, /var\(--brand\)/, 'bonne réponse (C01-02)');
  assert.match(decl(`${DOUX} .choice.hint`).outline, /var\(--amber\)/, 'aide');
  assert.match(decl(`${DOUX} .choice:is(.picked, .choice-demo)`).outline, /var\(--brand\)/);
  const allumes = avecSelecteur(/^:root\[data-theme="doux"\] :is\(\.btn\.ghost\.active/)[0];
  for (const c of ['.tip-pin.active', '.carnet-who-btn.active', '.model-toggle.on', '.explore-toggle.on', '.ask-pill.active']) assert.ok(allumes.selecteurs[0].includes(c), `Doux : ${c} se voit (C02-15, C01-13)`);
  // Noir et blanc : le sélecteur fort (.talk-start .card.starter) n'est plus dans la liste commune, le jaune gagne.
  const commune = avecSelecteur(/^:root\[data-theme="contraste"\] :is\(\.home-hello, /)[0];
  assert.ok(commune.selecteurs[0].includes('.btn') && !/\.talk-start|#/.test(commune.selecteurs[0]), 'liste commune sans sélecteur fort (C01-03, C02-30)');
  for (const r of avecSelecteur(/data-theme="contraste".*\.talk-start \.card\.starter/)) assert.deepEqual(r.selecteurs, [`${NB} .talk-start .card.starter`], 'ce sélecteur fort reste seul dans sa règle');
  const choisi = avecSelecteur(/^:root\[data-theme="contraste"\] :is\(\.space-btn\.active, .*aria-pressed/)[0];
  assert.match(choisi.corps, /background: #FFE600 !important/);
  assert.ok(REGLES.indexOf(choisi) > REGLES.indexOf(commune), 'le bouton choisi est écrit après la liste commune');
  assert.match(decl(`${NB} #spaces .space-btn.active`).background, /#FFE600/);
  assert.equal(avecSelecteur(/data-theme="contraste"/).filter((r) => /--[\w-]*\)/.test(r.corps) === false && /background: #FFF(FFF)? ?!?/.test(r.corps) && !/@media print/.test(r.contexte) && /color: #FFF/.test(r.corps)).length, 0, 'jamais blanc sur blanc (C01-15, C02-14)');
  // Repères des cartes de Parler : plus forts que l'ombre ordinaire (C01-12).
  for (const s of [':root .card.card-just-tapped', ':root .card.modeled', '.grid .card.hint-glow', '.grid .card.hint-first', '.search-flash']) assert.match(decl(s)['box-shadow'], /!important/, `${s} se voit`);
  // R.2 : les objets enlevés (C01-01).
  assert.ok(Number(decl('.count-gone').opacity) < 0.6);
  assert.match(decl('.count-crossed::after').content, /✕/);
  assert.match(code, /count-gone/); assert.match(code, /count-crossed/);
  // Bravo sobre et aucune fête (C01-16).
  assert.ok(Number(decl('.auto-next-soft .auto-next-burst').opacity) > 0.4 && Number(decl('.auto-next-none .auto-next-burst').opacity) === 0);
  // Fille / Garçon (C01-09), journée (C02-29), thèmes et autocollants (C02-11), « Garder ce plan » (C02-20).
  assert.match(decl('.pill-btn:is(.on, .active)').background, /--success-fill/);
  assert.equal(decl('.screen-day .sched-row.surprise')['border-style'], 'dashed');
  assert.equal(avecSelecteur(/^\.theme-tile(:nth-child\(\d\))?$/).filter((r) => r.feuille === 'style.css' && !r.contexte && r.declarations.some((d) => /^(background|min-height)/.test(d.nom))).length, 0, 'le choix du thème n’hérite pas des autocollants');
  assert.equal(avecSelecteur(/\[dir="rtl"\].*cab-plan/).filter((r) => /justify-self/.test(r.corps)).length, 0);
  ok('Les états se voient : réponse juste, aide, bouton choisi, carte touchée, objet enlevé, bravo sobre');
}
{
  // « ↩ » après avoir effacé la phrase (C02-01).
  for (const r of avecSelecteur(/\.strip\.empty .*(btn-clear|\.clear)/).filter((x) => /display:\s*none|visibility:\s*hidden/.test(x.corps))) for (const s of r.selecteurs) if (/\.strip\.empty/.test(s)) assert.match(s, /:not\(\.undo\)/, `${s} cache « ↩ »`);
  assert.match(read('modules/strip-controller.js'), /classList\.add\('undo'\)/);
  // Le vert du cadenas reste dans le cadenas (C02-17).
  assert.deepEqual([decl(':root .top #lock.holding').position, decl(':root .top #lock.holding').overflow], ['relative', 'hidden']);
  // Pause : « Reprendre » au-dessus du voile, les autres réglages cachés (C02-03) ; les temps du verbe ne se touchent plus (C01-14).
  const reprendre = decl('body.paused #pause');
  assert.deepEqual([reprendre.position, reprendre.visibility, decl('body.paused #parent-bar').visibility], ['fixed', 'visible', 'hidden']);
  assert.ok(Number(reprendre['z-index']) > Number(decl('.pause-banner')['z-index']), '« Reprendre » passe devant le voile');
  assert.match(decl('body.parent.paused #parent-bar:not(.open) > .hub-grille').display, /block/);
  assert.equal(decl('body.paused :is(#view, #strip, #spaces, #morph-slot)')['pointer-events'], 'none');
  // La vidéo passe devant la phrase, les onglets et les fiches (C01-05, C02-04).
  const haut = REGLES.filter((r) => r.selecteurs.some((s) => /(^|\s)(\.top|\.spaces|#spaces|\.friend-banner|\.talk-cats)$/.test(s))).flatMap((r) => r.declarations.filter((d) => d.nom === 'z-index').map((d) => parseInt(d.valeur, 10)));
  assert.ok(Number(decl('.video-overlay')['z-index']) > Math.max(...haut), 'vidéo au-dessus de l’en-tête');
  // Un objet de scène ne bouge pas quand l'anneau du contacteur arrive (C02-16), l'écran du carnet a un fond (C02-05).
  assert.equal(decl('.scan-focus.scene-target').position, 'absolute');
  assert.ok(decl('.carnet-screen').background && decl('.carnet-screen').color);
  // Une longue phrase en images défile depuis le début (C01-11).
  assert.notEqual(decl('.picto-overlay')['justify-content'], 'center');
  assert.equal(decl('.picto-overlay > :first-child')['margin-top'], 'auto');
  // Une clé ou un lien se sélectionne (C01-17).
  assert.equal(avecSelecteur(/^:is\(\.magic-url, \.key-code/)[0].declarations.find((d) => d.nom === 'user-select').valeur, 'text');
  ok('Boutons atteignables : ↩, Reprendre, cadenas, vidéo, scènes au contacteur, carnet, clés à copier');
}

// ---------- 5. Le temps qui passe, sans secousse ----------
{
  for (const debut of [':root[data-theme="doux"]', ':is(html.motion-reduced, body.calm-screen)']) {
    assert.match(decl(`${debut} .hourglass-fill:not(.no-anim)`).transition, /--hourglass-s.*!important/, `${debut} : sablier`);
    assert.match(decl(`${debut} .bubble-fill`).animation, /bubble-drain.*!important/, `${debut} : barre de bulles`);
    assert.match(decl(`${debut} .auto-next-bar > span`).animation, /auto-next-fill.*!important/, `${debut} : jeu suivant`);
    assert.match(decl(`${debut} .dwell-ring-bar`).transition, /--dwell-ms.*!important/, `${debut} : anneau d’appui`);
  }
  assert.match(decl(':is(html.motion-reduced, body.calm-screen) .calm-bubble').animation, /none/, 'les bulles restent à l’écran (C01-10)');
  assert.doesNotMatch(TOUT, /calmWiggle/, 'aucune secousse après une erreur (C01-20)');
  assert.equal(decl('[dir="rtl"] :is(.hourglass-fill, .bubble-fill, .auto-next-bar > span)')['transform-origin'], 'right center', 'arabe : le temps part de la droite (C01-21)');
  assert.equal(decl('[dir="rtl"] .hold-sheet-fill')['transform-origin'], 'right center', 'C02-21');
  assert.match(decl(':lang(ar)')['letter-spacing'], /^0 !important$/, 'écriture attachée (C01-18)');
  ok('Les repères de temps avancent en Doux et en mouvement réduit, dans le bon sens en arabe (C01-04, C01-10, C01-18, C01-20, C01-21, C02-21)');
}

// ---------- 6. Tailles ----------
{
  // « Texte plus grand » ne rapetisse jamais : aucune taille en em, et chaque taille vaut au moins la taille normale (C02-06).
  const grand = avecSelecteur(/^html\.large-text /);
  assert.ok(grand.length > 8);
  for (const r of grand) for (const d of r.declarations) if (d.nom === 'font-size') assert.doesNotMatch(d.valeur, /\dem\b/, `${r.selecteurs[0]} : taille en em`);
  assert.match(decl('html.large-text #view .grid .card .label')['font-size'], /clamp\(15px, 3\.6vw, 22px\) \* 1\.15/);
  // Au moins 44 px à toucher (C02-31).
  const px = (v) => Number.parseFloat(v);
  for (const s of ['.pro-round', '.pro-btn--sm', '.pro-filter', '.cab-tab', '.cab-filters .pro-chip', '.hub-carnet-open', '.hub-period-open', '.hub-tips-open', 'body #parent-bar .hub-privacy-link a', '.screen.onboarding .onboarding-steprow .onboarding-skip']) {
    const d = decl(s); assert.ok(px(d['min-height'] || d.height) >= 44, `${s} : ${d['min-height'] || d.height}`);
  }
  const petitEcran = REGLES.filter((r) => r.contexte === '@media (max-width: 600px)');
  for (const s of ['.coach-tense', '.coach-sentence', '.lexique-search-open']) assert.ok(petitEcran.filter((r) => r.selecteurs.includes(s)).flatMap((r) => r.declarations).filter((d) => d.nom === 'min-height').every((d) => px(d.valeur) >= 44), `${s} sur téléphone`);
  // « ▶ » de « Je montre » est un texte : il a une taille.
  assert.ok(px(decl('.model-line .strip-btn.play')['font-size']) > 0);
  ok('Texte plus grand vraiment plus grand, boutons d’au moins 44 px (C02-06, C02-31)');
}

// ---------- 7. Textes : plus aucun mot français dans une feuille (C02-18), « Effacer » garde son mot (C02-24) ----------
{
  for (const r of REGLES) for (const d of r.declarations) if (d.nom === 'content') assert.doesNotMatch(d.valeur.replace(/attr\([^)]*\)|counter\([^)]*\)/g, ''), /\p{L}{2,}(?=[^"']*["'])/u, `${r.feuille} ${r.selecteurs[0]} : un mot est écrit dans la feuille (${d.valeur})`);
  assert.equal(decl('.strip.empty .strip-cards::before').content, 'attr(data-invite)');
  const strip = read('modules/strip-controller.js');
  assert.match(strip, /dataset\.invite = texteParler\('invite', state\.lang\)/);
  assert.match(strip, /dataset\.titre = texteParler\('suggestions', state\.lang\)/);
  assert.doesNotMatch(strip, /clearBtn\.textContent = '✕';/, '« Effacer » reprend son dessin et son mot');
  assert.match(strip, /clearBtn\.replaceChildren\(\.\.\.dessin\)/);
  const LANGUES = ['fr', 'en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh', 'ar', 'dr'];
  for (const cle of ['invite', 'suggestions']) for (const l of LANGUES) assert.ok(TEXTES_PARLER[cle][l], `${cle} en ${l}`);
  for (const l of ['ar', 'dr']) for (const cle of ['invite', 'suggestions', 'effacer']) assert.doesNotMatch(texteParler(cle, l), /[A-Za-zÀ-ÿ]/, `${cle} en ${l} : aucun mot français`);
  ok('La barre vide, « Suggestions » et « Effacer » parlent la langue de l’enfant (C02-18, C02-24)');
}

// ---------- 8. Papier ----------
{
  const noir = REGLES.filter((r) => /@media print/.test(r.contexte) && r.selecteurs.some((s) => /\.print-area$/.test(s) && /data-theme/.test(s)));
  assert.ok(noir.some((r) => r.selecteurs[0] === ':root[data-theme="contraste"] .print-area') && noir.some((r) => r.selecteurs[0] === ':root[data-theme] .print-area' && /dark/.test(r.contexte)), 'noir sur blanc quel que soit le thème (C01-19)');
  for (const r of noir) assert.match(r.corps, /--surface: #FFF;[\s\S]*--text: #000;/);
  assert.equal(decl('body.calm-screen::after', '@media print').display, 'none', 'C02-26');
  ok('Une feuille imprimée est toujours noire sur blanc (C01-19, C02-26)');
}

// ---------- 9. 11.15 : la phrase une seule fois, la place aux mots (demande d'Aziz du 27/12/2026) ----------
{
  // Le code et la feuille de style reconnaissent le même téléphone : sinon la barre des temps part d'un côté et sa place de l'autre.
  const strip = read('modules/strip-controller.js');
  const code = strip.match(/const ecranTelephone = [\s\S]*?matchMedia\('([^']+)'\)/)?.[1].split(', ');
  assert.deepEqual(code, ['(max-width: 600px)', '(max-width: 1000px) and (max-height: 500px)']);
  const cote = `@media (min-width: 601px) and ${code[1]}`;
  assert.ok(REGLES.some((r) => r.contexte === cote && r.selecteurs.some((s) => s.includes('.board-scroll'))), `la feuille de style suit le code : ${cote}`);
  // Le cadre « Ta phrase » est parti de l'écran, des styles et des textes : rien ne peut le ramener selon la hauteur du téléphone.
  assert.ok(!REGLES.some((r) => r.selecteurs.some((s) => /\.talk-(phrase|accord)/.test(s))), 'aucun style pour un cadre qui répète la phrase');
  for (const f of ['modules/views.js', 'modules/strip-controller.js']) assert.doesNotMatch(read(f), /talk-phrase|talk-accord/, f);
  ok('Parler : même reconnaissance du téléphone dans le code et dans les styles, aucun cadre qui répète la phrase (11.15)');
}
console.log('test-lot-al-sty : OK');
