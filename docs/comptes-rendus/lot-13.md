# Lot 13 — Format ouvert OBF (v10.63)

## Ce qui change pour la famille

Dans les réglages du parent, deux boutons permettent maintenant d'exporter la grille de l'enfant dans un format ouvert : soit un fichier `.obf` (texte), soit un fichier `.obz` (archive avec les images). Un troisième bouton permet de réimporter une grille `.obf` ou `.obz`.
Les fichiers restent sur le téléphone : rien n'est envoyé sur Internet.
L’export ne contient jamais les vraies photos, les vidéos ni les voix de la famille. Il ne contient pas non plus le prénom de l'enfant, son profil, son journal ni ses séances.
Une grille importée s'ajoute comme une grille en plus. Aucune carte existante n'est effacée ni déplacée.

## Exigences faites

- L13-01 : export `.obf` depuis le panneau parent (Open Board Format 0.1, boutons, libellés, grille rows/columns/order, images en `data:`). Téléchargement local seulement.
- L13-02 : export `.obz` (zip écrit en JavaScript pur, sans dépendance) avec `manifest.json`, un `.obf` de grille et les images des pictogrammes de base.
- L13-03 : aucune photo personnelle, vidéo ou voix dans l'export ; seuls les pictogrammes libres (Mulberry, OpenMoji) et les images ARASAAC choisies par le parent sortent. `tools/test-obf-privacy.mjs` ajouté à `npm test`.
- L13-04 : licence ARASAAC (CC BY-NC-SA, Sergio Palao) dans chaque image et rappel de l'usage non commercial dans `manifest.json`.
- L13-05 : import `.obf` / `.obz` depuis le panneau parent, lecture locale, validation stricte (20 Mo, 500 boutons, types vérifiés), texte nettoyé sans `innerHTML`, aucune URL distante chargée. La grille importée est nouvelle ; erreur calme, sans rouge, écrite au journal.
- L13-06 : `tools/test-obf-roundtrip.mjs` (export puis import : mêmes libellés, même ordre, même taille de grille) ajouté à `npm test`.
- L13-07 : `tools/e2e/obf.spec.mjs` (export `.obf` et `.obz`, import réel, grille qui apparaît, mouvement réduit, aucun rouge) — lancé ciblé sur Chromium et WebKit iPhone.
- L13-08 : textes français, darija (lettres arabes) et arabe ; les autres langues retombent sur le français. En-têtes LCode-20 dans `modules/obf.js` et `modules/obf-ui.js` ; les deux fichiers sont ajoutés au cache de `sw.js`.

## Exigences non faites et pourquoi

Aucune exigence du Lot 13 n'est laissée de côté.

Deux limites sont signalées, sans casser une exigence :

- les images d'une grille importée sont lues et vérifiées, mais elles ne remplacent pas les photos du téléphone (pour ne rien écraser). Seuls les libellés et les places sont ajoutés.
- le nom d'une grille importée est gardé sur le téléphone. Si la sauvegarde Kalimati est restaurée sur un autre téléphone, les cartes reviennent mais la grille reprend le nom par défaut « Grille importée ».

## Tests lancés et résultat

`npm test` : réussite (code 0). Vraie sortie, 30 dernières lignes :

```
✅ Isolation des médias de l’enfant : voix, cahier de vie et journal jamais sauvegardés ni synchronisés.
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
(node:26392) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)
test-emoji-skin-tone : modificateurs simples et ZWJ OK
test-i18n-numbers : dates, nombres et option chiffres locaux OK
✓ un .obf ne contient ni photo, ni vidéo, ni voix, ni prénom, ni journal
✓ un .obz (1564 octets) ne contient que manifest, grille et pictogrammes libres
✓ licences : CC BY-NC-SA / Sergio Palao / ARASAAC et CC BY-SA écrites dans chaque fichier
✓ source d’image : ARASAAC (libre) seulement ; caméra et galerie toujours refusées
✓ import : 20 Mo, 500 boutons, mauvais format → refus calme (aucune page, aucun script exécuté)
test-obf-privacy : OK
✓ export : grille 2 × 4, ordre des cartes conservé, 4 images libres
✓ .obf : export puis import = mêmes libellés, même ordre, même taille (4 colonnes)
✓ .obz : zip lu sans dépendance (3795 octets), manifest + grille + images, mêmes cartes
✓ taille de grille 3 : les places restent justes au retour
✓ carte sans place : ignorée à l’export (aucune place inventée)
test-obf-roundtrip : OK
```

Tests Playwright ciblés (au premier plan, pas la suite complète) :

- `tools/e2e/lot1.spec.mjs -g "IndexedDB bloqué"` sur les 3 profils : 3 réussis (WebKit 14,4 s ; Pixel 12,3 s ; Chromium sans caches 11,9 s).
- `tools/e2e/obf.spec.mjs` sur les 3 profils : 9 réussis (1,1 min).
- Tour 1 : `tools/e2e/obf.spec.mjs` sur `pixel-5-chromium` et `iphone-13-webkit` réussis ; `critical-flows.spec.mjs` + `trial-isolation.spec.mjs` sur `pixel-5-chromium` : 14 réussis, 1 ignoré. La suite e2e complète est laissée au script de pilotage.

Correction tour 2 (C1) : au démarrage, `app.js` n'attend plus la relecture des grilles importées (`registerSavedGrids`) quand la base est en mode secours. Avant, cette lecture relançait deux attentes d'ouverture IndexedDB (~10 s) et l'accueil dépassait les 12 s du test L1-10. Le test L1-10 n'a pas été modifié.

## Vérifié sur quels appareils

- Node 26.13.0 (tests unitaires et tests de fichiers).
- Navigateurs de test Playwright : Chromium « Pixel 5 » et WebKit « iPhone 13 », sur l’ordinateur. Aucun vrai téléphone n'a été utilisé cette fois.

## Questions pour Aziz

1. Faut-il aussi garder le nom des grilles importées dans la sauvegarde Kalimati, pour qu'il revienne après une restauration sur un autre téléphone ?
2. Les images qui accompagnent un fichier `.obz` importé doivent-elles pouvoir remplacer l'image d'une carte ? Pour l'instant, on ne les enregistre pas, pour ne jamais écraser une photo de la famille.
3. Pour l'amazigh, les boutons exportés gardent le libellé français (pas de relecture native). Cela convient-il ?
