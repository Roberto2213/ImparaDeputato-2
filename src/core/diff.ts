import type { Change, Dataset, Deputy } from './types.ts';
import { longName } from './groups.ts';
import { organLabel } from './organs.ts';
import { fullName } from './text.ts';

/** Differenze tra due versioni dell'archivio, nell'ordine in cui interessano a chi studia. */
export function diffDatasets(before: Dataset, after: Dataset): Change[] {
  const old = new Map(before.deputies.map((d) => [d.id, d]));
  const groupName = (data: Dataset, id: string) => {
    const g = data.groups.find((x) => x.id === id);
    return g ? longName(g) : 'gruppo sconosciuto';
  };
  const organName = (data: Dataset, id: string) => organLabel(data.organs.find((o) => o.id === id)?.name ?? id);
  const seat = (d: Deputy) => (d.seat === null ? 'nessuno' : String(d.seat));
  const buckets: Record<Change['type'], Change[]> = { entra: [], cessa: [], gruppo: [], nome: [], seggio: [], organi: [] };

  for (const d of after.deputies) {
    const was = old.get(d.id);
    const who = { id: d.id, name: fullName(d) };
    if (d.active && !was?.active) {
      buckets.entra.push({ type: 'entra', ...who, to: groupName(after, d.group) });
      continue;
    }
    if (!d.active) {
      if (was?.active) buckets.cessa.push({ type: 'cessa', ...who, from: groupName(before, was.group) });
      continue;
    }
    if (!was) continue;
    if (was.group !== d.group) buckets.gruppo.push({ type: 'gruppo', ...who, from: groupName(before, was.group), to: groupName(after, d.group) });
    if (fullName(was) !== who.name) buckets.nome.push({ type: 'nome', ...who, from: fullName(was), to: who.name });
    if (was.seat !== d.seat) buckets.seggio.push({ type: 'seggio', ...who, from: seat(was), to: seat(d) });
    const left = was.organs.filter((m) => !d.organs.some((n) => n.o === m.o)).map((m) => organName(before, m.o));
    const joined = d.organs.filter((m) => !was.organs.some((n) => n.o === m.o)).map((m) => organName(after, m.o));
    if (left.length || joined.length) {
      buckets.organi.push({ type: 'organi', ...who, ...(left.length && { from: left.join('; ') }), ...(joined.length && { to: joined.join('; ') }) });
    }
  }
  return [...buckets.entra, ...buckets.cessa, ...buckets.gruppo, ...buckets.nome, ...buckets.seggio, ...buckets.organi];
}

/** Uguali a parte la data di aggiornamento. */
export const sameContent = (a: Dataset, b: Dataset): boolean =>
  JSON.stringify({ ...a, updatedAt: '' }) === JSON.stringify({ ...b, updatedAt: '' });
