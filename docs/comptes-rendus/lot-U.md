# Lot U — démarrage et accueil par profil (v10.91)

## Ce qui change pour la famille
- Rien pour le parent : le premier lancement garde son bouton « Commencer maintenant » et ses trois étapes.
- Sous ce bouton, une ligne « Vous êtes professionnel ? » propose trois démarrages : orthophoniste, pédopsychiatre ou psychologue, AVS / enseignant / éducateur.
- Chaque professionnel choisit sa langue, son point de départ, puis voit son espace prêt.
- L'accueil d'un professionnel montre ses portes : cabinet, ateliers, suivi, journée, séance à l'école.
- En mode adulte, la ligne « Profil de cet appareil · Changer » permet de changer de profil. Rien n'est effacé.
- Pour l'école et le cabinet, le lieu de la séance de mesure est déjà choisi.

## Exigences faites
L U-01, L U-02, L U-03, L U-04, L U-05, L U-06, L U-07, L U-08, L U-09.

## Exigences non faites et pourquoi
- Aucune. Les textes darija et arabe sont nouveaux : ils doivent être relus par un locuteur natif.

## Tests lancés et résultat
`npm test` (Node 22), sortie réelle, 20 dernières lignes :

```
✅ L V-03 — sauvegarde et exports : cache privé puis feuille de partage
✅ L V-04 — voix, sauvegarde, mise à jour et exports branchés ; aucune requête
✅ L V-05 — racine sans dépendance, coque Capacitor 9 figée dans mobile/
✅ L V-06 — fichiers embarqués, débogage coupé, pas de détour réseau
✅ L V-07 — Android : pas de sauvegarde Google, permissions micro et caméra seulement, version 10.91
✅ L V-08 — iOS : micro, caméra et photos expliqués, version 10.91
✅ L V-09 — www fabriqué depuis la liste du site, construction Android/iOS sur GitHub, pas d’inscription Espace Pro dans l’appli
✅ Lot V : coque iOS / Android prête à construire, sans rien changer dans le navigateur.

1001 couleurs hexadécimales analysées dans 220 fichiers.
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

Lignes du Lot U dans la même sortie :

```
✅ L U-01 — quatre profils, parent par défaut
✅ L U-02 — mémoire du profil sûre, clé locale sans préfixe « kalimati- »
✅ L U-03 — textes complets en français, darija et arabe, sans mot médical interdit
✅ L U-04 — départs propres à l’orthophoniste, au pédopsychiatre et à l’école
✅ L U-05 — lieu de séance choisi d’avance pour l’école et le cabinet
✅ L U-06 — aucune requête réseau, stockage par KalimatiStorage
✅ L U-07 — un seul bouton principal pour le parent, démarrage pro à part
✅ L U-08 — accueil, ligne « Profil de cet appareil », précache hors ligne
✅ L U-09 — changer de profil n’efface aucune donnée
✅ Lot U : profils, démarrages, accueil et vie privée vérifiés.
```

Parcours dans un vrai navigateur : `tools/e2e/lot-u-profils.spec.mjs` (4 tests), lancés par GitHub sur la branche.

## Vérifié sur quels appareils
- Tests Node sur le serveur de travail.
- Navigateurs simulés de GitHub (iPhone WebKit, Android Chromium, Chrome sans cache).
- Pas encore sur un vrai téléphone.

## Questions pour Aziz
1. Les textes darija et arabe des profils te conviennent-ils ? (fichier `modules/profile-data.js`)
2. À la fin du démarrage orthophoniste ou pédopsy, le cadenas adulte s'ouvre (un adulte est devant l'écran). Ça te va ?
3. Pour l'école, la case « cacher les jeux pendant la classe » est cochée par défaut. Ça te va ?
