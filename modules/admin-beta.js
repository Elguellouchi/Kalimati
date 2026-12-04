// Fichier : modules/admin-beta.js
// Rôle : console Super-Admin Bêta (100 familles), invitations et météo d'usage anonyme, chiffrement familial AES-GCM.
// Version : v10.62 (Lot 17) — écrans d'invitation, assistant et sauvegarde déplacés dans admin-files.js.
// Dépendances : db.js, util.js, aba.js, languages.js, speech.js, data.js, morphology.js, grid-layout.js, version.js, error-log.js.
// API exportée : detectDeviceType, generateFamilyKey, encryptPayload, decryptPayload, getBetaInvites, saveBetaInvites, getBetaFeedback, addBetaFeedback, buildInviteUrl, buildTeamUrl, buildWhatsAppInviteLink, buildWhatsAppTeamLink, randomSuffix, createBetaInvite, activateInviteCode, adminSummaryCard, superAdminScreen.
// État partagé : aucun state.* ; réglages IndexedDB (invitations, retours, clé familiale).
// Journal : LOG_TYPES.JS_RUNTIME (copie du presse-papiers). Tests : tools/test-voice-cache.mjs, tools/test-version.mjs.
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
import './storage.js';
export { APP_VERSION };
const isTrial = () => KalimatiStorage.isTrial();
export const BASE_APP_URL = isTrial()
  ? 'https://elguellouchi.github.io/Kalimati/essai/'
  : 'https://elguellouchi.github.io/Kalimati/';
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
export function superAdminScreen(nav) {
  const container = h('div', { class: 'screen stack' });
  let filterStatus = 'all';
  let searchQuery = '';
  let lastCreatedInvite = null;

  const checkUnlocked = async () => {
    const unlocked = superAdminUnlocked;
    const hasKey = Boolean(await db.getSetting('superAdminKeyHash'));
    if (unlocked && hasKey) {
      await renderConsole();
    } else {
      await renderLogin();
    }
  };

  // Retour : le tableau de bord seulement si le mode parent est ouvert, sinon l'accueil.
  const leave = () => {
    if (document.body.classList.contains('parent')) nav.openScreen(() => import('./dashboard.js').then((m) => m.dashboardScreen(nav)));
    else window.location.href = window.location.pathname;
  };

  const renderLogin = async () => {
    const savedHash = await db.getSetting('superAdminKeyHash');
    if (!savedHash) { renderFirstSetup(); return; }

    const keyInput = h('input', {
      type: 'password',
      placeholder: 'Clé maître Super-Admin',
      value: '',
      autocomplete: 'current-password',
    });
    const err = h('p', { class: 'note err-text' });

    const unlock = async () => {
      const typed = await sha256Hex(keyInput.value);
      if (typed === savedHash) {
        superAdminUnlocked = true;
        renderConsole();
      } else {
        err.textContent = 'Clé maître administrateur incorrecte.';
      }
    };

    container.replaceChildren(
      h('div', { class: 'row spread' },
        h('h2', {}, '🛡️ Console Super-Admin Kalimati'),
        btn('⬅ Retour', leave, 'ghost')),
      h('section', { class: 'card-box stack' },
        h('h3', {}, '🔑 Console Super-Admin de ce téléphone'),
        h('p', { class: 'note' }, 'Cet espace sert à générer les liens d’invitation de la Bêta et à suivre la météo d’usage anonyme des familles.'),
        h('p', { class: 'note' }, 'La clé maître est choisie sur ce téléphone au premier accès. Aucune empreinte n’est publiée dans le code de l’application.'),
        h('label', { class: 'field' }, 'Clé Maître Super-Admin', keyInput),
        err,
        h('div', { class: 'row wrap' },
          btn('🔓 Déverrouiller la Console Super-Admin', unlock, 'primary'),
          )),
    );
  };

  // Premier accès : l'administrateur choisit lui-même la clé. Elle n'existe nulle part ailleurs.
  const renderFirstSetup = () => {
    const first = h('input', { type: 'password', placeholder: `Nouvelle clé maître (${MIN_MASTER_KEY_LENGTH} caractères minimum)`, autocomplete: 'new-password' });
    const second = h('input', { type: 'password', placeholder: 'Recopier la clé maître', autocomplete: 'new-password' });
    const err = h('p', { class: 'note err-text' });
    const save = async () => {
      const value = first.value.trim();
      if (value.length < MIN_MASTER_KEY_LENGTH) { err.textContent = `Au moins ${MIN_MASTER_KEY_LENGTH} caractères.`; first.focus(); return; }
      if (value !== second.value.trim()) { err.textContent = 'Les deux clés ne sont pas identiques.'; second.focus(); return; }
      await db.setSetting('superAdminKeyHash', await sha256Hex(value));
      first.value = ''; second.value = '';
      superAdminUnlocked = true;
      await renderConsole();
    };
    container.replaceChildren(
      h('div', { class: 'row spread' },
        h('h2', {}, '🛡️ Console Super-Admin Kalimati'),
        btn('⬅ Retour', leave, 'ghost')),
      h('section', { class: 'card-box stack' },
        h('h3', {}, '🔑 Première fois sur ce téléphone : choisir la clé maître'),
        h('p', { class: 'note' }, 'Cette clé protège seulement l’accès à la console sur cet appareil. Elle n’est pas publiée dans le code et ne peut pas être retrouvée : notez-la en lieu sûr.'),
        h('label', { class: 'field' }, 'Clé maître', first),
        h('label', { class: 'field' }, 'Confirmer la clé', second),
        err,
        h('div', { class: 'row wrap' },
          btn('💾 Enregistrer la clé et ouvrir la console', save, 'primary'))),
    );
  };

  const renderConsole = async () => {
    const invites = await getBetaInvites();
    const feedbacks = await getBetaFeedback();
    const activeCount = invites.filter((i) => i.status === 'active').length;
    const pendingCount = invites.filter((i) => i.status === 'pending').length;
    const suspendedCount = invites.filter((i) => i.status === 'suspended').length;
    const totalDevices = invites.reduce((acc, i) => acc + (i.usedDevices || 0), 0);
    const unreadFb = feedbacks.filter((f) => !f.resolved).length;

    // 1. Création en 10 secondes
    const labelInput = h('input', {
      placeholder: 'Ex. Famille référée #12, ou prénom du parent…',
      maxlength: 70,
    });
    const quotaSelect = h('select', {},
      h('option', { value: '3', selected: 'selected' }, '3 appareils (Papa + Maman + AVS)'),
      h('option', { value: '2' }, '2 appareils (Papa + Maman)'),
      h('option', { value: '4' }, '4 appareils (Famille + AVS + Orthophoniste)'),
      h('option', { value: '5' }, '5 appareils (Équipe complète)'),
      h('option', { value: '1' }, '1 appareil unique'));

    const handleCreateInvite = async () => {
      const created = await createBetaInvite({
        label: labelInput.value.trim() || `Famille référée #${invites.length + 1}`,
        maxDevices: Number(quotaSelect.value) || 3,
      });
      lastCreatedInvite = created;
      await renderConsole();
    };

    // Carte du lien magique fraîchement généré
    const highlightCard = lastCreatedInvite ? (() => {
      const url = buildInviteUrl(lastCreatedInvite.code);
      const waHref = buildWhatsAppInviteLink(lastCreatedInvite);
      const copyNote = h('span', { class: 'note' });
      return h('div', { class: 'invite-result-card highlight' },
        
        h('div', { class: 'stack' },
          h('div', { class: 'row spread wrap' },
            h('strong', {}, `✨ Lien magique prêt : ${lastCreatedInvite.label}`),
            h('span', { class: 'status-pill pending' }, `Code ${lastCreatedInvite.code} · ${lastCreatedInvite.maxDevices} appareils`)),
          h('code', { class: 'magic-url' }, url),
          h('div', { class: 'row wrap' },
            h('a', { class: 'btn primary', href: waHref, target: '_blank', rel: 'noopener' }, '📲 Envoyer sur WhatsApp (1 tap)'),
            btn('📋 Copier le lien magique', async () => {
              try { await navigator.clipboard.writeText(url); copyNote.textContent = 'Lien copié ✅'; } catch { copyNote.textContent = 'Sélectionnez le lien ci-dessus.'; }
            }, 'ghost'),
            btn('🪄 Tester l’ouverture du lien (Setup Wizard)', () => {
              // Import différé : évite le cycle admin-beta ↔ admin-files au chargement.
              import('./admin-files.js').then((m) => m.openSetupWizard({ inviteCode: lastCreatedInvite.code, onDone: renderConsole }));
            }, 'ghost'),
            copyNote)));
    })() : null;

    // 2. Filtrage de la liste des invitations
    const filteredInvites = invites.filter((inv) => {
      if (filterStatus !== 'all' && inv.status !== filterStatus) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return inv.code.toLowerCase().includes(q) || (inv.label || '').toLowerCase().includes(q) || (inv.deviceType || '').toLowerCase().includes(q);
      }
      return true;
    });

    const exportInvitesCsv = () => {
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
      const a = h('a', { href: URL.createObjectURL(blob), download: `kalimati-invitations-beta-${dayKey()}.csv` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };

    // 3. Tableau de garantie Zero-Knowledge (Ce que vous pilotez vs Ce qui reste 100 % privé)
    const zeroKnowledgeTable = h('section', { class: 'card-box' },
      h('h3', {}, '🔐 Ce que la console voit, et ce qu’elle ne voit pas'),
      h('p', { class: 'note' }, 'Important : cette console ne voit que les invitations et les retours créés sur CE téléphone. Elle ne reçoit rien des autres familles.'),
      h('div', { class: 'scatter-wrap' },
        h('table', { class: 'scatter-table zk-table' },
          h('thead', {},
            h('tr', {},
              h('th', {}, '✅ Ce que vous pouvez piloter (Console Super-Admin)'),
              h('th', {}, '🔒 Ce qui reste dans le téléphone de la famille'))),
          h('tbody', {},
            h('tr', {},
              h('td', {}, `Compteur (sur ce téléphone) : ${activeCount} / ${MAX_BETA_FAMILIES} invitations activées`),
              h('td', {}, 'Le prénom réel, les vraies photos et les vidéos de l’enfant')),
            h('tr', {},
              h('td', {}, 'Gestion des accès : créer, prolonger (+1 appareil), suspendre ou réinitialiser un lien si un parent change de téléphone'),
              h('td', {}, 'Le détail des essais ABA, du journal ABC et des bilans orthophoniques')),
            h('tr', {},
              h('td', {}, `Météo d’usage anonyme : date de dernière connexion, version de l’app (${APP_VERSION}), type d’appareil (iOS/Android)`),
              h('td', {}, 'Les enregistrements vocaux de l’enfant et des parents (Français / Darija)')),
            h('tr', {},
              h('td', {}, 'Boîte de réception des retours Bêta : bugs signalés et suggestions envoyées par les 100 familles ou leurs thérapeutes'),
              h('td', {}, 'Les notes cliniques personnelles des parents, de l’AVS et de l’orthophoniste'))))));

    // 4. Clé maître locale (aucune empreinte publiée dans le code)
    const newKeyIn = h('input', { type: 'password', autocomplete: 'new-password', placeholder: `Nouvelle clé maître (${MIN_MASTER_KEY_LENGTH} caractères minimum)` });
    const keyNote = h('span', { class: 'note' });

    container.replaceChildren(
      h('div', { class: 'row spread wrap' },
        h('h2', {}, '🛡️ Console Super-Admin · Bêta 100 Familles'),
        h('div', { class: 'row wrap' },
          btn('📥 Exporter CSV des invitations', exportInvitesCsv, 'ghost tiny'),
          btn('🔒 Verrouiller Console', () => { superAdminUnlocked = false; renderLogin(); }, 'ghost tiny'))),

      // Compteurs temps réel
      h('section', { class: 'card-box kpi-block' },
        h('h3', {}, `📊 Compteur Bêta sur ce téléphone (${activeCount} / ${MAX_BETA_FAMILIES})`),
        h('div', { class: 'kpis ortho-kpis' },
          h('div', { class: 'kpi' }, h('strong', {}, `${activeCount} / ${MAX_BETA_FAMILIES}`), h('span', {}, 'Invitations activées ✅')),
          h('div', { class: 'kpi' }, h('strong', {}, String(pendingCount)), h('span', {}, 'En attente d’ouverture ⏳')),
          h('div', { class: 'kpi' }, h('strong', {}, String(totalDevices)), h('span', {}, 'Appareils actifs (iOS/Android)')),
          h('div', { class: 'kpi' }, h('strong', {}, `${unreadFb} / ${feedbacks.length}`), h('span', {}, 'Retours Bêta non lus 💡'))),
        h('div', { class: 'progress-bar big' }, h('span', { style: { width: `${Math.min(100, Math.round((activeCount / MAX_BETA_FAMILIES) * 100))}%` } }))),

      // Création d'invitation en 10 secondes
      h('section', { class: 'card-box stack' },
        h('h3', {}, '➕ Nouvelle invitation Bêta (Création en 10 secondes)'),
        h('div', { class: 'wizard-grid-2' },
          h('label', { class: 'field' }, 'Repère pour vous (ex. « Famille référée #12 »)', labelInput),
          h('label', { class: 'field' }, 'Quota d’appareils autorisés', quotaSelect)),
        h('div', { class: 'row wrap' },
          btn('➕ Générer le lien d’invitation magique', handleCreateInvite, 'primary')),
        highlightCard),

      // Gestion des accès & Météo d'usage anonyme
      h('section', { class: 'card-box stack' },
        h('div', { class: 'row spread wrap' },
          h('h3', {}, `🎟️ Gestion des accès & Météo d’usage anonyme (${filteredInvites.length})`),
          h('div', { class: 'row wrap' },
            ...[
              ['all', `Toutes (${invites.length})`],
              ['active', `Activées ✅ (${activeCount})`],
              ['pending', `En attente ⏳ (${pendingCount})`],
              ['suspended', `Suspendues ⛔ (${suspendedCount})`],
            ].map(([st, lbl]) => h('button', {
              type: 'button',
              class: `pill-btn${filterStatus === st ? ' active' : ''}`,
              onclick: () => { filterStatus = st; renderConsole(); },
            }, lbl)))),
        h('input', {
          placeholder: '🔍 Rechercher un code (ex. KALI-012) ou un repère (ex. #12)…',
          value: searchQuery,
          oninput: (e) => { searchQuery = e.target.value; renderConsole(); },
        }),
        h('div', { class: 'stack' }, filteredInvites.map((inv) => {
          const url = buildInviteUrl(inv.code);
          const waHref = buildWhatsAppInviteLink(inv);
          const qrHolder = h('div', { hidden: true });
          const statusBadge = inv.status === 'active'
            ? h('span', { class: 'status-pill ok' }, 'Activé ✅')
            : inv.status === 'suspended'
              ? h('span', { class: 'status-pill low' }, 'Suspendu ⛔')
              : h('span', { class: 'status-pill pending' }, 'En attente ⏳');

          const lastSeenText = inv.lastSeen
            ? new Date(inv.lastSeen).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
            : 'Jamais connecté';

          return h('div', { class: 'admin-invite-row stack' },
            h('div', { class: 'row spread wrap' },
              h('div', {},
                h('strong', {}, `${inv.code} — ${inv.label}`),
                h('p', { class: 'note' }, `📱 Appareils : ${inv.usedDevices || 0} / ${inv.maxDevices} · 🌤️ Dernière connexion : ${lastSeenText} · Version : ${inv.appVersion || '—'} · Appareil : ${inv.deviceType || '—'}`),
                (inv.teamLinks && inv.teamLinks.length)
                  ? h('p', { class: 'note' }, `🤝 Sous-liens équipe générés par le parent : ${inv.teamLinks.map((t) => `${t.role} (${t.code})`).join(', ')}`)
                  : null),
              statusBadge),
            h('div', { class: 'row wrap' },
              h('a', { class: 'btn primary tiny', href: waHref, target: '_blank', rel: 'noopener' }, '📲 WhatsApp'),
              btn('📋 Copier lien', async (e) => {
                try { await navigator.clipboard.writeText(url); e.target.textContent = 'Copié ✅'; } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'clipboard_copy_failed', { module: 'admin-beta.js:renderConsole', sev: 'warn' }); }
              }, 'ghost tiny'),
              btn('➕ +1 appareil', async () => {
                inv.maxDevices = (inv.maxDevices || 3) + 1;
                await saveBetaInvites(invites);
                await renderConsole();
              }, 'ghost tiny'),
              btn('🔄 Réinitialiser téléphone', async () => {
                inv.usedDevices = 0;
                inv.deviceType = 'Réinitialisé (prêt pour nouveau téléphone)';
                await saveBetaInvites(invites);
                await renderConsole();
              }, 'ghost tiny'),
              btn(inv.status === 'suspended' ? '▶️ Réactiver' : '⛔ Suspendre', async () => {
                inv.status = inv.status === 'suspended' ? (inv.activatedAt ? 'active' : 'pending') : 'suspended';
                await saveBetaInvites(invites);
                await renderConsole();
              }, 'ghost tiny'),
              btn('🗑️', async () => {
                if (!window.confirm(`Supprimer l’invitation ${inv.code} (${inv.label}) ?`)) return;
                await saveBetaInvites(invites.filter((x) => x.code !== inv.code));
                await renderConsole();
              }, 'ghost tiny')),
            qrHolder);
        }))),

      // Boîte de réception des retours Bêta
      h('section', { class: 'card-box stack' },
        h('h3', {}, `📬 Boîte de réception des retours Bêta (${feedbacks.length})`),
        feedbacks.length === 0
          ? h('p', { class: 'note' }, 'Aucun retour ou bug signalé pour le moment.')
          : feedbacks.map((fb) => h('div', { class: 'admin-invite-row row spread wrap' },
            h('div', {},
              h('strong', {}, `${fb.category} · Code ${fb.inviteCode} (${fb.role})`),
              h('p', {}, fb.message),
              h('small', { class: 'note' }, `${new Date(fb.createdAt).toLocaleString('fr-FR')} · ${fb.deviceType} · ${fb.appVersion}`)),
            btn(fb.resolved ? '✅ Traité' : 'Marquer traité', async () => {
              fb.resolved = !fb.resolved;
              await db.setSetting('betaFeedback', feedbacks);
              await renderConsole();
            }, fb.resolved ? 'ghost tiny' : 'primary tiny')))),

      // Tableau Zero-Knowledge
      zeroKnowledgeTable,

      // Clé maître locale
      h('details', { class: 'card-box' },
        h('summary', {}, '🔐 Clé maître de cette console (ce téléphone)'),
        h('div', { class: 'stack' },
          h('p', { class: 'note' }, 'La clé maître protège seulement l’accès à cette console sur cet appareil. Elle n’est jamais écrite dans le code et ne peut pas être retrouvée : notez-la en lieu sûr.'),
          h('label', { class: 'field' }, 'Changer la clé maître', newKeyIn),
          h('div', { class: 'row wrap' },
            btn('Enregistrer la nouvelle clé', async () => {
              if (newKeyIn.value.trim().length < MIN_MASTER_KEY_LENGTH) { keyNote.textContent = `Au moins ${MIN_MASTER_KEY_LENGTH} caractères.`; return; }
              await db.setSetting('superAdminKeyHash', await sha256Hex(newKeyIn.value));
              newKeyIn.value = '';
              keyNote.textContent = 'Nouvelle clé enregistrée sur ce téléphone ✅ L’ancienne ne marche plus ici.';
            }, 'primary'),
            keyNote))),
    );
  };

  checkUnlocked();
  return container;
}
