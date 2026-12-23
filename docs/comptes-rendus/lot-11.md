# Lot 11 — Données et sécurité, partie code

## Ce qui change pour la famille

- Les photos et les voix gardées dans le téléphone sont maintenant chiffrées dans la base du téléphone. Elles ne restent plus en clair sur le disque.
- Une case « Chiffrement local (photos et voix) » dans Progrès permet au parent de renouveler la clé. Deux touchers sont demandés, rien n'est effacé.
- Une page « Crédits des voix » dans Progrès cite chaque voix (mp3, Shimmer d'OpenAI, Piper, MMS amazigh, voix du parent, voix de l'enfant, voix du téléphone) avec son origine et sa licence. La page ne fait aucune connexion.
- Les cartes déjà présentes sur un téléphone ancien sont chiffrées une seule fois, en arrière-plan, sans rien perdre.
- Les sauvegardes et la synchronisation ne lisent toujours ni la voix de l'enfant, ni le cahier de vie, ni le journal des mots.

## Exigences faites

- **L11-01** : quatre tests de sécurité ajoutés à `npm test` : `tools/test-child-media-isolation.mjs`, `tools/test-sync-zero-knowledge.mjs`, `tools/test-backup-encryption-roundtrip.mjs`, `tools/test-cache-scope.mjs` (complété : vérifie aussi la mise en cache des trois nouveaux modules). Tous verts.
- **L11-02** : plus aucun appel direct à `localStorage` hors `modules/storage.js`. Le dernier appel restant (`app.js`, réglages du lexique) passe désormais par `KalimatiStorage`. Grep : seules restent des mentions en commentaire et le nom de paramètre dans `modules/lexique-init.js`. `tools/test-storage.mjs` vert.
- **L11-03** : nouvelle page `modules/credits.js`, affichée dans Progrès (`modules/dashboard.js`) et mise en cache hors ligne (`sw.js`). Page statique, sans connexion ni son. La voix Shimmer est créditée « OpenAI, usage selon les conditions d'OpenAI ».
- **L11-04** : `docs/supabase-rls.sql` écrit (politiques `using (auth.uid() = family_id)` pour `kalimati_encrypted_relay` et `kalimati_clinical_cohort`, plus retrait des droits `anon`). **Non exécuté** : c'est Aziz qui l'exécute côté Supabase.
- **L11-05** : les douze tests de non-régression demandés restent verts dans `npm test` (code de sortie 0).
- **L11-06** : chiffrement AES-256-GCM au repos, clé dérivée par magasin avec HKDF-SHA256 (`modules/idb-crypto.js`), branché dans `db.js` pour `cards` (photo, vidéo, audios), `recordings`, `visual_overrides` et `life_book`. Format d'enveloppe versionné `kalimati-idb-enc-v1` avec le marqueur `_enc: true` (LSec-07). Aucune nouvelle table : `DB_VERSION` reste 13. Test `tools/test-idb-encryption.mjs` : 8 vérifications vertes.
- **L11-07** : bouton parent « Renouveler la clé de chiffrement local » (`modules/local-encryption.js`). Le renouvellement déchiffre tout, puis réécrit tous les enregistrements **et la nouvelle clé dans une seule transaction** : une coupure ne peut pas laisser de données illisibles.

## Exigences non faites et pourquoi

- Aucune exigence L11 non faite.
- La consigne du pilotage demandait d'écrire `docs/comptes-rendus/lot-10.md`. Ce fichier contient déjà le vrai compte rendu du Lot 10 ; il n'a pas été écrasé. Le présent compte rendu est `lot-11.md`.

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1`. Résultat : réussite (code de sortie 0), après les dernières retouches du tour.

Fin réelle de `test.log` :

```
✅ Sauvegarde chiffrée aller-retour : 50 cartes, médias identiques, positions, wordId et lexique intacts.
✅ Synchro zéro connaissance : paquet chiffré, room_hash et write_token dérivés, aucun média enfant.
✅ Isolation des médias de l’enfant : voix, cahier de vie et journal jamais sauvegardés ni synchronisés.
✅ la base s'ouvre en v13 et crée les magasins
✅ carte : photo et voix chiffrées, texte et place en clair
✅ relecture : les Blobs reviennent identiques, octet pour octet
✅ voix enregistrées (recordings) : chiffrées et relues
✅ photos personnalisées et cahier de vie : chiffrés et relus
✅ ancienne donnée en clair : chiffrée une seule fois, sans perte
✅ renouvellement de clé : la clé change, les données restent lisibles
✅ mauvaise clé : erreur claire, jamais une donnée abîmée

8 vérifications — test-idb-encryption.mjs
EXIT=0
```

Commande : `npm run test:e2e > e2e.log 2>&1`. Résultat réel : `24 skipped · 244 passed (24,7 min)`, code de sortie 0, **aucun test échoué**.

- Les 24 tests sautés le sont par conception, selon le profil : tests « service workers » réservés à Chromium/Pixel, largeur iPhone, impression réservée au profil Chromium, etc. Aucun test n'a été désactivé, ignoré ni affaibli pour ce lot.
- Deux tests de migration (`lot4-migration.spec.mjs`, `lot5-migration.spec.mjs`) ont été adaptés : la base contient maintenant des médias chiffrés, donc le test les déchiffre avant de comparer. La garantie est identique : photos et voix identiques octet pour octet après la migration.

## Vérifié sur quels appareils

- Ordinateur de développement (Windows), via Playwright : profils `iphone-13-webkit` (88 tests), `pixel-5-chromium` (89 tests) et `chromium-sans-caches` (91 tests).
- Aucun téléphone ou tablette physique n'a été utilisé.

## Questions pour Aziz

1. La consigne demandait d'écrire `docs/comptes-rendus/lot-10.md`. Ce fichier contient déjà le compte rendu du Lot 10. J'ai écrit `lot-11.md` pour ne rien écraser. Confirmez-vous que c'était une coquille ?
2. Voulez-vous que j'ajoute un bouton « Chiffrer maintenant » visible avant la migration automatique (qui démarre 4 secondes après l'ouverture) ?
3. Le fichier `docs/supabase-rls.sql` est prêt mais **non exécuté**. Voulez-vous le relire avant de l'exécuter vous-même côté Supabase ? **Réponse du Lot AL (23/12/2026) : ne pas l'exécuter, il est obsolète (voir sa première ligne).**
