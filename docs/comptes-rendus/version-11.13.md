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

| | Type iPhone, 11.12 | Type iPhone, 11.13 | Type Android, 11.12 | Type Android, 11.13 |
|---|---|---|---|---|
| Première ouverture | 4 912 | 88 | 4 944 | 84 à 96 |
| Chaque réouverture | 307 | 1 | 306 | 1 |
| Une mise à jour (un numéro et une feuille de style changés) | 730 | 5 | 729 | 5 |
| Navigateur sans mémoire, à chaque ouverture | 406 | 407 | 353 | 305 |

Type Android, l'écart vient de l'accueil : il demande parfois une dizaine de sons avant l'arrivée des paquets.

Dans le Safari de l'iPhone simulé d'Apple (iPhone 17, iOS 26.5) : 89 à la première ouverture, 2 ou 3 à une réouverture, 6 ou 7 à une mise à jour.

Une mise à jour qui change beaucoup de sons ou d'images coûte plus : un paquet pour 12 sons manquants ou plus, sinon une demande par son.

## Comment ça marche
- À la publication, `tools/paquets.mjs` range les fichiers en 57 paquets d'environ 1 Mo. Il écrit aussi l'empreinte de chaque fichier.
- Le téléphone déballe chaque paquet. Il ne garde un fichier que si son empreinte est la bonne.
- Les fichiers restent aussi publiés un par un, pour les petites mises à jour et les vieux navigateurs.
- Dans le dépôt et dans l'application iPhone et Android, rien de tout cela n'est actif. L'empreinte est vide, et la page lance l'application comme en 11.12. Seule la publication du site change ces deux lignes.

## La vitesse d'ouverture
- Réseau ordinaire imité (un dixième de seconde par fichier), application déjà installée : 6 secondes en 11.12, environ 1 seconde en 11.13.
- Sur l'iPhone simulé d'Apple, avec un site sans aucun délai : 5,5 secondes en 11.12, 8,7 secondes en 11.13. Cette machine est lente, et sa mémoire se réveille lentement. Sur un vieux téléphone relié à un très bon réseau, l'ouverture peut donc être plus lente qu'avant. À regarder sur un vrai téléphone.

## Les sons
- Aucun son n'est réencodé ni modifié.
- 3 443 sons datés sur 3 443 sont identiques, à l'octet près, à ceux du dépôt. C'est vérifié à chaque publication, et la publication s'arrête au premier écart.
- Dans les deux navigateurs, les sons rangés sont relus un par un et comparés à ceux du dépôt.
- Un son absent dont le site a déjà une autre version n'est jamais remplacé par cette autre version.

## Ce que j'ai essayé de casser
- Réseau coupé au milieu, fichier coupé en deux, site en panne, site très lent, borne wifi qui répond à la place du site.
- Téléphone plein, un peu ou tout à fait. Les autres sons restent, et l'appareil n'est jamais bloqué sur une vieille version.
- Copie effacée par le navigateur, en entier ou en partie. Elle se refait toute seule.
- Une version publiée qui ne démarre pas. La correction arrive toute seule, ou en touchant « Réessayer ». Type Android, il faut souvent le toucher deux fois : c'est le navigateur qui tarde. En 11.12, une fois suffisait.
- Deux publications sous le même numéro, le site qui change au même moment, plusieurs fenêtres.
- Passage depuis la 11.12, et depuis des versions plus anciennes. Le dossier de l'enfant est toujours là.
- Liens d'essai, pages Découvrir, voix amazighes, invitation par lien.

Une deuxième relecture, faite exprès pour casser la première écriture, a trouvé 11 défauts. Les mesures et les essais répétés en ont montré trois autres :
- Fermer puis rouvrir très vite pouvait mélanger deux versions.
- Un téléphone lent à se réveiller redemandait tout au site. Vu sur l'iPhone simulé d'Apple : 308 demandes avant, 2 ou 3 après.
- Type iPhone, une première visite rechargée aussitôt attendait 8 secondes : le navigateur oublie parfois de lancer l'installation. L'application s'ouvre maintenant après une seconde environ.

Les 14 sont corrigés.

## Tests lancés et résultat
- `npm test` : 155 contrôles sur 155. Trois nouveaux : `test-version-legere`, `test-paquets`, `test-demarrage`.
- Essais en navigateur : les 6 groupes sont verts, 1 124 essais (cfb8863).
- `tools/e2e/version-legere.spec.mjs`, dans les deux navigateurs, répété : 240 essais sur 240.
- 44 pannes glissées exprès dans `sw.js` : les 44 sont vues par les contrôles.
- Page rechargée aussitôt, type iPhone : 1 350 fois, aucun raté. Sur les 450 chronométrées, l'application est là en 2 secondes au plus.
- iPhone simulé d'Apple (iPhone 17, iOS 26.5) : 89 demandes à la première ouverture, 2 ou 3 à une réouverture, 7 à une mise à jour. 3 443 sons relus, tous bons. Coupure en pleine installation et réveil lent : réussis. 14 réouvertures de chaque version, tour à tour sur la même machine : l'accueil arrive chaque fois.
- L'application iPhone et Android : mêmes fichiers qu'en 11.12, sauf le numéro, `app-update.js`, `sw.js` et `demarrage.js`. Les deux derniers n'y servent pas. Les deux applications se fabriquent sans erreur.

## Ce qu'il faut savoir avant de publier
- **Le coût de la publication :** un appareil déjà installé en 11.12 fait une dernière ouverture à l'ancienne, 314 demandes au lieu de 307. Ensuite, 1 à 3 par ouverture. Sur un réseau très lent, cette dernière ouverture n'en demande que 16.
- Ses sons et ses images passent d'une version à l'autre sans être redemandés.
- **Une autre correction à publier ?** Mieux vaut la mettre dans la même publication. Une version de plus à l'ancienne coûte environ 730 demandes par appareil. Cette branche part de la 11.12 (e14fbbb).
- **Retour en arrière :** ne pas remettre l'ancienne version telle quelle. Publier le contenu voulu avec le nouveau `sw.js` et un numéro plus grand.
- **Un navigateur sans mémoire :** la page ouverte dans Instagram sur iPhone, par exemple, demande encore plus de 300 fichiers à chaque ouverture.

## Deux ratés rares, non corrigés
Type iPhone, dans le navigateur d'essai. Il faut fermer la page et la rouvrir dans la même fraction de seconde. Environ 1 300 essais répétés en 11.13.
- Page blanche au retour, quand une nouvelle version attendait : 1 fois dans ces essais, et 1 fois dans une autre mesure. Le navigateur ne finit pas de mettre la nouvelle version en place. Ouvrir l'application une deuxième fois a suffi, la seule fois où j'ai pu l'essayer.
- Nouvelle version pas arrivée à cette ouverture : 2 fois. La page avait été fermée pendant que le navigateur cherchait la mise à jour. Je pense, sans l'avoir prouvé, qu'il faut fermer le navigateur pour qu'elle arrive.
- La même série en 11.12 : 600 essais, aucun raté. C'est trop peu pour savoir si ces ratés sont nouveaux.
- Piste, non vérifiée : dans `activate` de `sw.js`, ne plus attendre la fin de `clients.claim()`.

## Pas vérifié
- Un vrai téléphone, tenu en main, et d'abord le temps d'ouverture.
- Sur l'iPhone simulé, une réouverture sur une machine très lente n'a donné aucun signe pendant 20 secondes, une seule fois. Je pense que la machine était seulement lente : une autre fois, la page y est arrivée après 20 secondes. Pas revu en 14 réouvertures.
- La navigation privée sur iPhone, après une coupure en pleine installation. Le navigateur d'essai y perd la copie : l'application s'ouvre, mais redemande tout au site.
- Le vrai compteur de l'hébergeur. Les nombres viennent d'un site local.
- La page ouverte dans Instagram, Facebook ou WhatsApp.

## Une fausse piste, à ne pas refaire
- L'attente de 8 secondes ne venait pas de la façon de charger `modules/demarrage.js` (script ordinaire ou « module ») : des centaines de rechargements de chaque, même résultat.
- Le service worker est bien réveillé et répond. WebKit n'envoie simplement jamais l'événement `install`, parce que la page qui le demandait a disparu. Le navigateur le garde dans cet état tant qu'il n'a pas été fermé.
- Les essais en navigateur utilisent le site publié (`tools/serve.mjs --artifact`), donc `modules/demarrage.js`. Un essai qui prépare ses données avant l'application doit attendre ce fichier, pas `app.js`.
