import { active, begin, byName, data, deputyInPhoto, expect, nameOf, test } from './helpers.ts';

test('sfida del giorno: si gioca, resta il risultato, si condivide', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: (d: ShareData) => { (window as unknown as { shared: string }).shared = d.text!; return Promise.resolve(); } });
  });
  await page.goto('./');
  await page.locator('.strip').getByRole('button', { name: 'Gioca' }).click();
  for (let i = 0; i < 10; i++) {
    await page.locator('.options button').filter({ hasText: nameOf(await deputyInPhoto(page)) }).click();
    await page.locator('.feedback .btn-primary').click();
  }
  await expect(page.locator('.results-line')).toContainText('Sfida del giorno');
  await page.getByRole('button', { name: 'Condividi' }).click();
  expect(await page.evaluate(() => (window as unknown as { shared: string }).shared)).toMatch(/10 su 10\n(🟩){10}\nhttps/u);
  await page.goto('./');
  await expect(page.locator('.strip')).toContainText('Oggi ne hai indovinati 10 su 10');
});

test('una partita a metà si riprende dopo il ricaricamento, oppure si lascia', async ({ page }) => {
  await begin(page, 'Classica', 5);
  await page.locator('.options button').first().click();
  await page.locator('.feedback .btn-primary').click();
  await expect(page.locator('.round-bar')).toContainText('Domanda 2 di 5');
  const second = (await deputyInPhoto(page)).id;
  await page.reload();
  await expect(page.locator('.round-bar')).toContainText('Domanda 2 di 5');
  expect((await deputyInPhoto(page)).id).toBe(second);
  await page.goto('./');
  await expect(page.locator('.today')).toContainText('Classica, 1 su 5');
  await page.getByRole('button', { name: 'Riprendi' }).click();
  await expect(page.locator('.round-bar')).toContainText('Domanda 2 di 5');
  await page.goto('./');
  await page.getByRole('button', { name: 'Lascia' }).click();
  await expect(page.locator('.today')).toContainText('Allenamento di oggi');
});

test('carte: si gira, ci si giudica, si passa avanti', async ({ page }) => {
  await begin(page, 'Carte', 2);
  const first = await deputyInPhoto(page);
  await expect(page.locator('.round')).not.toContainText(nameOf(first));
  await page.getByRole('button', { name: 'Gira la carta' }).click();
  await expect(page.locator('.flashcard')).toContainText(nameOf(first));
  await page.getByRole('button', { name: 'Non lo sapevo' }).click();
  await expect(page.locator('.round-bar')).toContainText('Domanda 2 di 2');
  await page.getByRole('button', { name: 'Gira la carta' }).click();
  await page.getByRole('button', { name: 'Lo sapevo', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1 giuste su 2');
});

test('di che gruppo è: risposta giusta e, col filtro di gruppo, un avviso', async ({ page }) => {
  await begin(page, 'Di che gruppo è?', 1);
  const right = byName.get((await page.locator('h1 strong').textContent())!)!;
  const mixed = data.groups.find((g) => g.id === right.group)!.mixed;
  await page.locator('.groups button').first().click();
  await expect(page.locator('.verdict')).toHaveText(/Giusto|Sbagliato: hai scelto/);
  await expect(page.locator('.feedback .group-name')).toContainText(mixed ? 'Misto' : /./);
  await page.goto('./');
  await page.getByLabel('Gruppo parlamentare').selectOption({ label: 'Lega' });
  await expect(page.locator('.start')).toContainText('Hai già scelto un gruppo');
});

test('tempo a domanda: allo scadere è sbagliata', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Tempo a domanda').selectOption('5');
  await begin(page, 'Classica', 1);
  await expect(page.getByRole('timer')).toBeVisible();
  await expect(page.locator('.verdict')).toContainText('Tempo scaduto', { timeout: 9000 });
  await expect(page.getByRole('timer')).toHaveCount(0);
});

test('appunto: si scrive nella scheda, resta e ricompare dopo la risposta', async ({ page }) => {
  const who = active.find((d) => d.surname === 'Boschi')!;
  await page.goto(`./deputati?scheda=${who.id}`);
  await page.getByLabel('Il tuo appunto').fill('siede in fondo');
  await page.reload();
  await expect(page.getByLabel('Il tuo appunto')).toHaveValue('siede in fondo');
  await page.evaluate((id) => {
    localStorage.setItem('selezione', JSON.stringify([id]));
    localStorage.setItem('allenamento', JSON.stringify({ mode: 'carte', source: 'selezione' }));
  }, who.id);
  await page.goto('./');
  await page.getByRole('button', { name: 'Inizia con 1 domanda' }).click();
  await page.getByRole('button', { name: 'Gira la carta' }).click();
  await expect(page.locator('.flashcard')).toContainText('Il tuo appunto: siede in fondo');
});

test('volti confusi: lo scambio compare nei progressi', async ({ page }) => {
  await begin(page, 'Classica', 1);
  const right = nameOf(await deputyInPhoto(page));
  const wrong = page.locator('.options button').filter({ hasNotText: right }).first();
  const name = (await wrong.locator('.person-name').textContent())!;
  await wrong.click();
  await page.goto('./progressi');
  await expect(page.locator('.pairs')).toContainText(right);
  await expect(page.locator('.pairs')).toContainText(name);
  await page.getByRole('button', { name: 'Allenati a distinguerli' }).click();
  await expect(page.locator('.round-bar')).toContainText('Domanda 1 di 2');
});

test('filtri: regione e a che punto sei', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Regione').selectOption('Sardegna');
  const sardi = active.filter((d) => d.constituency.startsWith('Sardegna')).length;
  await expect(page.locator('.start')).toContainText(`${sardi} deputat`);
  await page.getByLabel('A che punto sei').selectOption('da-ripassare');
  await expect(page.locator('.start')).toContainText('Oggi non hai nessuno da ripassare');
  await page.goto('./deputati?regione=Sardegna');
  await expect(page.locator('.people li:visible')).toHaveCount(sardi);
});

test('gruppi e commissioni: elenco, dettaglio, allenamento', async ({ page }) => {
  await page.goto('./deputati');
  await page.getByRole('link', { name: 'Gruppi e commissioni' }).click();
  await page.getByRole('link', { name: /^II Giustizia/ }).click();
  const organ = data.organs.find((o) => o.name.startsWith('II COMMISSIONE'))!;
  const members = active.filter((d) => d.organs.some((m) => m.o === organ.id)).length;
  await expect(page.locator('.groups-page')).toContainText(`${members} deputati`);
  await expect(page.locator('.people li:visible')).toHaveCount(members);
  await expect(page.locator('.people .outcome').first()).toHaveText('Presidente');
  await page.getByRole('button', { name: 'Allenati su questi' }).click();
  await expect(page.locator('.start')).toContainText(`${members} deputati`);
});

test('emiciclo: i seggi liberi si accendono', async ({ page }) => {
  await page.goto('./emiciclo');
  await page.getByRole('button', { name: /Seggi liberi/ }).click();
  await expect(page.locator('.hemicycle-legend [role=status]')).toContainText(/\d+ seggi liberi/);
  await expect(page.locator('.hemicycle-map circle[aria-label$="libero"]').first()).toBeVisible();
});

test('allenamento di oggi: presenta, chiede, riporta gli errori, poi dice che è finito', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('preferenze')) localStorage.setItem('preferenze', JSON.stringify({ newPerDay: 5 })); });
  await page.goto('./');
  await expect(page.locator('.today')).toContainText('5 volti nuovi, circa 1 minuto');
  await page.locator('.today').getByRole('button', { name: 'Comincia' }).click();
  await expect(page.locator('.round-bar')).toContainText('Passo 1 di 10');
  let wrong = '';
  let retried = false;
  for (let step = 0; step < 11; step++) {
    await expect(page.locator('.round-bar')).toContainText(`Passo ${step + 1} di`);
    if (await page.getByRole('heading', { name: 'Un volto nuovo' }).isVisible()) {
      await page.getByRole('button', { name: 'Avanti' }).click();
      continue;
    }
    const right = nameOf(await deputyInPhoto(page));
    if (await page.locator('.again').isVisible()) {
      expect(right).toBe(wrong);
      retried = true;
    }
    const options = page.locator('.options button');
    if (!wrong) {
      wrong = right;
      await options.filter({ hasNotText: right }).first().click();
      await expect(page.locator('.options button[data-state="sbagliato"] img')).toBeVisible();
    } else await options.filter({ hasText: right }).click();
    await page.locator('.feedback .btn-primary').click();
  }
  expect(retried).toBe(true);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('4 giuste su 5');
  await expect(page.locator('.results-line')).toContainText('Hai conosciuto 5 volti nuovi');
  await page.goto('./');
  await expect(page.locator('.today')).toContainText('Per oggi hai finito');
  await expect(page.locator('.today')).toContainText('Domani hai 5 deputati da ripassare');
  await page.getByRole('button', { name: 'Altri 5 volti' }).click();
  await expect(page.locator('.round-bar')).toContainText('Passo 1 di 10');
});
