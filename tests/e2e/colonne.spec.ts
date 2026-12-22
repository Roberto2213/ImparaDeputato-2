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

test('pagina iniziale sul computer: emiciclo e filtri si vedono insieme, senza scorrere', async ({ page }) => {
  for (const [width, height] of [[1905, 1007], [1536, 730], [1366, 650], [1182, 880]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await expect(page.locator('.home-board svg').first()).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.who')).toBeInViewport({ ratio: 1 });
    const [board, who] = await Promise.all(['.home-board', '.who'].map((s) => page.locator(s).evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect)));
    expect(who!.top, `filtri sotto l'emiciclo a ${width}`).toBeGreaterThanOrEqual(board!.bottom);
  }
  // I filtri agiscono anche fuori dal riquadro del pulsante, e stringendo la finestra restano com'erano.
  await page.getByLabel('Domande (1-100)').fill('7');
  await page.getByLabel('Domande (1-100)').press('Enter');
  await expect(page).toHaveURL(/allenamento/);
  await page.goto('./');
  await page.setViewportSize({ width: 700, height: 900 });
  await expect(page.getByLabel('Domande (1-100)')).toHaveValue('7');
  await expect(page.locator('.setup .who')).toHaveCount(1);
});
