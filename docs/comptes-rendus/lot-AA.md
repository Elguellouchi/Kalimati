# Lot AA — finitions du cabinet, porte Ateliers, rôle psychologue et résumé 60 s (v10.95)

## Ce qui change pour la famille
- Le cabinet peut importer une nouvelle fiche même quand des dossiers existent déjà : trois boutons sont visibles sur l’accueil du cabinet (« Importer une fiche Kalimati », « Accompagnement AVS », « Bilan collectif du cabinet »). Le dossier propose aussi « 📥 Nouvelle fiche reçue » dans l’onglet Séances.
- Dans l’Aperçu d’un dossier, le professionnel prépare le plan pour la famille : il reprend la dernière fiche reçue ou un plan gardé, ajoute ou change jusqu’à 3 objectifs (fréquence et lieu) et 3 fiches conseils, garde ce plan sur le téléphone, puis l’envoie à la famille. Les brouillons restent sur l’appareil, ne partent jamais dans la sauvegarde ni dans la synchronisation, et s’effacent avec le dossier.
- Le mot « patient » n’est plus affiché : on lit « enfant » ou « dossier » dans le cabinet, les droits du dossier et les messages de l’Espace Pro.
- La note de la porte « Ateliers guidés » est corrigée. La page des ateliers renvoie vers Jeux › Ateliers pour le miroir, les aimants syllabes et l’écriture. Les textes sont en français, darija latine, darija arabe et arabe.
- L’Espace Pro accepte le rôle « Psychologue » et le numéro peut être un ADELI, un RPPS, un numéro d’ordre ou un INPE. Le rôle « admin » reste refusé. Le SQL est écrit mais n’a pas été lancé.
- Dans Progrès, l’onglet « Résumé 60 s » est le premier. Les 3 mini-graphiques sont maintenant dessinés avec des barres et des repères visibles, à l’écran comme sur la feuille imprimée, et lisibles par les aides techniques.
- Version v10.95. Aucun nouveau jeu, aucune récompense, aucun son, aucune animation, aucune nouvelle requête réseau.

## Exigences faites
- L AA-01 : import d’une fiche depuis l’accueil du cabinet même avec des dossiers existants (`modules/cabinet-hub-actions.js`, `modules/cabinet.js`), et bouton « Nouvelle fiche reçue » dans l’onglet Séances d’un dossier.
- L AA-02 : ouverture des écrans « Accompagnement AVS » et « Bilan collectif du cabinet » depuis l’accueil ; tableau AVS avec colonne « Enfant », bilan collectif imprimable sans le mot « patient ».
- L AA-03 : préparation du plan pour la famille (`modules/cabinet-plan-picker.js`) : choix des objectifs (jusqu’à 3), fréquence, lieu, fiches conseils (jusqu’à 3), envoi du plan avec les choix retenus (`modules/cabinet-plan.js`).
- L AA-04 : reprise automatique de la dernière fiche reçue ou du plan gardé, sans texte libre (`modules/plan-draft.js`, `modules/cabinet-plan-picker.js`).
- L AA-05 : brouillons de plan gardés uniquement dans les réglages locaux (`cabinetPlanDrafts`), bornés à 300 dossiers, absents de la sauvegarde et de la synchronisation, effacés au retrait du dossier.
- L AA-06 : note de la porte « Ateliers guidés » corrigée (`modules/profile-data.js`) en français, darija arabe et arabe.
- L AA-07 : rôle « Psychologue » proposé à l’inscription de l’Espace Pro (`modules/pro-auth.js`, `modules/pro-cabinet.js`) ; liste fermée de trois rôles praticiens, « admin » refusé côté client.
- L AA-08 : numéro accepté avec les libellés RPPS, ADELI, numéro d’ordre ou INPE ; espaces et tirets retirés avant contrôle ; spécialité « Psychologue » par défaut pour ce rôle.
- L AA-09 : migration SQL `supabase/migrations/20261220090000_lot_aa_role_psychologue.sql` écrite à partir du trigger existant, sans suppression de données, jamais exécutée.
- L AA-10 : note du hub des ateliers (`modules/clinique.js`, clé `clinicMoreInGames`) qui indique où se trouvent le miroir, les aimants syllabes et l’écriture.
- L AA-11 : traduction de cette note en français, darija latine, darija arabe et arabe (`modules/clinic-i18n*.js`), avec les vrais noms des portes de l’enfant ; traductions ajoutées dans les 8 autres langues pour garder les tests de langue verts.
- L AA-12 : mot « patient » retiré des textes affichés du cabinet, des droits du dossier et de `modules/pro-backend.js` (message 409 et libellé automatique « Enfant ») ; les anciens libellés « Patient N » restent reconnus comme libellés automatiques pour ne pas devenir des surnoms.
- L AA-13 : dix nouveaux textes du cabinet et du plan en français, darija latine, darija arabe et arabe (`modules/brief-i18n.js`), sans mot interdit ; liste complète plus bas pour relecture native.
- L AA-14 : tests Node `tools/test-lot-aa.mjs` branchés dans `npm test` juste avant `audit-zero-red.mjs`, tests E2E `tools/e2e/lot-aa-manques.spec.mjs`, nouveaux fichiers et CSS ajoutés au précache de `sw.js`, version v10.95 alignée partout, tailles sous 800 lignes (`cabinet.js` 777, `clinique.js` 772, `dashboard.js` 786).
- L AA-15 : les 3 mini-graphiques du résumé ont un espace de noms SVG correct (`xmlns`), des barres et des lignes mesurables, des titres accessibles, et s’affichent à l’écran et à l’impression (`modules/brief-view.js`, `modules/util.js`).
- L AA-16 : onglet « Résumé 60 s » placé en premier dans Progrès et bloc du résumé placé au-dessus des indicateurs (`modules/dashboard.js`).

## Exigences non faites et pourquoi
- Aucune exigence du Lot AA n’est laissée de côté.
- Le SQL du Lot AA est volontairement écrit mais non exécuté : aucune requête n’a été faite sur Supabase pendant le lot. Sans ce SQL, l’inscription d’un psychologue marche quand même : le serveur range le compte en « orthophoniste », avec « Psychologue » en spécialité (envoyée par l’appli). Après le SQL, le rôle « psychologue » est gardé tel quel.
- Les nouveaux textes darija et arabe doivent être relus par un locuteur natif avant publication (liste plus bas).
- Les vérifications ont été faites dans des navigateurs simulés (Playwright), pas sur un vrai téléphone.

## Tests lancés et résultat

### Tests Node — `npm test > test.log 2>&1`

Résultat : vert, code de sortie 0. Vingt dernières lignes réelles de `test.log` :

```
✅ L AA-06/L AA-10/L AA-11 — note de la porte Ateliers guidés corrigée en fr, darija (2 écritures) et arabe
✅ L AA-13 — dix nouveaux textes fr / darija latine / darija arabe / arabe complets, sans mot interdit
✅ L AA-15 — les 3 mini-graphiques ont un xmlns, des barres mesurables et des repères accessibles
✅ L AA-16 — onglet « Résumé 60 s » en premier, bloc au-dessus des indicateurs
✅ L AA-14 — tests branchés, fichiers précachés, version v10.95 alignée, tailles respectées
✅ Lot AA : 11 paquets de contrôles réussis.
(node:23660) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)

1016 couleurs hexadécimales analysées dans 235 fichiers.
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

### Tests navigateur — `npm run test:e2e`

Résultat : vert, code de sortie 0. Suite complète sur le code final : **928 tests** dans **34 fichiers**, **850 réussis**, **78 ignorés** (marqués `skip` dans les tests), **0 échec**. Avant le lot, la liste Playwright comptait 896 tests dans 33 fichiers ; le nouveau fichier `tools/e2e/lot-aa-manques.spec.mjs` ajoute 8 scénarios × 4 profils = 32 tests.

Vraie fin de `e2e.log` :

```
  ok 924 [iphone-13-safari-reel] › tools\e2e\utterance-log.spec.mjs:632:1 › 4c — CSV : nom générique, BOM, CRLF, colonnes et libellés neutres (10.1s)
  ok 925 [iphone-13-safari-reel] › tools\e2e\utterance-log.spec.mjs:695:1 › 4c — PDF : feuille temporaire, titre générique et nettoyage après impression (10.2s)
  ok 926 [iphone-13-safari-reel] › tools\e2e\utterance-log.spec.mjs:734:1 › 4c — sauvegarde : opt-in explicite et restauration fusionnée (22.0s)
  ok 927 [iphone-13-safari-reel] › tools\e2e\word-of-week.spec.mjs:32:3 › mot de la semaine — contenu relu (5.9s)
  ok 928 [iphone-13-safari-reel] › tools\e2e\word-of-week.spec.mjs:32:3 › mot de la semaine — contenus non relus affichés (6.1s)

  78 skipped
  850 passed (1.4h)
E2E_EXIT=0
```

### Vérification AA-bis (20 décembre 2026)

- Bouton de l’accueil adulte corrigé : « Espace thérapeute · cabinet de plusieurs enfants » (plus aucun texte affiché avec le mot « patient » sur l’accueil adulte).
- Darija alignée : `Dakhkhel` / `sajjel` / `tsajjlat` dans les deux écritures pour `hubImport`, `planFromDraft`, `planSave`, `planSaved`.
- Phrase du compte rendu sur le SQL corrigée : sans le SQL, l’inscription d’un psychologue marche quand même (rôle rangé en « orthophoniste », spécialité « Psychologue »).
- `npm test > test.log 2>&1` : vert, code de sortie 0 ; `✅ Lot AA : 11 paquets de contrôles réussis.`
- E2E ciblé `lot-aa-manques.spec.mjs` + `lot-x-outils-pro.spec.mjs` sur les 4 profils : **84 tests, 81 réussis, 3 ignorés, 0 échec**, code de sortie 0 (14,4 min). Vraie fin :
  ```
  3 skipped
  81 passed (14.4m)
  ```

### Mise à jour après le Lot T (20 décembre 2026)
- La branche `lot-aa-manques-guides` a été mise à jour avec `git merge origin/essai` après la fusion du Lot T dans `essai`. Les 20 conflits portaient seulement sur la version, les listes de tests ou le précache ; tout le contenu du Lot T (`modules/install-count.js`, `modules/install-count-texts.js`, leur CSS/modules, leurs tests et leur migration) a été gardé en même temps que le contenu du Lot AA.
- Version conservée : **v10.95** (`kalimati-v10-95`, `kalimati-essai-v10-95`, `10.95` / `1095` dans les fichiers mobiles ; les commentaires d’historique « v10.94 (Lot T) » restent inchangés).
- Tests après la mise à jour : `npm test` vert, code de sortie 0 (`✅ Lot AA : 11 paquets de contrôles réussis.` puis `Rouges non autorisés : 0`) ; suite E2E complète sur les 4 profils : **1004 tests listés, 926 réussis, 78 ignorés, 0 échec**, code de sortie 0 (`926 passed (1.5h)`).

### Fichiers de tests modifiés — pour transparence

- `tools/test-pro-backend.mjs` : le message 409 attendu devient « Ce code dossier est déjà utilisé dans un de vos dossiers. » (même contrôle, mot « patient » retiré) et un contrôle vérifie qu’« Enfant 1 » est bien reconnu comme libellé automatique. L’ancien contrôle « Patient 1 » est conservé pour la compatibilité des dossiers déjà enregistrés.
- `tools/test-lot-x.mjs` : version mise à jour vers v10.95 et contrôle de l’envoi du plan renforcé (le bouton passe par `planPanel` et `sendPlanButton` dans `cabinet-plan-picker.js`).
- `tools/test-version.mjs`, `tools/test-cache-scope.mjs`, `tools/test-design-e.mjs`, `tools/test-design-f.mjs`, `tools/test-design-g.mjs`, `tools/test-design-h.mjs`, `tools/test-design-l.mjs`, `tools/test-lot-v.mjs`, `tools/e2e/support.mjs`, `tools/e2e/trial-isolation.spec.mjs` : seule la version citée en dur passe de v10.93 à v10.95. Aucun contrôle n’a été affaibli.

### Écarts et points vérifiés

- Aucun nouveau fichier servi au navigateur n’a été oublié : `css/lot-aa-plan.css`, `modules/cabinet-hub-actions.js`, `modules/plan-draft.js`, `modules/cabinet-plan-picker.js` sont dans le précache de `sw.js`.
- `DB_VERSION` reste 13 ; aucune nouvelle table IndexedDB ; les brouillons utilisent `db.getSetting` / `db.setSetting` sous la clé bornée `cabinetPlanDrafts`.
- Aucune dépendance, aucun script externe, aucun changement de CSP, aucune nouvelle requête réseau.
- Le premier essai complet E2E a été arrêté volontairement pour corriger deux attentes de test et le dernier texte affiché « patient » dans `pro-backend.js`, puis la suite complète a été relancée sur le code final.
- Le test E2E `lot-aa-manques.spec.mjs` a d’abord été vérifié seul sur Pixel 5 Chromium, iPhone 13 WebKit et Chromium sans cache : 24 passages verts après correction des attentes (note darija latine avec les vrais libellés arabes des portes enfant, graphiques de la feuille d’impression cachée à l’écran, délai d’ouverture de Progrès allongé à 20 s sur WebKit lent).

## Vérifié sur quels appareils
- Tests Node sur le serveur de travail.
- Profils Playwright simulés : iPhone 13 WebKit, Pixel 5 Chromium, Chromium sans cache et iPhone 13 Safari réel simulé.
- Pas encore sur un vrai téléphone.

## Questions pour Aziz
1. Le SQL `supabase/migrations/20261220090000_lot_aa_role_psychologue.sql` est écrit mais pas lancé. Quand veux-tu l’exécuter pour accepter vraiment le rôle « Psychologue » côté serveur ? En attendant, « Orthophoniste » + spécialité « Psychologue » est le repli.
2. Les mots « thérapeute », « Espace clinique » et « Ateliers cliniques » restent ailleurs dans l’application. Veux-tu les remplacer par des mots plus neutres dans un prochain lot ?
3. La note de la porte « Ateliers guidés » dit maintenant « Séance du jour, verbes, attendre, cahier de vie, cartes d’urgence. ». Cela te convient-il, ou préfères-tu une quatrième porte « Miroir et syllabes » ?
4. Qui relira les nouveaux textes darija et arabe de ce lot (liste ci-dessous) avant publication ?

### Textes darija et arabe — à relire par un locuteur natif

Tous les textes ci-dessous sont nouveaux dans le Lot AA. Ils sont marqués « à relire par un locuteur natif » avant publication.

Colonnes : français (référence), darija en lettres latines (`dr`), darija en lettres arabes (`dr-ar`), arabe standard (`ar`).

#### Cabinet et plan — `modules/brief-i18n.js` (10 clés)

| Clé | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| `hubImport` | Importer une fiche Kalimati | Dakhkhel wer9a dyal Kalimati | دخّل ورقة ديال كاليماتي | استيراد ورقة كاليماتي |
| `hubAvs` | 🤝 Accompagnement AVS | 🤝 L-mrafa9a f l-mdrasa | 🤝 المرافقة فالمدرسة | 🤝 المرافقة المدرسية |
| `hubBilan` | 🖨️ Bilan collectif du cabinet | 🖨️ L-7ssila dyal l-3iyada kamla | 🖨️ الحصيلة ديال العيادة كاملة | 🖨️ الحصيلة الجماعية للعيادة |
| `ficheImport` | 📥 Nouvelle fiche reçue | 📥 Wer9a jdida wsslat | 📥 ورقة جديدة وصلات | 📥 وصلت ورقة جديدة |
| `planPrepare` | 📤 Préparer le plan pour la famille | 📤 Wajjed l-khitta l l-3aila | 📤 وجّد الخطة للعائلة | 📤 أعدّ الخطة للعائلة |
| `planFromFiche` | Choix repris de la dernière fiche reçue. Vous pouvez les changer. | L-ikhtiyarat jaw mn akhir wer9a wsslat. T9der tbeddelhom. | الاختيارات جاو من آخر ورقة وصلات. تقدر تبدلهم. | الاختيارات مأخوذة من آخر ورقة وصلت. يمكنك تغييرها. |
| `planFromDraft` | Plan gardé le {day}. | L-khitta tsajjlat f {day}. | الخطة تسجّلات ف {day}. | حُفظت الخطة في {day}. |
| `planAllGoals` | Voir tous les objectifs | Chouf ga3 l-ahdaf | شوف كاع الأهداف | عرض كل الأهداف |
| `planSave` | Garder ce plan | Sajjel had l-khitta | سجّل هاد الخطة | احفظ هذه الخطة |
| `planSaved` | Plan gardé sur ce téléphone. | L-khitta tsajjlat f had t-tilifoun. | الخطة تسجّلات فهاد التيليفون. | حُفظت الخطة في هذا الهاتف. |

#### Porte Ateliers guidés — `modules/clinic-i18n*.js` (1 clé)

| Fichier / langue | Texte affiché |
|---|---|
| `clinic-i18n.js` (français) | Le miroir, les aimants syllabes et l’écriture sont dans {jeux} › {ateliers}. |
| `clinic-i18n-dr.js` (darija latine) | L-mraya, l-maghnatis dyal l-maqati3 w l-ktaba kaynin f {jeux} › {ateliers}. |
| `clinic-i18n-dr-ar.js` (darija arabe) | المراية، مغناطيس المقاطع و الكتابة كاينين ف {jeux} › {ateliers}. |
| `clinic-i18n-ar.js` (arabe) | المرآة ومغناطيس المقاطع والكتابة موجودة في {jeux} › {ateliers}. |

Note : dans l’application, `{jeux}` et `{ateliers}` prennent les vrais noms des portes de l’enfant. En français : « Jeux › Ateliers ». En darija latine, les portes de l’enfant sont en lettres arabes : « الألعاب › ورشات ». En darija arabe et en arabe : « الألعاب › ورشات ». Huit traductions de cette clé ont aussi été ajoutées dans `modules/i18n-en.js`, `i18n-es.js`, `i18n-de.js`, `i18n-it.js`, `i18n-nl.js`, `i18n-pt.js`, `i18n-tr.js` et `i18n-zh.js` (repli sur les mêmes noms de portes de l’enfant).

#### Porte « Ateliers guidés » du parcours professionnel — `modules/profile-data.js` (1 clé, 3 variantes)

| Champ | Variante | Texte |
|---|---|---|
| `destNote_ateliers` | Français | Séance du jour, verbes, attendre, cahier de vie, cartes d’urgence. |
| `destNote_ateliers` | Darija (lettres arabes, variante `dr`) | حصة اليوم، الأفعال، نتسنى دوري، كناش الحياة، بطاقات الاستعجال. |
| `destNote_ateliers` | Arabe (`ar`) | حصة اليوم، الأفعال، انتظار الدور، دفتر الحياة، بطاقات الطوارئ. |
