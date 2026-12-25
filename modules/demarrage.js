// demarrage.js — version légère (11.13) : ouvre l'application, et décide seulement QUAND.
// À la première visite, le navigateur demandait un par un les 300 fichiers de l'application, puis le service worker les redemandait pour la copie hors
// ligne. Ici, on attend d'abord cette copie, qui arrive en quelques paquets ; l'application s'ouvre ensuite depuis elle.
// Aux visites suivantes : une nouvelle version déjà installée prend la place ici, avant l'ouverture. Sinon, une version qui ne démarrerait plus ne
// laisserait jamais entrer sa correction, puisque c'est l'application ouverte qui lui fait signe (modules/app-update.js).
// Seul le site publié avec ses paquets s'en sert : tools/paquets.mjs y met cette balise à la place de celle d'app.js. Partout ailleurs (application
// iPhone et Android, essais, ancien site), index.html lance app.js directement, comme avant. Au moindre doute, l'application s'ouvre tout de suite :
// jamais d'écran vide à cause de cette attente.
// Dépendances : aucune. API exportée : aucune. État partagé : aucun.
// Journal erreurs : aucun (l'application n'est pas encore là) ; boot-guard.js montre « Réessayer » après 10 secondes, comme avant.
// Tests : tools/test-demarrage.mjs, tools/e2e/version-legere.spec.mjs.
(() => {
  const PREMIER_SIGNE_MS = 8000; // rien n'arrive du tout : le service worker ne marche pas ici
  const SILENCE_MS = 20000; // plus rien n'arrive
  const LIMITE_MS = 120000;
  let faite = false;
  const ouvrir = () => {
    if (faite) return;
    faite = true;
    const app = document.createElement('script');
    app.type = 'module';
    app.src = 'app.js';
    document.body.appendChild(app);
  };

  // Une question au service worker ; rien s'il ne répond pas dans une demi-seconde.
  const demander = (ouvrier) => new Promise((resolve) => {
    const question = new MessageChannel();
    question.port1.onmessage = ({ data }) => resolve(data);
    setTimeout(() => resolve(null), 500);
    ouvrier.postMessage({ type: 'VERSION' }, [question.port2]);
  });

  const ouvriers = navigator.serviceWorker;
  if (!ouvriers || !window.caches) { ouvrir(); return; }

  if (ouvriers.controller) {
    const maVersion = document.querySelector('meta[name="kalimati-version"]').content;
    let relue = false;
    const relire = () => { if (!relue) { relue = true; faite = true; window.location.reload(); } };
    // Tant que le premier écran n'est pas là, un changement de version relit la page. Ensuite, c'est modules/app-update.js, en arrière-plan.
    ouvriers.addEventListener('controllerchange', () => { if (!document.documentElement.dataset.kalimatiStarted) relire(); });
    // Le navigateur a pu changer de version juste après avoir donné cette page (application fermée puis rouverte aussitôt). Une seule relecture.
    const { performance: mesures } = window; // Safari 13 et 14 ne connaissent que l'ancienne façon de le dire
    const dejaRelue = mesures.getEntriesByType('navigation').some(({ type }) => type === 'reload') || Boolean(mesures.navigation && mesures.navigation.type === 1);
    const reponse = demander(ouvriers.controller);
    // La version prête prend la place, seulement si aucune autre fenêtre de Kalimati n'est ouverte.
    const proposer = (inscription) => { if (inscription && inscription.waiting && !document.documentElement.dataset.kalimatiStarted) inscription.waiting.postMessage({ type: 'SKIP_WAITING', seul: true }); };
    let demandee = false;
    setTimeout(() => { if (!demandee) ouvrir(); }, 1000); // le navigateur ne répond pas
    // Toujours rien à l'écran : la version ouverte ne démarre peut-être pas, et sa correction a pu arriver entre-temps.
    setTimeout(() => { ouvriers.getRegistration().then(proposer).catch(ouvrir); }, 8000);
    Promise.all([ouvriers.getRegistration(), reponse]).then(([inscription, servie]) => {
      if (servie && servie.version !== maVersion && !dejaRelue) { relire(); return; }
      if (faite || !inscription || !inscription.waiting) { ouvrir(); return; }
      demandee = true;
      proposer(inscription);
      setTimeout(ouvrir, 3000);
    }).catch(ouvrir);
    return;
  }
  if (navigator.onLine === false) { ouvrir(); return; }

  // La copie est prête et répond. Le site a pu changer entre cette page et ses paquets : la page se relit alors, pour ne jamais mélanger deux versions.
  ouvriers.addEventListener('controllerchange', async () => {
    if (faite) return;
    const garde = await window.caches.match('./').catch(() => null);
    const copie = garde && /name="kalimati-version" content="([^"]+)"/.exec(await garde.text());
    if (faite) return;
    if (copie && copie[1] !== document.querySelector('meta[name="kalimati-version"]').content) { faite = true; window.location.reload(); return; }
    ouvrir();
  });

  // Type iPhone (WebKit, mesuré le 25/12/2026) : une page rechargée ou quittée pendant que le service worker démarre peut le priver de son installation.
  // Il répond, mais ne rangera jamais rien, et la page suivante attendait huit secondes. L'application s'ouvre alors depuis le site, comme en 11.12 ;
  // tout repart à neuf quand le navigateur a été fermé.
  ouvriers.getRegistration().then((deja) => {
    if (!deja || !deja.installing) return;
    setTimeout(() => { if (deja.installing) demander(deja.installing).then((dit) => { if (dit && dit.commencee === false) ouvrir(); }); }, 1000);
  }).catch(ouvrir);

  ouvriers.register('./sw.js', { updateViaCache: 'none', scope: './' }).then((inscription) => {
    if (inscription.active && inscription.active.state === 'activated') { ouvrir(); return; } // rechargement forcé : la copie est là, mais le navigateur l'ignore
    const neuf = inscription.installing || inscription.waiting;
    if (neuf) neuf.addEventListener('statechange', () => { if (neuf.state === 'redundant') ouvrir(); else if (neuf.state === 'activated') setTimeout(ouvrir, 1000); });
  }).catch(ouvrir);

  // Est-ce que ça avance ? On compte les fichiers rangés dans la copie, sans rien demander au site.
  const ranges = async () => {
    const noms = (await window.caches.keys()).filter((nom) => /^kalimati(-essai)?-v\d/.test(nom)); // le code seulement : les sons arrivent après l'ouverture
    const listes = await Promise.all(noms.map(async (nom) => (await (await window.caches.open(nom)).keys()).length));
    return listes.reduce((total, nombre) => total + nombre, 0);
  };
  const debut = Date.now(); let vus = null; let dernier = debut; let signe = false;
  const regarder = async () => {
    if (faite) return;
    const nombre = await Promise.race([ranges().catch(() => vus), new Promise((resolve) => { setTimeout(() => resolve(vus), 1000); })]);
    if (nombre !== vus) { signe = signe || vus !== null; vus = nombre; dernier = Date.now(); }
    if (Date.now() - dernier >= (signe ? SILENCE_MS : PREMIER_SIGNE_MS) || Date.now() - debut >= LIMITE_MS) ouvrir();
    else setTimeout(regarder, 500);
  };
  regarder();
})();
