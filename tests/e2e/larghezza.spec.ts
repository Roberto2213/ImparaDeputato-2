import { expect, test } from '@playwright/test';

/** Niente scorrimento laterale, anche con schermo stretto e caratteri ingranditi come si usa su Android. */
for (const [width, font] of [[320, 16], [360, 20.8], [320, 20.8]] as const) {
  test(`largo ${width} con caratteri a ${font}px non scorre di lato`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    for (const path of ['', 'deputati', 'gruppi', 'emiciclo', 'progressi', 'novita', 'impostazioni', 'privacy']) {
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

/** Android ingrandisce solo il testo, non le misure in rem: va provato a parte, con uno storico pieno. */
test('progressi con testo ingrandito e molto storico non scorre di lato', async ({ page }) => {
  await page.setViewportSize({ width: 343, height: 703 });
  await page.addInitScript(() => {
    const day = new Date().toLocaleDateString('sv');
    const cards = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [String(300000 + i * 97), { volto: { box: 0, due: day, seen: 3, missed: 2 } }]));
    cards['308861'] = { volto: { box: 0, due: day, seen: 1, missed: 1 } };
    localStorage.setItem('progressi', JSON.stringify({ version: 1, cards, records: { classica: 100 }, days: { [day]: [120, 40] } }));
  });
  await page.goto('./progressi');
  await expect(page.locator('.days')).toBeVisible();
  await page.evaluate(() => {
    const sizes = [...document.querySelectorAll<HTMLElement>('body *')].map((e) => [e, parseFloat(getComputedStyle(e).fontSize)] as const);
    for (const [e, size] of sizes) e.style?.setProperty('font-size', `${size * 1.3}px`, 'important');
  });
  await expect.poll(() => page.evaluate(() => Math.max(...[...document.querySelectorAll('main > *, .progress-page > *')].map((e) => e.getBoundingClientRect().right)) - document.documentElement.clientWidth)).toBeLessThanOrEqual(0.5);
});
