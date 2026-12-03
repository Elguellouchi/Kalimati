# Lot 10 — Accessibilité et crises (tour 1)

## Ce qui change pour la famille

- Le bouton 🌈 « Coin calme » reste visible dans tous les espaces. Il s'ouvre sans le mode parent.
- Le coin calme se ferme avec « 😌 Je suis calme », la touche Échap ou un appui à côté du panneau. Le focus revient sur le bouton 🌈.
- Le parent a un nouveau bouton « ⏸ Pause ». Il fige l'écran de l'enfant, coupe la voix, cache les aides de la barre rapide et affiche « Pause » en grand. Le même bouton reprend.
- Les boutons de l'enfant font au moins 44 × 44 px et sont séparés d'au moins 8 px.
- La grille se parcourt aux flèches du clavier, et aucun texte affiché n'utilise les mots interdits (validé, soigne, thérapie, diagnostic…).

## Exigences faites

- **L10-01** : les exigences LAcc-11 à LAcc-60 sont présentes ou expliquées. Les changements de ce lot : LAcc-11 (places fixes, déjà protégées par `modules/grid-layout.js` et confirmées par TAcc-18), LAcc-13/LAcc-49 (contour 3 px, `style.css:1036` et `:2322`), LAcc-14/LAcc-29 (Échap et retour du focus, `modules/calm.js`), LAcc-18/LAcc-19/LAcc-54 (cibles 44 px et écarts 8 px, `style.css`), LAcc-27 (bouton 🌈, `index.html:33`), LAcc-28 (quatre activités du coin calme, `modules/calm.js`), LAcc-31 (pause, `modules/pause.js`), LAcc-45 (flèches dans la grille, `modules/views.js`). Les autres exigences LAcc étaient déjà dans l'application : LAcc-12 (ordre du DOM, `modules/views.js:288`), LAcc-15 (un seul écran enfant, `index.html`), LAcc-16 (`.card.pressed`, `style.css:145`), LAcc-17 (`applyLangDir`, `app.js:536`), LAcc-20 (`touch-action: manipulation`, `style.css:134`), LAcc-21 (`.tab { min-height: 44px }`, `style.css:1659`), LAcc-22/LAcc-23/LAcc-24/LAcc-25 (voix, langue jumelle, mode « Je montre », phrase naturelle, `modules/strip-controller.js:167`), LAcc-26 (moteur tactile, voir ci-dessous), LAcc-30 (mode étude, `modules/study-mode.js` et `tools/test-mode-etude.mjs`), LAcc-32 (`index.html:34`), LAcc-33 (CSV sans prénom, `index.html:63`), LAcc-34 (`modules/measure-session.js` et `tools/e2e/measure-session.spec.mjs`), LAcc-35 (`modules/print-grid.js` et TAcc-15), LAcc-36/LAcc-37 (`modules/word-of-week.js:93`), LAcc-38 (`modules/theme-history.js:5` et TAcc-17), LAcc-39 (`app.js:139`), LAcc-40 (onglets, voir ci-dessous), LAcc-41/LAcc-42 (`tools/test-theme.mjs` et TAcc-16), LAcc-43 (police Atkinson, `style.css:5`), LAcc-44 (aucune info au survol seul), LAcc-46 (`modules/calm.js`), LAcc-47/LAcc-48 (`style.css:1559` et `tools/e2e/theme-doux.spec.mjs`), LAcc-50 (saisie Ligne/Colonne dans `editor.js:76`), LAcc-51 (`modules/tap-engine.js:16`), LAcc-52 (`app.js:138`), LAcc-53 (aucun geste de mouvement), LAcc-55/LAcc-56 (navigation sans action au focus), LAcc-57 (`editor.js:65`), LAcc-58 (profil unique), LAcc-59 (`role="dialog"` et `aria-modal`, `modules/calm.js:176`), LAcc-60 (`aria-live`, `index.html:22`, et la bannière Pause `role="status"`).
- **L10-02** : le bouton 🌈 est fixe, visible dans les six espaces, avec `aria-label="Coin calme"`, sans mode parent. Fichiers : `index.html:33`, `style.css:787` et `style.css:825`. Tests : TAcc-01 et TAcc-02.
- **L10-03** : trois sorties du coin calme (bouton « 😌 Je suis calme », Échap, appui hors panneau), focus rendu au 🌈 et Tab maintenu dans la fenêtre. Fichier : `modules/calm.js`. Tests : TAcc-03, TAcc-04, TAcc-05, TAcc-09.
- **L10-04** : bouton parent « ⏸ Pause », grille figée (`inert` et `pointer-events: none`), voix coupée, aides du rail masquées, grand « Pause », reprise par le même bouton. Fichiers : `modules/pause.js` (nouveau), `app.js`, `index.html`, `style.css`. Tests : TAcc-10, TAcc-11, TAcc-12.
- **L10-05** : cibles de l'enfant à 44 × 44 px minimum et écarts de 8 px minimum (barre du haut, bande de phrase, cartes, catégories, aides, mots rapides, espaces). Fichier : `style.css`. Tests : TAcc-06 et TAcc-07.
- **L10-06** : `tools/e2e/accessibility-autism.spec.mjs` contient 18 tests TAcc-01 à TAcc-18, sans aucun test sauté ni affaibli. Ils passent sur les trois profils Playwright existants (54 exécutions vertes).
- **L10-07** : `tools/test-clinical-text.mjs` (nouveau) relit les textes affichés et refuse les mots interdits G-05. Il est ajouté à `npm test`. Sortie réelle : « ✅ Textes affichés : aucun mot interdit (G-05, L10-07). 25520 textes relus. »

## Exigences non faites et pourquoi

- **Tests manuels D1 à D4** (annexe A2) : non faits. Aucun téléphone ou tablette physique n'est disponible dans cet environnement. Ils restent à faire avant publication sur un iPhone Safari, un iPhone Chrome, un Android à 2 Go et une tablette 10 pouces.
- **LAcc-26, seuils exacts 8 px / 300 ms** : non modifiés. Le moteur tactile existant utilise 14 px et 400 ms (`modules/aac-plus.js:70`, `modules/tap-engine.js:8`), valeurs figées par `tools/test-clinique.mjs` depuis un lot précédent. Elles sont plus tolérantes pour une main qui tremble. Les changer aurait modifié le geste de l'enfant et un test existant ; je l'écris ici au lieu de le faire sans accord.
- **LAcc-40, rôles `tablist` / `aria-selected`** : les onglets utilisent déjà un repère `nav` et `aria-current` (`modules/views.js:259`). Je n'ai pas ajouté `role="tablist"` pour ne pas casser ce repère existant sans validation.
- **LAcc-36 et LAcc-37, relecture orthophoniste** : le contenu et les sources sont en place (`modules/word-of-week.js:93`), mais le nom du relecteur est encore vide. C'est une validation humaine, pas du code : elle reste à faire.

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1`. Résultat : réussite (code de sortie 0).

Vingt dernières lignes de `test.log` :

```text
(node:6520) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)
OK 1 — L8-01 : le mode étude est éteint par défaut
OK 2 — L8-01 : ?etude=1 active le mode à l’installation seulement
OK 3 — L8-01 : le réglage est local, hors sauvegarde et hors synchro
OK 4 — L8-01 : le réglage parent est branché dans Progrès
OK 5 — L8-02 : en mode étude, seuls Parler, Ma journée et Émotions sont visibles
OK 6 — L8-02 : jeux, jardin, habits, étoiles, masque et ballon sont dans la liste cachée
OK 7 — L8-02 : la barre d’espaces, l’accueil et les étoiles suivent le mode (rien n’est supprimé)
OK 8 — L8-02 : les étoiles, le jardin et les habits ne s’ouvrent pas en mode étude
OK 9 — L8-03 : Parler ne donne ni étoile, ni confetti, ni « bravo »
OK 10 — L8-03 : la phrase touchée ne réveille plus de récompense dans Parler
OK 11 — L8-04 : en mode étude, le réseau est forcé à l’arrêt sans effacer le choix du parent
OK 12 — L8-04 : les 4 options en ligne sont grisées
OK 13 — L8-05 : sortir du mode étude remet tout en place sans rien supprimer
OK 14 — L8-05 : le nouveau fichier est servi hors ligne

14 vérifications — test-mode-etude.mjs
✅ Textes affichés : aucun mot interdit (G-05, L10-07). 25520 textes relus.
```

Commande : `npm run test:e2e > e2e.log 2>&1`. La suite complète compte 268 tests. Le système a arrêté les passages complets (le plus loin est allé jusqu'au test 224 sur 268) : 204 réussis, 20 ignorés, 0 échec. Les 44 tests restants du profil Chromium sans caches (2 impressions arabes, 16 thème Doux, 11 essai, 15 mots dits et mot de la semaine) ont été relancés avec la même configuration, sans retirer aucun test : 40 réussis, 4 ignorés, 0 échec.

Résultat total réel : **268 tests — 244 réussis, 24 ignorés, 0 échec**. Aucun test échoué. Le test d'ouverture à froid (limite 3000 ms) est passé. Journal réel : `e2e.log` (passage complet puis les quatre groupes restants).

## Vérifié sur quels appareils

- Tests automatiques seulement : profils Playwright iPhone 13 (WebKit), Pixel 5 (Chromium) et Chromium de bureau sans `window.caches`.
- Les 54 exécutions des tests d'accessibilité (18 × 3 profils) passent.
- Aucun essai sur un vrai téléphone ou une vraie tablette. Les tests manuels D1 à D4 restent à faire.

## Questions pour Aziz

1. Le moteur tactile garde ses anciennes valeurs (14 px de glissement toléré, 400 ms entre deux touchers) au lieu des 8 px / 300 ms écrits dans l'annexe. C'est plus indulgent pour une main qui tremble. Je garde ces valeurs, ou je les change ?
2. Les onglets de catégories utilisent déjà la navigation et `aria-current`. Je n'ai pas ajouté les rôles `tablist` / `aria-selected` demandés par l'annexe pour ne rien casser. Je les ajoute ?
3. Qui peut faire les tests manuels D1 à D4 (iPhone Safari, iPhone Chrome, Android 2 Go, tablette 10 pouces) avant la publication ?
4. Qui relit la fiche du mot de la semaine et les questions parents (relecture orthophoniste) ?
