/** Aggiornamento avviato da qui ma eseguito da GitHub: si segue passo per passo, anche cambiando pagina. */
import { signal } from '@preact/signals';
import type { Change } from '../../core/types.ts';
import { dataset } from '../state/data.ts';
import { adminUser } from '../state/session.ts';
import { getRun, getSteps, GitHubError, latestRun, startRun } from './github.ts';
import type { Run, Step } from './github.ts';
import { archive, loadArchive } from './repository.ts';

export interface UpdateState {
  phase: 'fermo' | 'avvio' | 'corso' | 'riuscito' | 'bloccato' | 'errore';
  steps: Step[];
  changes: Change[];
  message?: string;
  url?: string;
}

const IDLE: UpdateState = { phase: 'fermo', steps: [], changes: [] };
export const update = signal<UpdateState>(IDLE);

const POLL = 4000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const busy = () => update.value.phase === 'avvio' || update.value.phase === 'corso';

export async function runUpdate(force = false): Promise<void> {
  if (busy()) return;
  const user = adminUser.value!;
  update.value = { ...IDLE, phase: 'avvio' };
  try {
    const before = (await latestRun(user))?.id;
    await startRun(user, force);
    let run: Run | null = null;
    for (let i = 0; i < 20 && (!run || run.id === before); i++) {
      await wait(i ? POLL : 1500);
      run = await latestRun(user);
    }
    if (!run || run.id === before) throw new Error("GitHub non ha avviato l'aggiornamento. Controlla che le Actions siano attive nel repository.");
    await follow(run);
  } catch (error) {
    fail(error);
  }
}

/** Riprende a seguire un aggiornamento già in corso, per esempio dopo aver ricaricato la pagina. */
export async function resumeUpdate(): Promise<void> {
  if (busy()) return;
  try {
    const run = await latestRun(adminUser.value!);
    if (run && run.status !== 'completed') await follow(run);
  } catch { /* senza questo controllo la pagina funziona lo stesso */ }
}

async function follow(run: Run): Promise<void> {
  const user = adminUser.value!;
  const previous = archive.value?.history ?? [];
  const stoppedBefore = archive.value?.verification?.stopped?.at;
  let current = run;
  let misses = 0;
  while (true) {
    try {
      const steps = await getSteps(user, run.id);
      update.value = { phase: 'corso', steps, changes: [], url: run.html_url };
      current = await getRun(user, run.id);
      if (current.status === 'completed') break;
      misses = 0;
    } catch (error) {
      // Una risposta persa non interrompe nulla: l'aggiornamento continua su GitHub.
      if (++misses > 4 || (error instanceof GitHubError && error.status === 401)) throw error;
    }
    if (adminUser.value !== user) return void (update.value = IDLE);
    await wait(POLL);
  }
  const steps = await getSteps(user, run.id).catch(() => update.value.steps);
  const { history, verification, data } = await loadArchive();
  dataset.value = data;
  const added = history.slice(0, Math.max(0, history.length - previous.length)).flatMap((e) => e.changes);
  const base = { steps, url: run.html_url };
  if (current.conclusion === 'success') update.value = { ...base, phase: 'riuscito', changes: added };
  else if (verification?.stopped && verification.stopped.at !== stoppedBefore) update.value = { ...base, phase: 'bloccato', changes: verification.stopped.changes };
  else update.value = { ...base, phase: 'errore', changes: added, message: "L'aggiornamento non è riuscito: online restano i dati precedenti. Il registro su GitHub dice a che punto si è fermato." };
}

const fail = (error: unknown) =>
  (update.value = { ...update.value, phase: 'errore', message: error instanceof Error ? error.message : String(error) });
