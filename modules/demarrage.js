// demarrage.js — version légère (11.13) : ouvre l'application, et décide seulement QUAND.
// À la première visite, le navigateur demandait un par un les 300 fichiers de l'application, puis le service worker les redemandait pour la copie hors
// ligne. Ici, on attend d'abord cette copie, qui arrive en quelques paquets ; l'application s'ouvre ensuite depuis elle.
// GROUPE vaut « true » seulement sur le site publié avec ses paquets (tools/paquets.mjs l'écrit). Partout ailleurs (application iPhone et Android,
// essais, ancien site), l'application s'ouvre tout de suite, comme avant. Au moindre doute aussi : jamais d'écran vide à cause de cette attente.
// Fichier ordinaire, pas un module : il doit passer avant app.js. Dépendances : aucune. API exportée : aucune. État partagé : aucun.
// Journal erreurs : aucun (l'application n'est pas encore là) ; boot-guard.js montre « Réessayer » après 10 secondes, comme avant.
// Tests : tools/test-demarrage.mjs, tools/e2e/version-legere.spec.mjs.
(() => {
  const GROUPE = false;
  const PREMIER_SIGNE_MS = 8000; // rien n'arrive du tout : le service worker ne marche pas ici
  const SILENCE_MS = 20000; // plus rien n'arrive
  let faite = false;
  const ouvrir = () => {
    if (faite) return;
    faite = true;
    const app = document.createElement('script');
    app.type = 'module';
    app.src = 'app.js';
    document.body.appendChild(app);
  };

  const ouvriers = navigator.serviceWorker;
  if (!GROUPE || !ouvriers || ouvriers.controller || !window.caches || window.Capacitor || navigator.onLine === false) { ouvrir(); return; }

  // La copie est prête et répond. Le site a pu changer entre cette page et ses paquets : la page se relit alors, pour ne jamais mélanger deux versions.
  ouvriers.addEventListener('controllerchange', async () => {
    if (faite) return;
    const garde = await window.caches.match('./').catch(() => null);
    const copie = garde && /name="kalimati-version" content="([^"]+)"/.exec(await garde.text());
    if (faite) return;
    if (copie && copie[1] !== document.querySelector('meta[name="kalimati-version"]').content) { faite = true; window.location.reload(); return; }
    ouvrir();
  });

  ouvriers.register('./sw.js', { updateViaCache: 'none', scope: './' }).then((inscription) => {
    if (inscription.active && inscription.active.state === 'activated') { ouvrir(); return; } // rechargement forcé : la copie est là, mais le navigateur l'ignore
    const neuf = inscription.installing || inscription.waiting;
    if (neuf) neuf.addEventListener('statechange', () => { if (neuf.state === 'redundant') ouvrir(); });
  }).catch(ouvrir);

  // Est-ce que ça avance ? On compte les fichiers rangés dans la copie, sans rien demander au site.
  const ranges = async () => {
    const noms = (await window.caches.keys()).filter((nom) => nom.startsWith('kalimati'));
    const listes = await Promise.all(noms.map(async (nom) => (await (await window.caches.open(nom)).keys()).length));
    return listes.reduce((total, nombre) => total + nombre, 0);
  };
  let vus = null; let dernier = Date.now(); let signe = false;
  const regarder = async () => {
    if (faite) return;
    const nombre = await ranges().catch(() => vus);
    if (nombre !== vus) { signe = signe || vus !== null; vus = nombre; dernier = Date.now(); }
    if (Date.now() - dernier >= (signe ? SILENCE_MS : PREMIER_SIGNE_MS)) ouvrir();
    else setTimeout(regarder, 500);
  };
  regarder();
})();
