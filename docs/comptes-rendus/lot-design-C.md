# Lot design C — barre parent en hub, éditeur en zones, suppression annulable

Version : **v10.73** · Branche : `lot-design-C` (part de `lot-design-B`, commit `8580d1e`).
Commit local prévu : `Lot design C — hub parent, éditeur en zones et annulation (exigences C-01 à C-04)`.
Aucun envoi, aucune PR.

## Ce qui change pour la famille

La barre « Réglages parent » ne ressemble plus à une longue liste. Elle est rangée en six sections :
Enfant et profil, Grille et cartes, Sauvegarde et restauration, Partage, Apparence et lecture,
Aide et confidentialité. Chaque section se replie d'un toucher, et le téléphone se souvient
de ce qui a été replié. Toutes les sections sont ouvertes au départ : aucun réglage ne disparaît
et les habitudes restent les mêmes.

La sauvegarde a maintenant une carte d'état claire : « Jamais sauvegardé », « Sauvegardé aujourd'hui »
ou « Dernière sauvegarde : il y a N jours ». La restauration rappelle qu'elle **ajoute** les cartes
sans effacer celles du téléphone.

L'éditeur de carte est découpé en zones : Aperçu et image, Mots et lecture, Place et couleur,
Vidéo courte, Votre voix. Un aperçu vivant montre la carte pendant que le parent tape le mot
et choisit la couleur. Enfin, quand une carte est supprimée, une barre discrète propose « Annuler »
pendant quelques secondes : la carte revient à sa place enregistrée.

## Exigences faites

- **C-01** — Barre parent transformée en hub de six sections, tous les identifiants conservés
  (`#cols`, `#relayout`, `#pause`, `#export`, `#import`, `#obf-*`, `#share-*`, `#qr-*`, `#setting-sheet-btn`…).
  Nouveau fichier `modules/parent-hub.js`. Les nœuds sont **déplacés**, pas recréés : aucun écouteur perdu.
- **C-02** — Confirmations et action destructive : suppression de carte toujours en deux touchers,
  puis **annulation** possible. Le bouton destructif garde la couleur prune du thème (`--danger`),
  jamais de rouge pur.
- **C-03** — Éditeur en zones + aperçu vivant du mot, du petit texte et de la couleur de rôle.
  Tous les champs et leurs identifiants restent inchangés.
- **C-04** — Sauvegarde : état et âge lisibles dans le hub, texte de restauration sans perte,
  fusion déjà testée par les e2e existants (aucune donnée effacée).

## Exigences non faites et pourquoi

- **Feuilles de confirmation maison pour l'import de sauvegarde et l'import OBF** : non remplacées.
  Les tests e2e existants (`lot3-lexique`, `obf`) vérifient le `window.confirm` natif et son message.
  Le remplacer aurait obligé à modifier ces tests, ce qui est interdit. Les deux touchers de l'éditeur
  et la barre « Annuler » couvrent la suppression de carte.
- **`design/gallery.html`** : non modifié. Le dossier de maquettes est en lecture seule ;
  le hub et l'éditeur n'y sont donc pas reflétés. Écart à noter, pas un oubli.

## Tests lancés et résultat

`npm test` (suite complète, 79 scripts Node) : **exit 0**.

```
test-design-a : jetons, zéro secousse, coquille iPhone et repères de temps OK
✅ Lot design B : première ouverture, porte adulte unique, reprise et CTA vérifiés.
✅ Lot design C : hub six sections, éditeur par zones, aperçu vivant et annulation vérifiés.

985 couleurs hexadécimales analysées dans 171 fichiers.
...
Rouges non autorisés : 0
```

e2e iPhone (`iphone-13-webkit`) — critical-flows, lot1, obf, premier-reglage, theme-doux,
accessibility-autism (dont **TAcc-07**), qr, utterance-log :

```
  ok  7 [iphone-13-webkit] › accessibility-autism.spec.mjs:209:1 › TAcc-07 — les cibles gardent au moins 8 pixels entre elles et ne se chevauchent pas (3.9s)
  ...
  1 skipped
  63 passed (9.0m)
```

e2e Pixel (`pixel-5-chromium`) — offline, lot3-lexique :

```
  ok  1 [pixel-5-chromium] › lot3-lexique.spec.mjs:197:1 › 1 — famille neuve : filtre actif, comptes exacts et badges parent seulement (7.3s)
  ...
  ok 12 [pixel-5-chromium] › offline.spec.mjs:13:1 › e — réseau coupé : l’application s’ouvre encore (2.5s)

  1 skipped
  11 passed (1.3m)
```

## Vérifié sur quels appareils

- **iPhone 13 / WebKit** simulé (Playwright) : barre parent, pause, partage, QR, fiche de réglage,
  sauvegarde avec journal des mots, thème Doux, TAcc-07.
- **Pixel 5 / Chromium** simulé : lexique, sauvegarde/restauration, hors ligne.
- Pas encore vérifié sur un vrai téléphone : à faire par Aziz avant publication.

## Questions pour Aziz

1. Les six sections sont **toutes ouvertes** au départ pour ne rien cacher. Préférez-vous
   que « Aide et confidentialité » soit repliée d'office ?
2. L'annulation après suppression garde la carte **telle qu'elle était enregistrée**, pas les
   modifications non enregistrées de l'éditeur. Cela vous convient-il ?
3. Voulez-vous que l'import de sauvegarde utilise aussi une feuille maison (au lieu de la fenêtre
   du navigateur) ? Cela demanderait de changer les tests e2e, donc une décision explicite.
