# Envoyer l'app iPhone à TestFlight (Lot AC)

Une machine Apple de GitHub construit l'app, la signe et l'envoie à TestFlight.
Rien n'est soumis à l'examen d'Apple : « Envoyer pour examen » reste le clic d'Aziz.
Aucune clé ni certificat n'est rangé dans le dépôt.

## Ce qu'Aziz fait une seule fois (10 minutes)

### A. Créer la clé chez Apple
1. Ouvrir App Store Connect, menu « Utilisateurs et accès ».
2. Onglet « Intégrations », puis « App Store Connect API ».
3. Si demandé, cliquer « Demander l'accès » puis l'accepter.
4. Cliquer « + » (Générer une clé). Nom : `GitHub Kalimati`. Accès : **Admin**.
   - Admin est nécessaire : Xcode crée lui-même le certificat de signature avec cette clé.
5. Télécharger le fichier `.p8`. Apple ne le laisse télécharger **qu'une fois**.
6. Noter deux valeurs affichées sur la page :
   - « ID de la clé » (10 caractères),
   - « ID de l'émetteur » (Issuer ID, en haut du tableau).

### B. Transformer le fichier .p8 en texte
- Sur Windows (PowerShell, dans le dossier du fichier) :
  `[Convert]::ToBase64String([IO.File]::ReadAllBytes("AuthKey_XXXXXXXXXX.p8")) | Set-Clipboard`
- Le texte est alors copié, prêt à coller.

### C. Coller les trois secrets dans GitHub
Dépôt Elguellouchi/Kalimati, « Settings », « Secrets and variables », « Actions », « New repository secret » :

| Nom exact du secret | Valeur |
|---|---|
| `ASC_KEY_ID` | l'ID de la clé |
| `ASC_ISSUER_ID` | l'ID de l'émetteur |
| `ASC_KEY_P8` | le texte copié à l'étape B |

Ensuite, garder le fichier `.p8` en lieu sûr, hors du dépôt.

## Lancer un envoi

- Le workflow s'appelle « iPhone vers TestFlight » (`.github/workflows/ios-testflight.yml`).
- Il démarre quand une étiquette `ios-v…` est poussée (exemple : `ios-v10.96`), ou avec « Run workflow » une fois le fichier sur `main`.
- Il refait les tests de l'app avant de construire.
- Chaque envoi reçoit un numéro de build unique : `1098.<numéro du lancement>`.
- Après environ 15 à 30 minutes de traitement chez Apple, la version apparaît dans TestFlight.

## Si ça échoue

- « Secrets manquants » : un des trois secrets n'est pas collé ou mal nommé.
- Erreur de signature : vérifier que la clé a l'accès **Admin**.
- « Build number already used » : relancer, le numéro augmente tout seul.
