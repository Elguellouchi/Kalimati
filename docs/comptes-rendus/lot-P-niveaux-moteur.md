# Lot P — Des niveaux qui changent vraiment (moteur) — v10.86

- Base de départ : `origin/essai`, commit `5d94370` (Lot O, v10.85).
- Branche : `lot-p-niveaux-moteur` (worktree `C:\Users\HP\Projets\kalimati-worktrees\lot-P-niveaux-moteur`).
- Commits locaux par agent :
  - `abdf0a1` — agent-moteur : `modules/level-engine.js`, `modules/levels.js` (L P-01, L P-04, L P-05).
  - `18a5614` — agent-choix : `modules/widgets.js`, `modules/choice-level.js` (L P-02).
  - `fe4890a` — agent-jeux : `modules/ex-online.js`, `modules/ex-next.js` (L P-02, L P-03).
  - `c46fd63` — agent-interface : `modules/dashboard.js`, `modules/spaces.js`, `style.css` (L P-01, L P-04, L P-05).
  - `6689291` — chef d'orchestre (tests et version) : version v10.86, précache, tests Node et E2E (L P-01 à L P-06).
- Version : `v10.86` (`modules/version.js`, `sw.js`, `index.html`, `package.json`, `package-lock.json`).
- Base de données : aucune nouvelle table, `DB_VERSION` reste à 13. Seuls les champs existants de `levels` reçoivent `cleanRun`, `fastStreak`, `safety` et `returnedTo`, avec valeurs par défaut pour les anciens réglages.
- Hors ligne et réseau : aucun nouvel appel réseau, CSP inchangée. Deux nouveaux modules servis au navigateur (`level-engine.js`, `choice-level.js`) sont ajoutés au précache de `sw.js`.
- PR vers `essai` : la branche est poussée sur `origin`. L'outil `gh` n'est pas installé, donc la PR reste à ouvrir avec le lien GitHub : `https://github.com/Elguellouchi/kalimati/compare/essai...lot-p-niveaux-moteur?expand=1`. `main` n'est pas touchée.

## Ce qui change pour la famille

Le nombre d'images des jeux suit maintenant vraiment le niveau de l'enfant. Au début, deux images. Puis trois, quatre, cinq à six, six à sept, et huit à la fin. L'adulte peut aussi choisir un palier précis dans le menu du bandeau de niveau : « 1 · Initiation », « 51 · Exploration », « 151 · Consolidation », « 301 · Discrimination fine », « 501 · Généralisation avancée », « 751 · Maîtrise ». Les boutons précédent et suivant vont au début du palier voisin.

Quand l'enfant enchaîne cinq réussites seule sans aide ni erreur, il peut monter de dix niveaux au lieu d'un seul. S'il recommence deux niveaux de suite, il arrive au début du palier suivant. Si ensuite il a besoin d'aide ou se trompe trois fois sur les cinq premiers essais, il revient doucement au niveau d'avant pour consolider, sans rouge, sans bruit d'échec et sans message pour lui. L'adulte voit seulement la phrase « Retour au niveau X pour consolider. ». Un réglage « Montée rapide » dans le profil permet de revenir à l'ancien comportement (+1 niveau). Le réglage « Toujours N images » reste prioritaire et une petite note le rappelle dans le bandeau.

Pour les jeux qui ne suivent pas encore le niveau, l'adulte voit « Ce jeu ne change pas encore avec le niveau. » à la place des boutons de saut. L'enfant ne voit aucune différence.

## Exigences faites

- **L P-01** : `JUMPS` vaut le début de chaque palier (1, 51, 151, 301, 501, 751). Le menu affiche le numéro et le nom exacts des six paliers. Les boutons deviennent « ◀ Palier précédent » et « Palier suivant ▶ » et vont au début du palier précédent ou suivant. Le champ chiffré reste présent pour aller à un niveau précis.
- **L P-02** : `STAGES.choices` vaut `[2,2]`, `[3,3]`, `[4,4]`, `[5,6]`, `[6,7]`, `[8,8]`. `preparePlayableChoices` affiche toutes les images demandées jusqu'à 8, retire toujours les cartes masquées et ne laisse jamais un écran vide. La règle des 8 essais reste entre niveau − 1 et niveau + 1, toujours entre 2 et 8, et repart du nombre d'images du niveau à chaque changement de niveau. Le réglage « Toujours N » reste prioritaire et affiche la note « Nombre d'images fixé à N dans les réglages. ». Sur téléphone étroit, deux colonnes au maximum (8 images = 4 lignes de 2) et cibles d'au moins 96 px.
- **L P-03** : dans `ex-online.js`, `cap` ne force plus 4 : il suit `p.choices` de 2 à 8 (avec une image de marge quand le contenu le permet). R.2 reste à 6 images au plus car il n'y a que cinq nombres proches. Les jeux sans assez de distracteurs prennent le maximum possible sans erreur.
- **L P-04** : cinq réussites seule consécutives = +10 niveaux ; deux montées rapides de suite = début du palier suivant (51, 151, 301, 501 ou 751, plafonné à 1000). Toute erreur ou aide remet la série propre à zéro. Après une montée rapide, trois essais non autonomes sur les cinq premiers ramènent au niveau d'avant en gardant le niveau déjà atteint en mémoire. L'adulte voit « Retour au niveau X pour consolider. ». Le réglage « Montée rapide » est oui par défaut et se coupe pour revenir à +1. Les nouveaux champs vivent dans le réglage `levels` existant, sans nouvelle table.
- **L P-05** : la liste des jeux qui suivent le niveau est créée : les 63 objectifs de `ex-next.js`, toujours, et les 15 jeux de base de `ex-online.js` seulement quand le téléphone est en ligne. Les jeux hors liste (par exemple C.1) gardent le compteur d'étoiles mais affichent la phrase exacte « Ce jeu ne change pas encore avec le niveau. » et n'ont plus le menu Palier ni le champ chiffré. Le mode enfant ne change pas.
- **L P-06** : version `v10.86` mise ensemble dans `modules/version.js`, `sw.js`, `index.html`, `package.json`, `package-lock.json` et les tests qui citent la version.

## Exigences non faites et pourquoi

Aucune exigence du Lot P n'est laissée de côté.

Le dépôt ne contient aucun fichier de « résumé des fonctionnalités ». Je n'ai pas créé un nouveau document sans modèle validé ; à faire si Aziz veut un fichier dédié.

## Tests lancés et résultat

Adaptation d'un ancien test du Lot A, sans le désactiver ni l'affaiblir : dans `tools/test-lot-a.mjs`, l'attente « 4 choix maximum à 100 % » devient 5, car le plafond général passe de 4 à 8 avec le Lot P (sans contexte de niveau, 4 + 1 = 5).

- `npm test > test.log 2>&1` : réussi (code de sortie 0). Les 20 dernières lignes de `test.log` :

```text
✅ L P-04 : fenêtre de sécurité terminée avec 2 essais non autonomes = pas de retour
✅ L P-04 : réglage « Montée rapide » coupé = +1 niveau
✅ L P-04 : ancien réglage levels sans cleanRun chargé sans erreur et complété par défaut
✅ L P-05 : jeux qui suivent le niveau (ex-next toujours, ex-online en ligne seulement)
✅ L P-02 : au changement de niveau, la règle des 8 essais repart du nombre d’images du niveau
✅ Lot P : 12 contrôles Node réussis.
(node:27748) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)

988 couleurs hexadécimales analysées dans 209 fichiers.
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

- `node tools/test-lot-a.mjs` : 9/9 réussis (dont la règle des 8 essais et les cartes masquées).
- `npx playwright test tools/e2e/lot-p-niveaux.spec.mjs` : 8 tests réussis sur les 4 profils (2 scénarios × 4). Sortie réelle :

```text
Running 8 tests using 1 worker

  ok 1 [iphone-13-webkit] › tools\e2e\lot-p-niveaux.spec.mjs:41:1 › Lot P — le menu Palier a 6 paliers et le niveau 501 donne au moins 6 images à B.4 (5.4s)
  ok 2 [iphone-13-webkit] › tools\e2e\lot-p-niveaux.spec.mjs:79:1 › Lot P — un jeu hors liste (C.1) dit clairement qu’il ne suit pas encore le niveau (5.2s)
  ok 3 [pixel-5-chromium] › tools\e2e\lot-p-niveaux.spec.mjs:41:1 › Lot P — le menu Palier a 6 paliers et le niveau 501 donne au moins 6 images à B.4 (4.5s)
  ok 4 [pixel-5-chromium] › tools\e2e\lot-p-niveaux.spec.mjs:79:1 › Lot P — un jeu hors liste (C.1) dit clairement qu’il ne suit pas encore le niveau (4.3s)
  ok 5 [chromium-sans-caches] › tools\e2e\lot-p-niveaux.spec.mjs:41:1 › Lot P — le menu Palier a 6 paliers et le niveau 501 donne au moins 6 images à B.4 (4.2s)
  ok 6 [chromium-sans-caches] › tools\e2e\lot-p-niveaux.spec.mjs:79:1 › Lot P — un jeu hors liste (C.1) dit clairement qu’il ne suit pas encore le niveau (4.1s)
  ok 7 [iphone-13-safari-reel] › tools\e2e\lot-p-niveaux.spec.mjs:41:1 › Lot P — le menu Palier a 6 paliers et le niveau 501 donne au moins 6 images à B.4 (5.4s)
  ok 8 [iphone-13-safari-reel] › tools\e2e\lot-p-niveaux.spec.mjs:79:1 › Lot P — un jeu hors liste (C.1) dit clairement qu’il ne suit pas encore le niveau (5.3s)

  8 passed (45.9s)
```

- Suite E2E complète, lancée sur les 4 profils Playwright l'un après l'autre (`npx playwright test --project=...`) : aucun échec, aucune correction de code ou de test nécessaire. Aucun `test.skip` n'a été ajouté ni modifié ; les tests ignorés le sont par les conditions déjà présentes dans la suite existante.

| Profil | Réussis | Ignorés | Échecs | Durée | Code de sortie |
|---|---:|---:|---:|---:|---:|
| `iphone-13-webkit` | 141 | 27 | 0 | 15,9 min | 0 |
| `pixel-5-chromium` | 157 | 12 | 0 | 9,7 min | 0 |
| `chromium-sans-caches` | 150 | 21 | 0 | 8,6 min | 0 |
| `iphone-13-safari-reel` | 153 | 15 | 0 | 17,7 min | 0 |
| **Total** | **601** | **75** | **0** | | |

Les deux tests du Lot P ont réussi sur chacun des 4 profils. `npm test` relancé après la suite E2E : code de sortie 0, `Rouges non autorisés : 0`.

## Vérifié sur quels appareils

- Ordinateur de développement Windows : tous les tests Node (`npm test`).
- Navigateurs simulés par Playwright : `iphone-13-webkit` (WebKit), `pixel-5-chromium`, `chromium-sans-caches` (Chrome sur iPhone, sans `window.caches`) et `iphone-13-safari-reel` (WebKit, 390 × 664, barres Safari visibles).
- Aucun téléphone réel n'a été testé dans ce lot.

## Questions pour Aziz

1. Est-ce que +10 niveaux après 5 réussites seules d'affilée est trop fort, ou pas assez, pour votre fille ?
2. Est-ce que le réglage « Toujours N images » doit rester prioritaire sur le niveau, comme c'est fait aujourd'hui ?
