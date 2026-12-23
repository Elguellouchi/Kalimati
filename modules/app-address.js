// app-address.js — adresse de l'application pour les liens d'invitation, d'équipe et le lien magique.
// Lot Vercel (aperçu) : l'application peut tourner ailleurs que sur GitHub Pages
// (aperçu Vercel, future adresse). Les données d'une famille restent liées à l'adresse
// où elle a ouvert Kalimati : un lien doit donc renvoyer vers la MÊME adresse,
// sinon la personne invitée arrive dans une appli vide.
// Sur GitHub Pages (ou sans adresse connue, comme dans les tests), les liens restent
// exactement ceux d'avant : https://elguellouchi.github.io/Kalimati/ (et /essai/).
// Dans l'application installée depuis un store, l'adresse interne (https://localhost, capacitor://localhost)
// n'existe que dans ce téléphone : un lien envoyé part vers l'adresse publique (Lot AL, A05-28).
// API exportée : GITHUB_PAGES_BASE, PUBLIC_APP_BASE, appBaseUrl({ trial }).
// Aucune requête réseau : lecture seule de location.

export const GITHUB_PAGES_ORIGIN = 'https://elguellouchi.github.io';
export const GITHUB_PAGES_BASE = `${GITHUB_PAGES_ORIGIN}/Kalimati/`;
export const PUBLIC_APP_BASE = 'https://app.kalimati.ma/';

// Vrai dans la coque Android ou iPhone. Un serveur de test local a toujours un port (http://localhost:4173).
function insideStoreApp(origin) {
  return Boolean(globalThis.Capacitor?.isNativePlatform?.()) || /^(?:https?|capacitor|ionic):\/\/localhost$/.test(origin);
}

// Racine de l'application sur l'adresse actuelle (le dossier qui contient index.html,
// sans le sous-dossier /essai/). Renvoie '' si l'adresse est inconnue ou GitHub Pages.
function currentRoot() {
  const loc = typeof location !== 'undefined' ? location : null;
  const origin = loc && typeof loc.origin === 'string' ? loc.origin : '';
  if (insideStoreApp(origin)) return PUBLIC_APP_BASE;
  if (!/^https?:\/\//.test(origin) || origin === GITHUB_PAGES_ORIGIN) return '';
  let path = String(loc.pathname || '/');
  path = path.replace(/[^/]*$/, ''); // retire « index.html » éventuel
  path = path.replace(/(^|\/)essai\/$/, '$1'); // la racine, sans /essai/
  if (!path.startsWith('/')) path = `/${path}`;
  return `${origin}${path}`;
}

// trial = true : lien vers la version d'essai (/essai/) de la même adresse.
export function appBaseUrl({ trial = false } = {}) {
  const root = currentRoot() || GITHUB_PAGES_BASE;
  return trial ? `${root}essai/` : root;
}
