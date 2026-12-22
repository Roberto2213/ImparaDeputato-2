import { expect, test } from '@playwright/test';

/** Niente scorrimento laterale, anche con schermo stretto e caratteri ingranditi come si usa su Android. */
for (const [width, font] of [[320, 16], [360, 20.8], [320, 20.8]] as const) {
  test(`largo ${width} con caratteri a ${font}px non scorre di lato`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    for (const path of ['', 'deputati', 'emiciclo', 'progressi', 'novita', 'impostazioni']) {
      await page.goto(`./${path}`);
      await expect(page.locator('h1')).toBeVisible();
      await page.addStyleTag({ content: `html { font-size: ${font}px !important; }` });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: path }).toBeLessThanOrEqual(0);
    }
    await page.goto('./deputati');
    await page.addStyleTag({ content: `html { font-size: ${font}px !important; }` });
    await page.locator('.people a').first().click();
    await expect.poll(() => page.locator('dialog').evaluate((d) => d.scrollWidth - d.clientWidth), { message: 'scheda' }).toBeLessThanOrEqual(0);
  });
}
