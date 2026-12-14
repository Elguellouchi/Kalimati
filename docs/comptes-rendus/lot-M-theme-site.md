# Lot M — Thème « Sapin & Miel », repris du site

Date : 14/12/2026

## Ce qui change pour la famille

- L'application prend les couleurs du site Kalimati : fond crème, texte vert sapin, un seul accent doré « miel ».
- Le gros bouton rond « Dire la phrase » est maintenant doré, comme le bouton « Essayer Kalimati » du site. C'est la seule grande action dorée de l'écran : l'enfant la trouve tout de suite.
- En bas de l'écran, l'espace où l'on se trouve (Accueil, Parler, Jeux…) est une pastille vert sapin pleine, avec le texte en clair. Avant, la différence était faible.
- Dans « Parler », la catégorie choisie passe du noir au vert sapin.
- Les cartes ont un bord un peu plus épais et le mot est écrit plus gras. Quand l'enfant touche une carte, elle se cerne de doré, sans bouger.
- Les quatre tuiles de l'accueil ont des teintes douces et bien distinctes : sauge (Parler), miel pâle (Jeux), brume (Ma journée), sable (Émotions).
- Le premier lancement a un bouton « Commencer maintenant » doré et une barre de progression dorée.
- Le mode sombre du téléphone garde le même esprit (fond vert nuit, accent miel).
- Aucun rouge. Aucune animation ajoutée. Aucune donnée touchée (cartes, photos, voix, essais, journaux).
- Seul le thème « Doux » (celui par défaut) change. Les thèmes Scolaire, Simple et Contraste restent comme avant.

## Exigences faites

- Couleurs du site appliquées au thème par défaut (nouveau fichier `css/lot-m-site.css`, chargé en dernier).
- Zéro rouge : vérifié par `tools/audit-zero-red.mjs` et par le nouveau test `tools/test-design-m.mjs`.
- Chaque couleur est expliquée dans `docs/design/palette.md`.
- Contraste du texte d'au moins 4,5:1, en clair et en sombre (vérifié par le test).
- Mouvement réduit respecté (réglage du téléphone et réglage de l'application).
- Nouveau fichier ajouté à la liste hors ligne de `sw.js`.
- Couleur de la barre du téléphone : crème du site (`index.html` et `manifest.webmanifest`).

## Exigences non faites et pourquoi

- La version reste 10.82. Changer la version oblige à modifier une dizaine de tests qui l'écrivent en dur. Le service worker cherche d'abord la version réseau, donc les téléphones reçoivent quand même le nouveau thème.
- Pas de photo ni de personnage du site dans l'application : la règle interdit d'ajouter des personnages ou des décors côté enfant.
- Les tests dans un vrai iPhone (Playwright WebKit) n'ont pas été lancés ici.

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1` → code de sortie 0. Les 20 dernières lignes :

```
✅ Lot design C : hub six sections, éditeur par zones, aperçu vivant et annulation vérifiés.
✅ Lot design D : cotation adulte, choix 96 px / 2 × 2, consignes traduites et planning protégé vérifiés.
✅ Lot design E : dénominateurs, période, graphique étiqueté, squelette et cabinet pseudonymisé vérifiés.
✅ Lot design F : écran fatal dans la coque, voile de thème borné, grille vide expliquée et mode secours vérifiés.
✅ Lot design G : typographie par rôle, RTL arabe, chiffres alignés et thème contraste vérifiés.
✅ Lot design H : contraste de la bande Doux, intensités ABC sans rouge et version 10.82 vérifiés.
✅ Lot L : fichiers, 11 langues, zéro rouge, palette, vie privée « Sur moi », promesse exacte et version 10.82 vérifiés.
✅ Lot M : thème Sapin & Miel chargé en dernier, mis en cache, zéro rouge, palette expliquée, contrastes ≥ 4,5:1, aucun mouvement.

988 couleurs hexadécimales analysées dans 197 fichiers.
Couleurs de contenu autorisées (objets, couleurs nommées, teints) :
  modules/clinique.js : 1 — nuancier des couleurs à nommer
  modules/ex-autonomy.js : 1 — nuancier des couleurs à nommer
  modules/ex-next.js : 2 — nuancier des couleurs à nommer
  modules/ex-online.js : 1 — nuancier des couleurs à nommer
  modules/ex-visual.js : 1 — nuancier des couleurs à nommer
  modules/friends.js : 24 — teints et vêtements des personnages
  modules/nour.js : 1 — joues du personnage Nour
  modules/visuals.js : 16 — pictogrammes (pomme, ballon, chaussure) et teints du visage
Rouges non autorisés : 0
```

## Vérifié sur quels appareils

- Chromium, profil « Pixel 5 » simulé, en clair et en sombre : premier lancement, Accueil, Parler, Jeux, Ma journée, Émotions.
- Pas encore vérifié sur un vrai iPhone ni sur un vrai Android.

## Questions pour Aziz

1. Faut-il passer en version 10.83 ? Il faudra alors mettre à jour les tests qui attendent 10.82.
2. Le doré du bouton « Dire la phrase » vous convient-il, ou préférez-vous le vert sapin plein ?
3. Faut-il aussi donner ces couleurs aux thèmes Scolaire et Simple, ou les laisser comme ils sont ?
