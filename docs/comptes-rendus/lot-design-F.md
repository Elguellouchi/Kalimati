# Lot design F — états transverses et coquille honnête

Branche : `lot-design-F` (part de `lot-design-E`, commit `69b0216`)
Version : `v10.76`
Date : 07/12/2026

## Ce qui change pour la famille

- Quand le téléphone est lent au démarrage, l'écran ne reste plus caché : au bout de 1,5 seconde, l'application s'affiche avec le thème « scolaire », puis prend le bon thème quand la mémoire répond.
- Si l'application ne peut vraiment pas démarrer, le message apparaît maintenant dans la coque de Kalimati (fond, carte, bouton « Réessayer »), avec une phrase rassurante : les cartes et les photos restent dans le téléphone. L'écran n'est plus une page blanche.
- Quand une catégorie n'a aucune carte visible, l'enfant ne voit plus une zone vide : une petite carte lui explique « Pas encore d'images ici » et rappelle qu'un adulte peut ajouter des cartes.
- En mode secours (mémoire du téléphone endormie), le bandeau du parent propose maintenant « 🔄 Réessayer », en plus du texte qui existait déjà. Le ton reste ambre, sans rouge et sans son d'échec.
- Le journal d'erreurs annonce ses changements aux lecteurs d'écran, sans modifier son contenu.

## Exigences faites

- **F-01 — Coquille pro et file de synchro honnêtes** : non modifiée volontairement. La consigne d'Aziz interdit de toucher à la synchro cloud. Aucun fichier `cloud-sync.js`, `pro-auth.js`, `pro-cabinet.js`, `admin-dashboard.js` n'est modifié. Les points à décider sont écrits plus bas.
- **F-02 — Clé familiale hors du clair** : non modifiée volontairement. Aucun module d'appairage n'est touché. Point à décider écrit plus bas.
- **F-03 — Écran fatal dans la coque, retrait de `theme-pending` du chemin de secours** : fait.
  - `theme-boot.js` retire le voile après 1,5 s au plus, le retire avant d'écrire le réglage, et protège l'écriture si le stockage est plein.
  - `boot-guard.js` retire aussi le voile avant d'afficher son message « Réessayer ».
  - `app.js` affiche l'erreur de démarrage dans `#view` avec la classe `fatal-screen`, masque les commandes mortes (`is-fatal`), journalise `app_init_failed` sans donnée personnelle, et ne vide plus `document.body`.
- **F-04 — États vide / erreur / hors-ligne cohérents** :
  - Grille vide expliquée dans `modules/views.js` (mode enfant seulement, le bouton « Ajouter » du parent reste en place).
  - Bandeau de secours avec bouton « Réessayer » dans `modules/db-fallback.js`.
  - Statut du journal d'erreurs en `role="status"` et `aria-live="polite"`.
  - Le hors-ligne complet reste couvert par le Service Worker et l'écran « Progrès → Réseau » déjà existants ; aucun bandeau permanent n'a été ajouté en mode enfant.
- **Critère 503 réels** : conservé, `sw.js` renvoie toujours `status: 503` pour un média absent hors ligne. Le test `test-design-f.mjs` le vérifie.
- **Tests** : nouveau `tools/test-design-f.mjs`, branché dans `package.json`, qui contrôle ces états et la version 10.76.

## Exigences non faites et pourquoi

- **Coquille pro et file de synchro** : la consigne de la nuit dit « ne touche pas à la clé familiale ni à la synchro cloud ; écris seulement les points à décider ». Rien n'a donc été changé dans les écrans Pro ni dans la file de synchronisation. Voir « Questions pour Aziz ».
- **Clé familiale hors du clair** : même raison. Il faut d'abord identifier avec Aziz le module d'appairage concerné et le format de clé, avant d'écrire du code de sécurité.
- **Bandeau hors-ligne X01 visible en permanence** : non ajouté. L'application est déjà 100 % utilisable hors ligne et un bandeau permanent en mode enfant aurait ajouté du bruit sans besoin clinique. L'état est visible dans « Progrès → Réseau ».
- **Maquette X03 en mode enfant** : le bandeau de secours reste réservé au mode parent, comme le veut la règle « jamais d'alerte en mode enfant » et comme le vérifie le test `test-db-fallback.mjs` (inchangé). Il gagne seulement le bouton « Réessayer ».
- **Galerie de design** : `design/gallery.html` et `design/gallery-data-etats.js` sont en lecture seule ; ils n'ont pas été modifiés. Les écarts avec X01–X05 sont notés ici.
- **Capture avant/après** : non ajoutée, la galerie n'est pas modifiable et aucun outil de capture n'est autorisé dans ce lot.

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1`

```
✅ Lot design B : première ouverture, porte adulte unique, reprise et CTA vérifiés.
✅ Lot design C : hub six sections, éditeur par zones, aperçu vivant et annulation vérifiés.
✅ Lot design D : cotation adulte, choix 96 px / 2 × 2, consignes traduites et planning protégé vérifiés.
✅ Lot design E : dénominateurs, période, graphique étiqueté, squelette et cabinet pseudonymisé vérifiés.
✅ Lot design F : écran fatal dans la coque, voile de thème borné, grille vide expliquée et mode secours vérifiés.

985 couleurs hexadécimales analysées dans 171 fichiers.
Rouges non autorisés : 0
```

Code de sortie : `0` (1064 coches ✅, aucun échec).

E2E iPhone 13 WebKit (port 4173 fermé avant) :

```
npx playwright test --project=iphone-13-webkit tools/e2e/critical-flows.spec.mjs tools/e2e/lot1.spec.mjs tools/e2e/obf.spec.mjs tools/e2e/theme-doux.spec.mjs

  1 skipped
  27 passed (3.7m)
```

E2E Pixel 5 Chromium (port 4173 fermé avant) :

```
npx playwright test --project=pixel-5-chromium tools/e2e/offline.spec.mjs tools/e2e/lot3-lexique.spec.mjs

  1 skipped
  11 passed (1.3m)
```

Le test TAcc-07 (espacement 8 px) est resté vert dans la suite et n'a pas été modifié.

## Vérifié sur quels appareils

- Simulation Playwright iPhone 13 / WebKit : ouverture, accueil, cartes, sauvegarde `.obf`, thèmes, détection de thème indisponible.
- Simulation Playwright Pixel 5 / Chromium : mode hors ligne, lexique, restauration, cache.
- Aucun téléphone physique n'a été utilisé cette nuit.

## Questions pour Aziz

1. **Clé familiale** : quel module d'appairage exact doit être changé, et la clé doit-elle sortir du clair dans IndexedDB, dans `localStorage`, ou seulement dans les sauvegardes ? Faut-il un mot de passe ou une clé dérivée du téléphone ?
2. **File de synchro Pro** : doit-on afficher clairement « en attente / envoyé / échec » dans l'écran Pro, ou seulement un compteur ? La consigne interdisait de toucher à `cloud-sync.js`, donc rien n'a été décidé.
3. **Bandeau de secours** : doit-il apparaître aussi en mode enfant (maquette X03) malgré la règle « pas d'alerte en mode enfant » ? Aujourd'hui il reste réservé au parent.
4. **Bandeau hors-ligne** : voulez-vous un petit repère permanent « Pas d'Internet, tout marche » sur l'Accueil, ou garder l'information dans Progrès → Réseau ?
5. **Écran fatal** : le message actuel ne montre pas le détail technique à l'écran (il reste dans le journal). Préférez-vous un petit lien « Détails » pour le parent, ou rien du tout ?
