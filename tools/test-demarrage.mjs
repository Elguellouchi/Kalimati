// test-demarrage.mjs — version légère (11.13) : à la première visite, la page attend ses paquets au lieu de demander 300 fichiers un par un.
// Tout ce qui sort de l'ordinaire (navigateur ancien, échec, silence) ouvre l'application tout de suite, comme avant. Aucun navigateur : une page simulée.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lire = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
let count = 0;
async function check(nom, fn) { await fn(); count += 1; console.log(`✅ ${nom}`); }
const calme = async () => { for (let i = 0; i < 40; i += 1) await Promise.resolve(); };

function page({ groupe = true, controleur = false, sansSw = false, sansCopies = false, native = false, enLigne = true, avant = null, versionCopie = 'v1', refus = false } = {}) {
  const p = { scripts: [], inscriptions: [], recharge: 0, copies: 0, heure: 0, minuteurs: [] };
  const ecouteurs = {};
  const ouvrier = (state) => { const o = { state, suite: null, addEventListener: (type, fn) => { o.suite = fn; }, devient: (nouveau) => { o.state = nouveau; o.suite?.(); } }; return o; };
  p.ouvrier = ouvrier('installing');
  const inscription = avant === 'actif' ? { active: ouvrier('activated'), installing: null } : { active: null, installing: p.ouvrier };
  const sw = {
    controller: controleur ? {} : null, addEventListener: (type, fn) => { ecouteurs[type] = fn; },
    register: async (...a) => { p.inscriptions.push(a); if (refus) throw new Error('refusé'); return inscription; },
  };
  p.prend = async () => { sw.controller = {}; ecouteurs.controllerchange?.(); await calme(); };
  // L'horloge : `passe` fait avancer le temps, minuterie par minuterie.
  p.passe = async (ms) => {
    await calme();
    for (const fin = p.heure + ms; ;) {
      const m = p.minuteurs.filter((x) => x.quand <= fin).sort((a, b) => a.quand - b.quand)[0];
      if (!m) { p.heure = fin; break; }
      p.heure = m.quand; p.minuteurs.splice(p.minuteurs.indexOf(m), 1); m.fn(); await calme();
    }
  };
  const navigateur = { onLine: enLigne }; if (!sansSw) navigateur.serviceWorker = sw;
  const contexte = {
    navigator: navigateur, Date: { now: () => p.heure }, Promise,
    setTimeout: (fn, ms) => { p.minuteurs.push({ fn, quand: p.heure + ms }); },
    location: { reload: () => { p.recharge += 1; } },
    document: { createElement: (nom) => ({ nom }), body: { appendChild: (s) => p.scripts.push(s) }, querySelector: () => ({ content: 'v1' }) },
  };
  if (!sansCopies) contexte.caches = { match: async (adresse) => { p.lu = adresse; return { text: async () => `<meta name="kalimati-version" content="${versionCopie}">` }; }, keys: async () => ['autre', 'kalimati-v9'], open: async (nom) => ({ keys: async () => Array.from({ length: nom === 'autre' ? 0 : p.copies }) }) };
  if (native) contexte.Capacitor = { isNativePlatform: () => true };
  contexte.window = contexte; contexte.self = contexte;
  const source = lire('modules/demarrage.js');
  assert.equal(source.split('const GROUPE = false;').length, 2, 'écrit une seule fois : tools/paquets.mjs le change à la publication');
  vm.runInNewContext(groupe ? source.replace('const GROUPE = false;', 'const GROUPE = true;') : source, contexte);
  p.ouverte = () => { assert.ok(p.scripts.length <= 1, 'app.js une seule fois'); return p.scripts.length === 1 && p.scripts[0].nom === 'script' && p.scripts[0].type === 'module' && p.scripts[0].src === 'app.js'; };
  return p;
}

await check('Site sans paquets, application des stores, visite suivante, hors ligne, vieux navigateur : ouverture immédiate, rien d’inscrit', async () => {
  for (const cas of [{ groupe: false }, { native: true }, { controleur: true }, { enLigne: false }, { sansSw: true }, { sansCopies: true }]) {
    const p = page(cas); assert.ok(p.ouverte(), JSON.stringify(cas)); assert.equal(p.inscriptions.length, 0, JSON.stringify(cas));
  }
});
await check('Première visite : l’application attend ses paquets, puis s’ouvre une seule fois, depuis la copie', async () => {
  const p = page(); await calme();
  assert.equal(JSON.stringify(p.inscriptions), JSON.stringify([['./sw.js', { updateViaCache: 'none', scope: './' }]]), 'même inscription que modules/app-update.js : une seule demande');
  await p.passe(3000); assert.equal(p.ouverte(), false);
  await p.prend(); assert.ok(p.ouverte()); assert.equal(p.recharge, 0);
  await p.prend(); await p.passe(90000); assert.ok(p.ouverte());
});
await check('Installation refusée ou ratée : ouverture tout de suite, comme avant', async () => {
  const refusee = page({ refus: true }); await calme(); assert.ok(refusee.ouverte());
  const ratee = page(); await calme(); await p500(ratee); ratee.ouvrier.devient('installed'); assert.equal(ratee.ouverte(), false);
  ratee.ouvrier.devient('redundant'); await calme(); assert.ok(ratee.ouverte());
});
async function p500(p) { await p.passe(500); }
await check('Rechargement forcé, la copie est déjà là : aucune attente', async () => {
  const p = page({ avant: 'actif' }); await calme(); assert.ok(p.ouverte());
});
await check('Aucun signe en 8 secondes : ouverture ; réseau lent mais qui avance : on attend ; silence de 20 secondes : ouverture', async () => {
  const muet = page(); await muet.passe(7000); assert.equal(muet.ouverte(), false); await muet.passe(2000); assert.ok(muet.ouverte());
  const lent = page(); for (let i = 0; i < 9; i += 1) { lent.copies += 1; await lent.passe(7000); }
  assert.equal(lent.ouverte(), false, '63 secondes, mais les paquets arrivent');
  await lent.passe(15000); assert.ok(lent.ouverte(), 'plus rien n’arrive');
});
await check('Le site change entre la page et ses paquets : la page se relit, jamais deux versions', async () => {
  const p = page({ versionCopie: 'v2' }); await calme(); await p.prend();
  assert.equal(p.recharge, 1); assert.equal(p.scripts.length, 0); assert.equal(p.lu, './');
});
await check('index.html passe par ce fichier, et seulement par lui ; il est dans la copie hors ligne', async () => {
  const html = lire('index.html');
  assert.match(html, /<script src="boot-guard\.js"><\/script>\n {2}<script src="modules\/demarrage\.js"><\/script>\n<\/body>/);
  assert.doesNotMatch(html, /src="app\.js"/);
  assert.match(lire('sw.js'), /'\.\/modules\/demarrage\.js'/);
});

console.log(`\n🎉 test-demarrage : OK (${count} contrôles).`);
