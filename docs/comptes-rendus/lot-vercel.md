# Lot Vercel — aperçu de Kalimati sur Vercel (branche lot-vercel-apercu)

main et GitHub Pages ne changent pas. Aucune famille ne change d'adresse.

## Ce qui change pour la famille
- Rien pour l'instant. Les familles restent sur https://elguellouchi.github.io/Kalimati/.
- Sur Vercel, l'aperçu montre l'appli d'essai (/essai/). Elle ne peut rien écrire sur le serveur des familles.
- Gains prêts pour le jour de la bascule :
  - les mises à jour arrivent tout de suite (GitHub Pages garde les fichiers 10 minutes) ;
  - seuls les fichiers de l'appli sont publiés (pas docs/, supabase/, tools/, journaux) ;
  - protections ajoutées : pas d'affichage dans un autre site, pas de fuite d'adresse vers les sites ouverts,
    caméra et micro limités à Kalimati, position GPS et paiement bloqués ;
  - chaque branche (chaque lot) aura sa propre adresse d'essai, séparée des autres ;
  - les liens d'invitation, d'équipe et le lien magique pointent vers l'adresse où l'appli est ouverte.
    Sur GitHub Pages, ils restent identiques à avant.

## Point clé : les données des familles
- Cartes, photos, voix, essais, réglages sont rangés dans le téléphone, par adresse.
- Une nouvelle adresse = une appli vide sur le même téléphone. Rien n'est effacé sur l'ancienne.
- La sauvegarde fichier (Réglages) transporte cartes, photos, voix du parent, essais, journaux.
- Elle ne transporte PAS les enregistrements de la voix de l'enfant (règle de vie privée). Ils resteraient sur l'ancienne adresse.
- Plan proposé pour la bascule (rien n'est fait sans le oui d'Aziz) :
  1. garder GitHub Pages ouvert plusieurs semaines (double adresse) ;
  2. message dans l'ancienne appli : « Kalimati déménage : 1. Sauvegarder 2. Ouvrir la nouvelle adresse 3. Restaurer » ;
  3. décider pour les voix de l'enfant : les laisser, ou permettre exceptionnellement leur export dans le fichier de déménagement ;
  4. réinstaller l'icône sur l'écran d'accueil depuis la nouvelle adresse ;
  5. changer l'adresse « Site URL » dans Supabase (e-mails de confirmation de l'Espace Pro).

## Exigences faites
- V-01 vercel.json : commande de construction, dossier publié, en-têtes de sécurité, pas de cache pour sw.js/index.html/manifeste.
- V-02 tools/build-vercel.mjs : publication limitée (même liste que GitHub Pages, tools/site-files.mjs). Aperçu sous /essai/.
- V-03 modules/app-address.js : liens d'invitation, d'équipe et lien magique sur l'adresse courante.
- V-04 tools/test-vercel.mjs ajouté à npm test ; test-voice-cache étendu (adresse Vercel).

## Exigences non faites et pourquoi
- Projet Vercel relié au dépôt : refusé par Vercel. Le compte Vercel n'a pas de connexion GitHub. Aziz doit la faire.
- Statistiques Vercel (Web Analytics, Speed Insights) : non ajoutées. Elles envoient des données de visite. Contraire à la règle « aucune nouvelle requête réseau ». À décider par Aziz.
- CSP : non modifiée (AGENTS.md). Aucune CSP en en-tête.
- Numéro de version : non changé, pour ne pas croiser la correction v10.86 du lot O.
- Fonctions serveur Vercel : aucune utilité aujourd'hui (le serveur reste Supabase).

## Tests lancés et résultat
- npm test : EXIT=0 (dernière ligne : « Rouges non autorisés : 0 »).
- Playwright : non relancé ici (navigateurs non téléchargeables dans mon environnement). L'action GitHub « Tests » tourne sur la branche.

## Vérifié sur quels appareils
- Aucun appareil. Linux, Node 22, tests unitaires seulement.

## Questions pour Aziz
1. Connecter GitHub à ton compte Vercel, pour que je relie le dépôt.
2. Le serveur Supabase « Kalimati » est en pause (INACTIVE). La synchro d'équipe et l'Espace Pro ne marchent pas tant qu'il dort. Le réveiller ?
3. Voix de l'enfant au déménagement : les laisser, ou les exporter exceptionnellement ?
4. Adresse finale : nom Vercel gratuit, ou app.kalimati.ma ?
