/** Lettura e modifica dell'archivio nel repository, con le stesse regole dell'aggiornamento automatico. */
import { signal } from '@preact/signals';
import { FILES, serialize } from '../../core/files.ts';
import { withoutFixes } from '../../core/fixes.ts';
import { prepareRelease } from '../../core/publish.ts';
import type { Release } from '../../core/publish.ts';
import type { ChangeEntry, Dataset, Fixes, SeatMap, Verification } from '../../core/types.ts';
import { isBlocked } from '../../core/validate.ts';
import { dataset, seatMap } from '../state/data.ts';
import { adminUser } from '../state/session.ts';
import { commitFiles, GitHubError, headOf, readFile } from './github.ts';

export interface Archive {
  commit: string;
  data: Dataset;
  official: Dataset;
  map: SeatMap;
  fixes: Fixes;
  history: ChangeEntry[];
  verification: Verification | null;
}

export const archive = signal<Archive | null>(null);

export async function loadArchive(): Promise<Archive> {
  const user = adminUser.value!;
  const commit = await headOf(user);
  const [data, map, fixes, history, verification] = await Promise.all([
    readFile<Dataset>(user, FILES.data, commit), readFile<SeatMap>(user, FILES.map, commit), readFile<Fixes>(user, FILES.fixes, commit, {}),
    readFile<ChangeEntry[]>(user, FILES.changes, commit, []), readFile<Verification | null>(user, FILES.verification, commit, null),
  ]);
  return (archive.value = { commit, data, official: withoutFixes(data, fixes), map, fixes, history, verification });
}

/** Cambia solo le correzioni: i dati ufficiali restano quelli dell'ultimo aggiornamento. */
export const releaseWithFixes = (from: Archive, fixes: Fixes): Release =>
  prepareRelease({ ...from.official, updatedAt: new Date().toISOString() }, fixes, from.data, from.history, { map: from.map });

interface Extra {
  map?: SeatMap;
  verification?: Verification;
  /** Pubblica anche se i controlli lo sconsigliano. */
  force?: boolean;
}

export async function publish(from: Archive, release: Release, message: string, { map, verification, force }: Extra = {}): Promise<void> {
  if (isBlocked(release.checks) && !force) {
    throw new Error(release.checks.filter((c) => c.level === 'blocco').map((c) => `${c.title}: ${c.detail}`).join(' '));
  }
  await commitFiles(adminUser.value!, from.commit, message, {
    [FILES.data]: serialize(release.data),
    [FILES.fixes]: serialize(release.fixes),
    [FILES.changes]: serialize(release.history),
    ...(map && { [FILES.map]: serialize(map) }),
    ...(verification && { [FILES.verification]: serialize(verification) }),
  });
  // Chi amministra vede subito il risultato, senza aspettare la pubblicazione.
  dataset.value = release.data;
  if (map) seatMap.value = map;
  await loadArchive();
}

/** Rilegge l'archivio e applica la modifica; se nel frattempo è cambiato qualcosa, ricomincia da capo. */
export async function editArchive(message: string, change: (current: Archive) => Fixes): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const current = await loadArchive();
    try {
      return await publish(current, releaseWithFixes(current, change(current)), message);
    } catch (error) {
      if (!(error instanceof GitHubError && error.status === 409) || attempt === 3) throw error;
    }
  }
}
