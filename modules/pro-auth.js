// pro-auth.js — Connexion des professionnels de santé (Supabase Auth email + mot de passe).
// Lot Pro. Dépendances : db.js ; cloud-sync.js, network-policy.js et error-log.js chargés à la demande.
// API exportée : PRO_SESSION_KEY, PRO_ROLES, cleanProRole, proSignIn, proSignUp, proSignOut,
//   loadProSession, getProSession, proAccessToken, proAuthHeaders, proEmail, proIsSignedIn,
//   proGuard, PRO_LICENSE_RE, proLicenseProblem.
// État partagé : aucun state.* ; session gardée dans les réglages IndexedDB (jamais localStorage).
// Journal : LOG_TYPES.JS_RUNTIME (échecs d'authentification, sans email ni mot de passe).
// Tests : tools/test-pro-backend.mjs, tools/test-lot-al-a05.mjs.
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

const SESSION_EXPIRED = 'Session expirée : reconnectez-vous.';
// Lot AL (A05-13, A05-14) : une erreur déjà écrite pour le praticien est marquée « lisible » ; elle n'est plus
// jamais remplacée par « Impossible de joindre le serveur » parce qu'un filtre ne la connaissait pas.
const readable = (message, extra = {}) => Object.assign(new Error(message), { lisible: true, ...extra });

// Codes stables du serveur de connexion : ils disent la vraie raison, le statut seul ne suffit pas.
const AUTH_CODE_MESSAGES = {
  email_not_confirmed: 'Confirmez d’abord votre email : ouvrez le lien reçu, puis reconnectez-vous.',
  user_already_exists: 'Un compte existe déjà avec cet email. Connectez-vous.',
  email_exists: 'Un compte existe déjà avec cet email. Connectez-vous.',
};

// Message court et neutre : jamais de détail technique ni d'email dans l'interface.
export function authErrorFor(status, code = '', kind = 'connexion') {
  if (Object.hasOwn(AUTH_CODE_MESSAGES, code)) return AUTH_CODE_MESSAGES[code];
  if (kind === 'session' && [400, 401, 403].includes(status)) return SESSION_EXPIRED;
  if (kind === 'inscription') {
    if (status === 400 || status === 401) return 'Email invalide ou mot de passe trop court (6 caractères minimum).';
    // A05-35 : un refus du numéro par le serveur arrive ici en erreur 500, sans détail.
    if (status === 500) return 'Inscription refusée par le serveur. Vérifiez votre numéro professionnel, puis réessayez.';
  }
  if (status === 400 || status === 401) return 'Email ou mot de passe incorrect.';
  if (status === 422) return 'Email invalide ou mot de passe trop court (6 caractères minimum).';
  if (status === 429) return 'Trop de tentatives. Réessayez dans quelques minutes.';
  if (status >= 500) return 'Le serveur ne répond pas pour le moment. Réessayez plus tard.';
  return `Connexion impossible (code ${status}).`;
}

async function authFetch(path, body, kind) {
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
      },
      body: JSON.stringify(body),
      ...(ctrl ? { signal: ctrl.signal } : {}),
    });
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (!response.ok) {
      void journal(`pro_auth_failed_${response.status}`);
      const code = [json?.error_code, json?.code].find((value) => typeof value === 'string') || '';
      throw readable(authErrorFor(response.status, code, kind), { status: response.status });
    }
    return json || {};
  } catch (err) {
    if (err?.name === 'AbortError') {
      void journal('pro_auth_timeout');
      throw new Error('Le serveur ne répond pas (délai dépassé). Réessayez plus tard.', { cause: err });
    }
    if (err?.lisible) throw err;
    void journal('pro_auth_network_error');
    throw new Error('Impossible de joindre le serveur. Vérifiez la connexion internet.', { cause: err });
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
// Lot AL (A05-16, A05-17) : `generation` change à chaque connexion ou déconnexion ; une réponse partie avant ne
// rouvre plus la session. `refreshing` : une seule demande de renouvellement à la fois (le jeton ne sert qu'une fois).
let generation = 0;
let refreshing = null;

// Lit la session locale (mémoire puis IndexedDB). Ne fait AUCUNE requête réseau.
export async function loadProSession() {
  if (cached !== undefined) return cached;
  const g = generation;
  let found;
  try {
    const saved = await db.getSetting(PRO_SESSION_KEY);
    found = saved && typeof saved.accessToken === 'string' ? saved : null;
  } catch {
    // Lecture ratée : ce n'est pas « déconnecté ». On relira au prochain toucher.
    void journal('pro_session_read_failed');
    return null;
  }
  // Une connexion ou une déconnexion faite pendant la lecture l'emporte.
  if (cached === undefined && g === generation) cached = found;
  return cached ?? null;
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

export async function proSignIn(email, password) {
  await proGuard();
  const cleanEmail = String(email || '').trim();
  if (!cleanEmail || !String(password || '')) throw new Error('Renseignez votre email et votre mot de passe.');
  const json = await authFetch('/auth/v1/token?grant_type=password', { email: cleanEmail, password: String(password) }, 'connexion');
  const session = sessionFromAuth(json);
  if (!session) throw new Error('Connexion impossible : réponse inattendue du serveur.');
  generation += 1;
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
  }, 'inscription');
  const session = sessionFromAuth(json);
  if (!session) {
    // A05-15 : pour un email déjà pris, le serveur répond « 200 » avec une liste d'identités vide et n'envoie aucun mail.
    const identities = json?.identities ?? json?.user?.identities;
    if (Array.isArray(identities) && identities.length === 0) {
      throw new Error('Cet email a peut-être déjà un compte. Essayez de vous connecter.');
    }
    return { needsEmailConfirmation: true, session: null };
  }
  generation += 1;
  cached = session;
  await saveSession(session);
  return { needsEmailConfirmation: false, session };
}

// Session refusée par le serveur : on la ferme ici aussi, sinon l'écran reste « connecté » avec une session morte.
async function closeExpiredSession(session) {
  // Une autre fenêtre de Kalimati a peut-être déjà renouvelé la session : on prend la sienne, on ne l'efface pas.
  const saved = await db.getSetting(PRO_SESSION_KEY).catch(() => null);
  if (saved?.refreshToken && saved.refreshToken !== session.refreshToken) { cached = saved; return saved; }
  cached = null;
  generation += 1;
  try { await db.deleteSetting(PRO_SESSION_KEY); } catch { void journal('pro_session_clear_failed'); }
  return null;
}

async function refreshSession(session) {
  const g = generation;
  let json;
  try {
    if (!session.refreshToken) throw readable(SESSION_EXPIRED, { status: 401 });
    json = await authFetch('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refreshToken }, 'session');
  } catch (err) {
    if (g === generation && [400, 401, 403].includes(err?.status)) {
      const other = await closeExpiredSession(session);
      if (other && Date.now() < other.expiresAt - EXPIRY_MARGIN_MS) return other.accessToken;
    }
    throw err;
  }
  // « Se déconnecter » touché pendant l'attente : le nouveau jeton n'est ni gardé ni utilisé.
  const closed = () => { if (g !== generation) throw new Error('Session fermée : reconnectez-vous.'); };
  closed();
  const next = sessionFromAuth(json);
  if (!next) throw new Error(SESSION_EXPIRED);
  next.email = next.email || session.email;
  next.role = next.role || session.role || '';
  cached = next;
  await saveSession(next);
  closed();
  return next.accessToken;
}

// Renouvelle les jetons avant expiration (le refresh token reste sur l'appareil).
export async function proAccessToken({ force = false } = {}) {
  await proGuard();
  const session = await loadProSession();
  if (!session?.accessToken) throw new Error('Connectez-vous à l’Espace Pro Cloud.');
  if (!force && Date.now() < session.expiresAt - EXPIRY_MARGIN_MS) return session.accessToken;
  refreshing ??= refreshSession(session).finally(() => { refreshing = null; });
  return refreshing;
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

// Rend false si la session n'a pas pu être retirée du téléphone (elle reviendrait au prochain démarrage).
export async function proSignOut() {
  const session = await loadProSession();
  generation += 1;
  cached = null;
  let cleared = true;
  try {
    await db.deleteSetting(PRO_SESSION_KEY);
  } catch {
    cleared = false;
    void journal('pro_signout_clear_failed');
  }
  // A05-18 : le serveur est prévenu à part, sans faire attendre l'écran, pour CET appareil seulement (scope=local),
  // et jamais hors Mode équipe ni en version d'essai : dans ces modes, rien ne part.
  if (session?.accessToken) void tellServerSignedOut(session.accessToken);
  return cleared;
}

async function tellServerSignedOut(accessToken) {
  try {
    const { isTeamMode } = await import('./network-policy.js');
    if (trialNow() || !isTeamMode()) return;
    const { DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_PUBLISHABLE_KEY } = await supabaseConfig();
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl?.abort(), AUTH_TIMEOUT_MS);
    try {
      await fetch(`${DEFAULT_SUPABASE_URL.replace(/\/$/, '')}/auth/v1/logout?scope=local`, {
        method: 'POST',
        headers: { apikey: DEFAULT_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${accessToken}` },
        ...(ctrl ? { signal: ctrl.signal } : {}),
      });
    } finally { clearTimeout(timer); }
  } catch {
    void journal('pro_signout_server_unreachable', 'info');
  }
}
