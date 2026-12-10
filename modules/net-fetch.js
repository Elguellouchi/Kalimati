// net-fetch.js — fetch avec délai maximum et annulation (LCode-18).
// v10.62 : tout appel réseau du code applicatif passe par ici : aucun téléchargement ne reste en attente sans fin.
// Dépendances : aucune.
// API exportée : fetchWithTimeout.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant décide de journaliser).
// Tests : couvert indirectement par les e2e réseau (ARASAAC, hors ligne).
const DEFAULT_TIMEOUT_MS = 10000;

export async function fetchWithTimeout(url, options = {}, ms = DEFAULT_TIMEOUT_MS) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  // Lot K ter : l'appelant peut annuler son téléchargement (préchargement de fond arrêté
  // quand un enfant touche une catégorie). Le délai maximum reste garanti dans tous les cas.
  const outer = options.signal || null;
  let relay = null;
  if (outer && controller) {
    relay = () => { try { controller.abort(); } catch { return; } };
    if (outer.aborted) relay();
    else outer.addEventListener('abort', relay, { once: true });
  }
  let timer = 0;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => {
      if (controller) controller.abort();
      reject(new Error('fetch_timeout'));
    }, ms);
  });
  try {
    return await Promise.race([
      fetch(url, { ...options, ...(controller ? { signal: controller.signal } : {}) }),
      limit,
    ]);
  } finally {
    clearTimeout(timer);
    if (outer && relay) outer.removeEventListener('abort', relay);
  }
}
