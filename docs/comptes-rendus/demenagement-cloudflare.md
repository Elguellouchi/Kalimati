# Déménagement de app.kalimati.ma chez Cloudflare Pages

**Décidé par Aziz le 26 décembre 2026 à 13 h 06.** Raison : l'offre gratuite de Vercel est épuisée, il s'arrête le 27 décembre vers midi.

## Ce qui change pour la famille
- Rien à l'écran. C'est la même version, la 11.12, avec les mêmes fichiers, à l'octet près.
- L'adresse reste app.kalimati.ma. Les cartes, photos, voix et exercices restent donc dans le téléphone, à leur place.
- L'application iPhone n'est pas touchée : elle contient ses propres fichiers.

## Ce qui est ajouté pour Cloudflare
1. **Une règle d'adresse (`_redirects`).** Cloudflare renvoie `/index.html` vers `/`. Le téléphone garderait ce renvoi, et le navigateur refuse alors d'ouvrir la page.
2. **Les protections (`_headers`).** Les mêmes que chez Vercel, plus l'obligation du « https », que Vercel ajoutait seul.
3. **Une page « introuvable » (`404.html`).** Sans elle, Cloudflare envoie la page d'accueil à la place d'un fichier absent. Le téléphone la garderait à la place d'un son.
4. **La fabrication (`tools/build-cloudflare.mjs`).** Seule la branche `site-cloudflare` donne le vrai site. Toute autre branche donne un essai, qui ne peut rien écrire sur le serveur.

## Pourquoi la 11.12 d'abord, et pas la 11.13
- Une seule chose change à la fois. Si un problème arrive, on sait d'où il vient.
- Au moment du déménagement, la 11.13 n'avait pas le oui d'Aziz. Il l'a donné ensuite, le même jour à 23 h 04.
- Chez Cloudflare, le nombre de demandes n'est plus compté : la 11.13 n'est plus urgente. Elle garde son intérêt : elle corrige le bouton « آه غلطت » et ouvre plus vite.
- Elle était déjà réunie avec ce travail, et essayée aussi.

## Changement d'adresse
Fait par la conversation principale le 26 décembre : ligne `app` changée à 13 h 36, adresse active et sécurisée chez Cloudflare à 13 h 38.

## Tests lancés et résultat
**Sur app.kalimati.ma, après le changement** (sur le « Oui, vérifie » d'Aziz, 14 h 54 ; appareils vides, machines de GitHub) :
- Cloudflare répond, aucune réponse de Vercel, sur les trois machines d'essai.
- Certificat valable, du 26 décembre 2026 au 24 février 2027. `http` renvoie vers `https`.
- 5 008 adresses comparées : 0 écart. Version 11.12, aucun script ajouté.
- Les quatre réponses : `/` et `/index.html` s'ouvrent sans renvoi, un son absent répond 404, `sw.js` n'est pas gardé par le navigateur.
- Type iPhone et type Android : première ouverture en 1,7 et 2,9 s, réouverture en 1,6 et 1,5 s, puis sans internet en 0,6 à 1,3 s. Cartes là, un son lu.
- 4 535 fichiers gardés, relus un par un : 0 différent. Aucune demande vers un autre site, donc rien vers le serveur des familles.

**Sur la copie chez Cloudflare, avant le changement** (adresse provisoire, commit `dde4aa2`, sur le « Oui, lance les essais » d'Aziz, 13 h 20) :
- 5 008 adresses comparées à ce qui est attendu : 0 écart. Les 4 985 fichiers de l'application sont identiques, à l'octet près.
- Type iPhone et type Android : première ouverture, réouverture, puis sans internet par `/` et par `/index.html`. Cartes et sons là. 4 535 fichiers gardés, relus un par un : 0 différent.
- Sans copie sur le téléphone (comme dans Instagram) : les sons se lisent directement depuis Cloudflare.
- Rouvrir : 419 fichiers de code sur 421 répondent « inchangé ». 7 Ko en tout.
- `http` renvoie vers `https` sur l'adresse provisoire.

**Sur une imitation de Cloudflare**, comparée à son outil officiel (5 275 réponses pareilles sur 5 276 ; l'écart est l'adresse « // ») :
- Une famille installée depuis Vercel : Vercel arrêté, aucune réponse, puis Cloudflare. Son dossier et ses sons sont là à chaque étape.
- Les deux hébergeurs répondent tour à tour, comme pendant un changement d'adresse : rien ne se mélange.
- Vercel s'arrête au milieu d'une première installation : Cloudflare la termine.
- Une famille restée sur kalimati-three : elle sauvegarde, puis retrouve ses cartes et ses exercices à la nouvelle adresse.
- Sans les réglages ajoutés, dans les deux navigateurs : `/index.html` est refusée sans internet, et la page d'accueil est gardée à la place d'un son absent.

**Contrôles du projet :** 153 sur 153, et 1 114 essais en navigateur, tous réussis (Tests 51952458230).

**iPhone simulé d'Apple :** trois téléphones installés depuis Vercel, puis déplacés.
- Vercel arrêté, puis aucune réponse : Kalimati s'ouvre, dossier et sons là. Puis Cloudflare : pareil.
- Au tout premier essai, rien ne s'ouvrait pendant l'arrêt. Cause la plus probable : l'essai fermait Safari trop tôt, avant la fin de la première copie. Avec une ouverture de plus, la copie est entière (4 535 fichiers).
- Cinq ouvertures sans internet n'ont pas envoyé leur signal à l'essai. Ce n'est pas un écran vide : deux photos montrent l'accueil, et le téléphone a noté 6,5 s, 2,7 s et 3 s pour les trois autres. C'est arrivé avec Vercel comme avec Cloudflare.
- Temps d'ouverture sans internet, notés par le téléphone (16 ouvertures, chez Vercel puis chez Cloudflare) : de 1,6 à 7 s.

**Avec la 11.13** (pas encore en ligne au moment de ces essais) : si Vercel sert la 11.12 pendant que Cloudflare sert la 11.13, quelques fichiers de la 11.12 peuvent rester gardés après la mise à jour. La 11.13 ne s'en sert pas, et l'ouverture suivante les retire. Vérifié dans les trois essais où la version change, sur les types iPhone et Android (157 contrôles et 1150 essais en navigateur réussis, Tests 51962138193).
Pour éviter ce mélange : ne publier la 11.13 qu'une fois tous les appareils passés chez Cloudflare.

## Pas vérifié
- Un vrai téléphone.
- Les réseaux qui gardaient encore l'ancienne adresse : possible jusque vers 17 h 40 le 26 décembre. Le contenu est le même.
- Cloudflare ne rend pas un morceau de son (il envoie tout le fichier). Les sons se lisent quand même, sur l'iPhone simulé aussi.
