import type { BrowserContext } from '@playwright/test';
import { active, data, expect, test } from './helpers.ts';

/** Pochi deputati: scaricare 399 foto finte misurerebbe solo la lentezza del simulatore. */
const smallArchive = (context: BrowserContext) =>
  context.route('**/dati/deputati.json', (route) => route.fulfill({ json: { ...data, deputies: active.slice(0, 24) } }));

test('dopo la prima visita funziona senza rete, foto comprese', async ({ page, context }) => {
  await smallArchive(context);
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
  const data = await page.evaluate(async () => (await fetch('dati/deputati.json')).json());
  data.deputies[0].surname = 'Zzprova';
  data.updatedAt = '2030-01-01T00:00:00.000Z';
  await context.route('**/dati/deputati.json', (route) => route.fulfill({ json: data }));
  await page.goto('./deputati?cerca=zzprova');
  await expect(page.locator('.people li:visible')).toHaveCount(1);
});

test('una risposta sbagliata del server non resta salvata al posto della foto', async ({ page, context }) => {
  const d = active[5]!;
  await smallArchive(context);
  await page.goto('./impostazioni');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  for (const url of [`https://documenti.camera.it/**/d${d.id}.jpg`, `**/foto/*/${d.id}.webp`]) {
    await context.route(url, (route) => route.fulfill({ status: 403, body: 'no' }), { times: 1 });
  }
  await page.getByRole('button', { name: 'Scarica tutte le foto' }).click();
  await expect(page.getByText('1 foto non si sono scaricate')).toBeVisible({ timeout: 20_000 });
  await page.goto(`./deputati?scheda=${d.id}`);
  const photo = page.getByRole('dialog').locator('img').first();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test('se manca la copia della foto si usa quella della Camera', async ({ page, context }) => {
  const d = active[5]!;
  await context.route(`**/foto/*/${d.id}.webp`, (route) => route.fulfill({ status: 404, body: 'no' }));
  await page.goto(`./deputati?scheda=${d.id}`);
  const photo = page.getByRole('dialog').locator('img').first();
  await expect(photo).toHaveAttribute('src', new RegExp(`documenti.camera.it.*/d${d.id}.jpg`));
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test('le foto arrivano dal sito, senza chiedere nulla alla Camera', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('camera.it')) asked.push(r.url()); });
  await page.goto('./deputati');
  await expect.poll(() => page.locator('.people img').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(250);
  expect(asked).toEqual([]);
});
