# Version de secours 11.17 — la 11.15 sans la version légère du site

**Prête seulement.** À ne publier que si la version légère pose problème (application qui s'ouvre mal ou reste sans accueil), sur un nouveau oui d'Aziz.

- Contenu : la 11.15, écran Parler corrigé compris. Le site redonne ses fichiers un par un, comme en 11.12.
- Elle remplace le secours 11.14, dont le numéro est devenu trop petit. Les essais de la version légère sont retirés avec elle, les autres restent tous.
- Prix : beaucoup plus de fichiers demandés au site, et les sons et les images restent deux fois sur le téléphone (environ 45 Mo de plus).
- Si c'est l'écran Parler qui pose problème, le secours est la 11.16 (branche `secours-11.16`). Elle se publie avant celle-ci, ou pas du tout.
- Pour publier : `git push origin <ce commit>:refs/heads/site-cloudflare`, jamais de force, jamais le bouton « Rollback » de Cloudflare.
