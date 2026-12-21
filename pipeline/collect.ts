/** Raccoglie tutte le fonti ufficiali. Solo la pagina dell'emiciclo è indispensabile. */
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEGISLATURE } from '../src/core/types.ts';
import type { Dataset, SourceStatus } from '../src/core/types.ts';
import type { Sources } from '../src/core/build.ts';
import { disputedGroups, seatEntriesById } from '../src/core/build.ts';
import { parseDeputyPage } from '../src/core/sources/deputyPage.ts';
import type { DeputyPage } from '../src/core/sources/deputyPage.ts';
import * as dumps from '../src/core/sources/dumps.ts';
import { parseHemicycle } from '../src/core/sources/hemicycle.ts';
import { parseOrganPage } from '../src/core/sources/organPage.ts';
import type { OrganMember } from '../src/core/sources/organPage.ts';
import { parseRoster } from '../src/core/sources/tables.ts';
import type { RosterRow } from '../src/core/sources/tables.ts';
import { download, inSequence, unzipFirst } from './net.ts';

const PAGE = 'https://www.camera.it/deputati/';
const ROSTER = `https://www.camera.it/deputati/ws/elenco_deputati?_format=json&leg=${LEGISLATURE}`;
const dumpUrl = (name: string) => `https://dati.camera.it/ocd/dump/${name}-${LEGISLATURE}.rdf.zip`;
const organUrl = (id: string) => `https://www.camera.it/leg${LEGISLATURE}/99?shadow_organo_parlamentare=${id}`;
const deputyUrl = (id: string) => `https://www.camera.it/deputati/elenco/${LEGISLATURE}-${id}`;
const PAUSE = 700;

export interface Collected {
  sources: Sources;
  roster?: RosterRow[];
  organsKept: number;
  /** Deputati il cui gruppo è stato riscontrato sulla scheda personale. */
  confirmed: Set<string>;
  status: SourceStatus[];
}

export interface CollectOptions {
  /** Cartella in cui conservare i file scaricati; se ci sono già, non vengono riscaricati. */
  cache?: string;
  log: (message: string) => void;
}

export async function collect(previous: Dataset | null, { cache, log }: CollectOptions): Promise<Collected> {
  if (cache) mkdirSync(cache, { recursive: true });
  const status: SourceStatus[] = [];

  const get = async (name: string, url: string): Promise<Buffer> => {
    const file = cache && join(cache, name);
    if (file && existsSync(file)) return readFileSync(file);
    const body = await download(url);
    if (file) writeFileSync(file, body);
    return body;
  };
  /** Scarica e legge una fonte facoltativa: se manca lo annota e prosegue. */
  const source = async <T>(id: string, label: string, url: string, name: string, read: (body: Buffer) => T, describe: (value: T) => string): Promise<T | undefined> => {
    try {
      const value = read(await get(name, url));
      status.push({ id, label, url, ok: true, detail: describe(value) });
      log(`✓ ${label}: ${describe(value)}`);
      return value;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      status.push({ id, label, url, ok: false, detail: `${detail}. Restano i dati precedenti.` });
      log(`✗ ${label}: ${detail}`);
      return undefined;
    }
  };
  const dump = <T extends { size: number } | { length: number }>(name: string, label: string, read: (text: string) => T, unit: string) =>
    source(name, label, dumpUrl(name), `${name}.zip`, (b) => {
      const value = read(unzipFirst(b));
      if (!('size' in value ? value.size : value.length)) throw new Error('nessun dato riconosciuto');
      return value;
    }, (v) => `${'size' in v ? v.size : v.length} ${unit}`);

  const page = await source('emiciclo', "Pagina dell'emiciclo", PAGE, 'emiciclo.html',
    (b) => parseHemicycle(b.toString('utf8')), (p) => `${p.entries.length} deputati al loro posto, ${p.groups.length} gruppi e componenti`);
  if (!page) throw new Error("Senza la pagina dell'emiciclo non si può aggiornare.");

  const [people, mandates, elections, organs, offices, groupRoles, roster] = await Promise.all([
    dump('deputato', 'Dataset deputati', dumps.parsePeople, 'persone'),
    source('mandatoCamera', 'Dataset mandati', dumpUrl('mandatoCamera'), 'mandatoCamera.zip', (b) => {
      const value = dumps.parseMandates(unzipFirst(b));
      if (!value.active.size) throw new Error('nessun dato riconosciuto');
      return value;
    }, (m) => `${m.active.size} in corso, ${m.ended.size} terminati`),
    dump('elezione', 'Dataset elezioni', dumps.parseElections, 'collegi'),
    dump('organo', 'Dataset organi', dumps.parseOrgans, 'organi attivi'),
    dump('ufficioParlamentare', 'Dataset uffici', dumps.parseOffices, 'cariche in corso'),
    dump('incarico', 'Dataset incarichi nei gruppi', dumps.parseGroupRoles, 'incarichi in corso'),
    source('elenco', 'Elenco dei deputati', ROSTER, 'elenco.json', (b) => parseRoster(b.toString('utf8')), (r) => `${r.filter((x) => !x.ended).length} deputati in carica`),
  ]);

  // Pagine ufficiali delle commissioni: componenti e funzioni, con l'id di ogni deputato.
  const organList = organs ?? previous?.organs ?? [];
  const organMembers = new Map<string, OrganMember[] | null>();
  log(`… pagine di ${organList.length} organi`);
  await inSequence(organList, cache && existsSync(join(cache, `organo-${organList[0]?.id}.html`)) ? 0 : PAUSE, async (organ) => {
    try {
      const members = parseOrganPage((await get(`organo-${organ.id}.html`, organUrl(organ.id))).toString('utf8'));
      // Gli organi senza componenti non hanno la sezione: è un problema solo se prima qualcuno c'era.
      const hadMembers = previous?.deputies.some((d) => d.organs.some((m) => m.o === organ.id));
      organMembers.set(organ.id, members ?? (hadMembers ? null : []));
    } catch {
      organMembers.set(organ.id, null);
    }
  });
  const organsKept = [...organMembers.values()].filter((m) => m === null).length;
  status.push({
    id: 'commissioni', label: 'Pagine delle commissioni', url: `https://www.camera.it/leg${LEGISLATURE}/28`, ok: organsKept < organMembers.size,
    detail: `${organMembers.size - organsKept} lette su ${organMembers.size}`,
  });
  log(`✓ Pagine delle commissioni: ${organMembers.size - organsKept} su ${organMembers.size}`);

  // Scheda personale per chi non è nella pagina dell'emiciclo, per i gruppi discordi tra le fonti
  // e per i cessati di cui non si conosce il gruppo.
  const disputed = roster ? disputedGroups(page, roster) : [];
  const seated = seatEntriesById(page, people ?? []);
  const known = new Map(previous?.deputies.map((d) => [d.id, d]));
  const toRead = [...new Set([
    ...disputed,
    ...[...(mandates?.active ?? [])].filter((id) => !seated.has(id)),
    ...[...(mandates?.ended.keys() ?? [])].filter((id) => !known.get(id)?.group),
    ...[...seated.keys()].filter((id) => !elections?.has(id) && !known.get(id)?.constituency),
  ])];
  const deputyPages = new Map<string, DeputyPage>();
  await inSequence(toRead, cache ? 0 : PAUSE, async (id) => {
    try {
      const parsed = parseDeputyPage((await get(`scheda-${id}.html`, deputyUrl(id))).toString('utf8'), id);
      if (parsed) deputyPages.set(id, parsed);
    } catch {
      /* resta ciò che dicono le altre fonti */
    }
  });
  if (toRead.length) {
    status.push({ id: 'schede', label: 'Schede personali', url: 'https://www.camera.it/deputati/elenco', ok: deputyPages.size === toRead.length, detail: `${deputyPages.size} lette su ${toRead.length}` });
    log(`✓ Schede personali: ${deputyPages.size} su ${toRead.length}`);
  }

  return {
    sources: {
      page, organMembers, deputyPages,
      ...(people && { people }), ...(mandates && { mandates }), ...(elections && { elections }),
      ...(organs && { organs }), ...(offices && { offices }), ...(groupRoles && { groupRoles }),
    },
    ...(roster && { roster }),
    organsKept,
    confirmed: new Set(disputed.filter((id) => deputyPages.get(id)?.groupName)),
    status,
  };
}
