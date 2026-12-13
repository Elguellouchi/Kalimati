# Lot O — réponses d’Aziz

Version livrée : **v10.85**. `DB_VERSION` reste **13** : aucune nouvelle table, donc aucune migration.
Branche de travail : `lot-o-reponses-aziz`, créée depuis `origin/essai` (`38d99ac`, v10.84).
`main` n’a pas été touché.

## Ce qui change pour la famille

- **« Effacer le relais serveur » fait enfin ce que son nom dit.** En Mode équipe avec Internet, la copie chiffrée sur le serveur est effacée d’abord, puis le téléphone oublie la clé familiale, le salon et le dernier envoi. Les cartes, les essais, les photos et les voix restent intacts.
- **Si le serveur refuse ou ne répond pas**, rien n’est oublié sur le téléphone. L’écran dit clairement : « La copie sur le serveur n’a pas pu être effacée. La clé familiale reste sur ce téléphone : vérifiez Internet, puis réessayez. Rien n’a changé. » On ne fait jamais semblant.
- **Sans Internet**, la clé part du téléphone et l’écran affiche exactement : « La copie sur le serveur reste. Effacez-la depuis Synchronisation dès que vous avez internet. »
- **Corriger un essai** ne fait plus tourner un bouton : trois petits boutons visibles ensemble — « Seul », « Avec aide », « Non réussi ». Un seul toucher suffit.
- **Dans Progrès**, un petit repère « auto N » dit combien d’essais viennent d’un atelier, sans cotation de l’adulte. Aucune couleur, aucun changement de statut.
- **Défilement par contacteur** : une vitesse « Très très lent — 7 s » est ajoutée. La catégorie de l’écran est dite une seule fois à l’entrée, puis seuls les noms d’images sont dits.

## Exigences faites

- **N5 (priorité)** : ordre serveur puis local tenu et testé ; message honnête en cas d’échec ; phrase hors ligne exacte ; deux touchers et fenêtre de 8 secondes conservés ; aucune donnée de l’enfant touchée ; la clé familiale ne sort jamais (seulement deux empreintes SHA-256 dans l’appel).
- **N1** : trois boutons de correction (un toucher, sans rotation) ; coopération A.1/A.2/A.4 toujours notée par l’adulte ; repère « auto » discret dans Progrès.
- **N2** : vitesse 7 s ; nom de catégorie dit une fois par écran ; ancien « Balayage visuel » conservé ; pas de ligne « Je veux ».
- **N5 (champs vides)** : une adresse vide retombe sur l’adresse Kalimati par défaut ; seule la clé familiale se renvoie par lien ; comportement conservé.
- **Version** : v10.85 alignée dans `modules/version.js`, `sw.js`, `index.html`, `package.json`, `package-lock.json` et les tests qui citent la version.
- **Publication** : aucun envoi vers `main` ; pas de publication avant le 19 décembre, après les essais iPhone et Android d’Aziz.

## Exigences non faites et pourquoi

- **N3** : rien de changé volontairement (34 px, 70/100, textes darija non relus, miroir seulement à la demande de l’adulte).
- **N4** : aucun texte darija non relu modifié ; le bouton « Revoir la démonstration » reste adulte seulement.
- **Ligne « Je veux »** : réservée à un lot dédié, comme demandé.
- **Darija** : relecture par Aziz puis une deuxième personne, hors de ce lot.

## Tests lancés et résultat

Commande : `npm test` → **réussi** (code 0).

```
✅ Lot N1 : cotation automatique (plus / avec aide / non réussi), cotation manuelle intacte, aucune nouvelle table.
✅ Lot N2 : fichiers, précache, logique pure, moteur contacteurs, anneau doux sans rouge, portées Parler / journée / jeux vérifiés.
✓ ordre tenu : copie serveur effacée d’abord, clé familiale oubliée ensuite
✓ échec serveur : message honnête, clé locale conservée, aucun mensonge
✓ sans Internet : oubli local, aucune requête, phrase exacte affichée
✅ Lot N5 : deux touchers, copie serveur effacée d’abord, clé locale oubliée ensuite, phrase hors ligne exacte.
988 couleurs hexadécimales analysées dans 207 fichiers.
Rouges non autorisés : 0
```

Playwright ciblé (4 profils : `iphone-13-webkit`, `pixel-5-chromium`, `chromium-sans-caches`, `iphone-13-safari-reel`) :

```
lot-n1 + lot-n2 : 32 passed (3.6m)
lot-n5          : 12 passed (2.3m)
trial-isolation : 31 passed, 9 skipped (3.6m)
```

Preuve d’ordre (test N5, sans vrai réseau) : au moment de l’appel `kalimati_relay_delete`, le faux serveur relit `familyAesKey` dans le téléphone et la trouve encore égale au marqueur. Le corps envoyé ne contient que `p_room_hash` et `p_write_token` (64 caractères hexadécimaux chacun), jamais la clé. Après l’appel, la clé locale est vide et le mode est `clinic`.

Note technique : sur WebKit, Playwright n’intercepte pas les requêtes d’une page contrôlée par le Service Worker. Le seul test qui simule le serveur bloque donc le Service Worker (`test.use({ serviceWorkers: 'block' })`). Cela ne change aucune règle de l’application : le test vérifie l’ordre des appels, pas le hors-ligne. Aucun test n’a été affaibli, sauté ou rallongé.

## Vérifié sur quels appareils

- Simulation iPhone 13 (WebKit) et iPhone 13 avec la hauteur réelle de Safari (390 × 664).
- Android Pixel 5 (Chromium).
- Chromium sans `window.caches` (Chrome sur iPhone).
- Aucun essai sur téléphone réel dans ce lot : les essais d’Aziz sur iPhone et Android restent à faire avant toute publication.

## Questions pour Aziz

1. Quand vous aurez fait dix essais réels, garde-t-on 34 px et 70/100 pour la correction N3 ?
2. La phrase « La copie sur le serveur reste… » vous convient-elle mot pour mot à l’écran ?
3. Le repère « auto N » dans Progrès est-il assez discret, ou faut-il le cacher derrière un détail ?
