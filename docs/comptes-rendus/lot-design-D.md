# Lot design D — cotation adulte, grands choix, consignes traduites, planning protégé

Version : **v10.74** · Branche : `lot-design-D` (part de `lot-design-C`, commit `72fc80e`).
Commit local prévu : `Lot design D — cotation adulte, choix 96 px et consignes traduites (exigences D-01 à D-04)`.
Aucun envoi, aucune PR.

## Ce qui change pour la famille

La cotation d'un exercice (« + », « ~ », « − ») n'est plus visible par l'enfant. Elle reste à sa
place, mais elle est masquée tant que le mode parent n'est pas ouvert. Dès que l'adulte déverrouille,
elle apparaît tout de suite : l'exercice n'est pas relancé et aucune note n'est perdue.

Les boutons de choix sont plus grands : au moins 96 pixels de haut, et jamais plus de deux par ligne
sur un téléphone étroit. Quatre réponses tiennent donc en 2 × 2 au lieu de s'entasser. Quand il n'y a
qu'un seul choix, il prend toute la largeur.

Les consignes d'exercice suivent maintenant la langue de l'enfant : français, darija en lettres latines,
darija en lettres arabes ou arabe. La consigne écrite et sa lecture à voix haute utilisent la même
langue. Les mots et les sons (lettres, syllabes) gardent leur voix d'origine.

Dans le planning, une étape annulée montre un petit cadenas en pointillés à l'enfant. Le bouton
« Rétablir » et la barre d'autonomie ne sont plus offerts qu'en mode parent. Le repère barré reste,
donc l'enfant voit toujours que l'étape est annulée.

## Exigences faites

- **D-01 — Cotation réservée à l'adulte.** La racine `ratingPanel` porte les classes
  `rating rating-adult` et `role="group"`. La règle `body:not(.parent) .rating-adult { display: none !important; }`
  la masque en mode enfant ; le déverrouillage parent la révèle sans re-rendre l'exercice.
- **D-02 — Choix accessibles.** `.choices .choice` a `min-height: 96px`. Sous 430 px de large,
  la grille passe à deux colonnes ; un choix seul occupe la ligne entière. `choiceBoard` borne aussi
  les colonnes à 2 sur téléphone étroit (`matchMedia('(max-width: 430px)')`), pour les grilles
  qui n'utilisent pas la classe `.choices`.
- **D-03 — Consignes traduites.** Nouveau dictionnaire local `EX_UI_FR`, avec versions
  `EX_UI_DR_LATIN`, `EX_UI_DR_ARABE` et `EX_UI_AR`, branché dans `tx()`. Les quatre modules
  d'exercice touchés (`ex-academic`, `ex-visual`, `ex-receptive`, `ex-imitation`) passent leurs
  consignes par `L(key)`. La lecture à voix haute reçoit la langue active, pour que la darija et
  l'arabe ne soient plus lus avec la voix française.
- **D-04 — Planning protégé.** En mode enfant, une étape annulée affiche un cadenas non cliquable ;
  « Rétablir » n'existe qu'en mode parent. La barre d'autonomie (`autonomyBar`) est réservée au parent.
  Les outils structurels du planning (ajouter, renommer, supprimer) restent déjà derrière la porte adulte.

## Exigences non faites et pourquoi

- **Traduction native des consignes darija et arabe** : les textes sont écrits et vérifiés
  automatiquement (clés présentes, variables `{first}` / `{second}` conservées), mais ils demandent
  une relecture par un locuteur natif avant publication. Je ne peux pas la faire à votre place.
- **`design/gallery.html`** : non modifié. Le dossier de maquettes est en lecture seule ;
  cet écran n'y est donc pas reflété. Écart à noter, pas un oubli.
- **Tables i18n générées** (`TX_DR`, `TX_DRA`, `TX_AR`) : non modifiées, comme prévu. Les nouvelles
  consignes vivent dans un dictionnaire séparé pour ne pas casser les tests de parité.

## Tests lancés et résultat

`npm test` (suite complète) : **exit 0**.

```
test-design-a : jetons, zéro secousse, coquille iPhone et repères de temps OK
✅ Lot design B : première ouverture, porte adulte unique, reprise et CTA vérifiés.
✅ Lot design C : hub six sections, éditeur par zones, aperçu vivant et annulation vérifiés.
✅ Lot design D : cotation adulte, choix 96 px / 2 × 2, consignes traduites et planning protégé vérifiés.

985 couleurs hexadécimales analysées dans 171 fichiers.
...
Rouges non autorisés : 0
```

e2e iPhone (`iphone-13-webkit`) — critical-flows, lot1, obf, trial-isolation :

```
  ok 18 [iphone-13-webkit] › tools\e2e\trial-isolation.spec.mjs:300:1 › clé magique d’essai — le fragment est purgé sans stockage ni transport (3.0s)
  ok 19 [iphone-13-webkit] › tools\e2e\trial-isolation.spec.mjs:327:1 › /essai redirige vers /essai/ (2.7s)
  -  20 [iphone-13-webkit] › tools\e2e\trial-isolation.spec.mjs:336:1 › service workers — le worker principal réel ignore /essai/ et les deux caches coexistent
  -  21 [iphone-13-webkit] › tools\e2e\trial-isolation.spec.mjs:369:1 › G0 navigateur — le worker principal v10.64 ignore /essai/ sans worker d’essai
  -  22 [iphone-13-webkit] › tools\e2e\trial-isolation.spec.mjs:438:1 › G0 — un worker principal v10.45 déjà actif met encore /essai/ dans son cache

  4 skipped
  18 passed (2.4m)
```

e2e Pixel (`pixel-5-chromium`) — offline, lot3-lexique :

```
  ok 11 [pixel-5-chromium] › tools\e2e\lot3-lexique.spec.mjs:1139:1 › 11 — restauration sans lexique : 93 cartes, photo et voix restaurées, positions locales inchangées (6.3s)
ouverture : navigation 220 ms, accueil 136 ms, toucher 103 ms, grille 9 ms
réseau coupé : application rouverte en 605 ms
  ok 12 [pixel-5-chromium] › tools\e2e\offline.spec.mjs:13:1 › e — réseau coupé : l’application s’ouvre encore (2.4s)

  1 skipped
  11 passed (1.3m)
```

Le test d'espacement **TAcc-07** n'a pas été modifié. Il reste couvert par la suite `npm test`
(`test-design-a`) ; les e2e du lot D ne le relancent pas, conformément au périmètre demandé.

## Vérifié sur quels appareils

- **iPhone 13 / WebKit** simulé (Playwright) : démarrage, première ouverture, porte adulte,
  reprise, partage, QR, isolation de l'essai.
- **Pixel 5 / Chromium** simulé : lexique, sauvegarde/restauration, hors ligne.
- Pas encore vérifié sur un vrai téléphone : à faire par Aziz avant publication.

## Questions pour Aziz

1. La cotation est **cachée** en mode enfant et apparaît dès le déverrouillage parent, sans relancer
   l'exercice. Préférez-vous qu'elle reste visible mais grisée, pour que l'enfant sache qu'elle existe ?
2. En darija, la consigne écrite est en lettres latines ou arabes selon le réglage, et la voix
   utilisée est la voix arabe du téléphone. Cela vous convient-il, ou faut-il garder la voix française
   pour les consignes darija ?
3. Les traductions darija et arabe des consignes doivent être relues par un locuteur natif.
   Voulez-vous les relire vous-même, ou préférez-vous que je les laisse en français tant que
   la relecture n'est pas faite ?
