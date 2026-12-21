/** Dall'archivio appena costruito a ciò che va scritto: correzioni applicate, controlli, novità. */
import type { ChangeEntry, Check, Dataset, Fixes } from './types.ts';
import { diffDatasets, sameContent } from './diff.ts';
import { applyFixes } from './fixes.ts';
import type { FixResult } from './fixes.ts';
import { validate } from './validate.ts';
import type { Evidence } from './validate.ts';

const HISTORY = 200;

export interface Release {
  data: Dataset;
  fixes: Fixes;
  checks: Check[];
  history: ChangeEntry[];
  /** Differenze rispetto alla versione online. */
  latest: ChangeEntry | null;
  changed: boolean;
  dropped: FixResult['dropped'];
}

export function prepareRelease(
  official: Dataset,
  fixes: Fixes,
  previous: Dataset | null,
  history: ChangeEntry[],
  evidence: Omit<Evidence, 'previous'>,
): Release {
  const fixed = applyFixes(official, fixes);
  const changed = !previous || !sameContent(previous, fixed.data);
  const data = changed ? fixed.data : previous;
  const changes = previous && changed ? diffDatasets(previous, data) : [];
  const latest = changes.length ? { date: data.updatedAt.slice(0, 10), changes } : null;
  return {
    data,
    fixes: fixed.fixes,
    dropped: fixed.dropped,
    checks: validate(data, { ...evidence, previous }),
    history: latest ? [latest, ...history].slice(0, HISTORY) : history,
    latest,
    changed,
  };
}
