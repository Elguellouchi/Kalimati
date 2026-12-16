# Lot R — constats vérifiés dans le code (Phase 0)

Date : 15/12/2026. Base : `origin/essai` e18816f (v10.87). Tous les points ci-dessous ont été relus dans les fichiers réels avant toute modification.

| # | Constat | Fichier(s) et lignes |
|---|---|---|
| 1 | Les essais enregistrés ne portent ni position, ni délai d'aide, ni type d'aide, ni latence, ni numéro de présentation. | `modules/aba.js` 74–91 (`trial` = id, goalId, ts, day, week, result, prompt, item, meta, intervenant, environment, reinforcer) |
| 2 | La correction du dernier essai (`fixResult`) réécrit l'essai mais ne recalcule pas le niveau. | `modules/aba.js` 164–178 ; `modules/levels.js` 69–81 (listener `onTrial` seulement, pas de correction) |
| 3 | Les positions des réponses sont entièrement au hasard (`shuffle`), sans équilibrage ni limite de répétition. | `modules/widgets.js` 508 (`shuffle(selectedChoices)`) |
| 4 | L'aide est calculée par `computeHintDelayMs` (base + bonus) puis `applyStageHelpDelay` (+2 s étape 4, +4 s étape 5, coupée étape 6) ; aucun délai n'est porté par cible ni par nombre de présentations. | `modules/widgets.js` 115–132 et 550–562 ; `modules/lot-q.js` |
| 5 | En cas d'erreur, les distracteurs s'estompent et la bonne réponse reçoit un halo ; la réussite après erreur retire le halo et affiche le même `autoNext` festif que la réussite seule. | `modules/widgets.js` 535–545 ; `modules/auto-rating.js` 33–47 |
| 6 | `autoNext` affiche toujours 18 confettis, le bandeau et les étoiles, quel que soit le résultat ou l'étape. | `modules/widgets.js` 754–786 |
| 7 | L'étoile est donnée dès le premier coup sans aide dans le plateau, sans distinction d'étape ; l'étoile « ami » de mission compte 3 essais même ratés. | `modules/widgets.js` 531 ; `modules/spaces.js` 262–270 (`++count !== MISSION_TRIALS` sur tout essai non `log`) |
| 8 | Le mot cible n'est jamais redit après la réponse avec une pause de 300 ms. | `modules/widgets.js` 524 (`speak(praise)` seulement) |
| 9 | Les consignes et bravos des jeux en ligne et des 63 objectifs sont écrits en français en dur, sans `tx()`. | `modules/ex-online.js`, `modules/ex-next.js` (tous les `ask:` et `praise:`) |
| 10 | Les nombres de choix viennent de `levelParams` : étape 1 = 2 choix pour tous les niveaux 1 à 50. | `modules/level-engine.js` 14–21, 42–58 |
| 11 | Les listes « suit le niveau » sont séparées en ligne / toujours ; aucune épreuve de niveau, d'étape, de retour en arrière, de révision ou de sonde n'existe. | `modules/level-engine.js` 72–89 et 117–197 |
| 12 | Aucune séance structurée de 12 essais, aucune annonce de fin, aucun bouton « Fini » dans les exercices. | absent du dépôt (vérifié par recherche `12 essais`, `Fini`) |
| 13 | Le CSV exporte `meta` en texte JSON dans une seule colonne « details ». | `modules/dashboard.js` 102–140 |
| 14 | Les métriques de cohorte sont agrégées et n'envoient aucun champ libre des essais. | `modules/cloud-cohort.js` `computeClinicalCohortMetrics` (champs numériques agrégés seulement) ; `modules/cloud-sync.js` envoie le paquet chiffré complet en mode équipe |
| 15 | Les textes d'exercice Q/R/T/B/C/D/E vivent dans `EX_UI_FR`, `EX_UI_DR_LATIN`, `EX_UI_DR_ARABE`, `EX_UI_AR` hors `TX.fr`, pour ne pas casser le contrôle de parité. | `modules/section-i18n.js` 184–360, 391–398 |
| 16 | Le filtre anti-tremblement existe dans `tap-engine.js` pour les cartes CAA, mais pas de règle < 400 ms / < 350 ms sur les plateaux de choix. | `modules/widgets.js` 512–524 ; `modules/tap-engine.js` |
| 17 | Aucun graphique par objectif, aucun conseil de décision, aucun interrupteur journalisé. | `modules/dashboard.js` (jauge et tendance hebdomadaire seulement), `modules/cabinet.js` |
| 18 | Les fichiers servis les plus longs sont proches du plafond de 800 lignes : `widgets.js` 786, `cabinet.js` 784, `dashboard.js` 771, `ex-schedule.js` 727, `ex-next.js` 714. | `wc -l modules/*.js` |

Note de base : `npm test` lancé avant toute modification est vert (sortie dans `lot-r-baseline.log`, non suivi).
