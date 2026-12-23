// ANCIEN, NE PAS LANCER (Lot AL, A23-36) : le lot L est fini et les images d'entrée sont seulement sur le PC d'Aziz.
// planches-lot-l.mjs — assemble les planches « source | avant | après » du lot L.
// Entrées lues seulement : les 26 images de C:\Users\HP\Projets\Kalimati Design (dossier en lecture
// seule) et les captures de pilotage\captures-lot-L. Sortie : pilotage\captures-lot-L\planches.
// Outil de travail : jamais servi au navigateur, hors du cache du service worker.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CAPTURES = path.resolve(ROOT, '..', '..', 'kalimati-qoder', 'pilotage', 'captures-lot-L');
const SOURCES = 'C:/Users/HP/Projets/Kalimati Design';
const OUT = path.join(CAPTURES, 'planches');
fs.mkdirSync(OUT, { recursive: true });

const PLANCHES = [
  {
    file: '01-accueil',
    title: 'Accueil — un seul chemin, trois raccourcis',
    source: ['Mobbin', 'App 1 Accueil et gros bouton.jpg'],
    avant: 'accueil-matin-clair.png',
    apres: 'accueil-matin-clair.png',
  },
  {
    file: '02-parler',
    title: 'Parler — des cartes lisibles, une voix douce',
    source: ['Dribbble', 'Dribbble App 1 Cartes images.jpg'],
    avant: 'parler-clair.png',
    apres: 'parler-clair.png',
  },
  {
    file: '03-jeu-choix',
    title: 'Jeu de choix — le rond vert dit « choisi »',
    source: ['Mobbin', 'App 2 Choix par images.jpg'],
    avant: 'jeu-choix-clair.png',
    apres: 'jeu-choix-coche-clair.png',
  },
  {
    file: '04-ma-journee',
    title: 'Ma journée — la liste qui se coche',
    source: ['Mobbin', 'App 3 Ma journee liste a cocher.jpg'],
    avant: 'ma-journee-clair.png',
    apres: 'ma-journee-deux-coches-clair.png',
  },
  {
    file: '05-emotions',
    title: 'Émotions — « Je me sens », puis « un peu / beaucoup »',
    source: ['Mobbin', 'App 4 Emotions.jpg'],
    avant: 'je-me-sens-clair.png',
    apres: 'je-me-sens-clair.png',
  },
  {
    file: '06-coin-calme',
    title: 'Coin calme — des sons doux, jamais de rouge',
    source: ['Behance', 'Behance App 3 Ecran plus calme.jpg'],
    avant: 'coin-calme-clair.png',
    apres: 'coin-calme-sons-clair.png',
  },
  {
    file: '07-progres',
    title: 'Progrès — un chiffre, une comparaison, une courbe',
    source: ['Mobbin', 'App 5 Suivi des progres.jpg'],
    avant: 'progres-clair.png',
    apres: 'progres-courbe-clair.png',
  },
  {
    file: '08-premier-lancement',
    title: 'Premier lancement — une seule action, la promesse exacte',
    source: ['Dribbble', 'Dribbble Site 1 Haut de page calme.jpg'],
    avant: 'premier-lancement-clair.png',
    apres: 'premier-lancement-clair.png',
  },
  {
    file: '09-decouvrir',
    title: 'Découvrir Kalimati — la page publique',
    source: ['Dribbble', 'Dribbble Site 2 Page en arabe.jpg'],
    avant: null,
    apres: 'decouvrir-francais.png',
  },
  {
    file: '10-carte-pause',
    title: 'Carte Pause — une grande demande, un accès au calme',
    source: ['Behance', 'Behance App 1 Grandes cartes pour demander.jpg'],
    avant: null,
    apres: 'pause-plein-ecran-clair.png',
  },
  {
    file: '11-sur-moi',
    title: 'Sur moi — une fiche que l’enfant montre',
    source: ['Behance', 'Behance Site 1 Trois blocs simples.jpg'],
    avant: null,
    apres: 'sur-moi-clair.png',
  },
  {
    file: '12-un-peu-beaucoup',
    title: 'Un peu / beaucoup — la même émotion, trois doses',
    source: ['Mobbin', 'App 4 Emotions.jpg'],
    avant: null,
    apres: 'un-peu-beaucoup-clair.png',
  },
];

const mime = (name) => (name.endsWith('.png') ? 'image/png' : 'image/jpeg');
const uri = (file) => `data:${mime(file)};base64,${fs.readFileSync(file).toString('base64')}`;

function panel(kind, file, note) {
  const image = file
    ? `<img src="${uri(file)}" alt="${kind}">`
    : `<div class="missing">Pas encore d’écran<br><span>cet écran ou cette page n’existait pas avant le lot L</span></div>`;
  return `<figure class="panel"><figcaption><strong>${kind}</strong><span>${note}</span></figcaption>${image}</figure>`;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
try {
  for (const planche of PLANCHES) {
    const sourceFile = path.join(SOURCES, planche.source[0], planche.source[1]);
    const avantFile = planche.avant ? path.join(CAPTURES, 'avant', planche.avant) : null;
    const apresFile = path.join(CAPTURES, 'apres', planche.apres);
    const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 28px 32px 36px; background: #FAF7EF; color: #23231F;
             font-family: "Segoe UI", system-ui, sans-serif; }
      h1 { margin: 0 0 4px; font-size: 26px; }
      .sub { margin: 0 0 22px; color: #55554C; font-size: 15px; }
      .row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; }
      .panel { margin: 0; background: #FFFFFF; border: 1px solid #E4DFD2; border-radius: 18px;
               padding: 14px; display: flex; flex-direction: column; gap: 12px; }
      figcaption { display: flex; flex-direction: column; gap: 2px; font-size: 15px; }
      figcaption span { color: #55554C; font-size: 13px; }
      img { width: 100%; height: 620px; object-fit: contain; object-position: top center;
            border-radius: 12px; background: transparent; }
      .missing { height: 620px; display: flex; flex-direction: column; align-items: center;
                 justify-content: center; gap: 8px; text-align: center; color: #55554C;
                 border: 1px dashed #E4DFD2; border-radius: 12px; font-size: 18px; }
      .missing span { font-size: 13px; max-width: 22ch; }
    </style></head><body>
      <h1>${planche.title}</h1>
      <p class="sub">Source (inspiration) · Avant le lot L · Après le lot L — captures 390 × 664, thème Doux clair.</p>
      <div class="row">
        ${panel('Source', sourceFile, 'image de référence')}
        ${panel('Avant', avantFile, 'v10.80')}
        ${panel('Après', apresFile, 'v10.82')}
      </div>
    </body></html>`;
    await page.setContent(html, { waitUntil: 'load' });
    const file = path.join(OUT, `${planche.file}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(`planche : ${path.basename(file)}`);
  }
} finally {
  await browser.close();
}
