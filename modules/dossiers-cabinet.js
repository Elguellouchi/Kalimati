// dossiers-cabinet.js — Lot AL (A07-22) : un praticien a UN cabinet, quel que soit l'enfant ouvert sur le téléphone.
// Avant, chaque dossier allait dans la mémoire de l'enfant ouvert : le cabinet paraissait vide chez un autre enfant, et effacer
// un enfant effaçait aussi les dossiers créés pendant qu'il était ouvert.
// Maintenant : les dossiers vivent dans la mémoire du premier enfant (jamais effaçable). Ceux qu'une ancienne version ou une
// restauration a rangés ailleurs y sont ramenés à la lecture : écrits d'abord, retirés de l'ancienne place ensuite.
// Dépendances : child-profiles.js ; donnees-famille.js (fusionnerFiches, chargé seulement s'il y a des dossiers à ramener). Aucun réseau.
// API exportée : creerDossiers({ run, ouvrir, baseOuverte, ecrit }) → { lire, lireUn, ecrire, retirer }.
// État partagé : aucun. Journal erreurs : LOG_TYPES.JS_RUNTIME (chargé à la demande : error-log.js importe db.js, qui importe ce module).
// Tests : tools/test-lot-al-a07.mjs.
import { MAIN_ID, dbNameFor, listChildren } from './child-profiles.js';

const STORE = 'followups';
const ATTENTE_MS = 3000;
const journal = (detail) => import('./error-log.js')
  .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'modules/dossiers-cabinet.js', sev: 'warn' }))
  .catch(() => {});

// Une transaction sur une base déjà ouverte.
function dansBase(base, mode, action) {
  return new Promise((resolve, reject) => {
    const transaction = base.transaction(STORE, mode);
    const request = action(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request ? request.result : undefined);
    transaction.onerror = () => reject(transaction.error || new Error('Lecture impossible.'));
    transaction.onabort = () => reject(transaction.error || new Error('Écriture interrompue.'));
  });
}

// Ouvre la base d'un autre enfant sans jamais la créer ni la changer. null = elle n'existe pas, ou elle n'a pas de dossiers.
function ouvrirExistante(nom) {
  return new Promise((resolve, reject) => {
    let clos = false;
    const finir = (suite, valeur) => { if (clos) return; clos = true; clearTimeout(minuterie); suite(valeur); };
    const minuterie = setTimeout(() => finir(reject, new Error('open-timeout')), ATTENTE_MS);
    const request = indexedDB.open(nom);
    request.onupgradeneeded = () => { request.transaction.abort(); finir(resolve, null); };
    request.onerror = () => finir(reject, request.error);
    request.onsuccess = () => {
      const base = request.result;
      if (clos || !base.objectStoreNames.contains(STORE)) { base.close(); finir(resolve, null); return; }
      finir(resolve, base);
    };
  });
}

const jours = (dossier) => (Array.isArray(dossier?.snapshots) ? dossier.snapshots : []).map((fiche) => fiche?.day).filter(Boolean);

// run : l'accès à la base de l'enfant ouvert (db.js) ; ouvrir(nom) : ouvre une base en la mettant à jour si besoin.
export function creerDossiers({ run, ouvrir, baseOuverte, ecrit = () => {} }) {
  const principale = dbNameFor(MAIN_ID);
  const surPlace = baseOuverte === principale;
  const vus = new Set(); // bases des autres enfants déjà regardées : personne n'y écrit plus de dossier

  async function dansPrincipale(mode, action) {
    if (surPlace) return run(STORE, mode, action);
    if (mode === 'readwrite') ecrit(); // une autre base que celle de l'enfant ouvert : db.js ne le voit pas
    const base = await ouvrir(principale);
    try { return await dansBase(base, mode, action); } finally { base.close(); }
  }

  // Ramène les dossiers d'une autre base. acces(mode, action) lit et écrit cette base-là.
  async function ramener(acces) {
    const dossiers = ((await acces('readonly', (s) => s.getAll())) || []).filter((dossier) => dossier?.code);
    if (!dossiers.length) return;
    const { fusionnerFiches } = await import('./donnees-famille.js');
    const sauves = [];
    for (const dossier of dossiers) {
      let ecrit = null;
      await dansPrincipale('readwrite', (s) => {
        const lecture = s.get(dossier.code);
        lecture.onsuccess = () => {
          ecrit = lecture.result ? fusionnerFiches(lecture.result, dossier) : dossier;
          if (ecrit) s.put(ecrit);
        };
        return null;
      });
      // Une fiche que la fusion n'a pas su relire reste à son ancienne place, plutôt que d'être perdue.
      const gardes = new Set(jours(ecrit));
      if (ecrit && jours(dossier).every((jour) => gardes.has(jour))) sauves.push(dossier);
    }
    if (!sauves.length) return;
    await acces('readwrite', (s) => {
      for (const dossier of sauves) {
        const lecture = s.get(dossier.code);
        // Retiré seulement s'il n'a pas changé depuis la copie.
        lecture.onsuccess = () => { if (JSON.stringify(lecture.result) === JSON.stringify(dossier)) s.delete(dossier.code); };
      }
      return null;
    });
  }

  async function rassembler() {
    if (!surPlace) await ramener((mode, action) => run(STORE, mode, action)).catch(() => journal('cabinet_dossiers_non_ramenes'));
    for (const enfant of listChildren()) {
      const nom = dbNameFor(enfant.id);
      if (nom === principale || nom === baseOuverte || vus.has(nom)) continue;
      let base = null;
      try {
        base = await ouvrirExistante(nom);
        if (base) await ramener((mode, action) => dansBase(base, mode, action));
        vus.add(nom);
      } catch {
        journal('cabinet_dossiers_non_ramenes');
      } finally {
        base?.close();
      }
    }
  }

  return {
    lire: async () => { await rassembler(); return dansPrincipale('readonly', (s) => s.getAll()); },
    lireUn: (code) => dansPrincipale('readonly', (s) => s.get(code)),
    ecrire: (dossier) => dansPrincipale('readwrite', (s) => s.put(dossier)),
    retirer: (code) => dansPrincipale('readwrite', (s) => s.delete(code)),
  };
}
