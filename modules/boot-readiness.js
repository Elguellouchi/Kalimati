// boot-readiness.js — Lot L (L8) : les lectures qui doivent être prêtes avant le premier rendu.
// En marche normale, le journal des mots et les trois raccourcis sont lus avant l'affichage.
// En mode secours la base ne répond pas : les attendre coûtait environ 10 s d'accueil (mesuré
// à 20 s au lieu de 6). On lance les deux lectures sans les attendre et les trois raccourcis
// par défaut sont peints tout de suite ; l'enfant n'attend jamais la base.
// Dépendances : ./utterance-log.js, ./kid-requests.js, ./db-fallback.js.
// API exportée : startReadyServices.
// État partagé : aucun (les modules appelés gardent le leur).
// Journal erreurs : aucun (chaque module journalise les siens).
// Tests : tools/e2e/lot1.spec.mjs (L1-10) et tools/e2e/lot-l-design.spec.mjs.
import { initUtteranceLog } from './utterance-log.js';
import { setupKidShortcuts, paintKidShortcuts } from './kid-requests.js';
import { isFallbackMode } from './db-fallback.js';

export async function startReadyServices(app) {
  const logReady = initUtteranceLog().catch(() => null);
  if (!isFallbackMode()) await logReady;
  const shortcutsReady = setupKidShortcuts(app).catch(() => null);
  if (isFallbackMode()) paintKidShortcuts();
  else await shortcutsReady;
}
