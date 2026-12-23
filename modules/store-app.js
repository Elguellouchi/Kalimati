// modules/store-app.js — Lot AB (v10.96) : règles propres à l'application des stores (App Store, Google Play).
// Rôle : dans l'appli installée depuis un store (coque Capacitor du dossier mobile/), tout reste sur le
//        téléphone. Le Mode équipe, la synchronisation et l'Espace Pro Cloud restent sur la version web,
//        et le compteur anonyme d'installations ne part pas (le store compte déjà les installations).
//        Dans un navigateur, ce module ne change RIEN.
//        Il donne aussi l'adresse de la page « Politique de confidentialité » et ses textes en
//        français, arabe standard, darija en lettres arabes et darija en lettres latines.
// Pourquoi : un testeur Apple ou Google ne doit jamais tomber sur un serveur endormi (le serveur
//        gratuit se met en pause après une semaine sans usage), et les questionnaires de
//        confidentialité des stores restent à « aucune donnée collectée ».
// Dépendances : ./native-bridge.js (isNativeApp), ./languages.js (getDarijaScript).
// API exportée : isStoreApp, STORE_PRIVACY_URL, STORE_PRIVACY_URL_AR, privacyUrlForPage, storeAppTexts, storeLangFromHtml, storeTextsForPage.
// État partagé : aucun. Aucune requête, aucun stockage : des chaînes fixes et une lecture de window.Capacitor.
// Journal erreurs : aucun (isNativeApp attrape déjà ses erreurs).
// Tests : tools/test-lot-ab.mjs.
import { isNativeApp } from './native-bridge.js';
import { getDarijaScript } from './languages.js';

// Vrai seulement dans l'application installée depuis un store.
export const isStoreApp = () => isNativeApp();

// Page publique exigée par Apple et Google. Le lien s'ouvre dans le navigateur du téléphone,
// seulement quand l'adulte le touche : aucune requête au chargement.
export const STORE_PRIVACY_URL = 'https://www.kalimati.ma/confidentialite';
// La même page en arabe (adresse notée dans docs/stores/app-store-fiche.md), pour l'arabe et la darija (A05-51).
export const STORE_PRIVACY_URL_AR = 'https://www.kalimati.ma/ar/confidentialite';

// Aucun mot médical, aucune promesse « bientôt » (Apple refuse les fonctions annoncées pour plus tard).
const FR = {
  team: 'Dans l’application des stores, tout reste sur ce téléphone. Le Mode équipe, la synchronisation et l’Espace Pro Cloud se trouvent sur la version web de Kalimati.',
  counter: 'L’application des stores n’envoie aucun compteur : le store compte déjà les installations.',
  privacy: 'Politique de confidentialité',
  privacyNote: 'La page s’ouvre dans le navigateur.',
};

const AR = {
  team: 'في تطبيق المتجر، يبقى كل شيء على هذا الهاتف. وضع الفريق والمزامنة والفضاء المهني موجودة في نسخة الويب من كلماتي.',
  counter: 'تطبيق المتجر لا يرسل أي عدّاد: المتجر يحتسب التثبيتات بنفسه.',
  privacy: 'سياسة الخصوصية',
  privacyNote: 'تُفتح الصفحة في المتصفح.',
};

const DR_ARABIC = {
  team: 'فالتطبيق ديال المتجر، كلشي كيبقى فهاد التيليفون. وضع الفريق، المزامنة والفضاء المهني كاينين فالنسخة ديال الويب ديال كلماتي.',
  counter: 'التطبيق ديال المتجر ما كيصيفط حتى عداد: المتجر كيحسب التثبيتات بوحدو.',
  privacy: 'سياسة الخصوصية',
  privacyNote: 'الصفحة كتحل فالمتصفح.',
};

const DR_LATIN = {
  // Lot AL (A05-50) : la phrase darija ci-dessus, recopiée en lettres latines. Seuls les noms de menus restent en
  // français, entre guillemets : c'est ainsi qu'ils sont écrits à l'écran dans cette écriture.
  team: 'F tatbi9 dial lmatjar, kolchi kayb9a f had tilifoun. « Mode équipe », « Synchronisation » w « Espace Pro Cloud » kaynin f noskha dial lweb dial Kalimati.',
  counter: 'Tatbi9 dial lmatjar ma kaysifet 7ta 3eddad : lmatjar kay7seb tatbitat b wa7do.',
  privacy: 'Siyasat l khoussoussiya',
  privacyNote: 'Sef7a kat7el f lmotasaffi7.',
};

// Français pour « fr » et toute langue non gérée ; arabe pour « ar » ; darija selon l'écriture.
export function storeAppTexts(lang, darijaScript = getDarijaScript()) {
  if (lang === 'ar') return AR;
  if (lang === 'dr') return darijaScript === 'latin' ? DR_LATIN : DR_ARABIC;
  return FR;
}

// Retrouve la langue affichée depuis l'attribut lang de la page (posé par languages.js) :
// « ar-MA » = darija en lettres arabes, « ar-Latn » = darija latine, « ar… » = arabe standard.
export function storeLangFromHtml(htmlLang) {
  const value = String(htmlLang || '').trim();
  if (value === 'ar-MA') return { lang: 'dr', script: 'arabe' };
  if (value === 'ar-Latn') return { lang: 'dr', script: 'latin' };
  if (/^ar\b/i.test(value)) return { lang: 'ar', script: getDarijaScript() };
  return { lang: 'fr', script: getDarijaScript() };
}

// Page de confidentialité dans la langue affichée : arabe pour l'arabe et la darija, français sinon.
export function privacyUrlForPage(doc = globalThis.document) {
  return storeLangFromHtml(doc?.documentElement?.lang).lang === 'fr' ? STORE_PRIVACY_URL : STORE_PRIVACY_URL_AR;
}

// Textes dans la langue affichée par la page, pour les écrans qui ne reçoivent pas la langue.
export function storeTextsForPage(doc = globalThis.document) {
  const { lang, script } = storeLangFromHtml(doc?.documentElement?.lang);
  return storeAppTexts(lang, script);
}
