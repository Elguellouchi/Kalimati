# Lot 16 — Plus de mots et grammaire (v10.66)

## Ce qui change pour la famille

- Les cartes déjà installées sur le téléphone ne changent pas (mêmes textes, mêmes places, mêmes photos et voix).
- Le lexique prépare 1 029 mots, mais tous les mots neufs restent cachés : ils n'apparaissent pas à l'enfant tant que deux orthophonistes ne les ont pas relus.
- La page parent « Lexique » montre le nombre de mots par statut, par palier, par catégorie et par fonction de communication.
- En mode parent seulement, un petit bouton « 📝 Formes » montre le pluriel et le passé darija d'un mot ; rien n'apparaît en mode enfant.
- Aucune nouvelle voix n'a encore été fabriquée : le script est prêt et la liste des voix manquantes est à jour.

## Exigences faites

- L16-01 : lexique porté à 1 029 mots (`lexique/lexique-v1.csv`, `modules/lexique-data.js`).
- L16-02 : colonnes pluriel/passé, 38 formes renseignées, bouton et fiche parent (`modules/lexique-forms-data.js`, `modules/lexique-forms.js`, `app.js`, `style.css`).
- L16-04 : places uniques vérifiées à l'import (0 collision, `tools/import-lexique.mjs`).
- L16-05 : filtre strict ; un mot non relu cliniquement reste caché, même si le réglage « Afficher les contenus non relus » est activé (`modules/lexique-core.js`).
- L16-06 : compteurs par statut, palier, catégorie et fonction (`modules/lexique-view.js`).
- L16-07 : `lexique/voix-manquantes.csv` régénéré.
- L16-08 : teinte de peau des emojis de personnes vérifiée (réglage existant, `modules/emoji-skin-tone.js`).
- L16-09 : statut « relu-clinique » exige deux relecteurs distincts et une date (`computeReviewStatus`).
- L16-10 : test d'import du vrai lexique ajouté (`tools/test-lexique.mjs`, groupe 26).
- L16-11 : `tools/e2e/lexique.spec.mjs` (4 tests) passe sur Chromium et WebKit ; `prefers-reduced-motion` respecté.
- L16-12 : en-têtes LCode-20 sur les nouveaux modules, ajout aux fichiers précachés de `sw.js`, aucun mot interdit.
- L16-13 : licence DODa (CC BY-NC 4.0) citée ; ARASAAC et voix amazighes inchangés, hors de toute partie payante.

## Exigences non faites et pourquoi

- L16-03 (partiel) : le script `tools/generate-darija-voices.mjs` est écrit et testé à blanc, mais les mp3 darija ne sont pas générés. Il faut la clé OpenAI et le crédit prévu ; rien n'a été envoyé sur Internet depuis ce poste. La liste `lexique/voix-manquantes.csv` indique les mots à fabriquer.

## Tests lancés et résultat

Tour 1 (déjà fait) :
- `npm test` : réussi (exit 0). Voir les 30 dernières lignes dans `test.log`.
- Playwright ciblé `tools/e2e/lexique.spec.mjs` : 4/4 réussis sur `pixel-5-chromium` et 4/4 sur `iphone-13-webkit`.
- Playwright ciblé `tools/e2e/lot3-lexique.spec.mjs` (tests 3 et 9 adaptés au nouveau filtre) : réussis sur Chromium.

Tour 2 (corrections du superviseur) :
- C1 — `tools/e2e/theme-doux.spec.mjs` : le test des points de catégorie attend maintenant le nombre réel de catégories (22 = 10 de base + 12 du lexique) et lit les couleurs dans `allCategories`. Résultat : 6/6 réussis (iPhone 13 WebKit + Pixel 5).
- C2 — `tools/e2e/utterance-log.spec.mjs` : les cartes de test `w-journal-neutre-*` portent une relecture clinique complète, donc elles sont visibles en mode enfant. Résultat : « 50 touches acceptées » 3/3 et « coach et modèle » 3/3 (iPhone 13 WebKit, Pixel 5, Chromium sans caches).
- C3 — `tools/e2e/lot1.spec.mjs` : les cartes de secours et la grille sans `window.caches` restent utilisables. Résultat : 6/6 réussis. Le code garde une carte de base visible (`BASE_CARD_IDS`) même quand tous les mots neufs sont en brouillon.
- `npm test` après corrections : réussi (exit 0).
- La suite e2e complète n'a pas été lancée pendant ce tour (consigne) : le script de boucle la relance.

## Vérifié sur quels appareils

- Ordinateur Windows, Node 26, Chromium (Pixel 5) et WebKit (iPhone 13) via Playwright.
- Aucun test sur vrai téléphone.

## Questions pour Aziz

1. Peut-on lancer `node tools/generate-darija-voices.mjs` avec la clé OpenAI et le crédit de 20 $ pour fabriquer les mp3 darija ?
2. Qui sont les deux orthophonistes et qui saisit `relecteur_fr`, `relecteur_dr` et `date_relecture` dans le CSV ?
3. Les 38 formes (pluriel, passé) déjà proposées doivent-elles être validées par les relecteurs avant publication ? (par défaut : oui, elles restent cachées avec le mot)
