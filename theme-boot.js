// v10.55 : thème avant le premier affichage. Un téléphone installé sans thème reste en « scolaire » ;
// un téléphone neuf passe en « doux » seulement après la détection complète des données locales.
(function () {
  var storage = window.KalimatiStorage;
  var saved = null;
  var installedFromStorage = false;
  try {
    saved = storage.getItem('kalimati-theme');
    installedFromStorage = Boolean(storage.hasInstallationKey());
  } catch (e) { /* stockage indisponible : décision prudente après IndexedDB */ }
  var validSaved = saved === 'doux' || saved === 'scolaire' || saved === 'simple' || saved === 'contraste';
  var needsDetection = !validSaved && !installedFromStorage;
  var theme = validSaved ? saved : 'scolaire';
  var resolution = null;

  function apply(value) {
    document.documentElement.setAttribute('data-theme', value);
  }

  apply(theme);
  if (needsDetection) document.documentElement.classList.add('theme-pending');
  if (storage && storage.isTrial()) document.documentElement.classList.add('trial');

  // Lot F (v10.76) : le voile « theme-pending » ne doit jamais rester sur l'écran.
  // Si la detection IndexedDB traine ou echoue (Safari iPhone endormi), on affiche la coque
  // avec le theme « scolaire » au bout de 1,5 s ; le theme definitif s'appliquera ensuite.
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
    return { theme: value, installed, savedTheme: validSaved ? saved : null };
  }

  window.KalimatiThemeBoot = Object.freeze({
    needsDetection,
    installedFromStorage,
    resolve(db) {
      if (resolution) return resolution;
      resolution = (async () => {
        if (!needsDetection) return finish(theme, true);
        var installed = false;
        try {
          installed = await db.hasStoredData() === true;
        } catch (e) {
          installed = true;
          try {
            window.dispatchEvent(new CustomEvent('kalimati-diagnostic', { detail: { type: 'UX_FRICTION', detail: 'theme_detection_unavailable', module: 'theme-boot', sev: 'warn' } }));
          } catch (e) { /* journal indisponible */ }
        }
        return finish(installed ? 'scolaire' : 'doux', installed);
      })();
      return resolution;
    },
  });
})();
