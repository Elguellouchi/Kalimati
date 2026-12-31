// sync-contexte.mjs — Outil des tests de synchro (Lot AL, A04) : charge le vrai code de cloud-sync.js dans un bac à sable, sans navigateur.
// cloud-sync.js est maintenant découpé (sync-chiffre, sync-fusion, donnees-famille, sync-lien, sync-oubli). Les tests lisent toujours son vrai
// texte ; ce fichier lui donne les vraies briques, complète les fausses bases de données, et fabrique de faux téléphones et un faux serveur.
// Aucune dépendance. Aucun réseau.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

for (const name of ['Element', 'DocumentFragment', 'Document']) if (!globalThis[name]) globalThis[name] = class {};
const ROOT = new URL('../', import.meta.url);
export const lire = (rel) => readFileSync(new URL(rel, ROOT), 'utf8');
export const sansImports = (source) => source.replace(/^import .*;.*$/gm, '').replace(/^export /gm, '').replace(/\bimport\(/g, 'importer(');

// blobToDataUrl utilise FileReader, absent de Node.
export const blobToDataUrl = async (blob) => `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class { readAsDataURL(blob) { blobToDataUrl(blob).then((url) => { this.result = url; this.onload?.(); }, () => this.onerror?.()); } };
}

async function briques() {
  const modules = await Promise.all(['data.js', 'modules/donnees-famille.js', 'modules/sync-chiffre.js', 'modules/sync-fusion.js', 'modules/sync-lien.js', 'modules/lexique-core.js', 'modules/followup-schema.js', 'modules/essais-comptes.js', 'modules/error-log.js']
    .map((rel) => import(new URL(rel, ROOT).href)));
  const reste = Object.assign({}, ...modules);
  delete reste.logDiagnostic; // le journal vient du test
  return reste;
}

const MAGASINS = {
  cards: ['getAllCards', 'putCards', 'id'], trials: ['getAllTrials', 'putTrials', 'id'], abc_logs: ['getAllAbcLogs', 'putAbcLogs', 'id'], ortho_logs: ['getAllOrthoLogs', 'putOrthoLogs', 'id'],
  schedule_logs: ['getAllScheduleLogs', 'putScheduleLogs', 'id'], visual_overrides: ['getAllVisualOverrides', 'putVisualOverrides', 'key'],
};
// Les fausses bases des tests ne connaissent pas les écritures sûres du Lot AL : elles sont faites ici avec leurs propres fonctions.
export function completerFauxDb(db) {
  db.updateSetting ||= async (key, change) => { const next = change(await db.getSetting(key)); if (next !== undefined) await db.setSetting(key, next); return next; };
  db.syncWrite ||= async (store, { puts = [], removed = [] }, ok) => {
    if (!puts.length && !removed.length) return 0;
    if (store === 'schedule_config') { let n = 0; for (const fiche of puts) if (ok(await db.getScheduleConfig(fiche.id), fiche)) { await db.putScheduleConfig(fiche); n += 1; } return n; }
    const [tout, ecrire, cle] = MAGASINS[store];
    const avant = new Map((await db[tout]()).map((item) => [item[cle], item]));
    let n = 0;
    for (const item of puts) if (ok(avant.get(item[cle]), item)) { avant.set(item[cle], item); n += 1; }
    for (const id of removed) if (avant.has(id) && ok(avant.get(id), null)) { avant.delete(id); n += 1; }
    await db[ecrire]([...avant.values()]);
    return n;
  };
  return db;
}

// Charge les sources données dans le contexte du test. Ce que le test a déjà posé dans le contexte est gardé.
export async function chargerSynchro(context, ...sources) {
  // Import différé : cloud-cohort.js est déjà chargé dans le même contexte ; les autres modules sont les vrais.
  const importer = async (rel) => (rel === './cloud-cohort.js' ? context : import(new URL(`modules/${rel.slice(2)}`, ROOT).href));
  const donnees = { importer, ...(await briques()), lireAvecDelai: (url, options) => context.fetch(url, options), recevoirLien: () => {} };
  for (const [nom, valeur] of Object.entries(donnees)) if (!(nom in context)) context[nom] = valeur;
  if (context.db) completerFauxDb(context.db);
  if (!vm.isContext(context)) vm.createContext(context);
  vm.runInContext(sansImports(lire('modules/sync-oubli.js')), context);
  for (const source of sources) vm.runInContext(sansImports(source), context);
  return context;
}

// ---------- Faux serveur et faux téléphones ----------
// Mêmes règles que supabase-v10.5-effacement.sql ; `refusClair` : celles de 20261223130000_lot_al_serveur.sql (effacer avec un mauvais jeton est refusé).
const sha = (texte) => createHash('sha256').update(String(texte), 'utf8').digest('hex');
export function fauxServeur() {
  const serveur = { salons: new Map(), cohorte: new Map(), requetes: [], refusClair: false, maintenant: () => Date.now(), avant: async () => null };
  const reponse = (status, data) => ({ ok: status < 400, status, json: async () => structuredClone(data), text: async () => JSON.stringify(data) });
  serveur.fetch = async (url, options = {}) => {
    const nom = String(url).split('/').pop();
    const corps = JSON.parse(options.body || '{}');
    serveur.requetes.push({ url: String(url), nom, corps });
    const panne = await serveur.avant(nom, corps);
    if (panne) return reponse(panne.status, panne.data ?? null);
    const [magasin, cle] = nom.startsWith('kalimati_relay') ? [serveur.salons, corps.p_room_hash] : [serveur.cohorte, corps.p_cohort_id];
    const ligne = magasin.get(cle);
    if (nom === 'kalimati_relay_get') return reponse(200, ligne ? [{ cipher_bundle: ligne.contenu, author_role: ligne.role, updated_at: new Date(ligne.at).toISOString() }] : []);
    if (nom.endsWith('_put')) {
      if (nom === 'kalimati_relay_put' && JSON.stringify(corps.p_bundle).length > 5242880) return reponse(400, { code: 'P0001', message: 'paquet trop gros (5 Mo max)' });
      if (ligne && ligne.jeton !== sha(corps.p_write_token)) return reponse(403, { code: '42501', message: 'jeton refusé' });
      magasin.set(cle, { contenu: structuredClone(corps.p_bundle || corps.p_metrics), role: corps.p_role, at: serveur.maintenant(), jeton: sha(corps.p_write_token) });
      return reponse(200, true);
    }
    if (nom.endsWith('_delete')) { const bon = Boolean(ligne && ligne.jeton === sha(corps.p_write_token)); if (bon) magasin.delete(cle); return ligne && !bon && serveur.refusClair ? reponse(401, { code: '42501', message: 'jeton refusé' }) : reponse(200, bon); }
    return reponse(404, { message: 'inconnu' });
  };
  return serveur;
}

// Une base en mémoire, avec les mêmes fonctions que db.js. Comme la vraie, elle rend des copies : modifier ce qu'on a lu ne change rien.
export function fauxDb() {
  const tables = { cards: new Map(), trials: new Map(), abc_logs: new Map(), ortho_logs: new Map(), schedule_logs: new Map(), schedule_config: new Map(), visual_overrides: new Map() };
  const settings = new Map();
  const lireTout = (table) => async () => structuredClone([...tables[table].values()]);
  const poser = (table, cle = 'id') => async (liste) => { for (const item of [].concat(liste)) tables[table].set(item[cle], structuredClone(item)); };
  const marquer = (nom, id, at = Date.now()) => settings.set('syncDeleted', { ...(settings.get('syncDeleted') || {}), [`${nom}:${id}`]: at });
  return {
    tables, settings,
    getSetting: async (key) => structuredClone(settings.get(key)),
    setSetting: async (key, value) => { settings.set(key, structuredClone(value)); },
    updateSetting: async (key, change) => { const next = change(structuredClone(settings.get(key))); if (next !== undefined) settings.set(key, structuredClone(next)); return next; },
    getAllCards: lireTout('cards'), putCards: poser('cards'), putCard: poser('cards'),
    getAllTrials: lireTout('trials'), putTrials: poser('trials'), getAllAbcLogs: lireTout('abc_logs'), putAbcLogs: poser('abc_logs'),
    getAllOrthoLogs: lireTout('ortho_logs'), putOrthoLogs: poser('ortho_logs'), getAllScheduleLogs: lireTout('schedule_logs'), putScheduleLogs: poser('schedule_logs'),
    getAllVisualOverrides: lireTout('visual_overrides'), putVisualOverrides: poser('visual_overrides', 'key'),
    getScheduleConfig: async (id) => structuredClone(tables.schedule_config.get(id)), putScheduleConfig: poser('schedule_config'),
    supprimer: async (table, nom, id, at) => { tables[table].delete(id); marquer(nom, id, at); },
    syncWrite: async (store, { puts = [], removed = [] }, ok) => {
      const cle = store === 'visual_overrides' ? 'key' : 'id';
      let n = 0;
      for (const item of puts) if (ok(structuredClone(tables[store].get(item[cle])), item)) { tables[store].set(item[cle], structuredClone(item)); n += 1; }
      for (const id of removed) { const garde = tables[store].get(id); if (garde && ok(structuredClone(garde), null)) { tables[store].delete(id); n += 1; } }
      return n;
    },
  };
}

// Un téléphone : sa base, son horloge, et le vrai code de cloud-sync.js + cloud-cohort.js.
export async function fauxTelephone(serveur, { role = 'parents', cle = 'KALI-SYNC-TEST-ABCD-2345', cohorte = false, chiffre = false } = {}) {
  const journal = [];
  const context = {
    db: fauxDb(), journal, equipe: true, decalage: 0,
    logDiagnostic: (type, detail) => { journal.push(detail); },
    isTeamMode: () => context.equipe,
    requireTeamMode: () => { if (!context.equipe) throw new Error('Mode Socle Clinique (hors ligne strict)'); return true; },
    KalimatiStorage: { isTrial: () => false },
    clinic: { intervenant: role }, profile: {}, blobToDataUrl,
    fetch: (url, options) => serveur.fetch(url, options),
    navigator: { onLine: true }, location: { pathname: '/', search: '', hash: '', origin: 'http://127.0.0.1' },
    crypto: globalThis.crypto, TextEncoder, TextDecoder, Uint8Array, Blob, URL, btoa, atob, setTimeout, clearTimeout,
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [context.Date.now()])); } static now() { return Date.now() + context.decalage; } },
    dayKey: () => '2026-12-23', percent: (a, b) => Math.round((a / b) * 100),
    // Le vrai chiffrement (310 000 tours) est essayé une fois ; les autres essais passent le paquet en clair, toujours par du vrai JSON.
    ...(chiffre ? {} : { encryptSyncBundle: async (payload) => ({ clair: JSON.stringify(payload) }), decryptSyncBundle: async (paquet) => JSON.parse(paquet.clair) }),
  };
  context.window = context;
  await chargerSynchro(context, lire('modules/cloud-sync.js'), ...(cohorte ? [lire('modules/cloud-cohort.js')] : []));
  if (cle) await context.saveCloudSyncConfig({ familyKey: cle });
  return context;
}
