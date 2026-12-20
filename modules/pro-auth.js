// pro-auth.js — Connexion des professionnels de santé (Supabase Auth email + mot de passe).
// Lot Pro. Dépendances : db.js ; cloud-sync.js, network-policy.js et error-log.js chargés à la demande.
// API exportée : PRO_SESSION_KEY, PRO_ROLES, cleanProRole, proSignIn, proSignUp, proSignOut,
//   loadProSession, getProSession, proAccessToken, proAuthHeaders, proEmail, proIsSignedIn,
//   proSessionProblem, proGuard, PRO_LICENSE_RE, proLicenseProblem.
// État partagé : aucun state.* ; session gardée dans les réglages IndexedDB (jamais localStorage).
// Journal : LOG_TYPES.JS_RUNTIME (échecs d'authentification, sans email ni mot de passe).
// Tests : tools/test-pro-backend.mjs.
//
// Règles :
// - l'Espace Pro Cloud exige le « Mode équipe » (sinon rien ne part) ;
// - la version d'essai (/essai/) est toujours refusée ;
// - la confirmation d'email est obligatoire ; le profil serveur est créé par le trigger
//   auth.users (status pending), jamais par ce client ;
// - le numéro RPPS / n° d'ordre / INPE est obligatoire à l'inscription (8 à 20 chiffres) ;
// - l'email sert UNIQUEMENT à l'authentification : il n'est jamais transmis aux écrans enfants,
//   ni aux fiches, ni aux agrégats d'administration ;
// - la session (jetons) reste sur cet appareil, dans IndexedDB — pas dans localStorage ;
// - aucune erreur brute du serveur n'est journalisée : seulement un code de statut.

import * as db from '../db.js';

export const PRO_SESSION_KEY = 'proAuthSession';
const AUTH_TIMEOUT_MS = 12000;
const EXPIRY_MARGIN_MS = 60000;

// Numéro d'identification professionnelle (RPPS, n° d'ordre ou INPE) : 8 à 20 chiffres.
// Obligatoire à l'inscription ; le serveur re-vérifie le même format via le trigger.
export const PRO_LICENSE_RE = /^[0-9]{8,20}$/;

// Lot AA (L AA-08) : trois rôles praticiens acceptés, jamais « admin » depuis le client.
export const PRO_ROLES = ['orthophoniste', 'pedopsychiatre', 'psychologue'];
export function cleanProRole(value) {
  const role = String(value || '').trim().toLowerCase();
  return PRO_ROLES.includes(role) ? role : 'orthophoniste';
}

export function proLicenseProblem(value) {
  const clean = String(value || '').replace(/[\s-]/g, '');
  if (!clean) return 'Renseignez votre numéro RPPS, n° d’ordre ou INPE (8 à 20 chiffres).';
  if (!PRO_LICENSE_RE.test(clean)) return 'Numéro professionnel invalide : 8 à 20 chiffres attendus.';
  return '';
}

export const PRO_TRIAL_MESSAGE = 'Version d’essai : synchronisation et cohorte désactivées. Les données restent sur cet appareil.';

// Journal chargé à la demande : error-log.js importe util.js (DOM) ; ce module doit rester
// importable dans un test Node sans navigateur.
const journal = (detail, sev = 'warn') => import('./error-log.js')
  .then(({ LOG_TYPES, logDiagnostic }) => logDiagnostic(LOG_TYPES.JS_RUNTIME, detail, { module: 'modules/pro-auth.js', sev }))
  .catch(() => {});

const trialNow = () => {
  try { return Boolean(globalThis.KalimatiStorage?.isTrial?.()); } catch { return false; }
};

// Garde commune : essai refusé, puis « Mode équipe » exigé. Policy réseau chargée à la demande
// (elle aussi importe le DOM via util.js).
export async function proGuard() {
  if (trialNow()) throw new Error(PRO_TRIAL_MESSAGE);
  const { requireTeamMode } = await import('./network-policy.js');
  requireTeamMode('l’Espace Pro Cloud');
}

// Configuration publique chargée à la demande (même URL et clé que la synchro v10.3).
const supabaseConfig = () => import('./cloud-sync.js');

// Message court et neutre : jamais de détail technique ni d'email dans l'interface.
function authErrorFor(status) {
  if (status === 400 || status === 401) return 'Email ou mot de passe incorrect.';
  if (status === 422) return 'Email invalide ou mot de passe trop court (6 caractères minimum).';
  if (status === 429) return 'Trop de tentatives. Réessayez dans quelques minutes.';
  if (status >= 500) return 'Le serveur ne répond pas pour le moment. Réessayez plus tard.';
  return `Connexion impossible (code ${status}).`;
}

async function authFetch(path, body, extraHeaders = {}) {
  const { DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_PUBLISHABLE_KEY } = await supabaseConfig();
  const baseUrl = DEFAULT_SUPABASE_URL.replace(/\/$/, '');
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), AUTH_TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        apikey: DEFAULT_SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
        ...extraHeaders,
      },
      body: JSON.stringify(body),
      ...(ctrl ? { signal: ctrl.signal } : {}),
    });
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (!response.ok) {
      void journal(`pro_auth_failed_${response.status}`);
      throw new Error(authErrorFor(response.status));
    }
    return json || {};
  } catch (err) {
    if (err?.name === 'AbortError') {
      void journal('pro_auth_timeout');
      throw new Error('Le serveur ne répond pas (délai dépassé). Réessayez plus tard.');
    }
    if (err?.message && /Connexion impossible|incorrect|invalide|Trop de tentatives|ne répond pas/.test(err.message)) throw err;
    void journal('pro_auth_network_error');
    throw new Error('Impossible de joindre le serveur. Vérifiez la connexion internet.');
  } finally {
    clearTimeout(timer);
  }
}

function sessionFromAuth(json) {
  const accessToken = typeof json?.access_token === 'string' ? json.access_token : '';
  if (!accessToken) return null;
  const expiresIn = Number(json.expires_in) || 3600;
  return {
    accessToken,
    refreshToken: typeof json.refresh_token === 'string' ? json.refresh_token : '',
    expiresAt: Date.now() + expiresIn * 1000,
    userId: typeof json.user?.id === 'string' ? json.user.id : '',
    email: typeof json.user?.email === 'string' ? json.user.email : '',
    role: typeof json.user?.user_metadata?.role === 'string' ? json.user.user_metadata.role : '',
  };
}

async function saveSession(session) {
  await db.setSetting(PRO_SESSION_KEY, session);
  return session;
}

let cached = undefined;

// Lit la session locale (mémoire puis IndexedDB). Ne fait AUCUNE requête réseau.
export async function loadProSession() {
  if (cached !== undefined) return cached;
  try {
    const saved = await db.getSetting(PRO_SESSION_KEY);
    cached = saved && typeof saved.accessToken === 'string' ? saved : null;
  } catch {
    cached = null;
  }
  return cached;
}

export const getProSession = loadProSession;

export async function proIsSignedIn() {
  const session = await loadProSession();
  return Boolean(session?.accessToken);
}

// Email de l'adulte connecté (affiché seulement dans l'Espace Pro, jamais dans une fiche).
export async function proEmail() {
  const session = await loadProSession();
  return session?.email || '';
}

// « pb » : '' si la session est utilisable, sinon une phrase courte pour l'écran.
export async function proSessionProblem() {
  const session = await loadProSession();
  if (!session?.accessToken) return 'Connectez-vous à l’Espace Pro Cloud.';
  if (!session.refreshToken && Date.now() >= session.expiresAt - EXPIRY_MARGIN_MS) return 'Session expirée : reconnectez-vous.';
  return '';
}

export async function proSignIn(email, password) {
  await proGuard();
  const cleanEmail = String(email || '').trim();
  if (!cleanEmail || !String(password || '')) throw new Error('Renseignez votre email et votre mot de passe.');
  const json = await authFetch('/auth/v1/token?grant_type=password', { email: cleanEmail, password: String(password) });
  const session = sessionFromAuth(json);
  if (!session) throw new Error('Connexion impossible : réponse inattendue du serveur.');
  cached = session;
  return saveSession(session);
}

// Création de compte. Le profil est créé PAR LE SERVEUR (trigger auth.users) au moment
// de l'inscription : le client n'en crée jamais. La confirmation par email est obligatoire ;
// si le serveur l'exige, aucune session n'est renvoyée et on le dit clairement.
// Le numéro RPPS/INPE part dans les métadonnées, jamais dans un journal.
export async function proSignUp(email, password, profile = {}) {
  await proGuard();
  const cleanEmail = String(email || '').trim();
  if (!cleanEmail || String(password || '').length < 6) {
    throw new Error('Email et mot de passe (6 caractères minimum) sont nécessaires.');
  }
  const licenseProblem = proLicenseProblem(profile.rpps);
  if (licenseProblem) throw new Error(licenseProblem);
  const rpps = String(profile.rpps || '').replace(/[\s-]/g, '');
  const role = cleanProRole(profile.role);
  const specialtyRaw = String(profile.specialty || '').trim().slice(0, 60);
  const specialty = specialtyRaw || (role === 'psychologue' ? 'Psychologue' : '');
  const json = await authFetch('/auth/v1/signup', {
    email: cleanEmail,
    password: String(password),
    data: {
      role,
      rpps,
      ...(specialty ? { specialty } : {}),
    },
  });
  const session = sessionFromAuth(json);
  if (!session) {
    return { needsEmailConfirmation: true, session: null };
  }
  cached = session;
  await saveSession(session);
  return { needsEmailConfirmation: false, session };
}

// Renouvelle les jetons avant expiration (le refresh token reste sur l'appareil).
export async function proAccessToken({ force = false } = {}) {
  await proGuard();
  const session = await loadProSession();
  if (!session?.accessToken) throw new Error('Connectez-vous à l’Espace Pro Cloud.');
  if (!force && Date.now() < session.expiresAt - EXPIRY_MARGIN_MS) return session.accessToken;
  if (!session.refreshToken) throw new Error('Session expirée : reconnectez-vous.');

  const json = await authFetch('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refreshToken });
  const next = sessionFromAuth(json);
  if (!next) throw new Error('Session expirée : reconnectez-vous.');
  next.email = next.email || session.email;
  cached = next;
  await saveSession(next);
  return next.accessToken;
}

// En-têtes REST pour les RPC : clé publique + jeton de l'utilisateur connecté.
export async function proAuthHeaders({ forceRefresh = false } = {}) {
  const { DEFAULT_SUPABASE_PUBLISHABLE_KEY } = await supabaseConfig();
  const token = await proAccessToken({ force: forceRefresh });
  return {
    apikey: DEFAULT_SUPABASE_PUBLISHABLE_KEY,
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export async function proSignOut() {
  const session = await loadProSession();
  cached = null;
  try {
    await db.deleteSetting(PRO_SESSION_KEY);
  } catch {
    void journal('pro_signout_clear_failed');
  }
  // Révocation des jetons côté serveur, sans bloquer la déconnexion locale.
  if (session?.accessToken) {
    try {
      const { DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_PUBLISHABLE_KEY } = await supabaseConfig();
      await fetch(`${DEFAULT_SUPABASE_URL.replace(/\/$/, '')}/auth/v1/logout`, {
        method: 'POST',
        headers: { apikey: DEFAULT_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session.accessToken}` },
      });
    } catch {
      void journal('pro_signout_server_unreachable', 'info');
    }
  }
  return true;
}
