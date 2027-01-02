import { test, expect, type Page } from '@playwright/test';
import { isolatedE2ETarget } from './helpers/staging-target';

// Run against the isolated GEM staging fixture only.
// This does not provision users, change grants, save clinical events, or send reminders.
const target = isolatedE2ETarget(process.env);
const dbOrigin = 'http://127.0.0.1:54321';
function assertLocalScannerTarget() {
  if (!target.local || target.baseURL !== 'http://127.0.0.1:3101' ||
      process.env.E2E_STAGING_SUPABASE_URL !== dbOrigin ||
      process.env.UNIMALIA_DEPLOYMENT_MODE !== 'staging') {
    throw new Error('Scanner suite blocked: use isolated GEM staging on port 3101.');
  }
  for (const key of Object.keys(process.env)) {
    if (/^(RESEND_|STRIPE_|CLOUDFLARE_R2_|AWS_|IMAGING_AWS_|SENTRY_DSN|SENTRY_AUTH_TOKEN|NEXT_PUBLIC_SENTRY_DSN)/.test(key) &&
        process.env[key]?.trim()) throw new Error('External integration configured: ' + key);
  }
}
const allowed = new Set([target.baseURL, dbOrigin]);
const email = process.env.E2E_PROFESSIONAL_EMAIL ?? '';
const password = process.env.E2E_PROFESSIONAL_PASSWORD ?? '';
const chip = process.env.E2E_SCANNER_MICROCHIP ?? '';
const animalId = process.env.E2E_SCANNER_ANIMAL_ID ?? '';
const synthetic = /@(?:example\.(?:com|org|net)|[^@]+\.(?:test|invalid)|localhost)$/i;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const fixtureOK = synthetic.test(email) && !!password && /^(?:\d{10}|\d{15})$/.test(chip) && uuid.test(animalId);

test.use({ serviceWorkers: 'block', trace: 'off', screenshot: 'off', video: 'off' });
test.describe.configure({ retries: 0 });

async function login(page: Page) {
  assertLocalScannerTarget();
  if (!fixtureOK) throw new Error('BLOCKED: synthetic vet and authorised animal fixture required.');
  await page.context().route('**/*', async route => {
    const u = new URL(route.request().url());
    if (!allowed.has(u.origin)) return route.abort('blockedbyclient');
    // In particular, do not send a real email, request a grant, or save an event.
    const safeWrite = u.origin === dbOrigin && /^(?:\/auth\/v1\/token|\/auth\/v1\/logout)$/.test(u.pathname) ||
      u.origin === target.baseURL && u.pathname === '/api/professionisti/scan-log';
    if (!['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) && !safeWrite) return route.abort('blockedbyclient');
    return route.continue();
  });
  const robots = await page.request.get('/robots.txt', { maxRedirects: 0 });
  expect(robots.status()).toBe(200);
  expect(robots.headers()['x-robots-tag']).toMatch(/\bnoindex\b/i);
  expect(await robots.text()).toMatch(/^Disallow:\s*\/\s*$/im);
  await page.goto('/professionisti/login?next=%2Fprofessionisti%2Fscansiona');
  try {
    await page.locator('input[type=email]').fill(email);
    await page.locator('input[type=password]').fill(password);
  } catch { throw new Error('Login fields unavailable'); }
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(u => u.origin === target.baseURL && u.pathname === '/professionisti/scansiona');
  await expect(page.getByRole('heading', { name: 'Apri rapidamente una scheda animale' })).toBeVisible();
}

for (const mode of ['manuale', 'USB simulato'] as const) {
  test(`Scanner ${mode}: ricerca, identita, clinica e controllo promemoria`, async ({ page }) => {
    await test.step('Login veterinario approvato e apertura scanner', () => login(page));
    await test.step('Inserimento codice e richiesta reale di ricerca', async () => {
      await page.getByRole('button', { name: 'Inserisci codice / usa lettore' }).click();
      const field = mode === 'manuale' ? page.getByPlaceholder('Es. UNIMALIA:XXXX, 380260101234567, link QR...') :
        page.getByPlaceholder(/Collega il lettore USB/);
      await expect(field).toBeVisible();
      // Actual keyboard events, not direct DOM assignment or API mocking.
      await field.click();
      await field.pressSequentially(chip, { delay: 15 });
      await expect(field).toHaveValue(chip);
      const lookup = page.waitForResponse(r => {
        const u = new URL(r.url());
        return u.origin === target.baseURL && u.pathname === '/api/professionisti/animals/find' && u.searchParams.get('q') === chip;
      });
      await field.press('Enter');
      const response = await lookup;
      expect(response.status()).toBe(200);
      const result = await response.json();
      expect(result.found).toBe(true);
      expect(result.animal?.id).toBe(animalId);
    });
    await test.step('Apertura della scheda e accesso clinico con grant', async () => {
      await page.waitForURL(u => u.origin === target.baseURL && u.pathname === `/professionisti/animali/${animalId}`);
      await page.getByRole('link', { name: 'Cartella clinica', exact: true }).click();
      await page.waitForURL(u => u.origin === target.baseURL && u.pathname === `/professionisti/animali/${animalId}/clinica`);
      await expect(page.getByText('Cartella clinica professionale', { exact: true })).toBeVisible();
    });
    await test.step('Promemoria: controllo UI, non persistenza o invio', async () => {
      const checkbox = page.getByRole('checkbox', { name: 'Imposta promemoria per l’owner' });
      await expect(checkbox).toBeEnabled();
      await checkbox.check();
      const date = page.getByLabel('Data promemoria');
      await expect(date).toBeVisible();
      await expect(date).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
      await checkbox.uncheck();
      await expect(date).toHaveCount(0);
    });
  });
}
