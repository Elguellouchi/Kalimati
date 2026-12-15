# Lot Q — Une vraie difficulté dans chaque exercice — v10.87

- Base de départ : `origin/essai`, commit `2889fa8` (Lot P, v10.86).
- Branche : `lot-q-niveaux-exercices` (worktree `C:\Users\HP\Projets\kalimati-worktrees\lot-q-niveaux-exercices`).
- Commits locaux par zone :
  - `72ffea1` — agent moteur et données : `modules/lot-q.js` (nouveau), `modules/level-engine.js`, `modules/levels.js`, `modules/widgets.js`, `modules/aba.js`, `modules/content.js`, `style.css`, tests Node (L Q-01 à L Q-05, L Q-13).
  - `83fda2c` — agent jeux visuels, réceptifs et verbaux : `modules/ex-online.js`, `modules/ex-visual.js`, `modules/ex-receptive.js`, `modules/ex-verbal.js` (L Q-10 à L Q-16, L Q-20).
  - `f5e73ef` — agent jeux académiques hors ligne : `modules/ex-academic.js` (L Q-18, L Q-19, L Q-21).
  - `2ce04e8` — chef d'orchestre (version, précache, tests) : `modules/version.js`, `sw.js`, `index.html`, `package.json`, `package-lock.json`, tests Node et nouvelle suite E2E (L Q-04, L Q-22).
  - Le présent rapport est ajouté dans un cinquième commit local.
- Version : `v10.87` (`modules/version.js`, `sw.js`, `index.html`, `package.json`, `package-lock.json`, tests qui citent la version).
- Base de données : aucune nouvelle table, `DB_VERSION` reste à 13. Les niveaux, essais et réglages déjà enregistrés sur les téléphones ne sont ni déplacés ni effacés.
- Hors ligne et réseau : aucun nouvel appel réseau, CSP inchangée. Un seul nouveau fichier servi au navigateur, `modules/lot-q.js`, ajouté au précache de `sw.js` (sans doublon).
- PR vers `essai` : la branche est poussée sur `origin`. L'outil `gh` n'est pas installé, donc la PR reste à ouvrir avec le lien GitHub : `https://github.com/Elguellouchi/Kalimati/compare/essai...lot-q-niveaux-exercices?expand=1`. `main` n'est pas touchée (reste au commit `9b15fa5`).

## Ce qui change pour la famille

Chaque jeu déjà présent dans l'application devient plus exigeant au fil des niveaux, sans aucun nouveau jeu, aucun personnage, aucun décor et aucune récompense en plus. Aux premiers niveaux, tout reste simple. Puis, petit à petit :

- les mauvaises réponses ressemblent de plus en plus à la bonne (même famille : un autre fruit, un autre animal, un autre vélo) ;
- dans les jeux avec un modèle, le modèle s'affiche quelques secondes puis se cache. Un bouton « 👀 Revoir » permet de le revoir ; l'utiliser compte comme une aide, donc pas d'étoile de réussite seule ;
- la main d'aide automatique arrive plus tard (2 secondes de plus à l'étape 4, 4 secondes de plus à l'étape 5) et disparaît complètement à l'étape 6. Si l'adulte a choisi « Pas d'aide », elle ne vient jamais ;
- le puzzle passe de 4 à 20 pièces, le tri de 2 à 5 boîtes, le comptage va jusqu'à 20, les lettres et les sons proches se ressemblent (b/d/p/q, b/p, d/t, f/v, m/n), et les consignes deviennent des négations, des critères multiples ou de petites phrases.

Le bandeau de niveau affiche maintenant le menu « 🎚️ Palier » aussi pour les jeux qui ne marchaient qu'hors ligne (Q.2, Q.3, R.3, T.1, H.2, H.3, et les versions hors ligne des autres jeux). Rien ne change pour les objectifs de la vraie vie notés par l'adulte (A, D, E, F, K à P, S, U à Z).

## Exigences faites

- **L Q-01** : `pickCloseDistractors` dans `modules/lot-q.js` choisit les mauvaises réponses selon l'étape : étapes 1-2 loin d'abord ; étape 3 au moins 1 de la même famille ; étape 4 la moitié (arrondie au-dessus) ; étapes 5-6 toutes de la même famille s'il y en a assez, complétées par des loin sinon. Les jeux en ligne et hors ligne concernés l'utilisent à chaque essai.
- **L Q-02** : modèle caché à l'étape 4 après 5 secondes, étape 5 après 3 secondes, étape 6 après 2 secondes (`modelMemory`, `modelHideDelayMs`). Le bouton « 👀 Revoir » réaffiche le modèle et marque l'essai « avec aide » (pas d'étoile de réussite seule), sans animation, sans rouge et sans son d'échec.
- **L Q-03** : le délai d'aide choisi par l'adulte reste la base ; +2 s à l'étape 4, +4 s à l'étape 5 ; aucune main automatique à l'étape 6 ; « Pas d'aide » (0) reste 0 à toutes les étapes (`applyStageHelpDelay`, `autoHelpAllowed`, `helpDelayBonusMs`).
- **L Q-04** : nouvelle liste séparée `LEVEL_FOLLOW_ALWAYS_IDS` (21 jeux traités) dans `level-engine.js` ; les listes du Lot P sont conservées (15 jeux en ligne, 63 de `ex-next.js`). Les versions hors ligne sont reconnues et affichent le menu Palier. C.1 reste hors liste avec sa phrase « Ce jeu ne change pas encore avec le niveau. ».
- **L Q-05** : correction du Lot P dans `applyLevelTrial` : à l'étape 6 (niveaux 751 et plus), deux montées rapides de suite donnent +10 (par exemple 771) au lieu d'un saut sec à 1000. Vérifié par un test Node.
- **L Q-10** : B.1 — étapes 1 dessin avec dessin ; 2 pictogramme avec autre pictogramme ; 3 photo avec pictogramme et distracteurs proches ; étapes 4 et plus modèle caché.
- **L Q-11** : B.2 puzzle — 4, 6, 9, 12, 16, 20 pièces selon l'étape ; à partir de l'étape 4, l'aperçu du modèle se cache (avec « 👀 Revoir »).
- **L Q-12** : B.3 cubes — la règle actuelle est gardée ; à partir de l'étape 5, le modèle de cubes se cache (avec « 👀 Revoir » qui compte comme aide).
- **L Q-13** : B.4 et C.4 — familles ajoutées aux 80 paires existantes de `content.js` (aucune nouvelle paire) ; distracteurs proches dès l'étape 3. C.4 à partir de l'étape 4 : plus d'image ni de texte du mot de départ, l'enfant entend seulement le mot ; le bouton 🔊 reste présent et ne compte pas comme une aide.
- **L Q-14** : B.5 et B.6 tri — boîtes 2, 3, 3, 4, 4, 5 et objets par boîte 2, 3, 3, 4, 4, 4 selon l'étape ; à partir de l'étape 3, les boîtes voisines viennent de `FUNCTIONS` / `GROUPS` (en ligne) et des familles proches du contenu hors ligne.
- **L Q-15** : C.2 — étapes 1-2 catégorie ou fonction ; 3 en plus la couleur ; 4 en plus la négation (« Montre-moi ce qui ne se mange pas », une seule image suit la règle inverse) ; 5 deux critères catégorie + couleur (niveau 501) ; 6 en plus le lieu quand le catalogue fournit `place`. Distracteurs proches dès l'étape 3.
- **L Q-16** : C.3 — 2, 2, 2, 3, 3, 4 éléments à toucher dans l'ordre ; taille de grille selon `gridSize` (4, 6, 8) ; à partir de l'étape 5, la consigne écrite est cachée, l'enfant l'entend seulement, et 🔊 reste présent sans compter comme une aide. Hors ligne, le contenu propose 6 objets, donc la grille de 8 est plafonnée à 6.
- **L Q-17** : G.1 dénomination notée par l'adulte — étapes 1-2 mots fréquents ; 3 tout le catalogue ; 4 actions (`VERBS`) ; 5 nom de catégorie attendu (« un fruit ») ; 6 petite phrase de 2 à 3 mots (« le chien mange »). Le texte « Mot attendu (pour l'adulte) » s'adapte à l'étape.
- **L Q-18** : Q.1 lettres — dès l'étape 3, lettres proches (b/d/p/q, m/n, e/f, o/q) ; étape 4 en minuscules ; étapes 5-6 modèle et réponse en casses opposées. Le bouton « 👀 Revoir » et le modèle caché suivent L Q-02.
- **L Q-19** : R.1 et R.2 comptage — maximum par étape 3, 5, 7, 10, 15, 20 (champ `maxCount` conservé) ; étape 3 jetons éparpillés et non alignés ; étape 4 un ou deux objets d'une autre sorte au milieu et consigne « Compte seulement les … » ; R.2 étape 5 additions ; étape 6 en plus « Il en reste combien ? » avec quelques objets barrés ou grisés, sans rouge.
- **L Q-20** : T.2 et T.3 aimants — étape 3 une ou deux lettres pièges en plus ; étape 4 le modèle écrit se cache (L Q-02), l'image reste ; étapes 5-6 plus de modèle écrit, image seule et 3 lettres pièges.
- **L Q-21** : jeux réservés au hors ligne — T.1 prénom : 2, 2, 3, 4, 5, 5 mauvaises réponses selon l'étape, avec des prénoms fictifs de même première lettre ou de même longueur dès l'étape 3 (jamais un prénom réel d'enfant) ; Q.2 sons : nombre d'images par niveau et sons proches dès l'étape 3 (b/p, d/t, f/v, m/n) ; H.2 et H.3 compléter : le mode choix suit le nombre d'images du niveau au lieu de 3 fixes ; R.3 comptine : étapes 1-3 jusqu'à 10, étape 4 jusqu'à 20, étape 5 départ au hasard, étape 6 compte à rebours depuis 10 ; Q.3 syllabes : étapes 1-2 jeu libre, étape 3 et plus consigne précise (« Fais MA »).
- **L Q-22** : les objectifs de la vraie vie notés par l'adulte (A, D, E, F, K à P, S, U à Z) ne changent pas et restent hors de la liste « suit le niveau ».
- **Priorité 1 et Priorité 2** : la version en ligne (`modules/ex-online.js`) est traitée en premier ; la version hors ligne des mêmes jeux est aussi traitée (B.1 à B.6, C.2 à C.4, G.1, Q.1, R.1, R.2, T.2, T.3) ainsi que les jeux propres au hors ligne (T.1, Q.2, Q.3, R.3, H.2, H.3).

## Exigences non faites et pourquoi

Aucune exigence du Lot Q n'est laissée de côté.

Limites connues à signaler :

- R.2 garde au plus 5 nombres proches (6 images) même quand le niveau en demande 8, comme déjà au Lot P.
- C.3 hors ligne est plafonné à 6 images car le contenu hors ligne ne propose que 6 objets.
- Le menu Palier n'apparaît que pour les jeux de la liste ; les objectifs de la vie réelle (L Q-22) restent volontairement inchangés.

## Tests lancés et résultat

Adaptations de tests existants (aucun test désactivé, sauté ni affaibli) :

- `tools/test-lot-p.mjs` : le contrôle L P-05 devient « L P-05 / L Q-04 ». Avant : `followsLevel('B.4', false)` attendu `false`, `followsLevel('T.3', false)` attendu `false`, C.1 `false`. Après : B.4 et T.3 hors ligne attendus `true` (L Q-04), ajout de H.2 et T.1 hors ligne attendus `true` (L Q-21) ; C.1 reste `false` ; les longueurs 15 et 63 des listes du Lot P sont vérifiées inchangées.
- Tests de version (`tools/test-version.mjs`, `tools/test-cache-scope.mjs`, `tools/test-design-e.mjs`, `tools/test-design-f.mjs`, `tools/test-design-g.mjs`, `tools/test-design-h.mjs`, `tools/test-design-l.mjs`, `tools/e2e/support.mjs`, `tools/e2e/trial-isolation.spec.mjs`) : version attendue passée de `10.86` / `v10-86` à `10.87` / `v10-87`. Aucune autre attente modifiée.
- Nouveau test Node `tools/test-lot-q.mjs` : 9 vérifications (paramètres par étape, listes L Q-04, correction L Q-05, distracteurs proches, modèle caché, aide tardive, lettres et sons proches, familles des paires).
- Nouvelle suite E2E `tools/e2e/lot-q-niveaux-exercices.spec.mjs` : 24 scénarios qui règlent les niveaux 1, 51, 151, 301, 501 et 751 et vérifient chaque exigence, dont « 👀 Revoir » = aide sans étoile, étape 6 sans main automatique, « Pas d'aide » jamais de main, et l'ouverture sans erreur des 21 jeux hors ligne à chaque étape.
- Corrections de la nouvelle suite E2E pendant sa mise au point (le code de l'application n'a pas été assoupli) : le réglage du niveau appelle directement le gestionnaire « change » (un seul saut, un seul tirage) car `selectOption` ne couvre que les paliers et un double événement lançait deux essais ; la famille d'une réponse utilise la première occurrence (le mot « mains » existe dans deux familles, l'application garde la première) ; le texte C.2 retire le symbole 🔊 et accepte « Montre-moi quelque chose de la nature » ; R.2 étape 6 vérifie entre 2 et 8 choix car les nombres proches sont limités à 5 ; T.2 lit le premier `.model-word` (l'aperçu caché dans les détails en contient un second) ; G.1 lit le texte même dans les parties repliées ; R.1 calcule le nombre attendu avec le même tirage déterministe que l'application.

- `npm test > test.log 2>&1` : réussi (code de sortie 0). Les 20 dernières lignes de `test.log` :

```text
✅ L Q-03 : aide +2 s étape 4, +4 s étape 5, aucune à l’étape 6, « Pas d’aide » reste 0
✅ L Q-18 : lettres proches (b/d/p/q, m/n, e/f, o/q) et casses selon l’étape
✅ L Q-21 : sons proches (b/p, d/t, f/v, m/n) et sons ajoutés au contenu
✅ L Q-13 : chaque paire de PAIRS a une famille (80 paires, aucune nouvelle paire)

9 vérifications Lot Q réussies.
(node:18960) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)

988 couleurs hexadécimales analysées dans 210 fichiers.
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

- Suite E2E complète, lancée sur les 4 profils Playwright l'un après l'autre (`npx playwright test --project=...`), après la dernière modification du code : aucun échec. Les 24 tests du Lot Q sont présents et réussis sur chacun des 4 profils. Aucun `test.skip` n'a été ajouté ni modifié ; les tests ignorés le sont par les conditions déjà présentes dans la suite existante.

| Profil | Réussis | Ignorés | Échecs | Durée | Code de sortie |
|---|---:|---:|---:|---:|---:|
| `iphone-13-webkit` | 165 | 27 | 0 | 20,4 min | 0 |
| `pixel-5-chromium` | 181 | 12 | 0 | 12,4 min | 0 |
| `chromium-sans-caches` | 174 | 21 | 0 | 11,3 min | 0 |
| `iphone-13-safari-reel` | 177 | 15 | 0 | 22,2 min | 0 |
| **Total** | **697** | **75** | **0** | | |

`npm test` relancé après la suite E2E : code de sortie 0, `Rouges non autorisés : 0`.

## Vérifié sur quels appareils

- Ordinateur de développement Windows : tous les tests Node (`npm test`).
- Navigateurs simulés par Playwright : `iphone-13-webkit` (WebKit), `pixel-5-chromium`, `chromium-sans-caches` (Chrome sur iPhone, sans `window.caches`) et `iphone-13-safari-reel` (WebKit, 390 × 664, barres Safari visibles).
- Aucun téléphone réel n'a été testé dans ce lot.

## Questions pour Aziz

1. Quels jeux votre fille utilise-t-elle le plus ? Si le lot doit être coupé en deux, je commence par ceux-là.
2. Les durées d'affichage du modèle avant de le cacher (5 secondes à l'étape 4, 3 secondes à l'étape 5, 2 secondes à l'étape 6) sont-elles justes pour elle ?
