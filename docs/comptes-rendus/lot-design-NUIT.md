# Nuit design — rapport final (lots A à G)

Date : 07/12/2026
Auteur : Qoder, pour Aziz.
Portée : sept lots de la refonte visuelle « Papier & Jardin », codés à la suite, en commits locaux seulement.

## Ce qui est prêt

Les sept lots sont terminés, testés et commités localement. Rien n'a été envoyé : aucun push, aucune PR, `main` n'a pas été touchée, aucun `--force`.

| Lot | Branche | Version | Commit | Résumé |
|---|---|---|---|---|
| A | `lot-design-A` | v10.71 | `396bb39` | Socle Papier & Jardin, zéro rouge, coquille iPhone, 8 px TAcc-07 conservés |
| B | `lot-design-B` | v10.72 | `8580d1e` | Accueil, première ouverture, reprise |
| C | `lot-design-C` | v10.73 | `72fc80e` | Hub parent six sections, éditeur par zones, annulation |
| D | `lot-design-D` | v10.74 | `363c054` | Cotation adulte, choix 96 px, consignes traduites |
| E | `lot-design-E` | v10.75 | `69b0216` | Progrès lisibles, dénominateurs, période, graphique étiqueté, cabinet pseudonymisé |
| F | `lot-design-F` | v10.76 | `7dd2331` | Écran fatal dans la coque, voile de thème borné, états vides et mode secours |
| G | `lot-design-G` | v10.77 | `f4fbe08` | Typographie par rôle, RTL fin, chiffres alignés, thème contraste |

Les branches sont empilées : B part de A, C de B, etc. `lot-design-G` contient donc les sept lots. Elle part de `origin/essai` (`f731592`, v10.70) et peut avancer en avance rapide.

## Tests

Pour chaque lot :

- `npm test` : vert à 100 %, code de sortie 0.
- E2E iPhone 13 / WebKit : `critical-flows`, `lot1`, `obf`, plus les specs touchées (`theme-doux`, `accessibility-autism`).
- E2E Pixel 5 / Chromium : `offline`, `lot3-lexique`.
- Port 4173 fermé avant chaque campagne E2E.
- Le test d'espacement TAcc-07 (8 px) n'a jamais été modifié et reste vert.
- Aucun test affaibli, sauté ou supprimé.
- Aucune logique clinique, aucun lexique, aucune voix, aucune donnée modifiés.
- Aucune migration IndexedDB, `DB_VERSION` reste 13.
- Aucune requête réseau nouvelle, CSP inchangée.

Dernier `npm test` (Lot G) :

```
✅ Lot design G : typographie par rôle, RTL arabe, chiffres alignés et thème contraste vérifiés.

988 couleurs hexadécimales analysées dans 171 fichiers.
Rouges non autorisés : 0
```

Derniers E2E (Lot G) :

```
iPhone 13 WebKit : 1 skipped, 45 passed (5.2m)
Pixel 5 Chromium : 1 skipped, 11 passed (1.3m)
```

## Écarts avec les maquettes

- **Galeries en lecture seule** : `design/gallery.html`, `design/gallery-data-etats.js` et `design/design-system.css` n'ont pas été modifiés. Les écarts sont donc notés dans les rapports de lot, pas corrigés dans la galerie.
- **Arabizi X09** : non implémenté. Il demanderait de toucher à l'affichage arabizi et à `modules/languages.js`, hors du périmètre sûr sans validation.
- **Libellés de la bande de phrase** : restent en français ; leur traduction demande une passe i18n complète.
- **Écrans Pro** : `pro-cabinet.js`, `admin-dashboard.js` et `pro-auth.js` n'ont pas changé de logique. Le cabinet a reçu les finitions du Lot E (recherche et tri locaux, identité collante, impression pseudonymisée), mais la coquille Pro et la file de synchro restent à décider.
- **Thème sombre** : le thème `contraste` (noir et blanc) reste le seul thème sombre ; aucun thème « soir » séparé n'a été créé.
- **Micro-interactions** : aucune animation nouvelle, pour ne pas ajouter de mouvement chez l'enfant. L'existant reste soumis au mouvement réduit.

## Points bloqués ou à décider

- **Lot F — clé familiale** : non touchée, comme demandé. Il faut choisir où la clé doit sortir du clair : IndexedDB, `localStorage`, ou seulement les sauvegardes.
- **Lot F — synchro cloud / file Pro** : non touchée. Il faut décider si l'écran Pro affiche « en attente / envoyé / échec » ou seulement un compteur.
- **Migration Supabase** : jamais appliquée.
- Aucun autre blocage : aucun lot n'est resté rouge après trois essais.

## Commande pour envoyer sur `essai` demain

À lancer depuis le dossier du worktree, quand Aziz est devant l'écran :

```bash
cd "C:/Users/HP/Projets/kalimati-worktrees/lot-design-A"
git fetch origin
git log --oneline origin/essai..lot-design-G
git push origin lot-design-G:essai
```

C'est une avance rapide, sans `--force`. Si `git log` montre que `origin/essai` a reçu de nouveaux commits entre-temps, **ne pas pousser** : revenir vers Qoder pour remettre la pile à jour proprement.

Pour ne publier qu'un lot à la fois, remplacer la dernière ligne par `git push origin lot-design-A:essai`, puis B, etc. Mais `lot-design-G:essai` envoie déjà les sept lots d'un seul coup.

## Rapports détaillés

Chaque lot a son compte rendu dans `docs/comptes-rendus/` :

- `lot-design-A.md`
- `lot-design-B.md`
- `lot-design-C.md`
- `lot-design-D.md`
- `lot-design-E.md`
- `lot-design-F.md`
- `lot-design-G.md`
