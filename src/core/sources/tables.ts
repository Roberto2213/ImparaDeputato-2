/** Elenchi in forma di tabella: servizio "elenco deputati" di camera.it e risultati delle query SPARQL (JSON o CSV). */
import { DataFormatError } from '../types.ts';
import type { Group, Organ, RawDeputy } from '../types.ts';
import { cleanGroupName, findGroup } from '../groups.ts';
import { fold, fullName } from '../text.ts';

type Row = Record<string, string>;

function parseCsv(source: string): Row[] {
  const header = source.slice(0, source.search(/\r?\n|$/));
  const separator = [';', '\t', ','].reduce((a, b) => (header.split(b).length > header.split(a).length ? b : a), ',');
  const rows: string[][] = [[]];
  let field = '';
  let quoted = false;
  for (let i = 0; i <= source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === undefined) throw new DataFormatError('Il CSV ha delle virgolette non chiuse.');
      if (ch === '"' && source[i + 1] === '"') (field += '"', i++);
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === separator || ch === '\n' || ch === undefined) {
      rows.at(-1)!.push(field.trim());
      field = '';
      if (ch === '\n') rows.push([]);
    } else if (ch !== '\r') field += ch;
  }
  const [names, ...body] = rows.filter((r) => r.some(Boolean));
  return body.map((r) => Object.fromEntries((names ?? []).map((n, i) => [n, r[i] ?? ''])));
}

/** Legge JSON SPARQL (`results.bindings`), una lista JSON semplice, oppure CSV/TSV. */
export function readRows(source: string): Row[] {
  const text = source.replace(/^\uFEFF/, '').trimStart();
  if (!/^[[{]/.test(text)) return parseCsv(text);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new DataFormatError('Il file non è un JSON valido.');
  }
  const bindings = Array.isArray(data) ? data : (data as { results?: { bindings?: unknown } }).results?.bindings;
  if (!Array.isArray(bindings)) throw new DataFormatError('Il JSON non è il risultato di una query SPARQL (manca "results.bindings").');
  return bindings.filter((b): b is Record<string, unknown> => !!b && typeof b === 'object').map((b) =>
    Object.fromEntries(Object.entries(b).map(([k, v]) => {
      const value = v && typeof v === 'object' ? (v as { value?: unknown }).value : v;
      return [k, value == null ? '' : String(value).trim()];
    })));
}

const personId = (row: Row): string => {
  for (const uri of [row['persona'], row['d']]) {
    const m = /[/#][pd](\d{3,})(?:_\d+)?\/?$/.exec(uri ?? '');
    if (m) return m[1]!;
  }
  return '';
};

/** Anagrafica scaricata a mano: una riga per deputato, ripetuta se ci sono più commissioni. */
export function parseRegistry(source: string, groups: Group[], organs: Organ[]): RawDeputy[] {
  const rows = readRows(source);
  if (!rows.some((r) => 'cognome' in r && 'nome' in r)) {
    throw new DataFormatError('File anagrafica non riconosciuto: servono le colonne "cognome" e "nome".');
  }
  const people = new Map<string, RawDeputy>();
  for (const row of rows) {
    const who = { surname: row['cognome'] ?? '', name: row['nome'] ?? '' };
    if (!who.surname && !who.name) continue;
    const id = personId(row);
    if (!id) throw new DataFormatError(`Manca l'identificativo (colonna "persona") per ${fullName(who)}.`);
    const known = people.get(id);
    const group = findGroup(groups, row['nomeGruppo'] ?? '')?.id;
    if (!known) {
      people.set(id, {
        id, ...who,
        gender: /^f/i.test(row['genere'] ?? '') ? 'f' : 'm',
        ...(group && { group }),
        ...(row['collegio'] && { constituency: row['collegio'] }),
      });
    }
    const organ = organByName(organs, row['commissione'] ?? '');
    const target = people.get(id)!;
    if (organ && !target.organs?.some((m) => m.o === organ.id)) (target.organs ??= []).push({ o: organ.id });
  }
  if (!people.size) throw new DataFormatError('Nel file anagrafica non c’è nessun deputato.');
  return [...people.values()];
}

function organByName(organs: Organ[], name: string): Organ | undefined {
  const key = fold(name).replace(/\s+/g, ' ').trim();
  return key ? organs.find((o) => fold(o.name).replace(/\s+/g, ' ') === key) : undefined;
}

export interface MembershipTable {
  /** persona → organi. */
  byPerson: Map<string, string[]>;
  unknownOrgans: string[];
}

export function parseMemberships(source: string, organs: Organ[]): MembershipTable {
  const byPerson = new Map<string, string[]>();
  const unknown = new Set<string>();
  for (const row of readRows(source)) {
    const id = personId(row);
    const name = row['commissione'] ?? '';
    if (!id || !name) continue;
    const organ = organByName(organs, name);
    if (!organ) unknown.add(name);
    else byPerson.set(id, [...new Set([...(byPerson.get(id) ?? []), organ.id])]);
  }
  if (!byPerson.size) throw new DataFormatError('File commissioni non riconosciuto: servono le colonne "persona" e "commissione".');
  return { byPerson, unknownOrgans: [...unknown] };
}

export interface RosterRow {
  surname: string;
  name: string;
  group: string;
  ended: boolean;
}

/** Servizio `ws/elenco_deputati`: non ha gli id, serve solo come controprova. */
export function parseRoster(source: string): RosterRow[] {
  let data: unknown;
  try {
    data = JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch {
    throw new DataFormatError("L'elenco dei deputati non è un JSON valido.");
  }
  const list = Array.isArray(data) ? data : (data as { deputati?: unknown }).deputati;
  if (!Array.isArray(list)) throw new DataFormatError("L'elenco dei deputati ha un formato inatteso.");
  return (list as Record<string, unknown>[]).map((r) => ({
    surname: String(r['cognome'] ?? '').trim(),
    name: String(r['nome'] ?? '').trim(),
    group: cleanGroupName(String(r['gruppo'] ?? '')),
    ended: Boolean(r['data_cessazione']),
  })).filter((r) => r.surname);
}
