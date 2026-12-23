// app-boot.js — Chargement des cartes au démarrage, avec migrations sans perte.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, data.js, aba.js, card-migration.js, grid-layout.js, error-log.js.
// API exportée : createCardLoader.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, LOG_TYPES.UX_FRICTION.
// Tests : tools/test-lot-al-a01.mjs, e2e généraux.
// Fichier : modules/app-boot.js
// Rôle : chargement des cartes au démarrage — migrations v1 → v3 → v10, empreinte des places,
//        calcul des positions sans jamais perdre une carte ni une photo d'un téléphone.
// Dépend de : db.js, data.js, aba.js, card-migration.js, grid-layout.js, mots-corriges.js, error-log.js.
// Aucune donnée personnelle en dur. Version : v10.62 (Lot 17).

import { corrigerMots } from './mots-corriges.js';
import * as db from '../db.js';
import { defaultCards, SELF_CARD_ID } from '../data.js';
import { profile } from './aba.js';
import { migrateCards, stripNew, planPersonRename } from './card-migration.js';
import { assignPositions, layoutFingerprint, layoutFingerprintMismatch } from './grid-layout.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Lot 2 (L2-10) : l'empreinte des places est recalculée après chaque action adulte et au démarrage.
// Elle ne doit jamais bloquer l'adulte ; son échec reste visible au journal (L2-11).
async function saveLayoutFingerprint(cards) {
  try {
    await db.setSetting('layoutFingerprint', await layoutFingerprint(cards));
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'layout_fingerprint_save_failed', { module: 'app-boot.js:saveLayoutFingerprint', sev: 'warn' });
  }
}

// Première lecture : cartes de départ ou migration v1/v2 → v3, sans perdre les cartes locales.
// Chaque étape dit si elle a changé les cartes : une ouverture ordinaire ne doit rien réécrire.
// v10.69 : les drapeaux de migration sont lus une fois (loadCards) et passés ici : plus de transaction
// par drapeau. Ils ne sont réécrits que s'ils manquent, et seulement après l'écriture des cartes.
async function seedOrMigrateCards(cards, settings) {
  if (cards.length === 0 && !settings.seeded) {
    // Le drapeau « seeded » est posé par loadCards après l'écriture réelle des cartes (v10.69).
    return { cards: defaultCards().map(stripNew), changed: true, seed: true };
  }
  if (!settings.v3migrated) {
    const next = migrateCards(cards, settings.v2migrated ? 2 : 1, { defaults: defaultCards(), selfId: SELF_CARD_ID, firstName: profile.name });
    // Lot AL (A01-02) : les cartes remplacées ne sont effacées qu'après l'écriture des nouvelles (voir loadCards).
    const kept = new Set(next.map((c) => c.id));
    return { cards: next, changed: true, stale: cards.filter((c) => !kept.has(c.id)).map((c) => c.id) };
  }
  return { cards, changed: false };
}

// v7 : nouvelles cartes de départ, ajoutées une seule fois.
async function addCardsV7(cards, settings) {
  if (settings.v7migrated) return { cards, changed: false };
  const present = new Set(cards.map((c) => c.id));
  const addedV7 = defaultCards().filter((c) => (c.newIn || 0) > 3 && !present.has(c.id)).map(stripNew);
  const next = addedV7.length ? [...cards, ...addedV7] : cards;
  return { cards: next, changed: addedV7.length > 0 };
}

// v9.2 : nouvelles cartes de départ (chips, fromage, pancake, mcdo, coca-cola, trampoline), une seule fois.
async function addCardsV92(cards, settings) {
  if (settings.v92migrated) return { cards, changed: false };
  const present = new Set(cards.map((c) => c.id));
  const added = defaultCards().filter((c) => (c.newIn || 0) >= 9 && !present.has(c.id)).map(stripNew);
  const next = added.length ? [...cards, ...added] : cards;
  return { cards: next, changed: added.length > 0 };
}

// v10.20 : les identifiants contenant des fragments de prénoms deviennent techniques, une seule fois.
// Les cartes, leurs photos partagées (visual_overrides) et les coches du planning suivent le renommage.
async function renamePersonCards(cards, settings) {
  if (settings['v10.20migrated']) return { cards, changed: false };
  const { renameCardId, renameVkey } = planPersonRename(cards);
  let next = cards;
  if (renameCardId.size || renameVkey.size) {
    next = cards.map((card) => {
      const copy = { ...card };
      if (renameCardId.has(copy.id)) copy.id = renameCardId.get(copy.id);
      if (typeof copy.visualKey === 'string' && renameVkey.has(copy.visualKey)) copy.visualKey = renameVkey.get(copy.visualKey);
      return copy;
    });
    const moved = [];
    const staleKeys = [];
    for (const override of await db.getAllVisualOverrides()) {
      const nextKey = renameVkey.get(override.key);
      if (!nextKey) continue;
      moved.push({ ...override, key: nextKey });
      staleKeys.push(override.key);
    }
    if (moved.length) {
      await db.putVisualOverrides(moved);
      await Promise.all(staleKeys.map((key) => db.deleteVisualOverride(key)));
    }
    // Lot AL (A02-48) : écrire d'abord, effacer ensuite. Avant, une fermeture entre les deux perdait la carte, sa photo et sa voix.
    const newIds = new Set(renameCardId.values());
    if (newIds.size) await db.putCards(next.filter((card) => newIds.has(card.id)));
    await Promise.all([...renameCardId.keys()].map((oldId) => db.deleteCard(oldId)));
  }
  // v10.69 : le drapeau est posé par loadCards après l'écriture des cartes renommées (jamais avant).
  return { cards: next, changed: next !== cards };
}

// v10.69 : toutes les clés lues au démarrage, en une seule transaction (avant : une par drapeau).
const LOAD_KEYS = ['seeded', 'v2migrated', 'v3migrated', 'v7migrated', 'v92migrated', 'v10.20migrated', 'layoutFingerprint'];
const FLAG_KEYS = ['v2migrated', 'v3migrated', 'v7migrated', 'v92migrated', 'v10.20migrated'];

// Lot AL (A01-01) : null = drapeaux illisibles, même au deuxième essai. Ce n'est pas « jamais migré » : avant, une seule lecture ratée
// refaisait toutes les migrations (cartes supprimées par le parent revenues, carte « personnes » effacée).
async function readFlags() {
  for (let essai = 0; essai < 2; essai += 1) {
    try {
      const values = await db.getSettings(LOAD_KEYS);
      return Object.fromEntries(LOAD_KEYS.map((key, i) => [key, values[i]]));
    } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'migration_flags_unreadable', { module: 'app-boot.js:readFlags', sev: 'error' }); }
  }
  return null;
}

export function createCardLoader(getCols) {
  // L2-11 : la vérification ne se fait qu'à la PREMIÈRE lecture de la page. Les relectures suivantes
  // (après synchro ou restauration) sont des actions adultes légitimes : on rafraîchit l'empreinte sans alerte.
  let startupLayoutAuditDone = false;

  async function loadCards() {
    const settings = await readFlags();
    // Lot AL (A02-39) : une ouverture ordinaire laisse les vidéos rangées ; elles sont lues au toucher. Une migration à faire (identifiants qui
    // changent) lit les cartes entières.
    const aJour = !settings || FLAG_KEYS.every((key) => settings[key]);
    const stored = await (aJour ? db.getCardsLegeres() : db.getAllCards());
    // Lot AL (A01-01) : sans drapeaux, on montre les cartes du téléphone telles quelles : ni migration, ni écriture. Sans cartes non plus,
    // rien ne dit si c'est un premier lancement : app.js passe en mode secours (les cartes de départ s'affichent, la base reste intacte).
    if (!settings) {
      if (!stored.length) throw new Error('migration_flags_unreadable');
      return assignPositions(corrigerMots(stored).cards, getCols());
    }
    const seeded = await seedOrMigrateCards(stored, settings);
    let cards = seeded.cards;
    let dirty = seeded.changed;
    const v7 = await addCardsV7(cards, settings);
    cards = v7.cards; dirty = dirty || v7.changed;
    const v92 = await addCardsV92(cards, settings);
    cards = v92.cards; dirty = dirty || v92.changed;
    const renamed = await renamePersonCards(cards, settings);
    cards = renamed.cards; dirty = dirty || renamed.changed;
    const corrections = corrigerMots(cards);
    cards = corrections.cards;
    if (corrections.corriges.length && !dirty) await db.putCards(corrections.corriges).catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'cards_save_failed', { module: 'app-boot.js:corrigerMots', sev: 'error' }));
    // Drapeaux manquants : posés après l'écriture réussie des cartes, dans la même transaction.
    const flags = {};
    for (const key of FLAG_KEYS) if (!settings[key]) flags[key] = true;
    // Lot 2 (L2-11) : si les places ont changé sans action adulte depuis la dernière empreinte, on le note
    // au journal (UX_FRICTION) sans rien corriger ni réécrire l'empreinte. La place de la taille active,
    // si elle n'a jamais été calculée (L2-03), n'est pas une alerte : elle est ajoutée après la comparaison.
    const firstAudit = !startupLayoutAuditDone;
    startupLayoutAuditDone = true;
    const storedFingerprint = firstAudit ? settings.layoutFingerprint : null;
    const fingerprintMismatch = firstAudit && await layoutFingerprintMismatch(cards, storedFingerprint);
    if (fingerprintMismatch) {
      logDiagnostic(LOG_TYPES.UX_FRICTION, 'places modifiées sans action adulte', { space: 'startup', sev: 'warn' });
    }
    const placed = assignPositions(cards, getCols());
    // v10.68 : une ouverture ordinaire ne réécrit plus les ~500 cartes. Sur iPhone, cette écriture
    // inutile bloquait une lecture de réglage (~1,4 s) avant le premier écran.
    // v10.69 : au tout premier lancement, l'écriture part en arrière-plan mais le drapeau « seeded »
    // n'est posé qu'une fois les cartes réellement rangées. Si l'application est fermée avant la fin,
    // la prochaine ouverture resème au lieu de laisser une bibliothèque vide.
    const moved = placed.some((card, index) => card !== cards[index]);
    // Lot K bis (correction CI) : quand seules quelques cartes nouvelles reçoivent leur place,
    // on enregistre ces cartes-là AVANT d'afficher l'accueil. Écrite en arrière-plan, la place
    // arrivait parfois après l'ouverture, pendant que les voix se préparaient : une carte semblait
    // alors changer sans action de l'adulte. Le premier rangement complet reste en arrière-plan.
    if (moved && !dirty) {
      const changed = placed.filter((card, index) => card !== cards[index]);
      try {
        await db.putCards(changed);
        if (Object.keys(flags).length) await db.setSettings(flags);
      } catch {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, 'cards_save_failed', { module: 'app-boot.js:loadCards', sev: 'error' });
      }
    } else if (dirty || moved) {
      db.putCards(placed).then(async () => {
        await Promise.all((seeded.stale || []).map((id) => db.deleteCard(id)));
        if (seeded.seed) flags.seeded = true;
        if (Object.keys(flags).length) await db.setSettings(flags);
      }).catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'cards_save_failed', {
        module: 'app-boot.js:loadCards',
        sev: 'error',
      }));
    } else if (Object.keys(flags).length) {
      db.setSettings(flags).catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'cards_save_failed', {
        module: 'app-boot.js:loadCards',
        sev: 'error',
      }));
    }
    // L2-11 : la lecture de l'empreinte (audit) reste avant toute écriture ; sa réécriture, elle,
    // ne retarde plus l'affichage de la grille (porte E2E « moins de 3 s ») et journalise son échec.
    if (!fingerprintMismatch) {
      setTimeout(() => saveLayoutFingerprint(placed).catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'layout_fingerprint_save_failed', {
        module: 'app-boot.js:loadCards',
        sev: 'warn',
      })), 0);
    }
    return placed;
  }

  return { loadCards, saveLayoutFingerprint };
}
