import { readFileSync } from 'node:fs';
import type { Dataset, Deputy, Group, SeatMap } from '../../src/core/types.ts';

export const fixture = (name: string): string => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');

/** Generatore ripetibile: stesso seme, stessa sequenza. */
export function seeded(seed = 1): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

export const GROUPS: Group[] = [
  { id: '1', code: 'FDI', name: "Fratelli d'Italia", color: '#000099', mixed: false },
  { id: '2', code: 'PD-IDP', name: 'Partito Democratico - Italia Democratica e Progressista', color: '#cc0000', mixed: false },
  { id: '3', code: 'MISTO', name: 'MISTO', color: '#777777', mixed: true },
  { id: '4', code: 'MISTO-MIN.LING.', name: 'MISTO-Minoranze Linguistiche', color: '#777777', mixed: true },
];

export function deputy(id: number, extra: Partial<Deputy> = {}): Deputy {
  return {
    id: String(id), surname: `Cognome${id}`, name: `Nome${id}`, gender: id % 2 ? 'f' : 'm', group: id % 4 < 2 ? '1' : '2',
    active: true, constituency: 'Lazio 1 - P01', organs: [], seat: id, ...extra,
  };
}

export const dataset = (deputies: Deputy[], extra: Partial<Dataset> = {}): Dataset => ({
  schema: 1, legislature: 19, updatedAt: '2026-01-01T00:00:00.000Z', groups: GROUPS, organs: [], deputies, ...extra,
});

/** Mappa in fila: il seggio n sta a n×100. */
export const rowMap = (count: number): SeatMap => ({
  radius: 18, box: [0, 0, count * 100, 100], seats: Array.from({ length: count }, (_, i) => [i + 1, (i + 1) * 100, 50, 'S1']),
});
