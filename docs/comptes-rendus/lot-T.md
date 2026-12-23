# Lot T — Compteur anonyme des installations (v10.90)

Branche : `lot-t-compteur-installations`, partie de `origin/essai` `2b099e3` (v10.89, Lot S fusionné). Aucun commit sur `main` ni sur `essai`. Aucune nouvelle table, `DB_VERSION` reste à 13 : l'état du compteur vit dans le réglage IndexedDB existant `installCount` (`db.setSetting`). Aucun fichier existant de `supabase/` modifié ; la seule écriture dans `supabase/` est la copie autorisée de la migration ci-dessous. Aucun SQL exécuté. Aucun service d'analyse, aucun cookie, aucun script externe, aucun changement de la CSP.

**Fichier SQL copié tel quel.** `SQL_LOT_T_compteur_installations.sql` a été déposé par Aziz dans le worktree (sous le nom `SQL_LOT_T_compteur_installations.txt`). Il a été copié sans aucune modification dans `supabase/migrations/20261217090000_lot_t_compteur_installations.sql` (comparaison octet par octet identique, SHA-256 `f910b1d908495a8e8328b1188df407ef8e0b68804c10c171128c1d10f037de05`), dans le commit `ac9aa4e2ddb0b06fcba2a09bd3ed7f432146f8cf`. Aucun SQL n'a été exécuté : la migration reste à lancer par Aziz dans Supabase avant de publier la v10.90.

## Ce qui change pour la famille

- À la première ouverture de Kalimati, après l'affichage du premier écran et 20 secondes de calme, l'application envoie un seul « +1 » anonyme à Supabase : le jour local, le type d'appareil (iPhone, Android, ordinateur, autre) et l'adresse utilisée (app.kalimati.ma, GitHub ou aperçu). Rien d'autre ne part : ni prénom, ni photo, ni voix, ni âge, ni identifiant d'appareil, ni adresse précise, ni heure, ni langue, ni réglage, ni donnée de l'enfant. Un second « +1 » unique part si l'application est ouverte depuis l'écran d'accueil (installation ou événement `appinstalled`). Un même appareil n'envoie jamais deux fois le même type de « +1 », même avec plusieurs enfants (Lot AL, A04-08 : l'état est gardé par téléphone). Seul cas restant (A04-54, choix assumé) : si le serveur a compté mais que sa réponse se perd (appli fermée, délai de 8 secondes dépassé), l'envoi repart le lendemain et le chiffre est trop haut d'une unité ; aucun identifiant n'est ajouté pour l'éviter.
- Un seul essai par type et par jour. Si Internet manque, l'envoi attend le retour en ligne. Au bout de 30 jours sans réussite, le compteur abandonne sans bruit. Une erreur réseau ou un serveur en panne incrémente seulement un compteur interne et écrit un code court dans le journal local, sans donnée personnelle. Rien ne s'affiche jamais en mode enfant : pas de bandeau, pas d'alerte, aucun son, aucun retard du premier écran.
- Dans Progrès → Réseau, une nouvelle carte « Compteur d'installations » montre un interrupteur « Compter cette installation (anonyme) », actif par défaut. Le décocher arrête tout envoi pour de bon (l'état `refused` est gardé localement) ; le recocher relance un envoi encore dû. Le statut affiché est toujours le vrai : « Déjà compté. Merci. », « En attente d'Internet. » ou « Arrêté. Rien ne part. ». Dans `/essai/`, la case est désactivée et aucun envoi ne part. L'écran et la carte suivent la langue et le sens d'écriture (RTL).
- Les phrases qui affirmaient à tort « aucune requête réseau » ou « rien ne sort du téléphone » sont corrigées sur les écrans liés (Socle clinique, Mode équipe, Synchro, effacement du relais) : elles citent maintenant la seule exception, le compteur anonyme. La page `docs/SECURITE-VIE-PRIVEE.md` décrit le compteur dans une ligne exacte du tableau et corrige son paragraphe « Par défaut ».
- Ce réglage `installCount` ne part ni dans la sauvegarde JSON, ni dans la restauration, ni dans la synchronisation entre adultes : chaque téléphone garde son propre compteur.
- Les textes de la carte sont fournis en français, arabe standard, darija en lettres arabes et darija latine (tableau plus bas pour relecture native). Aucun prénom, forme neutre `ttfel` / `الطفل`.

## Exigences faites

- L T-01 — Première ouverture : si le réglage `installCount` est absent, `startInstallCount` crée `ouverture` au statut `a_envoyer` avec le jour local (`AAAA-MM-JJ`, jamais UTC), puis envoie un seul RPC `kalimati_install_ping` après 20 s et au repos. Recharger ne renvoie pas de second « +1 ».
- L T-02 — Écran d'accueil : `isStandalone(win)` (display-mode ou `navigator.standalone` iOS) ou l'événement `appinstalled` crée `ecranAccueil` `a_envoyer` une seule fois, avec le jour local, et envoie un seul second « +1 ». Un deuxième événement ne renvoie rien.
- L T-03 — Contextes interdits : version d'essai `/essai/`, mode forcé hors ligne, mode étude, repli IndexedDB, origine inconnue (`localhost`, `127.0.0.1`, domaine non listé) ou navigateur piloté (`navigator.webdriver`) : aucune écriture, aucun envoi, aucun écouteur branché. Un refus enregistré (`refused`) empêche tout envoi et conserve les statuts ; `appinstalled` après refus ne crée rien et n'envoie rien. Le mode Socle clinique ne coupe pas ce compteur ; son interrupteur dédié est le seul arrêt. En production, seules les origines `app.kalimati.ma`, `*.github.io` et `*.vercel.app` sont acceptées.
- L T-04 — Calme au démarrage : rien ne part avant 20 s après `startInstallCount`, puis la tentative passe par `requestIdleCallback` (délai max 2 s) ou un repli `setTimeout(0)`. Écouteurs `online` et `appinstalled` pour reprendre un envoi en attente. Le premier écran enfant est inchangé et l'envoi ne bloque jamais l'affichage.
- L T-05 — Résultats : réponse 2xx → `envoye` ; 400 ou 422 → `abandonne` ; autre HTTP, délai dépassé (8 s) ou erreur réseau → `a_envoyer` avec `tries` +1, au plus un essai par jour, nouvel essai possible le lendemain ou au retour en ligne. Au-delà de 30 jours après le jour de l'événement → `abandonne` sans appel. Codes courts dans le journal : `install_count_http_<statut>`, `install_count_timeout`, `install_count_network`, `install_count_read_failed`, `install_count_write_failed`, `install_count_internal_failed`. Options anonymes exactes : `apikey` et `Content-Type`, sans en-tête `Authorization`, `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, `cache: 'no-store'`. Corps strictement composé des 4 clés `p_kind`, `p_platform`, `p_origin`, `p_day` ; `p_day` reste le jour de l'événement même si l'envoi part après minuit.
- L T-06 — Classification grossière : `platformOf` renvoie `ios`, `android`, `ordinateur` ou `autre` (iPad récent tactile reconnu `ios`, Android testé avant Linux, UA vide → `autre`). `originOf` renvoie `kalimati_ma`, `github` ou `apercu` (faux suffixes comme `.github.io` ou `.vercel.app` seuls refusés, normalisation casse et port). Jamais de domaine brut, de userAgent brut, de langue, de fuseau ni d'heure.
- L T-07 — Sauvegarde et synchro : `backup.js` retire `installCount` à l'export (`buildBackupFile`) et à la restauration (`readBackup`) ; `cloud-sync.js` ne le partage jamais (`SHARED_SETTING_KEYS` intact, absence vérifiée par test). Aucune donnée existante n'est supprimée ou écrasée par le compteur.
- L T-08 — Écran Réseau : carte `.net-install-count` avec titre, case `.install-count-toggle` (cochée par défaut, désactivée en essai), note exacte, statut `.net-install-status` et sous-titre « Socle clinique · une seule exception ». La case appelle `setInstallCountRefused`, puis l'écran se redessine. Statut : « Arrêté. Rien ne part. » si essai ou refus ; « En attente d'Internet. » tant qu'un envoi reste dû ; « Déjà compté. Merci. » après succès. La carte suit `lang`, `dir` et le script darija.
- L T-09 — Textes vrais des écrans liés : `team-mode.js`, `sync-screen.js`, `relay-erase.js` et `socle-clinic-screen.js` ne disent plus « aucune requête réseau » / « rien ne sort du téléphone » et citent le compteur anonyme d'installations. Le message du Socle clinique reste « Kalimati fonctionne hors ligne. Seule exception : le compteur anonyme d'installations, avec son propre interrupteur dans Progrès → Réseau. Aucune synchro ni envoi vers ARASAAC, Wikipédia ou Google. ». Les attentes de `test-lot-n5.mjs` et `e2e/lot-n5.spec.mjs` sont alignées sur les nouveaux textes exacts.
- L T-10 — Page de vie privée : `docs/SECURITE-VIE-PRIVEE.md` contient la phrase d'exception exacte avant le tableau et la ligne §5.1 « Compteur d'installations (anonyme, actif par défaut) » en première ligne, avec le bon contenu, l'arrêt dans Progrès → Réseau → décocher « Compter cette installation ». Le paragraphe « Par défaut » est corrigé sans effacer les mots déjà vérifiés par les garde-fous.
- L T-11 — Textes fr/ar/darija : `modules/install-count-texts.js` exporte exactement 7 clés (`title`, `label`, `note`, `sent`, `pending`, `stopped`, `socle`) en français, arabe standard, darija en lettres arabes et darija latine, avec repli français pour les autres langues. Darija neutre `ttfel` / `الطفل`, jamais `{name}`, `lwld` ni `الولد`. La faute de graphie de la darija arabe a été corrigée en `والو`. L'affichage utilise `dir`/`lang` et les propriétés CSS logiques ; les textes nouveaux sont présentés plus bas.
- L T-12 — Tests Node : `tools/test-lot-t.mjs` (12 groupes de contrôles, 127 assertions) couvre `platformOf`, `originOf`, `isStandalone`, `buildPing` (4 clés, valeurs permises, jour local, jour d'événement conservé pour un envoi différé `ouverture` et `ecranAccueil`, contextes nuls), la forme de l'état, les textes exacts des 4 langues, la graphie darija, la ligne de vie privée, le contrôle du fichier SQL (`20261217090000_lot_t_compteur_installations.sql` présent et seul fichier SQL du Lot T, `enable row level security`, `revoke all on public.kalimati_install_counts from public, anon, authenticated`, `security_invoker = true`, colonnes `ip`, `user_agent` et `device` absentes de la table), les garde-fous statiques, la sauvegarde/synchro, les écrans corrigés et le branchement (écran Réseau, `team-mode` intact, `app.js` 698 lignes, précache sans doublon). Ajouté à `npm test` avant `audit-zero-red.mjs`.
- L T-13 — Garde-fous et version : `tools/test-network-allowlist.mjs` vérifie `install-count.js` (seul RPC, `fetchWithTimeout`, aucun `fetch()` brut, aucune URL en dur), garde la CSP exacte et la liste des fetchers ; `tools/audit-global.mjs` reçoit un contrôle ciblé du compteur sans ajouter `install-count.js` à `NETWORK_ALLOWED`. Version v10.90 alignée dans `modules/version.js` (`APP_VERSION`, `CACHE_VERSION`, `TRIAL_CACHE_VERSION`), `sw.js` (`CACHE_VERSION` v10-90 et précache unique des deux nouveaux modules), `index.html`, `package.json`, `package-lock.json` et les tests qui citent la version en dur. `DB_VERSION` reste 13. Aucune ligne `app.js` ajoutée au-delà de 3 (diff +2/-2).
- L T-14 — Tests navigateur : `tools/e2e/lot-t-compteur.spec.mjs` contient 19 scénarios (voir plus bas).

### L T-11 — Nouveaux textes pour relecture native

| Clé | Français | Arabe standard | Darija en lettres arabes | Darija latine |
|---|---|---|---|---|
| `title` | `Compteur d'installations` | `عدّاد التثبيتات` | `عداد ديال التثبيت` | `3eddad dial tatbit` |
| `label` | `Compter cette installation (anonyme)` | `احتساب هذا التثبيت (دون هوية)` | `حسب هاد التثبيت (بلا سمية)` | `7seb had tatbit (bla smiya)` |
| `note` | `Une seule fois, Kalimati envoie un « +1 » : le jour, le type d'appareil et l'adresse utilisée. Jamais de prénom, de photo, de voix ni de donnée de l'enfant. Aucun identifiant de l'appareil.` | `مرة واحدة فقط، يرسل كلماتي «+1»: اليوم ونوع الجهاز والعنوان المستعمل. لا يُرسَل أبدًا اسم الطفل ولا صورته ولا صوته ولا أي معطى عنه، ولا أي معرّف للجهاز.` | `مرة وحدة برك، كلماتي كتصيفط «+1»: النهار، نوع الجهاز والعنوان. عمرها ما كتصيفط سمية الطفل، ولا تصويرتو، ولا صوتو، ولا شي حاجة عليه. حتى شي رقم ديال الجهاز ما كيتصيفط.` | `Merra wa7da bark, Kalimati katsifet « +1 » : nhar, no3 dial l'appareil w l3onwan. 3omrha ma katsifet smiyt ttfel, wla tswirto, wla sowto, wla chi 7aja 3lih. 7ta chi ra9m dial l'appareil ma kaytsifet.` |
| `sent` | `Déjà compté. Merci.` | `تم الاحتساب. شكرًا.` | `تّحسب. شكرا.` | `Tt7seb. Choukran.` |
| `pending` | `En attente d'Internet.` | `في انتظار الإنترنت.` | `كيتسنى الإنترنت.` | `Kayt-sena l'internet.` |
| `stopped` | `Arrêté. Rien ne part.` | `متوقف. لا يُرسَل شيء.` | `موقف. والو ما كيخرج.` | `Mw9ef. Walou ma kaykhrej.` |
| `socle` | `Une seule exception : le compteur anonyme ci-dessous.` | `استثناء واحد فقط: العدّاد المجهول أدناه.` | `غير استثنا واحد: العداد بلا سمية لتحت.` | `Ghir stitna wa7d : l3eddad bla smiya lta7t.` |

### L T-14 — Scénarios navigateur du compteur

`tools/e2e/lot-t-compteur.spec.mjs` (19 tests, `serviceWorkers: 'block'`, horloge Playwright gelée, toutes les requêtes `*.supabase.co` interceptées, aucune requête réelle) :

1. Ouverture : rien pendant 15 s, puis un seul ping de 4 champs anonymes, sans en-tête `Authorization`.
2. Rechargement : toujours un seul envoi au total.
3. Hors ligne : rien ne part ; le retour en ligne déclenche l'envoi.
4. Réponse 500 : un seul essai ce jour-là, statut gardé, code court `install_count_http_500` dans le journal.
5. Case décochée avant l'envoi : textes exacts, refus enregistré, aucun appel.
6. Re-cocher la case relance l'envoi en attente.
7. `/essai/` : aucun appel et aucun réglage `installCount` écrit.
8. Écran d'accueil : un seul ping `ecran_accueil`, jamais renvoyé après rechargement.
9. Premier écran enfant : aucun texte, aucune alerte du compteur.
10. Réponse 422 : abandon et plus aucun essai.
11. Réponse 400 : abandon, journal `install_count_http_400`, plus aucun essai.
12. Expiration 30 jours : abandon sans aucun appel.
13. 29 jours : pas d'abandon, l'envoi part bien.
14. `appinstalled` : un seul ping `ecran_accueil`, une seule fois pour toujours.
15. Délai d'attente : un essai, statut gardé, journal `install_count_timeout`.
16. Case décochée puis `appinstalled` : aucun appel, statuts conservés.
17. Envoi différé après minuit : `p_day` reste le jour de l'événement.
18. Carte Réseau : « Déjà compté. Merci. » après un envoi réussi.
19. Carte Réseau : « En attente d'Internet. » tant qu'un envoi reste dû, « Arrêté. Rien ne part. » si refusé.

## Exigences non faites et pourquoi

- **Contrat §3.1 / §8 — copie faite, exécution à faire par Aziz.** Le fichier SQL a été copié tel quel dans `supabase/migrations/20261217090000_lot_t_compteur_installations.sql` (commit `ac9aa4e2ddb0b06fcba2a09bd3ed7f432146f8cf`), sans modifier aucun autre fichier de `supabase/`. Conformément aux règles, Qoder n'a exécuté aucun SQL. Avant de publier la v10.90, Aziz doit lancer cette migration une fois dans le SQL Editor de Supabase : elle crée la table `kalimati_install_counts`, la fonction `kalimati_install_ping(p_kind, p_platform, p_origin, p_day)`, la vue `kalimati_installs_by_day` et la fonction `kalimati_admin_install_stats()`. Le contrôle statique Node (RLS, revoke, security_invoker, aucune colonne IP/user_agent/device) passe ; la vérification réelle côté serveur reste à faire avec ce lancement.
- Aucune exigence applicative du lot (L T-01 à L T-14) n'est laissée de côté. `DB_VERSION` reste 13, aucune nouvelle table dans IndexedDB, aucun fichier existant de `supabase/` modifié.
- Point préexistant hors Lot T : `node tools/audit-global.mjs` sort encore en code 1 sur deux erreurs déjà présentes avant ce lot dans des fichiers non touchés (`modules/lexique-import.js` → `./lexique-words-${index + 1}.js` introuvable, et appels `fetch()` dans `modules/net-fetch.js`, `modules/obf-ui.js`, `modules/pro-auth.js`, `modules/pro-backend.js`). Le Lot T n'ajoute aucune erreur à cet audit ; son contrôle ciblé du compteur passe.

## Tests lancés et résultat

### `npm test > test.log 2>&1`

Code de sortie 0 (vert). `test-lot-t` passe avec le contrôle SQL (RLS, revoke, security_invoker, colonnes sans IP/UA/appareil) ; `audit-zero-red.mjs` affiche `Rouges non autorisés : 0`.

Dernières 20 lignes réelles de `test.log` :

```text
✓ docs/SECURITE-VIE-PRIVEE.md : compteur, exception, ligne §5.1 et ancienne phrase corrigée
✓ SQL Lot T : RLS, revoke, security_invoker et colonnes sans IP/UA/appareil vérifiés
✓ textes des écrans : affirmations fausses retirées, compteur anonyme cité (team-mode, sync-screen, relay-erase, socle-clinic-screen)
✓ audit-global : contrôle ciblé install-count.js présent, NETWORK_ALLOWED inchangé, aucun fetch() brut
✓ branchements : écran Réseau, team-mode intact, app.js (698 lignes), précache sans doublon
✅ Lot T : compteur anonyme d’installations vérifié (plateforme, origine, ping 4 champs, textes, vie privée, garde-fous).
(node:36248) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)

1001 couleurs hexadécimales analysées dans 219 fichiers.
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

### Contrôles Node ciblés

- `node tools/test-lot-t.mjs` : vert (exit 0), contrôle SQL actif (fichier présent, RLS, revoke, security_invoker, aucune colonne IP/user_agent/device), textes exacts, écrans corrigés, garde-fous.
- `node tools/test-version.mjs` : `✅ Version cohérente : v10.90 (cache kalimati-v10-90).`
- `node tools/test-network-allowlist.mjs` : vert, CSP exacte inchangée, M-T5 avec le compteur.
- `node tools/audit-global.mjs` : 12 contrôles passés, 0 avertissement, 2 erreurs préexistantes hors Lot T (voir ci-dessus) ; le contrôle ciblé « Compteur d'installations : un seul RPC anonyme via fetchWithTimeout, aucun fetch() brut » passe.

### Tests navigateur (Playwright)

Commande : `npx playwright test > e2e.log 2>&1; echo "E2E_EXIT:$?" >> e2e.log` (4 profils, 1 worker, port 4173).

Avant le lot : 828 tests dans 31 fichiers. Après le lot : 904 tests dans 32 fichiers (les 19 tests du Lot T joués sur les 4 profils, soit 76 réussis, et les tests existants). Les 76 tests du Lot T (`lot-t-compteur.spec.mjs`) réussissent tous dans la passe complète, de même que les 12 tests `lot-n5.spec.mjs` (3 × 4 profils).

Résultat réel de la passe complète : 828 réussis, 75 sautés, 1 échec intermittent (1,5 h), code de sortie 1.

```text
  1 failed
    [chromium-sans-caches] › tools\e2e\utterance-log.spec.mjs:301:1 › coach et modèle sont journalisés une fois 
  75 skipped
  828 passed (1.5h)
E2E_EXIT=1
```

L'échec porte sur un test déjà existant sans lien avec le compteur (le bouton `.model-toggle` n'était pas visible à ce moment-là). Relancé seul, il passe : `1 passed (23.1s)`. Le profil complet `chromium-sans-caches` a été relancé ensuite : **207 réussis, 21 sautés, 0 échec (16,7 min)**, code de sortie 0. Les 75 tests sautés sont ceux déjà sautés avant le lot (mêmes conditions et profils existants, notamment sur `iphone-13-safari-reel` et `chromium-sans-caches`). Aucun test n'a été affaibli, sauté ou supprimé.

```text
  21 skipped
  207 passed (16.7m)
E2E_SANS_CACHES_EXIT=0
```

### Contrôles d'interface et de langue (opérateur UI)

- 12/12 contrôles de l'écran Réseau et des langues : carte « Compteur d'installations » lisible, case à cocher, statuts réels, textes exacts en français, arabe, darija en lettres arabes et darija latine, sens RTL respecté sur les nouveaux textes.
- Premier écran enfant identique : aucun nouveau texte, aucune alerte, aucun son lié au compteur ; seule la requête unique du compteur part, jamais avant l'affichage.
- Suites hors ligne vérifiées : 3 réussies sur Pixel/Chromium le 17/12, 3 sautées sur WebKit par conception (même règle qu'avant le lot) ; aucune régression de démarrage mesurée (écart inférieur à 200 ms).

## Vérifié sur quels appareils

- Tests Playwright automatisés sur les 4 profils du projet : `iphone-13-webkit` (WebKit, iPhone 13 simulé), `pixel-5-chromium` (Chromium, Pixel 5 simulé), `chromium-sans-caches` (Chromium sans `window.caches`, cas Chrome sur iPhone) et `iphone-13-safari-reel` (WebKit, format 390×664, sans les tests de latence). Vrais résultats ci-dessus.
- Contrôle adulte et contrôle des langues dans un Chromium sans affichage (opérateur UI).
- Aucun vrai téléphone physique n'a été utilisé pour ce lot : l'envoi réel vers Supabase, le vrai mode avion et l'ouverture réelle depuis l'écran d'accueil restent à vérifier sur les appareils de la famille après déploiement du SQL.

## Questions pour Aziz

1. Relecture native des 7 textes du tableau L T-11 (arabe standard, darija en lettres arabes et darija latine) : les tournures conviennent-elles, en particulier `3eddad dial tatbit`, `7seb had tatbit (bla smiya)` et `Mw9ef. Walou ma kaykhrej.` ?
2. Le total des installations doit-il aussi s'afficher dans la console d'administration (`kalimati_admin_install_stats` est prévue côté serveur) ? Par défaut, ce lot ne l'affiche pas.
3. Point préexistant observé en arabe/darija dans l'écran Réseau : le reste de l'écran et la carte « Socle clinique » (hors nouveaux textes du compteur) restent en français et la ponctuation de la phrase existante peut se placer au début en RTL. Faut-il le corriger dans un lot séparé ?
4. Rappel de déploiement (§8) : lancer la migration SQL copiée dans `supabase/migrations/20261217090000_lot_t_compteur_installations.sql` sur Supabase avant de publier. Les téléphones déjà installés enverront leur premier « +1 » à la première ouverture après mise à jour, d'où un pic le premier jour ; ensuite un seul « +1 » par appareil (et un second unique pour l'écran d'accueil).

Mise à jour : la branche `lot-t-compteur-installations` a été fusionnée sur `origin/essai` `17efe8a` (v10.93, Lots U, V et X), sans rebase ni `--force`.
Version portée à 10.94 : `v10.94`, cache `kalimati-v10-94` / `kalimati-essai-v10-94`, `sw.js` `v10-94`, appli mobile `10.94` / `1094`, `test-lot-t.mjs` ajouté juste avant `audit-zero-red.mjs`.
Tests réels après fusion : `npm test` vert (code 0, `Rouges non autorisés : 0`) ; suite E2E complète 894 réussis, 78 sautés, 0 échec (1,7 h), code de sortie 0.
