// test-demarrage.mjs — version légère (11.13) : à la première visite, la page attend ses paquets au lieu de demander 300 fichiers un par un.
// Tout ce qui sort de l'ordinaire (navigateur ancien, échec, silence) ouvre l'application tout de suite, comme avant. Aucun navigateur : une page simulée.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { BALISE, BALISE_LEGERE } from './paquets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lire = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
let count = 0;
async function check(nom, fn) { await fn(); count += 1; console.log(`✅ ${nom}`); }
const calme = async () => { for (let i = 0; i < 40; i += 1) await Promise.resolve(); };

function page({ controleur = false, sansSw = false, sansCopies = false, enLigne = true, avant = null, versionCopie = 'v1', refus = false, prete = false, muette = false, lente = 0, arrivee = 'navigate', vieux = false, enCours = '', reponse = { version: 'v1' } } = {}) {
  const p = { scripts: [], inscriptions: [], recharge: 0, copies: 0, medias: 0, messages: [], questions: [], heure: 0, minuteurs: [] };
  const ecouteurs = {};
  const ouvrier = (state) => { const o = { state, suite: null, addEventListener: (type, fn) => { o.suite = fn; }, devient: (nouveau) => { o.state = nouveau; o.suite?.(); } }; return o; };
  p.ouvrier = ouvrier('installing');
  const inscription = avant === 'actif' ? { active: ouvrier('activated'), installing: null } : { active: null, installing: p.ouvrier };
  const sw = {
    controller: controleur ? { postMessage: ({ type }, [port]) => { p.questions.push(type); if (reponse) Promise.resolve().then(() => port.autre.onmessage?.({ data: reponse })); } } : null, addEventListener: (type, fn) => { ecouteurs[type] = fn; },
    getRegistration: () => new Promise((resolve) => { const dire = () => resolve(!controleur ? (enCours ? { active: null, installing: { postMessage: ({ type }, [port]) => { p.questions.push(type); if (enCours !== 'muet') Promise.resolve().then(() => port.autre.onmessage?.({ data: { version: '', commencee: enCours === 'commencee' } })); } } } : undefined) : { active: ouvrier('activated'), waiting: prete ? { postMessage: (message) => p.messages.push(message.type) } : null }); if (lente) contexte.setTimeout(dire, lente); else if (!muette) dire(); }),
    register: async (...a) => { p.inscriptions.push(a); if (refus) throw new Error('refusé'); return inscription; },
  };
  p.prend = async () => { sw.controller = sw.controller || {}; ecouteurs.controllerchange?.(); await calme(); };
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
    MessageChannel: class { constructor() { this.port1 = {}; this.port2 = { autre: this.port1 }; } },
    location: { reload: () => { p.recharge += 1; } }, performance: vieux ? { getEntriesByType: () => [], navigation: { type: arrivee === 'reload' ? 1 : 0 } } : { getEntriesByType: () => [{ type: arrivee }] },
    document: { documentElement: p.racine = { dataset: {} }, createElement: (nom) => ({ nom }), body: { appendChild: (s) => p.scripts.push(s) }, querySelector: () => ({ content: 'v1' }) },
  };
  if (!sansCopies) contexte.caches = { match: async (adresse) => { p.lu = adresse; return { text: async () => `<meta name="kalimati-version" content="${versionCopie}">` }; }, keys: () => (muette ? new Promise(() => {}) : Promise.resolve(['autre', 'kalimati-v9', 'kalimati-medias'])), open: async (nom) => ({ keys: async () => Array.from({ length: { 'kalimati-v9': p.copies, 'kalimati-medias': p.medias }[nom] || 0 }) }) };
  contexte.window = contexte; contexte.self = contexte;
  vm.runInNewContext(lire('modules/demarrage.js'), contexte);
  p.ouverte = () => { assert.ok(p.scripts.length <= 1, 'app.js une seule fois'); return p.scripts.length === 1 && p.scripts[0].nom === 'script' && p.scripts[0].type === 'module' && p.scripts[0].src === 'app.js'; };
  return p;
}

await check('Hors ligne, vieux navigateur : ouverture immédiate, rien d’inscrit', async () => {
  for (const cas of [{ enLigne: false }, { sansSw: true }, { sansCopies: true }]) {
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
await check('Première visite rechargée aussitôt, type iPhone : l’installation ne commencera jamais ; ouverture après une seconde, pas huit', async () => {
  const morte = page({ enCours: 'jamais', arrivee: 'reload' }); await morte.passe(900); assert.equal(morte.ouverte(), false, 'elle allait peut-être commencer');
  await morte.passe(200); assert.deepEqual(morte.questions, ['VERSION']); assert.ok(morte.ouverte());
  for (const enCours of ['commencee', 'muet']) { // elle travaille, ou le téléphone est lent à la réveiller : on attend ses paquets
    const p = page({ enCours, arrivee: 'reload' }); await p.passe(5000); assert.equal(p.ouverte(), false, enCours); await p.prend(); assert.ok(p.ouverte(), enCours);
  }
});
await check('Le site change entre la page et ses paquets : la page se relit, jamais deux versions', async () => {
  const p = page({ versionCopie: 'v2' }); await calme(); await p.prend();
  assert.equal(p.recharge, 1); assert.equal(p.scripts.length, 0); assert.equal(p.lu, './');
});
await check('Visite suivante : ouverture tout de suite ; si une nouvelle version attend, elle prend la place avant l’ouverture, une seule fois', async () => {
  const rien = page({ controleur: true }); await calme(); assert.ok(rien.ouverte()); assert.equal(rien.inscriptions.length, 0); assert.deepEqual(rien.messages, []);
  // Une version qui ne démarre plus ne demande jamais à être remplacée : « Réessayer » doit suffire à recevoir la correction.
  const prete = page({ controleur: true, prete: true }); await calme();
  assert.deepEqual(prete.messages, ['SKIP_WAITING']); assert.equal(prete.ouverte(), false);
  await prete.prend(); assert.equal(prete.recharge, 1); await prete.passe(60000); assert.equal(prete.scripts.length, 0); assert.equal(prete.recharge, 1);
  const sourde = page({ controleur: true, prete: true }); await sourde.passe(5000); assert.ok(sourde.ouverte(), 'elle ne prend pas la place : l’application s’ouvre quand même'); sourde.racine.dataset.kalimatiStarted = '1'; await sourde.prend(); assert.equal(sourde.recharge, 0);
  const bloquee = page({ controleur: true, muette: true }); await bloquee.passe(1500); assert.ok(bloquee.ouverte(), 'le navigateur ne répond pas : l’application s’ouvre');
});
await check('La version change pendant l’ouverture : la page se relit avant que l’application parte, jamais une page d’une version avec le code d’une autre', async () => {
  const change = page({ controleur: true, reponse: { version: 'v2' } }); await calme(); assert.equal(change.recharge, 1); assert.equal(change.scripts.length, 0);
  // Une seule relecture : jamais une page qui se recharge sans fin.
  const relue = page({ controleur: true, reponse: { version: 'v2' }, arrivee: 'reload' }); await calme(); assert.equal(relue.recharge, 0); assert.ok(relue.ouverte());
  const safari14 = page({ controleur: true, reponse: { version: 'v2' }, arrivee: 'reload', vieux: true }); await calme(); assert.equal(safari14.recharge, 0, 'Safari 13 et 14 le disent autrement'); assert.ok(safari14.ouverte());
  const neuf14 = page({ controleur: true, reponse: { version: 'v2' }, vieux: true }); await calme(); assert.equal(neuf14.recharge, 1);
  const ancien = page({ controleur: true, reponse: null }); await calme(); assert.equal(ancien.ouverte(), false); await ancien.passe(600); assert.ok(ancien.ouverte(), 'une 11.12 ne connaît pas la question : une demi-seconde, puis ouverture');
  const juste = page({ controleur: true }); await calme(); assert.ok(juste.ouverte()); await juste.prend(); assert.equal(juste.recharge, 1, 'le changement arrive avant le premier écran');
  const enUsage = page({ controleur: true }); await calme(); enUsage.racine.dataset.kalimatiStarted = '1'; await enUsage.prend(); assert.equal(enUsage.recharge, 0, 'pendant l’usage : jamais de rechargement ici');
});
await check('Rien à l’écran après 8 secondes : la correction arrivée entre-temps prend la place toute seule', async () => {
  const p = page({ controleur: true, prete: true }); await calme(); assert.equal(p.messages.length, 1); await p.passe(3500); assert.ok(p.ouverte());
  await p.passe(5000); assert.equal(p.messages.length, 2); await p.prend(); assert.equal(p.recharge, 1); await p.passe(60000); assert.equal(p.messages.length, 2);
  const marche = page({ controleur: true, prete: true }); await marche.passe(3500); marche.racine.dataset.kalimatiStarted = '1'; await marche.passe(60000); assert.equal(marche.messages.length, 1, 'l’application est ouverte : plus rien ici');
  const lente = page({ controleur: true, prete: true, lente: 1500 }); await lente.passe(1200); assert.ok(lente.ouverte()); await lente.passe(9000); assert.equal(lente.messages.length, 1);
  const seule = page({ controleur: true }); await seule.passe(60000); assert.deepEqual(seule.messages, []);
});
await check('Rangement du navigateur muet, installation finie sans prendre la page, attente sans fin : l’application s’ouvre toujours', async () => {
  const muette = page({ muette: true }); await muette.passe(9000); assert.ok(muette.ouverte());
  const finie = page(); await finie.passe(1000); finie.ouvrier.devient('activated'); await finie.passe(2000); assert.ok(finie.ouverte());
  const sons = page(); await sons.passe(1000); for (let i = 0; i < 5; i += 1) { sons.medias += 100; await sons.passe(2000); } assert.ok(sons.ouverte(), 'les sons qui arrivent ne comptent pas comme un signe');
  const sansFin = page(); for (let i = 0; i < 30; i += 1) { sansFin.copies += 1; await sansFin.passe(5000); } assert.ok(sansFin.ouverte(), 'deux minutes au plus');
});
await check('Ce fichier ne sert que sur le site publié ; dans le dépôt et l’application des stores, app.js part directement, comme en 11.12', async () => {
  const html = lire('index.html');
  assert.equal(html.split(BALISE).length, 2); assert.ok(html.endsWith(`<script src="boot-guard.js"></script>\n  ${BALISE}\n</body>\n</html>\n`)); assert.doesNotMatch(html, /demarrage/);
  assert.match(BALISE_LEGERE, /type="module"/, 'type « module », comme app.js : la page est entièrement lue avant');
  assert.match(lire('sw.js'), /'\.\/modules\/demarrage\.js'/);
});

console.log(`\n🎉 test-demarrage : OK (${count} contrôles).`);
