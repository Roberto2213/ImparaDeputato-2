import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

/** Il browser delle prove non offre l'installazione: si simula il suo segnale. */
const offerInstall = (page: Page, outcome: 'accepted' | 'dismissed') => page.evaluate((result) => {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: () => { document.documentElement.dataset['chiesto'] = 'si'; return Promise.resolve(); }, userChoice: Promise.resolve({ outcome: result }),
  });
  dispatchEvent(event);
}, outcome);

const seen = (page: Page) => page.addInitScript(() => localStorage.setItem('tutorial', 'visto'));

test('la guida illumina ogni funzione senza coprirla e finisce sulla pagina iniziale', async ({ page }) => {
  await page.goto('./');
  const guide = page.getByRole('dialog');
  await expect(guide).toContainText('Passo 1 di');
  await offerInstall(page, 'accepted');
  const total = Number(/di (\d+)/.exec(await guide.locator('.guide-top p').innerText())![1]);
  await guide.getByRole('button', { name: 'Fammi vedere' }).click();
  for (let step = 2; step <= total; step++) {
    await expect(guide).toContainText(`Passo ${step} di ${total}`);
    await page.waitForTimeout(1000); // la luce si ferma
    const { light, bubble, view, empty } = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect().toJSON() as DOMRect;
      return { light: box('.guide-light'), bubble: box('.tour'), view: { width: innerWidth, height: innerHeight }, empty: document.querySelector('.guide-light')!.hasAttribute('data-vuoto') };
    });
    const title = await guide.getByRole('heading').innerText();
    expect(empty, `${title}: trovato`).toBe(false);
    expect(light.height, `${title}: si vede`).toBeGreaterThan(30);
    expect(light.top, title).toBeGreaterThanOrEqual(0);
    expect(light.bottom, title).toBeLessThanOrEqual(view.height + 1);
    expect(bubble.top >= 0 && bubble.bottom <= view.height && bubble.left >= 0 && bubble.right <= view.width, `${title}: il riquadro sta nello schermo`).toBe(true);
    const apart = bubble.top >= light.bottom || bubble.bottom <= light.top || bubble.left >= light.right || bubble.right <= light.left;
    expect(apart, `${title}: non coperto`).toBe(true);
    if (step === total - 1) await expect(guide.getByRole('button', { name: 'Installa ora' })).toBeVisible();
    await guide.locator('.tour-actions .btn').last().click();
  }
  await expect(guide).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.today')).toBeVisible();
  await expect(guide).toHaveCount(0);
});

test('la guida si rivede dalle impostazioni; chiusa a metà riporta dov\'era', async ({ page }) => {
  await seen(page);
  await page.goto('./impostazioni');
  await page.getByRole('button', { name: 'Rivedi la guida' }).click();
  const guide = page.getByRole('dialog');
  await guide.getByRole('button', { name: 'Fammi vedere' }).click();
  await expect(page).toHaveURL(/\/prova\/$/);
  await page.keyboard.press('ArrowRight');
  await expect(guide).toContainText('Passo 3 di');
  await guide.getByRole('button', { name: 'Indietro' }).click();
  await expect(guide).toContainText('Passo 2 di');
  await page.keyboard.press('Escape');
  await expect(guide).toHaveCount(0);
  await expect(page).toHaveURL(/impostazioni/);
});

test('invito a installare: apre la finestra del browser; dopo un no non insiste', async ({ page }) => {
  await seen(page);
  await page.goto('./');
  const invite = page.locator('.install');
  await expect(page.locator('.today')).toBeVisible();
  await expect(invite).toHaveCount(0);
  await offerInstall(page, 'dismissed');
  await invite.getByRole('button', { name: 'Installa' }).click();
  await expect(page.locator('html[data-chiesto]')).toBeAttached();
  await expect(invite).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.today')).toBeVisible();
  await offerInstall(page, 'dismissed');
  await expect(invite).toHaveCount(0);
});

test.describe('iPhone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
  test('invito a installare: spiega come si fa', async ({ page }) => {
    await seen(page);
    await page.goto('./');
    await page.locator('.install').getByRole('button', { name: 'Installa' }).click();
    await expect(page.getByRole('dialog')).toContainText('Aggiungi alla schermata Home');
    await page.getByRole('button', { name: 'Ho capito' }).click();
    await page.getByRole('button', { name: 'Non ora' }).click();
    await expect(page.locator('.install')).toHaveCount(0);
  });
});
