// v10.79 (Lot I) : thème « Doux » (Papier & Jardin) par défaut, appliqué avant le premier affichage.
// Migration unique, notée par la clé « kalimati-theme-migrated » = 'i1' :
//   - un thème « scolaire » enregistré repasse une seule fois en « doux » ;
//   - « simple » et « contraste » ne changent jamais ;
//   - une fois migré, un parent qui rechoisit « scolaire » le garde pour de bon.
// Aucune donnée d'enfant n'est lue ici : seulement des réglages d'affichage, gardés dans le téléphone.
(function () {
  var THEME_KEY = 'kalimati-theme';
  var MIGRATION_KEY = 'kalimati-theme-migrated';
  var MIGRATION_ID = 'i1';
  var LARGE_TEXT_KEY = 'kalimati-large-text';
  var MOTION_KEY = 'kalimati-motion-reduced';
  var KNOWN = { 'doux': 1, 'scolaire': 1, 'simple': 1, 'contraste': 1 };

  var storage = window.KalimatiStorage;
  var saved = null;
  var migrated = false;
  var installedFromStorage = false;
  var largeText = false;
  var motionReduced = false;
  try {
    saved = storage.getItem('kalimati-theme');
    migrated = storage.getItem(MIGRATION_KEY) === MIGRATION_ID;
    installedFromStorage = Boolean(storage.hasInstallationKey());
    largeText = storage.getItem(LARGE_TEXT_KEY) === '1';
    motionReduced = storage.getItem(MOTION_KEY) === '1';
  } catch (e) { /* stockage indisponible : le thème reste celui par défaut */ }

  var validSaved = Boolean(saved) && Object.prototype.hasOwnProperty.call(KNOWN, saved);
  // Règle 5 du lot I : le thème par défaut est « doux » ; un « scolaire » enregistré
  // devient « doux » une seule fois, au premier démarrage de la v10.79.
  var theme = validSaved && (migrated || saved !== 'scolaire') ? saved : 'doux';
  // La détection IndexedDB ne sert plus au choix du thème : le défaut est connu tout de suite.
  // On garde la variable et le voile : d'anciens appels et les tests s'appuient dessus.
  var needsDetection = false;
  var resolution = null;

  function apply(value) {
    document.documentElement.setAttribute('data-theme', value);
  }

  apply(theme);
  if (largeText) document.documentElement.classList.add('large-text');
  if (motionReduced) document.documentElement.classList.add('motion-reduced');
  if (needsDetection) document.documentElement.classList.add('theme-pending');
  if (storage && storage.isTrial()) document.documentElement.classList.add('trial');

  // Lot F (v10.76) : le voile « theme-pending » ne doit jamais rester sur l'écran.
  // Filet de sécurité : si quelque chose traîne (Safari iPhone endormi), on rend la coque
  // visible au bout de 1,5 s ; le thème définitif s'appliquera ensuite.
  function revealShell() {
    document.documentElement.classList.remove('theme-pending');
  }
  var revealTimer = setTimeout(revealShell, 1500);

  function finish(value, installed) {
    apply(value);
    // On retire le voile AVANT d'ecrire le reglage : un stockage plein ne doit pas
    // laisser l'ecran cache.
    clearTimeout(revealTimer);
    revealShell();
    try { storage.setItem('kalimati-theme', value); } catch (e) { /* stockage indisponible : le theme reste appliqué */ }
    // La migration ne se note qu'après le premier choix écrit : elle ne repassera plus.
    try { storage.setItem(MIGRATION_KEY, MIGRATION_ID); } catch (e) { /* stockage indisponible : la migration se retentera */ }
    return { theme: value, installed, savedTheme: validSaved ? saved : null };
  }

  window.KalimatiThemeBoot = Object.freeze({
    needsDetection,
    installedFromStorage,
    migrated,
    resolve(db) {
      if (resolution) return resolution;
      resolution = Promise.resolve().then(function () {
        if (!needsDetection) return finish(theme, installedFromStorage);
        var installed = false;
        return Promise.resolve()
          .then(function () { return db.hasStoredData(); })
          .then(function (answer) { installed = answer === true; })
          .catch(function () {
            installed = false;
            try {
              window.dispatchEvent(new CustomEvent('kalimati-diagnostic', { detail: { type: 'UX_FRICTION', detail: 'theme_detection_unavailable', module: 'theme-boot', sev: 'warn' } }));
            } catch (e) { /* journal indisponible */ }
          })
          .then(function () { return finish(theme, installed); });
      });
      return resolution;
    },
  });
})();
