import { readFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';
import type { ChangeEntry, Dataset, Fixes, Verification } from '../../src/core/types.ts';
import { active, expect, nameOf, test } from './helpers.ts';

const REPO = 'prova/deputati';
const PATHS = ['deputati', 'emiciclo', 'novita', 'correzioni', 'verifica'].map((f) => `public/dati/${f}.json`);

interface Run { id: number; status: string; conclusion: string | null; html_url: string }

/** Il contenuto del repository finto. */
class Repository {
  files: Record<string, string> = Object.fromEntries(PATHS.map((p) => [p, readFileSync(p, 'utf8')]));
  head = 'c0';
  commits: { message: string; files: string[] }[] = [];
  conflicts = 0;
  pending: Record<string, string> = {};
  message = '';
  runs: Run[] = [];
  dispatched: unknown[] = [];
  /** Che cosa succede quando l'aggiornamento finisce. */
  finish: (repository: Repository) => void = () => {};
  json<T>(name: string): T {
    return JSON.parse(this.files[`public/dati/${name}.json`]!) as T;
  }
}

/** Un GitHub finto in memoria, con le sole chiamate che il sito usa. */
async function fakeGitHub(context: BrowserContext): Promise<Repository> {
  const state = new Repository();
  await context.route('https://api.github.com/**', async (route) => {
    const request = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const send = (json: unknown, status = 200) => route.fulfill({ status, headers: cors, json });
    if (request.headers()['authorization'] !== 'Bearer buono') return send({ message: 'Bad credentials' }, 401);
    const url = new URL(request.url());
    const path = url.pathname.replace(`/repos/${REPO}`, '');
    const body = request.postDataJSON() as { tree: { path: string; content: string }[]; message: string; sha: string } | null;
    if (!url.pathname.startsWith(`/repos/${REPO}`)) return send({ message: 'Not Found' }, 404);
    if (path === '') return send({ full_name: REPO, default_branch: 'main', owner: { login: 'prova' }, permissions: { push: true } });
    if (path === '/git/ref/heads/main') return send({ object: { sha: state.head } });
    if (path.startsWith('/contents/')) return route.fulfill({ headers: cors, body: state.files[path.slice('/contents/'.length)]! });
    if (path.startsWith('/git/commits/')) return send({ tree: { sha: 't0' } });
    if (path === '/git/trees') {
      state.pending = Object.fromEntries(body!.tree.map((f) => [f.path, f.content]));
      return send({ sha: 't1' }, 201);
    }
    if (path === '/git/commits') return (state.message = body!.message), send({ sha: `c${state.commits.length + 1}` }, 201);
    if (path === '/git/refs/heads/main') {
      if (state.conflicts-- > 0) return send({ message: 'Update is not a fast forward' }, 422);
      Object.assign(state.files, state.pending);
      state.commits.push({ message: state.message, files: Object.keys(state.pending) });
      state.head = body!.sha;
      return send({});
    }
    if (path.endsWith('/dispatches')) {
      state.dispatched.push(body);
      state.runs.unshift({ id: state.runs.length + 1, status: 'in_progress', conclusion: null, html_url: 'https://github.com/prova/deputati/actions/runs/1' });
      return route.fulfill({ status: 204, headers: cors });
    }
    if (path.endsWith('/aggiorna-dati.yml/runs')) return send({ workflow_runs: state.runs.slice(0, 1) });
    if (path.endsWith('/jobs')) return send({ jobs: [{ steps: [{ name: 'Set up job', status: 'completed', conclusion: 'success' }, { name: 'Scarica e controlla i dati', status: state.runs[0]!.status, conclusion: state.runs[0]!.conclusion }] }] });
    if (path.startsWith('/actions/runs/')) {
      if (state.runs[0]!.status !== 'completed') state.finish(state);
      return send(state.runs[0]);
    }
    return send({ message: `non previsto: ${path}` }, 500);
  });
  return state;
}

async function signIn(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.locator('h1')).toBeVisible();
  await page.keyboard.press('Control+Shift+G');
  await page.getByLabel('Repository', { exact: true }).fill(REPO);
  await page.getByLabel('Token', { exact: true }).fill('buono');
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.locator('.numbers')).toContainText(String(active.length));
}

test('un token sbagliato viene spiegato, uno giusto dura solo per questa scheda', async ({ page, context }) => {
  await fakeGitHub(context);
  await page.goto('./amministrazione');
  await page.getByLabel('Repository', { exact: true }).fill(REPO);
  await page.getByLabel('Token', { exact: true }).fill('cattivo');
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('alert')).toContainText('non è valido');
  await signIn(page);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('buono');
  await page.getByRole('button', { name: 'Esci' }).click();
  await expect(page.getByLabel('Token', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('buono');
});

test('correggere una scheda, anche se qualcun altro salva insieme, e annullare', async ({ page, context }) => {
  const github = await fakeGitHub(context);
  await signIn(page);
  const [first, second] = active.filter((d) => d.seat !== null) as [typeof active[0], typeof active[0]];
  await page.getByRole('link', { name: 'cercalo' }).click();
  await page.goto(`./deputati?scheda=${first.id}`);
  const card = page.getByRole('dialog');
  await card.getByRole('button', { name: 'Modifica i dati' }).click();
  await card.getByLabel('Cognome').fill('Cognomenuovo');
  await card.getByLabel(/^Seggio/).fill('9999');
  await card.getByLabel(/^Seggio/).fill(String(second.seat));
  await expect(card).toContainText(`Ora è di ${nameOf(second)}`);
  github.conflicts = 1;
  await card.getByRole('button', { name: 'Salva le modifiche' }).click();
  await expect(card.getByRole('heading', { level: 2 })).toHaveText(`Cognomenuovo ${first.name}`);
  await expect(card).toContainText('corretti a mano');
  expect(github.commits).toHaveLength(1);
  expect(github.json<Fixes>('correzioni')[first.id]).toMatchObject({ surname: { value: 'Cognomenuovo', official: first.surname }, seat: { value: second.seat, displaced: second.id } });
  expect(github.json<Dataset>('deputati').deputies.find((d) => d.id === second.id)!.seat).toBeNull();
  await card.getByRole('button', { name: 'Chiudi' }).click();

  await page.goto('./amministrazione');
  await expect(page.locator('.fixes li')).toContainText('Cognomenuovo');
  page.on('dialog', (d) => void d.accept());
  await page.locator('.fixes').getByRole('button', { name: 'Annulla' }).click();
  await expect(page.locator('.fixes li')).toHaveCount(0);
  const restored = github.json<Dataset>('deputati').deputies;
  expect(restored.find((d) => d.id === first.id)).toEqual(first);
  expect(restored.find((d) => d.id === second.id)).toEqual(second);
});

test('aggiorna ora: passi, cambiamenti pubblicati', async ({ page, context }) => {
  const github = await fakeGitHub(context);
  github.finish = (s) => {
    s.runs[0] = { ...s.runs[0]!, status: 'completed', conclusion: 'success' };
    const entry: ChangeEntry = { date: '2026-12-22', changes: [{ type: 'gruppo', id: active[0]!.id, name: nameOf(active[0]!), from: 'Azione', to: 'Lega' }] };
    s.files['public/dati/novita.json'] = JSON.stringify([entry, ...s.json<ChangeEntry[]>('novita')]);
  };
  await signIn(page);
  await page.getByRole('button', { name: 'Aggiorna ora' }).click();
  await expect(page.locator('.run-steps')).toContainText('Scarica e controlla i dati');
  await expect(page.locator('.run-steps')).not.toContainText('Set up job');
  await expect(page.locator('.run-outcome')).toContainText('Pubblicati 1 cambiamento', { timeout: 15_000 });
  await expect(page.locator('.change-group').first()).toContainText('da Azione a Lega');
  expect(github.dispatched).toEqual([{ ref: 'main', inputs: { forza: 'false' } }]);
});

test('aggiorna ora: fermato dai controlli, con motivo e pubblicazione forzata', async ({ page, context }) => {
  const github = await fakeGitHub(context);
  github.finish = (s) => {
    s.runs[0] = { ...s.runs[0]!, status: 'completed', conclusion: 'failure' };
    const stopped: Verification['stopped'] = { at: '2026-12-22T05:00:00Z', checks: [{ id: 'variazioni', level: 'blocco', title: 'Entità dei cambiamenti', detail: '60 cambi di gruppo.' }], changes: [] };
    s.files['public/dati/verifica.json'] = JSON.stringify({ ...s.json<Verification>('verifica'), stopped });
  };
  await signIn(page);
  await page.getByRole('button', { name: 'Aggiorna ora' }).click();
  await expect(page.locator('.stopped')).toContainText('60 cambi di gruppo', { timeout: 15_000 });
  page.on('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Pubblica comunque' }).click();
  await expect.poll(() => github.dispatched.at(-1)).toEqual({ ref: 'main', inputs: { forza: 'true' } });
});

test('caricamento a mano: errore chiaro, anteprima, pubblicazione', async ({ page, context }) => {
  const github = await fakeGitHub(context);
  await signIn(page);
  await page.locator('.upload summary').first().click();
  const registry = page.getByLabel('Anagrafica (JSON o CSV)');
  const upload = (text: string) => registry.setInputFiles({ name: 'anagrafica.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
  await upload('questo non è un archivio');
  await page.getByRole('button', { name: 'Controlla i file' }).click();
  await expect(page.locator('.upload .notice')).toBeVisible();

  const { groups } = github.json<Dataset>('deputati');
  const moved = active[0]!;
  const target = groups.find((g) => !g.mixed && g.id !== moved.group)!;
  const csv = ['"persona","cognome","nome","genere","collegio","nomeGruppo"', ...active.map((d) => [
    `http://dati.camera.it/ocd/persona.rdf/p${d.id}`, d.surname.toUpperCase(), d.name.toUpperCase(), d.gender === 'f' ? 'female' : 'male', d.constituency,
    groups.find((g) => g.id === (d === moved ? target.id : d.group))!.name,
  ].map((v) => `"${v}"`).join(','))].join('\n');
  await upload(csv);
  await page.getByRole('button', { name: 'Controlla i file' }).click();
  await expect(page.locator('.preview h3').first()).toHaveText('1 cambiamento');
  await expect(page.locator('.preview')).toContainText(nameOf(moved));
  expect(github.commits).toHaveLength(0);
  await page.getByRole('button', { name: 'Pubblica', exact: true }).click();
  await expect(page.locator('.upload')).toContainText('Dati pubblicati');
  expect(github.json<Dataset>('deputati').deputies.find((d) => d.id === moved.id)!.group).toBe(target.id);
  expect(github.commits[0]!.files).toContain('public/dati/verifica.json');
});
