// build-decouvrir-image.mjs — fabrique la capture d'écran de la page « Découvrir » (L7.1).
// Entrée : une capture « après » à 780 × 1328. Sortie : decouvrir/img/application.webp, 390 × 664.
// Lot AL (A23-36) : outil rare (une seule image, déjà livrée). Il ne la remplace qu'avec --remplacer.
// Usage : node tools/build-decouvrir-image.mjs <capture.png> --remplacer
// Outil de travail seulement : il n'est jamais servi au navigateur et n'entre pas dans le cache.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SOURCE = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || 'accueil-matin-clair.png');
const TARGET = path.join(ROOT, 'decouvrir', 'img', 'application.webp');

if (!fs.existsSync(SOURCE)) throw new Error(`capture introuvable : ${SOURCE}`);
if (fs.existsSync(TARGET) && !process.argv.includes('--remplacer')) throw new Error(`${path.relative(ROOT, TARGET)} existe déjà : rien n'est changé (ajoute --remplacer pour la refaire)`);
fs.mkdirSync(path.dirname(TARGET), { recursive: true });

const data = `data:image/png;base64,${fs.readFileSync(SOURCE).toString('base64')}`;
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const webp = await page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 390;
    canvas.height = 664;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, 390, 664);
    return canvas.toDataURL('image/webp', 0.82);
  }, data);
  const bytes = Buffer.from(webp.split(',')[1], 'base64');
  fs.writeFileSync(TARGET, bytes);
  console.log(`capture Découvrir : ${path.relative(ROOT, TARGET)} (${Math.round(bytes.length / 1024)} Ko)`);
} finally {
  await browser.close();
}
