/** Dataset aperti in formato N-Triples di dati.camera.it: anagrafica, mandati, elezioni, organi e incarichi. */
import type { Gender, Organ } from '../types.ts';
import { DataFormatError } from '../types.ts';
import { organKind, roleLabel } from '../organs.ts';

const TRIPLE = /^<([^>]*)>\s+<([^>]*)>\s+(?:<([^>]*)>|"((?:[^"\\]|\\.)*)"\S*|(_:\S+))\s*\.\s*$/;
const ESCAPES: Record<string, string> = { t: '\t', n: '\n', r: '\r', b: '\b', f: '\f' };

const unescapeLiteral = (s: string): string =>
  s.replace(/\\(u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/g, (_, c: string) =>
    c.length > 1 ? String.fromCodePoint(parseInt(c.slice(1), 16)) : (ESCAPES[c] ?? c));

type Props = Map<string, string[]>;

/** Raggruppa le triple per soggetto; di predicati e soggetti resta solo l'ultima parte dell'indirizzo. */
export function indexTriples(source: string): Map<string, Props> {
  const local = (uri: string) => uri.slice(Math.max(uri.lastIndexOf('/'), uri.lastIndexOf('#')) + 1);
  const subjects = new Map<string, Props>();
  for (const line of source.split('\n')) {
    const m = TRIPLE.exec(line);
    if (!m || m[5]) continue;
    const subject = local(m[1]!);
    let props = subjects.get(subject);
    if (!props) subjects.set(subject, (props = new Map()));
    const value = m[3] !== undefined ? local(m[3]) : unescapeLiteral(m[4]!);
    const key = local(m[2]!);
    const list = props.get(key);
    if (list) list.push(value);
    else props.set(key, [value]);
  }
  if (!subjects.size) throw new DataFormatError('Il dataset non contiene triple leggibili.');
  return subjects;
}

const first = (props: Props, key: string): string => props.get(key)?.[0]?.trim() ?? '';
const isoDate = (d: string): string | undefined => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : undefined);
const personOf = (uri: string): string => /^d(\d+)_/.exec(uri)?.[1] ?? '';

export interface DumpPerson {
  id: string;
  surname: string;
  name: string;
  gender: Gender;
}

export function parsePeople(source: string): DumpPerson[] {
  return [...indexTriples(source)].flatMap(([subject, p]) => {
    const id = personOf(subject);
    const surname = first(p, 'surname');
    return id && surname
      ? [{ id, surname, name: first(p, 'firstName'), gender: first(p, 'gender').startsWith('f') ? 'f' as const : 'm' as const }]
      : [];
  });
}

export interface Mandates {
  active: Set<string>;
  /** id → data di fine mandato, solo per chi non ha un altro mandato in corso. */
  ended: Map<string, string>;
}

export function parseMandates(source: string): Mandates {
  const active = new Set<string>();
  const ended = new Map<string, string>();
  for (const [subject, p] of indexTriples(source)) {
    const id = /^mc\d+_(\d+)_/.exec(subject)?.[1];
    if (!id) continue;
    const end = isoDate(first(p, 'endDate'));
    if (end) ended.set(id, end);
    else active.add(id);
  }
  for (const id of active) ended.delete(id);
  return { active, ended };
}

/** id → collegio. Per gli eletti nell'uninominale vale quel collegio, non il plurinominale che lo contiene. */
export function parseElections(source: string): Map<string, string> {
  return new Map([...indexTriples(source)].flatMap(([subject, p]) => {
    const id = /^e\d+_(\d+)_/.exec(subject)?.[1];
    const place = first(p, 'spatial') || first(p, 'coverage');
    return id && place ? [[id, place] as const] : [];
  }));
}

export function parseOrgans(source: string): Organ[] {
  return [...indexTriples(source)].flatMap(([subject, p]) => {
    const id = /^o\d+_(\d+)$/.exec(subject)?.[1];
    const name = first(p, 'title').replace(/\s+/g, ' ');
    if (!id || !name || p.has('endDate')) return [];
    const type = p.get('type')?.find((t) => t !== 'organo') ?? '';
    return [{ id, name, kind: organKind(name, type) }];
  });
}

/** `persona:organo` → carica in corso. */
export function parseOffices(source: string): Map<string, string> {
  return new Map([...indexTriples(source)].flatMap(([, p]) => {
    const person = personOf(first(p, 'rif_deputato'));
    const organ = /^o\d+_(\d+)$/.exec(first(p, 'rif_organo'))?.[1];
    return person && organ && !p.has('endDate') ? [[`${person}:${organ}`, roleLabel(first(p, 'carica'))] as const] : [];
  }));
}

const GROUP_ROLE_RANK = [/^PRESIDENTE/, /VICARIO/, /^VICEPRESIDENTE/, /^RAPPRESENTANTE/, /^SEGRETARIO/, /^TESORIERE/, /^DELEGATO/];

/** persona → carica più importante in corso nel gruppo. */
export function parseGroupRoles(source: string): Map<string, string> {
  const best = new Map<string, { rank: number; role: string }>();
  for (const [, p] of indexTriples(source)) {
    const person = personOf(first(p, 'rif_deputato'));
    const role = first(p, 'ruolo');
    if (!person || !role || p.has('endDate')) continue;
    const found = GROUP_ROLE_RANK.findIndex((r) => r.test(role));
    const rank = found < 0 ? GROUP_ROLE_RANK.length : found;
    if (rank < (best.get(person)?.rank ?? Infinity)) best.set(person, { rank, role: roleLabel(role) });
  }
  return new Map([...best].map(([id, { role }]) => [id, role]));
}
