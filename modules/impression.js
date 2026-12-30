// impression.js — Lot AL (A08-61, A08-62) : une seule façon d'imprimer une feuille.
// 1) une ancienne feuille restée dans la page est retirée (dans l'application des stores, « afterprint » n'arrive jamais) ;
// 2) les images sont chargées avant l'impression, sinon des cases sortent sans dessin ;
// 3) l'application iPhone / Android n'a pas de fenêtre d'impression : la feuille est partagée en fichier, à ouvrir
//    ou à imprimer ailleurs. Rien ne part sur le réseau : le fichier passe par le partage du téléphone.
// Dépendances : native-bridge.js, ecran-arabe.js, error-log.js, util.js.
// API exportée : imprimerFeuille, imageEnDonnees.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a08.mjs, tools/test-page-partagee.mjs, tools/e2e/print.spec.mjs.
import { isNativeApp, nativeSaveFile } from './native-bridge.js';
import { arabicText, arabicTextDans } from './ecran-arabe.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { dayKey, escapeHtml } from './util.js';

const ATTENTE_IMAGES_MS = 4000;
const RETRAIT_MS = 60000;
const attendre = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const noter = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/impression.js', sev: 'warn' });

async function chargerImages(area) {
  const images = [...area.querySelectorAll('img')];
  for (const img of images) img.loading = 'eager';
  await Promise.race([
    Promise.allSettled(images.map((img) => (typeof img.decode === 'function' ? img.decode() : null))),
    attendre(ATTENTE_IMAGES_MS),
  ]);
}

// Une image de la page devient du texte dans le fichier partagé : il s'ouvre partout, sans l'application.
export function imageEnDonnees(img, cote = 320) {
  const largeur = img.naturalWidth || cote;
  const hauteur = img.naturalHeight || cote;
  const k = Math.min(1, cote / Math.max(largeur, hauteur));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(largeur * k));
  canvas.height = Math.max(1, Math.round(hauteur * k));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

const STYLE = `*{box-sizing:border-box}body{margin:12px;font-family:system-ui,sans-serif;color:#000;background:#fff}h1{font-size:18px}h3{font-size:15px;margin:10px 0 6px}
.aac-print-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}.print-grid{display:grid;grid-template-columns:repeat(var(--print-cols,4),1fr);gap:2mm}
.aac-print-card,.print-cell{border:3px solid var(--gram,#999);border-radius:10px;padding:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:4px;break-inside:avoid}
.print-cell-empty{border:1px dashed #ccc}.print-sheet{break-after:page}img,svg{max-width:100%;max-height:26mm;object-fit:contain}.emoji{font-size:32px}.photo-btn{display:none}
table{width:100%;border-collapse:collapse;margin:8px 0}th,td{border:1px solid #999;padding:4px 6px;font-size:12px;text-align:start}
.keyring-grid{display:grid;grid-template-columns:repeat(auto-fill,4cm);gap:4mm}.keyring-card{position:relative;width:4cm;height:4cm;border:2px solid #333;border-radius:4mm;padding:5mm 2mm 2mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:1mm;break-inside:avoid}
.keyring-card img,.keyring-card svg{width:19mm;height:19mm}.keyring-emoji{font-size:40px;line-height:1}.keyring-hole{position:absolute;top:2mm;left:2mm;width:4mm;height:4mm;border:1px dashed #555;border-radius:50%}
.ps-cols{display:grid;grid-template-columns:1fr 1fr;gap:1cm}.ps-row{display:flex;align-items:center;gap:8px;border:2px solid #999;border-radius:10px;padding:4px 8px;margin-bottom:6px;break-inside:avoid}.ps-row img,.ps-row svg{width:15mm;height:15mm}.ps-num{font-weight:800;width:18px}
.ps-label{flex:1;display:flex;flex-direction:column;font-size:14px;font-weight:700}.ps-circle{width:1.1cm;height:1.1cm;border:3px solid #000;border-radius:50%;flex:none}
.cut-strip{display:flex;align-items:center;gap:10px;height:3.2cm;border:2px solid #ccc;border-radius:10px;margin-bottom:.6cm;padding:0 .4cm}.cut-line{flex:1;border-top:3px dashed #000}.cut-start,.cut-end{font-size:26px}
.print-cell-word{font-weight:700}.print-cell-word-second,small,footer{font-size:12px;font-weight:400}
.esp-ligne{border-top:1px solid #ccc;padding:5px 0;break-inside:avoid}.esp-ligne dd{margin:0}.esp-ligne dd>*{margin-inline-end:8px}.esp-ligne small{display:block}.esp-paire{display:block}td>*+*{margin-inline-start:6px}
@media screen and (max-width:600px){.cab-table-scroll{overflow-x:auto}th,td{padding:4px 2px;font-size:11px;hyphens:auto}.esp-date{white-space:nowrap}}`; // 11.10 : page des deux espaces. 11.19 : ouverte sur un petit téléphone, un tableau ne sort plus de l'écran, et aucun mot n'est coupé en deux

async function partager(area, titreFr) {
  const titre = arabicTextDans(area, titreFr); // 11.19 : le nom donné au fichier par WhatsApp est dans la langue de la feuille
  const copie = area.cloneNode(true);
  const originales = area.querySelectorAll('img');
  copie.querySelectorAll('img').forEach((img, i) => {
    try { img.src = imageEnDonnees(originales[i]); } catch (error) { noter('print_image_failed', error); img.remove(); }
    img.removeAttribute('loading');
  });
  copie.removeAttribute('aria-hidden');
  // 11.19 : la feuille partagée se lit de droite à gauche en arabe et en darija, comme l'écran. Sans « dir », le tableau et les phrases sortaient à l'envers.
  const page = `<!doctype html><html lang="${escapeHtml(document.documentElement.lang || 'fr')}" dir="${document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(titre)}</title><style>${STYLE}</style></head><body>${copie.outerHTML}</body></html>`;
  const resultat = await nativeSaveFile(new File([page], `kalimati-feuille-${dayKey()}.html`, { type: 'text/html' }), { title: titre });
  if (resultat === 'failed') window.alert(arabicText('La feuille n’a pas pu être préparée. Réessayez dans un instant.'));
}

// area : l'élément « .print-area » déjà construit. Rend une promesse tenue quand l'impression (ou le partage) est lancée.
export async function imprimerFeuille(area, { titre = 'Kalimati' } = {}) {
  // La zone fixe de la page (#print-area) est vidée, jamais retirée : d'autres écrans y posent leur feuille (A07-20).
  document.querySelectorAll('.print-area').forEach((ancienne) => { if (ancienne.id === 'print-area') ancienne.replaceChildren(); else ancienne.remove(); });
  document.body.append(area);
  const retirer = () => { clearTimeout(minuteur); area.remove(); window.removeEventListener('afterprint', retirer); };
  const minuteur = setTimeout(retirer, RETRAIT_MS);
  try {
    await Promise.all([chargerImages(area), attendre(250)]);
    if (isNativeApp()) {
      await partager(area, titre);
      retirer();
      return;
    }
    window.addEventListener('afterprint', retirer);
    window.print();
  } catch (error) {
    noter('print_failed', error);
    retirer();
    window.alert(arabicText('La feuille n’a pas pu être préparée. Réessayez dans un instant.'));
  }
}
