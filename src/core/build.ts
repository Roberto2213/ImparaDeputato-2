/** Unione delle fonti in un unico archivio. Una fonte assente non cancella ciò che si sapeva già. */
import { DATA_SCHEMA, LEGISLATURE } from './types.ts';
import type { Dataset, Deputy, Gender, Membership, Organ, RawDeputy } from './types.ts';
import { findGroup } from './groups.ts';
import { matchByName } from './matching.ts';
import { sortOrgans } from './organs.ts';
import { fold, properCase, tokens } from './text.ts';
import type { DeputyPage } from './sources/deputyPage.ts';
import type { DumpPerson, Mandates } from './sources/dumps.ts';
import type { HemicyclePage, SeatEntry } from './sources/hemicycle.ts';
import type { OrganMember } from './sources/organPage.ts';
import type { MembershipTable, RosterRow } from './sources/tables.ts';

export interface Sources {
  page?: HemicyclePage;
  people?: DumpPerson[];
  mandates?: Mandates;
  elections?: Map<string, string>;
  organs?: Organ[];
  /** organo → componenti; `null` se la pagina di quell'organo non è leggibile. */
  organMembers?: Map<string, OrganMember[] | null>;
  offices?: Map<string, string>;
  groupRoles?: Map<string, string>;
  deputyPages?: Map<string, DeputyPage>;
  /** Gruppi dell'anagrafica caricata a mano. */
  registryGroups?: Map<string, string>;
}

/** Deputati il cui gruppo sul seggio non coincide con quello dell'elenco: vanno verificati uno per uno. */
export function disputedGroups(page: HemicyclePage, roster: RosterRow[]): string[] {
  const entries = page.entries.filter((e) => e.id && e.surname && e.groupId);
  const people = entries.map((e) => ({ surname: e.surname!, name: e.name ?? '', entry: e }));
  return [...matchByName(roster.filter((r) => !r.ended), (r) => `${r.surname} ${r.name}`, people)].flatMap(([row, { entry }]) => {
    const own = page.groups.find((g) => g.id === entry.groupId);
    const other = findGroup(page.groups, row.group);
    return own && other && own.id !== other.id ? [entry.id!] : [];
  });
}

/** Dove siede ogni deputato: per id quando c'è, altrimenti per nome. */
export function seatEntriesById(page: HemicyclePage, people: { id: string; surname: string; name: string }[]): Map<string, SeatEntry> {
  const withId = page.entries.filter((e) => e.id);
  const byId = new Map(withId.map((e) => [e.id!, e]));
  const rest = page.entries.filter((e) => !e.id);
  const free = people.filter((p) => !byId.has(p.id));
  for (const [entry, person] of matchByName(rest, (e) => e.label, free)) byId.set(person.id, entry);
  return byId;
}

/** Il sesso manca solo se la persona non è ancora nei dataset: si deduce da chi ha lo stesso nome. */
function guessGender(name: string, people: { name: string; gender: Gender }[]): Gender {
  const firstName = tokens(name)[0];
  const same = people.filter((p) => tokens(p.name)[0] === firstName);
  if (same.length) return same.filter((p) => p.gender === 'f').length * 2 > same.length ? 'f' : 'm';
  return fold(name).endsWith('a') ? 'f' : 'm';
}

function membershipsOf(id: string, sources: Sources, before: Deputy | undefined, organs: Map<string, Organ>): Membership[] {
  const { organMembers, offices } = sources;
  if (!organMembers?.size) return before?.organs ?? [];
  const result: Membership[] = [];
  for (const [organ, members] of organMembers) {
    if (!organs.has(organ)) continue;
    if (members === null) {
      const kept = before?.organs.find((m) => m.o === organ);
      if (kept) result.push(kept);
      continue;
    }
    const member = members.find((m) => m.id === id);
    if (!member) continue;
    const role = member.role ?? offices?.get(`${id}:${organ}`);
    result.push({ o: organ, ...(role && { r: role }) });
  }
  return result;
}

const clean = (text: string | undefined): string => (text ?? '').replace(/\s+/g, ' ').trim();

export function buildDataset(sources: Sources, previous: Dataset | null, now: string): Dataset {
  const { page, people = [], mandates, elections, deputyPages, groupRoles, registryGroups } = sources;
  const groups = page?.groups.length ? page.groups : (previous?.groups ?? []);
  const organList = sources.organs?.length ? sources.organs : (previous?.organs ?? []);
  const organs = new Map(organList.map((o) => [o.id, o]));
  const before = new Map(previous?.deputies.map((d) => [d.id, d]));
  const person = new Map(people.map((p) => [p.id, p]));
  const seated = page ? seatEntriesById(page, people.length ? people : [...before.values()].filter((d) => d.active)) : null;

  // In carica: chi ha un posto in Aula, più chi ha un mandato in corso (il Presidente non è nell'elenco dei posti).
  const activeIds = new Set(seated?.keys());
  const mandateIds = mandates ? mandates.active : people.length ? person.keys() : [...before.values()].filter((d) => d.active).map((d) => d.id);
  for (const id of mandateIds) if (deputyPages?.get(id)?.active !== false) activeIds.add(id);

  const groupOf = (id: string): string => {
    const entry = seated?.get(id);
    const named = deputyPages?.get(id)?.groupName;
    return (
      // La scheda personale riporta le date di adesione: quando è stata letta, decide lei.
      (named ? findGroup(groups, named)?.id : undefined) ??
      (entry?.groupId && groups.some((g) => g.id === entry.groupId) ? entry.groupId : undefined) ??
      registryGroups?.get(id) ??
      (entry?.groupCode ? findGroup(groups, entry.groupCode)?.id : undefined) ??
      before.get(id)?.group ??
      ''
    );
  };

  const base = (id: string) => {
    const entry = seated?.get(id);
    const known = person.get(id);
    const old = before.get(id);
    const named = entry?.surname ? { surname: entry.surname, name: entry.name ?? '' } : (known ?? old);
    const fallback = deputyPages?.get(id)?.fullName ?? entry?.label ?? id;
    const name = properCase(named?.name ?? '');
    return {
      id,
      surname: properCase(named?.surname ?? fallback),
      name,
      gender: known?.gender ?? old?.gender ?? guessGender(name, people),
      group: groupOf(id),
      constituency: properCase(clean(elections?.get(id) ?? deputyPages?.get(id)?.constituency ?? old?.constituency)),
    };
  };

  const deputies: Deputy[] = [...activeIds].map((id) => {
    const role = groupRoles ? groupRoles.get(id) : before.get(id)?.groupRole;
    return {
      ...base(id),
      ...(role && { groupRole: role }),
      active: true,
      organs: membershipsOf(id, sources, before.get(id), organs),
      seat: seated ? (seated.get(id)?.seat ?? null) : (before.get(id)?.seat ?? null),
    };
  });

  const ceasedIds = new Set([...(mandates?.ended.keys() ?? []), ...before.keys()].filter((id) => !activeIds.has(id)));
  for (const id of ceasedIds) {
    const endedOn = mandates?.ended.get(id) ?? before.get(id)?.endedOn;
    deputies.push({ ...base(id), active: false, ...(endedOn && { endedOn }), organs: [], seat: null });
  }

  const usedOrgans = new Set(deputies.flatMap((d) => d.organs.map((m) => m.o)));
  const sortedOrgans = sortOrgans(organList.filter((o) => usedOrgans.has(o.id)));
  const rank = new Map(sortedOrgans.map((o, i) => [o.id, i]));
  for (const d of deputies) d.organs = [...d.organs].sort((a, b) => rank.get(a.o)! - rank.get(b.o)!);
  deputies.sort((a, b) =>
    Number(b.active) - Number(a.active) || a.surname.localeCompare(b.surname, 'it') || a.name.localeCompare(b.name, 'it'));

  return { schema: DATA_SCHEMA, legislature: LEGISLATURE, updatedAt: now, groups, organs: sortedOrgans, deputies };
}

/** Fonti equivalenti a partire dai file che l'amministratore carica a mano. */
export function sourcesFromUploads(registry: RawDeputy[], memberships?: MembershipTable, page?: HemicyclePage): Sources {
  const byOrgan = new Map<string, OrganMember[]>();
  const add = (organ: string, id: string) => byOrgan.set(organ, [...(byOrgan.get(organ) ?? []), { id }]);
  for (const d of registry) d.organs?.forEach((m) => add(m.o, d.id));
  memberships?.byPerson.forEach((organs, id) => organs.forEach((o) => add(o, id)));
  return {
    people: registry,
    mandates: { active: new Set(registry.map((d) => d.id)), ended: new Map() },
    elections: new Map(registry.flatMap((d) => (d.constituency ? [[d.id, d.constituency] as const] : []))),
    registryGroups: new Map(registry.flatMap((d) => (d.group ? [[d.id, d.group] as const] : []))),
    ...(byOrgan.size && { organMembers: byOrgan }),
    ...(page && { page }),
  };
}
