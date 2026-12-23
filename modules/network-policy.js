// network-policy.js — Aucune fonction réseau (Supabase, cohorte, ARASAAC/Wikipédia, voix Google) ne part.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, error-log.js, native-bridge.js (Lot AB, v10.96 : Mode équipe fermé dans l'appli des stores).
// API exportée : loadNetworkMode, setForcedOffline, setTeamMode, requireTeamMode, NETWORK_MODE_KEY, NETWORK_MODE_CLINIC, NETWORK_MODE_TEAM, isForcedOffline, isTeamMode.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-mode-etude.mjs, tools/test-network-allowlist.mjs.
// 🔒 Politique réseau du Socle Clinique : hors ligne strict par défaut.
// Aucune fonction réseau (Supabase, cohorte, ARASAAC/Wikipédia, voix Google) ne part
// tant que le parent n'a pas activé explicitement le « Mode équipe » dans Progrès.
import * as db from '../db.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
// Lot AB (v10.96) : dans l'application des stores, le Mode équipe reste fermé (tout reste sur le téléphone).
import { isNativeApp } from './native-bridge.js';

export const NETWORK_MODE_KEY = 'networkMode';
export const NETWORK_MODE_CLINIC = 'clinic';
export const NETWORK_MODE_TEAM = 'team';

let teamMode = false;
// Lot 8 (L8-04) : le mode étude force les fonctions en ligne à l'arrêt, sans effacer le choix du parent. Pour l'enfant ouvert seulement (réponse 57).
let forcedOffline = false;

export async function loadNetworkMode() {
  try {
    teamMode = (await db.getSetting(NETWORK_MODE_KEY)) === NETWORK_MODE_TEAM;
  } catch {
    teamMode = false;
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'network_mode_read_failed', { module: 'network-policy.js', sev: 'warn' }); // Lot AL (A04-53)
  }
  return teamMode;
}

// Le mode étude pose ce verrou sans effacer le choix du parent : à la sortie, il se lève
// et le mode équipe déjà enregistré revient de lui-même.
export function setForcedOffline(value) {
  forcedOffline = value === true;
}
export const isForcedOffline = () => forcedOffline;

// Lot AB : l'application des stores ne s'ouvre jamais au réseau d'équipe, même si un ancien choix est enregistré.
export const isTeamMode = () => teamMode && !forcedOffline && !isNativeApp();

export async function setTeamMode(enabled) {
  if (enabled === true && forcedOffline) return false;
  if (enabled === true && isNativeApp()) return false;
  teamMode = enabled === true;
  try {
    await db.setSetting(NETWORK_MODE_KEY, teamMode ? NETWORK_MODE_TEAM : NETWORK_MODE_CLINIC);
  } catch {
    // Le mode reste appliqué en mémoire même si le stockage est momentanément indisponible.
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'network_mode_save_failed', { module: 'network-policy.js', sev: 'warn' });
  }
  return teamMode;
}

export function requireTeamMode(feature = 'cette fonction') {
  if (isTeamMode()) return true;
  throw new Error(`Mode Socle Clinique (hors ligne strict) : ${feature} est désactivée. Ouvrez Progrès → Réseau et activez le « Mode équipe » pour l’autoriser explicitement.`);
}
