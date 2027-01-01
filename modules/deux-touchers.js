// deux-touchers.js — Lot AL (A08-37) : confirmation en deux touchers, sans qu'un double toucher nerveux suffise.
// Avant, le 2e toucher était accepté sans délai : un double toucher supprimait une carte ou rangeait toute la grille.
// Lot 1 (11.18, T2) : sansDoubleToucher(zone), pour ce qui vient de s'ouvrir sous le doigt.
// Dépendances : aucune.
// API exportée : TROP_VITE_MS, deuxTouchers, sansDoubleToucher, vraiDoigt.
// État partagé : la place du dernier toucher (sansDoubleToucher) ; pour deuxTouchers, chaque bouton crée le sien.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a08.mjs, tools/test-lot-1-gestes.mjs, tools/e2e/lot-1-gestes.spec.mjs.
export const TROP_VITE_MS = 600;

// ---------- Ce qui s'ouvre sous le doigt ----------
// « ＋ Noter » ouvre une liste sous le doigt. Le 2e toucher d'un double toucher tombait sur un choix, et la note était écrite :
// le psychologue lisait un moment difficile que personne n'avait choisi. Ici, un toucher ne compte pas s'il arrive juste après le
// précédent, au même endroit, sur un AUTRE bouton venu prendre la place du premier. Un choix fait ailleurs, sur un bouton qui était
// déjà là, ou un instant plus tard, marche du premier coup.
const PRES_PX = 40; // un doigt qui tremble ne retombe pas exactement au même point
const bouton = (cible) => {
  const trouve = cible?.closest?.('button, a, label, summary, select, input, textarea') || cible;
  return trouve?.closest?.('label') || trouve?.labels?.[0] || trouve; // toucher un texte de case coche la case : un seul geste
};
const nom = (el) => `${el?.tagName}|${el?.getAttribute?.('aria-label') || ''}|${el?.textContent || ''}`; // un bouton redessiné reste le même
export const vraiDoigt = (event) => event.isTrusted === true && event.detail !== 0; // ni le clavier, ni un clic fait par le code
let precedent = null;
let dernier = null;
if (typeof document !== 'undefined') {
  document.addEventListener?.('click', (event) => {
    if (!vraiDoigt(event)) return;
    precedent = dernier;
    dernier = { x: event.clientX, y: event.clientY, a: event.timeStamp, nom: nom(bouton(event.target)) };
  }, true);
  // Une liste ou une case changée ailleurs, une lettre tapée : le premier toucher est fini, le suivant est voulu.
  const autreGeste = (event) => { if (dernier && nom(bouton(event.target)) !== dernier.nom) dernier = null; };
  for (const type of ['change', 'input']) document.addEventListener?.(type, autreGeste, true);
}
// À poser une fois sur la fenêtre, ou sur la zone dont les boutons changent. Rend la zone.
export function sansDoubleToucher(zone) {
  zone.addEventListener('click', (event) => {
    if (!precedent || !vraiDoigt(event) || precedent.nom === nom(bouton(event.target))) return;
    if (event.timeStamp - precedent.a >= TROP_VITE_MS || Math.hypot(event.clientX - precedent.x, event.clientY - precedent.y) > PRES_PX) return;
    const dessous = document.elementFromPoint?.(precedent.x, precedent.y);
    if (dessous && nom(bouton(dessous)) === precedent.nom) return; // le premier bouton est toujours là : rien ne s'est ouvert sous le doigt
    dernier = { ...precedent, a: event.timeStamp }; // un 3e toucher nerveux ne compte pas non plus
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  return zone;
}

// const garde = deuxTouchers();
// bouton.onclick = () => { if (!garde.confirme({ montrer: () => {…}, cacher: () => {…} })) return; faire(); };
//   1er toucher : montrer() pose la question, rend false. Trop vite après (moins de 0,6 s) : ignoré, rend false.
//   2e toucher : cacher() retire la question, rend true. Sans 2e toucher, cacher() est appelé après `delai` ms.
//   `question` (facultatif) : si elle change entre les deux touchers, elle est posée de nouveau.
export function deuxTouchers({ delai = 4000, maintenant = () => performance.now() } = {}) {
  let depuis = null;
  let posee = '';
  let minuteur = 0;
  let retirer = null;
  const annuler = () => {
    clearTimeout(minuteur);
    depuis = null;
    const fin = retirer;
    retirer = null;
    if (fin) fin();
  };
  return {
    get posee() { return depuis !== null; },
    annuler,
    confirme({ montrer, cacher = null, question = '' }) {
      const heure = maintenant();
      if (depuis !== null && question === posee) {
        if (heure - depuis < TROP_VITE_MS) return false;
        annuler();
        return true;
      }
      annuler();
      depuis = heure;
      posee = question;
      retirer = cacher;
      montrer();
      minuteur = setTimeout(annuler, delai);
      return false;
    },
  };
}
