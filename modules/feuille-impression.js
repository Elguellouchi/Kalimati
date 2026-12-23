// feuille-impression.js — Lot AL (A17-32) : une feuille A4, imprimée par le navigateur ou partagée en fichier HTML
// dans l'application des stores (là, window.print() ne fait rien).
// Dépendances : util.js, native-bridge.js, ecran-arabe.js, error-log.js.
// API exportée : imprimerFeuille, partagerFeuille.
// État partagé : la remise en ordre de la feuille en cours (une seule à la fois dans #print-area).
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a17.mjs.
import { escapeHtml } from './util.js';
import { isNativeApp, nativeSaveFile } from './native-bridge.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { arabicText } from './ecran-arabe.js';

// Sans événement « afterprint » (rien ne s'est ouvert), la page retrouve son titre et sa zone d'impression après ce délai.
const FILET_MS = 60000;
let remettre = null;

// Rend true si la demande d'impression est partie. Jamais dans l'application des stores : utiliser partagerFeuille.
export function imprimerFeuille(contenu, { titre = 'Kalimati' } = {}) {
  if (isNativeApp() || typeof document === 'undefined' || typeof window.print !== 'function') return false;
  const zone = document.getElementById('print-area');
  if (!zone) return false;
  remettre?.();
  const avant = { enfants: [...zone.childNodes], titre: document.title, aria: zone.getAttribute('aria-hidden') };
  let filet = 0;
  const fin = () => {
    if (remettre !== fin) return;
    remettre = null;
    clearTimeout(filet);
    window.removeEventListener('afterprint', fin);
    zone.replaceChildren(...avant.enfants);
    if (avant.aria === null) zone.removeAttribute('aria-hidden');
    else zone.setAttribute('aria-hidden', avant.aria);
    document.title = avant.titre;
  };
  remettre = fin;
  zone.replaceChildren(contenu);
  zone.setAttribute('aria-hidden', 'false');
  document.title = titre;
  window.addEventListener('afterprint', fin);
  filet = setTimeout(fin, FILET_MS);
  try {
    window.print();
    return true;
  } catch (error) {
    fin();
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `print_failed:${error?.name || 'error'}`, { module: 'modules/feuille-impression.js', sev: 'warn' });
    return false;
  }
}

const CSS = 'body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#000;background:#fff;margin:20px;line-height:1.4}h1,h2{font-size:20px;margin:0 0 4px}h3{font-size:15px;margin:10px 0 4px}ul{margin:2px 0 6px;padding-inline-start:18px;font-size:13px}p{margin:3px 0}';

// Rend 'shared', 'cancelled' ou 'failed' (nativeSaveFile).
export function partagerFeuille(contenu, { titre: titreFr = 'Kalimati', nom = 'feuille.html', langue = 'fr', css = '' } = {}) {
  const titre = arabicText(titreFr);
  const html = `<!doctype html><html lang="${escapeHtml(langue)}" dir="${document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(titre)}</title><style>${CSS}${css}</style></head><body>${contenu.outerHTML}</body></html>`;
  return nativeSaveFile(new File([html], nom, { type: 'text/html' }), { title: titre });
}
