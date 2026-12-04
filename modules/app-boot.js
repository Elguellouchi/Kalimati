// app-boot.js — Chargement des cartes au démarrage, avec migrations sans perte.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, data.js, aba.js, card-migration.js, grid-layout.js, error-log.js.
// API exportée : createCardLoader.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, LOG_TYPES.UX_FRICTION.
// Tests : couvert par les e2e généraux.
// Fichier : modules/app-boot.js
// Rôle : chargement des cartes au démarrage — migrations v1 → v3 → v10, empreinte des places,
//        calcul des positions sans jamais perdre une carte ni une photo d'un téléphone.
// Dépend de : db.js, data.js, aba.js, card-migration.js, grid-layout.js, error-log.js.
// Aucune donnée personnelle en dur. Version : v10.62 (Lot 17).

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
async function seedOrMigrateCards() {
  let cards = await db.getAllCards();
  if (cards.length === 0 && !(await db.getSetting('seeded'))) {
    cards = defaultCards().map(stripNew);
    await db.setSetting('seeded', true);
  } else if (!(await db.getSetting('v3migrated'))) {
    cards = migrateCards(cards, (await db.getSetting('v2migrated')) ? 2 : 1, { defaults: defaultCards(), selfId: SELF_CARD_ID, firstName: profile.name });
    const kept = new Set(cards.map((c) => c.id));
    await Promise.all((await db.getAllCards()).filter((c) => !kept.has(c.id)).map((c) => db.deleteCard(c.id)));
  }
  return cards;
}

// v7 : nouvelles cartes de départ, ajoutées une seule fois.
async function addCardsV7(cards) {
  if (await db.getSetting('v7migrated')) return cards;
  const present = new Set(cards.map((c) => c.id));
  const addedV7 = defaultCards().filter((c) => (c.newIn || 0) > 3 && !present.has(c.id)).map(stripNew);
  const next = addedV7.length ? [...cards, ...addedV7] : cards;
  await db.setSetting('v7migrated', true);
  return next;
}

// v9.2 : nouvelles cartes de départ (chips, fromage, pancake, mcdo, coca-cola, trampoline), une seule fois.
async function addCardsV92(cards) {
  if (await db.getSetting('v92migrated')) return cards;
  const present = new Set(cards.map((c) => c.id));
  const added = defaultCards().filter((c) => (c.newIn || 0) >= 9 && !present.has(c.id)).map(stripNew);
  const next = added.length ? [...cards, ...added] : cards;
  await db.setSetting('v92migrated', true);
  return next;
}

// v10.20 : les identifiants contenant des fragments de prénoms deviennent techniques, une seule fois.
// Les cartes, leurs photos partagées (visual_overrides) et les coches du planning suivent le renommage.
async function renamePersonCards(cards) {
  if (await db.getSetting('v10.20migrated')) return cards;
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
    await Promise.all([...renameCardId.keys()].map((oldId) => db.deleteCard(oldId)));
  }
  await db.setSetting('v10.20migrated', true);
  return next;
}

export function createCardLoader(getCols) {
  // L2-11 : la vérification ne se fait qu'à la PREMIÈRE lecture de la page. Les relectures suivantes
  // (après synchro ou restauration) sont des actions adultes légitimes : on rafraîchit l'empreinte sans alerte.
  let startupLayoutAuditDone = false;

  async function loadCards() {
    let cards = await seedOrMigrateCards();
    cards = await addCardsV7(cards);
    cards = await addCardsV92(cards);
    cards = await renamePersonCards(cards);
    await db.setSetting('v2migrated', true);
    await db.setSetting('v3migrated', true);
    // Lot 2 (L2-11) : si les places ont changé sans action adulte depuis la dernière empreinte, on le note
    // au journal (UX_FRICTION) sans rien corriger ni réécrire l'empreinte. La place de la taille active,
    // si elle n'a jamais été calculée (L2-03), n'est pas une alerte : elle est ajoutée après la comparaison.
    const firstAudit = !startupLayoutAuditDone;
    startupLayoutAuditDone = true;
    const storedFingerprint = firstAudit ? await db.getSetting('layoutFingerprint').catch(() => null) : null;
    const fingerprintMismatch = firstAudit && await layoutFingerprintMismatch(cards, storedFingerprint);
    if (fingerprintMismatch) {
      logDiagnostic(LOG_TYPES.UX_FRICTION, 'places modifiées sans action adulte', { space: 'startup', sev: 'warn' });
    }
    const placed = assignPositions(cards, getCols());
    db.putCards(placed).catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'cards_save_failed', {
      module: 'app-boot.js:loadCards',
      sev: 'error',
    }));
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
