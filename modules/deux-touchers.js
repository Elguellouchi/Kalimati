// deux-touchers.js — Lot AL (A08-37) : confirmation en deux touchers, sans qu'un double toucher nerveux suffise.
// Avant, le 2e toucher était accepté sans délai : un double toucher supprimait une carte ou rangeait toute la grille.
// Dépendances : aucune.
// API exportée : TROP_VITE_MS, deuxTouchers.
// État partagé : aucun (chaque bouton crée le sien).
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a08.mjs.
export const TROP_VITE_MS = 600;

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
