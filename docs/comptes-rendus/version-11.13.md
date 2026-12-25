# Version 11.13 — demander beaucoup moins de fichiers au site

**Préparée seulement, sur la branche `version-legere-11.13`.** Rien n'est en ligne. Aziz n'a pas encore dit oui.

## Pourquoi
- L'hébergeur offre 1 million de demandes par mois. Le 25 décembre, le site en était à 919 000.
- Chaque fichier demandé compte, même quand rien n'a changé.
- Un appareil neuf demandait plus de 4 900 fichiers, un par un. Chaque ouverture en redemandait plus de 300.

## Ce qui change pour la famille
- L'application s'ouvre depuis le téléphone. Elle demande au site une seule chose : y a-t-il une nouvelle version ?
- À la première visite, tout arrive en quelques paquets.
- Une mise à jour ne demande que les fichiers changés.
- Une nouvelle version se télécharge pendant une ouverture. Elle s'affiche à l'ouverture suivante, ou quand l'application passe en arrière-plan. Avant, elle s'affichait tout de suite.
- Les sons, les images, les cartes et le dossier de l'enfant ne changent pas.

## Les demandes, avant et après
Mesurées sur un site local qui compte comme l'hébergeur, dans de vrais navigateurs. Aucune ouverture du site en ligne.

@@MESURES@@

## Comment ça marche
- À la publication, `tools/paquets.mjs` range les fichiers en 57 paquets d'environ 1 Mo. Il écrit aussi l'empreinte de chaque fichier.
- Le téléphone déballe chaque paquet. Il ne garde un fichier que si son empreinte est la bonne.
- Les fichiers restent aussi publiés un par un, pour les petites mises à jour et les vieux navigateurs.
- Dans le dépôt et dans l'application iPhone et Android, rien de tout cela n'est actif : l'empreinte est vide.

## Les sons
- Aucun son n'est réencodé ni modifié.
- 3 443 sons datés sur 3 443 sont identiques, à l'octet près, à ceux du dépôt. C'est vérifié à chaque publication, et la publication s'arrête au premier écart.
- Dans les deux navigateurs, les sons rangés sont relus un par un et comparés à ceux du dépôt.
- Un son absent dont le site a déjà une autre version n'est jamais remplacé par cette autre version.

## Ce que j'ai essayé de casser
- Réseau coupé au milieu, fichier coupé en deux, site en panne, site très lent, borne wifi qui répond à la place du site.
- Téléphone plein, un peu ou tout à fait. Les autres sons restent, et l'appareil n'est jamais bloqué sur une vieille version.
- Copie effacée par le navigateur, en entier ou en partie. Elle se refait toute seule.
- Une version publiée qui ne démarre pas. Toucher « Réessayer » suffit à recevoir la correction.
- Deux publications sous le même numéro, le site qui change au même moment, plusieurs fenêtres.
- Passage depuis la 11.12, et depuis des versions plus anciennes. Le dossier de l'enfant est toujours là.
- Liens d'essai, pages Découvrir, voix amazighes, invitation par lien.

Une deuxième relecture, faite exprès pour casser la première écriture, a trouvé 11 défauts. Les 11 sont corrigés, et chacun a son essai.

## Tests lancés et résultat
@@TESTS@@

## Ce qu'il faut savoir avant de publier
@@COUT@@
- **Retour en arrière :** ne pas remettre l'ancienne version telle quelle. Publier le contenu voulu avec le nouveau `sw.js` et un numéro plus grand.
- **Un navigateur sans mémoire :** la page ouverte dans Instagram sur iPhone, par exemple, demande encore plus de 300 fichiers à chaque ouverture.

## Pas vérifié
- Un vrai téléphone, tenu en main.
- Le vrai compteur de l'hébergeur. Les nombres viennent d'un site local.
- La page ouverte dans Instagram, Facebook ou WhatsApp.
