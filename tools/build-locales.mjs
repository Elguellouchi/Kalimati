#!/usr/bin/env node
/**
 * v10.21 — Lot 1 (souveraineté multilingue) : une langue = un fichier locales/<lang>.json.
 *
 * Le fichier JSON est la source de vérité (relisable par un orthophoniste natif). Ce script
 * fabrique, à partir de ces fichiers, le paquet modules/locales-data.js chargé par l'appli :
 * 100 % hors-ligne, aucun fetch, aucun JSON à analyser au démarrage.
 *
 * Usage :
 *   node tools/build-locales.mjs             # JSON -> modules/locales-data.js (à relancer après édition)
 * (L'ancienne option « --migrate », faite une fois en v10.21, est retirée au Lot AL : sa table source n'existe plus.)
 *
 * Le lexique est identifié par cardId technique (« c-base-je-veux »), jamais par le texte français :
 * renommer un mot sur le téléphone ne casse plus sa traduction. Les mots français et darija restent
 * sur la carte (le parent les modifie) : leur lexique local est donc vide.
 * L'amazigh garde son lexique relu à la main dans modules/amazigh-lexicon.js (tifinagh + latin).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCALES_DIR = path.join(ROOT, 'locales');
const BUNDLE = path.join(ROOT, 'modules', 'locales-data.js');

// ---------- Fabrication du paquet hors-ligne ----------
// v10.40+ (Lot 3) : les notes de relecture (« grammar », « disambiguation ») restent dans les fichiers
// JSON pour l'orthophoniste ; l'appli n'emporte que ce qui sert à afficher et à dire le mot.
function runtimeLexicon(lexicon) {
  const out = {};
  for (const [id, value] of Object.entries(lexicon)) {
    if (typeof value === 'string') { out[id] = value; continue; }
    const { grammar, disambiguation, ...keep } = value;
    const keys = Object.keys(keep);
    out[id] = keys.length === 1 && keys[0] === 'label' ? keep.label : keep;
  }
  return out;
}

function buildBundle() {
  const files = fs.readdirSync(LOCALES_DIR).filter((f) => f.endsWith('.json')).sort();
  if (!files.length) throw new Error('aucun fichier locales/*.json');
  const locales = {};
  const meta = {};
  for (const file of files) {
    const locale = JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, file), 'utf8'));
    locales[locale.code] = {
      ui: locale.ui || {},
      categories: locale.categories || [],
      // Lot AL (A18-24) : les douze dossiers du lexique, par identifiant. Une langue sans relecteur (amazigh) garde le nom français.
      ...(locale.categoriesById ? { categoriesById: locale.categoriesById } : {}),
      lexicon: runtimeLexicon(locale.lexicon || {}),
      ...(locale.lexiconSource ? { lexiconSource: locale.lexiconSource } : {}),
      // v10.24 : la darija s'affiche en lettres arabes ; les lettres latines restent disponibles si le
      // parent les préfère (Réglages parent → Écriture darija). Ces deux tables ne concernent qu'elle.
      ...(locale.uiLatin ? { uiLatin: locale.uiLatin } : {}),
      ...(locale.categoriesLatin ? { categoriesLatin: locale.categoriesLatin } : {}),
    };
    meta[locale.code] = {
      code: locale.code, name: locale.name, short: locale.short, tts: locale.tts,
      rtl: Boolean(locale.rtl), ...(locale.amazigh ? { amazigh: true } : {}),
    };
  }
  const out = `// v10.21 — Généré par tools/build-locales.mjs. Ne pas modifier à la main.
// Source de vérité : locales/<lang>.json (une langue = un fichier). Chargé hors-ligne, sans fetch.
export const LOCALE_META = ${JSON.stringify(meta, null, 2)};

export const LOCALES = ${JSON.stringify(locales, null, 2)};
`;
  fs.writeFileSync(BUNDLE, out, 'utf8');
  console.log(`✅ modules/locales-data.js (${Object.keys(locales).length} langues, ${(out.length / 1024).toFixed(0)} Ko)`);
}

try {
  if (process.argv.length > 2) throw new Error(`option inconnue : ${process.argv.slice(2).join(' ')}`);
  buildBundle();
} catch (err) {
  console.error('❌', err.message || err);
  process.exit(1);
}
