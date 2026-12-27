# Version 11.13 — demander beaucoup moins de fichiers au site

**Aziz a dit oui le 26 décembre 2026 à 23 h 04** (« Oui pour la 11.13 ») : le site app.kalimati.ma, puis TestFlight. Rien n'est envoyé à Apple pour examen.

Le site est chez Cloudflare depuis le même jour (`docs/comptes-rendus/demenagement-cloudflare.md`). Les demandes n'y sont plus comptées. La version légère garde son intérêt : une ouverture demande un seul fichier au lieu de 300.

## Publication (27 décembre 2026)
- **Site app.kalimati.ma : 0 h 15**, commit `ed9ce1a`. 5 069 adresses comparées, 0 écart.
- Appareils vides, types iPhone et Android : première ouverture, réouverture, sans internet, sons.
- De la 11.12 à la 11.13 sur le vrai site : un passage type iPhone et six types Android. Dossier intact, 4 537 fichiers gardés tous justes, une seule version à la fin.
- « آه غلطت » sur le vrai site, sur les deux types : le son choisi joue, la voix du téléphone se tait, sans internet aussi.
- **Un raté, expliqué :** un appareil en 11.12, ouvert 7 secondes après la publication, est resté sans accueil. Rejoué sur une imitation : si un serveur de Cloudflare donne encore l'ancienne version, un fichier neuf manque. « Réessayer » s'affiche au bout de 10 secondes et suffit, le dossier est là (types iPhone et Android). Une fois en 11.13, l'application s'ouvre depuis sa copie : elle ne risque plus cela.
- **TestFlight : reçue par Apple à 0 h 53**, numéro 1113.21, même commit `ed9ce1a`. Rien envoyé pour examen.
- Les essais automatiques ont repassé sur ce commit : un essai (« les deux hébergeurs répondent tour à tour ») a raté sur les deux types. C'est le raté expliqué plus haut ; il dépendait de l'ordre des réponses. L'essai accepte maintenant l'accueil ou « Réessayer », et un nouvel essai rejoue ce cas à coup sûr.
- Pas vérifié : un vrai téléphone, l'affichage de la 11.13 dans TestFlight, et le journal de fabrication de Cloudflare.

## Deux choses dans cette version
- **Le bouton « آه غلطت » :** il joue de nouveau le son choisi par Aziz. Avant, le petit singe collé au texte faisait parler la voix du téléphone.
- **Le site plus léger :** beaucoup moins de fichiers demandés à l'hébergeur. C'est l'essentiel de ce compte rendu.

## Le bouton « آه غلطت »
- Aucun dessin n'est plus lu à voix haute, dans les 15 langues. À l'écran, un seul singe au lieu de deux.
- Le détail est dans `docs/comptes-rendus/dessins-non-dits.md` (branche `dessins-non-dits`, 12f9471, réunie ici).
- Vérifié après la réunion : le son `dit-cc9e1702` sort d'un paquet, identique à celui du dépôt. Il joue à la première ouverture, à la réouverture et sans internet, type iPhone et type Android. La voix du téléphone se tait.
- 3 753 textes darija demandés à l'application réunie, dont 400 avec un singe collé. Chaque fois, un son enregistré est joué, il est dans un paquet, et la voix du téléphone n'est jamais appelée.
- La réunion n'a créé aucun défaut que j'aie pu voir. Un seul fichier était à réunir à la main : la liste des contrôles.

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
Réseau ordinaire imité dans les navigateurs d'essai (un dixième de seconde par fichier), application déjà installée : 6 secondes en 11.12, environ 1 seconde en 11.13.

Safari de l'iPhone simulé d'Apple, fermé puis rouvert, les deux versions tour à tour. Temps médian entre le toucher et l'accueil :

| | 11.12 | 11.13 |
|---|---|---|
| Première machine, site sans aucun délai (8 fois) | 17,7 s | 12,2 s |
| Deuxième machine, site sans aucun délai (8 fois) | 12,5 s | 11,5 s |
| Première machine, un dixième de seconde par fichier (4 fois) | 21,1 s | 13,1 s |
| Deuxième machine, un dixième de seconde par fichier (4 fois) | 19,9 s | 12,0 s |

- Une mesure d'avant disait le contraire : 8,7 secondes en 11.13, 5,5 en 11.12 (14 fois, une seule machine, comptées à partir du réveil du site). Ces deux autres machines ne le confirment pas. Les machines prêtées par GitHub sont très inégales.
- Ces temps ne sont pas ceux d'un vrai téléphone : Safari lui-même met environ 4 secondes à démarrer dans le simulateur. Ils servent à comparer.

**Où passe le temps en 11.13, mesuré avec une horloge dans la page et dans `sw.js` :**
- Premier accès à la mémoire hors ligne du navigateur : 3,0 à 3,3 secondes. C'est la plus grosse part, et c'est l'attente que le premier compte rendu supposait.
- Vérification que la copie est entière : 0,3 à 0,4 seconde.
- De la page à l'accueil, avec ses 301 fichiers de code : 2,6 à 3 secondes.

**Ces 3 secondes dépendent du nombre de fichiers gardés sur le téléphone.** Mesuré avec de petits sites inventés, sur deux machines, 7 fois chacun :

| Mémoire hors ligne | Premier accès, temps médian |
|---|---|
| 1 fichier | 0,01 s |
| 400 fichiers | 0,4 à 0,5 s |
| 4 900 fichiers, comme la 11.12 | 3,2 à 3,7 s |
| 400 et 4 500 fichiers, comme la 11.13 | 3,3 à 3,9 s |
| 400 fichiers et 45 paquets de 1 Mo | 0,4 s |

- La 11.12 a donc la même attente. Mais elle demande d'abord les fichiers au site, sans attendre sa mémoire.
- **Évitable en grande partie :** garder les sons en paquets sur le téléphone, au lieu d'un fichier par son. C'est un autre rangement des sons, à écrire et à essayer à part. Pas fait ici.
- Avant de s'y mettre, il faut le temps d'ouverture d'un vrai iPhone. S'il est bon, ce travail est inutile.
- Essayé aussi : ne plus attendre la grande liste des sons pour donner la page. Elle ne coûte qu'un centième de seconde. Aucun gain net, donc pas gardé.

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
- `npm test` : 156 contrôles sur 156. Quatre nouveaux : `test-version-legere`, `test-paquets`, `test-demarrage`, `test-dessins-non-dits`.
- Deux essais en navigateur ajoutés après la réunion : « آه غلطت » sorti d'un paquet, et la version légère sur un lien d'essai (`/essai/`) : 89 demandes à la première ouverture, 1 ou 2 à la réouverture.
- Essais en navigateur sur la version réunie : les 6 groupes sont verts, 1 140 essais (9676c73).
- Avant la réunion, `tools/e2e/version-legere.spec.mjs` répété dans les deux navigateurs : 240 essais sur 240. La réunion ne touche pas à `sw.js`.
- 44 pannes glissées exprès dans `sw.js` : les 44 sont vues par les contrôles.
- Avant la réunion, page rechargée aussitôt, type iPhone : 1 350 fois, aucun raté. Sur les 450 chronométrées, l'application est là en 2 secondes au plus.
- Avant la réunion, iPhone simulé d'Apple (iPhone 17, iOS 26.5) : 89 demandes à la première ouverture, 2 ou 3 à une réouverture, 7 à une mise à jour. 3 443 sons relus, tous bons. Coupure en pleine installation et réveil lent : réussis. 14 réouvertures de chaque version, tour à tour sur la même machine : l'accueil arrive chaque fois.
- L'application iPhone et Android : mêmes fichiers qu'en 11.12, sauf la correction du bouton, le numéro, `app-update.js`, `sw.js` et `demarrage.js`. Les deux derniers n'y servent pas. Les deux applications se fabriquent sans erreur sur la version réunie.

## Ce qu'il faut savoir avant de publier
- **Le coût de la publication :** un appareil déjà installé en 11.12 fait une dernière ouverture à l'ancienne, environ 320 demandes au lieu de 307. Ensuite, 1 à 3 par ouverture. Sur un réseau très lent, cette dernière ouverture n'en demande que 16.
- Ses sons et ses images passent d'une version à l'autre sans être redemandés.
- **Une autre correction à publier ?** Mieux vaut la mettre dans la même publication. Une version de plus à l'ancienne coûte environ 730 demandes par appareil. C'est fait pour le bouton « آه غلطت ». Cette branche part de la 11.12 (e14fbbb).
- **Retour en arrière :** ne pas remettre l'ancienne version telle quelle. Publier le contenu voulu avec le nouveau `sw.js` et un numéro plus grand.
- **Un navigateur sans mémoire :** la page ouverte dans Instagram sur iPhone, par exemple, demande encore plus de 300 fichiers à chaque ouverture.

## Un raté rare, non corrigé, déjà là en 11.12
Type iPhone, dans le navigateur d'essai. Il faut fermer la page et la rouvrir dans la même fraction de seconde, pendant qu'une nouvelle version attend. La page reste blanche. Ouvrir l'application une deuxième fois a suffi, 25 fois sur 25.

| | Réouvertures très rapides | Navigateur bloqué | dont page blanche |
|---|---|---|---|
| 11.12 | 1 650 | 8 | 5 |
| 11.13 | 1 587 | 9 | 9 |
| 11.13 avec le changement essayé | 1 457 | 6 | 6 |

- **Ce n'est pas nouveau :** le navigateur se bloque aussi souvent en 11.12, environ 1 fois sur 200. La première série (600 fois en 11.12, aucun raté) était trop petite, sur des machines moins chargées.
- En 11.12, l'accueil était quand même là 3 fois sur 8. Le nombre de pages blanches, 5 contre 9, est trop petit pour dire si la 11.13 en fait un peu plus.
- **La piste `clients.claim()` est fausse.** Ne plus l'attendre ne change rien. Elle finit en un centième de seconde, et le navigateur reste quand même bloqué. Le changement n'est pas gardé.
- **La cause est dans le navigateur.** Vu pendant deux pages blanches en 11.12 : le service worker est vivant, sa mémoire répond en 5 millièmes de seconde au plus, et il a rendu tout ce qu'on lui a demandé. Le navigateur ne lui transmet plus rien. Je n'ai donc rien trouvé à corriger dans Kalimati.
- Une ouverture suivante débloque aussi la première page.
- **« Nouvelle version pas arrivée » était une fausse alerte.** Dans les 35 cas relevés, 5 en 11.12 et 30 en 11.13, la nouvelle version était déjà installée ou en train de l'être. À la réouverture suivante, elle était là chaque fois.

## Pas vérifié
- Un vrai téléphone, tenu en main, et d'abord le temps d'ouverture. Le lien d'essai privé s'est terminé le 26 décembre à 22 h 20, sans retour d'Aziz.
- Sur l'iPhone simulé, une réouverture sur une machine très lente n'a donné aucun signe pendant 20 secondes, une seule fois. Je pense que la machine était seulement lente : une autre fois, la page y est arrivée après 20 secondes. Pas revu en 14 réouvertures.
- La navigation privée sur iPhone, après une coupure en pleine installation. Le navigateur d'essai y perd la copie : l'application s'ouvre, mais redemande tout au site.
- Le vrai compteur de l'hébergeur. Les nombres viennent d'un site local.
- La page ouverte dans Instagram, Facebook ou WhatsApp.

## Une fausse piste, à ne pas refaire
- L'attente de 8 secondes ne venait pas de la façon de charger `modules/demarrage.js` (script ordinaire ou « module ») : des centaines de rechargements de chaque, même résultat.
- Le service worker est bien réveillé et répond. WebKit n'envoie simplement jamais l'événement `install`, parce que la page qui le demandait a disparu. Le navigateur le garde dans cet état tant qu'il n'a pas été fermé.
- Les essais en navigateur utilisent le site publié (`tools/serve.mjs --artifact`), donc `modules/demarrage.js`. Un essai qui prépare ses données avant l'application doit attendre ce fichier, pas `app.js`.
