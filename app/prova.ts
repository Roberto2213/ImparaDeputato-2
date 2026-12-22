/**
 * Prova l'app vera in un emulatore Android: avvio, foto, aggiornamento, versione difettosa, uso senza rete.
 * Serve l'APK di prova, compilato con SITE_URL=http://localhost:8099. La avvia .github/workflows/app-android.yml.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';
import { _android, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const PORT = 8099;
const PKG = 'io.github.roberto2213.imparadeputato';
const APK = 'android/app/build/outputs/apk/debug/app-debug.apk';
/** Stesso codice dell'APK distribuito, firmato con una chiave qualsiasi. */
const FINAL = 'android/app/build/outputs/apk/release/app-release.apk';
const PUBLIC = 'test-results/app/sito';
const SHOTS = 'test-results/app/schermate';
for (const dir of [PUBLIC, SHOTS]) mkdirSync(dir, { recursive: true });

const requests: string[] = [];
createServer((request, response) => {
  const file = `${PUBLIC}${request.url!.split('?')[0]}`;
  requests.push(request.url!);
  response.setHeader('Access-Control-Allow-Origin', '*');
  if (!existsSync(file)) return void response.writeHead(404).end();
  response.end(readFileSync(file));
}).listen(PORT);

/** Mette sul server una versione con il primo deputato rinominato, oppure con la pagina rotta. */
function publish(version: string, surname: string, broken = false): void {
  const source = 'test-results/app/versione';
  rmSync(source, { recursive: true, force: true });
  cpSync('dist-app', source, { recursive: true });
  const data = JSON.parse(readFileSync(`${source}/dati/deputati.json`, 'utf8'));
  data.deputies[0].surname = surname;
  writeFileSync(`${source}/dati/deputati.json`, JSON.stringify(data));
  writeFileSync(`${source}/versione.json`, JSON.stringify({ versione: version, guscio: 1 }));
  if (broken) writeFileSync(`${source}/index.html`, '<!doctype html><title>Rotta</title>');
  execFileSync('node', ['app/pacchetto.ts', source, `${PUBLIC}/app`], { stdio: 'inherit' });
}

const [phone] = await _android.devices();
if (!phone) throw new Error('Nessun dispositivo Android');
const device = phone;
device.setDefaultTimeout(60_000);
const shell = async (command: string) => (await device.shell(command)).toString();
let shot = 0;
const picture = (name: string) => device.screenshot({ path: `${SHOTS}/${++shot}-${name}.png` });
const step = (text: string) => console.log(`\n▶ ${text}`);

async function open(): Promise<Page> {
  await shell(`am start -W -n ${PKG}/.MainActivity`);
  return (await device.webView({ pkg: PKG })).page();
}
/** Come fa una persona: prima esce dall'app, poi la chiude. */
async function close(): Promise<void> {
  await shell('input keyevent 3');
  await wait(3000);
  await shell(`am force-stop ${PKG}`);
  await wait(1000);
}
async function reopen(): Promise<Page> {
  await close();
  return open();
}
async function search(page: Page, name: string, found: number): Promise<void> {
  await page.locator('.bottom-nav a', { hasText: 'Deputati' }).click();
  await page.locator('#cerca').fill(name);
  await expect(page.locator('.people li')).toHaveCount(found, { timeout: 15_000 });
}

try {
  execFileSync('adb', ['reverse', `tcp:${PORT}`, `tcp:${PORT}`]);
  console.log((await shell('dumpsys webviewupdate')).split('\n').find((l) => l.includes('Current WebView')));
  // L'APK distribuito non si può ispezionare: si controlla che si apra, resti aperto e mostri la pagina.
  step('Avvio dell\'APK definitivo');
  await device.installApk(readFileSync(FINAL));
  await shell('logcat -c');
  await shell(`am start -W -n ${PKG}/.MainActivity`);
  await wait(15_000);
  expect((await shell(`pidof ${PKG}`)).trim(), 'l\'app è aperta').not.toBe('');
  expect(await shell('dumpsys activity activities')).toMatch(new RegExp(`ResumedActivity.*${PKG}`));
  await picture('definitivo');
  await shell(`pm uninstall ${PKG}`);

  await device.installApk(readFileSync(APK));
  step('Primo avvio, senza versioni sul server');
  let page = await open();
  await expect(page.locator('h1')).toHaveText('Impara chi siede in Aula', { timeout: 60_000 });
  await expect(page.locator('.tour')).toBeVisible();
  await picture('tutorial');
  await shell('input keyevent 4');
  await expect(page.locator('.tour')).toHaveCount(0);
  await wait(4000);
  await picture('inizio');
  await page.locator('.bottom-nav a', { hasText: 'Deputati' }).click();
  await expect(page.locator('.found')).toContainText(/\d{3} deputati/);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  await page.reload();
  const photo = page.locator('.people img').first();
  await expect.poll(() => photo.evaluate((i: HTMLImageElement) => i.naturalWidth), { timeout: 30_000 }).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('foto')).keys()).length), { timeout: 15_000 }).toBeGreaterThan(0);
  await wait(1500);
  await picture('deputati');
  await page.locator('.people a').first().click();
  await expect(page.locator('dialog')).toBeVisible();
  await wait(1000);
  await picture('scheda');

  step('Il tasto Indietro di Android chiude la scheda');
  await shell('input keyevent 4');
  await expect(page.locator('dialog')).toHaveCount(0);

  step('Durante l\'allenamento');
  await page.locator('.bottom-nav a', { hasText: 'Allenati' }).click();
  await page.locator('.start .btn-primary').click();
  await expect(page.locator('.options button')).toHaveCount(4);
  await wait(1500);
  await picture('domanda');
  await page.locator('.options button').first().click();
  await expect(page.locator('.feedback')).toBeVisible();
  const saved = await page.evaluate(() => localStorage.getItem('progressi'));
  expect(saved).toBeTruthy();
  const progressKept = async (when: string) => expect(await page.evaluate(() => localStorage.getItem('progressi')), `progressi conservati ${when}`).toBe(saved);
  page = await reopen();
  await progressKept('chiudendo l\'app');

  step('Esce una versione nuova: l\'app la scarica e la propone');
  publish('prova-1', 'Zzprimo');
  page = await reopen();
  await expect(page.locator('.avviso-versione')).toBeVisible({ timeout: 60_000 });
  await progressKept('prima di aggiornare');
  await wait(1000);
  await picture('avviso');
  await search(page, 'zzprimo', 0);
  await page.locator('.avviso-versione button').click();
  await wait(5000);
  page = await (await device.webView({ pkg: PKG })).page();
  await search(page, 'zzprimo', 1);
  await picture('aggiornata');
  await progressKept('aggiornando');

  step('Un\'altra versione, senza toccare nulla: entra alla riapertura');
  publish('prova-2', 'Zzsecondo');
  page = await reopen();
  await expect(page.locator('.avviso-versione')).toBeVisible({ timeout: 60_000 });
  page = await reopen();
  await search(page, 'zzsecondo', 1);

  step('Versione difettosa: l\'app torna da sola a quella di prima');
  publish('prova-3', 'Zzterzo', true);
  page = await reopen();
  await expect(page.locator('.avviso-versione')).toBeVisible({ timeout: 60_000 });
  await close();
  await shell(`am start -W -n ${PKG}/.MainActivity`);
  await wait(25_000);
  page = await (await device.webView({ pkg: PKG })).page();
  await search(page, 'zzsecondo', 1);
  await progressKept('dopo il ritorno indietro');
  const downloads = () => requests.filter((r) => r.endsWith('prova-3.zip')).length;
  const before = downloads();
  page = await reopen();
  await search(page, 'zzsecondo', 1);
  await wait(5000);
  expect(downloads(), 'la versione difettosa non si riscarica').toBe(before);

  step('Scorciatoie sull\'icona');
  const shortcut = (name: string) => shell(`am start -W -a android.intent.action.VIEW -d imparadeputato://apri/${name} -n ${PKG}/.MainActivity`);
  expect(await shell(`dumpsys shortcut`)).toContain('allenati');
  await shell(`am force-stop ${PKG}`);
  await wait(1000);
  await shortcut('allenati');
  page = await (await device.webView({ pkg: PKG })).page();
  await expect(page.locator('.options button')).toHaveCount(4, { timeout: 30_000 });
  await page.locator('.options button').first().click();
  await page.locator('button', { hasText: 'Esci' }).click();
  await shortcut('cerca');
  await expect(page.locator('#cerca')).toBeFocused({ timeout: 10_000 });

  step('Promemoria di ripasso');
  await shell(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
  await page.locator('a[aria-label="Impostazioni"]').click();
  await expect(page.locator('input[name="vibrazione"]')).toBeVisible();
  await expect(page.locator('h2', { hasText: 'Widget' })).toBeVisible();
  await page.locator('button', { hasText: 'Da ripassare' }).click();
  await wait(3000);
  await picture('aggiungi-widget');
  await shell('input keyevent 4');
  await wait(1000);
  // Una risposta sbagliata garantisce qualcuno da ripassare; l'ora è fra poco.
  await page.evaluate(() => {
    const day = new Date().toLocaleDateString('sv');
    const stored = JSON.parse(localStorage.getItem('progressi')!);
    Object.values(stored.cards as Record<string, { volto?: { due: string } }>).forEach((c) => c.volto && (c.volto.due = day));
    localStorage.setItem('progressi', JSON.stringify(stored));
  });
  const soon = await page.evaluate(() => new Date(Date.now() + 90_000).toTimeString().slice(0, 5));
  await page.reload();
  await page.locator('input[name="promemoria"]').check();
  await page.locator('#ora').fill(soon);
  await expect.poll(() => shell(`dumpsys alarm`), { timeout: 15_000 }).toContain(`${PKG}`);
  await picture('promemoria');
  await shell('input keyevent 3');
  await expect.poll(() => shell('dumpsys notification --noredact'), { timeout: 240_000, intervals: [5000] }).toContain('È ora di ripassare');
  await shell('cmd statusbar expand-notifications');
  await wait(2000);
  await picture('notifica');
  await shell('cmd statusbar collapse');
  page = await open();

  step('Senza rete');
  await shell('cmd connectivity airplane-mode enable');
  execFileSync('adb', ['reverse', '--remove-all']);
  page = await reopen();
  await search(page, 'zzsecondo', 1);
  await expect.poll(() => page.locator('.people img').first().evaluate((i: HTMLImageElement) => i.naturalWidth), { timeout: 15_000 }).toBeGreaterThan(0);
  await picture('senza-rete');
  console.log('\n✔ Tutto a posto');
  process.exit(0);
} catch (error) {
  console.error(error);
  console.error('Richieste al server:', requests);
  await picture('errore').catch(() => {});
  console.error((await shell('logcat -d -t 6000')).split('\n').filter((l) => /Capacitor\/Console|AndroidRuntime|FATAL/.test(l)).slice(-120).join('\n'));
  process.exit(1);
}
