# Lot design A — socle visuel « Papier & Jardin »

Branche : `lot-design-A`, partie de `origin/essai` v10.70 (`f731592`), correctif TAcc-07 des 8 px conservé.
Version livrée : **v10.71**.

## Ce qui change pour la famille

L'application garde exactement les mêmes mots, les mêmes voix, les mêmes photos et les mêmes réglages. Seule l'apparence change.

- Les couleurs sont plus douces, sur un fond papier. Le vert pin de Kalimati reste le même.
- Il n'y a plus aucun rouge, même en mode adulte, ni aucune secousse quand on touche une mauvaise réponse : un contour ambre fixe suffit.
- Les animations brusques sont coupées. Si le téléphone demande « mouvement réduit », le sablier et les barres de temps restent lisibles, car ils informent l'enfant.
- L'écran tient mieux sur iPhone : une seule marge basse, et la hauteur ne saute plus quand la barre du navigateur bouge.
- Trois corrections arabes : le petit libellé sous une carte, la langue de la page quand la darija est en lettres latines, et le sens de lecture de l'accueil guidé.

## Exigences faites

- A-01 — Contrat unique de jetons « Papier & Jardin » en haut de `style.css` : papier, vert pin, ambre, pêche, prune, succès, info, formes, ombres, mouvement. Les thèmes Doux, Scolaire et Contraste ne changent plus que ce qu'ils doivent changer.
- A-02 — Zéro rouge : toutes les couleurs rouges de `style.css` remplacées (danger = prune, alertes = ambre/pêche). Couleur de la catégorie « Corps » adoucie (`#A98B7A`, source CSV comprise).
- A-03 — Zéro secousse : plus de `shake-soft`, plus de « nudge », plus de clignotement de recherche. Un contour fixe remplace chaque animation.
- A-04 — Un seul enfoncement au toucher : jeton `--press-transform` partagé par toutes les tuiles, cartes, boutons et pastilles ; ancienne animation « press » retirée.
- A-05 — Mouvement réduit : les animations décoratives sont coupées, mais le sablier, la bulle de temps, la barre « prochaine étape », le verrouillage parent et l'anneau du mode regard continuent de montrer le temps qui passe.
- A-06 — Coquille iPhone : `100svh` (plus de `100dvh`), un seul retrait bas porté par `body`, barre des espaces sans double marge, bouton Toilettes élargi pour que ses deux lignes tiennent dans le cadre.
- A-07 — Thème sombre : surcharges complètes des surfaces, signaux, pastels, ombres et focus.
- A-08 — Correction arabe 1 : le sous-libellé jumeau d'une carte est en `dir="auto"` (`app.js`).
- A-09 — Correction arabe 2 : `document.documentElement.lang` et les boutons de langue utilisent `htmlLangFor()` (`modules/backup-ui.js`). La darija en arabizi devient `ar-Latn`, jamais `ar-MA`.
- A-10 — Correction arabe 3 : le conteneur de l'accueil guidé reçoit `dir` via `htmlDirFor()`, à l'ouverture et à chaque étape (`modules/onboarding.js`).
- A-11 — Tests ajoutés : `tools/test-i18n-rtl.mjs` vérifie les trois corrections ; `tools/test-design-a.mjs` vérifie jetons, absence de secousse, coquille iPhone et repères de temps ; `tools/audit-zero-red.mjs` scanne `style.css`, `app.js`, `index.html` et `modules/`.
- A-12 — Version v10.71 dans les neuf fichiers habituels, `npm test` vert. Le correctif TAcc-07 (8 px entre les mots de base) de `origin/essai` est conservé.

## Exigences non faites et pourquoi

- Les écrans Pro (`pro-cabinet.js`, `admin-dashboard.js`, `pro-auth.js`) ne sont pas dans la galerie. Ils n'ont pas été retouchés dans ce lot A : ils recevront les mêmes jetons aux lots suivants, sans changer leur logique.
- La galerie `design/gallery.html` n'est pas mise à jour. Le dossier `kalimati-design-refresh` est resté en lecture seule ; l'écart est noté ici.
- L'accueil et les tuiles ne reprennent pas encore la maquette E01 (tuiles pastel, en-tête en une ligne). C'est le lot B ; le lot A ne change que le socle et la coquille.
- Quelques rouges restent volontairement dans les fichiers de contenu : pomme, ballon, chaussure, joues et teints des personnages, et nuanciers des couleurs à nommer. Ils représentent un objet réel ou la couleur enseignée ; ils sont listés et justifiés dans `tools/audit-zero-red.mjs`.
- Le libellé « Toilettes / بيت الما » reste sur deux lignes, comme avant. La maquette le montre sur une ligne avec le compteur ; cette refonte du bandeau est prévue au lot G (« libellés de la bande »).

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1` — code de sortie **0**.

```
✓ petite grille : envoi, réception, cartes identiques (libellés, ordre, places, pictogramme)
✓ grille longue : 3 QR, remontés dans le désordre avec doublon
✓ caméra : QR lus un par un et assemblés (ordre inverse), grille étrangère ignorée
✓ réception : parties manquantes, contradictoires ou trop grosses = message calme
✓ structure : types vérifiés, 500 boutons, 20 colonnes, aucune adresse acceptée
test-qr-roundtrip : OK
test-design-a : jetons, zéro secousse, coquille iPhone et repères de temps OK

987 couleurs hexadécimales analysées dans 169 fichiers.
Couleurs de contenu autorisées (objets, couleurs nommées, teints) :
  modules/clinique.js : 1 — nuancier des couleurs à nommer
  modules/ex-abc.js : 1 — nuancier des couleurs à nommer
  modules/ex-autonomy.js : 1 — nuancier des couleurs à nommer
  modules/ex-next.js : 2 — nuancier des couleurs à nommer
  modules/ex-online.js : 1 — nuancier des couleurs à nommer
  modules/ex-visual.js : 1 — nuancier des couleurs à nommer
  modules/friends.js : 24 — teints et vêtements des personnages
  modules/nour.js : 1 — joues du personnage Nour
  modules/visuals.js : 16 — pictogrammes (pomme, ballon, chaussure) et teints du visage
Rouges non autorisés : 0
```

Tests de bout en bout, projet `iphone-13-webkit` (`critical-flows`, `lot1`, `obf`, `accessibility-autism`) : **29 réussis, 1 ignoré**. Le test **TAcc-07** (8 px entre les cibles) est vert. L'ignoré est le test de stockage simulé, qui ne s'exécute pas sur ce profil ; il n'a pas été modifié.

Tests de bout en bout, projet `pixel-5-chromium` (`offline`, `lot3-lexique`) : **11 réussis, 1 ignoré**. L'ignoré est le test « Lexique iPhone largeur 390 px », réservé au profil iPhone ; il n'a pas été modifié.

## Vérifié sur quels appareils

- Playwright `iphone-13-webkit` : ouverture à froid, trois cartes, rechargement, grille, IndexedDB bloqué, sans `window.caches`, sans voix, export/import `.obf`.
- Playwright `pixel-5-chromium` : hors ligne réel, lexique, sauvegarde/restauration, cartes familiales.
- Captures 390 × 844 (Chromium, densité 2) de l'accueil au premier lancement, de la grille Parler et d'une phrase de trois cartes, rangées dans `docs/comptes-rendus/captures-lot-design-A/`.
- Pas testé sur un vrai iPhone ni sur un vrai téléphone Android dans ce lot. Les essais réels restent à faire sur `essai`.

## Questions pour Aziz

1. Le bouton Toilettes affiche « Toilettes » puis « بيت الما » sur deux lignes. La maquette le montre sur une ligne avec le compteur. On garde les deux langues visibles (choix actuel) ou on passe à une ligne comme la maquette au lot G ?
2. Les couleurs de contenu (pomme rouge, ballon rouge, joues, nuanciers « rouge ») sont autorisées. Confirmez-vous qu'elles restent, puisqu'elles montrent un objet ou la couleur elle-même ?
3. La couleur de la catégorie « Corps » a été adoucie de `#B58B7A` à `#A98B7A` pour sortir du rouge perçu. Cela vous convient-il ?
4. L'accueil garde encore sa structure actuelle : les tuiles pastel et l'en-tête en une ligne arrivent au lot B. On continue dans cet ordre ?
