#!/usr/bin/env node
// test-version-legere.mjs — version légère (11.13) : le vrai sw.js, publié avec ses paquets, dans un faux téléphone (tools/faux-telephone.mjs).
// On compte chaque demande au site, et on vérifie ce qui ne doit pas casser : sons identiques, hors ligne, mise à jour, coupures, téléphone plein,
// passage de la 11.12 (ou plus ancienne) à celle-ci, jamais deux versions mélangées, jamais bloqué sur une vieille version.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mainWorkerIgnoresTrial } from './check-pages-root.mjs';
import { ROOT, SITE, attendre, huit, petitSite, telephone } from './faux-telephone.mjs';

let count = 0;
async function check(name, fn) { await fn(); count += 1; console.log(`✅ ${name}`); }
const MEDIAS = 'kalimati-medias';
const sorte = (demandes, motif) => demandes.filter((d) => motif.test(d));
const sonsDe = (site) => ['fr', 'dr'].flatMap((l) => Object.keys(site.index[l]).map((id) => [`voix/${l}/${id}.mp3`, (l === 'fr' ? site.index.hf : site.index.h)[id]]));

// La page et tous ses fichiers viennent d'une seule version, celle qui est attendue.
function memeVersion(vu, site, quoi = '') {
  assert.equal(vu.page, String(site.fichiers.get('index.html')), `${quoi} page`);
  for (const [nom, texte] of Object.entries(vu.modules)) assert.equal(texte, String(site.fichiers.get(nom)), `${quoi} ${nom}`);
  assert.ok(vu.voix === String(site.fichiers.get('voix/index.json')), `${quoi} liste des voix`);
}
// L'armoire des sons et des images : tout ce qui est annoncé, rien d'autre, identique au site.
function armoireComplete(t, site) {
  const attendus = new Map([...sonsDe(site).map(([f, h]) => [`${t.adresse(f)}?h=${h}`, f]), ...[...site.fichiers.keys()].filter((f) => /^assets\/(mulberry|emoji)\//.test(f)).concat('voix/dr/ami-nour-1.mp3').map((f) => [`${t.adresse(f)}?h=${huit(site.fichiers.get(f))}`, f])]);
  const medias = t.armoires.get(MEDIAS);
  for (const [cle, f] of attendus) assert.ok(medias.get(cle)?.corps.equals(site.fichiers.get(f)), `${f} identique dans le téléphone`);
  assert.deepEqual([...medias.keys()].filter((cle) => !attendus.has(cle) && !cle.includes('/paquets/')), [], 'rien en trop');
}
const A = petitSite({ version: 'v11-13' });
const B = petitSite({ version: 'v11-14', change: (f, poser) => { poser('app.js', 'app v11.14'); poser('modules/m3.js', 'm3 refait'); poser('modules/m9.js', 'm9 refait'); poser('modules/neuf.js', 'neuf'); poser('voix/dr/c-s31.mp3', 'son 31 refait'); poser('voix/dr/c-neuf.mp3', 'son neuf'); f.delete('voix/dr/c-s33.mp3'); poser('assets/mulberry/i4.svg', '<svg>4 refait</svg>'); f.delete('assets/mulberry/i5.svg'); } });
// Une famille en 11.12 : le vrai sw.js d'avant, une copie par version, sons et images dedans.
const ancienSw = () => fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'); // sans empreinte, il travaille comme en 11.12
const famille = async (options) => { const vieux = petitSite({ version: 'v11-12', leger: false, sw: ancienSw() }); const t = telephone(vieux, options); await t.ouvrir(); await t.fini(); await attendre(5); return t; };

const versionServie = async (t) => { let reponse = null; const attendus = []; t.actif.ecoute.message({ data: { type: 'VERSION' }, ports: [{ postMessage: (x) => { reponse = x; } }], waitUntil: (p) => attendus.push(p) }); await Promise.all(attendus); return { version: reponse.version }; };

await check('Le service worker sait dire si son installation a commencé : type iPhone, une page rechargée aussitôt peut l’en priver pour toujours', async () => {
  const dire = (ouvrier) => { let reponse = null; ouvrier.ecoute.message({ data: { type: 'VERSION' }, ports: [{ postMessage: (x) => { reponse = x; } }], waitUntil() {} }); return reponse.commencee; };
  const t = telephone(A); const installation = t.verifier(); while (!t.enCours) await attendre(1);
  assert.equal(dire(t.enCours), true); await installation;
  t.arreter(); assert.equal(dire(t.actif), false, 'réveillé, sans installation');
});

await check('Installée après l’ouverture (premier essai raté) : les sons et les images se rangent sans attendre la prochaine ouverture', async () => {
  const t = telephone(A); await t.verifier(); await attendre(1);
  assert.ok(t.actif.travaux.size, 'le téléphone sait que ce travail est en cours : sinon il l’arrête au bout de quelques secondes');
  await t.actif.fini(); armoireComplete(t, A); assert.ok(t.copie('paquets/complet', MEDIAS));
});

await check('Appareil neuf : quelques paquets, pas un fichier à la fois ; tout est gardé, identique', async () => {
  const t = telephone(A);
  assert.equal(await t.verifier(), 'installé');
  assert.deepEqual(t.demandes.map((d) => d.replace(/-[0-9a-f]{16}/, '')), ['sw.js', 'paquets/liste.json', 'paquets/code-1.txt']);
  const vu = await t.ouvrir();
  memeVersion(vu, A);
  assert.deepEqual(vu.demandes.map((d) => d.replace(/-[0-9a-f]{16}/, '')).sort(), ['paquets/images-1.txt', 'paquets/sons-1.bin', 'sw.js']);
  armoireComplete(t, A);
  t.reseau = false;
  memeVersion(await t.ouvrir(), A, 'hors ligne');
  for (const [f, h] of sonsDe(A)) assert.equal(await t.texte(`${f}?h=${h}`), String(A.fichiers.get(f)));
});

await check('Rouvrir : une seule demande, celle du navigateur qui cherche une nouvelle version', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir();
  for (let i = 0; i < 3; i += 1) {
    const vu = await t.ouvrir(); await t.texte('assets/mulberry/i3.svg'); await t.texte('icons/icon-192.png'); await t.texte(`voix/fr/c-s1.mp3?h=${A.index.hf['c-s1']}`);
    assert.deepEqual(vu.demandes, ['sw.js']); memeVersion(vu, A);
  }
  t.arreter();
  assert.deepEqual((await t.ouvrir()).demandes, ['sw.js'], 'même après un arrêt du service worker');
});

await check('Mise à jour : seuls les fichiers changés sont demandés ; jamais deux versions mélangées ; l’ancienne copie s’en va', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir();
  t.site = B;
  const pendant = await t.ouvrir();
  memeVersion(pendant, A, 'première ouverture :');
  assert.deepEqual(pendant.demandes.map((d) => d.replace(/-[0-9a-f]{16}/, '')), ['sw.js', 'paquets/liste.json', 'paquets/code-1.txt', 'assets/mulberry/i4.svg', 'voix/dr/c-neuf.mp3', 'voix/dr/c-s31.mp3'], 'le reste est repris ; les sons et les images nouveaux arrivent avant le changement');
  assert.equal(await t.texte('modules/m3.js'), String(A.fichiers.get('modules/m3.js')), 'la page ouverte garde sa version jusqu’au bout');
  assert.equal(await t.texte('assets/mulberry/i4.svg'), String(A.fichiers.get('assets/mulberry/i4.svg')), 'et son image à elle');
  assert.equal(await t.fermer(), true);
  const apres = await t.ouvrir();
  memeVersion(apres, B, 'deuxième ouverture :');
  assert.deepEqual(apres.demandes, ['sw.js']);
  armoireComplete(t, B);
  assert.deepEqual([...t.armoires.keys()].sort(), ['kalimati-medias', 'kalimati-v11-14']);
  assert.deepEqual((await t.ouvrir()).demandes, ['sw.js']);
});

await check('Une famille en 11.12 passe à la version légère sans rien redemander de ce qu’elle a', async () => {
  const t = await famille();
  assert.deepEqual([...t.armoires.keys()], ['kalimati-v11-12']);
  t.armoires.set('kalimati-amazigh-voices-shi', new Map([['x', { corps: Buffer.from('voix de maman'), entetes: {} }]]));
  t.site = petitSite({ version: 'v11-13', change: (f, poser) => { poser('modules/m3.js', 'm3 refait'); poser('voix/dr/c-s31.mp3', 'son 31 refait'); poser('assets/mulberry/i4.svg', '<svg>4 refait</svg>'); } });
  const avant = t.demandes.length;
  await t.ouvrir(); await t.fermer();
  const vu = await t.ouvrir();
  memeVersion(vu, t.site);
  const demandes = t.demandes.slice(avant);
  assert.deepEqual(sorte(demandes, /^(voix\/(fr|dr)|assets\/mulberry)\//).sort(), ['assets/mulberry/i4.svg', 'voix/dr/c-s31.mp3'], 'un son et une image refaits, rien d’autre');
  assert.deepEqual(sorte(demandes, /^paquets\/(sons|images)-/), []);
  armoireComplete(t, t.site);
  assert.deepEqual([...t.armoires.keys()].sort(), ['kalimati-amazigh-voices-shi', 'kalimati-medias', 'kalimati-v11-13']);
  t.reseau = false; memeVersion(await t.ouvrir(), t.site, 'hors ligne');
});

await check('Une famille en 11.05 : ses sons français sans empreinte sont repris si c’est le même son, jamais sinon', async () => {
  const t = telephone(A);
  const [bon, autre] = ['c-s1', 'c-s3'];
  t.armoires.set('kalimati-v11-05', new Map([[t.adresse('index.html'), 'vieille page'], [t.adresse('modules/m1.js'), String(A.fichiers.get('modules/m1.js'))], [t.adresse(`voix/fr/${bon}.mp3`), String(A.fichiers.get(`voix/fr/${bon}.mp3`))], [t.adresse(`voix/fr/${autre}.mp3`), 'ancien son']].map(([cle, corps]) => [cle, { corps: Buffer.from(corps), entetes: {} }])));
  await t.verifier();
  t.reseau = false;
  assert.equal(await t.texte(`voix/fr/${bon}.mp3?h=${A.index.hf[bon]}`), String(A.fichiers.get(`voix/fr/${bon}.mp3`)), 'lu avant même d’être rangé');
  assert.equal((await t.lire(`voix/fr/${autre}.mp3?h=${A.index.hf[autre]}`)).status, 503, 'un ancien son n’est jamais joué');
  t.reseau = true; await t.ouvrir(); armoireComplete(t, A);
  assert.ok(!t.armoires.has('kalimati-v11-05'));
});

await check('Coupure au milieu de l’installation : l’ancienne version reste entière, et la suite reprend où elle en était', async () => {
  const gros = (version, mot) => petitSite({ version, modules: 60, change: (f, poser) => { for (let i = 0; i < 60; i += 1) poser(`modules/m${i}.js`, `${mot} ${i} ${'k'.repeat(30000)}`); } });
  const vieux = gros('v11-13', 'a'); const neuf = gros('v11-14', 'b');
  const t = telephone(vieux); await t.ouvrir(); await t.ouvrir(); t.site = neuf;
  for (const effet of ['coupe', 'moitie']) {
    t.panne = (chemin) => (/^paquets\/code-2/.test(chemin) ? effet : undefined);
    memeVersion(await t.ouvrir(), vieux, String(effet));
    assert.equal(await t.fermer(), false, 'rien n’est prêt');
  }
  t.panne = null;
  const vu = await t.ouvrir();
  assert.deepEqual(vu.demandes.map((d) => d.replace(/-[0-9a-f]{16}/, '')), ['sw.js', 'paquets/liste.json', 'paquets/code-2.txt'], 'les paquets déjà rangés ne sont pas redemandés');
  await t.fermer(); memeVersion(await t.ouvrir(), neuf);
  // Une petite mise à jour : trois fichiers changés, trois demandes ; tout le reste vient de l'ancienne copie.
  t.site = petitSite({ version: 'v11-15', modules: 60, change: (f, poser) => { for (let i = 0; i < 60; i += 1) poser(`modules/m${i}.js`, `${i ? 'b' : 'c'} ${i} ${'k'.repeat(30000)}`); } });
  assert.deepEqual((await t.ouvrir()).demandes.map((d) => d.replace(/-[0-9a-f]{16}/, '')).sort(), ['app.js', 'index.html', 'modules/m0.js', 'paquets/liste.json', 'sw.js']);
  await t.fermer(); memeVersion(await t.ouvrir(), t.site);
});

await check('Coupure pendant l’arrivée des sons : aucun essai sans fin, et la suite à la prochaine ouverture', async () => {
  const grand = petitSite({ sons: 400, change: (f, poser) => { for (let i = 0; i < 400; i += 1) poser(`voix/${i < 20 ? 'fr' : 'dr'}/${i % 2 ? 'c' : 'dit'}-s${i}.mp3`, `son ${i} ${'z'.repeat(40000)}`); } });
  const paquets = sorte([...grand.fichiers.keys()], /^paquets\/sons-/).length; assert.ok(paquets >= 15);
  const t = telephone(grand); await t.verifier();
  let pris = 0; t.panne = (chemin) => { if (/^paquets\/sons-/.test(chemin)) { pris += 1; if (pris > 3) return 'coupe'; } return undefined; };
  const vu = await t.ouvrir();
  assert.ok(sorte(vu.demandes, /^paquets\/sons-/).length <= 10, 'il s’arrête vite, sans demander les autres');
  t.panne = null;
  const suite = await t.ouvrir();
  assert.equal(sorte(suite.demandes, /^paquets\/sons-/).length, paquets - 3, 'seulement ce qui manque');
  armoireComplete(t, grand);
});

await check('Travail de fond arrêté par le téléphone à n’importe quel moment : rien n’est perdu, rien n’est mélangé', async () => {
  for (const instant of [0, 1, 2, 4, 8, 15, 30]) {
    const t = await famille(); t.site = B;
    const enCours = t.ouvrir({ fond: false }).catch(() => null);
    await attendre(instant); t.arreter();
    await Promise.race([enCours, attendre(300)]);
    await t.ouvrir({ fond: false }); await t.fermer(); await attendre(instant % 7); t.arreter();
    await t.ouvrir(); await t.fermer(); const vu = await t.ouvrir();
    memeVersion(vu, B, `arrêt à ${instant} ms`); armoireComplete(t, B);
    assert.deepEqual([...t.armoires.keys()].sort(), ['kalimati-medias', 'kalimati-v11-14']);
  }
});

await check('Téléphone plein : le code passe d’abord, les sons laissent la place, et rien n’est redemandé en boucle', async () => {
  const t = await famille();
  t.place = t.poids() + 200; // plus rien n'entre
  t.site = petitSite({ version: 'v11-13', change: (f, poser) => { for (let i = 0; i < 12; i += 1) poser(`modules/m${i}.js`, `refait ${i}`); } });
  await t.ouvrir(); assert.equal(await t.fermer(), true, 'la nouvelle version s’installe quand même');
  memeVersion(await t.ouvrir(), t.site);
  t.place = Infinity; t.arreter(); await t.ouvrir(); await t.ouvrir(); // de la place revient : les sons aussi, à la version suivante ou une semaine après
  const autre = petitSite({ version: 'v11-14', change: (f, poser) => { for (let i = 0; i < 90; i += 1) poser(`voix/dr/c-plus${i}.mp3`, `plus ${i} ${'q'.repeat(600)}`); } });
  t.place = t.poids() + autre.code.reduce((n, f) => n + autre.fichiers.get(f).length + 200, 0) + autre.fichiers.get('voix/index.json').length + [...autre.fichiers].find(([f]) => /^paquets\/liste-/.test(f))[1].length; // le code entre, pas tous les sons
  t.site = autre; await t.ouvrir(); assert.equal(await t.fermer(), true); await t.ouvrir(); await t.ouvrir();
  const vu = await t.ouvrir(); memeVersion(vu, autre);
  assert.deepEqual(vu.demandes, ['sw.js'], 'téléphone plein : une seule demande par ouverture (avant : tous les sons manquants, à chaque fois)');
  assert.ok(t.poids() < t.place, 'un peu de place reste pour le dossier de l’enfant');
  const absent = sonsDe(autre).find(([f, h]) => !t.armoires.get(MEDIAS).has(`${t.adresse(f)}?h=${h}`));
  assert.equal(await t.texte(`${absent[0]}?h=${absent[1]}`), String(autre.fichiers.get(absent[0])), 'un son absent se lit encore sur le site');
});

await check('Téléphone tout à fait plein, même sans les sons : l’ancienne version n’est jamais figée, elle relit le site', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir();
  const enorme = petitSite({ version: 'v11-14', change: (f, poser) => { for (let i = 0; i < 30; i += 1) poser(`modules/m${i}.js`, `grand ${i} ${'g'.repeat(9000)}`); poser('voix/dr/c-nouveau.mp3', 'un son de plus'); } });
  t.place = t.poids() + 100; t.site = enorme;
  await t.ouvrir(); assert.equal(await t.fermer(), false);
  const relu = await t.ouvrir(); memeVersion(relu, enorme, 'en ligne, la nouvelle version :');
  assert.equal(relu.voix, String(enorme.fichiers.get('voix/index.json')), 'et sa liste de voix à elle, pas celle de l’ancienne');
  t.arreter(); memeVersion(await t.ouvrir(), enorme, 'après un arrêt :');
  t.reseau = false; memeVersion(await t.ouvrir(), A, 'hors ligne, l’ancienne, entière :'); t.reseau = true;
  t.place = Infinity; await t.ouvrir(); assert.ok(t.attente, 'de la place : elle s’installe');
  t.arreter(); assert.equal(await t.texte('modules/m3.js'), String(enorme.fichiers.get('modules/m3.js')), 'la page venue du site garde ses fichiers à elle, même si l’ancien ouvrier a été arrêté');
  await t.fermer();
  memeVersion(await t.ouvrir(), enorme); assert.deepEqual((await t.ouvrir()).demandes, ['sw.js']); armoireComplete(t, enorme);
  t.site = petitSite({ version: 'v11-15' }); await t.ouvrir(); await t.fermer(); await t.ouvrir();
  assert.deepEqual((await t.ouvrir()).demandes, ['sw.js'], 'et les suivantes s’ouvrent de nouveau depuis la copie');
});

await check('Réseau muet ou très lent : l’application s’ouvre tout de suite, depuis sa copie', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir();
  t.panne = () => new Promise(() => {});
  const vu = await Promise.race([t.ouvrir({ verifier: false, fond: false }), attendre(200)]);
  memeVersion(vu, A); assert.deepEqual(vu.demandes, []);
});

await check('Sons sur iPhone, par morceaux : une seule demande pour un son absent, puis la copie ; le bon morceau à chaque fois', async () => {
  const t = telephone(A); await t.verifier();
  const [f, h] = sonsDe(A)[5]; const corps = A.fichiers.get(f); const avant = t.demandes.length;
  const lire = async (range) => { const r = await t.lire(`${f}?h=${h}`, { range }); return [r.status, r.headers.get('content-range'), Buffer.from(await r.arrayBuffer()), r.headers.get('content-type')]; };
  const [a, b] = await Promise.all([lire('bytes=0-1'), lire('bytes=0-')]);
  assert.deepEqual(a, [206, `bytes 0-1/${corps.length}`, corps.subarray(0, 2), 'audio/mpeg']);
  assert.ok(b[2].equals(corps));
  assert.deepEqual(sorte(t.demandes.slice(avant), /^voix\//), [f], 'deux morceaux en même temps, une demande');
  t.reseau = false;
  assert.ok((await lire('bytes=100-199'))[2].equals(corps.subarray(100, 200)));
  assert.ok((await lire('bytes=-10'))[2].equals(corps.subarray(-10)));
  assert.equal((await lire('bytes=999999-'))[0], 416);
  assert.equal((await t.lire(`${f}?h=${h}`)).status, 200);
});

await check('Un contenu abîmé en route n’est jamais gardé, ni un son d’une autre version', async () => {
  const t = telephone(A); const abime = (chemin) => { const c = Buffer.from(A.fichiers.get(chemin)); c[c.length - 1] ^= 1; return c; };
  t.panne = (chemin) => (/^paquets\/code-/.test(chemin) ? abime(chemin) : undefined);
  assert.equal(await t.verifier(), 'raté'); assert.equal(t.actif, null);
  t.panne = (chemin) => (/^paquets\/liste-/.test(chemin) ? abime(chemin) : undefined);
  assert.equal(await t.verifier(), 'raté');
  t.panne = (chemin) => { if (!/^paquets\/liste-/.test(chemin)) return undefined; const l = JSON.parse(A.fichiers.get(chemin)); delete l.sons['voix/dr/c-s31.mp3']; return Buffer.from(JSON.stringify(l)); };
  assert.equal(await t.verifier(), 'raté', 'une liste où il manque un son est refusée');
  const dernier = JSON.parse([...A.fichiers].find(([f]) => /^paquets\/liste-/.test(f))[1]).paquets.filter((p) => p.t === 'sons').at(-1).f.at(-1); // l'octet changé tombe dans ce son
  t.panne = (chemin) => (/^paquets\/sons-/.test(chemin) || chemin === dernier ? abime(chemin) : undefined);
  assert.equal(await t.verifier(), 'installé');
  await t.ouvrir(); const cle = `${dernier}?h=${A.index.h[/([^/]+)\.mp3$/.exec(dernier)[1]]}`;
  await t.texte(cle); assert.ok(!t.armoires.get(MEDIAS).has(t.adresse(cle)));
  t.panne = null; await t.ouvrir(); armoireComplete(t, A);
});

await check('Le site change pendant l’installation : rien ne s’installe à moitié ; l’essai suivant prend la dernière version', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir();
  t.site = B; t.panne = (chemin) => { if (/^paquets\/liste-/.test(chemin)) { t.site = petitSite({ version: 'v11-15', change: (f, poser) => { for (let i = 0; i < 9; i += 1) poser(`modules/m${i}.js`, `quinze ${i}`); } }); t.panne = null; } };
  await t.ouvrir(); assert.equal(await t.fermer(), false);
  memeVersion(await t.ouvrir(), A); await t.fermer(); memeVersion(await t.ouvrir(), t.site);
  assert.deepEqual([...t.armoires.keys()].sort(), ['kalimati-medias', 'kalimati-v11-15']);
});

await check('Une version plus récente, en train de se ranger, n’est jamais effacée par celle qui travaille', async () => {
  const t = telephone(A); await t.verifier(); t.site = B; await t.verifier();
  assert.ok(t.attente); const rangee = new Map(t.armoires.get('kalimati-v11-14'));
  await t.ouvrir({ verifier: false }); // 11.13 range ses sons et ses images pendant que la 11.14 attend
  assert.deepEqual([...t.armoires.get('kalimati-v11-14').keys()], [...rangee.keys()]);
  await t.fermer(); memeVersion(await t.ouvrir(), B); armoireComplete(t, B);
});

await check('Lien d’essai publié deux fois sous le même numéro : la deuxième version arrive, sans mélange', async () => {
  const un = petitSite({ dossier: 'essai/' }); const deux = petitSite({ dossier: 'essai/', change: (f, poser) => poser('modules/m3.js', 'm3 corrigé') });
  const t = telephone(un); await t.ouvrir(); await t.ouvrir(); t.site = deux;
  memeVersion(await t.ouvrir(), un); assert.equal(await t.texte('modules/m3.js'), String(un.fichiers.get('modules/m3.js')), 'la page ouverte garde la sienne');
  await t.fermer(); memeVersion(await t.ouvrir(), deux); t.arreter(); memeVersion(await t.ouvrir(), deux);
  assert.ok([...t.armoires.keys()].every((nom) => /^kalimati-essai-/.test(nom)), 'le lien d’essai garde ses propres armoires');
  assert.equal([...t.armoires.keys()].length, 2);
});

await check('Voix amazighes : une centaine de sons, un seul paquet ; seules si le paquet n’arrive pas', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir(); const avant = t.demandes.length;
  const noms = Array.from({ length: 9 }, (_, i) => `voix/shi/c-${i}.mp3`);
  assert.deepEqual(await Promise.all(noms.map((nom) => t.texte(nom))), noms.map((nom) => String(A.fichiers.get(nom))));
  assert.match(t.demandes.slice(avant).join(), /^paquets\/amz-shi-1-[0-9a-f]{16}\.bin$/);
  await attendre(60); t.panne = (chemin) => (/^paquets\//.test(chemin) ? 'coupe' : undefined); const ici = t.demandes.length;
  assert.deepEqual(await Promise.all(noms.map((nom) => t.texte(nom))), noms.map((nom) => String(A.fichiers.get(nom))));
  assert.equal(sorte(t.demandes.slice(ici), /^voix\/shi\//).length, 9);
});

await check('Pages Découvrir et fichiers à part : demandés une fois, relus si leur contenu change', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir(); const avant = t.demandes.length;
  for (let i = 0; i < 3; i += 1) { assert.equal(await t.texte('decouvrir/', { mode: 'navigate' }), '<p>découvrir</p>'); await t.texte('decouvrir/decouvrir.css'); }
  assert.deepEqual(t.demandes.slice(avant), ['decouvrir/index.html', 'decouvrir/decouvrir.css']);
  t.site = petitSite({ version: 'v11-14', change: (f, poser) => poser('decouvrir/index.html', '<p>refaite</p>') });
  await t.ouvrir(); await t.fermer(); await t.ouvrir();
  assert.equal(await t.texte('decouvrir/', { mode: 'navigate' }), '<p>refaite</p>');
});

await check('Invitation : l’application s’ouvre, le code d’invitation n’est ni envoyé au site par nous, ni gardé', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir(); const avant = t.demandes.length;
  assert.equal(await t.texte('?invite=KALI-SECRET', { mode: 'navigate' }), String(A.fichiers.get('index.html')));
  assert.equal(t.demandes.length, avant);
  for (const armoire of t.armoires.values()) for (const cle of armoire.keys()) assert.doesNotMatch(cle, /SECRET/);
});

await check('Un fichier de la copie disparaît : l’application s’ouvre quand même, et il est remis', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir();
  t.armoires.get('kalimati-v11-13').delete(t.adresse('modules/m7.js'));
  memeVersion(await t.ouvrir(), A);
  assert.ok(t.copie('modules/m7.js', 'kalimati-v11-13'));
  t.armoires.get('kalimati-v11-13').clear(); memeVersion(await t.ouvrir(), A, 'copie vidée :');
  // La page seule a disparu, et le site est déjà à la version suivante : tout vient du site, rien de l'ancienne copie.
  const u = telephone(A); await u.ouvrir(); await u.ouvrir(); u.site = B;
  for (const nom of ['', 'index.html']) u.armoires.get('kalimati-v11-13').delete(u.adresse(nom));
  memeVersion(await u.ouvrir({ verifier: false }), B, 'page absente :');
  assert.equal(await u.texte('voix/index.json?v=v11.14'), String(B.fichiers.get('voix/index.json')), 'une page plus récente reçoit sa liste de voix');
});

await check('Copie à refaire sur un téléphone plein : les sons retirés reviennent une semaine après, s’il y a de la place', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir();
  t.place = t.poids() - 1000; t.armoires.get('kalimati-v11-13').delete(t.adresse('modules/m7.js')); t.armoires.get('kalimati-v11-13').delete(t.adresse('modules/m8.js'));
  await t.ouvrir(); assert.ok(t.copie('modules/m7.js', 'kalimati-v11-13'));
  const plein = t.armoires.get(MEDIAS).get(t.adresse('paquets/plein')); // noté plein : nouvel essai une semaine après, pas à chaque ouverture
  t.place = Infinity; await t.ouvrir(); assert.deepEqual((await t.ouvrir()).demandes, ['sw.js']);
  plein.corps = Buffer.from(plein.corps.toString().replace(/\d+$/, (n) => String(Number(n) - 8 * 86400000)));
  await t.ouvrir(); await t.ouvrir(); armoireComplete(t, A);
});

await check('Retour en arrière : une version d’avant (sans paquets) republiée reprend les sons gardés', async () => {
  const t = telephone(A); await t.ouvrir(); await t.ouvrir();
  t.site = petitSite({ version: 'v11-14', leger: false, sw: ancienSw() }); const avant = t.demandes.length;
  await t.ouvrir(); await t.fermer(); memeVersion(await t.ouvrir(), t.site);
  assert.deepEqual(sorte(t.demandes.slice(avant), /^voix\/(fr|dr)\/(?!ami)/), []);
});

await check('Au hasard, deux cents ouvertures : réseau coupé, arrêts, téléphone plein, nouvelles versions ; toujours une seule version, toujours les bons sons', async () => {
  let graine = 20261225; const hasard = (n) => { graine = (graine * 1103515245 + 12345) % 2147483648; return Math.floor((graine / 2147483648) * n); };
  const versions = Array.from({ length: 6 }, (_, v) => petitSite({ version: `v12-0${v + 1}`, modules: 12, sons: 40, images: 12, change: (f, poser) => { for (let i = 0; i < 12; i += 1) if ((i + v) % 3 === 0) poser(`modules/m${i}.js`, `v${v} ${i}`); poser(`voix/dr/c-s${21 + v * 2}.mp3`, `refait en ${v}`); poser(`assets/mulberry/i${v}.svg`, `<svg>v${v}</svg>`); } }));
  let ouvertures = 0;
  for (let tour = 0; tour < 12; tour += 1) {
    const t = tour % 2 ? await famille() : telephone(versions[0]); if (!(tour % 2)) { await t.ouvrir(); await t.ouvrir(); }
    let v = 0; t.site = versions[0];
    for (let pas = 0; pas < 17; pas += 1) {
      if (hasard(4) === 0 && v < 5) { v += 1; t.site = versions[v]; }
      t.reseau = hasard(5) !== 0; t.place = hasard(6) === 0 ? t.poids() + 50 : Infinity;
      const coupe = hasard(3) === 0 ? 1 + hasard(12) : 0; const base = t.demandes.length;
      t.panne = coupe ? (chemin, n) => (n - base >= coupe ? ['coupe', 'moitie', 503][n % 3] : undefined) : null;
      const vu = await t.ouvrir().catch(() => null); ouvertures += 1;
      if (vu && !/^(panne|)$/.test(vu.page)) {
        const point = /content="(v[\d.]+)"/.exec(vu.page)[1]; const site = [...versions, { point: 'v11.12' }].find((s) => s.point === point);
        if (site.fichiers) for (const [nom, texte] of Object.entries(vu.modules)) if (texte && texte !== 'panne') assert.equal(texte, String(site.fichiers.get(nom)), `tour ${tour}, pas ${pas} : ${nom} dans une page ${point}`);
        if (site.fichiers) for (const [f, h] of sonsDe(site).slice(0, 8)) { const son = await t.lire(`${f}?h=${h}`).catch(() => null); if (son?.status === 200 && t.site === site) assert.equal(huit(Buffer.from(await son.arrayBuffer())), h, `${f} : le bon son`); }
      }
      if (hasard(3) === 0) t.arreter();
      if (hasard(2) === 0) await t.fermer();
    }
    t.reseau = true; t.panne = null; t.place = Infinity;
    for (let i = 0; i < 3; i += 1) { await t.ouvrir(); await t.fermer(); }
    memeVersion(await t.ouvrir(), t.site, `tour ${tour}, à la fin :`); armoireComplete(t, t.site);
    assert.deepEqual((await t.ouvrir()).demandes, ['sw.js']);
  }
  assert.ok(ouvertures >= 200, `${ouvertures} ouvertures`);
});

// ---------- Les défauts trouvés par la deuxième relecture ----------
const ouvertures = async (t, n) => { let vu; for (let i = 0; i < n; i += 1) { vu = await t.ouvrir(); await t.fermer(); } return vu; };
const nbSons = (t) => [...t.armoires.values()].flatMap((a) => [...a.keys()]).filter((cle) => /voix\/(fr|dr)\/.*mp3/.test(cle)).length;

await check('Téléphone plein d’autre chose, plus rien ne s’écrit : les sons restent, et l’appareil relit le site au lieu de rester sur sa vieille version', async () => {
  const lourds = (f, poser) => { for (let i = 0; i < 120; i += 1) poser(`voix/${i < 20 ? 'fr' : 'dr'}/${i % 2 ? 'c' : 'dit'}-s${i}.mp3`, `son ${i} ${'z'.repeat(9000)}`); }; // un son pèse bien plus que la liste, comme en vrai
  const A2 = petitSite({ version: 'v11-13', change: lourds }); const B2 = petitSite({ version: 'v11-14', change: (f, poser) => { lourds(f, poser); poser('modules/m3.js', 'm3 refait'); } });
  const t = telephone(A2); await ouvertures(t, 2); const avant = nbSons(t);
  t.refus = () => new TypeError('Failed writing data to the file system'); // le message d'un disque plein, qui ne dit pas « quota »
  t.site = B2; await ouvertures(t, 1);
  for (let i = 0; i < 5; i += 1) { memeVersion(await t.ouvrir(), B2, `ouverture ${i} :`); assert.equal(await t.fermer(), false); t.arreter(); }
  assert.ok(nbSons(t) >= avant - 10, `sons gardés : ${nbSons(t)} sur ${avant}`);
  t.reseau = false; memeVersion(await t.ouvrir(), A2, 'hors ligne, l’ancienne, entière :'); t.reseau = true;
  t.refus = null; await ouvertures(t, 2); assert.deepEqual((await t.ouvrir()).demandes, ['sw.js']); armoireComplete(t, B2);
});

await check('Trois installations ratées de suite, quelle que soit la cause : l’appareil relit le site, puis revient à une demande', async () => {
  const t = telephone(A); await ouvertures(t, 2); t.site = B;
  t.panne = (chemin) => (/^paquets\//.test(chemin) ? 403 : undefined); // un filtre du réseau refuse les paquets
  for (let i = 0; i < 3; i += 1) memeVersion(await t.ouvrir(), A, `essai ${i} :`);
  t.arreter(); memeVersion(await t.ouvrir(), B, 'ensuite, la nouvelle version, par le site :');
  t.armoires.get('kalimati-v11-13').delete(t.adresse('modules/m7.js')); t.arreter(); // sa vieille copie se répare, sans reprendre la main
  for (let i = 0; i < 3; i += 1) { memeVersion(await t.ouvrir({ verifier: false }), B, 'copie réparée :'); t.arreter(); }
  assert.ok(t.copie('modules/m7.js', 'kalimati-v11-13'));
  t.panne = null; await ouvertures(t, 2); const vu = await t.ouvrir(); memeVersion(vu, B); assert.deepEqual(vu.demandes, ['sw.js']);
});

await check('Une version retirée par nous, après une installation impossible : l’appareil revient à sa copie, sans relire tout le site', async () => {
  const t = telephone(A); await ouvertures(t, 2);
  t.site = B; t.refus = () => new TypeError('disque plein'); await ouvertures(t, 2); t.refus = null; t.site = A; t.arreter();
  await ouvertures(t, 2); const vu = await t.ouvrir(); memeVersion(vu, A); assert.deepEqual(vu.demandes, ['sw.js']);
});

await check('Changement demandé à l’ouverture : seulement si aucune autre fenêtre n’est ouverte', async () => {
  for (const [pages, attendu] of [[1, 1], [2, 0]]) {
    const t = telephone(A); await t.verifier(); let pris = 0; const attendus = []; t.actif.lieu.skipWaiting = () => { pris += 1; }; t.actif.lieu.clients.matchAll = async () => Array.from({ length: pages });
    t.actif.ecoute.message({ data: { type: 'SKIP_WAITING', seul: true }, waitUntil: (p) => attendus.push(p) }); await Promise.all(attendus); assert.equal(pris, attendu, `${pages} fenêtre(s)`);
    t.actif.ecoute.message({ data: { type: 'SKIP_WAITING' }, waitUntil: () => {} }); assert.equal(pris, attendu + 1, 'en arrière-plan : toujours');
  }
});

await check('« Quelle page as-tu donnée ? » : la version de la dernière page, de la copie ou du site ; la sienne, s’il n’en a pas encore donné', async () => {
  const t = telephone(A); await ouvertures(t, 2); assert.deepEqual(await versionServie(t), { version: 'v11.13' });
  t.site = B; await t.verifier(); assert.equal(await t.fermer(), true); assert.deepEqual(await versionServie(t), { version: 'v11.14' }, 'vient de prendre la place : la page déjà ouverte est d’avant');
  const u = telephone(A); await ouvertures(u, 2); u.site = B; u.refus = () => new TypeError('disque plein'); await ouvertures(u, 2); assert.deepEqual(await versionServie(u), { version: 'v11.14' }, 'la page vient du site : pas de rechargement sans fin');
  // Dernier recours, sans internet : la page d'une version plus ancienne. Il le dit aussi.
  const v = telephone(A); await v.verifier(); v.armoires.get('kalimati-v11-13').clear(); v.armoires.set('kalimati-v11-9', new Map([[v.adresse('index.html'), { corps: Buffer.from('<meta name="kalimati-version" content="v11.9">'), entetes: {} }]]));
  v.arreter(); v.reseau = false; assert.match(await v.texte('', { mode: 'navigate' }), /v11\.9/); assert.deepEqual(await versionServie(v), { version: 'v11.9' });
});

await check('Le navigateur efface la copie du code : elle se refait toute seule, et le hors ligne revient', async () => {
  for (const perdue of ['tout', 'la liste seule']) {
    const t = telephone(A); await ouvertures(t, 2);
    if (perdue === 'tout') t.armoires.delete('kalimati-v11-13'); else { const copie = t.armoires.get('kalimati-v11-13'); for (const cle of [...copie.keys()]) if (/liste-/.test(cle)) copie.delete(cle); }
    t.arreter(); memeVersion(await t.ouvrir(), A, perdue);
    await t.ouvrir(); assert.deepEqual((await t.ouvrir()).demandes, ['sw.js'], perdue);
    t.reseau = false; memeVersion(await t.ouvrir(), A, `${perdue}, hors ligne`);
  }
});

await check('Même numéro publié deux fois, page rouverte avant le changement : la copie qui attend n’est pas effacée', async () => {
  const corrige = petitSite({ version: 'v11-13', change: (f, poser) => poser('modules/m3.js', 'm3 corrigé') });
  const t = telephone(A); await ouvertures(t, 2); t.site = corrige;
  await t.ouvrir(); await t.ouvrir({ verifier: false }); await t.texte('voix/index.json'); await t.fini();
  assert.equal(await t.fermer(), true); await t.ouvrir();
  assert.deepEqual((await t.ouvrir()).demandes, ['sw.js']);
  t.reseau = false; memeVersion(await t.ouvrir(), corrige, 'hors ligne');
});

await check('Une 11.12 qui attendait prend la place pendant l’installation : rien ne se dit fini à tort', async () => {
  const sw = ancienSw(); const t = telephone(petitSite({ version: 'v11-11', leger: false, sw })); await t.ouvrir(); await t.fini();
  t.site = petitSite({ version: 'v11-12', leger: false, sw }); await t.ouvrir(); await t.fini(); await attendre(10); assert.ok(t.attente);
  t.site = A; let lacher; t.panne = (chemin) => (/^(paquets\/code|app\.js)/.test(chemin) ? new Promise((r) => { lacher = r; }) : undefined);
  const douze = t.attente; const enCours = t.verifier(); while (!lacher) await attendre(5);
  t.actif.mort = true; t.actif = douze; t.attente = null; await douze.evenement('activate');
  t.panne = null; lacher(); assert.equal(await enCours, 'raté', 'la copie a été effacée : l’installation ne se dit pas réussie');
  await ouvertures(t, 2); const vu = await t.ouvrir(); memeVersion(vu, A); assert.deepEqual(vu.demandes, ['sw.js']);
  t.reseau = false; memeVersion(await t.ouvrir(), A, 'hors ligne');
});

await check('Mise à jour à la maison, première ouverture sans internet à l’école : les sons et les images nouveaux sont là', async () => {
  const lireTout = async (t) => { for (const f of ['voix/dr/c-s31.mp3', 'voix/dr/c-neuf.mp3']) assert.equal(await t.texte(`${f}?h=${B.index.h[/([^/]+)\.mp3$/.exec(f)[1]]}`), String(B.fichiers.get(f)), f); };
  const t = telephone(A); await ouvertures(t, 2); t.site = B; await t.ouvrir(); t.reseau = false; await t.fermer();
  memeVersion(await t.ouvrir(), B); await lireTout(t); assert.equal(await t.texte('assets/mulberry/i4.svg'), String(B.fichiers.get('assets/mulberry/i4.svg')));
  // Les sons n'ont pas pu venir : la mise à jour n'attend pas, et l'image d'avant reste en attendant la nouvelle.
  const u = telephone(A); await ouvertures(u, 2); u.site = B; u.panne = (chemin) => (/^(voix|assets\/mulberry)\/|^paquets\/(sons|images)/.test(chemin) ? 'coupe' : undefined);
  await u.ouvrir(); u.reseau = false; assert.equal(await u.fermer(), true); memeVersion(await u.ouvrir(), B);
  assert.equal(await u.texte('assets/mulberry/i4.svg'), String(A.fichiers.get('assets/mulberry/i4.svg')));
  assert.equal((await u.lire(`voix/dr/c-s31.mp3?h=${B.index.h['c-s31']}`)).status, 503, 'jamais l’ancien son');
  u.reseau = true; u.panne = null; await u.ouvrir(); armoireComplete(u, B);
});

await check('Le rangement du navigateur ne répond plus : l’application s’ouvre depuis le site', async () => {
  const t = telephone(A); await ouvertures(t, 2); t.muet = true; t.arreter();
  const lire = (nom, options) => Promise.race([t.texte(nom, options), attendre(3000).then(() => 'rien')]);
  assert.equal(await lire('', { mode: 'navigate' }), String(A.fichiers.get('index.html')));
  assert.equal(await lire('modules/m3.js'), String(A.fichiers.get('modules/m3.js')));
  const debut = Date.now(); assert.equal(await lire('modules/m4.js'), String(A.fichiers.get('modules/m4.js'))); assert.ok(Date.now() - debut < 300, 'l’attente n’a lieu qu’une fois');
});

// Vu dans le Safari de l'iPhone simulé d'Apple : la copie a mis plus de 4 secondes à répondre, et les 300 fichiers ont été redemandés au site.
await check('Téléphone lent à se réveiller : la page vient du site, tout le reste de la copie ; ensuite, une seule demande', async () => {
  const t = telephone(A); await ouvertures(t, 2); t.reveil = 1000; t.arreter();
  const vu = await t.ouvrir(); memeVersion(vu, A); assert.deepEqual(vu.demandes, ['index.html', 'sw.js']);
  assert.deepEqual((await t.ouvrir()).demandes, ['sw.js']);
  t.arreter(); t.reseau = false; memeVersion(await t.ouvrir(), A, 'lent et sans internet');
});
await check('Téléphone lent à se réveiller, le site a changé : la page et tout son code viennent du site, jamais un mélange', async () => {
  const t = telephone(A); await ouvertures(t, 2); t.site = B; t.reveil = 550; t.arreter();
  assert.equal(await t.texte('', { mode: 'navigate' }), String(B.fichiers.get('index.html')));
  await attendre(400); // la copie s'est réveillée entre la page et son code : elle est de la version d'avant
  for (const nom of ['app.js', 'modules/m3.js', 'modules/neuf.js']) assert.equal(await t.texte(nom), String(B.fichiers.get(nom)), nom);
  assert.deepEqual(await versionServie(t), { version: 'v11.14' });
  memeVersion(await t.ouvrir({ verifier: false }), A, 'réveillé :');
});
await check('Le rangement répond enfin, après une longue panne : la copie reprend la main, sans attendre la prochaine ouverture', async () => {
  const t = telephone(A); await ouvertures(t, 2); t.reveil = 1800; t.arreter();
  await t.texte('', { mode: 'navigate' }); await t.texte('modules/m3.js'); await attendre(700);
  const vu = await t.ouvrir(); memeVersion(vu, A); assert.deepEqual(vu.demandes, ['sw.js']);
});

await check('Un son absent, et le site en a déjà un autre, ou une borne wifi répond à sa place : silence, jamais un autre son', async () => {
  const t = telephone(A); await t.verifier(); t.site = B;
  assert.equal((await t.lire(`voix/dr/c-s31.mp3?h=${A.index.h['c-s31']}`)).status, 503);
  t.panne = () => Buffer.from('<html>portail wifi</html>');
  assert.equal((await t.lire(`voix/dr/c-s35.mp3?h=${A.index.h['c-s35']}`)).status, 503);
});

await check('Un fichier manque dans la copie et le site a changé : toute la page vient du site, jamais un mélange', async () => {
  const t = telephone(A); await ouvertures(t, 2); t.armoires.get('kalimati-v11-13').delete(t.adresse('modules/m3.js')); t.site = B; t.arreter();
  memeVersion(await t.ouvrir({ verifier: false }), B);
});

await check('Protections de la page, liens d’essai ignorés, et adresse des sons inchangée', async () => {
  const regles = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers.find((r) => r.source === '/(.*)').headers;
  const t = telephone(A); await t.ouvrir();
  const page = await t.lire('', { mode: 'navigate' });
  for (const { key, value } of regles) assert.equal(page.headers.get(key), value, `${key} : même valeur que vercel.json`);
  assert.match(page.headers.get('content-type'), /text\/html; charset=utf-8/);
  assert.equal(await mainWorkerIgnoresTrial(String(A.fichiers.get('sw.js'))), true, 'le vrai sw.js publié ignore toujours /essai/');
  assert.equal((await t.lire('modules/m1.js')).headers.get('content-type'), 'application/javascript; charset=utf-8');
  assert.equal(new URL(t.adresse('app.js')).origin, SITE);
});

console.log(`\n🎉 test-version-legere : OK (${count} contrôles).`);
process.exit(0);
