import { expect, test } from '@playwright/test';

const OLD = 'https://roberto2213.github.io';
const NEW = 'https://imparadeputati.it';
const cards = JSON.stringify({ cards: { 307394: { volto: { box: 2, due: '2030-01-01', seen: 4, missed: 1 } } } });

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' });

/** I due indirizzi veri, serviti dalla copia locale del sito. */
test.beforeEach(async ({ context }) => {
  await context.route(`${OLD}/prova/**`, async (route) => {
    const { pathname, search } = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `http://localhost:4173${pathname}${search}` }) });
  });
});

test('dal vecchio indirizzo si passa al nuovo con i progressi', async ({ page, context }) => {
  await context.route(`${NEW}/**`, async (route) => {
    const { pathname, search } = new URL(route.request().url());
    const local = pathname.startsWith('/prova/') ? pathname : `/prova${pathname}`;
    await route.fulfill({ response: await route.fetch({ url: `http://localhost:4173${local}${search}` }), headers: { 'access-control-allow-origin': '*', 'content-type': pathname.endsWith('.json') ? 'application/json' : pathname.endsWith('.js') ? 'text/javascript' : pathname.endsWith('.css') ? 'text/css' : 'text/html' } });
  });
  await page.addInitScript(([origin, value]) => {
    if (location.origin === origin) { localStorage.setItem('progressi', value!); localStorage.setItem('tutorial', 'visto'); }
  }, [OLD, cards]);
  await page.goto(`${OLD}/prova/progressi`);
  await page.waitForURL(`${NEW}/progressi`);
  // La pagina riparte una volta per usare i dati arrivati.
  await expect(async () => expect(await page.evaluate(() => localStorage.getItem('progressi') + location.hash)).toMatch(/307394.*\}$/)).toPass();
  await expect(page.locator('h1')).toBeVisible();
});

test('finché il nuovo indirizzo non risponde si resta sul vecchio', async ({ page, context }) => {
  await context.route(`${NEW}/**`, (route) => route.fulfill({ contentType: 'text/html', body: 'Dominio registrato', headers: { 'access-control-allow-origin': '*' } }));
  const probe = page.waitForResponse(`${NEW}/dati/deputati.json`);
  await page.goto(`${OLD}/prova/impostazioni`);
  await probe;
  await expect(page.locator('h1')).toHaveText('Impostazioni');
  await page.waitForTimeout(300);
  expect(page.url()).toBe(`${OLD}/prova/impostazioni`);
});

test('un collegamento non sostituisce i progressi che ci sono già', async ({ page }) => {
  await page.goto('./privacy');
  await page.evaluate((value) => localStorage.setItem('progressi', value), cards);
  const other = await page.evaluate(async () => {
    const bytes = new Uint8Array(await new Response(new Blob([JSON.stringify({ progressi: '{"cards":{}}' })]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  });
  await page.goto(`./progressi#passaggio=${other}`);
  await expect(page.locator('h1')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('progressi'))).toContain('307394');
});
