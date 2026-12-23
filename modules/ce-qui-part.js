// ce-qui-part.js — Lot AL (A20-23) : la liste vraie et complète de ce qui peut partir sur Internet.
// Une seule liste, à lire par tous les écrans qui en parlent. Avant, chaque écran avait la sienne, et « À propos » oubliait le compteur,
// la synchro, l'étude et l'Espace Pro. Une nouvelle fonction réseau s'ajoute ici.
// Dépendances : aucune (textes seulement ; l'arabe est dans textes-ar-10.js).
// API exportée : ceQuiPart.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a20.mjs.

// store : vrai dans l'application des stores, où le compteur et le Mode équipe n'existent pas.
export function ceQuiPart({ store = false } = {}) {
  if (store) return { intro: 'Dans l’application des stores, rien ne part sur Internet.', suite: '', liste: [] };
  return {
    intro: '🌐 Au départ, une seule chose part sur Internet : un compteur anonyme d’installations, sans rien sur l’enfant. Il se coupe dans Progrès ➜ Réseau.',
    suite: 'Le reste est éteint. Il faut activer le « Mode équipe » dans Progrès ➜ Réseau, puis chaque fonction une par une :',
    liste: [
      'Synchro familiale : les cartes, les essais, les notes et le prénom partent chiffrés vers le serveur. Les photos et les voix partent seulement si vous cochez leur case.',
      'Étude : des résultats sans prénom, seulement si vous acceptez de participer.',
      'Espace Pro : les fiches de suivi envoyées par le professionnel, sans le surnom de l’enfant.',
      'Reconnaissance de la voix : ce que dit l’enfant passe par Google, le temps d’être compris.',
      'Images en ligne : le mot affiché ou cherché est envoyé à ARASAAC et à Wikipédia.',
    ],
  };
}
