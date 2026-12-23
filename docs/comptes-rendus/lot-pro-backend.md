# Lot Pro — backend Supabase, espaces Professionnels et Super-Admin

Version : v10.68 (branche locale `lot-pro-backend`).
Statut : **implémenté et testé en local, non publié**. Aucun `git push`, aucune PR, aucun déploiement, aucune migration appliquée à un Supabase réel, aucune modification de `main`, `essai` ou `pilotage/`.

## 1. Ce qui a été livré

| Livrable | Fichier |
| --- | --- |
| Schéma SQL complet (3 tables, trigger `auth.users`, 9 RPC `authenticated`, 1 purge manuelle, RLS, droits) | `supabase/migrations/20261205090000_lot_pro_backend.sql` |
| Authentification praticien (Supabase Auth email/mot de passe, confirmation obligatoire) | `modules/pro-auth.js` |
| Liaison dossiers / fiches / synchronisation | `modules/pro-backend.js` |
| Vues Pro dans le cabinet (connexion, dossiers, droits) | `modules/pro-cabinet.js` |
| Tableau de bord Super-Admin | `modules/admin-dashboard.js` |
| Extension non destructive du cabinet | `modules/cabinet.js` |
| Précache hors ligne | `sw.js` |
| Tests dédiés | `tools/test-pro-backend.mjs`, `tools/test-admin-stats.mjs` |
| Tests existants adaptés à la v10.68 | `tools/test-version.mjs`, `tools/test-cache-scope.mjs`, `tools/test-cabinet.mjs` |

Le cabinet reste **100 % hors ligne** : `modules/cabinet.js` ne contient aucun `fetch`, aucune URL Supabase et ne lit que les fiches déjà reçues. Tout le réseau vit dans `pro-auth.js` et `pro-backend.js`, uniquement déclenché par un toucher explicite.

## 2. Décisions d’Aziz appliquées

1. **Amorçage admin** : aucun administrateur n’est créé par l’application ni par le code. La requête SQL manuelle est documentée ci-dessous, avec un simple emplacement `<votre-email>` ; **aucun UUID ni e-mail n’est écrit dans le dépôt**.
2. **Confirmation d’email obligatoire** : le profil est créé côté serveur par un trigger `AFTER INSERT` sur `auth.users`, avec `status = 'pending'`, rôle lu dans `raw_user_meta_data`, et `'admin'` refusé. Le client ne crée plus jamais de profil.
3. **Numéro professionnel obligatoire** : RPPS, n° d’ordre ou INPE, 8 à 20 chiffres, contrôlé dans le formulaire puis par le trigger. Le compte reste `pending` jusqu’à activation manuelle par un admin, qui voit ce numéro.
4. **Rétention** : 12 instantanés maximum par dossier côté serveur (les plus anciens sont supprimés à l’écriture) ; dossier archivé purgé après 12 mois ; compte suspendu purgé après 12 mois. Fonction SQL de purge fournie, **sans planification automatique**.
5. **Chiffrement de bout en bout non activé** : aucune fonction `kalimati_pro_followup_put_cipher`, aucun droit, aucune colonne `cipher_bundle`. Tout passe par le pseudonymisé contrôlé.
6. **Quotas** : 50 dossiers actifs par praticien, 12 instantanés par dossier, 64 Ko par instantané (et 200 fiches par envoi). Refus serveur avec code stable, message français côté client.

## 3. Modèle de données et RLS

Trois tables, toutes avec `enable row level security` (sans `FORCE` : le propriétaire `SECURITY DEFINER` doit pouvoir agir), **aucune policy** et `revoke all … from anon, authenticated`. Conséquence : zéro accès direct via PostgREST ; seules les RPC ouvertes à `authenticated` fonctionnent.

### `kalimati_pro_accounts`
- `id uuid` → `auth.users`, `role` (`orthophoniste` | `pedopsychiatre` | `admin`), `specialty`, `rpps_or_license`, `status` (`pending` | `active` | `suspended`), `created_at`, `suspended_at`.
- L’email n’est **jamais recopié** : il reste dans `auth.users`.
- `rpps_or_license` est contrôlé par `^[0-9]{8,20}$`. Il est obligatoire pour toute inscription issue de l’application. Il reste nullable uniquement pour le compte admin créé à la main en console ; un tel compte ne peut pas être activé par la RPC tant que le numéro manque.

### Trigger `kalimati_pro_on_auth_user_created`
- `AFTER INSERT` sur `auth.users`, `security definer`, `search_path = public`.
- Rôle : `pedopsychiatre` accepté, `admin` **refusé** (ramené à `orthophoniste`), tout autre rôle ramené à `orthophoniste`.
- Numéro : une inscription applicative (métadonnée `role` ou `rpps` présente) sans numéro valide échoue (`rpps_invalide`, SQLSTATE `23514`).
- Un utilisateur créé en console sans métadonnée reçoit un profil `pending` sans numéro ; l’activation sera refusée tant que le numéro manque.
- Le trigger insère `on conflict (id) do nothing` : il ne modifie jamais un rôle existant.

### `kalimati_pro_children`
- `id`, `pro_id` (FK), `patient_code` (`KALI-XXXX`, contrainte + regex), `alias_label`, `room_hash` (64 hex, lié au relais), `write_token_hash` (SHA-256 du jeton, jamais le jeton), `status` (`active` | `archived`), `created_at`, `last_sync_at`, `archived_at`.
- Un code est unique **par praticien** : deux praticiens peuvent suivre un enfant partagé, un praticien ne peut pas dupliquer son propre code.
- `kalimati_pro_child_create` exige un compte `active`, refuse un doublon (`23505` → 409) puis applique le quota de **50 dossiers actifs** (`quota_dossiers_50`, SQLSTATE `23514`). Un archivage libère une place.
- Toutes les RPC filtrent par `pro_id = auth.uid()` : `children_list`, `child_archive`, `child_revoke` refusent un dossier d’autrui (`42501`).
- `revoke` remet `room_hash` et `write_token_hash` à `null` ; la fiche déjà reçue reste locale. Corrigé au Lot AL (A05-04) : cela seul ne fermait pas le relais. L'application efface maintenant aussi la copie du serveur, et le SQL `20261223120000_lot_al_comptes_pro.sql` (à lancer par Aziz) refuse ensuite toute lecture et toute écriture dans ce salon.

### `kalimati_pro_followups`
- Instantanés pseudonymisés v1 uniquement (`snapshot jsonb not null`), un par `(child_id, day)`.
- `kalimati_pro_followup_put_many` : lot ≤ 200 (`quota_batch_200`), valide `kind`, `v`, cohérence `code`/dossier, liste blanche de clés, ≤ 64 Ko (`quota_snapshot_64k`), met à jour `last_sync_at`.
- Après chaque écriture, les instantanés au-delà des **12 plus récents** du dossier sont supprimés (`order by day desc offset 12`).
- La RPC de liste ne renvoie que les instantanés du praticien connecté, jamais ceux d’un autre dossier.
- Aucune fonction, colonne ni droit de paquet chiffré : `drop function if exists … put_cipher` et `drop column if exists cipher_bundle` nettoient une éventuelle version antérieure.

### Administration
- `kalimati_admin_stats()` : réservée à `role = 'admin'` **et** `status = 'active'`, sinon `42501`. Renvoie des `jsonb` agrégés : comptes par spécialité et statut, dossiers actifs/archivés/actifs 30 j, tableau par praticien (identifiant technique, rôle, spécialité, **numéro RPPS/INPE**, statut, dates, nombres) + moyenne et médiane (`percentile_cont(0.5)`). Aucun email, alias, code patient ni contenu de fiche.
- `kalimati_admin_set_account_status()` : bascule `pending` / `active` / `suspended`, refuse l’auto-suspension (`p_account_id = auth.uid()`), refuse l’activation sans numéro (`rpps_requis_activation`), date la suspension (`suspended_at`) pour la purge future, ne supprime aucune donnée.

### Droits
`revoke all on function … from public` puis `grant execute … to authenticated` pour les 9 RPC métier et d’administration. **Aucune RPC n’est accordée à `anon`.** La fonction de purge est retirée de `public`, `anon` et `authenticated` : elle ne s’exécute que depuis le SQL Editor (propriétaire).

## 4. Amorçage du premier administrateur

1. Créer le compte dans Supabase → Authentication → Users (sans métadonnée `role`). La confirmation d’email doit être activée dans les réglages Auth.
2. Dans le SQL Editor, remplacer `<votre-email>` puis exécuter :

```sql
insert into public.kalimati_pro_accounts (id, role, status)
select id, 'admin', 'active' from auth.users where email = '<votre-email>'
on conflict (id) do update
  set role = 'admin', status = 'active', suspended_at = null;
```

Aucun UUID ni e-mail réel n’est versionné. Vérifier que la requête a bien touché une ligne (`1 row affected`), puis se connecter avec ce compte : le bouton Super-Admin ouvre le tableau de bord. L’application ne crée jamais d’admin, même si le formulaire ou les métadonnées tentent `role = 'admin'`.

## 5. Purge de rétention (manuelle)

```sql
select public.kalimati_pro_purge_retention();
```

Lot AL (A22-04) : sans `20261223130000_lot_al_serveur.sql`, l’e-mail et le numéro du praticien restent dans `auth.users`.

La fonction supprime, en une transaction :

- les dossiers `archived` dont `archived_at` date de plus de 12 mois (leurs instantanés partent en cascade) ;
- les comptes `suspended` dont `suspended_at` date de plus de 12 mois (leurs dossiers et instantanés partent en cascade).

Elle renvoie un `jsonb` : `ran_at`, `archived_children_deleted`, `suspended_accounts_deleted`. Elle n’est **pas planifiée** : à lancer après sauvegarde, depuis le SQL Editor uniquement (aucun grant `anon`/`authenticated`). Un dossier actif n’est jamais purgé par cette fonction.

## 6. Flux d’appairage et de synchronisation

1. Le praticien crée un dossier : le client génère un code `KALI-XXXX` (ou utilise celui saisi) et une clé `KALI-PRO-XXXX-XXXX-XXXX`.
2. Il en dérive, exactement comme le relais v10.3 :
   - `room_hash = sha256("kalimati-room-v1:" + clé)`
   - `write_token = sha256("kalimati-relay-write-v1:" + clé)`
3. Le serveur ne stocke que `sha256(write_token)`. La clé reste sur l’appareil du praticien (`proChildLinkKeys` dans IndexedDB) et dans le lien `…#key=…` (jamais envoyé au serveur web).
4. « Synchroniser les fiches » :
   - un seul `getAllFollowups()` local, un seul `kalimati_pro_children_list`, un seul `kalimati_pro_followup_list` ;
   - les fiches serveur passent **obligatoirement** par `normalizeFollowup`, puis une copie blanche (`cleanSnapshot`) ;
   - un dossier inconnu ou un code incohérent est ignoré (isolation) ;
   - les fiches locales absentes du serveur sont poussées par lots de 200 maximum (`put_many`), jamais une requête par fiche.
5. La session praticien est un jeton Supabase stocké dans IndexedDB (`proAuthSession`), **pas** dans `localStorage`. Rafraîchissement unique sur 401, sans boucle.

## 7. Quotas et messages d’erreur

| Refus serveur | Code SQL | Message client (français) |
| --- | --- | --- |
| 51e dossier actif | `quota_dossiers_50` | « Limite atteinte : 50 dossiers actifs par praticien. Archivez un dossier avant d’en créer un nouveau. » |
| Instantané > 64 Ko | `quota_snapshot_64k` | « Instantané trop volumineux : 64 Ko maximum. » |
| Lot > 200 fiches | `quota_batch_200` | « Trop de fiches dans un envoi : 200 maximum. Relancez la synchronisation. » |
| Numéro absent/invalide | `rpps_invalide` | « Numéro RPPS / n° d’ordre / INPE invalide ou manquant (8 à 20 chiffres). » |
| Activation sans numéro | `rpps_requis_activation` | « Activation impossible : le praticien doit d’abord renseigner son numéro RPPS / INPE. » |
| Doublon de code | SQLSTATE `23505` | « Ce code dossier est déjà utilisé par un de vos patients. » |

Le client (`proErrorMessage`) reconnaît le `message` renvoyé par PostgREST et prime sur le message générique lié au statut HTTP. Un code inconnu retombe sur le message HTTP (401/403/409/429/5xx).

## 8. Garde-fous de confidentialité

- Aucun prénom réel, photo, voix, phrase libre ni date de naissance ne part : `normalizeFollowup` reconstruit le schéma v1 champ par champ, puis `cleanSnapshot` jette toute clé inconnue. Les tests vérifient que `label`, `name`, `freeText`, `photo` et `voice` disparaissent.
- Le cabinet ne lit ni cartes, ni cahier de vie, ni enregistrements (`getAllCards`, `getLifeBook`, `recordings` interdits par les tests).
- Les erreurs réseau/RPC sont journalisées avec un code seulement (`pro_rpc_<nom>_<statut>`), jamais d’email, de mot de passe ni de contenu de fiche.
- L’Espace Pro Cloud est refusé en version `/essai/` et exige le « Mode équipe » (`requireTeamMode`), chargé à la demande pour garder les modules testables sans navigateur.
- Aucun paquet chiffré côté Pro : le serveur ne stocke que des instantanés pseudonymisés, jamais de donnée directement identifiante.

## 9. Tests locaux

Commandes :

```bash
cd C:\Users\HP\Projets\kalimati-pro-backend
node tools/test-pro-backend.mjs
node tools/test-admin-stats.mjs
npm test
```

Couverture des deux tests :

- **`test-pro-backend.mjs`** : format des clés sans caractères ambigus, dérivations identiques au relais (comparées à `node:crypto`), lien `#key=`, blanchiment des fiches (aucun prénom/photo/voix), fusion locale (doublon du jour, tri, 12 fiches), lecture des dossiers serveur, isolation RLS (pro A ne voit/archive/révoque jamais pro B, compte `pending` bloqué, doublon `409`), quota 50 dossiers actifs et libération par archivage, format du numéro RPPS/INPE, messages français des quotas, invariants SQL : trigger `auth.users`, refus d’`admin`, numéro obligatoire, absence de RPC client de profil, absence de fonction/droit/colonne chiffrée, purge 12 mois sans grant, 12 instantanés, 64 Ko, 200 fiches. Vérifie aussi que `pro-cabinet` ne crée aucun profil et que `proSignUp` transmet `rpps`.
- **`test-admin-stats.mjs`** : moyenne/médiane, mise en forme des agrégats, repli si le serveur omet une section, schéma sans email/alias **avec numéro RPPS/INPE**, filtre et tri (dont recherche par numéro), garde SQL admin (`role='admin' and status='active'`, `42501`, `percentile_cont`, anti-auto-suspension, activation refusée sans numéro, `suspended_at`, grants `authenticated` seulement), squelette accessible, colonne « N° d’ordre » et aucune requête directe dans l’écran.

Résultat réel de la dernière exécution complète (log intégral : `docs/comptes-rendus/test-log-v10.68.txt`, 1429 lignes) :

```text
$ npm test
…
✅ Lot Pro : clés d’appairage, fiches v1 pseudonymisées et isolation praticien vérifiées.
✅ Super-Admin : agrégats sans nominatif, tri/filtre et garde SQL vérifiés.
…
test-qr-roundtrip : OK
EXIT=0
```

`npm test` est à **100 % de réussite**, y compris `test-privacy-network.mjs`, `test-cabinet.mjs`, `test-sync-merge.mjs`, `test-lot4-qualite.mjs` (aucun fichier > 800 lignes, aucun `catch` vide) et `test-cache-scope.mjs`.

## 10. Ce qui reste à vérifier sur un vrai Supabase

La migration n’a **pas** été appliquée. Les points suivants doivent être exercés sur un projet de test, jamais en production directement :

1. **Application du SQL** dans le SQL Editor : tables, trigger, 9 RPC, purge, droits. Ne pas le relancer : il annulerait les fichiers suivants (Lot AL, A22-06 ; une garde l’arrête).
2. **Confirmation d’email** : activer « Confirm email » dans Authentication → Providers → Email ; créer un compte via l’application, vérifier que le profil `pending` apparaît avant confirmation, qu’aucune connexion n’est possible avant, puis après confirmation. Un compte `auth.users` créé **avant** le trigger n’a pas de profil : le backfiller explicitement (même bloc `insert … select … from auth.users`) avant de le connecter.
3. **Trigger** : inscription avec `role = 'admin'` dans les métadonnées → le compte doit être `orthophoniste` et jamais admin. Inscription sans numéro → refus ; numéro à 7 ou 21 chiffres → refus ; numéro valide → profil `pending`.
4. **Amorçage admin** : exécuter la requête du §4 avec l’email réel (hors dépôt), vérifier `1 row affected`, connexion, accès au tableau de bord, numéro visible, activation d’un praticien.
5. **Activation sans numéro** : créer un utilisateur en console sans métadonnée, tenter de l’activer → `rpps_requis_activation`.
6. **Quotas** : 50 dossiers actifs puis 51e refusé ; archivage puis création à nouveau possible ; 13e instantané → seuls 12 restent en base ; instantané > 64 Ko refusé ; lot de 201 refusé.
7. **RLS** : appel direct PostgREST sur les trois tables avec `anon` et avec un JWT `authenticated` → refus ; pro B ne peut ni lister, ni archiver, ni révoquer, ni lire les fiches de pro A ; `kalimati_admin_stats()` refusé à un non-admin.
8. **Purge** : insérer un dossier archivé de plus de 12 mois et un compte suspendu de plus de 12 mois, appeler `select public.kalimati_pro_purge_retention();`, vérifier les compteurs et les suppressions en cascade ; vérifier qu’un compte `authenticated` ne peut pas l’appeler.
9. **Session** : expiration et rafraîchissement unique, déconnexion et révocation serveur, absence de jeton dans `localStorage`.
10. **Interface** : parcours navigateur réel en « Mode équipe », refus en `/essai/`, création de dossier, copie du lien, synchronisation, archivage, révocation, écran admin (squelette, filtre, tri, suspension/activation).

## 11. Rollback

- Retirer les 4 lignes de précache ajoutées dans `sw.js` et revenir à `v10-67` dans `modules/version.js`, `sw.js`, `package.json`, `package-lock.json`, `index.html`, puis restaurer les constantes attendues dans `tools/test-version.mjs` et `tools/test-cache-scope.mjs`.
- Retirer les imports pro de `modules/cabinet.js` et les appels `proCloudBox(proUi())`, `proRightsBox(proUi(), record)`, `evolutionBox(record)`.
- Supprimer les modules `pro-*.js`, `admin-dashboard.js`, les deux tests, la migration et l’entrée correspondante de `package.json`.
- Côté serveur : `drop trigger if exists kalimati_pro_on_auth_user_created on auth.users;` puis `drop function … ; drop table … cascade;` (aucune donnée enfant nominative n’y est stockée). Le chiffrement n’ayant jamais été activé, aucune clé n’est à révoquer.
