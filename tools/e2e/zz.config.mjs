// Contrôle (jamais à fusionner) : les essais partent vers zz-adresse.mjs, sans petit serveur local.
import base from '../../playwright.config.js'; import { BASE } from './zz-adresse.mjs';
const { webServer, ...reste } = base; void webServer;
export default { ...reste, testDir: '.', outputDir: '../../test-results', reporter: 'list', timeout: 240_000, expect: { timeout: 30_000 }, use: { ...base.use, baseURL: BASE } };
