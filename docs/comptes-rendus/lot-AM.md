# Lot AM — Espace Psy et Espace orthophoniste (v11.09)

Demande d'Aziz (24/12/2026, 11:04) : créer l'espace du psychologue et celui de l'orthophoniste, d'après les meilleures applications et les études, « avec le même modèle de partage avec un pseudo anonyme par enfant ».

La recherche (applications, études, liens) est dans le dossier partagé : `espaces-pro/RECHERCHE.md`.

## Ce qui change pour la famille
- **Rien n'est effacé.** Le code KALI de l'enfant ne change pas. Il sert pour les deux professionnels.
- **Progrès › Partage avec le thérapeute** demande maintenant « Pour qui est cette fiche ? » : Psychologue, Orthophoniste ou Les deux. Chacun ne reçoit que ce qui sert à son métier.
- La liste des mots les plus dits ne part que si la famille laisse la case cochée. Un mot ajouté par la famille est compté, jamais écrit.
- Le plan du professionnel s'affiche sur l'accueil de l'adulte, avec les images à montrer. La famille répond « Oui », « Un peu » ou « Pas aujourd'hui ». Le professionnel voit ces réponses dans la fiche suivante.
- Le plan de l'un n'enlève plus les objectifs de l'autre.
- L'enfant ne voit rien de tout cela.
- Les feuilles imprimées n'ont plus de page blanche à la fin (défaut ancien, toute l'application).

## Ce qui change pour le professionnel
Le même cabinet, les mêmes dossiers, et deux boutons en haut : « Espace Psy » et « Espace orthophoniste ». Le profil choisi au départ ouvre le bon espace.

- **Espace Psy** : un bilan de 28 jours ; les moments difficiles et les messages utilisés à la place, sur le même dessin ; pour chaque comportement, ce qui se passe juste avant et juste après ; sommeil et santé à côté ; « Ma lecture », que lui seul remplit.
- **Espace orthophoniste** : messages de l'enfant et de l'adulte qui montre ; à quoi servent les mots ; mots par type ; longueur des phrases ; sons par place dans le mot ; ateliers et petites mesures.
- **Dans les deux** : une échelle à cinq marches par objectif, un plan court à envoyer à la famille, une page A4 à imprimer.

## Exigences faites
- L AM-01 : la fiche porte le détail pour le psychologue, l'orthophoniste, ou les deux, au choix de la famille.
- L AM-02 : aucun prénom, aucune note écrite, aucune photo, aucune voix dans la fiche. Fiche la plus lourde essayée : 12 Ko, pour 64 Ko permis.
- L AM-03 : une ancienne fiche s'ouvre comme avant. L'espace dit qu'il manque le détail, sans montrer de zéro.
- L AM-04 : deux fiches du même jour (une par métier) se complètent dans le même dossier.
- L AM-05 : l'application ne devine jamais la cause d'un comportement. Elle compte ; le psychologue lit.
- L AM-06 : trop peu de notes : « trop peu de notes pour comparer », jamais un pourcentage.
- L AM-07 : plan de retour, deux aides au plus avant et deux après, une seule observation de 14 jours, cinq mots au plus.
- L AM-08 : tous les textes en français et en arabe ; ceux de la famille aussi en darija.
- L AM-09 : marche sans internet, aucune nouvelle requête, aucun mot médical, aucun rouge, rien dans l'écran de l'enfant.

## Exigences non faites et pourquoi
- **Aucun psychologue et aucune orthophoniste n'a essayé ces espaces.** Il en faut un de chaque avant de les annoncer.
- 276 textes arabes (dont 67 aussi en darija) attendent une personne dont c'est la langue : `espaces-pro/TEXTES_A_RELIRE.csv` dans le dossier partagé. En darija, « كيضر راسو » (se faire mal) est à vérifier en premier.
- Les deux espaces passent par un fichier, comme le cabinet d'aujourd'hui. L'envoi par internet de l'Espace Pro porte le même détail, mais il n'a pas été essayé avec un vrai compte.
- « Ma lecture » et l'échelle restent sur l'appareil du professionnel : elles ne partent ni à la famille ni au serveur.
- Un pseudo n'est pas un anonymat complet : la famille et le professionnel savent qui est derrière le code. La loi 09-08 s'applique toujours.
- Pas de rendez-vous, de messagerie ni de facture : ce n'est pas le rôle de Kalimati.
- La voix ne dit pas les nouveaux textes de l'adulte. Aucun son n'a été fabriqué ni touché.

## Fichiers Supabase
Aucun.

## Tests lancés et résultat
- `npm test` : 150 commandes, 0 échec, le 24/12.
- `tools/test-lot-am.mjs` : 9 blocs, nouveau.
- `tools/e2e/lot-am-espaces.spec.mjs` : 5 essais, nouveau. Famille → fiche → cabinet → plan → famille → réponse, puis tout en arabe, page imprimée comprise.
- Tous les essais du téléphone Android (Chromium) : 285 sur 286. Le dernier compare avec une très ancienne version, absente de la copie de travail ; il tourne chez GitHub.

```
✅ L AM-07 — le plan : version 1 sans ajout, version 2 avec ; listes fermées ; le plan d’un métier n’enlève pas les objectifs de l’autre
✅ L AM-08 — réponses de la famille, textes en quatre écritures, 1038 mots nommés
✅ L AM-09 — hors ligne, aucune requête, aucun mot médical, aucun rouge, rien dans l’écran de l’enfant
✅ Lot AM : Espace Psy, Espace orthophoniste et partage par un seul code.
150 commandes, 0 échec(s)
```

## Vérifié sur quels appareils
- Écrans photographiés un par un : téléphone clair (français), téléphone sombre (arabe), tablette noir et blanc (français), pages A4 (français et arabe). Enfant inventé, huit semaines de notes.
- Aucun vrai téléphone, aucune vraie imprimante.

## Corrigé juste avant la mise en ligne
- Une carte supprimée par la famille sortait du tableau « À quoi servent les mots » : ses anciens messages gardent maintenant leur place. « S'il te plaît » et « Où est ? » y entrent aussi.
- Ce tableau ne range que 11 petits mots de départ (encore, non, bonjour…). L'écran et la page à imprimer le disent maintenant.
- Cabinet vide : la phrase « Vous êtes orthophoniste ? » s'affichait aussi au psychologue.

## Mise en ligne
- Aziz, le 24/12 à 13:58 : « Applique les espaces et publie les ». Site seulement. L'application iPhone reste en 11.07, pour son envoi à Apple.
- La 11.09 part de la 11.08 en ligne : ses sons, sa liste de sons et ses mesures n'ont pas bougé.
- Tant que l'application iPhone est en 11.07, elle n'a pas les deux espaces. Un plan envoyé par un psychologue ou une orthophoniste ne s'y ouvre pas : la famille lit « Ce fichier n'est pas un plan Kalimati valide » (corrigé le 25/12 : ce compte rendu annonçait « plan trop récent », c'était faux). Sur le site, tout marche.
- Copie de secours : branche `sauvegarde-main-avant-11.09`.

## Questions pour Aziz
1. Qui peut essayer l'Espace Psy et l'Espace orthophoniste, avec le lien d'essai ou sur le site ?
2. Quand mettre les deux espaces dans l'application iPhone ? Après la réponse d'Apple, c'est le plus simple.
