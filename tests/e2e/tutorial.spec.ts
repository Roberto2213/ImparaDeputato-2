import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test('il tutorial si apre la prima volta, si sfoglia e si può rivedere', async ({ page }) => {
  await page.goto('./');
  const tour = page.getByRole('dialog');
  await expect(tour).toContainText('Passo 1 di 6');
  await tour.getByRole('button', { name: 'Avanti' }).click();
  await tour.getByRole('button', { name: 'Avanti' }).click();
  await expect(tour.locator('.tour-modes dt')).toHaveCount(8);
  await tour.getByRole('button', { name: 'Indietro' }).click();
  for (let i = 0; i < 4; i++) await tour.getByRole('button', { name: 'Avanti' }).click();
  await tour.getByRole('button', { name: 'Ho capito' }).click();
  await page.reload();
  await expect(page.locator('.modes')).toBeVisible();
  await expect(tour).toHaveCount(0);
  await page.goto('./impostazioni');
  await page.getByRole('button', { name: 'Rivedi il tutorial' }).click();
  await page.keyboard.press('Escape');
  await expect(tour).toHaveCount(0);
});
