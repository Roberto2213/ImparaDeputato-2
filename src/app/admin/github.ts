/** I dati stanno nel repository: qui si leggono, si salvano con un commit e si avvia l'aggiornamento. */
import type { AdminUser } from '../state/session.ts';

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const MESSAGES: Record<number, string> = {
  0: 'GitHub non risponde. Controlla la connessione e riprova.',
  401: 'Il token non è valido oppure è scaduto. Esci e accedi con uno nuovo.',
  403: 'Il token non ha i permessi necessari su questo repository: servono Contents e Actions in lettura e scrittura.',
  404: 'Repository non trovato, oppure il token non può vederlo. Controlla il nome e a quali repository il token dà accesso.',
  409: "Qualcun altro ha appena salvato una modifica. Riprova.",
};

async function request(user: Pick<AdminUser, 'token' | 'repo'>, path: string, options: { method?: string; body?: unknown; raw?: boolean } = {}): Promise<Response> {
  const response = await fetch(`https://api.github.com/repos/${user.repo}${path}`, {
    method: options.method ?? 'GET',
    cache: 'no-store',
    headers: {
      authorization: `Bearer ${user.token}`,
      accept: options.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
    },
    ...(options.body !== undefined && { body: JSON.stringify(options.body) }),
  }).catch(() => null);
  if (!response) throw new GitHubError(0, MESSAGES[0]!);
  if (!response.ok) {
    const detail = ((await response.json().catch(() => null)) as { message?: string } | null)?.message ?? '';
    throw new GitHubError(response.status, MESSAGES[response.status] ?? `GitHub ha risposto con un errore (${response.status}${detail && `: ${detail}`}).`);
  }
  return response;
}

const json = async <T>(user: Pick<AdminUser, 'token' | 'repo'>, path: string, options?: { method?: string; body?: unknown }): Promise<T> =>
  (await request(user, path, options)).json() as Promise<T>;

/** Controlla che il token veda il repository e che la persona possa scriverci. */
export async function signIn(token: string, repo: string): Promise<AdminUser> {
  const info = await json<{ full_name: string; default_branch: string; owner: { login: string }; permissions?: { push: boolean } }>({ token, repo }, '');
  if (!info.permissions?.push) throw new GitHubError(403, MESSAGES[403]!);
  return { token, repo: info.full_name, branch: info.default_branch, login: info.owner.login };
}

export const headOf = async (user: AdminUser): Promise<string> =>
  (await json<{ object: { sha: string } }>(user, `/git/ref/heads/${user.branch}`)).object.sha;

export async function readFile<T>(user: AdminUser, path: string, commit: string, fallback?: T): Promise<T> {
  try {
    return (await (await request(user, `/contents/${path}?ref=${commit}`, { raw: true })).json()) as T;
  } catch (error) {
    if (fallback !== undefined && error instanceof GitHubError && error.status === 404) return fallback;
    throw error;
  }
}

/** Tutti i file in un solo commit: il sito non vede mai una modifica a metà. */
export async function commitFiles(user: AdminUser, parent: string, message: string, files: Record<string, string>): Promise<void> {
  const base = await json<{ tree: { sha: string } }>(user, `/git/commits/${parent}`);
  const tree = await json<{ sha: string }>(user, '/git/trees', {
    method: 'POST',
    body: { base_tree: base.tree.sha, tree: Object.entries(files).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })) },
  });
  const commit = await json<{ sha: string }>(user, '/git/commits', { method: 'POST', body: { message, tree: tree.sha, parents: [parent] } });
  try {
    await request(user, `/git/refs/heads/${user.branch}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
  } catch (error) {
    if (error instanceof GitHubError && error.status === 422) throw new GitHubError(409, MESSAGES[409]!);
    throw error;
  }
}

export interface Run {
  id: number;
  status: string;
  conclusion: string | null;
  html_url: string;
}

export interface Step {
  name: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: string | null;
}

const WORKFLOW = 'aggiorna-dati.yml';

export const latestRun = async (user: AdminUser): Promise<Run | null> =>
  (await json<{ workflow_runs: Run[] }>(user, `/actions/workflows/${WORKFLOW}/runs?per_page=1`)).workflow_runs[0] ?? null;

export const startRun = (user: AdminUser, force: boolean): Promise<unknown> =>
  request(user, `/actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', body: { ref: user.branch, inputs: { forza: String(force) } } });

export const getRun = (user: AdminUser, id: number): Promise<Run> => json<Run>(user, `/actions/runs/${id}`);

/** I passi scritti da noi nel flusso, senza quelli tecnici che GitHub aggiunge da solo. */
export async function getSteps(user: AdminUser, id: number): Promise<Step[]> {
  const { jobs } = await json<{ jobs: { steps?: Step[] }[] }>(user, `/actions/runs/${id}/jobs`);
  return jobs.flatMap((job) => job.steps ?? []).filter((s) => !/^(Set up job|Complete job|Post |Run )/.test(s.name));
}
