# Lot L — design « clair et calme » (v10.81)

Branche `lot-design-L`, partie de `af1289c` (v10.80). Tout est local : rien n'a été poussé.

## Ce qui change pour la famille

- L'accueil de l'enfant est plus calme : trois grands raccourcis (Toilettes, Pause, Aide), plus de compteur « 0/4 », et Progrès n'apparaît plus dans la barre de l'enfant.
- Une grande carte Pause plein écran, avec un mot, une phrase et un accès au Coin calme ; fermer ramène à l'écran d'avant sans perdre la phrase.
- Les cartes de Parler ont toutes la même image, des mots entiers, et un rond vert coché quand on choisit.
- Ma journée montre une coche « Fini » par étape, un ciel qui suit l'heure, et un jardin qui grandit une fois par jour.
- Émotions : cinq grands ronds « Je me sens », le choix « un peu / beaucoup », et la fiche « Sur moi ».
- Le Coin calme propose des sons doux (Pluie, Mer, Silence), un volume bas, et « Moins de choses à l'écran ».
- Progrès ouvre sur « Cette semaine » : le nombre de mots dits, une comparaison neutre et une courbe de 7 jours ; moins de 7 jours de recul affiche un message honnête.
- Le premier lancement tient en un bouton « Commencer maintenant » et une promesse exacte sur les photos et la voix.
- Une page publique « Découvrir Kalimati » en français et en arabe, sans cookie ni script externe.
- La palette du lot est écrite et vérifiée : zéro rouge, contraste ≥ 4,5:1.

## Exigences faites

L1-a, L1-b, L1-c, L1-d, L1-e, L1-f, L1-g ; L2-a, L2-b, L2-c, L2-d ; L3-a, L3-b, L3-c, L3-d, L3-e ; L4-a, L4-b, L4-c, L4-d, L4-e ; L5-a, L5-b ; L6-a, L6-b, L6-c, L6-d, L6-e ; L7-a, L7-b, L7-c, L7-d ; L8.1 à L8.9.

## Exigences non faites et pourquoi

Aucune. Les 27 idées du plan sont toutes faites (voir le tableau du rapport, section « Les 27 idées du plan »).

## Tests lancés et résultat

- `npm test` : code 0, « Rouges non autorisés : 0 ». Sortie réelle :

```
✅ Lot L : fichiers, 11 langues, zéro rouge, palette, vie privée « Sur moi », promesse exacte et version 10.81 vérifiés.
988 couleurs hexadécimales analysées dans 197 fichiers.
Rouges non autorisés : 0
```

- Suite Playwright complète, un profil après l'autre, dernier état du code :
  - `iphone-13-webkit` : 120 réussis, 27 sautés, 0 échec.
  - `pixel-5-chromium` : 136 réussis, 12 sautés, 0 échec.
  - `chromium-sans-caches` : 129 réussis, 21 sautés, 0 échec.
  - `iphone-13-safari-reel` : 132 réussis, 15 sautés, 0 échec.
- `theme-doux.spec.mjs`, quatre profils, à 08:30 puis 20:30 : 19 réussis à chaque fois, 0 échec (8 passages).
- `son-delai.spec.mjs`, trois passages sur `iphone-13-safari-reel` : 4 réussis à chaque fois, mêmes seuils.
- Hors ligne : test du lot sur Chromium (décision D-2 déjà écrite), vert ; le vrai hors ligne iPhone reste à vérifier sur l'iPhone d'Aziz.

Journaux : `pilotage/journaux-L/l8-suite-4-profils-final.log`, `l8-suite-safari-reel-relance.log`, `l8-suite-sans-caches-relance.log`, `l8-theme-doux-4-profils-2-heures.log`, `l8-son-delai-3-passages.log`, `l8-npm-test-final.log`.

## Vérifié sur quels appareils

- Simulés dans Playwright : iPhone 13 WebKit, Pixel 5 Chromium, Chromium de bureau sans cache (Chrome d'iPhone, appareil D2), et iPhone 13 Safari réel 390 × 664.
- Pas encore vérifié : iPhone vrai d'Aziz (son réel, mode silencieux, hors ligne réel), et grand écran autre que le Chromium de bureau.

## Questions pour Aziz

1. Le vrai iPhone reste la référence : le son, le mode silencieux et le hors ligne s'y vérifient.
2. La page Découvrir annonce « 1 000 mots » ; le lexique en contient 1 029.
3. La capture du premier lancement est simulée avec un profil neuf.
4. Progrès compare lundi→aujourd'hui avec les mêmes jours de la semaine passée, volontairement.
