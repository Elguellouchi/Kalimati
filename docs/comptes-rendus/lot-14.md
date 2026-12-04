# Lot 14 — Premier réglage guidé (v10.64)

## Ce qui change pour la famille

- Au tout premier lancement, l'accueil propose « Commencer maintenant » : la langue, puis 1 à 3 mots parmi 6, et la grille est prête.
- Le message « Votre enfant peut dire son premier mot ce soir » est affiché, sans promesse chiffrée.
- En mode parent, un bouton fabrique une fiche de réglage PDF (une page A4) dans le téléphone.
- En mode parent, un bouton crée un lien de partage qui ne contient que les mots et leur place : jamais une photo, une voix, un prénom, un journal ni un profil.
- Ouvrir un tel lien propose d'ajouter la grille comme nouvelle grille ; rien n'est effacé.

## Exigences faites

- **L14-01 — fait.** Accueil guidé en 3 étapes, sans compte : `modules/onboarding.js`, bouton dans `modules/views-home.js`, branchement dans `app.js`.
- **L14-02 — fait.** Texte « Votre enfant peut dire son premier mot ce soir » dans `modules/onboarding.js` (FR / darija / arabe).
- **L14-03 — fait.** Fiche de réglage PDF A4 locale (mots, taille des cases, langue, mode étude, date) : `modules/setting-sheet.js`, bouton dans `modules/share-ui.js` et `index.html`.
- **L14-04 — fait.** Lien `https://kalimati.app/#grille=…` avec la structure seule (libellés, ordre, taille ; le nom de la grille ne voyage pas) : `modules/share-link.js`, `modules/share-ui.js`.
- **L14-05 — fait.** Import du lien proposé comme nouvelle grille, avec validation stricte (20 Mo, 500 boutons, types vérifiés) et message calme journalisé : `modules/share-link.js`, `modules/share-ui.js`.
- **L14-06 — fait.** Aucun appel réseau à l'ouverture du lien ; aucune télémétrie, aucun identifiant de famille : `modules/share-link.js`, vérifié par `tools/test-share-link-privacy.mjs`.
- **L14-07 — fait.** `tools/e2e/premier-reglage.spec.mjs` : accueil 3 étapes, PDF généré, lien créé puis importé ; mouvement réduit, aucun rouge.
- **L14-08 — fait.** Textes FR / darija / arabe avec repli français, en-têtes LCode-20, quatre modules ajoutés à la liste de cache de `sw.js` ; `tools/test-clinical-text.mjs` vert.

## Exigences non faites et pourquoi

Aucune exigence non faite.

Remarque : la fiche PDF n'utilise pas jsPDF. Un petit écrivain PDF en JavaScript pur a été écrit dans `modules/setting-sheet.js`, pour respecter la règle « aucune dépendance d'exécution ».

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1` → code de sortie 0.

```
test-obf-roundtrip : OK
✅ Lien de partage privé et fiche de réglage locale : 83 vérifications (L14-04, L14-05, L14-06).
```

Fin réelle de `test.log` (20 dernières lignes) :

```
✅ la base s'ouvre en v13 et crée les magasins
✅ carte : photo et voix chiffrées, texte et place en clair
✅ relecture : les Blobs reviennent identiques, octet pour octet
✅ voix enregistrées (recordings) : chiffrées et relues
✅ photos personnalisées et cahier de vie : chiffrés et relus
✅ ancienne donnée en clair : chiffrée une seule fois, sans perte
✅ renouvellement de clé : la clé change, les données restent lisibles
✅ mauvaise clé : erreur claire, jamais une donnée abîmée

8 vérifications — test-idb-encryption.mjs
test-i18n-rtl : sens de lecture, CSS logique et police tifinagh OK
test-i18n-sort : tri AR, ZH, SHI et objectifs OK
test-i18n-csv : BOM, point-virgule et aller-retour arabe/tifinagh OK
test-emoji-skin-tone : modificateurs simples et ZWJ OK
test-i18n-numbers : dates, nombres et option chiffres locaux OK
✓ un .obf ne contient ni photo, ni vidéo, ni voix, ni prénom, ni journal
✓ un .obz (1564 octets) ne contient que manifest, grille et pictogrammes libres
✓ licences : CC BY-NC-SA / Sergio Palao / ARASAAC et CC BY-SA écrites dans chaque fichier
✓ source d’image : ARASAAC (libre) seulement ; caméra et galerie toujours refusées
✓ import : 20 Mo, 500 boutons, mauvais format → refus calme (aucune page, aucun script exécuté)
test-obf-privacy : OK
```

Tests Playwright ciblés (premier plan, pas la suite complète) :

- `npx playwright test tools/e2e/premier-reglage.spec.mjs --project=pixel-5-chromium` → **3 passed**.
- `npx playwright test tools/e2e/premier-reglage.spec.mjs --project=iphone-13-webkit` → **3 passed**.
- `npx playwright test tools/e2e/critical-flows.spec.mjs tools/e2e/obf.spec.mjs --project=pixel-5-chromium` → **7 passed, 1 skipped**.
- `npx playwright test tools/e2e/trial-isolation.spec.mjs --project=pixel-5-chromium` → **10 passed**.

## Vérifié sur quels appareils

- Playwright Chromium, profil Pixel 5 (Android modeste).
- Playwright WebKit, profil iPhone 13.
- Pas de téléphone physique lors de ce tour.

## Questions pour Aziz

1. Sur un téléphone qui n'a jamais servi, les cartes d'exemple sont déjà en base avant l'accueil guidé. La grille guidée est une grille en plus (« Mes premiers mots »), pas un remplacement. Est-ce que cela convient ?
2. Le lien de partage ne transporte pas le nom de la grille (au cas où un prénom y serait écrit). À l'import, la nouvelle grille s'appelle « Grille partagée ». Est-ce que ce nom vous convient ?
3. L'adresse du lien est fixée à `https://kalimati.app/`. Dites-moi si l'adresse finale change.
