import { active, expect, test } from './helpers.ts';

test('dopo la prima visita funziona senza rete, foto comprese', async ({ page, context }) => {
  await page.goto('./deputati');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.goto('./impostazioni');
  await page.getByRole('button', { name: 'Scarica tutte le foto' }).click();
  await expect(page.getByRole('button', { name: 'Tutte le foto sono salvate' })).toBeVisible({ timeout: 20_000 });
  await context.unroute('https://documenti.camera.it/**');
  await context.setOffline(true);
  for (const path of ['', 'emiciclo', 'novita', `deputati?scheda=${active[5]!.id}`]) {
    await page.goto(`./${path}`);
    await expect(page.locator('h1')).toBeVisible();
  }
  const photo = page.getByRole('dialog').locator('img').first();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test('i dati nuovi arrivano senza reinstallare nulla', async ({ page, context }) => {
  await page.goto('./deputati');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // Il service worker mostra la copia salvata, poi avvisa la pagina che ce n'è una diversa.
  await context.route('**/dati/deputati.json', async (route) => {
    const data = await (await route.fetch()).json();
    data.deputies[0].surname = 'Zzprova';
    data.updatedAt = '2030-01-01T00:00:00.000Z';
    await route.fulfill({ json: data });
  });
  await page.goto('./deputati?cerca=zzprova');
  await expect(page.locator('.people li')).toHaveCount(1);
});
