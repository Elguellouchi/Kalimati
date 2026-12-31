// vieux-iphone.js — donne à un iPhone resté entre iOS 15.0 et 15.3 les deux petites fonctions qui lui manquent pour ouvrir l'application.
// « liste.at(-1) » (17 endroits) et « Object.hasOwn(…) » (12 endroits, dont les portraits « Moi » et « Papa ») datent d'iOS 15.4. Sans la première,
// catalog.js s'arrêtait en plein chargement : page vide. Un téléphone qui les a déjà garde les siennes : ici, rien ne se passe.
// Dépendances : aucune. Lu en premier par app.js, avant tout fichier qui s'en sert.
// API exportée : aucune (Array.prototype.at, String.prototype.at et Object.hasOwn, seulement s'ils manquent).
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-vieux-iphone.mjs (la vraie application, ouverte sans ces fonctions).
const combler = (objet, nom, value) => { if (!objet[nom]) Object.defineProperty(objet, nom, { value, writable: true, configurable: true }); };

function at(rang) {
  const n = Math.trunc(rang) || 0;
  return this[n < 0 ? this.length + n : n];
}
combler(Array.prototype, 'at', at);
combler(String.prototype, 'at', at);
combler(Object, 'hasOwn', (objet, cle) => Object.prototype.hasOwnProperty.call(objet, cle));
