import { active, begin, byName, data, deputyInPhoto, expect, nameOf, test } from './helpers.ts';

test('classica: quattro opzioni dello stesso genere, risultato, record e ripasso degli errori', async ({ page }) => {
  await begin(page, 'Classica', 5);
  for (let i = 0; i < 5; i++) {
    const right = await deputyInPhoto(page);
    const options = page.locator('.options button');
    await expect(options).toHaveCount(4);
    const names = await options.locator('.person-name').allTextContents();
    expect(new Set(names.map((n) => byName.get(n)!.gender))).toEqual(new Set([right.gender]));
    const wrong = names.find((n) => n !== nameOf(right))!;
    await options.filter({ hasText: i === 0 ? wrong : nameOf(right) }).first().click();
    await expect(page.locator('.verdict')).toContainText(i === 0 ? 'Sbagliato' : 'Giusto');
    await expect(page.locator('.feedback')).toContainText(nameOf(right));
    await page.locator('.feedback .btn-primary').click();
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('4 giuste su 5');
  await expect(page.locator('.results-line')).toContainText('80%');
  await expect(page.locator('.results-line')).toContainText('Nuovo record!');
  await expect(page.locator('.results .people li')).toHaveCount(5);
  await page.getByRole('button', { name: 'Ripassa 1 errore' }).click();
  await expect(page.locator('.round-bar')).toContainText('Domanda 1 di 1');
  await page.locator('.options button').filter({ hasText: nameOf(await deputyInPhoto(page)) }).click();
  await page.getByRole('button', { name: 'Vedi il risultato' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tutte giuste');
  await page.getByRole('button', { name: 'Nuovo allenamento' }).click();
  await expect(page.locator('.mode-description')).toContainText('Il tuo record: 80%');
});

test('si gioca tutta con la tastiera', async ({ page, isMobile }) => {
  test.skip(isMobile);
  await begin(page, 'Classica', 3);
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.round-bar')).toContainText(`Domanda ${i + 1} di 3`);
    await page.keyboard.press(String(i + 1));
    await expect(page.locator('.feedback .btn-primary')).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(page.locator('.results')).toBeVisible();
});

test('trova il volto: la foto giusta tra quattro', async ({ page }) => {
  await begin(page, 'Trova il volto', 1);
  const right = byName.get((await page.locator('h1 strong').textContent())!)!;
  await page.locator(`.faces button:has(img[src*="/d${right.id}."])`).click();
  await expect(page.locator('.verdict')).toContainText('Giusto');
});

test('manuale: cognome con un errore di battitura, gruppo e aiuti', async ({ page }) => {
  await begin(page, 'Manuale', 2);
  let right = await deputyInPhoto(page);
  await page.getByRole('button', { name: 'Aiuto: iniziale' }).click();
  await expect(page.locator('.hints')).toContainText(`inizia per ${right.surname[0]}`);
  await page.getByRole('button', { name: 'Aiuto: gruppo' }).click();
  const group = (await page.locator('.hints .group-name').textContent())!;
  await page.getByLabel('Cognome').fill(right.surname.toLowerCase());
  await page.getByLabel('Gruppo parlamentare').selectOption({ label: group });
  await page.getByLabel('Cognome').press('Enter');
  await expect(page.locator('.verdict')).toContainText('Giusto');
  await page.locator('.feedback .btn-primary').click();
  right = await deputyInPhoto(page);
  await page.getByLabel('Cognome').fill('Qwerty');
  await page.getByLabel('Gruppo parlamentare').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.locator('.verdict')).toContainText('hai scritto “Qwerty”');
});

test('manuale: con un gruppo già scelto chiede solo il cognome', async ({ page }) => {
  await page.goto('./');
  const who = page.locator('.who');
  if ((await who.getAttribute('open')) === null) await who.locator('summary').click();
  await page.getByLabel('Gruppo parlamentare').selectOption({ label: 'Lega' });
  await begin(page, 'Manuale', 1);
  await expect(page.getByLabel('Cognome')).toBeVisible();
  await expect(page.locator('#gruppo-risposta')).toHaveCount(0);
});

test('indovina il seggio: numero giusto e casella vuota', async ({ page }) => {
  await begin(page, 'Indovina il seggio', 1);
  const right = await deputyInPhoto(page);
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.locator('.feedback')).toHaveCount(0);
  await page.getByLabel(/Numero del seggio/).fill(String(right.seat));
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.locator('.verdict')).toContainText('Giusto');
});

test('chi siede qui: la mappa accende il seggio e non rivela il nome', async ({ page }) => {
  await begin(page, 'Chi siede qui?', 1);
  const label = (await page.locator('.round-map svg[aria-label]').first().getAttribute('aria-label'))!;
  const right = active.find((d) => d.seat === Number(/seggio (\d+)/.exec(label)![1]))!;
  await page.locator('.options button').filter({ hasText: nameOf(right) }).click();
  await expect(page.locator('.verdict')).toContainText('Giusto');
});

test('clicca il seggio: punti pieni sul posto giusto, parziali da vicino', async ({ page, isMobile }) => {
  await begin(page, 'Clicca il seggio', 2);
  const seat = (n: number) => page.locator(`.round-map circle[aria-label="Seggio ${n}"]`);
  const right = byName.get((await page.locator('h1 strong').textContent())!)!;
  const names = await page.locator('.round-map circle').evaluateAll((all) => all.map((c) => c.getAttribute('aria-label')).join());
  expect(names).not.toContain(right.surname);
  const press = async (n: number) => {
    await (isMobile ? seat(n).tap() : seat(n).click());
    if (isMobile) await page.getByRole('button', { name: `Conferma il seggio ${n}` }).tap();
  };
  await press(right.seat!);
  await expect(page.locator('.verdict')).toContainText('Giusto');
  await expect(page.locator('.round-bar')).toContainText('100 punti');
  await page.locator('.feedback .btn-primary').click();
  const other = byName.get((await page.locator('h1 strong').textContent())!)!;
  await press(other.seat! + 1);
  await expect(page.locator('.verdict')).toContainText(/Non è quello: \d+ punt/);
  await expect(page.locator('.round-map [data-mark="giusto"]')).toHaveCount(1);
  await expect(page.locator('.round-map [data-mark="sbagliato"]')).toHaveCount(1);
});

test('selezione personale: si sceglie, si conta, si allena solo su quella', async ({ page }) => {
  await page.goto('./selezione');
  await page.getByRole('searchbox').fill('fontana');
  const found = data.deputies.filter((d) => d.active && d.surname === 'Fontana').length;
  await expect(page.locator('.people li')).toHaveCount(found);
  await page.getByRole('button', { name: 'Aggiungi tutti' }).click();
  await page.getByRole('searchbox').fill('boschi');
  await page.locator('.people label').first().click();
  await expect(page.locator('.bottom-bar')).toContainText(`${found + 1} scelti in tutto`);
  await page.getByRole('button', { name: 'Usa questa selezione' }).click();
  await expect(page.getByRole('button', { name: /^Inizia/ })).toBeDisabled();
  await page.locator('.modes label', { hasText: 'Manuale' }).click();
  await page.getByRole('button', { name: `Inizia con ${found + 1} domande` }).click();
  await expect(page.locator('.round-bar')).toContainText(`Domanda 1 di ${found + 1}`);
});

test('uscire a metà torna alla pagina iniziale e conserva i progressi', async ({ page }) => {
  await begin(page, 'Classica', 5);
  await page.locator('.options button').first().click();
  await page.getByRole('button', { name: 'Esci' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Impara chi siede in Aula');
  await page.goto('./progressi');
  await expect(page.getByRole('heading', { name: 'Risposte negli ultimi 14 giorni' })).toBeVisible();
  await page.goto('./allenamento');
  await expect(page).toHaveURL(/\/prova\/$/);
});
