import { active, expect, test } from './helpers.ts';

/** La mappa non deve schiacciare la colonna con l'allenamento, nemmeno con progressi già salvati. */
test('pagina iniziale sul computer: due colonne leggibili a ogni larghezza', async ({ page }) => {
  const cards = Object.fromEntries(active.slice(0, 10).map((d) => [d.id, { volto: { box: 1, due: '2030-01-01', seen: 1, missed: 0 } }]));
  await page.addInitScript((value) => localStorage.setItem('progressi', value), JSON.stringify({ version: 1, cards, records: {}, days: {}, notes: {}, confused: {}, fresh: { day: '', count: 0 } }));
  await page.goto('./');
  await expect(page.locator('.home-board')).toContainText('10 altri sono in studio');
  for (const width of [1000, 1100, 1182, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 880 });
    const [left, right] = await Promise.all(['.today', '.home-board'].map((s) => page.locator(s).evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect)));
    expect(left!.width, `colonna a ${width}`).toBeGreaterThanOrEqual(416);
    expect(right!.left, `mappa a ${width}`).toBeGreaterThan(left!.right);
    expect(right!.right, `margine a ${width}`).toBeLessThanOrEqual(width);
  }
});
