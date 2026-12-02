# Lot 8 — Mode étude (tour 1)

## Ce qui change pour la famille

- Un réglage « Mode étude » apparaît dans Progrès. Il est éteint par défaut. Une adresse avec `?etude=1` l'active à la première installation.
- Allumé, il ne laisse que Parler, Ma journée et Émotions. Les jeux, le jardin, la boutique d'habits, les étoiles, le masque et le ballon sont cachés.
- Rien n'est supprimé : tout revient quand on éteint le mode.
- Dans Parler, dans tous les modes, il n'y a plus d'étoile, de confetti ni de « bravo ». Parler ne récompense jamais.
- En mode étude, les quatre fonctions en ligne sont éteintes et grisées : synchro, images ARASAAC/Wikipédia, voix Google, packs de voix. En sortant du mode, le choix réseau du parent revient de lui-même.

## Exigences faites

- **L8-01** : réglage parent « Mode étude » dans Progrès, éteint par défaut, activé à l'installation si l'adresse contient `?etude=1` (un choix déjà enregistré par le parent garde la priorité). Réglage local (clé IndexedDB `studyMode`), hors sauvegarde et hors synchro. Fichiers : `modules/study-mode.js` (nouveau), `app.js`, `modules/dashboard.js`, `sw.js`.
- **L8-02** : en mode étude, seuls Parler, Ma journée et Émotions restent visibles (barre du bas et tuiles d'accueil). Jeux, jardin, boutique d'habits, étoiles, masque et ballon sont cachés : la tuile « ateliers cliniques » (masque, ballon) disparaît, la barre d'étoiles est retirée et `addStar()` ne donne plus d'étoile ni n'ouvre le jardin ou les habits. Aucune donnée n'est supprimée ; tout revient en sortant du mode. Fichiers : `modules/views.js`, `modules/spaces.js`, `modules/rewards-kids.js`, `modules/study-mode.js`.
- **L8-03** : dans `modules/views.js` et `modules/talk-tools.js`, Parler ne donne ni étoile, ni confetti, ni « bravo ». Dans `modules/strip-controller.js`, la phrase de deux mots ne débloque plus l'autocollant « nour » : c'était une récompense cachée. Fichier modifié : `modules/strip-controller.js`.
- **L8-04** : en mode étude, `modules/network-policy.js` pose un verrou (`forcedOffline`) qui force l'arrêt de toutes les fonctions réseau et refuse de rallumer le mode équipe, sans effacer le réglage du parent. Les quatre options en ligne sont forcées à l'arrêt et grisées (synchro, images ARASAAC/Wikipédia, voix Google dans « À propos », packs de voix). Le téléchargement des packs de voix est aussi bloqué dans `modules/voice-packs.js`. Fichiers : `modules/network-policy.js`, `modules/study-mode.js`, `modules/voice-packs.js`, `modules/dashboard.js`.
- **L8-05** : `tools/test-mode-etude.mjs` (nouveau) fait 14 vérifications : espaces cachés, étoiles/jardin/habits neutralisés, aucune récompense dans Parler, options en ligne éteintes sans effacer le choix du parent, retour complet en sortant du mode, fichier servi hors ligne. `package.json` lance ce test.

## Exigences non faites et pourquoi

Aucune. Les cinq exigences L8-01 à L8-05 sont faites.

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1`. Résultat : réussite (code de sortie 0).

Trente dernières lignes de `test.log` :

```text
(Use `node --trace-warnings ...` to show where the warning was created)
REFUSÉ G0 — commentaire seul
REFUSÉ G0 — premier écouteur fetch non gardé
REFUSÉ G0 — gestionnaire onfetch non gardé
REFUSÉ G0 — transport différé dans waitUntil
REFUSÉ G0 — branche gardée seulement hors navigateur
REFUSÉ G0 — chemin essai non listé
REFUSÉ G0 — interception des navigations essai
REFUSÉ G0 — interception à la deuxième requête
REFUSÉ G0 — TRIAL forcé à true
test-cache-scope : OK
✅ Artefact Pages combiné, liste blanche et routage local /essai/ vérifiés.
(node:45012) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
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
```

Commande : `npm run test:e2e > e2e.log 2>&1`.

La commande complète a été lancée en un seul passage ; elle a été arrêtée par le système après 108 tests, sans aucun échec (92 réussis, 16 ignorés). Les tests restants ont été relancés par groupes de fichiers et par profil, avec la même configuration Playwright, sans retirer aucun test. Journal réel : `e2e.log` (le passage interrompu est gardé dans `e2e-partiel.log`).

Résultat total : **214 tests — 190 réussis, 24 ignorés, 0 échec.**

Répartition réelle par profil :

```text
iphone-13-webkit (70) :
  critical-flows + lot1 + lot3 : 17 passed, 3 skipped (3.0m)
  measure-session + offline + print : 2 passed, 7 skipped (43.9s)
  theme-doux + trial-isolation + trial-offline : 23 passed, 4 skipped (2.6m)
  utterance-log + word-of-week : 14 passed (2.9m)

pixel-5-chromium (71) :
  critical-flows + lot1 + lot3 : 18 passed, 2 skipped (1.7m)
  measure-session + offline + print : 9 passed (52.9s)
  theme-doux + trial-isolation + trial-offline : 27 passed (1.8m)
  utterance-log + word-of-week : 15 passed (1.8m)

chromium-sans-caches (73) :
  critical-flows + lot1 + lot3 : 17 passed, 3 skipped (1.5m)
  measure-session + offline + print : 8 passed, 1 skipped (50.4s)
  theme-doux + trial-isolation + trial-offline : 23 passed, 4 skipped (1.3m)
  utterance-log + word-of-week : 15 passed (1.9m)
  lot4-migration + lot5-migration : 2 passed (6.3s)
```

Total : 56 + 69 + 65 = 190 réussis ; 14 + 2 + 8 = 24 ignorés ; 214 tests comptés. Aucun test échoué. Le test d'ouverture à froid (limite 3000 ms) est passé sur les trois profils. Aucune limite de test n'a été changée.

## Vérifié sur quels appareils

- Tests automatiques seulement : profils Playwright iPhone 13 (WebKit), Pixel 5 (Chromium) et Chromium sans `window.caches`.
- Aucun essai sur un vrai téléphone.
- Aucun nouveau scénario E2E dédié au mode étude : il est couvert par `tools/test-mode-etude.mjs` et par la suite existante.

## Questions pour Aziz

1. J'ai caché les espaces de jeu à la fois dans la barre du bas et sur l'accueil. C'est le choix le plus protecteur. Dites-moi si vous préférez les laisser visibles quelque part.
2. En mode étude, je retire la barre d'étoiles et j'empêche aussi de gagner des étoiles dans les activités de Ma journée. Rien n'est perdu : les étoiles déjà gagnées reviennent en sortant du mode.
3. En mode étude, j'éteins les fonctions en ligne sans effacer le choix du parent : en sortant du mode, le mode équipe qu'il avait allumé revient tout seul. Dites-moi si vous préférez qu'il doive le rallumer à la main.
4. Dans Parler, une phrase de deux mots débloquait l'autocollant « nour ». Je l'ai retiré, car Parler ne doit jamais récompenser. Dites-moi si ce n'était pas voulu.
5. Les packs de voix sont bloqués en mode étude. Ils reviennent en sortant du mode.
