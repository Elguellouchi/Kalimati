# Lot 15 — Cabinet ↔ famille : transfert de grille par QR (v10.65)

> Tour 3 : deux tests E2E corrigés (C1, C2) sans toucher à l'application.

## Ce qui change pour la famille

- En mode parent, un bouton « Envoyer cette grille (QR) » affiche un ou plusieurs QR Codes : la grille passe d'un téléphone à l'autre sans internet et sans serveur.
- Un bouton « Recevoir une grille (QR) » lit le QR avec la caméra, ou accepte le texte collé si la caméra est refusée.
- La grille reçue est ajoutée comme nouvelle grille : rien de ce qui est déjà dans le téléphone n'est effacé.
- Le transfert ne contient que les mots, leur ordre, la taille de la grille et le nom des pictogrammes de la base : jamais une photo, une voix, un prénom, le journal ni les séances.
- Un texte abîmé ou incomplet donne un message calme, sans rouge, et rien n'est ajouté.

## Exigences faites

- **L15-01 — fait.** Envoi par QR en mode parent, texte compact (libellés, places, taille, identifiants de pictogrammes), compression locale, découpage en parties numérotées, générateur QR en JavaScript pur : `modules/qr-code.js`, `modules/qr-transfer.js`, `modules/qr-ui.js`, boutons dans `index.html`, branchement dans `app.js`, styles dans `style.css`.
- **L15-02 — fait.** Réception par caméra (`getUserMedia` + `BarcodeDetector`) avec repli « coller le texte » ; chaque QR lu par la caméra est mis de côté, les parties numérotées s'accumulent puis s'assemblent (`mergeQrParts`), ajout comme nouvelle grille sans écrasement : `modules/qr-ui.js`, `modules/qr-transfer.js`.
- **L15-03 — fait.** Aucune photo, vidéo, voix, prénom, profil, journal ni séance dans le transfert ; une carte avec photo part avec son libellé seul. Test dédié ajouté à `npm test` : `tools/test-qr-privacy.mjs`.
- **L15-04 — fait.** Validation stricte : 100 Ko, 500 boutons, 20 colonnes, types vérifiés, aucune URL chargée, aucun `innerHTML`, message calme écrit au journal : `modules/qr-transfer.js` (`validateStructure`), `modules/qr-ui.js` (`logDiagnostic`).
- **L15-05 — fait.** Aller-retour testé, y compris grille longue en 3 QR remontés dans le désordre avec doublon : `tools/test-qr-roundtrip.mjs`, ajouté à `npm test`.
- **L15-06 — fait.** Mention ARASAAC (CC BY-NC-SA, Sergio Palao) affichée dans la fenêtre d'envoi et de réception ; aucun média ARASAAC ou voix amazighe n'est envoyé : `modules/qr-ui.js`, vérifié par `tools/test-qr-privacy.mjs`.
- **L15-07 — fait.** Scénario Playwright : envoyer, coller, recevoir, retrouver la grille après redémarrage ; texte abîmé calme ; mouvement réduit ; aucun rouge : `tools/e2e/qr.spec.mjs`.
- **L15-08 — fait.** Textes FR, darija et arabe avec repli français dans `modules/qr-ui.js` ; en-tête LCode-20 ; trois modules ajoutés à la liste de cache de `sw.js` ; version v10.65 aux cinq endroits.

## Exigences non faites et pourquoi

Aucune exigence non faite.

Remarque : le contenu transféré réutilise les règles et les limites du Lot 13 (`cardPlace`, `cleanTextValue`, 500 boutons, 20 colonnes) mais pas le JSON OBF complet, pour rester compact (100 Ko). Les images ne sont jamais envoyées : le téléphone qui reçoit retrouve les pictogrammes de sa propre base par le mot.

### Corrections du tour 3 (demandées par le superviseur)

- **C1 — faite.** Test « f — remise en ordre » : l'attente fixe de 2500 ms est remplacée par une mesure de la durée réelle d'affichage de la confirmation (au moins 2 s, retour au libellé normal en moins de 9 s). Raison : sur un PC lent, l'attente fixe dépassait la fenêtre de 3 s du bouton et le test échouait sans régression. Fichier : `tools/e2e/critical-flows.spec.mjs`.
- **C2 — faite.** Test « G0 navigateur » : la comparaison du cache principal avant/après ignore uniquement les fichiers statiques (`/voix/`, `/assets/`, `/icons/`) que l'application préchauffe en arrière-plan. Toute entrée `/essai/`, même statique, reste interdite et fait échouer le test. Fichier : `tools/e2e/trial-isolation.spec.mjs`.

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1` → code de sortie 0.

20 dernières lignes réelles de `test.log` :

```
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
✅ Lien de partage privé et fiche de réglage locale : 83 vérifications (L14-04, L14-05, L14-06).
✓ transfert : libellés, ordre et noms de pictogrammes seulement ; aucun secret de la famille
✓ structure : seuls card.fr, les places et le nom de pictogramme sont lus
✓ modules QR : aucun accès aux médias, aucun réseau, aucun innerHTML, mention ARASAAC
✓ réception : 100 Ko, 500 boutons, messages calmes
test-qr-privacy : OK
✓ QR : matrice relue à l’identique (latin, long, ponctuation, lettres arabes)
✓ petite grille : envoi, réception, cartes identiques (libellés, ordre, places, pictogramme)
✓ grille longue : 3 QR, remontés dans le désordre avec doublon
✓ caméra : QR lus un par un et assemblés (ordre inverse), grille étrangère ignorée
✓ réception : parties manquantes, contradictoires ou trop grosses = message calme
✓ structure : types vérifiés, 500 boutons, 20 colonnes, aucune adresse acceptée
test-qr-roundtrip : OK
```

Tests Playwright ciblés (premier plan, pas la suite complète), relancés au tour 3 après C1 et C2 :

- `npx playwright test tools/e2e/critical-flows.spec.mjs -g "remise en ordre"` → **3 passed (48.3s)**, profils iPhone WebKit, Pixel Chromium, Chromium sans caches.
- `npx playwright test tools/e2e/trial-isolation.spec.mjs -g "G0 navigateur"` → **1 passed, 2 skipped (16.7s)**, passé sur Pixel Chromium ; skips normaux sur WebKit et sans-caches.

La suite `npm run test:e2e` complète n'a pas été lancée sur consigne : le script de pilotage la lance juste après ce tour et son journal `e2e.log` fait foi.

## Vérifié sur quels appareils

- Playwright Chromium, profil Pixel 5 (Android modeste).
- Playwright WebKit, profil iPhone 13.
- Pas de téléphone physique lors de ce tour ; la lecture caméra réelle n'a pas pu être essayée (le repli « coller le texte » est, lui, testé).

## Questions pour Aziz

1. Une grille reçue garde les mots et leur ordre, mais pas la légende sous la carte (par exemple « Pringles barbecue ») ni les photos. C'est voulu pour la vie privée. Cela vous convient ?
2. Le téléphone qui reçoit retrouve les pictogrammes dans sa propre base grâce au mot. Une carte sans image locale (par exemple « Yaourt ») affiche un point d'interrogation doux ❔. Acceptez-vous ce petit écart, ou faut-il transmettre aussi l'emoji ?
3. La nouvelle grille s'appelle « Grille reçue (QR) ». Ce nom vous convient-il ?
