// Un passe-plat devant le serveur d'essai : il ajoute à la page un petit témoin qui raconte ce qui s'y passe (erreurs, état, temps).
// Usage : node serveur-journal.mjs <port du vrai serveur> <port à ouvrir> <fichier du journal>
import http from 'node:http';
import fs from 'node:fs';
const [vrai, port, journal] = process.argv.slice(2); const debut = Date.now();
const ecrire = (t) => fs.appendFileSync(journal, `${((Date.now() - debut) / 1000).toFixed(1)} s · ${t}\n`);
const TEMOIN = `(function(){
  var n=0; function dire(t){ n++; if(n>400) return; try{ fetch('/__journal',{method:'POST',body:String(t).slice(0,900),keepalive:true}); }catch(e){} }
  window.addEventListener('error',function(e){ var t=e.target; dire('ERREUR '+(e.message||'')+' '+(e.filename||'')+':'+(e.lineno||'')+':'+(e.colno||'')+' '+((t&&t!==window&&(t.src||t.href))||'')+' '+((e.error&&e.error.stack)||'')); },true);
  window.addEventListener('unhandledrejection',function(e){ var r=e.reason; dire('PROMESSE '+(r&&(r.message||r))+' '+((r&&r.stack)||'')); });
  ['error','warn'].forEach(function(k){ var v=console[k]; console[k]=function(){ dire('console.'+k+' '+Array.prototype.map.call(arguments,function(a){return (a&&a.message)||String(a);}).join(' ')); return v.apply(console,arguments); }; });
  function sait(f){ try{ new Function(f)(); return 'oui'; }catch(e){ return 'non ('+e.message+')'; } }
  var derriere='oui'; try{ new RegExp('(?<=a)b'); }catch(e){ derriere='non'; }
  dire('DÉPART '+navigator.userAgent+' ; regarder derrière : '+derriere+' ; at : '+(typeof [].at)+' ; service worker : '+('serviceWorker' in navigator)+' ; locks : '+('locks' in navigator)+' ; storage : '+('storage' in navigator));
  var i=0; var t=setInterval(function(){ i++; var b=document.body; dire('ÉTAT '+(i*5)+' s ; html='+document.documentElement.cloneNode(false).outerHTML.slice(0,260)+' ; fichiers='+performance.getEntriesByType('resource').length+' ; accueil='+!!document.querySelector('.home-grid .tile-talk')+' ; texte='+(b?b.innerText.replace(/\\s+/g,' ').slice(0,140):'')); if(i>=36) clearInterval(t); },5000);
})();`;
let enCours = 0;
http.createServer((req, res) => {
  if (req.url === '/__journal.js') { res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(TEMOIN); return; }
  if (req.url === '/__journal') { let t = ''; req.on('data', (d) => { t += d; }); req.on('end', () => { ecrire(`PAGE ${t.replace(/\n/g, ' | ')}`); res.writeHead(204); res.end(); }); return; }
  enCours += 1; const t0 = Date.now();
  const p = http.request({ host: '127.0.0.1', port: vrai, path: req.url, method: req.method, headers: { ...req.headers, 'accept-encoding': 'identity' } }, (r) => {
    const html = /text\/html/.test(r.headers['content-type'] || ''); const fin = (taille) => { enCours -= 1; ecrire(`${r.statusCode} ${req.url.slice(0, 120)} ${taille} o, ${Date.now() - t0} ms, encore ${enCours}`); };
    if (!html) { res.writeHead(r.statusCode, r.headers); let n = 0; r.on('data', (d) => { n += d.length; }); r.on('end', () => fin(n)); r.pipe(res); return; }
    let t = ''; r.setEncoding('utf8'); r.on('data', (d) => { t += d; }); r.on('end', () => { const neuf = t.replace(/<script /, '<script src="/__journal.js"></script>\n  <script '); const h = { ...r.headers }; delete h['content-length']; res.writeHead(r.statusCode, h); res.end(neuf); fin(neuf.length); });
  });
  p.on('error', (e) => { enCours -= 1; ecrire(`RATÉ ${req.url} ${e.message}`); res.writeHead(502); res.end(); });
  req.pipe(p);
}).listen(Number(port), '127.0.0.1', () => ecrire(`journal ouvert sur ${port}, devant ${vrai}`));
