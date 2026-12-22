import { active, data, expect, nameOf, test } from './helpers.ts';

test('ricerca: filtri nell\'indirizzo, scheda, Indietro', async ({ page }) => {
  await page.goto('./deputati');
  await expect(page.locator('.found')).toHaveText(`${active.length} deputati`);
  await page.getByRole('searchbox').fill('mule');
  await expect(page.locator('.people li:visible')).toHaveCount(1);
  await expect(page).toHaveURL(/cerca=mule/);
  await page.locator('.people a:visible').click();
  const card = page.getByRole('dialog');
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('Mulè Giorgio');
  await expect(card).toContainText('Circoscrizione');
  await expect(card.locator('.board')).toBeVisible();
  await page.goBack();
  await expect(card).toHaveCount(0);
  await expect(page.getByRole('searchbox')).toHaveValue('mule');
});

test('ricerca: per seggio, per commissione e con i cessati', async ({ page }) => {
  const seated = active.find((d) => d.seat)!;
  await page.goto('./deputati');
  await page.getByRole('searchbox').fill(`seggio ${seated.seat}`);
  await expect(page.locator('.person-name', { hasText: nameOf(seated) })).toBeVisible();
  await page.getByRole('searchbox').fill('');
  const organ = data.organs[0]!;
  await page.getByLabel('Commissione o organo').selectOption(organ.id);
  await expect(page.locator('.found')).toHaveText(`${active.filter((d) => d.organs.some((m) => m.o === organ.id)).length} deputati`);
  await page.getByLabel('Commissione o organo').selectOption('');
  await page.getByLabel('Includi i cessati').check();
  await expect(page.locator('.found')).toHaveText(`${data.deputies.length} deputati`);
  await page.getByRole('searchbox').fill('zzzz');
  await expect(page.getByText('Nessun deputato con questi filtri')).toBeVisible();
});

test('la scheda si apre da un indirizzo condiviso e si chiude con Esc', async ({ page }) => {
  const d = active[10]!;
  await page.goto(`./deputati?scheda=${d.id}`);
  await expect(page.getByRole('dialog')).toContainText(nameOf(d));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/deputati$/);
});

test('emiciclo: filtri della legenda, ingrandimento, seggio che apre la scheda', async ({ page, isMobile }) => {
  await page.goto('./emiciclo');
  const lit = page.locator('.hemicycle-map circle:not([data-off]):not([data-dim])');
  await expect(lit).toHaveCount(active.filter((d) => d.seat !== null).length);
  await page.getByRole('button', { name: /^Azione/ }).click();
  await expect(page).toHaveURL(/gruppi=/);
  const count = await lit.count();
  expect(count).toBeGreaterThan(3);
  expect(count).toBeLessThan(30);
  await page.getByText('Accendi tutti').click();
  const d = active.find((x) => x.seat !== null)!;
  const seat = page.locator(`.hemicycle-map circle[aria-label^="${nameOf(d)}"]`);
  await page.getByRole('button', { name: 'Ingrandisci la mappa' }).click();
  await page.getByRole('button', { name: 'Mostra tutta la mappa' }).click();
  await (isMobile ? seat.tap() : seat.click());
  await expect(page.getByRole('dialog')).toContainText(nameOf(d));
});

test('emiciclo: si percorre con le frecce', async ({ page, isMobile }) => {
  test.skip(isMobile);
  await page.goto('./emiciclo');
  await page.locator('.hemicycle-map circle[tabindex="0"]').focus();
  await page.keyboard.press('ArrowUp');
  const label = await page.evaluate(() => document.activeElement!.getAttribute('aria-label')!);
  expect(label).toMatch(/seggio \d+|Seggio \d+/);
  await expect(page.locator('.hemicycle-map circle[tabindex="0"]')).toHaveCount(1);
});

test('tema: la scelta resta dopo il ricaricamento', async ({ page }) => {
  await page.goto('./impostazioni');
  await page.getByText('Scuro', { exact: true }).click();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(12, 24, 38)');
});

for (const system of ['light', 'dark'] as const) {
  test(`tema scelto a mano: vince su un dispositivo ${system === 'dark' ? 'scuro' : 'chiaro'}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: system });
    const [name, background] = system === 'dark' ? ['Chiaro', 'rgb(255, 255, 255)'] : ['Scuro', 'rgb(12, 24, 38)'];
    await page.goto('./impostazioni');
    await page.getByText(name!, { exact: true }).click();
    await expect(page.locator('html')).toHaveCSS('background-color', background!);
    await page.reload();
    await expect(page.locator('html')).toHaveCSS('background-color', background!);
  });
}

test('i colori non dipendono da light-dark(), che i browser meno recenti non conoscono', async ({ page, request }) => {
  await page.goto('./');
  const sheets = await page.locator('link[rel=stylesheet]').evaluateAll((links) => links.map((l) => (l as HTMLLinkElement).href));
  expect(sheets.length).toBeGreaterThan(0);
  for (const sheet of sheets) expect(await (await request.get(sheet)).text()).not.toContain('light-dark(');
});

test('ogni pagina ha titolo e anteprima propri già nel file, prima del codice', async ({ request }) => {
  const html = await (await request.get('./deputati.html')).text();
  expect(html).toContain('<title>Deputati | ImparaDeputato</title>');
  expect(html).toContain('property="og:image"');
  expect((await request.get('./anteprima.png')).headers()['content-type']).toBe('image/png');
  expect(await (await request.get('./robots.txt')).text()).toContain('Sitemap: https://imparadeputati.it/sitemap.xml');
});

test('novità: cambiamenti, controlli e fonti', async ({ page }) => {
  await page.goto('./novita');
  await expect(page.locator('.checks li').first()).toContainText('Deputati in carica');
  await expect(page.locator('.sources li').first()).toBeVisible();
  await expect(page.locator('.change-entry').first()).toBeVisible();
});

test('progressi: copia, azzeramento e ripristino', async ({ page }) => {
  const saved = { version: 1, cards: { [active[0]!.id]: { volto: { box: 3, due: '2030-01-01', seen: 4, missed: 1, last: '2026-12-20' } } }, records: { classica: 90 }, days: {} };
  await page.goto('./progressi');
  await page.evaluate((s) => localStorage.setItem('progressi', JSON.stringify(s)), saved);
  await page.reload();
  await expect(page.locator('.records')).toContainText('90%');
  await expect(page.locator('.knowledge-count')).toContainText('1 su');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Salva una copia' }).click();
  const file = await (await download).path();
  page.on('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Azzera' }).click();
  await expect(page.locator('.records')).toHaveCount(0);
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.locator('.records')).toContainText('90%');
});

test('nessuna pagina scorre in orizzontale', async ({ page }) => {
  for (const path of ['', 'deputati', 'emiciclo', 'progressi', 'novita', 'impostazioni', 'selezione', 'amministrazione']) {
    await page.goto(`./${path}`);
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0);
  }
});

test('un indirizzo sbagliato lo dice', async ({ page }) => {
  await page.goto('./inesistente');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Questa pagina non esiste');
});
