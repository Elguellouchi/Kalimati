# Palette du lot L — « clair et calme »

Chaque couleur utilisée dans les nouveaux fichiers CSS du lot L est listée ici avec son rôle.
Règle : aucun rouge (teinte ≤ 18° ou ≥ 340° avec saturation et clarté visibles), aucune couleur
qui ne soit pas expliquée dans ce fichier. Les valeurs viennent des variables du thème quand c'est
possible ; les couleurs fixes servent seulement aux pages autonomes (Découvrir) et aux ronds
d'émotion, pour rester lisibles quel que soit le thème.

## Pages autonomes — `decouvrir/decouvrir.css`

| Couleur | Nom | Rôle |
|---|---|---|
| `#FAF7EF` | fond crème | fond général de la page, proche du papier du thème Doux |
| `#FFFFFF` | papier | cartes et blocs sur le fond crème |
| `#23231F` | encre | texte principal, contraste ≥ 4,5:1 sur le crème et le papier |
| `#55554C` | encre douce | texte secondaire, descriptions |
| `#1F6F5C` | vert Kalimati | accent, contour de focus |
| `#174F42` | vert profond | titres et liens, contraste renforcé |
| `#E4DFD2` | ligne sable | bordures discrètes |
| `#EAF2EE` | vert très pâle | fond du bloc d'accueil (hero) |
| `#F4EAD3` | sable doux | fond du bloc de promesse finale |

### Mode sombre (préférence du téléphone)

| Couleur | Nom | Rôle |
|---|---|---|
| `#171A18` | nuit | fond général |
| `#202421` | nuit papier | cartes |
| `#F1EFE8` | encre claire | texte principal |
| `#B9B8AF` | encre douce claire | texte secondaire |
| `#7FC8B3` | vert clair | accent lisible sur fond sombre |
| `#A8DCCB` | vert très clair | titres et liens |
| `#333834` | ligne nuit | bordures |
| `#24312B` | vert nuit | fond du bloc d'accueil |
| `#332E22` | sable nuit | fond du bloc de promesse |

## Côté parent — `css/lot-l-parent.css`

| Couleur | Nom | Rôle |
|---|---|---|
| `#FFFFFF` | blanc | texte des pastilles actives sur le vert `--brand` (contraste ≥ 4,5:1) |

Toutes les autres couleurs de `css/lot-l-parent.css` viennent des variables du thème
(`--surface`, `--text`, `--muted`, `--brand`, `--brand-dark`, `--line`), donc elles suivent
automatiquement les thèmes Doux, Scolaire, Simple et Contraste, en clair comme en sombre.

## Règle de vérification

`tools/audit-zero-red.mjs` et `tools/test-design-l.mjs` vérifient ces fichiers : zéro rouge,
et chaque code hexadécimal présent doit apparaître dans ce document.
