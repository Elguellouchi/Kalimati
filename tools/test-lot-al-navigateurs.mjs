// test-lot-al-navigateurs.mjs — Lot AL : défauts vus dans de vrais navigateurs (Safari et Chrome, sur GitHub), rejoués ici sans navigateur.
// 1. B.5 et B.6 : chaque boîte reçoit tous ses objets, et jamais deux fois le même dessin à l'écran.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boitesSansDouble, imagesPropres } from '../modules/jeux-outils.js';
import { FUNCTIONS, GROUPS } from '../modules/catalog.js';
import { levelParams } from '../modules/level-engine.js';

const source = readFileSync(new URL('../modules/ex-online.js', import.meta.url), 'utf8');
const voisins = Object.fromEntries(['B.5', 'B.6'].map((id) => [id, [...new RegExp(`'${id}': \\[(.*?)\\],`).exec(source)[1].matchAll(/'([^']+)'/g)].map((m) => m[1])]));
let plateaux = 0;
for (const [jeu, groupes] of [['B.5', FUNCTIONS], ['B.6', GROUPS]]) {
  const ordre = [...voisins[jeu].map((id) => groupes.find((g) => g.id === id)).filter(Boolean), ...groupes.filter((g) => !voisins[jeu].includes(g.id))];
  assert.ok(ordre.length === groupes.length, `${jeu} : toutes les boîtes sont là`);
  for (const niveau of [1, 51, 151, 301, 501, 751]) {
    const { boxes, perBox, stage } = levelParams(niveau);
    const possibles = ordre.filter((g) => g.items.length >= perBox);
    for (let depart = 0; depart < possibles.length; depart += 1) {
      // Étapes 1 et 2 : ordre mélangé (ici, un pas différent à chaque départ) ; ensuite, boîtes voisines.
      const pas = stage >= 3 ? 1 : 1 + (depart % 3);
      const liste = [...new Set(possibles.map((_, i) => possibles[(depart + i * pas) % possibles.length])), ...possibles].filter((g, i, l) => l.indexOf(g) === i);
      const boites = boitesSansDouble(liste, boxes, perBox);
      assert.equal(boites.length, boxes, `${jeu} niveau ${niveau} : ${boxes} boîtes`);
      const dessins = boites.map((g) => imagesPropres(g, boites));
      for (const [i, liste2] of dessins.entries()) assert.ok(liste2.length >= perBox, `${jeu} niveau ${niveau}, boîte ${boites[i].id} : ${liste2.length} objets pour ${perBox}`);
      const tous = dessins.flat().map((c) => c.emoji);
      assert.equal(new Set(tous).size, tous.length, `${jeu} niveau ${niveau} : deux fois le même dessin`);
      plateaux += 1;
    }
  }
}
console.log(`✅ B.5 et B.6 : ${plateaux} plateaux, toutes les boîtes complètes, aucun dessin en double`);
