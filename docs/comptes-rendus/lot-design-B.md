# Lot design B — accueil et première ouverture

Branche : `lot-design-B`, construite sur `lot-design-A` (elle-même sur `origin/essai` `f731592`, v10.70).
Version livrée : **v10.72**. Un seul commit local, sans envoi.

## Ce qui change pour la famille

La première ouverture ressemble maintenant à une vraie promesse, pas à une publicité. Un encart
sépare est affiché au-dessus de la grille enfant : un titre court, « Votre enfant peut dire son
premier mot ce soir », la phrase de confidentialité, un aperçu de trois cartes, un grand bouton
« Commencer maintenant », « J’ai déjà une sauvegarde » et « Plus tard ».

Si le parent ferme l’application au milieu des trois étapes, ses choix sont gardés et repris à la
prochaine ouverture (langue, mots cochés, étape). « Plus tard » met simplement l’encart en pause
pendant 7 jours : il ne disparaît pas pour toujours.

Sur l’accueil, il n’y a plus deux boutons adultes qui se disputaient l’écran. Une seule porte
« Espace adulte » avec un cadenas. Quand le mode parent est ouvert, un bandeau ambre prévient que
l’enfant peut voir l’écran, et la porte devient « Réglages et suivi » avec l’âge de la dernière
sauvegarde (« Sauvegardé aujourd’hui », « Sauvegarde il y a 3 jours » ou « Jamais sauvegardé »).
L’espace thérapeute reste accessible, mais seulement une fois le mode parent ouvert.

Les cartes créées par le premier réglage gardent maintenant l’identité du mot choisi (`wordId`),
au lieu d’un identifiant vide. Le bouton principal fait 54 px de haut, en gras, et reste lisible
dans les trois thèmes (Doux, Scolaire, Contraste).

## Exigences faites

- **B-01** — Encart de première ouverture hors du flux enfant, avec aperçu réel et une seule
  action principale. Fichiers : `modules/onboarding.js`, `modules/views-home.js`, `style.css`.
- **B-02** — Une seule porte adulte, sensible au cadenas : libellé, icône et bordure changent
  quand `state.parent` passe à vrai. Fichier : `modules/views-home.js`.
- **B-03** — Accueil parent : bandeau de mode et rappel de sauvegarde lus dans le téléphone,
  sans réseau. Fichiers : `modules/views-home.js`, `modules/backup-reminder.js` (réutilisé).
- **B-04** — Onboarding : bouton principal lisible dans les trois thèmes (54 px, gras, contour
  en Doux, jaune/noir en Contraste), barre de progression 1 sur 3.
- **B-05** — `wordId` du mot choisi conservé sur chaque carte créée.
- **B-06** — Reprise après abandon : brouillon local (`onboardingDraft`) valable 7 jours, relu
  par une fonction pure qui ne fait jamais confiance au contenu. Nouveau fichier
  `modules/onboarding-draft.js`, ajouté au précache de `sw.js`.

## Exigences non faites et pourquoi

- **Aperçu « J’ai déjà une sauvegarde » limité au sélecteur de fichier** : le bouton ouvre le
  même import que la barre parent (`#import`), sans écran dédié. Un vrai écran de restauration
  guidée viendra avec le hub parent du lot C.
- **Galerie de design non mise à jour** : `kalimati-design-refresh` est en lecture seule pendant
  cette nuit. Les maquettes P20-1 à P20-4 et P01 ne sont donc pas régénérées ; l’écart est signalé
  ici, comme demandé.
- **Espace thérapeute masqué en mode enfant** : il n’apparaît qu’après ouverture du cadenas.
  C’est le choix le plus protecteur ; à confirmer par Aziz.
- **Aucun changement** de logique clinique, de lexique, de voix, de données, de réseau ou de CSP.
  Aucune migration IndexedDB. Aucun test affaibli, sauté ou supprimé.

## Tests lancés et résultat

`npm test` — **exit 0**. Fin de la sortie réelle :

```text
test-qr-roundtrip : OK
test-design-a : jetons, zéro secousse, coquille iPhone et repères de temps OK
✅ Lot design B : première ouverture, porte adulte unique, reprise et CTA vérifiés.

985 couleurs hexadécimales analysées dans 170 fichiers.
Rouges non autorisés : 0
```

Playwright iPhone 13 WebKit — `critical-flows`, `lot1`, `obf`, `premier-reglage`,
`theme-doux`, `accessibility-autism` (dont TAcc-07) :

```text
1 skipped
48 passed (5.5m)
```

Playwright Pixel 5 Chromium — `offline`, `lot3-lexique` :

```text
réseau coupé : application rouverte en 642 ms
1 skipped
11 passed (1.3m)
```

Le test `theme-doux` a d’abord échoué sur le contraste du texte « Réglages et suivi » en mode
sombre simulé (le thème Doux garde un fond clair). Correction : le texte reste dans l’encre du
thème, le prune ne sert qu’au liseré et à l’icône. Deuxième passage : 16 tests verts.

## Vérifié sur quels appareils

- iPhone 13 simulé (WebKit), 390 × 844, mouvement réduit.
- Pixel 5 simulé (Chromium), réseau coupé pour le test hors ligne.
- Contrôle visuel : captures `docs/comptes-rendus/captures-lot-design-B/`
  (première ouverture, étape des mots en darija, accueil parent, porte adulte).
- Non vérifié sur un vrai téléphone cette nuit.

## Questions pour Aziz

1. « Plus tard » cache l’encart 7 jours. Est-ce assez, ou faut-il le remettre à chaque ouverture
   tant que les trois étapes ne sont pas faites ?
2. L’espace thérapeute n’apparaît qu’en mode parent. Cela convient-il, ou faut-il une petite
   ligne discrète aussi en mode enfant ?
3. « J’ai déjà une sauvegarde » ouvre directement le choix de fichier du téléphone. Est-ce clair
   pour un parent qui ne connaît pas l’application ?
4. Les captures sont en PNG pour le compte rendu. Faut-il les garder dans le dépôt ou les retirer
   avant l’envoi ?
