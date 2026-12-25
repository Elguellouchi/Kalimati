// serviceWorkers « block » : sinon chaque essai retélécharge les 4 500 fichiers gardés hors ligne, et la machine d'essai finit par ne plus rien recevoir. L'essai sans internet les garde, lui.
// Branche de vérification seulement, jamais dans main : les mêmes essais, mais sur le site en ligne (adresse de contrôle, profil neuf).
import base from './playwright.config.js';
const { webServer, ...reste } = base;
export default { ...reste, reporter: 'list', workers: 2, timeout: 90_000, expect: { timeout: 10_000 }, retries: 0,
  use: { ...base.use, baseURL: 'https://kalimati-three.vercel.app', serviceWorkers: 'block' },
  projects: base.projects.filter((p) => ['pixel-5-chromium', 'iphone-13-safari-reel'].includes(p.name)) };
