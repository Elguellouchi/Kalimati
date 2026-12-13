# Lot M — vie privée (v10.83)

Travail fait dans le worktree `lot-M-vie-privee`, à partir de `origin/essai` (`9b15fa5`, v10.82). Rien n'a été poussé.

## Ce qui change pour la famille

- Un surnom de dossier pro reste maintenant dans le téléphone. Le serveur ne reçoit que le code `KALI-XXXX` et les scores.
- Quand l'adulte tape un surnom, il est enregistré tout de suite dans la fiche locale du dossier. La liste « Dossiers liés à ce compte » affiche ce surnom ; sans surnom, elle écrit « Dossier » suivi du code.
- Les anciens surnoms déjà présents sur le serveur sont recopiés une seule fois dans le téléphone, et seulement si la fiche locale n'a pas déjà un surnom. Rien n'est jamais renvoyé au serveur.
- Le champ s'appelle désormais « Surnom (reste dans ce téléphone) ». L'encadré dit : « Le serveur ne reçoit que le code KALI-XXXX et les scores. Jamais de prénom, de surnom, de photo, de voix ni de phrase. »
- La page « Sécurité et vie privée » explique tout ce qui peut sortir du téléphone, seulement si un adulte l'active : synchro entre adultes, étude clinique, Espace Pro, images ARASAAC et Wikipédia, packs thématiques, reconnaissance de la voix par Google. Pour chaque ligne : ce qui part, où, chiffré ou non, et comment l'arrêter.
- Le suivi de tête par caméra s'appelle maintenant « Suivi de tête par caméra (expérimental) », avec la note « Marche mal avec peu de lumière. À essayer avec un adulte. ».
- Sur iPhone et iPad, la note renvoie aux réglages d'accessibilité d'Apple (Suivi des yeux ou Suivi de la tête) et conseille de laisser le Mode Regard de Kalimati éteint si l'iPhone choisit déjà au regard.

## Exigences faites

- **M-01** : `createProChildAccount` envoie toujours `p_alias_label: ''`, quel que soit le texte tapé. La fabrication du paquet est une fonction pure exportée, `proChildCreatePayload()`, testée sans navigateur.
- **M-02** : le surnom tapé est écrit immédiatement dans la fiche locale (`record.label`), liée au code `KALI-XXXX`. Il ne quitte jamais le téléphone.
- **M-03** : « Dossiers liés à ce compte » affiche le surnom local retrouvé par le code ; sans surnom local, « Dossier » suivi du code.
- **M-04** : si le serveur renvoie encore un ancien surnom et que la fiche locale n'en a pas, il est recopié une fois localement. Il n'est jamais renvoyé et n'écrase jamais un surnom local existant.
- **M-05** : textes exacts du champ et de l'encadré ; l'écran reste en français seulement.
- **M-06** : fichier `supabase/migrations/20261213090000_lot_m_surnom_local.sql` écrit. Il vide les `alias_label` existants, réécrit `kalimati_pro_child_create` avec la même signature en ignorant `p_alias_label`, ne supprime aucune ligne et peut être relancé sans risque. **Il n'a pas été exécuté.**
- **M-07** : nouvelle partie « Ce qui peut sortir, seulement si un adulte l'active » dans `docs/SECURITE-VIE-PRIVEE.md`, avec le tableau des six fonctions et la correction de la phrase fausse « Aucun serveur ne les reçoit ».
- **M-08** : libellé Android « Suivi de tête par caméra (expérimental) » et note sur la faible lumière, à essayer avec un adulte.
- **M-09** : note iPhone/iPad avec Réglages › Accessibilité › Suivi des yeux ou Suivi de la tête, et consigne de laisser le Mode Regard de Kalimati éteint si l'iPhone choisit déjà au regard.
- **M-10** : version `v10.83` changée ensemble dans `modules/version.js` (`APP_VERSION`, `CACHE_VERSION`, `TRIAL_CACHE_VERSION`), `sw.js`, `index.html`, `package.json` et `package-lock.json`.
- **M-T1, M-T2** : ajoutés dans `tools/test-pro-backend.mjs` (envoi vide, surnom local gardé, copie unique, jamais d'écrasement, textes de l'écran).
- **M-T3, M-T4, M-T5** : nouveau `tools/test-network-allowlist.mjs` — liste exacte du `connect-src` de la CSP, liste des fichiers qui appellent `fetch()` avec exceptions justifiées et portes réseau connues, mots-clés de la page de vie privée.
- **M-T6** : `tools/test-version.mjs` vert en v10.83 ; `tools/test-privacy-network.mjs` et `tools/test-clinical-mode.mjs` restent verts sans changement.

## Exigences non faites et pourquoi

- Aucune. Les dix exigences sont faites et les six tests demandés sont verts.
- Hors périmètre, volontairement non touchés : chiffrement de bout en bout des fiches pro, étude clinique, synchro chiffrée, reconnaissance de la voix, et toute nouvelle requête réseau.

## Tests lancés et résultat

Tests ciblés d'abord :

```text
✅ Version cohérente : v10.83 (cache kalimati-v10-83).
✅ Lot Pro : clés d’appairage, fiches v1 pseudonymisées et isolation praticien vérifiées.
✅ Lot M : surnom du dossier gardé dans le téléphone, envoi vide et SQL réexécutable vérifiés.
✅ Lot M : CSP exacte, fetch() gardé par les portes connues et page de vie privée à jour vérifiés.
```

Puis `npm test` complet (`EXIT=0`). Journal gardé hors du dépôt : `C:/Users/HP/Projets/kalimati-worktrees/logs/lot-M-npm-test.log`. Extraits réels :

```text
✅ Lot Pro : clés d’appairage, fiches v1 pseudonymisées et isolation praticien vérifiées.
✅ Lot M : surnom du dossier gardé dans le téléphone, envoi vide et SQL réexécutable vérifiés.
✅ Lot M : CSP exacte, fetch() gardé par les portes connues et page de vie privée à jour vérifiés.
✅ v10.12 : Socle Clinique strict, sablier silencieux et aide à 5 s sans relance vocale vérifiés.
test-cache-scope : OK
✅ Lot design H : contraste de la bande Doux, intensités ABC sans rouge et version 10.83 vérifiés.
✅ Lot L : fichiers, 11 langues, zéro rouge, palette, vie privée « Sur moi », promesse exacte et version 10.83 vérifiés.

988 couleurs hexadécimales analysées dans 197 fichiers.
Rouges non autorisés : 0
```

Les tests Playwright (`npm run test:e2e`) n'ont pas été lancés : le lot ne demande que `npm test`, et aucun test e2e ne couvre l'espace Pro Cloud (il exige le « Mode équipe » et un serveur).

## Vérifié sur quels appareils

- Aucun téléphone réel pour ce lot. Vérification par les tests Node sur l'ordinateur Windows (Node v24.22.1).
- Les changements d'écran (Espace Pro, page vie privée, note caméra/iPhone) sont couverts par des tests statiques de texte, pas par une capture sur appareil. Le libellé iPhone s'affiche seulement sur iOS ; le libellé caméra seulement sur Android et PC.

## Questions pour Aziz

1. Le fichier SQL est prêt et **n'a pas été lancé** : `supabase/migrations/20261213090000_lot_m_surnom_local.sql`. Le cahier des charges v11 met les changements Supabase hors périmètre : il faut votre accord écrit pour que ce fichier soit exécuté un jour, et c'est vous qui le lancez dans Supabase, jamais Qoder.
2. Ordre prévu : publier v10.83 sur `essai`, puis `main` après 48 h ; chaque soignant ouvre une fois « Mes dossiers pro » ; ensuite seulement lancer le SQL. Avant, compter les surnoms restants avec `select count(*) from public.kalimati_pro_children where alias_label <> '';`.
3. Un soignant qui n'ouvre pas « Mes dossiers pro » avant le SQL perdra les anciens surnoms du serveur : ils ne seront pas recopiés dans son téléphone. Voulez-vous un délai d'attente ou un rappel avant de lancer le SQL ?
4. Après le SQL, un ancien téléphone qui envoie encore un surnom est accepté, mais le serveur ne le garde plus. Confirmez-vous ce comportement.

## Réponses d'Aziz (13/12/2026)

1. **Accord écrit donné** : le fichier SQL peut être exécuté. Aziz le lancera lui-même dans Supabase, plus tard. Qoder ne l'exécute jamais.
2. **Ordre** : `essai` d'abord, puis `main` 48 h après. La règle du projet permet une mise à jour de `main` par semaine ; `main` a changé le 12/12/2026, donc pas avant le 19/12/2026.
3. **Délai** : compter d'abord les surnoms restants. S'il y en a zéro, lancer le fichier après la publication sur `main`. Sinon, prévenir chaque soignant et attendre une semaine.
4. **Après le SQL** : confirmé. Un ancien téléphone peut encore envoyer un surnom ; le serveur ne le garde pas, et rien ne casse.
