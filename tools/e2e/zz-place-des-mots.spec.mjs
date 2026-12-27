// Mesure seulement (branche de contrôle, jamais à fusionner) : la place laissée aux mots dans Parler, écran par écran.
import { appendFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
const { CODE = 'avant', QUOI = 'langues-a', SORTIE = '/tmp' } = process.env;
// [nom, largeur, hauteur, marges de l'iPhone : haut, droite, bas, gauche]
const ECRANS = [
  ['petit iPhone SE1', 320, 568], ['petit Android', 360, 640], ['iPhone SE', 375, 667], ['iPhone, barres de Safari', 390, 664],
  ['Pixel, Chrome', 412, 760], ['iPhone 13', 390, 844, [47, 0, 34, 0]], ['iPhone d’Aziz', 402, 874, [62, 0, 34, 0]], ['iPhone Pro Max', 440, 956, [62, 0, 34, 0]], ['Pixel, plein écran', 412, 915, [24, 0, 24, 0]],
  ['iPad mini', 744, 1133, [24, 0, 20, 0]], ['iPad', 820, 1180, [24, 0, 20, 0]], ['iPad couché', 1180, 820, [24, 0, 20, 0]],
  ['iPhone d’Aziz couché', 874, 402, [0, 62, 21, 62]], ['iPhone SE couché', 667, 375], ['ordinateur', 1280, 800],
];
const LANGUES = [
  ['français', 'fr'], ['darija arabe', 'dr', { darijaScript: 'arabe' }], ['darija latin', 'dr', { darijaScript: 'latin' }], ['arabe', 'ar'],
  ['shi', 'shi', { amazighScript: 'both' }], ['tzm', 'tzm', { amazighScript: 'both' }], ['rif', 'rif', { amazighScript: 'both' }], ['zgh', 'zgh', { amazighScript: 'both' }], ['zgh latin', 'zgh', { amazighScript: 'latin' }],
  ['zgh tifinagh', 'zgh', { amazighScript: 'tifinagh' }], ['anglais', 'en'], ['espagnol', 'es'], ['allemand', 'de'], ['italien', 'it'], ['portugais', 'pt'], ['néerlandais', 'nl'], ['turc', 'tr'], ['chinois', 'zh'],
].map(([nom, lang, r = {}]) => ({ nom, base: { lang, ...r } }));
const REGLAGES = [
  ...['simple', 'scolaire', 'contraste', 'doux'].flatMap((theme) => [{ nom: `thème ${theme}`, theme }, { nom: `thème ${theme}, sombre`, theme, sombre: true }]),
  { nom: 'texte plus grand', stock: { 'kalimati-large-text': '1' } }, { nom: 'majuscules', classe: 'uppercase' },
  ...[2, 3, 5].map((n) => ({ nom: `${n} colonnes`, base: { cols: n } })), { nom: 'mode Simple', base: { talkMode: 'simple' } }, { nom: 'mode Aide', base: { talkMode: 'aide' } },
  { nom: 'sans Internet', coupe: true }, { nom: 'rappel toilettes', base: { toiletReminder: { interval: 60, next: 1 } } }, { nom: 'sans Internet, darija', coupe: true, base: { lang: 'dr' } }, { nom: 'arabe, thème contraste', theme: 'contraste', base: { lang: 'ar' } }, { nom: 'darija, texte plus grand', stock: { 'kalimati-large-text': '1' }, base: { lang: 'dr', darijaScript: 'arabe' } },
];
const CHOIX = { 'langues-a': LANGUES.slice(0, 9), 'langues-b': LANGUES.slice(9), reglages: REGLAGES }[QUOI];

export function mesurer() {
  const rect = (el) => { if (!el) return null; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0 ? r : null; };
  const q = (s) => document.querySelector(s);
  const vue = q('#view').getBoundingClientRect(); const zone = q('.board-scroll'); const grille = q('main .grid');
  let haut = Math.max(0, vue.top); let bas = Math.min(innerHeight, vue.bottom);
  if (getComputedStyle(zone).overflowY !== 'visible') { const z = zone.getBoundingClientRect(); haut = Math.max(haut, z.top); bas = Math.min(bas, z.bottom); }
  for (const s of ['.oups-ligne', '.talk-rail']) { const r = rect(q(s)); if (r && getComputedStyle(q(s)).position === 'sticky' && r.top < bas && r.bottom <= bas + 9) bas = r.top; }
  const cats = rect(q('.talk-cats')); if (cats && getComputedStyle(q('.talk-cats')).position === 'sticky' && cats.top <= haut + 1) haut = Math.max(haut, cats.bottom);
  const rangees = new Map();
  for (const el of grille.querySelectorAll('button.card[data-card-id]')) { const r = rect(el); if (!r) continue; const k = getComputedStyle(el).gridRowStart; const v = rangees.get(k) || { t: 1e9, b: -1e9 }; rangees.set(k, { t: Math.min(v.t, r.top), b: Math.max(v.b, r.bottom) }); }
  const liste = [...rangees.values()];
  const part = (r) => Math.max(0, Math.min(r.b, bas) - Math.max(r.t, haut)) / (r.b - r.t);
  const parts = {};
  for (const [nom, s] of Object.entries({ barre: '.top .phrase', outils: '.util-rail', pilule: '#net-pill', coach: '#morph-slot', rappel: '#reminder', internet: '#offline-banner', titre: '.talk-title', sousTitre: '.talk-sub', tete: '.talk-head', cadre: '.talk-phrase', departs: '.talk-start', ami: '.talk > .friend-banner', onglets: '.talk-cats', titreDossier: '.talk-board-head', oups: '.oups-ligne', barreRapide: '.talk-rail', menu: '#spaces' })) { const r = rect(q(s)); if (r) parts[nom] = [Math.round(r.top), Math.round(r.height)]; }
  const coach = q('.coach-sentence'); const rc = rect(coach); const rangee = coach?.closest('.talk-cats')?.getBoundingClientRect();
  const sansVoyelles = (t) => t.replace(/[\u0640\u064B-\u065F\u0670]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const phrase = sansVoyelles([...document.querySelectorAll('#strip-cards .label')].map((n) => n.textContent.trim()).join(' '));
  const visible = (el) => { const r = rect(el); if (!r) return false; const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1); const y = r.top + r.height / 2; if (y < 0 || y > innerHeight) return false; const t = document.elementFromPoint(x, y); return Boolean(t && (el.contains(t) || t.contains(el))); };
  const ailleurs = phrase ? [...document.querySelectorAll('body *')].filter((el) => !el.closest('#strip, .grid, .talk-rail, script, style') && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && sansVoyelles(el.textContent).includes(phrase) && visible(el)).map((el) => el.className || el.tagName) : [];
  const touchables = [...grille.querySelectorAll('button.card[data-card-id]')].filter((el) => el.style.visibility !== 'hidden' && visible(el)).length;
  const premier = rect(grille.querySelector('button.card[data-card-id="c-base-je-veux"]'));
  return { ailleurs, touchables, rangees: Math.round(liste.reduce((n, r) => n + part(r), 0) * 100) / 100, entieres: liste.filter((r) => part(r) > 0.985).length, zone: Math.round(bas - Math.max(haut, Math.min(...liste.map((r) => r.t)))), haut: Math.round(haut), bas: Math.round(bas), carte: Math.round(liste[0].b - liste[0].t),
    y: premier && Math.round(premier.top - (premier.top % 0 || 0)), defile: Math.round(q('#view').scrollTop), cadre: rect(q('.talk-phrase')) ? 1 : 0, coach: rc ? (rangee ? (rc.left < rangee.right - 8 && rc.right > rangee.left + 8 ? 'dans les onglets' : 'hors écran') : 'sous la barre') : '', coachTexte: coach?.textContent || '', bande: [...document.querySelectorAll('#strip-cards .label')].map((n) => n.textContent).join(' '), parts };
}

for (const [ecran, w, h, marges] of ECRANS) test(`${ecran} ${w}x${h}`, async ({ page }, info) => {
  test.setTimeout(400_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: w, height: h });
  if (marges) await page.addInitScript((m) => { document.addEventListener('DOMContentLoaded', () => ['top', 'right', 'bottom', 'left'].forEach((cote, i) => document.documentElement.style.setProperty(`--safe-area-inset-${cote}`, `${m[i]}px`))); }, marges);
  await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 25_000 });
  for (const v of CHOIX) {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: v.sombre ? 'dark' : 'light' });
    await page.evaluate(async (reglage) => {
      const db = await import(new URL('db.js', location.href).href);
      const base = { lang: 'fr', cols: 4, talkMode: 'coach', darijaScript: 'arabe', amazighScript: 'both', toiletReminder: { interval: 0, next: 0 }, ...reglage.base };
      for (const [k, x] of Object.entries(base)) await db.setSetting(k, x);
      const S = window.KalimatiStorage; S.setItem('kalimati-theme-migrated', 'i1'); S.setItem('kalimati-theme', reglage.theme || 'doux'); S.setItem('kalimati-large-text', reglage.stock?.['kalimati-large-text'] || '0');
    }, v);
    await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 25_000 });
    await page.locator('.home-grid .tile-talk').dispatchEvent('click');
    const jeVeux = page.locator('main .grid button.card[data-card-id="c-base-je-veux"]');
    await expect(jeVeux).toBeAttached();
    await page.evaluate(async (r) => {
      if (r.classe) document.body.classList.add(r.classe);
      if (r.coupe) { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); window.dispatchEvent(new Event('offline')); }
      await document.fonts.ready;
    }, v);
    await page.waitForTimeout(250);
    const etats = { vide: await page.evaluate(mesurer) };
    await jeVeux.dispatchEvent('click'); await expect(page.locator('#strip-cards button.card')).toHaveCount(1); await page.waitForTimeout(250);
    etats.un = await page.evaluate(mesurer);
    if (['français', 'arabe', 'darija arabe', 'thème doux', 'thème doux, sombre', 'anglais', 'zgh', 'thème contraste', 'thème scolaire', 'rappel toilettes', 'sans Internet', '2 colonnes', 'texte plus grand'].includes(v.nom)) await page.screenshot({ path: `${SORTIE}/${CODE}-${info.project.name.slice(0, 6)}-${w}x${h}-${v.nom.replace(/[^\p{L}\d]+/gu, '-')}.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
    const autres = await page.$$eval('main .grid button.card[data-card-id]', (els) => els.filter((e) => e.style.visibility !== 'hidden').slice(4, 11).map((e) => e.dataset.cardId));
    for (const id of autres) { await page.locator(`main .grid button.card[data-card-id="${id}"]`).first().dispatchEvent('click'); await page.waitForTimeout(60); }
    await page.waitForTimeout(300);
    etats.long = await page.evaluate(mesurer);
    appendFileSync(`${SORTIE}/${CODE}-${info.project.name.slice(0, 6)}-${QUOI}-${w}x${h}.jsonl`, `${JSON.stringify({ code: CODE, type: info.project.name, ecran, w, h, quoi: v.nom, ...etats })}\n`);
  }
});
