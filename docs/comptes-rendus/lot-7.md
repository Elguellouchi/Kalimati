# Lot 7 — Mot de la semaine (v10.58)

## Ce qui change pour la famille

- En mode parent, l'accueil montre un encart « ⭐ Mot de la semaine » : le mot, pourquoi il est utile, 3 jeux courts et 3 phrases à montrer.
- Le bouton « 👀 Je montre ce mot » allume la carte du mot dans Parler, sans clignoter, et ouvre le mode modèle.
- Un compteur dit ce que la semaine a donné : « Montré X fois, dit seul Y fois. », à partir du journal de l'enfant.
- Une page « ❓ Vos questions » répond à 4 questions de parents, chacune avec sa source.
- Tant qu'un orthophoniste n'a pas relu, la fiche d'exemple et les réponses restent cachées. L'adulte peut les afficher avec le réglage « Afficher les contenus non relus ».

## Exigences faites

- **L7-01** : `contenu/mot-semaine.json` (1 fiche d'exemple « Encore », `relecteur: ""`), `modules/word-of-week.js` (lecture et nettoyage), test `tools/test-word-of-week.mjs`.
- **L7-02** : `modules/word-of-week.js` (`visibleSheets`), `modules/views.js` (réglage et badge « En attente de relecture »). Le réglage est désactivé par défaut.
- **L7-03** : `modules/views.js` (encart sur l'accueil, mode parent seulement) : mot, 3 jeux, bouton « Je montre ce mot ».
- **L7-04** : `modules/views.js` (`showWordOfWeek`), `style.css` (`.wow-lit`, contour doux 3 px, couleur du rôle, aucune animation), `app.js` (`wordLit`).
- **L7-05** : `modules/word-of-week.js` (`weekBounds`, `countWeek`, `weekSummary`), `modules/views.js` (compteur). Lecture du journal du Lot 4 (`utterance-log`).
- **L7-06** : `modules/word-of-week.js` (`pickSheet`, `nextSheet`), `modules/views.js` (liste « Choisir » et bouton « Mot suivant », retour au début en fin de liste).
- **L7-07** : aucune notification, aucun rappel hors de l'appli. Aucune requête réseau nouvelle ; `tools/test-privacy-network.mjs` reste vert.
- **L7-08** : `modules/word-of-week.js` (`QUESTIONS`, 4 réponses avec citation complète et lien PubMed/DOI, LClin-03 et LClin-15), `modules/views.js` (page « Vos questions », source cliquable). Cachée tant que `relecteur` est vide (même règle que L7-02).
- **L7-09 (facultatif)** : `modules/views.js` (bouton « 🎥 Filmer 5 minutes de jeu »). La vidéo reste dans le téléphone (même base IndexedDB que les vidéos modèles, clé de réglage `wordOfWeekVideo`), n'est jamais envoyée et n'est pas dans la sauvegarde (sa clé n'est pas dans la liste exportée). `modules/storage-warning.js` la compte dans la page « Espace presque plein ».

## Exigences non faites et pourquoi

Aucune. L7-01 à L7-09 sont faites, y compris L7-09 qui était facultative.

## Tests lancés et résultat

`npm test > test.log 2>&1` — code de sortie 0. Les 20 dernières lignes de `test.log` :

```
✅ Cartes de secours prêtes pour l’affichage et la parole
✅ Incident consigné : idb_fallback_mode, sans donnée d’enfant
✅ Bandeau : absent en mode enfant, présent en mode parent
✅ app.js : chargement borné à 6 s, mode secours puis interface complète
✅ Panneau parent : le bandeau est branché ; sw.js et package.json suivent

🎉 test-db-fallback : OK (7 vérifications).
(node:57916) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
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
```

`npm run test:e2e` — la commande complète en une seule fois a été arrêtée par le PC (manque de mémoire) après la fin des tests iPhone et le début de Pixel 5, sans aucun échec. Pour avoir un résultat complet, chaque profil a été relancé séparément, sans modifier aucune limite ni aucun test :

| Profil | Réussis | Ignorés | Échecs | Code |
|---|---|---|---|---|
| iPhone 13 (WebKit), en 2 moitiés | 35 + 21 = 56 | 10 + 4 = 14 | 0 | 0 |
| Pixel 5 (Chromium) | 69 | 2 | 0 | 0 |
| Chrome bureau sans `window.caches` | 65 | 8 | 0 | 0 |
| **Total** | **190** | **24** | **0** | |

- Les deux tests du lot sont verts sur les 3 profils : « mot de la semaine — contenu relu » et « mot de la semaine — contenus non relus affichés ».
- Aucun test échoué.
- Les tests ignorés le sont par construction : `page.pdf` réservé à Chromium, tests hors ligne/essai non lancés sur les profils mobiles, etc. Aucun test n'a été affaibli.

## Vérifié sur quels appareils

- iPhone 13 (moteur WebKit) simulé par Playwright.
- Pixel 5 (moteur Chromium) simulé par Playwright.
- Chrome bureau simulé, sans `window.caches` (comme le Chrome d'iPhone).
- Non testé sur un téléphone physique. Les essais ont été faits sur ce PC uniquement.

## Questions pour Aziz

1. La fiche « Encore » et les 4 réponses de « Vos questions » attendent la relecture d'un orthophoniste. Qui les relit, et quand ? En attendant, elles restent cachées par défaut. Les sources sont citées en entier avec un lien PubMed/DOI vérifié ; le texte des réponses doit ensuite être relu, et remplacé par la version de Claude si elle diffère.
