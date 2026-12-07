# Lot design E — progrès lisibles, cabinet pseudonymisé

Version : **v10.75** · Branche : `lot-design-E` (part de `lot-design-D`, commit `363c054`).
Commit local prévu : `Lot design E — dénominateurs, période, graphique étiqueté et cabinet pseudonymisé (exigences E-01 à E-04)`.
Aucun envoi, aucune PR.

## Ce qui change pour la famille

L'écran Progrès annonce maintenant sa période : essais du jour, courbe sur 7 jours, objectifs depuis
le début du suivi. Le nombre d'objectifs « en cours » affiche aussi son total, par exemple « 4 / 14 »,
pour qu'on ne le confonde pas avec un total. Une légende avec une icône et un mot (✅ Atteint,
🔄 En cours, ○ À commencer) reste visible au-dessus des sections.

Le graphique de la semaine est plus lisible : chaque barre porte le nombre d'essais du jour et le
taux d'autonomie, avec une étiquette lisible par les lecteurs d'écran. Le maximum de la semaine est
écrit au-dessus. S'il n'y a aucun essai, un état vide clair remplace les barres. Pendant le calcul,
un squelette reprend la forme des blocs au lieu d'un simple texte « Calcul en cours… ».

Dans l'espace thérapeute, les dossiers peuvent être cherchés par code ou surnom local, et triés
par dernière fiche, à revoir d'abord, code ou surnom. La recherche reste dans le téléphone et ne
déclenche aucune requête. L'identité du dossier reste collée en haut pendant le défilement de la fiche.
Le bilan imprimé n'affiche plus que le code pseudonymisé : le surnom local reste à l'écran, jamais
sur le papier.

## Exigences faites

- **E-01 — Un dénominateur, une période, icône + mot.** `kpiBlock` affiche « en cours » sous la forme
  `en cours / total`. Chaque bloc reçoit sa période (« Trimestre en cours · essais du jour »,
  « Depuis le début du suivi · niveau actuel »). L'écran porte une phrase de période et une légende
  avec icône et mot, jamais la couleur seule.
- **E-02 — Graphique étiqueté, squelette, état vide.** Les barres portent le nombre d'essais et le
  pourcentage, un `<title>` accessible par jour, et le maximum de la semaine est écrit. Sans essai,
  l'état vide « Aucun essai noté sur les 7 derniers jours » remplace le graphique. Le squelette
  `sk-stack` / `sk-pulse` respecte `prefers-reduced-motion`.
- **E-03 — Cabinet : recherche, tri, identité collante.** Champ de recherche local (code ou surnom),
  tri par dernière fiche, à revoir, code ou surnom, compteur de dossiers affichés, état vide de
  recherche. `hubQuery` et `hubSort` restent en mémoire ; aucune nouvelle requête. `.cab-id-sticky`
  garde l'identité visible pendant le défilement.
- **E-04 — Impression sans données nominatives.** Le bilan collectif imprimé affiche le code du
  dossier, plus le surnom. La fiche individuelle imprimée est titrée par le code. Les autres
  informations (autonomie, objectifs, rôles, routines) ne changent pas.

## Exigences non faites et pourquoi

- **Refonte complète des onglets Progrès** (Vue d'ensemble / Objectifs / Mots dits / Lexique comme
  dans la maquette P08) : non faite. Cela changerait la navigation et les écrans, alors que le lot
  demandait d'abord les dénominateurs, la période et la lisibilité. Les réglages adultes restent
  accessibles plus bas, sans perte de fonction.
- **`design/gallery.html`** : non modifié. Le dossier de maquettes est en lecture seule ;
  les écrans Progrès et Cabinet n'y sont donc pas reflétés. Écart à noter, pas un oubli.
- **Tests e2e dédiés au cabinet** : il n'en existait pas. Le nouveau contrôle `test-design-e.mjs`
  vérifie la recherche, le tri, l'identité collante et l'impression pseudonymisée dans le code.
  Les e2e existants du cabinet n'existant pas, aucun test n'a été affaibli.

## Tests lancés et résultat

`npm test` (suite complète) : **exit 0**.

```
✅ Lot design E : dénominateurs, période, graphique étiqueté, squelette et cabinet pseudonymisé vérifiés.

985 couleurs hexadécimales analysées dans 171 fichiers.
...
Rouges non autorisés : 0
```

e2e iPhone (`iphone-13-webkit`) — critical-flows, lot1, obf, print, trial-isolation :

```
  ok 25 [iphone-13-webkit] › tools\e2e\trial-isolation.spec.mjs:327:1 › /essai redirige vers /essai/ (2.7s)
  -  26 [iphone-13-webkit] › tools\e2e\trial-isolation.spec.mjs:336:1 › service workers — le worker principal réel ignore /essai/ et les deux caches coexistent
  -  27 [iphone-13-webkit] › tools\e2e\trial-isolation.spec.mjs:369:1 › G0 navigateur — le worker principal v10.64 ignore /essai/ sans worker d’essai
  -  28 [iphone-13-webkit] › tools\e2e\trial-isolation.spec.mjs:438:1 › G0 — un worker principal v10.45 déjà actif met encore /essai/ dans son cache

  10 skipped
  18 passed (2.5m)
```

e2e Pixel (`pixel-5-chromium`) — offline, lot3-lexique, print :

```
  ok 13 [pixel-5-chromium] › tools\e2e\print.spec.mjs:42:3 › impression 2 colonnes, français (4.9s)
  ok 14 [pixel-5-chromium] › tools\e2e\print.spec.mjs:42:3 › impression 4 colonnes, français (4.9s)
  ok 15 [pixel-5-chromium] › tools\e2e\print.spec.mjs:42:3 › impression 5 colonnes, français (4.9s)
  ok 16 [pixel-5-chromium] › tools\e2e\print.spec.mjs:42:3 › impression 2 colonnes, arabe (5.1s)
  ok 17 [pixel-5-chromium] › tools\e2e\print.spec.mjs:42:3 › impression 4 colonnes, arabe (5.0s)
  ok 18 [pixel-5-chromium] › tools\e2e\print.spec.mjs:42:3 › impression 5 colonnes, arabe (5.1s)

  1 skipped
  17 passed (1.8m)
```

L'impression est ignorée sur WebKit (le moteur de test iPhone ne lance pas `window.print`) :
elle est vérifiée sur Pixel/Chromium. Le test d'espacement **TAcc-07** n'a pas été modifié.

## Vérifié sur quels appareils

- **iPhone 13 / WebKit** simulé (Playwright) : démarrage, accueil, première ouverture, partage,
  QR, isolation de l'essai.
- **Pixel 5 / Chromium** simulé : lexique, sauvegarde/restauration, hors ligne, impression
  en 2, 4 et 5 colonnes en français et en arabe.
- Pas encore vérifié sur un vrai téléphone : à faire par Aziz avant publication.

## Questions pour Aziz

1. Le surnom local reste visible **à l'écran** dans le cabinet, mais il est retiré de **toutes les
   impressions**. Préférez-vous le retirer aussi de l'écran, ou le garder pour vous y retrouver ?
2. La période affichée est « essais du jour », « courbe sur 7 jours » et « objectifs depuis le début
   du suivi ». Voulez-vous aussi une période limitée au trimestre pour les objectifs PEI ?
3. La maquette P08 proposait quatre onglets (Vue d'ensemble, Objectifs, Mots dits, Lexique).
   Ce lot ne les a pas créés. Voulez-vous les ajouter dans un prochain lot, ou garder la page
   unique actuelle avec ses réglages adultes ?
