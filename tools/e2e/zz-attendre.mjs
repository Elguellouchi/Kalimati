// Contrôle (jamais à fusionner) : attend que app.kalimati.ma serve la 11.13. Une petite lecture de sw.js toutes les 20 secondes, 75 minutes au plus.
import { BASE } from './zz-adresse.mjs'; const t0 = Date.now();
for (;;) { const r = await fetch(`${BASE}/sw.js`, { cache: 'no-store' }).catch(() => null); const texte = r ? await r.text() : ''; if (r && r.headers.get('server') !== 'cloudflare') { console.log('LIGNE ARRÊT : la réponse ne vient pas de Cloudflare'); process.exit(1); }
  const v = /CACHE_VERSION = '([^']+)'/.exec(texte)?.[1]; if (v === 'v11-13') { console.log(`LIGNE la 11.13 est servie, après ${Math.round((Date.now() - t0) / 1000)} s d'attente, à ${new Date().toISOString().slice(11, 19)}, empreinte ${/EMPREINTE = '([^']*)'/.exec(texte)?.[1] || 'VIDE'}`); break; }
  if (Date.now() - t0 > 75 * 60000) { console.log(`LIGNE toujours ${v} après 75 minutes`); process.exit(1); } await new Promise((f) => { setTimeout(f, 20000); }); }
