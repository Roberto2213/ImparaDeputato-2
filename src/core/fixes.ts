/** Correzioni manuali: si sommano ai dati ufficiali e sopravvivono agli aggiornamenti automatici. */
import type { Dataset, Deputy, EditableField, FieldFix, Fixes } from './types.ts';

export const EDITABLE: EditableField[] = ['surname', 'name', 'gender', 'seat', 'group', 'active', 'constituency', 'organs', 'photo'];

export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function assign(d: Deputy, field: EditableField, value: unknown): void {
  if (value === undefined || value === null && field === 'photo') delete (d as Partial<Deputy>)[field];
  else (d as unknown as Record<string, unknown>)[field] = value;
}

/** Riporta i valori ufficiali al posto di quelli corretti. */
export function withoutFixes(data: Dataset, fixes: Fixes): Dataset {
  const givenBack = new Map(Object.values(fixes).flatMap(({ seat }) => (seat?.displaced ? [[seat.displaced, seat.value as number] as const] : [])));
  return {
    ...data,
    deputies: data.deputies.map((d) => {
      const { edited: _, ...rest } = d;
      const copy: Deputy = { ...rest, ...(givenBack.has(d.id) && { seat: givenBack.get(d.id)! }) };
      for (const [field, fix] of Object.entries(fixes[d.id] ?? {})) assign(copy, field as EditableField, fix.official);
      return copy;
    }),
  };
}

export interface FixResult {
  data: Dataset;
  fixes: Fixes;
  /** Correzioni non più necessarie: la Camera riporta lo stesso valore, oppure il deputato non esiste più. */
  dropped: { id: string; field: EditableField }[];
}

/** `data` deve contenere i soli valori ufficiali. */
export function applyFixes(data: Dataset, fixes: Fixes): FixResult {
  const kept: Fixes = {};
  const dropped: FixResult['dropped'] = [];
  const byId = new Map(data.deputies.map((d) => [d.id, { ...d }]));
  for (const [id, fields] of Object.entries(fixes)) {
    const deputy = byId.get(id);
    for (const [field, fix] of Object.entries(fields) as [EditableField, FieldFix][]) {
      const official = deputy?.[field] ?? null;
      if (!deputy || !EDITABLE.includes(field) || same(official, fix.value)) {
        dropped.push({ id, field });
        continue;
      }
      (kept[id] ??= {})[field] = { ...fix, official };
      assign(deputy, field, fix.value);
      deputy.edited = [...(deputy.edited ?? []), field];
    }
  }
  // Un seggio corretto a mano toglie il posto a chi lo occupava secondo la Camera.
  for (const id of Object.keys(kept)) {
    const deputy = byId.get(id)!;
    if (!kept[id]!.seat) continue;
    const { displaced: _, ...fix } = kept[id]!.seat;
    kept[id]!.seat = fix;
    const other = deputy.seat === null ? undefined : [...byId.values()].find((o) => o !== deputy && o.seat === deputy.seat && !kept[o.id]?.seat);
    if (!other) continue;
    other.seat = null;
    kept[id]!.seat = { ...fix, displaced: other.id };
  }
  return { data: { ...data, deputies: [...byId.values()] }, fixes: kept, dropped };
}

/** Aggiunge o toglie le correzioni di un deputato confrontando la scheda modificata con i valori ufficiali. */
export function editFixes(fixes: Fixes, official: Deputy, edited: Partial<Record<EditableField, unknown>>, at: string): Fixes {
  const { [official.id]: current = {}, ...others } = fixes;
  const next = { ...current };
  for (const [field, value] of Object.entries(edited) as [EditableField, unknown][]) {
    const officialValue = official[field] ?? null;
    if (same(officialValue, value)) delete next[field];
    else if (!next[field] || !same(next[field].value, value)) next[field] = { value, official: officialValue, at };
  }
  return Object.keys(next).length ? { ...others, [official.id]: next } : others;
}
