// Mesure seulement (jamais à fusionner) : des témoins dans la page 11.13, pour dater chaque étape du passage depuis la 11.12.
export const temoins = (lire, ecrire) => {
  const mettre = (rel, avant, apres) => { const t = String(lire(rel)); if (!t.includes(avant)) throw new Error(`témoin impossible ${rel} ${avant}`); ecrire(rel, t.replace(avant, () => apres)); };
  mettre('modules/demarrage.js', '(() => {', `const zzN = (q) => { fetch('zz-note?' + encodeURIComponent(Math.round(performance.now()) + ' ms ' + q)).catch(() => {}); };
zzN('page lue, tenue=' + Boolean(navigator.serviceWorker?.controller) + ' ' + performance.getEntriesByType('navigation')[0]?.type);
navigator.serviceWorker?.addEventListener('controllerchange', () => zzN('nouvelle version en place'));
new MutationObserver(() => { if (document.documentElement.dataset.kalimatiStarted) zzN('ouverte'); }).observe(document.documentElement, { attributes: true, childList: true, subtree: false });
let zzB = false; const zzT = setInterval(() => { if (!zzB && document.getElementById('boot-help')) { zzB = true; zzN('« Réessayer » montré'); } if (document.querySelector('.home-grid .tile-talk')) { zzN('accueil à l’écran'); clearInterval(zzT); } }, 100);
(() => {`);
};
export const lignes = (site, t) => site.demandes.filter((d) => ['zz-note', 'index.html', 'sw.js', 'app.js'].includes(d.chemin) || /^paquets/.test(d.chemin)).map((d) => `${d.quand - t} ${d.chemin === 'zz-note' ? decodeURIComponent(d.recherche.slice(1)) : `(site) ${d.chemin}`}`).join(' ; ');
