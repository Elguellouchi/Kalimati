# Kalimati chez Cloudflare Pages : les réglages exacts

**Fait le 26 décembre 2026**, sur le oui d'Aziz : projet `kalimati-app`, adresse `app.kalimati.ma` active à 13 h 38. Ces réglages restent écrits ici pour les relire ou les refaire.

## Avant de commencer (lecture seulement)
1. Chez heberfacile, noter la ligne `app` de la zone `kalimati.ma` : son type, sa valeur et sa durée (TTL). C'est elle qui permet de revenir en arrière.
2. Au même endroit, regarder s'il existe des lignes de type `CAA`. Aucune : tout va bien. S'il y en a, il faut y ajouter celles que Cloudflare affiche, sinon il ne peut pas faire le certificat.
3. Si la durée (TTL) de la ligne `app` dépasse 5 minutes, la baisser à 5 minutes (300), une heure avant si possible.

## 1. Créer le projet
Dans Cloudflare : **Workers & Pages**, puis **Create application**. En bas de la page, suivre le lien vers **Pages**, puis **Import an existing Git repository**.
Ne pas prendre « Workers » : pour garder l'adresse chez heberfacile, il faut Pages.

L'accès GitHub : **Only select repositories**, et seulement `Kalimati`.

| Champ | Valeur |
|---|---|
| Project name | `kalimati` (s'il est pris : `kalimati-app`) |
| Production branch | `site-cloudflare` |
| Framework preset | None |
| Build command | `node tools/build-cloudflare.mjs` |
| Build output directory | `.vercel-site-cloudflare` |
| Root directory | laisser vide |
| Environment variable | `SKIP_DEPENDENCY_INSTALL` = `1` |

Aucune autre variable, aucun mot de passe, aucune clé.

## 2. Juste après, avant l'adresse
- **Settings > Build > Branch control > Preview branch : None.** Sinon, chaque branche du dépôt fabrique un essai public, et use les 500 fabrications par mois.
- **Web Analytics : laisser éteint.** Il ajoute un script dans la page.
- Dans le journal de fabrication, lire ces deux fins de ligne : `4534 fichiers hors ligne, sons et images vérifiés` et `site en ligne, à la racine`.
  Si le journal dit `essai, sous /essai/`, la branche de production n'est pas la bonne : ne pas aller plus loin.

## 3. Vérifier l'adresse provisoire (`https://<projet>.pages.dev`)
| Demande | Réponse attendue |
|---|---|
| `/` | 200, et le numéro de la version publiée dans la page |
| `/index.html` | 200, **sans renvoi** |
| `/voix/dr/absent.mp3` | 404 |
| `/sw.js` | 200, `cache-control: no-cache` |

## 4. Donner l'adresse app.kalimati.ma
L'ordre compte : Cloudflare d'abord, heberfacile ensuite. Dans l'autre sens, l'adresse donne une erreur 522.
1. Dans le projet : **Custom domains > Set up a custom domain**, écrire `app.kalimati.ma`, **Continue**. Ne rien changer aux serveurs de noms.
2. Chez heberfacile : la ligne `app`, type `CNAME`, reçoit la valeur `<projet>.pages.dev`.
3. Attendre que Cloudflare affiche **Active**. Cloudflare n'annonce pas de durée.
4. Vérifier : `https://app.kalimati.ma/` donne la version publiée, et `http://app.kalimati.ma/` (sans le s) renvoie vers `https`.

Pendant l'attente du certificat, une famille déjà installée ouvre sa copie. Une nouvelle famille voit une erreur. C'est pourquoi il vaut mieux le faire **avant** l'arrêt de Vercel : jusqu'au changement, Vercel répond encore.

## Revenir en arrière
- **Une mauvaise version chez Cloudflare :** Deployments, les trois points de la bonne version, **Rollback to this deployment**. Pas vers la 11.12 une fois la 11.13 publiée : voir « Ensuite ».
- **Quitter Cloudflare :** remettre chez heberfacile la valeur notée au début. Ne pas retirer `app.kalimati.ma` du projet Vercel, pour que ce retour reste possible.
  **Attention :** une fois Vercel arrêté, ce retour ne sert que si Aziz paie l'offre Pro.
- Les dossiers des familles ne bougent dans aucun des deux cas : ils sont rangés dans leur téléphone, sous l'adresse `app.kalimati.ma`.

## Ensuite
- **La branche `site-cloudflare` devient comme `main` : y envoyer un changement le publie aussitôt.** Rien ne doit y aller sans un oui d'Aziz.
- Pour publier une version, après le oui d'Aziz : avancer `site-cloudflare` jusqu'à elle, sans jamais forcer.
- **Le titre du commit publié ne doit pas contenir « [skip ci] »** ni ses variantes : Cloudflare et GitHub sautent alors la fabrication.
- Depuis la 11.13, ne jamais remettre la 11.12 telle quelle. En cas de problème : le secours 11.14 (la 11.13 sans la version légère), sur un nouveau oui d'Aziz.
- Pour publier plus tard depuis `main`, changer la même branche à deux endroits : `BRANCHE_EN_LIGNE` dans `tools/build-cloudflare.mjs`, et « Production branch » chez Cloudflare.
- Ne jamais créer de dossier `functions/` à la racine du dépôt : chaque demande serait alors comptée (100 000 par jour). Un contrôle le refuse.

## kalimati-three.vercel.app
Cette adresse ne déménage pas. Après l'arrêt de Vercel :
- une famille déjà installée là garde son application et son dossier, même sans site ; elle ne reçoit plus rien de nouveau ;
- un nouvel appareil ne peut plus l'ouvrir ;
- pour passer à `app.kalimati.ma`, elle touche **Sauvegarder** dans l'ancienne, puis **Restaurer** dans la nouvelle. Les enregistrements de la voix de l'enfant ne sont pas dans ce fichier.
