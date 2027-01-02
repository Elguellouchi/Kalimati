
// Contrôle seulement (jamais à fusionner) : l'application construite fabrique une grosse sauvegarde, la donne au rangement de l'iPhone, puis la relit.
;(async () => {
  const p = (ms) => new Promise((r) => { setTimeout(r, ms); }); const C = window.Capacitor; const vrai = C.nativePromise.bind(C);
  const dire = async (quoi, x) => { try { await vrai('Filesystem', 'writeFile', { path: `essai-${quoi}.json`, data: JSON.stringify(x), directory: 'DOCUMENTS', encoding: 'utf8' }); } catch (e) { console.log(`ESSAI ${quoi} ${e.message}`); } };
  const TAILLES = [2, 6, 15, 24]; const tour = Number(localStorage.getItem('essai-tour') || 0); while (!document.querySelector('.home-grid .tile-talk')) await p(200); await p(2000);
  if (tour >= TAILLES.length) { await dire('FIN', {}); return; }
  localStorage.setItem('essai-tour', String(tour + 1)); const n = TAILLES[tour]; await dire(`${n}-debut`, { n }); // si la page tombe, l'ouverture suivante passe à la taille d'après
  const film = (i) => { const o = new Uint32Array(15 * 1024 * 256); let x = i + 1; for (let k = 0; k < o.length; k += 1) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; o[k] = x; } return o; };
  const r = { n, gestes: {}, plusLongTexte: 0 };
  try {
    const B = await import(new URL('backup.js', location.href).href); const P = await import(new URL('modules/native-bridge.js', location.href).href);
    C.nativePromise = (q, m, o) => { r.gestes[`${q}.${m}`] = (r.gestes[`${q}.${m}`] || 0) + 1; r.plusLongTexte = Math.max(r.plusLongTexte, o?.data?.length || 0); if (q === 'Share') { [r.donne] = o.files; return Promise.resolve({ activityType: 'essai' }); } return vrai(q, m, o); };
    const cards = Array.from({ length: n }, (_, i) => ({ id: `c-film-${i}`, cat: 'jouer', fr: `Mot ${i} é`, dr: '😀', video: new Blob([film(i)], { type: 'video/mp4' }), photo: null, audios: {} }));
    const debut = Date.now(); const f = await B.buildBackupFile({ cards, includeMedia: true }); r.taille = f.size; r.nom = f.name; r.rendu = await P.nativeSaveFile(f); r.secondes = Math.round((Date.now() - debut) / 1000); await dire(`${n}-ecrit`, r);
    if (r.rendu === 'shared') {
      r.encore = await P.nativeSaveFile(f); const b = await (await fetch(C.convertFileSrc(r.donne))).blob(); r.donne = r.donne.split('/').slice(-3).join('/'); r.surLeTelephone = b.size; const lu = await B.readBackup(new File([b], f.name)); let bons = 0;
      for (const [i, c] of lu.cards.entries()) { const a = new Uint32Array(await c.video.arrayBuffer()); const v = film(i); if (a.length === v.length && a.every((x, k) => x === v[k])) bons += 1; }
      r.relues = `${bons} sur ${n}`;
    }
  } catch (e) { r.erreur = `${e.name} : ${e.message}`.slice(0, 200); }
  await dire(`${n}-fin`, r); await p(1500); location.reload();
})();
