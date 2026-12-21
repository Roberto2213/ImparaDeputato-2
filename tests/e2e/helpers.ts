import { readFileSync } from 'node:fs';
import { expect, test as base } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Dataset, Deputy, Fixes } from '../../src/core/types.ts';

const read = <T>(file: string) => JSON.parse(readFileSync(`public/dati/${file}`, 'utf8')) as T;
export const data = read<Dataset>('deputati.json');
export const active = data.deputies.filter((d) => d.active);
export const fixes = read<Fixes>('correzioni.json');
export const byName = new Map(active.map((d) => [`${d.surname} ${d.name}`, d]));
export const nameOf = (d: Deputy) => `${d.surname} ${d.name}`;
export { expect };

/** Ogni pagina riceve foto finte e fallisce se il sito scrive errori nella console. */
export const test = base.extend<{ errors: string[] }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('net::ERR') && !m.text().includes('status of 4')) errors.push(m.text()); });
    await page.context().route('https://documenti.camera.it/**', (route) => route.fulfill({
      contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="3" height="4"><rect width="3" height="4" fill="#789"/></svg>',
    }));
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
});

export const chooseMode = (page: Page, name: string) => page.locator('.modes label', { hasText: name }).click();

export async function begin(page: Page, mode: string, rounds = 10): Promise<void> {
  await page.goto('./');
  await chooseMode(page, mode);
  const who = page.locator('.who');
  if (!(await who.getAttribute('open').then((o) => o !== null))) await who.locator('summary').click();
  await page.getByLabel('Domande (da 1 a 100)').fill(String(rounds));
  await page.getByLabel('Domande (da 1 a 100)').blur();
  await page.getByRole('button', { name: /^Inizia/ }).click();
  await expect(page.locator('.round')).toBeVisible();
}

/** Deputato della domanda in corso, riconosciuto dall'indirizzo della foto. */
export async function deputyInPhoto(page: Page): Promise<Deputy> {
  const src = await page.locator('.round-photo img').getAttribute('src');
  return active.find((d) => src!.includes(`/d${d.id}.`))!;
}
