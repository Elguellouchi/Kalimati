// net-fetch.js — fetch avec délai maximum et annulation (LCode-18).
// v10.62 : tout appel réseau du code applicatif passe par ici : aucun téléchargement ne reste en attente sans fin.
// Lot AL (A04-20) : le délai couvre aussi la suite du téléchargement. Avant, il s'arrêtait dès les premiers mots du serveur : un réseau coupé
// au milieu (train, ascenseur) laissait une image, une voix ou la synchro « en cours » pour toujours.
// Dépendances : aucune.
// API exportée : fetchWithTimeout(url, options, ms) : `ms` est le silence le plus long accepté, avant la réponse puis entre deux morceaux. Un
//   téléchargement lent mais qui avance n'est pas coupé. La réponse rendue est déjà lue en entier.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant décide de journaliser).
// Tests : tools/test-lot-al-a04.mjs ; e2e réseau (ARASAAC, hors ligne).
const DEFAULT_TIMEOUT_MS = 10000;
const SANS_CORPS = [204, 205, 304];

// Lit la réponse jusqu'au bout. `course(promesse)` la fait perdre contre le délai, remis à zéro à chaque morceau reçu.
async function lireEnEntier(reponse, course) {
  if (typeof Response === 'undefined' || !(reponse instanceof Response) || !reponse.status || SANS_CORPS.includes(reponse.status)) return reponse;
  const lecteur = reponse.body?.getReader?.();
  let corps;
  if (lecteur) {
    const morceaux = [];
    for (;;) {
      const { done, value } = await course(lecteur.read());
      if (done) break;
      morceaux.push(value);
    }
    corps = new Blob(morceaux, { type: reponse.headers.get('content-type') || '' });
  } else corps = await course(reponse.arrayBuffer());
  return new Response(corps, { status: reponse.status, statusText: reponse.statusText, headers: reponse.headers });
}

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
  const course = (promesse) => {
    clearTimeout(timer);
    return Promise.race([promesse, new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('fetch_timeout'));
        if (controller) controller.abort();
      }, ms);
    })]);
  };
  try {
    return await lireEnEntier(await course(fetch(url, { ...options, ...(controller ? { signal: controller.signal } : {}) })), course);
  } finally {
    clearTimeout(timer);
    if (outer && relay) outer.removeEventListener('abort', relay);
  }
}
