
// Contrôle seulement (jamais à fusionner) : l'application construite ouvre Parler et touche les mots toute seule, sur un dossier vide.
;(async () => {
  const p = (ms) => new Promise((r) => { setTimeout(r, ms); });
  // Le résultat est écrit dans un fichier de l'application : la machine d'essai le lit, puis prend l'image.
  const dire = async (quoi, x) => { console.log(`ESSAI ${quoi}`); const F = window.Capacitor?.Plugins?.Filesystem; try { await F.writeFile({ path: `essai-${quoi}.json`, data: JSON.stringify(x || {}), directory: 'DOCUMENTS', encoding: 'utf8' }); } catch (e) { console.log(`ESSAI raté ${e}`); } };
  const tour = Number(sessionStorage.getItem('essai') || 0);
  const LANGUES = ['fr', 'dr'];
  if (tour >= LANGUES.length) { await dire('FIN'); return; }
  const lire = () => {
    const r = (s) => { const e = typeof s === 'string' ? document.querySelector(s) : s; if (!e || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return b.height ? [Math.round(b.top), Math.round(b.height)] : null; };
    const rang = new Map();
    for (const el of document.querySelectorAll('main .grid button.card[data-card-id]')) { if (el.style.visibility === 'hidden') continue; const b = el.getBoundingClientRect(); const ok = [b.top + 4, b.top + b.height / 2, b.bottom - 4].every((y) => { const t = y >= 0 && y < innerHeight && document.elementFromPoint(b.left + b.width / 2, y); return Boolean(t && el.contains(t)); }); const k = getComputedStyle(el).gridRowStart; rang.set(k, (rang.get(k) ?? true) && ok); }
    return { ecran: [innerWidth, innerHeight], marges: ['top', 'bottom'].map((c) => { const d = document.createElement('div'); d.style.cssText = `position:fixed;height:env(safe-area-inset-${c})`; document.body.append(d); const h = d.offsetHeight; d.remove(); return h; }), rangees: [...rang.values()].filter(Boolean).length, barre: r('.top .phrase'), outils: r('.util-rail'), titre: r('.talk-title'), cadre: r('.talk-phrase'), onglets: r('.talk-cats'), grille: r('main .grid'), oups: r('.oups-ligne'), menu: r('#spaces') };
  };
  while (!document.querySelector('.home-grid .tile-talk')) await p(200);
  if (tour === 0 && !sessionStorage.getItem('pret')) { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', LANGUES[0]); await db.setSetting('darijaScript', 'arabe'); sessionStorage.setItem('pret', '1'); }
  await p(3000);
  document.querySelector('.home-grid .tile-talk').click();
  while (!document.querySelector('main .grid button.card[data-card-id="c-base-je-veux"]')) await p(200);
  await p(2500); await dire(`vide-${LANGUES[tour]}`, lire()); await p(7000);
  document.querySelector('main .grid button.card[data-card-id="c-base-je-veux"]').click();
  await p(2500); await dire(`jeveux-${LANGUES[tour]}`, lire()); await p(7000);
  document.querySelector('.talk-cat[data-cat="jouer"]').click(); await p(500);
  document.querySelector('main .grid button.card[data-card-id="c-jouer-trampoline"]').click();
  await p(2500); await dire(`deux-${LANGUES[tour]}`, lire()); await p(7000);
  sessionStorage.setItem('essai', String(tour + 1));
  if (tour + 1 < LANGUES.length) { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', LANGUES[tour + 1]); location.reload(); } else await dire('FIN');
})();
