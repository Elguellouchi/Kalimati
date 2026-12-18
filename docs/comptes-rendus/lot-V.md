# Lot V — coque iOS et Android (v10.91)

## Ce qui change pour la famille
- Dans le navigateur : rien ne change.
- Kalimati existe maintenant en projets iOS et Android (dossier `mobile/`), prêts à être signés et envoyés aux stores.
- Dans l'appli installée : tout marche sans internet dès l'installation, la voix marche aussi sur Android, la sauvegarde part par la feuille de partage du téléphone.
- Les données de l'enfant ne partent pas dans la sauvegarde Google du téléphone.
- L'appli des stores permet la connexion à l'Espace Pro, mais pas l'inscription (règle de suppression de compte des stores).

## Exigences faites
L V-01, L V-02, L V-03, L V-04, L V-05, L V-06, L V-07, L V-08, L V-09.

## Exigences non faites et pourquoi
- Signature et envoi aux stores : demandent les comptes Apple et Google d'Aziz.
- Origines `capacitor://localhost` et `https://localhost` côté Supabase : changement serveur, à faire avec l'accord d'Aziz.
- Essais sur vrais téléphones : prévus au Lot W.

## Tests lancés et résultat
`npm test` (Node 22), lignes du Lot V :

```
✅ L V-01 — dans un navigateur, le pont natif ne fait rien
✅ L V-02 — voix du téléphone par le plugin, français et darija
✅ L V-03 — sauvegarde et exports : cache privé puis feuille de partage
✅ L V-04 — voix, sauvegarde, mise à jour et exports branchés ; aucune requête
✅ L V-05 — racine sans dépendance, coque Capacitor 9 figée dans mobile/
✅ L V-06 — fichiers embarqués, débogage coupé, pas de détour réseau
✅ L V-07 — Android : pas de sauvegarde Google, permissions micro et caméra seulement, version 10.91
✅ L V-08 — iOS : micro, caméra et photos expliqués, version 10.91
✅ L V-09 — www fabriqué depuis la liste du site, construction Android/iOS sur GitHub, pas d’inscription Espace Pro dans l’appli
✅ Lot V : coque iOS / Android prête à construire, sans rien changer dans le navigateur.
```

Construction sur GitHub (workflow « Applications iOS et Android ») :
- Android : `BUILD SUCCESSFUL in 1m 30s`, `app-debug.apk` de 12 Mo.
- iOS (simulateur, sans signature, Xcode 26.6) : `** BUILD SUCCEEDED **`. Premier essai annulé faute de Mac libre chez GitHub, relancé une fois.

## Vérifié sur quels appareils
- Construction Android et iOS sur les machines de GitHub.
- Pas encore sur un vrai téléphone.

## Questions pour Aziz
1. Identifiant de l'appli : `ma.kalimati.app`. Il ne pourra plus changer après le premier envoi. Ça te va ?
2. Catégorie conseillée : Éducation, hors catégorie « Enfants » chez Apple. Ça te va ?
3. Préfères-tu garder l'inscription Espace Pro sur le web seulement, ou ajouter « Supprimer mon compte » dans l'appli ?
