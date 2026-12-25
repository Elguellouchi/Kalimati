# Lot AN — Chaque mot a une image à lui, jamais celle de sa catégorie

Demande d'Aziz (25/12/2026, 10:58) : « Reprends les images ». Branche `lot-an-images-mots`, faite depuis la 11.10 (main 3990b7b). Rien dans main, rien en ligne, aucun numéro de version changé.

## Ce qui change pour la famille
- **Chaque mot du lexique a une image faite pour lui.** Quelques-unes servent à deux ou trois cartes proches : « Rien » et « Vide », « Bain » et « Baignoire ». En tout, 68 cartes sur 1 029 partagent une image, en 33 groupes. Avant, 771 cartes montraient l'image de leur catégorie : « Lumière » montrait une baignoire.
- **Une image choisie par la famille reste.** Une photo, un autre emoji ou un autre mot gardent leur image (réponse 61 d'Aziz). Avant, sur 291 mots connus de Mulberry, un autre emoji choisi par la famille ne se voyait pas.
- **Rien n'est changé dans les téléphones.** Seul le dessin affiché change. Aucune carte n'est réécrite.
- « Tablette » montrait un téléphone. Elle montre une tablette. Les 91 autres cartes de départ ne changent pas.
- Dans l'espace de l'adulte, sur un téléphone, « Brouillon » cachait le dessin des petites cartes. Il n'en reste que la pastille.
- Les dessins marchent sans internet. Ils ajoutent 2,8 Mo.

## Exigences faites
- L AN-01 : 936 mots du lexique sur 936 ont une image. Le tableau `lexique/images-lexique.csv` dit, mot par mot, le dessin, son origine et l'avis.
- L AN-02 : 920 dessins différents. Aucun ne sert à plus de deux mots.
- L AN-03 : des dessins libres seulement (Mulberry, OpenMoji, dessins de Kalimati faits avec eux). L'auteur et la licence sont dans « À propos » et dans les dossiers. Rien d'autre dedans : ni police, ni photo, ni programme. Gardés hors ligne.
- L AN-04 : le choix de la famille passe avant tout.
- L AN-05 : la vraie carte, dans les trois styles d'images. Un mot sans emoji juste montre son dessin dans les trois.
- L AN-06 : le même dessin dans Parler, le classeur, les ateliers, les demandes de l'enfant, le plan reçu, l'éditeur et la grille partagée.

Les 936 mots et « Tablette », comptés dans le tableau : 800 dessins repris du travail arrêté le 23/12, 123 remplacés, 13 nouveaux (12 mots sans dessin et le chiffre 9), 1 carte de départ corrigée. Mon avis, après la deuxième relecture : 868 justes, 69 douteux.

## Exigences non faites et pourquoi
- **Aziz n'a pas encore répondu.** La page de choix est à sa disposition depuis le 25/12 à 12:37. Les doutes y sont en premier.
- **L'enfant ne voit pas encore ces mots.** Un mot du lexique reste caché tant que deux orthophonistes ne l'ont pas relu (décision du 5/12). Il se voit dans l'espace de l'adulte, ou quand la famille le garde. Cette règle n'est pas touchée.
- Aucune orthophoniste n'a relu les dessins.
- Le numéro de version n'est pas changé. Il devra l'être au moment de publier, sinon les téléphones gardent l'ancienne copie.
- Vus au passage, pas touchés : dans l'espace de l'adulte, « 📝 Formes » cache le mot des petites cartes ; sur un téléphone, « Commissariat », « Réfrigérateur », « Pamplemousse » et « Bibliothécaire » sont coupés à la fin.
- Les jeux gardent leurs images d'avant : ils n'utilisent pas la nouvelle liste.

## Deuxième relecture, le même jour
Une relecture sévère a trouvé des dessins faux ou faibles que j'avais notés justes. « Front » : la flèche touchait les cheveux. La règle est maintenant : un dessin que je ne peux pas défendre en une phrase est refait, ou passe dans les doutes.
- Refaits : Front, Viande, Boucherie, Boucher, Huile, Vinaigre, Long, Court, Rapide, Coloré, Mouillé, Sec, Humide, Beau, Joli, Drôle, Repos, Pause, Promenade, Tortue, Ici, Parler, Sourire, Demain, Hier.
- Sens du mouvement corrigé : Rapide (les traits étaient devant la voiture), Charrette (l'âne regardait la charrette), Sortie scolaire (le car roulait vers l'école).
- Passés dans les doutes : 21 mots de plus.

## Tests lancés et résultat
- `npm test` : 151 commandes, 0 échec, le 25/12. Nouveau : `tools/test-lot-an.mjs` (6 blocs).
- `tools/e2e/lot-an-images.spec.mjs` : 3 essais, nouveau. Quatre dossiers relus carte par carte ; choix de la famille dans les trois styles ; sans internet.
- Deux contrôles ont changé de règle, sans rien accepter de plus large que ce lot : le nom « Mulberry Symbols » dans les crédits en arabe, et la nouvelle liste comptée dans les images utilisées.

```
✅ L AN-01 — 936 mots du lexique sur 936 ont leur dessin
✅ L AN-02 — 920 dessins différents, aucun ne sert à plus de deux mots
✅ L AN-03 — dessins libres et sans rien d'autre dedans, gardés hors ligne (4.1 Mo ; 5.9 Mo avec toutes les images et polices)
✅ L AN-04 — un mot, un emoji ou une photo choisis par la famille ne changent jamais
✅ L AN-05 — vraies cartes : dessin du mot, choix de la famille gardés, cartes de départ inchangées
✅ L AN-06 — Parler, classeur, ateliers, demandes de l’enfant, plan reçu, éditeur et grille partagée montrent le même dessin
```

## Vérifié sur quels appareils
- Écran de téléphone (390 de large) dans un vrai navigateur, profil neuf, tous les mots posés : chaque dessin regardé à sa vraie taille, thème clair ; trois dossiers en thème sombre.
- Navigateurs de l'iPhone et d'Android, chez GitHub. Premier envoi (6cbe44f3) : six séries sur six, 1 097 essais passés, 0 échec.
- Après le sens du mouvement (0d5b44b4) : cinq séries sur six. Un essai a échoué une fois, « un worker principal v10.45 déjà actif met encore /essai/ dans son cache ».
  - Cause : l'essai lisait l'ancien cache en trois fois, alors que la nouvelle version l'efface 0,2 à 1 seconde après. C'est le ménage normal de l'application. Le même délai existe sur main : les dessins n'y sont pour rien.
  - Correction : l'essai lit tout d'un seul coup, avec les mêmes exigences. Joué dix fois de suite ici : dix fois vert.
- Dernier envoi (cd6544e5) : six séries sur six, 1 097 essais passés, 0 échec, 25/12 à 13:26. L'essai corrigé est vert.
- Aucun vrai téléphone.

## Questions pour Aziz
- Quels dessins faut-il changer ? (page de choix)
- Cinq cartes de départ : garder l'image d'aujourd'hui, ou prendre celle que je propose ? Pain (pain rond), Eau (verre d'eau bleue), Grand et Petit (un grand et un petit ours), Dessin animé (écran allumé). Rien n'est changé sans sa réponse.
