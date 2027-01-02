import { test, expect } from '@playwright/test';
import { isolatedE2ETarget } from './helpers/staging-target';

const target = isolatedE2ETarget(process.env);
const db = 'http://127.0.0.1:54321';
test.beforeEach(() => {
  if (!target.local || target.baseURL !== 'http://127.0.0.1:3101' ||
      process.env.E2E_STAGING_SUPABASE_URL !== db ||
      process.env.UNIMALIA_DEPLOYMENT_MODE !== 'staging') {
    throw new Error('Public cycle requires isolated GEM');
  }
});
test.use({serviceWorkers:'block', trace:'off', screenshot:'off', video:'off'});
test.describe.configure({retries:0});

// Deliberately excludes tokens, private routes, billing callbacks and mutations.
// Expected redirect for /ritrovati is checked rather than silently accepted.
const pages: [string, string][] = [
  ['/', '/'], ['/chi-siamo','/chi-siamo'], ['/scopri-unimalia','/scopri-unimalia'],
  ['/smarrimenti','/smarrimenti'], ['/smarrimenti/nuovo','/smarrimenti/nuovo'],
  ['/trovati','/trovati'], ['/trovati/nuovo','/trovati/nuovo'],
  ['/ritrovati','/lieti-fine'], ['/lieti-fine','/lieti-fine'],
  ['/adotta','/adotta'], ['/servizi','/servizi'], ['/identita','/identita'],
  ['/professionisti','/professionisti'], ['/professionisti/veterinario/firenze','/professionisti/veterinario/firenze'],
  ['/rete/veterinari','/rete/veterinari'], ['/rete/professionisti','/rete/professionisti'],
  ['/login','/login'], ['/professionisti/login','/professionisti/login'],
  ['/prezzi','/prezzi'], ['/medaglietta','/medaglietta'],
  ['/privacy','/privacy'], ['/cookie','/cookie'], ['/termini','/termini'],
  ['/identita-animale/microchip-vs-identita-digitale','/identita-animale/microchip-vs-identita-digitale'],
  ['/identita-animale/cos-e-identita-animale-digitale','/identita-animale/cos-e-identita-animale-digitale'],
  ['/identita-animale/come-registrare-un-animale','/identita-animale/come-registrare-un-animale'],
  ['/smarriti/animale-smarrito-cosa-fare','/smarriti/animale-smarrito-cosa-fare'],
];
for (const viewport of [{width:1280,height:800},{width:390,height:844}]) {
  for (const [url,final] of pages) {
    test(`public ${viewport.width} ${url}`, async ({page}) => {
      await page.setViewportSize(viewport);
      await page.context().route('**/*', async route => {
        const u = new URL(route.request().url());
        if (!([target.baseURL,db].includes(u.origin)) ||
            !['GET','HEAD','OPTIONS'].includes(route.request().method())) return route.abort();
        return route.continue();
      });
      const errors: string[] = [];
      page.on('pageerror', () => errors.push('uncaught page error'));
      const response = await page.goto(url,{waitUntil:'domcontentloaded'});
      expect(response?.status()).toBe(200);
      expect(new URL(page.url()).origin).toBe(target.baseURL);
      expect(new URL(page.url()).pathname).toBe(final);
      expect(response?.headers()['x-robots-tag']).toMatch(/\bnoindex\b/i);
      await expect(page.locator('body')).toBeVisible();
      await expect(page).toHaveTitle(/UNIMALIA/i);
      await expect(page.locator('body')).not.toContainText(/Application error: a (client|server)-side exception/i);
      // Wait until fonts/layout settle, then catch unexpected horizontal overflow.
      const overflow = await page.evaluate(async () => {
        await document.fonts.ready;
        return document.documentElement.scrollWidth - window.innerWidth;
      });
      expect(overflow).toBeLessThanOrEqual(2);
      expect(errors).toEqual([]);
    });
  }
}
