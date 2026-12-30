// page-bloquee.spec.mjs — MESURE, branche à part, jamais fusionnée. Une famille ferme Kalimati puis le rouvre juste après l'arrivée d'une nouvelle
// version : la page reste-t-elle bloquée ? CAS = ancienne version - attente avant de rouvrir (ms) - trace ou nu - complet ou rien - numéro de machine.
// Tout se passe sur un petit site local. L'enfant est inventé. Rien n'est jamais demandé au vrai site.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from '@playwright/test';
import { ancienneVersion, ouvrirSite, publier } from './site-compteur.mjs';

const [DEPUIS, ATTENTE, TRACE, INSTALLE] = (process.env.CAS || '12-0-trace-1').split('-');
// « complet » : à chaque tour, la famille installe l'ancienne version (4 400 fichiers) dans ce même navigateur, comme les deux essais qui se sont arrêtés.
const COMPLET = INSTALLE === 'complet';
const FIN = Date.now() + Number(process.env.MINUTES || 2) * 60_000;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bloquee-'));
const attendre = (ms) => new Promise((r) => { setTimeout(r, ms); });
const auPlus = (promesse, ms, sinon = 'pas de réponse') => Promise.race([promesse.catch((e) => `erreur : ${String(e.message || e).split('\n')[0]}`), attendre(ms).then(() => sinon)]);

// Un mouchard au début du service worker publié : il dit au site d'essai ce qu'il reçoit et ce qu'il rend. Le code de Kalimati ne change pas.
const MOUCHARD = (nom) => `(() => { const ne = Date.now(); const dire = (quoi) => { fetch('/_trace?' + encodeURIComponent('${nom} ' + quoi), { cache: 'no-store' }).catch(() => {}); };
dire('réveillé');
for (const type of ['install', 'activate']) self.addEventListener(type, (e) => { dire(type); const w = e.waitUntil.bind(e); e.waitUntil = (p) => w(Promise.resolve(p).then((v) => { dire(type + ' fini'); return v; }, (x) => { dire(type + ' raté ' + x); throw x; })); });
self.addEventListener('message', (e) => dire('message ' + (e.data && e.data.type)));
self.addEventListener('fetch', (e) => { const page = e.request.mode === 'navigate'; const u = new URL(e.request.url).pathname; if (page) dire('page demandée ' + u); const r = e.respondWith.bind(e); let rendu = false;
  setTimeout(() => { if (!rendu) dire('LENT 5 s ' + u); }, 5000);
  e.respondWith = (p) => r(Promise.resolve(p).then((v) => { rendu = true; if (page) dire('page rendue ' + v.status); return v; }, (x) => { rendu = true; dire('ERREUR ' + u + ' ' + x); throw x; })); });
})();
`;
const tracer = (dossier, nom) => { if (TRACE !== 'trace') return dossier; const f = path.join(dossier, 'sw.js'); const t = fs.readFileSync(f, 'utf8'); if (!t.startsWith('(() => { const ne')) fs.writeFileSync(f, MOUCHARD(nom) + t); return dossier; };

// Témoin sans Kalimati : deux pages minuscules et deux service workers de quelques lignes, avec les mêmes étapes.
function mini(numero) {
  const parent = path.join(TMP, `mini-${numero}`); const d = path.join(parent, 'site'); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(parent, 'vercel.json'), '{"headers":[]}');
  fs.writeFileSync(path.join(d, 'index.html'), `<!DOCTYPE html><meta name="kalimati-version" content="v${numero}"><title>mini</title><p class="home">mini ${numero}</p><script src="a.js"></script><script>navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });</script>`);
  fs.writeFileSync(path.join(d, 'a.js'), 'window.a = 1;');
  fs.writeFileSync(path.join(d, 'sw.js'), `const C = 'kalimati-v${numero}';
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(['./', './a.js']))));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => { e.respondWith(${numero === 1 ? 'fetch(e.request).catch(() => caches.match(e.request))' : 'caches.open(C).then((c) => c.match(e.request)).then((r) => r || fetch(e.request))'}); });`);
  return d;
}

const etatDe = (page) => auPlus(page.evaluate(async () => {
  const vite = (p) => Promise.race([p.catch((e) => String(e)), new Promise((r) => { setTimeout(() => r('muet'), 2500); })]);
  const r = await vite(navigator.serviceWorker.getRegistration());
  const lents = performance.getEntriesByType('resource').length;
  return { lu: document.readyState, version: document.querySelector('meta[name="kalimati-version"]')?.content, demarree: document.documentElement.dataset.kalimatiStarted || '', tenue: navigator.serviceWorker.controller?.state || 'non',
    installe: r?.installing?.state, attend: r?.waiting?.state, actif: r?.active?.state, armoires: await vite(caches.keys()), fichiers: lents, corps: document.body?.innerText.slice(0, 60) };
}), 9000);

test('fermer puis rouvrir juste après l’arrivée d’une nouvelle version', async ({ playwright, browserName, contextOptions }) => {
  test.setTimeout(55 * 60_000);
  const petit = DEPUIS === 'mini';
  const ancienne = petit ? mini(1) : publier(`b${DEPUIS}`, { source: ancienneVersion(DEPUIS === '12' ? 'e14fbbb' : 'c0d46db7', path.join(TMP, `v${DEPUIS}`)) });
  const nouvelle = petit ? mini(2) : publier('b18');
  tracer(ancienne, 'ANCIEN'); tracer(nouvelle, 'NOUVEAU');
  const site = await ouvrirSite(ancienne, { port: 41999 });
  const lancer = (memoire) => playwright[browserName].launchPersistentContext(memoire, { ...contextOptions, baseURL: site.url });

  // Une famille installée dans l'ancienne version, avec une carte à elle. Sa mémoire est copiée pour chaque tour.
  const modele = path.join(TMP, 'modele');
  let contexte = await lancer(modele); let page = await contexte.newPage(); await page.goto(site.url);
  const pret = () => page.evaluate(async (depuis) => { const r = await navigator.serviceWorker.getRegistration(); if (!r?.active) return false; if (depuis === 'mini') return true;
    if (depuis === '12') return (await (await caches.open('kalimati-v11-12')).keys()).length > 4400; return Boolean(await (await caches.open('kalimati-medias')).match('./paquets/complet')); }, DEPUIS).catch(() => false);
  for (let i = 0; i < 240 && !(await pret()); i += 1) await attendre(1000);
  const poserCarte = (p) => p.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); const [m] = await db.getAllCards(); await db.putCard({ ...m, id: 'essai-famille', fr: 'Carte de la famille', photo: null, audios: {}, hidden: false }); });
  if (!petit) await poserCarte(page);
  await page.close(); await site.compte({ calme: 2500 }); await contexte.close();
  console.log(`CAS ${process.env.CAS} : famille prête, playwright ${browserName}`);

  let tours = 0; let bloques = 0; let premiers = 0; const durees = [];
  while (Date.now() < FIN) {
    tours += 1;
    const memoire = path.join(TMP, `t${tours}`);
    if (COMPLET) {
      site.dossier = ancienne; contexte = await lancer(memoire); const installer = await contexte.newPage(); await installer.goto(site.url, { timeout: 60_000 }); page = installer;
      for (let i = 0; i < 400 && !(await pret()); i += 1) await attendre(500);
      await poserCarte(installer); await installer.close(); await site.compte({ calme: 2000 }); site.dossier = nouvelle; site.zero();
    } else { fs.cpSync(modele, memoire, { recursive: true }); site.dossier = nouvelle; site.zero(); contexte = await lancer(memoire); }
    const journal = []; const t0 = Date.now(); const note = (quoi) => journal.push(`${Date.now() - t0} ${quoi}`);
    const suivre = (p, nom) => { p.on('framenavigated', (f) => note(`${nom} page arrivée ${f.url().replace(site.url, '')}`)); p.on('domcontentloaded', () => note(`${nom} lue`)); p.on('load', () => note(`${nom} chargée`)); p.on('crash', () => note(`${nom} PLANTÉE`));
      const enCours = new Map(); p.on('request', (r) => enCours.set(r, Date.now())); p.on('requestfinished', (r) => enCours.delete(r)); p.on('requestfailed', (r) => { note(`${nom} ratée ${r.url().replace(site.url, '')} ${r.failure()?.errorText}`); enCours.delete(r); }); return enCours; };
    const ouvrir = async (nom, patience) => { const p = await contexte.newPage(); const enCours = suivre(p, nom); note(`${nom} ouverture`); const debut = Date.now(); const dit = await p.goto(site.url, { timeout: patience }).then(() => '', (e) => String(e.message).split('\n')[0]); return { p, enCours, dit, ms: Date.now() - debut }; };
    const un = await ouvrir('A', 30_000);
    if (un.dit) { premiers += 1; console.log(`TOUR ${tours} : PREMIÈRE OUVERTURE BLOQUÉE ${un.dit}`, JSON.stringify(await etatDe(un.p))); }
    const attend = () => un.p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r?.waiting ? 'attend' : `installe ${r?.installing?.state} actif ${r?.active?.state}`; }).catch((e) => String(e));
    let vu = ''; for (let i = 0; i < 300 && vu !== 'attend'; i += 1) { vu = await auPlus(attend(), 5000); if (vu !== 'attend') await attendre(300); }
    note(`version prête : ${vu}`); await site.compte({ calme: petit ? 300 : 2000 });
    const avant = site.demandes.length; note('A fermeture'); await un.p.close(); note('A fermée'); if (Number(ATTENTE)) await attendre(Number(ATTENTE));
    const deux = await ouvrir('B', 25_000); durees.push(deux.ms);
    if (deux.dit) {
      bloques += 1;
      const dem = () => site.demandes.slice(avant).map(({ chemin, recherche, code, quand }) => `${quand - t0} ${chemin === '_trace' ? `» ${decodeURIComponent(recherche.slice(1))}` : `${chemin} ${code}`}`);
      console.log(`TOUR ${tours} : BLOQUÉE après ${deux.ms} ms : ${deux.dit}`);
      console.log('  adresse :', deux.p.url(), '| en cours :', [...deux.enCours].slice(0, 12).map(([r, q]) => `${r.url().replace(site.url, '')} depuis ${Date.now() - q} ms`).join(' ; '));
      console.log('  état B :', JSON.stringify(await etatDe(deux.p)));
      const trois = await ouvrir('C', 20_000); console.log(`  autre page, même navigateur : ${trois.dit || `ouverte en ${trois.ms} ms`}`, JSON.stringify(await etatDe(trois.p)));
      while (Date.now() - t0 < 30_000 + 110_000 && !journal.some((l) => / B chargée/.test(l))) await attendre(1000);
      console.log('  B, plus tard :', JSON.stringify(await etatDe(deux.p)));
      const relue = await deux.p.reload({ timeout: 20_000 }).then(() => 'chargée', (e) => String(e.message).split('\n')[0]); console.log('  B relue :', relue);
      console.log('  journal :', journal.join(' | ')); const d = dem(); console.log(`  site (${d.length}) :`, [...d.filter((l) => / » /.test(l)), '…', ...d.filter((l) => !/ » /.test(l)).slice(0, 25)].join(' | '));
      await auPlus(contexte.close(), 15_000); contexte = await lancer(memoire); const quatre = await ouvrir('D', 30_000);
      console.log(`  navigateur fermé puis rouvert : ${quatre.dit || `ouverte en ${quatre.ms} ms`}`, JSON.stringify(await etatDe(quatre.p)));
      if (!petit) console.log('  carte de la famille :', await auPlus(quatre.p.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); return (await db.getAllCards()).find((c) => c.id === 'essai-famille')?.fr || 'PERDUE'; }), 15_000));
    } else if (tours <= 2) {
      console.log(`TOUR ${tours} : bon en ${deux.ms} ms`, JSON.stringify(await etatDe(deux.p))); console.log('  journal :', journal.join(' | '));
      console.log('  site :', site.demandes.slice(avant).map(({ chemin, recherche, code, quand }) => `${quand - t0} ${chemin === '_trace' ? `» ${decodeURIComponent(recherche.slice(1))}` : `${chemin} ${code}`}`).slice(0, 60).join(' | '));
    }
    await auPlus(contexte.close(), 15_000); fs.rmSync(memoire, { recursive: true, force: true });
    if (tours % (COMPLET ? 5 : 25) === 0) console.log(`… ${tours} tours, ${bloques} bloqués`);
  }
  const tri = durees.sort((a, b) => a - b);
  console.log(`RÉSULTAT ${process.env.CAS} : ${bloques} bloquées sur ${tours} ; première ouverture bloquée ${premiers} fois ; réouverture au milieu ${tri[tri.length >> 1]} ms, la plus lente ${tri.at(-1)} ms`);
  await site.fermer();
});
