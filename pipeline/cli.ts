/**
 * Aggiornamento dei dati: `npm run aggiorna`.
 * Pubblica solo se i controlli passano; altrimenti lascia i dati come sono, annota il motivo ed esce con codice 2.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { buildDataset, sourcesFromUploads } from '../src/core/build.ts';
import { FILES, serialize } from '../src/core/files.ts';
import { withoutFixes } from '../src/core/fixes.ts';
import { prepareRelease } from '../src/core/publish.ts';
import { parseHemicycle } from '../src/core/sources/hemicycle.ts';
import { parseMemberships, parseRegistry } from '../src/core/sources/tables.ts';
import type { ChangeEntry, Dataset, Fixes, SeatMap, Verification } from '../src/core/types.ts';
import { isBlocked } from '../src/core/validate.ts';
import { collect } from './collect.ts';
import type { Collected } from './collect.ts';

const HELP = `Uso: npm run aggiorna -- [opzioni]
  --prova                 controlla senza scrivere nulla
  --forza                 pubblica anche se un controllo lo sconsiglia
  --cache CARTELLA        conserva i file scaricati e li riusa la volta dopo
  --anagrafica FILE       usa file scaricati a mano: risultato SPARQL in JSON o CSV
  --commissioni FILE      (facoltativo) commissioni, JSON o CSV
  --seggi FILE            (facoltativo) pagina camera.it/deputati salvata
  --radice CARTELLA       cartella del progetto (predefinita: quella corrente)`;

const { values: options } = parseArgs({
  options: {
    prova: { type: 'boolean' }, forza: { type: 'boolean' }, aiuto: { type: 'boolean', short: 'h' },
    cache: { type: 'string' }, anagrafica: { type: 'string' }, commissioni: { type: 'string' }, seggi: { type: 'string' },
    radice: { type: 'string', default: '.' },
  },
});

const path = (file: string) => join(options.radice, file);
const read = <T>(file: string): T | null => (existsSync(path(file)) ? (JSON.parse(readFileSync(path(file), 'utf8')) as T) : null);
const log = (message: string) => console.log(message);

/** Scrive solo se il contenuto cambia, e mai a metà. */
function write(file: string, value: unknown): void {
  const target = path(file);
  const text = serialize(value);
  if (existsSync(target) && readFileSync(target, 'utf8') === text) return;
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(`${target}.tmp`, text);
  renameSync(`${target}.tmp`, target);
  log(`  scritto ${file}`);
}

function fromFiles(previous: Dataset | null): Collected {
  if (!previous) throw new Error('Il caricamento a mano richiede un archivio esistente (elenco di gruppi e commissioni).');
  const text = (file: string) => readFileSync(file, 'utf8');
  const page = options.seggi ? parseHemicycle(text(options.seggi)) : undefined;
  const registry = parseRegistry(text(options.anagrafica!), page?.groups.length ? page.groups : previous.groups, previous.organs);
  const memberships = options.commissioni ? parseMemberships(text(options.commissioni), previous.organs) : undefined;
  return {
    sources: sourcesFromUploads(registry, memberships, page),
    organsKept: 0,
    confirmed: new Set(),
    status: [{ id: 'manuale', label: 'File caricati a mano', url: '', ok: true, detail: `${registry.length} deputati` }],
  };
}

async function main(): Promise<number> {
  if (options.aiuto) return log(HELP), 0;
  const now = new Date().toISOString();
  const published = read<Dataset>(FILES.data);
  const fixes = read<Fixes>(FILES.fixes) ?? {};
  const previousOfficial = published && withoutFixes(published, fixes);

  const { sources, roster, organsKept, confirmed, status } = options.anagrafica
    ? fromFiles(previousOfficial)
    : await collect(previousOfficial, { log, ...(options.cache && { cache: options.cache }) });

  const map = sources.page?.map ?? read<SeatMap>(FILES.map);
  const release = prepareRelease(
    buildDataset(sources, previousOfficial, now), fixes, published, read<ChangeEntry[]>(FILES.changes) ?? [],
    { map, organsKept, confirmed, ...(sources.page && { totals: sources.page.totals }), ...(roster && { roster }) },
  );

  log('\nControlli');
  const mark = { ok: '✓', avviso: '!', blocco: '✗' };
  for (const c of release.checks) log(`${mark[c.level]} ${c.title}: ${c.detail}`);
  for (const { id, field } of release.dropped) log(`  correzione non più necessaria: ${id}, ${field}`);
  log(release.latest ? `\n${release.latest.changes.length} cambiamenti` : '\nNessun cambiamento nei dati');
  for (const c of release.latest?.changes.slice(0, 40) ?? []) log(`  ${c.type}: ${c.name}${c.from ? ` da ${c.from}` : ''}${c.to ? ` a ${c.to}` : ''}`);

  if (isBlocked(release.checks) && !options.forza) {
    const verified = read<Verification>(FILES.verification);
    // Il motivo resta leggibile sul sito e nell'area di amministrazione.
    if (!options.prova && verified) {
      write(FILES.verification, { ...verified, stopped: { at: now, checks: release.checks, changes: release.latest?.changes ?? [] } } satisfies Verification);
    }
    console.error('\nAggiornamento fermato: restano online i dati precedenti. Usa --forza se hai verificato che i cambiamenti sono reali.');
    return 2;
  }
  if (options.prova) return 0;

  log('');
  write(FILES.data, release.data);
  write(FILES.fixes, release.fixes);
  write(FILES.changes, release.history);
  if (map) write(FILES.map, map);
  const verification: Verification = { checkedAt: now, sources: status, checks: release.checks };
  write(FILES.verification, verification);
  return 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(`\nAggiornamento non riuscito: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
