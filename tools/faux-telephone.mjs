// faux-telephone.mjs — version légère (11.13) : un petit site publié et un téléphone, en mémoire, pour essayer le vrai sw.js sans navigateur.
// Le site compte chaque demande. Le téléphone garde ses copies (avec une place limitée si on veut), ouvre, ferme, perd le réseau, arrête son
// travail de fond, et passe d'une version à l'autre comme un vrai navigateur. Aucune dépendance.
import { createHash, webcrypto } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { BALISE, fairePaquets } from './paquets.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = 'https://app.test';
const SW = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').replace(/\r\n/g, '\n');
export const huit = (corps) => createHash('sha256').update(corps).digest('hex').slice(0, 8);
export const attendre = (ms = 0) => new Promise((r) => { setTimeout(r, ms); });

// ---------- Le site ----------
// `change(fichiers)` modifie le contenu avant la publication : c'est une nouvelle version. `leger: false` : publiée comme avant la 11.13.
export function petitSite({ version = 'v11-13', change = null, leger = true, dossier = '', sw = SW, modules = 30, sons = 120, images = 40 } = {}) {
  const fichiers = new Map(); const point = version.replaceAll('-', '.').replace('.', '.');
  const poser = (nom, corps) => fichiers.set(nom, Buffer.from(corps));
  const noms = Array.from({ length: modules }, (_, i) => `modules/m${i}.js`);
  poser('index.html', `<meta name="kalimati-version" content="${point}"><p>page</p>${BALISE}`);
  poser('app.js', `app ${point}`); poser('style.css', 'style'); poser('modules/demarrage.js', 'demarrage'); poser('icons/icon-192.png', 'icone');
  for (const nom of noms) poser(nom, `${nom} : ${'x'.repeat(300)}`);
  for (let i = 0; i < images; i += 1) poser(`assets/mulberry/i${i}.svg`, `<svg>${i}${'y'.repeat(200)}</svg>`);
  poser('assets/emoji/e.svg', '<svg>e</svg>');
  for (let i = 0; i < sons; i += 1) poser(`voix/${i < 20 ? 'fr' : 'dr'}/${i % 2 ? 'c' : 'dit'}-s${i}.mp3`, `son ${i} ${'z'.repeat(400)}`);
  poser('voix/dr/ami-nour-1.mp3', 'ami');
  for (let i = 0; i < 9; i += 1) poser(`voix/shi/c-${i}.mp3`, `amazigh ${i}`);
  poser('decouvrir/index.html', '<p>découvrir</p>'); poser('decouvrir/decouvrir.css', 'css découvrir'); poser('contenu/a.json', '{}');
  if (change) change(fichiers, poser);
  const index = { fr: {}, dr: {}, h: {}, hf: {} };
  for (const [nom, corps] of fichiers) { const [, l, id] = /^voix\/(fr|dr)\/((?!ami-).+)\.mp3$/.exec(nom) || []; if (l) { index[l][id] = id; index[l === 'fr' ? 'hf' : 'h'][id] = huit(corps); } }
  poser('voix/index.json', JSON.stringify(index));
  poser('assets/manifest.json', JSON.stringify({ mulberry: [...fichiers.keys()].filter((f) => f.startsWith('assets/mulberry/')).map((f) => f.slice(7)), kalimati: [], emoji: ['emoji/e.svg'] }));
  const code = [...fichiers.keys()].filter((f) => /^(app\.js|style\.css|modules\/|icons\/|assets\/manifest\.json)/.test(f));
  poser('sw.js', sw.replace(/const CACHE_VERSION = '[^']+'/, `const CACHE_VERSION = '${version}'`)
    .replace(/const FILES = \[[\s\S]*?\n\];/, () => `const FILES = [\n  './', './index.html', ${code.map((f) => `'./${f}'`).join(', ')},\n  './voix/dr/ami-nour-1.mp3',\n];`));
  if (leger) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'petit-site-'));
    try {
      for (const [nom, corps] of fichiers) { fs.mkdirSync(path.dirname(path.join(tmp, nom)), { recursive: true }); fs.writeFileSync(path.join(tmp, nom), corps); }
      fairePaquets(tmp);
      const lire = (dans) => { for (const e of fs.readdirSync(path.join(tmp, dans), { withFileTypes: true })) { const nom = `${dans}${e.name}`; if (e.isDirectory()) lire(`${nom}/`); else fichiers.set(nom, fs.readFileSync(path.join(tmp, nom))); } };
      lire('');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  return { version, point, fichiers, dossier, code: ['index.html', ...code], index };
}

// ---------- Le téléphone ----------
// Les attentes de sw.js, raccourcies : presque rien, sauf les limites que le téléphone d'essai ne doit atteindre que si rien ne répond vraiment.
const ATTENTES = { 4000: 400, 8000: 1000, 15000: 1200, 45000: 3000 };
class Quota extends Error { constructor() { super('Quota exceeded'); this.name = 'QuotaExceededError'; } }

export function telephone(depart, { place = Infinity } = {}) {
  const armoires = new Map(); // nom → Map(adresse → { corps, entetes })
  const t = { site: depart, armoires, place, refus: null, muet: false, muette: null, reveil: 0, demandes: [], reseau: true, panne: null, actif: null, attente: null, installations: 0 };
  const connus = new Map([[depart.point, depart]]);
  const poids = () => { let n = 0; for (const a of armoires.values()) for (const { corps } of a.values()) n += corps.length + 40; return n; };
  t.poids = poids;
  const adresseDe = (cle) => { const u = new URL(typeof cle === 'string' ? cle : cle.url, `${SITE}/${t.site.dossier}`); u.hash = ''; return u.href; };
  const rendre = (x) => (x ? new Response(x.corps, { status: 200, headers: x.entetes }) : undefined);
  const trouver = (a, cle, { ignoreSearch = false } = {}) => { const u = adresseDe(cle); if (!ignoreSearch) return a.get(u); for (const [k, v] of a) if (k.split('?')[0] === u.split('?')[0]) return v; return undefined; };
  const armoire = (nom) => {
    if (!armoires.has(nom)) armoires.set(nom, new Map());
    const a = armoires.get(nom);
    const moi = {
      match: async (cle, options) => rendre(trouver(a, cle, options)),
      put: async (cle, reponse) => {
        if (reponse.status === 206) throw new TypeError('206 refusé');
        if (t.refus) throw t.refus(adresseDe(cle));
        const corps = Buffer.from(await reponse.arrayBuffer()); const u = adresseDe(cle);
        if (poids() - (a.get(u)?.corps.length ?? -40) + corps.length > t.place) throw new Quota();
        a.set(u, { corps, entetes: Object.fromEntries(reponse.headers) });
      },
      delete: async (cle) => a.delete(adresseDe(cle)),
      keys: async () => [...a.keys()].map((url) => new Request(url)),
      add: async (cle) => moi.addAll([cle]),
      addAll: async (cles) => { const lus = await Promise.all(cles.map(async (cle) => { const r = await demander(cle); if (!r.ok) throw new TypeError(`absent : ${adresseDe(cle)}`); return [cle, r]; })); for (const [cle, r] of lus) await moi.put(cle, r); },
    };
    return moi;
  };
  // Le réseau : chaque demande est comptée, même refusée par le site.
  async function demander(cle) {
    const u = new URL(adresseDe(cle)); const nom = decodeURIComponent(u.pathname.slice(1 + t.site.dossier.length)); const chemin = nom === '' || nom.endsWith('/') ? `${nom}index.html` : nom;
    if (!t.reseau) throw new TypeError('pas de réseau');
    t.demandes.push(chemin);
    const effet = await t.panne?.(chemin, t.demandes.length);
    if (effet === 'coupe' || !t.reseau) throw new TypeError('réseau coupé');
    if (typeof effet === 'number') return new Response('panne', { status: effet });
    const corps = effet instanceof Buffer ? effet : t.site.fichiers.get(chemin);
    if (!corps) return new Response('absent', { status: 404 });
    if (effet === 'traine') return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(corps.subarray(0, corps.length >> 1))); } })); // il commence, puis plus rien
    if (effet === 'moitie') return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(corps.subarray(0, corps.length >> 1))); c.error(new TypeError('coupé au milieu')); } }));
    return new Response(corps, { headers: { 'Content-Type': effet instanceof Buffer && corps.toString('utf8', 0, 5) === '<html' ? 'text/html' : 'application/x-site', 'X-Du-Site': '1' } }); // une borne wifi rend une page
  }
  t.demander = demander;

  function lancer(source) {
    const ouvrier = { source, ecoute: {}, travaux: new Set(), mort: false, ne: Date.now() };
    const garde = (x) => { const p = Promise.resolve(x).catch(() => {}).finally(() => ouvrier.travaux.delete(p)); ouvrier.travaux.add(p); };
    ouvrier.garde = garde;
    // Un ouvrier arrêté par le téléphone ne touche plus à rien : ses demandes et ses copies restent sans réponse.
    // « muet » : tout le rangement ne répond plus. « muette » : une seule armoire, choisie par son nom, et la recherche dans toutes les armoires.
    // « reveil » : après un redémarrage, les copies ne répondent qu'au bout de ce temps (vieux téléphone, application fermée depuis longtemps).
    const vivant = (fn) => async (...a) => { if (ouvrier.mort || (t.muet && fn !== demander)) return new Promise(() => {}); if (t.reveil && fn !== demander) await attendre(ouvrier.ne + t.reveil - Date.now()); const r = await fn(...a); return ouvrier.mort ? new Promise(() => {}) : r; };
    const proteger = (a) => Object.fromEntries(Object.entries(a).map(([k, fn]) => [k, vivant(fn)]));
    const lieu = new URL(`${SITE}/${t.site.dossier}sw.js`);
    const contexte = {
      URL, Response, Headers, Request: class extends Request { constructor(cle, o) { super(typeof cle === 'string' ? new URL(cle, lieu).href : cle, o); } }, Promise, console, crypto: webcrypto, Uint8Array, TextDecoder, TextEncoder, Map, Set, JSON, Array,
      setTimeout: (fn, ms) => { const m = setTimeout(() => { if (!ouvrier.mort) fn(); }, ATTENTES[ms] ?? Math.min(ms, 30)); m.unref?.(); return m; }, clearTimeout, Date,
      fetch: vivant(demander),
      caches: {
        open: vivant(async (nom) => (t.muette?.test(nom) ? new Promise(() => {}) : proteger(armoire(nom)))), has: vivant(async (nom) => armoires.has(nom)), keys: vivant(async () => [...armoires.keys()]), delete: vivant(async (nom) => armoires.delete(nom)),
        match: vivant(async (cle, options) => { if (t.muette) return new Promise(() => {}); for (const a of armoires.values()) { const x = trouver(a, cle, options); if (x) return rendre(x); } return undefined; }),
      },
      self: {
        location: lieu, navigator: { onLine: true }, skipWaiting() {}, clients: { claim: async () => {} },
        registration: {
          get installing() { return t.enCours ? {} : null; }, get waiting() { return t.attente ? {} : null; },
          get active() { return t.actif && { postMessage: (data) => { const { actif } = t; queueMicrotask(() => { if (!actif.mort) actif.ecoute.message?.({ data, waitUntil: actif.garde }); }); } }; } },
        addEventListener: (type, fn) => { ouvrier.ecoute[type] = fn; },
      },
    };
    ouvrier.lieu = contexte.self;
    vm.runInNewContext(source, contexte, { filename: 'sw.js' });
    ouvrier.evenement = async (type) => { const attendus = []; ouvrier.ecoute[type]?.({ waitUntil: (p) => attendus.push(p) }); await Promise.all(attendus); };
    ouvrier.repondre = async (adresse, { mode = 'cors', range = null, cache = 'default' } = {}) => {
      let reponse = null;
      const entetes = new Headers(); if (range) entetes.set('range', range);
      ouvrier.ecoute.fetch({ request: { url: adresse, method: 'GET', mode, headers: entetes, cache }, respondWith: (p) => { reponse = p; garde(p); }, waitUntil: garde });
      return reponse === null ? demander(adresse) : reponse;
    };
    ouvrier.fini = async () => { while (ouvrier.travaux.size) await Promise.all([...ouvrier.travaux]); };
    return ouvrier;
  }

  // Une demande faite par la page : l'ouvrier répond s'il y en a un, sinon le site.
  t.lire = async (nom, options) => { const u = adresseDe(nom); return t.actif ? t.actif.repondre(u, options) : demander(u); };
  t.texte = async (nom, options) => (await t.lire(nom, options)).text();
  // Le navigateur regarde lui-même si sw.js a changé : une demande par ouverture.
  t.verifier = async () => {
    let source;
    try { source = await (await demander('sw.js')).text(); } catch { return 'pas de réseau'; }
    if (source === (t.attente || t.actif)?.source) return 'à jour';
    const neuf = lancer(source); t.installations += 1; t.enCours = neuf;
    try { await neuf.evenement('install'); } catch (erreur) { t.derniereErreur = erreur; return 'raté'; } finally { t.enCours = null; }
    if (neuf.mort) return 'raté';
    if (t.actif) t.attente = neuf; else { t.actif = neuf; await neuf.evenement('activate'); }
    return 'installé';
  };
  // Ouvrir l'application : la page, tous ses modules, la liste des voix, puis la recherche d'une nouvelle version.
  t.ouvrir = async ({ verifier = true, fond = true } = {}) => {
    const debut = t.demandes.length; const vu = { modules: {} };
    vu.page = await t.texte('', { mode: 'navigate' });
    // La page demande les fichiers de SA version, pas ceux de la version du site.
    const point = /content="(v[\d.]+)"/.exec(vu.page)?.[1] || t.site.point; connus.set(t.site.point, t.site);
    for (const nom of (connus.get(point) || t.site).code.filter((f) => /\.(js|css)$/.test(f))) vu.modules[nom] = await t.texte(nom);
    vu.voix = await t.texte(`voix/index.json?v=${point}`).catch(() => '');
    vu.etat = verifier ? await t.verifier() : null;
    if (fond) await t.fini();
    vu.demandes = t.demandes.slice(debut);
    return vu;
  };
  t.fini = async () => { await t.actif?.fini(); await attendre(1); await t.actif?.fini(); };
  // Fermer ou passer en arrière-plan : la version prête prend la place, puis la page se recharge toute seule (toujours cachée).
  t.fermer = async () => { if (!t.attente) return false; t.actif.mort = true; t.actif = t.attente; t.attente = null; await t.actif.evenement('activate'); return true; };
  // Le téléphone arrête le service worker quand il veut : sa mémoire est perdue, ses copies restent.
  t.arreter = () => { for (const cle of ['actif', 'attente']) if (t[cle]) { const { source } = t[cle]; t[cle].mort = true; t[cle] = lancer(source); } if (t.enCours) t.enCours.mort = true; };
  t.copie = (nom, armoireNommee) => armoires.get(armoireNommee)?.get(adresseDe(nom))?.corps.toString();
  t.adresse = adresseDe;
  return t;
}
