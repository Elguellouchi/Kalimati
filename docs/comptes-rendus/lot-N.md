# Lot N — les essais se notent seuls, les contacteurs, trois ateliers, les démos et le relais

Date : 13 décembre 2026.
Point de départ : `8550bcd` (Lot M, v10.83), le plus récent entre le worktree `lot-M-vie-privee` et `origin/essai`.
Branche d'intégration : `lot-N`, dans `C:\Users\HP\Projets\kalimati-worktrees\lot-N`.
Version livrée : **v10.84**. `DB_VERSION` reste **13** : aucune nouvelle table, donc aucune migration.

## Ce qui change pour la famille

L'enfant n'a plus besoin que l'adulte note après chaque essai : le jeu écrit lui-même « réussi seul », « réussi avec aide » ou « non réussi ». La note de l'adulte reste possible, et un petit bouton « Corriger le dernier essai » permet de revenir en arrière sans rien supprimer.

Un enfant qui utilise des contacteurs peut faire défiler les images avec un ou deux boutons. Un anneau doux entoure l'image du moment, sans clignotement et sans rouge. C'est coupé par défaut : les autres familles ne voient aucun changement.

Trois nouveaux ateliers sont dans « Jeux » : le miroir des émotions, les aimants syllabes et l'écriture tolérante. La caméra du miroir ne sert qu'à montrer l'enfant en direct : aucune image n'est gardée ni envoyée. L'atelier d'écriture est pensé pour la dyspraxie, avec une tolérance large et une aide qui s'efface.

La première fois qu'un atelier s'ouvre, une démonstration muette montre le geste, sans écrire d'essai. Un bouton 🔊 lit la consigne de l'adulte en français et en darija.

Dans Progrès, l'écran « Réseau » permet d'effacer le relais serveur en deux touchers. Le téléphone oublie alors la clé familiale et revient au Socle clinique, sans réseau et sans toucher aux données de l'enfant.

## Exigences faites

### Lot N1 — cotation automatique des essais

- **N1-01** Chaque essai est coté seul après le geste de l'enfant : `plus` (autonome), `prompt` (avec aide avant réussite), `minus` (erreur d'abord).
- **N1-02** Une seule ligne par essai, dans la table `trials` existante, avec les mêmes champs (`result`, `prompt`, `item`, `meta`).
- **N1-03** La cotation manuelle de l'adulte reste intacte (boutons `.rate-plus`, `.rate-prompt`, `.rate-minus`, annulation).
- **N1-04** Nouveau bouton « Corriger le dernier essai » : il fait tourner le dernier essai du jour et pose `meta.corrige = true`, sans supprimer la ligne.
- **N1-T1 à N1-T5** Tests Node de `cotationFromOutcome`, cotation manuelle, précache, `DB_VERSION` et chaîne `npm test`.
- Fichiers : `modules/auto-rating.js`, `tools/test-lot-n1.mjs`, `tools/e2e/lot-n1.spec.mjs`, plus les modules d'exercice qui appellent `rateFromOutcome`.

### Lot N2 — défilement pour contacteurs

- **N2-01** Réglages adulte dans « Grille » : activer, 1 ou 2 contacteurs, cinq vitesses, nom dit à voix haute, dans `settings.switchScan`.
- **N2-02** Moteur pur `modules/switch-scan.js` (`SCAN_DELAYS_MS`, `normalizeScanSettings`, `scanDelayMs`, `nextScanIndex`, `createSwitchScan`).
- **N2-03** Un contacteur : Espace ou Entrée choisit. Deux contacteurs : Espace avance, Entrée choisit ; F1 avance et F2 choisissent au clavier Bluetooth.
- **N2-04** Anneau doux, jamais rouge, sans clignotement, avec `prefers-reduced-motion` et le réglage « mouvement réduit ».
- **N2-05** Trois portées : la grille de « Parler », les étapes de « Ma journée », les boutons de choix des jeux. Les champs de saisie, le mode parent et les dialogues ne sont jamais volés.
- **N2-06** Une phrase qui s'allonge ne coupe plus le défilement ; seul un vrai changement d'écran le fait repartir.
- Fichiers : `modules/switch-scan.js`, `modules/switch-scan-ui.js`, `css/lot-n-contacteurs.css`, `tools/test-lot-n2.mjs`, `tools/e2e/lot-n2.spec.mjs`.

### Lot N3 — trois ateliers

- **N3-01** Miroir des émotions, objectif ABLLS-R D.1 : quatre visages, caméra seulement sur un geste de l'adulte, flux coupé à la fermeture et quand l'onglet passe en arrière-plan, aucune image gardée ni envoyée, aucun visage reconnu.
- **N3-02** Aimants syllabes, objectif Q.3 : les mots viennent du catalogue déjà relu (24 mots par longueur au plus), une pose juste prononce la syllabe, la dernière prononce le mot, une pose fausse revient doucement.
- **N3-03** Écriture tolérante, objectifs S.1 et S.2 : tolérance de 34 px, seuil de réussite à 70/100, aide qui s'efface après chaque réussite et revient si besoin.
- **N3-04** Un seul essai par atelier, par `rateFromOutcome` ; accès depuis « Jeux ».
- **N3-T1, N3-T2** Tests Node des fonctions pures, de l'absence de capture, du précache et de la chaîne `npm test` ; test Playwright des trois ateliers.
- Fichiers : `modules/ateliers-n3.js`, `modules/ateliers-n3-logic.js`, `modules/atelier-miroir.js`, `modules/atelier-syllabes.js`, `modules/atelier-ecriture.js`, `css/lot-n-ateliers.css`, `tools/test-lot-n3.mjs`, `tools/e2e/lot-n3.spec.mjs`.

### Lot N4 — démonstrations muettes et consignes parlées

- **N4-01** Au premier lancement de chaque atelier, une démonstration muette de ~2,5 s montre le geste. Elle n'écrit aucun essai, ne compte pas comme « avec aide », n'ouvre jamais la caméra et ne bloque pas l'enfant.
- **N4-02** Un bouton 🔊 lit la consigne de l'adulte en français et en darija sur les trois ateliers ; la note honnête du miroir est comprise.
- Bouton « Revoir la démonstration » pour l'adulte ; mémoire dans `settings.lotADemosSeen` via `hasSeenGameDemo` / `markGameDemoSeen`, aucune nouvelle table.
- Mouvement réduit : surbrillance fixe, sans animation.
- **N4-T1, N4-T2** Test Node et scénarios Playwright.
- Fichiers : `modules/atelier-demo.js`, `css/lot-n4-ateliers.css`, `tools/test-lot-n4.mjs`, `tools/e2e/lot-n4.spec.mjs`, plus le câblage dans les trois ateliers et le hub.

### Lot N5 — effacer le relais serveur

- **N5-01** Bouton « Effacer le relais serveur » dans l'écran Réseau.
- **N5-02** Double confirmation : premier toucher = armement, second toucher accepté pendant 8 secondes, « Annuler » toujours possible.
- **N5-03** L'effacement remet à vide `cloudSyncConfig`, `cloudSyncLastState`, `familyAesKey` et `supabaseConfig`, et remet `networkMode` à `clinic`.
- **N5-04** Aucune requête réseau pendant l'effacement ; aucune donnée de l'enfant lue, écrasée ou supprimée.
- **N5-05** Message doux (`role="status"`) et retour visuel « Socle clinique · aucune requête réseau ».
- **N5-06** Test automatique qui prouve que la clé familiale ne sort jamais : ni dans le paquet de synchro, ni dans une URL, ni dans un corps ou des en-têtes, ni dans un OBF, ni dans un lien de partage, ni dans un QR, ni dans une sauvegarde, ni dans le journal d'erreurs.
- **N5-07** Module `modules/relay-erase.js` précaché une seule fois, test branché dans `npm test`.
- **N5-08** Aucun changement de `DB_VERSION`, CSP, origine réseau ou version dans ce lot (la version monte ensuite au niveau global).
- Fichiers : `modules/relay-erase.js`, `modules/network-screen.js`, `backup.js`, `modules/error-log.js`, `css/lot-i-reseau-parcours.css`, `tools/test-lot-n5.mjs`, `tools/e2e/lot-n5.spec.mjs`.

## Exigences non faites et pourquoi

- **Aucun téléphone réel n'a été utilisé.** Les essais passent dans les navigateurs Playwright (WebKit iPhone 13, Chromium Pixel 5, Chromium sans caches, WebKit 390 × 664). Un vrai iPhone et un vrai Android restent à essayer sur `essai`.
- **Le miroir ne reconnaît pas le visage.** C'est volontaire : l'enfant appuie lui-même sur « J'ai fait le visage ». La caméra ne fait que se montrer, comme un miroir. Aucune image n'est lue, mesurée, gardée ou envoyée.
- **N2 : les choix dans une fenêtre de dialogue** (fin de journée, par exemple) ne sont pas balayés : le défilement se tait dans les dialogues pour ne pas voler les touches. La bande de phrase n'est pas balayée non plus.
- **N1 : la coopération (A.1, A.2, A.4) reste notée par l'adulte**, comme le prévoit le cahier des charges.
- **N5 : la copie déjà déposée sur le serveur ne s'efface pas depuis cet écran.** Elle se retire dans « Synchronisation », avant de quitter l'équipe. L'écran le dit.
- **Les textes darija des consignes N4 demandent une relecture par un locuteur natif** avant publication large.
- **Aucune migration de base n'a été écrite** parce qu'aucune table n'a été ajoutée : `DB_VERSION` reste 13. Les tests de migration existants continuent de passer.

## Tests lancés et résultat

### Node (`npm test`)

Commande : `npm test > test.log 2>&1`. Code de sortie : **0**. 1679 lignes, 87 scripts Node. Vraies 20 dernières lignes :

```
✓ un réglage qui refuse de s’écrire n’empêche pas le retour au Socle clinique
(node:42640) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)
✓ synchro : la clé familiale reste sur le téléphone (empreinte de salon et jeton seulement)
✓ OBF, lien de partage et QR : la clé familiale n’y entre jamais
✓ sauvegarde : ni clé familiale, ni salon dans le fichier exporté
✓ journal d’erreurs : une clé familiale est remplacée, jamais conservée
✓ précache, câblage de l’écran et branchement npm test vérifiés
✅ Lot N5 : effacement du relais en deux touchers, clé familiale gardée dans le téléphone.

988 couleurs hexadécimales analysées dans 207 fichiers.
Couleurs de contenu autorisées (objets, couleurs nommées, teints) :
  modules/clinique.js : 1 — nuancier des couleurs à nommer
  modules/ex-autonomy.js : 1 — nuancier des couleurs à nommer
  modules/ex-next.js : 2 — nuancier des couleurs à nommer
  modules/ex-online.js : 1 — nuancier des couleurs à nommer
  modules/ex-visual.js : 1 — nuancier des couleurs à nommer
  modules/friends.js : 24 — teints et vêtements des personnages
  modules/nour.js : 1 — joues du personnage Nour
  modules/visuals.js : 16 — pictogrammes (pomme, ballon, chaussure) et teints du visage
Rouges non autorisés : 0
```

Première ligne utile : `✅ Version cohérente : v10.84 (cache kalimati-v10-84).`

### Playwright (vraie application, quatre profils)

Commande : `npx playwright test tools/e2e/lot-n1.spec.mjs tools/e2e/lot-n2.spec.mjs tools/e2e/lot-n3.spec.mjs tools/e2e/lot-n4.spec.mjs tools/e2e/lot-n5.spec.mjs tools/e2e/trial-isolation.spec.mjs --reporter=line`.

Vraie fin de sortie :

```
[104/104] [iphone-13-safari-reel] › tools\e2e\trial-isolation.spec.mjs:438:1 › G0 — un worker principal v10.45 déjà actif met encore /essai/ dans son cache
  9 skipped
  95 passed (9.1m)
SORTIE=0
```

Les 9 sautés sont les sauts conditionnels déjà présents dans `trial-isolation.spec.mjs` (scénarios réservés au profil Pixel 5). Aucun test des lots N1 à N5 n'est sauté. Détail des scénarios N :

- N1 : 3 scénarios × 4 profils ;
- N2 : 3 scénarios × 4 profils ;
- N3 : 3 scénarios × 4 profils ;
- N4 : 4 scénarios × 4 profils ;
- N5 : 2 scénarios × 4 profils ;
- isolation de l'essai : 11 scénarios sur 4 profils ; 3 de ces scénarios sont sautés sur chacun des trois profils hors Pixel 5 (9 sautés au total), comme prévu par ce fichier.

### Audit « zéro rouge »

Audit inclus dans `npm test` : 988 couleurs hexadécimales analysées dans 207 fichiers, **0 rouge non autorisé**.

## Vérifié sur quels appareils

- Node.js v24.22.1 sur Windows pour toute la suite `npm test`.
- Playwright :
  - `iphone-13-webkit` (WebKit, tactile, 390 × 844) ;
  - `pixel-5-chromium` (Chromium, Android modeste) ;
  - `chromium-sans-caches` (sans `window.caches`, comme Chrome sur iPhone) ;
  - `iphone-13-safari-reel` (WebKit, 390 × 664, espace utile d'un vrai iPhone avec les barres de Safari).
- Aucun téléphone physique. À confirmer sur l'iPhone d'Aziz et un Android après publication sur `essai`.

## Bilan des fonctionnalités (mis à jour)

| Fonction | Où | État |
|---|---|---|
| Cotation automatique des essais | tous les jeux et ateliers | fait (N1) |
| Correction du dernier essai par l'adulte | panneau de l'adulte | fait (N1) |
| Défilement pour contacteurs (1 ou 2) | Parler, Ma journée, jeux | fait (N2) |
| Miroir des émotions sans reconnaissance | Jeux → Ateliers | fait (N3) |
| Aimants syllabes | Jeux → Ateliers | fait (N3) |
| Écriture tolérante (dyspraxie) | Jeux → Ateliers | fait (N3) |
| Démonstration muette au premier lancement | trois ateliers | fait (N4) |
| Consigne adulte lue en français et darija | trois ateliers | fait (N4), darija à relire |
| Effacement du relais en deux touchers | Progrès → Réseau | fait (N5) |
| Clé familiale qui ne sort jamais | synchro, OBF, lien, QR, sauvegarde, journal | fait et prouvé (N5) |

## Adaptations de tests (avant / après)

Aucun test n'a été sauté, marqué `only` ou affaibli. Aucun délai ni seuil n'a été allongé ou baissé. Quatre adaptations, chacune avec le même contrôle :

1. **N1, notation manuelle D.1** — avant : le test cherchait le bouton nommé « Autonome ». Après : il clique `.rate-plus`. Raison : pour l'objectif D.1, le bouton de réussite s'appelle « Séquence complète ✅ ». Même contrôle : l'adulte peut encore noter une réussite à côté de la cotation automatique.
2. **N3, tracé d'écriture sur iPhone** — avant : le test traçait au milieu du pad tel qu'il apparaissait. Après : `canvas.scrollIntoViewIfNeeded()` avant le tracé. Raison : sur iPhone 13, la zone défile dans `#view` et le milieu du pad tombait sous la barre des espaces ; le trait partait dans le menu. Même contrôle : un vrai tracé au pointeur, puis « J'ai fini », puis l'essai noté.
3. **N4, bouton d'écoute** — avant : `expect(...count()).toBeGreaterThan(1)` sans `await`, donc une promesse était comparée. Après : `expect(await ...count()).toBeGreaterThan(1)`. Même contrôle, défaut de test corrigé.
4. **N5, semis du faux relais** — avant : le relais factice était écrit dès l'accueil, puis la page rechargeait. Après : le test attend qu'une clé familiale non vide soit réellement écrite avant de semer. Raison : sur une base neuve, le démarrage crée sa clé familiale dans une tâche lancée après l'écran d'accueil ; cette écriture tardive remplaçait le marqueur (course observée sur WebKit et Pixel 5). Le premier correctif testait `familyKey !== ''`, or la valeur est d'abord absente (`undefined`), ce qui passait pour « non vide » ; le contrôle exige maintenant une vraie chaîne. Même contrôle : un seul toucher n'efface rien, le second efface, aucune requête ne sort.

Une seule retouche produit a été nécessaire : `modules/ex-writing.js` attrape désormais le refus de `setPointerCapture` par WebKit. Sans cela, l'enfant dessinait à l'écran et rien n'était enregistré sur iPhone. Le contrôle de test n'a pas changé.

## Branches, commits et chemins

Point de départ : `8550bcd`.

| Lot | Branche | Worktree | Commits du lot | Fusion dans `lot-N` |
|---|---|---|---|---|
| N1 | `lot-n1-cotation` | `lot-N1-cotation` | `3b1e2b6`, `f2c82d8` | `886252b` |
| N2 | `lot-n2-contacteurs` | `lot-N2-contacteurs` | `9228217`, `b6fc562` | `b582bdb` |
| N3 | `lot-n3-activites` | `lot-N3-activites` | `a6dec73` | `7f6839f` |
| N4 | `lot-n4-parents` | `lot-N4-parents` | `977cbea` | `6ff140e` |
| N5 | `lot-n5-equipe` | `lot-N5-equipe` | `94b5a32` | `7718966` |
| Corrections | `lot-N` | `lot-N` | `943e0e8`, `587f76e` | — |
| Version | `lot-N` | `lot-N` | `1d4e21c` (v10.84) | — |

Chemins exacts :

- intégration : `C:\Users\HP\Projets\kalimati-worktrees\lot-N` ;
- journaux des agents : `pilotage\journaux-N\` dans chaque worktree (non publiés, exclus de Git) ;
- ce rapport : `docs/comptes-rendus/lot-N.md`.

## Envoi vers `essai` et publication `main`

- `origin/essai` était à `9b15fa5` (Lot L, v10.82), ancêtre de cette branche : l'envoi peut avancer sans force.
- Envoi vers `origin/essai` : **réussi** le 13 décembre 2026, sans force (`git push origin HEAD:essai`, code 0, avance rapide depuis `9b15fa5`). Le sommet exact est celui de la branche `lot-N` au moment de l'envoi ; `git ls-remote origin essai` le confirme.
- `main` n'est pas touché. La règle du dépôt reste : essai d'abord, 48 h de vrais essais, puis `main`. Rien ne doit être publié sur `main` avant ce délai et l'accord d'Aziz.

## Questions pour Aziz

### Lot N1 — cotation automatique

1. Le bouton « Corriger le dernier essai » fait tourner la note à chaque appui (autonome → avec aide → non réussi). Est-ce assez clair, ou préférez-vous trois petits boutons ?
2. Dans le puzzle et le planning, « avec aide » n'apparaît que si l'adulte n'a pas coché « réalisé seul ». Est-ce la bonne lecture ?
3. Faut-il aussi coter automatiquement la coopération (A.1, A.2, A.4) ? Non fait : le cahier les laisse à l'adulte.
4. Voulez-vous un petit repère « note automatique » dans Progrès pour distinguer les deux origines des essais ?

### Lot N2 — contacteurs

5. Cinq vitesses (1,2 s à 5 s) suffisent-elles, ou faut-il un réglage plus lent pour un enfant qui appuie doucement ?
6. Le défilement doit-il aussi balayer la bande de phrase et les boutons « Je veux » ?
7. Faut-il lire le nom de la catégorie en changeant d'écran, ou seulement le nom des images ?
8. Peut-on retirer un jour l'ancien « Balayage visuel » de la boîte « Toucher adapté », maintenant que le nouveau défilement existe ?

### Lot N3 — ateliers

9. L'écriture tolère 34 px et réussit à 70/100. Est-ce trop dur ou trop facile pour votre enfant ?
10. Les aimants syllabes utilisent les mots déjà relus du catalogue. Faut-il plus de mots en darija ?
11. Le miroir n'ouvre la caméra que si l'adulte le demande. Voulez-vous qu'elle s'ouvre seule au premier lancement ?
12. Les liens d'objectifs sont D.1 pour le miroir, Q.3 pour les syllabes, S.1 et S.2 pour l'écriture. Sont-ils les bons pour votre suivi ?

### Lot N4 — démonstrations et consignes

13. Les textes darija des consignes doivent être relus par un locuteur natif. Pouvez-vous les faire vérifier ?
14. La démonstration est retenue pour toujours après la première fois. Faut-il la rejouer après une longue absence ?
15. Le bouton « Revoir la démonstration » est réservé à l'adulte. Faut-il aussi l'offrir à l'enfant ?

### Lot N5 — relais serveur

16. Après un effacement, l'adresse et la clé publique Supabase sont vidées aussi. Pour rejoindre l'équipe, il faudra les recopier. Est-ce voulu, ou faut-il garder ces deux champs ?
17. La copie déjà déposée sur le serveur se retire dans « Synchronisation ». Voulez-vous un raccourci qui enchaîne les deux, ou le texte actuel suffit-il ?
18. La confirmation dure 8 secondes. Si un parent trouve cela trop court, on la passe à 15.
