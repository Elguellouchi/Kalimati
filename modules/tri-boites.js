// tri-boites.js — Lot AL (A15-01, A15-02) : choix des boîtes et des objets d'un jeu de tri.
// Avant : deux boîtes affichées pouvaient accepter le même objet (« abeille » : nature ou insectes) et une seule était
// comptée juste ; deux objets au même dessin pouvaient aller dans deux boîtes différentes.
// Dépendances : aucune.
// API exportée : boitesSansCommun, boitesVoisines, boitesEloignees, objetsDesBoites.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a15.mjs.
const nom = (item) => item.fr || item.emoji;

// Vrai si aucun objet n'appartient à deux des boîtes.
export function boitesSansCommun(groups) {
  const vus = new Set();
  for (const g of groups) {
    for (const item of g.items) {
      if (vus.has(nom(item))) return false;
      vus.add(nom(item));
    }
  }
  return true;
}

// Prend les boîtes dans l'ordre donné et saute celles qui partagent un objet avec une boîte déjà prise.
function prendre(ordre, boxes) {
  const prises = [];
  for (const g of ordre) {
    if (prises.length >= boxes) break;
    if (!prises.includes(g) && boitesSansCommun([...prises, g])) prises.push(g);
  }
  return prises;
}
// Le meilleur de plusieurs ordres : le premier qui remplit toutes les boîtes, sinon celui qui en remplit le plus.
function meilleur(ordres, boxes) {
  let mieux = [];
  for (const ordre of ordres) {
    const prises = prendre(ordre, boxes);
    if (prises.length >= boxes) return prises;
    if (prises.length > mieux.length) mieux = prises;
  }
  return mieux;
}

// Boîtes qui se suivent dans la liste (elles se ressemblent), depuis un départ tiré au sort.
export function boitesVoisines(pool, boxes, rand) {
  const depart = Math.floor(rand() * pool.length);
  return meilleur(pool.map((_, d) => pool.map((__, i) => pool[(depart + d + i) % pool.length])), boxes);
}

// Boîtes éloignées : une par part de la liste. Si elle partage un objet, la suivante de sa part, puis n'importe laquelle.
export function boitesEloignees(pool, boxes, rand) {
  if (pool.length <= boxes) return prendre(pool, boxes);
  const pas = pool.length / boxes;
  const parts = Array.from({ length: boxes }, (_, i) => {
    const part = pool.slice(Math.floor(i * pas), Math.floor((i + 1) * pas));
    const debut = Math.floor(rand() * part.length);
    return [...part.slice(debut), ...part.slice(0, debut)];
  });
  const prises = [];
  for (const part of parts) {
    const boite = part.find((g) => boitesSansCommun([...prises, g]));
    if (boite) prises.push(boite);
  }
  return prises.length >= boxes ? prises : meilleur([[...prises, ...pool], pool], boxes);
}

// Tire `parBoite` objets dans chaque boîte. Le même dessin ne sert jamais dans deux boîtes ; deux fois dans la même
// boîte seulement s'il n'y a rien d'autre (les deux réponses sont alors justes).
export function objetsDesBoites(groups, parBoite, rand) {
  const ailleurs = new Set();
  return groups.flatMap((g) => {
    const melange = g.items.map((item) => ({ item, r: rand() })).sort((a, b) => a.r - b.r).map((x) => x.item);
    const libres = melange.filter((item) => !ailleurs.has(item.emoji));
    const ici = new Set();
    const uniques = libres.filter((item) => { if (ici.has(item.emoji)) return false; ici.add(item.emoji); return true; });
    const pris = [...uniques, ...libres.filter((item) => !uniques.includes(item))].slice(0, parBoite);
    for (const item of pris) ailleurs.add(item.emoji);
    return pris.map((item) => ({ ...item, bin: g.id }));
  });
}
