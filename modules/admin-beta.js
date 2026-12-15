// Fichier : modules/admin-beta.js
// Rôle : console Super-Admin Bêta (100 familles), invitations et météo d'usage anonyme, chiffrement familial AES-GCM.
// Version : v10.79 (lot design J) — la porte (T09) et le tableau de bord (T10) sont dans admin-console-screen.js.
// Dépendances : db.js, util.js, aba.js, languages.js, speech.js, data.js, morphology.js, grid-layout.js, version.js, error-log.js, admin-console-screen.js.
// API exportée : detectDeviceType, generateFamilyKey, encryptPayload, decryptPayload, getBetaInvites, saveBetaInvites, getBetaFeedback, addBetaFeedback, buildInviteUrl, buildTeamUrl, buildWhatsAppInviteLink, buildWhatsAppTeamLink, randomSuffix, createBetaInvite, activateInviteCode, adminSummaryCard, superAdminScreen.
// État partagé : aucun state.* ; réglages IndexedDB (invitations, retours, clé familiale).
// Journal : LOG_TYPES.JS_RUNTIME (copie du presse-papiers, lecture) et LOG_TYPES.UX_FRICTION (phrase de passe refusée).
// Tests : tools/test-version.mjs, tools/test-voice-cache.mjs, tools/capture-lot-i.mjs (T09, T10).
// 🛡️ Console Super-Admin Bêta (100 familles), Liens d'invitation magiques, Assistant d'accueil (Setup Wizard),
// Lien Partage Équipe (AVS / Orthophoniste) & Sauvegarde chiffrée Zero-Knowledge AES-256 (Web Crypto API).
import * as db from '../db.js';
import { h, btn, dayKey } from './util.js';
import { profile, saveProfile, clinic, saveClinic, loadContext } from './aba.js';
import { LANGS, langInfo } from './languages.js';
import { speak } from '../speech.js';
import { SELF_CARD_ID } from '../data.js';
import { setChildGender } from './morphology.js';
import { layoutFingerprint } from './grid-layout.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

import { APP_VERSION } from './version.js';
import { appBaseUrl } from './app-address.js';
import { adminHead, adminIconButton, adminScopeBanner, adminEmptyState, adminGateCard, adminSetupCard, adminKpiRow, adminQuotaLine, adminInviteCard, adminFreshInvite, adminFeedbackCard, adminDetails } from './admin-console-screen.js';
import './storage.js';
export { APP_VERSION };
const isTrial = () => KalimatiStorage.isTrial();
// Lot Vercel : même adresse que celle où l'appli est ouverte (GitHub Pages inchangé).
export const BASE_APP_URL = appBaseUrl({ trial: isTrial() });
// v10.62 : le déverrouillage de la Console Super-Admin vit seulement en mémoire.
// Rien n'est écrit dans localStorage/sessionStorage (LCode-18) : recharger la page reverrouille.
let superAdminUnlocked = false;
// v10.11 : aucune empreinte de clé n'est publiée dans le code. La clé maître est choisie
// sur le téléphone au premier accès ; seule son empreinte SHA-256 y est gardée (réglage « superAdminKeyHash »).
const MIN_MASTER_KEY_LENGTH = 10;

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text || '').trim());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
const MAX_BETA_FAMILIES = 100;

// ---------- Détection anonyme de l'appareil (Météo d'usage sans donnée nominative) ----------
export function detectDeviceType() {
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iOS (iPhone/iPad)';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'PC Windows';
  if (/Macintosh/i.test(ua)) return 'Mac';
  return 'Navigateur Web';
}

// ---------- Chiffrement Zero-Knowledge AES-GCM 256 bits (Web Crypto API native) ----------
function bufToB64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBuf(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export function generateFamilyKey() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = new Uint8Array(12);
  crypto.getRandomValues(rand);
  const seg = (start, len) => Array.from(rand.slice(start, start + len), (b) => chars[b % chars.length]).join('');
  return `KALI-AES-${seg(0, 4)}-${seg(4, 4)}-${seg(8, 4)}`;
}

async function deriveAesKey(passphrase, saltBytes) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase.trim()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptPayload(dataObj, passphrase) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(dataObj));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return JSON.stringify({
    kalimatiEncrypted: true,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256-100K',
    version: APP_VERSION,
    createdAt: new Date().toISOString(),
    salt: bufToB64(salt.buffer),
    iv: bufToB64(iv.buffer),
    ciphertext: bufToB64(cipherBuf),
  }, null, 2);
}

export async function decryptPayload(bundleText, passphrase) {
  const parsed = JSON.parse(bundleText);
  if (!parsed || !parsed.kalimatiEncrypted || !parsed.ciphertext) {
    throw new Error('Ce fichier n’est pas une sauvegarde chiffrée Kalimati (.kalimati.enc).');
  }
  const salt = new Uint8Array(b64ToBuf(parsed.salt));
  const iv = new Uint8Array(b64ToBuf(parsed.iv));
  const key = await deriveAesKey(passphrase, salt);
  try {
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, b64ToBuf(parsed.ciphertext));
    return JSON.parse(new TextDecoder().decode(plainBuf));
  } catch {
    throw new Error('Clé de chiffrement incorrecte. Impossible de déchiffrer ce dossier.');
  }
}

// ---------- Stockage des invitations Bêta, de l'état d'activation & des retours Bêta ----------
export function randomSuffix(len = 4) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}

// Aucune invitation ni retour de démonstration : chaque téléphone démarre vide (aucun prénom réel dans le code public).
function defaultSeedInvites() { return []; }

function defaultSeedFeedback() { return []; }

export async function getBetaInvites() {
  let list = await db.getSetting('betaInvites');
  if (!Array.isArray(list)) {
    list = defaultSeedInvites();
    await db.setSetting('betaInvites', list);
  }
  return list;
}

export async function saveBetaInvites(list) {
  await db.setSetting('betaInvites', list);
  return list;
}

export async function getBetaFeedback() {
  let list = await db.getSetting('betaFeedback');
  if (!Array.isArray(list)) {
    list = defaultSeedFeedback();
    await db.setSetting('betaFeedback', list);
  }
  return list;
}

export async function addBetaFeedback({ category, message, role }) {
  const list = await getBetaFeedback();
  const activeInvite = (await db.getSetting('activeInviteCode')) || 'KALI-LOCAL';
  const entry = {
    id: `fb-${Date.now()}-${randomSuffix(3)}`,
    inviteCode: activeInvite,
    role: role || clinic.intervenant || 'Parent',
    category: category || '💡 Suggestion',
    message: message.trim(),
    deviceType: detectDeviceType(),
    appVersion: APP_VERSION,
    createdAt: Date.now(),
    resolved: false,
  };
  const next = [entry, ...list];
  await db.setSetting('betaFeedback', next);
  return entry;
}

export function buildInviteUrl(code) {
  return `${BASE_APP_URL}?invite=${encodeURIComponent(code)}`;
}

export function buildTeamUrl(teamCode) {
  return `${BASE_APP_URL}?team=${encodeURIComponent(teamCode)}`;
}

export function buildWhatsAppInviteLink(invite) {
  const url = buildInviteUrl(invite.code);
  const text = [
    `Bonjour 👋,`,
    `Voici votre lien d'invitation personnel au programme Bêta privé *Kalimati* (application vocale & ABA bilingue Français / Darija) :`,
    `👉 ${url}`,
    ``,
    `🔑 Code d'accès : *${invite.code}* (${invite.maxDevices} appareils autorisés : ex. Papa + Maman + AVS)`,
    `🔒 *Confidentialité* : les photos, les voix et les progrès de votre enfant restent sur votre téléphone. Aucun compte à créer.`,
    `Touchez simplement le lien ci-dessus pour lancer l'assistant de configuration en 1 minute !`,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppTeamLink(teamCode, roleName, childName) {
  const url = buildTeamUrl(teamCode);
  const text = [
    `Bonjour 👋,`,
    `Voici le lien d'accès Équipe *Kalimati* (${roleName}) pour accompagner *${childName || 'notre enfant'}* :`,
    `👉 ${url}`,
    ``,
    `En ouvrant ce lien sur votre téléphone ou tablette, votre profil intervenant (${roleName}) sera automatiquement configuré pour les séances ABA, les routines et le cahier de liaison.`,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

// ---------- Création d'une nouvelle invitation Bêta en 10 secondes ----------
export async function createBetaInvite({ label, maxDevices = 3 }) {
  const invites = await getBetaInvites();
  const nextNum = String(invites.length + 1).padStart(3, '0');
  const code = `KALI-${nextNum}-${randomSuffix(4)}`;
  const entry = {
    code,
    label: (label || `Famille Bêta #${nextNum}`).trim(),
    maxDevices: Math.max(1, Math.min(10, Number(maxDevices) || 3)),
    usedDevices: 0,
    status: 'pending',
    createdAt: Date.now(),
    activatedAt: null,
    lastSeen: null,
    appVersion: '—',
    deviceType: 'En attente d’ouverture',
    teamLinks: [],
  };
  await saveBetaInvites([entry, ...invites]);
  return entry;
}

// ---------- Activation d'un code d'invitation + Météo d'usage anonyme ----------
export async function activateInviteCode(code) {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return null;
  const invites = await getBetaInvites();
  const now = Date.now();
  const dev = detectDeviceType();
  let found = invites.find((i) => i.code.toUpperCase() === clean);
  if (!found) {
    found = {
      code: clean,
      label: `Invitation activée (${clean})`,
      maxDevices: 3,
      usedDevices: 1,
      status: 'active',
      createdAt: now,
      activatedAt: now,
      lastSeen: now,
      appVersion: APP_VERSION,
      deviceType: dev,
      teamLinks: [],
    };
    invites.unshift(found);
  } else {
    if (found.status === 'suspended') throw new Error('Ce lien d’invitation a été temporairement suspendu par l’administrateur.');
    found.status = 'active';
    found.activatedAt = found.activatedAt || now;
    found.lastSeen = now;
    found.appVersion = APP_VERSION;
    found.deviceType = dev;
    found.usedDevices = Math.min(found.maxDevices, Math.max(1, (found.usedDevices || 0) + 1));
  }
  await saveBetaInvites(invites);
  await db.setSetting('activeInviteCode', found.code);
  return found;
}

// ---------- Carte d'accès à la Console Super-Admin depuis Progrès PEI ----------
export function adminSummaryCard(openAdmin) {
  const card = h('section', { class: 'card-box admin-summary-card' });
  getBetaInvites().then(async (invites) => {
    const feedbacks = await getBetaFeedback();
    const activeCount = invites.filter((i) => i.status === 'active').length;
    const unreadFb = feedbacks.filter((f) => !f.resolved).length;
    card.replaceChildren(
      h('div', { class: 'row spread wrap' },
        h('div', {},
          h('h3', {}, '🛡️ Console Super-Admin · Pilotage des 100 familles Bêta'),
          h('p', { class: 'note' }, `${activeCount} / ${MAX_BETA_FAMILIES} invitations activées · ${invites.length} liens générés · ${unreadFb} retour(s) Bêta à lire · données de ce téléphone uniquement`)),
        btn('🔑 Ouvrir la Console Super-Admin', openAdmin, 'primary')),
    );
  });
  return card;
}

// ---------- Écran Complet : Console Super-Admin (administrateur de l'appareil) ----------
// v10.79 (lot design J) : la porte (T09) et le tableau de bord (T10) suivent les maquettes.
// Aucun chiffre inventé : les trois indicateurs sont calculés sur les invitations et les
// retours enregistrés sur CE téléphone. Aucune donnée de santé n'est lue ni affichée.
export function superAdminScreen(nav) {
  const container = h('div', { class: 'screen stack admin-console' });
  let filterStatus = 'all';
  let searchQuery = '';
  let lastCreatedInvite = null;
  let invites = [];
  let feedbacks = [];
  let gateAttempts = 0;    // phrases refusées depuis l'ouverture de la page (remis à zéro au rechargement)
  let gateMode = 'unlock'; // « unlock » quand une phrase existe déjà, « setup » au premier accès
  let problem = '';        // dernière erreur lisible, affichée en ambre
  let showCreate = false;  // la feuille de création est ouverte
  let inviteListHolder = null;
  let filterButtons = [];
  let gateBanner = null;   // bandeau ambre de la porte, mis à jour sans effacer le champ tapé

  // Erreur attrapée : toujours une ligne de journal, jamais un texte personnel.
  const journal = (where, err) => {
    const name = (err && err.name) || 'Error';
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `admin_console_${where}_failed:${name}`, { module: `admin-beta.js:${where}`, sev: 'warn' });
  };

  // Retour : le tableau de bord seulement si le mode parent est ouvert, sinon l'accueil.
  const leave = () => {
    if (document.body.classList.contains('parent')) nav.openScreen(() => import('./dashboard.js').then((m) => m.dashboardScreen(nav)));
    else window.location.href = window.location.pathname;
  };

  // ---------- Lecture des données réelles ----------
  const readAll = async () => {
    invites = await getBetaInvites();
    feedbacks = await getBetaFeedback();
    problem = '';
  };

  const openConsole = async () => {
    try {
      await readAll();
    } catch (err) {
      invites = [];
      feedbacks = [];
      problem = 'Lecture des invitations impossible sur ce téléphone.';
      journal('read', err);
    }
    paintConsole();
  };

  // ---------- Porte : ouverture avec la phrase de passe ----------
  // Texte du bandeau ambre : le vrai nombre de refus de cette page, sinon le rappel de récupération.
  const gateNote = () => (gateAttempts > 0
    ? `${gateAttempts} phrase${gateAttempts > 1 ? 's' : ''} refusée${gateAttempts > 1 ? 's' : ''} depuis l’ouverture de cette page. La phrase de passe ne peut pas être retrouvée : notez-la en lieu sûr.`
    : 'La phrase de passe ne peut pas être retrouvée sur ce téléphone. Notez-la en lieu sûr.');

  const unlockWith = async (value) => {
    let saved = '';
    try {
      saved = await db.getSetting('superAdminKeyHash');
    } catch (err) {
      journal('key_read', err);
      return 'Lecture impossible sur ce téléphone.';
    }
    let typed = '';
    try {
      typed = await sha256Hex(value);
    } catch (err) {
      journal('hash', err);
      return 'Vérification impossible sur ce téléphone.';
    }
    if (typed !== saved) {
      gateAttempts += 1;
      // Le bandeau ambre montre le vrai nombre de refus, sans effacer la phrase tapée.
      if (gateBanner && gateBanner.lastElementChild) gateBanner.lastElementChild.textContent = gateNote();
      // « Cadenas » : le journal d'erreurs garde la trace des refus, sans le texte tapé.
      logDiagnostic(LOG_TYPES.UX_FRICTION, 'super_admin_unlock_refused', { module: 'admin-beta.js:unlockWith' });
      return 'Phrase de passe incorrecte.';
    }
    gateAttempts = 0;
    problem = '';
    superAdminUnlocked = true;
    await openConsole();
    return null;
  };

  // ---------- Premier accès : l'adulte choisit lui-même la phrase de passe ----------
  const saveFirstKey = async (first, second) => {
    const value = String(first || '').trim();
    if (value.length < MIN_MASTER_KEY_LENGTH) return `Au moins ${MIN_MASTER_KEY_LENGTH} caractères.`;
    if (value !== String(second || '').trim()) return 'Les deux phrases ne sont pas identiques.';
    try {
      await db.setSetting('superAdminKeyHash', await sha256Hex(value));
    } catch (err) {
      journal('key_save', err);
      return 'Enregistrement impossible : le stockage du téléphone refuse l’écriture.';
    }
    problem = '';
    superAdminUnlocked = true;
    await openConsole();
    return null;
  };

  const paintGate = () => {
    const card = gateMode === 'setup'
      ? adminSetupCard({ minLength: MIN_MASTER_KEY_LENGTH, onSave: saveFirstKey, onError: journal })
      : adminGateCard({ onSubmit: unlockWith, onError: journal });
    gateBanner = adminScopeBanner(gateNote(), 'warn');
    container.replaceChildren(
      adminHead({
        title: 'Console',
        sub: 'Accès réservé · journalisé',
        onBack: leave,
        actions: [h('span', { class: 'ds-chip ds-chip--info' }, 'Verrouillé')],
      }),
      card,
      gateBanner,
      h('p', { class: 'note ac-scope' }, 'Cette porte n’ouvre aucun dossier d’enfant : ni prénom, ni photo, ni voix, ni essai. Elle donne seulement les invitations, les retours bêta et la phrase de passe de ce téléphone.'));
  };

  // ---------- Gestes sur une invitation (écriture locale, jamais de réseau) ----------
  const saveInvites = async (message) => {
    try {
      await saveBetaInvites(invites);
      problem = '';
    } catch (err) {
      problem = message;
      logDiagnostic(LOG_TYPES.STORAGE_QUOTA, `admin_invite_save_failed:${(err && err.name) || 'Error'}`, { module: 'admin-beta.js:saveInvites', sev: 'warn' });
    }
    paintConsole();
  };

  const createInvite = async (label, devices) => {
    try {
      lastCreatedInvite = await createBetaInvite({
        label: String(label || '').trim() || `Invitation #${invites.length + 1}`,
        maxDevices: Number(devices) || 3,
      });
      invites = await getBetaInvites();
      problem = '';
    } catch (err) {
      problem = 'Création impossible sur ce téléphone.';
      logDiagnostic(LOG_TYPES.STORAGE_QUOTA, `admin_invite_create_failed:${(err && err.name) || 'Error'}`, { module: 'admin-beta.js:createInvite', sev: 'warn' });
    }
    showCreate = false;
    paintConsole();
  };

  const removeInvite = async (invite) => {
    invites = invites.filter((row) => row.code !== invite.code);
    if (lastCreatedInvite && lastCreatedInvite.code === invite.code) lastCreatedInvite = null;
    await saveInvites('Suppression impossible : le stockage du téléphone refuse l’écriture.');
  };

  const copyInviteUrl = async (invite) => {
    try {
      await navigator.clipboard.writeText(buildInviteUrl(invite.code));
      return true;
    } catch (err) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'clipboard_copy_failed', { module: 'admin-beta.js:copyInviteUrl', sev: 'warn' });
      return false;
    }
  };

  const testInvite = (invite) => {
    // Import différé : évite le cycle admin-beta ↔ admin-files au chargement.
    import('./admin-files.js')
      .then((m) => m.openSetupWizard({ inviteCode: invite.code, onDone: openConsole }))
      .catch((err) => {
        problem = 'L’assistant d’ouverture n’a pas pu être chargé.';
        journal('setup_wizard', err);
        paintConsole();
      });
  };

  const toggleFeedback = async (feedback) => {
    const before = feedback.resolved;
    feedback.resolved = !before;
    try {
      await db.setSetting('betaFeedback', feedbacks);
    } catch (err) {
      feedback.resolved = before;
      problem = 'Enregistrement impossible : le stockage du téléphone refuse l’écriture.';
      logDiagnostic(LOG_TYPES.STORAGE_QUOTA, `admin_feedback_save_failed:${(err && err.name) || 'Error'}`, { module: 'admin-beta.js:toggleFeedback', sev: 'warn' });
    }
    paintConsole();
  };

  // Export CSV : mêmes colonnes qu'avant, pour ne rien retirer à l'adulte.
  const exportInvitesCsv = () => {
    try {
      const header = ['code', 'repere_admin', 'statut', 'appareils_utilises', 'quota_appareils', 'derniere_connexion', 'version_app', 'type_appareil', 'sous_liens_equipe'];
      const rows = invites.map((i) => [
        i.code,
        `"${(i.label || '').replace(/"/g, '""')}"`,
        i.status,
        i.usedDevices || 0,
        i.maxDevices || 3,
        i.lastSeen ? new Date(i.lastSeen).toLocaleString('fr-FR') : 'Jamais',
        i.appVersion || '—',
        `"${i.deviceType || ''}"`,
        (i.teamLinks || []).map((t) => `${t.role}:${t.code}`).join(' | '),
      ].join(';'));
      const blob = new Blob([`\uFEFF${header.join(';')}\n${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' });
      const link = h('a', { href: URL.createObjectURL(blob), download: `kalimati-invitations-beta-${dayKey()}.csv` });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    } catch (err) {
      problem = 'Export impossible : le téléphone refuse d’écrire le fichier.';
      logDiagnostic(LOG_TYPES.STORAGE_QUOTA, `admin_csv_failed:${(err && err.name) || 'Error'}`, { module: 'admin-beta.js:exportInvitesCsv', sev: 'warn' });
      paintConsole();
    }
  };

  // ---------- Liste filtrée, peinte seule (aucune relecture de la base au clavier) ----------
  const paintInviteList = () => {
    if (!inviteListHolder) return;
    const query = searchQuery.trim().toLowerCase();
    const shown = invites.filter((invite) => {
      if (filterStatus !== 'all' && invite.status !== filterStatus) return false;
      if (!query) return true;
      return [invite.code, invite.label, invite.deviceType]
        .some((field) => String(field || '').toLowerCase().includes(query));
    });
    for (const [value, button] of filterButtons) button.setAttribute('aria-pressed', filterStatus === value ? 'true' : 'false');
    if (!shown.length) {
      inviteListHolder.replaceChildren(adminEmptyState({
        title: invites.length ? 'Aucune invitation ne correspond' : 'Aucune invitation sur ce téléphone',
        note: invites.length ? 'Effacez la recherche ou choisissez « Toutes ».' : 'Touchez « Créer » pour générer un premier lien.',
      }));
      return;
    }
    const saveError = 'Enregistrement impossible : le stockage du téléphone refuse l’écriture.';
    inviteListHolder.replaceChildren(...shown.map((invite) => adminInviteCard({
      invite,
      waHref: buildWhatsAppInviteLink(invite),
      onCopy: copyInviteUrl,
      onGrow: (row) => { row.maxDevices = (row.maxDevices || 3) + 1; saveInvites(saveError); },
      onReset: (row) => { row.usedDevices = 0; row.deviceType = 'Réinitialisé (prêt pour un nouveau téléphone)'; saveInvites(saveError); },
      onToggleStatus: (row) => { row.status = row.status === 'suspended' ? (row.activatedAt ? 'active' : 'pending') : 'suspended'; saveInvites(saveError); },
      onRemove: (row) => { if (window.confirm(`Supprimer l’invitation ${row.code} (${row.label}) ?`)) removeInvite(row); },
      onError: journal,
    })));
  };

  // ---------- Tableau de bord T10 ----------
  const paintConsole = () => {
    const active = invites.filter((i) => i.status === 'active').length;
    const pending = invites.filter((i) => i.status === 'pending').length;
    const suspended = invites.filter((i) => i.status === 'suspended').length;
    const seen = invites.filter((i) => i.lastSeen);
    const upToDate = seen.filter((i) => i.appVersion === APP_VERSION).length;
    const unread = feedbacks.filter((f) => !f.resolved).length;
    const today = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

    // 1. Trois indicateurs réels, calculés sur ce téléphone.
    const kpis = adminKpiRow([
      { label: 'Invitations actives', value: String(active), sub: pending ? `${pending} en attente d’ouverture` : 'aucune en attente' },
      { label: 'Appareils à jour', value: seen.length ? `${upToDate} / ${seen.length}` : '—', sub: seen.length ? APP_VERSION : 'aucune ouverture enregistrée' },
      { label: 'Retours à lire', value: String(unread), sub: `${feedbacks.length} reçu${feedbacks.length > 1 ? 's' : ''} au total` },
    ]);

    // 2. Feuille de création (ouverte par « Créer »).
    const labelInput = h('input', { placeholder: 'Ex. Famille référée 12', maxlength: 70, 'aria-label': 'Repère de l’invitation' });
    const quotaSelect = h('select', { 'aria-label': 'Appareils autorisés' },
      h('option', { value: '3', selected: 'selected' }, '3 appareils (Papa + Maman + AVS)'),
      h('option', { value: '2' }, '2 appareils (Papa + Maman)'),
      h('option', { value: '4' }, '4 appareils (Famille + AVS + Orthophoniste)'),
      h('option', { value: '5' }, '5 appareils (Équipe complète)'),
      h('option', { value: '1' }, '1 appareil unique'));
    const createForm = showCreate
      ? h('div', { class: 'ac-create' },
        h('div', { class: 'pro-grid-2' },
          h('label', { class: 'pro-field' }, 'Repère pour vous', labelInput),
          h('label', { class: 'pro-field' }, 'Appareils autorisés', quotaSelect)),
        h('button', { type: 'button', class: 'pro-btn pro-btn--primary', onclick: () => createInvite(labelInput.value, quotaSelect.value) }, 'Générer le lien'))
      : null;

    const fresh = lastCreatedInvite
      ? adminFreshInvite({
        invite: lastCreatedInvite,
        url: buildInviteUrl(lastCreatedInvite.code),
        waHref: buildWhatsAppInviteLink(lastCreatedInvite),
        onCopy: copyInviteUrl,
        onTest: testInvite,
        onError: journal,
      })
      : null;

    // 3. Filtres et recherche : la liste se repeint seule, sans relire la base.
    filterButtons = [];
    const filters = h('div', { class: 'pro-filters' }, ...[
      ['all', `Toutes (${invites.length})`],
      ['active', `Actives (${active})`],
      ['pending', `En attente (${pending})`],
      ['suspended', `Suspendues (${suspended})`],
    ].map(([value, label]) => {
      const button = h('button', {
        type: 'button',
        class: 'pro-filter',
        'aria-pressed': filterStatus === value ? 'true' : 'false',
        onclick: () => { filterStatus = value; paintInviteList(); },
      }, label);
      filterButtons.push([value, button]);
      return button;
    }));

    const search = h('div', { class: 'pro-search' },
      h('input', {
        type: 'search',
        value: searchQuery,
        placeholder: 'Chercher un code',
        'aria-label': 'Rechercher une invitation',
        oninput: (event) => { searchQuery = event.target.value; paintInviteList(); },
      }));

    inviteListHolder = h('div', { class: 'ac-invite-list' });

    const invitesCard = h('section', { class: 'ds-card ds-card--pad ac-section' },
      h('div', { class: 'ac-section-head' },
        h('h3', {}, 'Invitations'),
        h('button', {
          type: 'button',
          class: 'pro-btn pro-btn--ghost pro-btn--sm ac-btn',
          'aria-expanded': showCreate ? 'true' : 'false',
          onclick: () => { showCreate = !showCreate; paintConsole(); },
        }, showCreate ? 'Annuler' : '+ Créer')),
      h('p', { class: 'note' }, `${invites.length} lien${invites.length > 1 ? 's' : ''} créé${invites.length > 1 ? 's' : ''} sur ce téléphone · ${active} activé${active > 1 ? 's' : ''}`),
      createForm,
      fresh,
      filters,
      search,
      inviteListHolder,
      h('button', { type: 'button', class: 'pro-btn pro-btn--quiet ac-btn', onclick: exportInvitesCsv }, 'Exporter les invitations (CSV)'));

    // 4. Retours bêta de ce téléphone.
    const feedbackCard = h('section', { class: 'ds-card ds-card--pad ac-section' },
      h('div', { class: 'ac-section-head' },
        h('h3', {}, 'Retours bêta'),
        unread ? h('span', { class: 'ds-chip ds-chip--warn' }, `${unread} à lire`) : h('span', { class: 'ds-chip ds-chip--done' }, 'à jour')),
      feedbacks.length
        ? h('div', { class: 'ac-feedback-list' }, ...feedbacks.map((feedback) => adminFeedbackCard({ feedback, onToggle: toggleFeedback })))
        : adminEmptyState({ title: 'Aucun retour pour le moment', note: 'Les retours écrits depuis ce téléphone apparaissent ici.' }));

    // 5. Tableau Zero-Knowledge (contenu inchangé, replié pour laisser la console calme).
    const zeroKnowledge = adminDetails({
      title: 'Ce que cette console voit, et ce qu’elle ne voit pas',
      children: [
        h('p', { class: 'note' }, 'Cette console ne lit que ce téléphone. Elle ne reçoit rien des autres familles.'),
        h('div', { class: 'scatter-wrap' },
          h('table', { class: 'scatter-table zk-table' },
            h('thead', {},
              h('tr', {},
                h('th', {}, 'Ce que vous pouvez piloter'),
                h('th', {}, 'Ce qui reste dans le téléphone de la famille'))),
            h('tbody', {},
              h('tr', {},
                h('td', {}, `Compteur : ${active} / ${MAX_BETA_FAMILIES} invitations activées`),
                h('td', {}, 'Le prénom réel, les vraies photos et les vidéos de l’enfant')),
              h('tr', {},
                h('td', {}, 'Gestion des accès : créer, prolonger (+1 appareil), suspendre ou réinitialiser un lien si un parent change de téléphone'),
                h('td', {}, 'Le détail des essais ABA, du journal ABC et des bilans orthophoniques')),
              h('tr', {},
                h('td', {}, `Météo d’usage anonyme : date de dernière connexion, version de l’app (${APP_VERSION}), type d’appareil`),
                h('td', {}, 'Les enregistrements vocaux de l’enfant et des parents')),
              h('tr', {},
                h('td', {}, 'Boîte de réception des retours bêta : bugs signalés et suggestions écrites depuis ce téléphone'),
                h('td', {}, 'Les notes cliniques personnelles des parents, de l’AVS et de l’orthophoniste'))))),
      ],
    });

    // 6. Phrase de passe de cette console.
    const newKeyIn = h('input', { type: 'password', autocomplete: 'new-password', placeholder: `Nouvelle phrase de passe (${MIN_MASTER_KEY_LENGTH} caractères minimum)`, 'aria-label': 'Nouvelle phrase de passe' });
    const keyNote = h('p', { class: 'ac-error', role: 'status', 'aria-live': 'polite' });
    const changeKey = async () => {
      const value = newKeyIn.value.trim();
      if (value.length < MIN_MASTER_KEY_LENGTH) { keyNote.textContent = `Au moins ${MIN_MASTER_KEY_LENGTH} caractères.`; return; }
      try {
        await db.setSetting('superAdminKeyHash', await sha256Hex(value));
      } catch (err) {
        keyNote.textContent = 'Enregistrement impossible : le stockage du téléphone refuse l’écriture.';
        logDiagnostic(LOG_TYPES.STORAGE_QUOTA, `admin_key_save_failed:${(err && err.name) || 'Error'}`, { module: 'admin-beta.js:changeKey', sev: 'warn' });
        return;
      }
      newKeyIn.value = '';
      keyNote.textContent = 'Nouvelle phrase de passe enregistrée sur ce téléphone. L’ancienne ne marche plus ici.';
    };
    const keyCard = adminDetails({
      title: 'Phrase de passe de cette console',
      children: [
        h('p', { class: 'note' }, 'Elle protège seulement l’accès à cette console sur cet appareil. Elle n’est jamais écrite dans le code et ne peut pas être retrouvée.'),
        h('label', { class: 'pro-field' }, 'Changer la phrase de passe', newKeyIn),
        h('button', { type: 'button', class: 'pro-btn pro-btn--ghost', onclick: changeKey }, 'Enregistrer la nouvelle phrase'),
        keyNote,
      ],
    });

    container.replaceChildren(
      adminHead({
        title: 'Administration',
        sub: `Cohorte d’essai · ${today}`,
        onBack: leave,
        actions: [
          adminIconButton('refresh', 'Actualiser les invitations', () => { openConsole(); }),
          adminIconButton('lock', 'Verrouiller la console', () => { superAdminUnlocked = false; gateAttempts = 0; paintGate(); }),
        ],
      }),
      problem ? adminScopeBanner(problem, 'warn') : null,
      kpis,
      adminQuotaLine({ active, max: MAX_BETA_FAMILIES }),
      invitesCard,
      adminScopeBanner('Aucun identifiant d’enfant, aucune donnée de santé dans cette console. Seulement des accès, des versions et des retours de ce téléphone.'),
      feedbackCard,
      zeroKnowledge,
      keyCard,
    );
    paintInviteList();
  };

  const checkUnlocked = async () => {
    let hasKey = false;
    try {
      hasKey = Boolean(await db.getSetting('superAdminKeyHash'));
    } catch (err) {
      journal('key_check', err);
    }
    gateMode = hasKey ? 'unlock' : 'setup';
    if (superAdminUnlocked && hasKey) {
      await openConsole();
      return;
    }
    paintGate();
  };

  checkUnlocked();
  return container;
}

