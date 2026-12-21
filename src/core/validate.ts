/**
 * Controlli prima di pubblicare. Un controllo "blocco" ferma l'aggiornamento e lascia online i dati precedenti;
 * un "avviso" pubblica ma resta visibile nella pagina Dati.
 */
import type { Check, CheckLevel, Dataset, SeatMap } from './types.ts';
import { findGroup, familyOf } from './groups.ts';
import { matchByName } from './matching.ts';
import { fold, fullName, properCase } from './text.ts';
import type { OfficialTotals } from './sources/hemicycle.ts';
import type { RosterRow } from './sources/tables.ts';

export interface Evidence {
  previous: Dataset | null;
  map: SeatMap | null;
  totals?: OfficialTotals | null;
  roster?: RosterRow[];
  /** Deputati il cui gruppo è stato confermato sulla scheda personale. */
  confirmed?: Set<string>;
  /** Organi la cui pagina non è stata letta in questo aggiornamento. */
  organsKept?: number;
}

const MAX_DEPUTIES = 400;
const list = (names: string[], max = 6): string =>
  names.slice(0, max).join(', ') + (names.length > max ? ` e altri ${names.length - max}` : '');

export function validate(data: Dataset, evidence: Evidence): Check[] {
  const checks: Check[] = [];
  const add = (id: string, title: string, level: CheckLevel, detail: string) => checks.push({ id, level, title, detail });
  const active = data.deputies.filter((d) => d.active);
  const { previous, map, totals, roster, organsKept, confirmed } = evidence;

  // Numero di deputati
  const official = totals ? totals.women + totals.men : null;
  const plausible = active.length <= MAX_DEPUTIES && active.length >= MAX_DEPUTIES - 20;
  const gap = official === null ? 0 : Math.abs(official - active.length);
  add('totale', 'Deputati in carica', !plausible || gap > 3 ? 'blocco' : gap ? 'avviso' : 'ok',
    official === null ? `${active.length} in archivio; il totale ufficiale non era leggibile.`
      : `${active.length} in archivio, ${official} secondo il conteggio della Camera.`);

  if (totals) {
    const women = active.filter((d) => d.gender === 'f').length;
    const off = Math.abs(women - totals.women);
    add('genere', 'Donne e uomini', off > 5 ? 'blocco' : off || gap ? 'avviso' : 'ok',
      `${women} donne e ${active.length - women} uomini; la Camera ne conta ${totals.women} e ${totals.men}.`);
    const regionOf = (text: string) => fold(text).replace(/\s*\d*\s*-\s*[pu]\d+.*$/, '').replace(/[^a-z]/g, '').replace(/sudtirol$/, '');
    const counted = new Map<string, number>();
    const expected = new Map(Object.entries(totals.byRegion).map(([k, v]) => [regionOf(k), v]));
    const label = new Map(Object.keys(totals.byRegion).map((k) => [regionOf(k), properCase(k)]));
    for (const d of active) {
      const key = regionOf(d.constituency);
      const region = expected.has(key) ? key : /^(europa|america|africa)/.test(key) ? 'estero' : key;
      counted.set(region, (counted.get(region) ?? 0) + 1);
    }
    const differences = [...expected].map(([k, v]) => ({ k, v, own: counted.get(k) ?? 0 })).filter(({ v, own }) => own !== v);
    const wrong = differences.map(({ k, v, own }) => `${label.get(k)} ${own} invece di ${v}`);
    // La tabella per regione della Camera a volte non comprende tutti i deputati che lei stessa conta.
    const uncounted = totals.women + totals.men - [...expected.values()].reduce((a, b) => a + b, 0);
    const explained = uncounted > 0 && differences.every(({ v, own }) => own > v) && differences.reduce((s, { v, own }) => s + own - v, 0) === uncounted;
    if (expected.size) {
      add('regioni', 'Luogo di elezione', wrong.length && !explained ? 'avviso' : 'ok',
        !wrong.length ? `I conteggi di tutte le ${expected.size} aree coincidono con quelli della Camera.`
          : explained ? `La tabella della Camera ne colloca ${totals.women + totals.men - uncounted} su ${totals.women + totals.men}; i ${uncounted} mancanti sono in archivio (${list(differences.map(({ k }) => label.get(k)!))}).`
            : `Non tornano: ${list(wrong)}.`);
    }
  }

  // Coerenza interna
  const ids = new Set(data.deputies.map((d) => d.id));
  const incomplete = active.filter((d) => !d.surname || !d.name || !/^\d+$/.test(d.id));
  add('identita', 'Identità', ids.size !== data.deputies.length || incomplete.length ? 'blocco' : 'ok',
    incomplete.length ? `Nome o identificativo mancante per ${list(incomplete.map(fullName))}.` : 'Ogni deputato ha un identificativo unico, un nome e un cognome.');

  const groupIds = new Set(data.groups.map((g) => g.id));
  const noGroup = active.filter((d) => !groupIds.has(d.group));
  add('gruppi', 'Gruppo di ogni deputato', noGroup.length ? 'blocco' : 'ok',
    noGroup.length ? `Gruppo sconosciuto per ${list(noGroup.map(fullName))}.` : 'Tutti i deputati in carica hanno un gruppo riconosciuto.');

  if (roster?.length) {
    const rows = roster.filter((r) => !r.ended);
    const matched = matchByName(rows, (r) => `${r.surname} ${r.name}`, active);
    const wrong: string[] = [];
    const settled: string[] = [];
    const rowName = new Map<object, string>();
    for (const [row, d] of matched) {
      rowName.set(d, row.group);
      const other = findGroup(data.groups, row.group);
      const own = data.groups.find((g) => g.id === d.group);
      if (d.edited?.includes('group') || !other || !own) continue;
      if (familyOf(other) !== familyOf(own)) (confirmed?.has(d.id) ? settled : wrong).push(`${fullName(d)} (${row.group})`);
    }
    const missing = active.filter((d) => !rowName.has(d)).map(fullName);
    const detail = [
      `${matched.size - wrong.length - settled.length} gruppi su ${matched.size} coincidono con l'elenco dei deputati della Camera.`,
      settled.length && `Lì risultano ancora nel gruppo precedente, ma la scheda personale dà ragione all'archivio: ${list(settled)}.`,
      wrong.length && `Discordi e non verificati: ${list(wrong)}.`,
      missing.length && `Non presenti in quell'elenco: ${list(missing)}.`,
    ].filter(Boolean).join(' ');
    add('controprova', 'Controprova sui gruppi', wrong.length > 20 || matched.size < rows.length * 0.9 ? 'blocco' : wrong.length ? 'avviso' : 'ok', detail);
  }

  // Seggi
  const seatIds = map && new Set(map.seats.map((s) => s[0]));
  const seated = active.filter((d) => d.seat !== null);
  const duplicated = [...Map.groupBy(seated, (d) => d.seat)].filter(([, ds]) => ds.length > 1);
  const offMap = seatIds ? seated.filter((d) => !seatIds.has(d.seat!)) : [];
  const unseated = active.filter((d) => d.seat === null).map(fullName);
  add('seggi', 'Seggi', duplicated.length || offMap.length || unseated.length > 40 ? 'blocco' : unseated.length > 3 ? 'avviso' : 'ok', [
    `${seated.length} deputati hanno un seggio, tutti diversi.`,
    duplicated.length && `Seggi doppi: ${list(duplicated.map(([s]) => String(s)))}.`,
    offMap.length && `Seggi fuori dalla mappa: ${list(offMap.map((d) => String(d.seat)))}.`,
    unseated.length && `Senza seggio nella pagina della Camera: ${list(unseated)}.`,
  ].filter(Boolean).join(' '));

  // Commissioni
  const permanent = data.organs.filter((o) => o.kind === 'permanente');
  const sizes = permanent.map((o) => active.filter((d) => d.organs.some((m) => m.o === o.id)).length);
  const odd = permanent.filter((_, i) => sizes[i]! < 15 || sizes[i]! > 50);
  add('commissioni', 'Commissioni', permanent.length !== 14 || odd.length ? 'blocco' : organsKept ? 'avviso' : 'ok',
    `${permanent.length} commissioni permanenti, da ${Math.min(...sizes)} a ${Math.max(...sizes)} componenti; ${data.organs.length} organi in tutto.` +
    (organsKept ? ` ${organsKept} pagine non lette: per quegli organi restano i dati precedenti.` : ''));

  // Cambiamenti anomali rispetto alla versione online
  if (previous) {
    const old = new Map(previous.deputies.map((d) => [d.id, d]));
    const moved = active.filter((d) => old.get(d.id)?.active && old.get(d.id)!.group !== d.group).length;
    const turnover = active.filter((d) => !old.get(d.id)?.active).length + previous.deputies.filter((d) => d.active && !active.some((a) => a.id === d.id)).length;
    const lostSeats = active.filter((d) => old.get(d.id)?.seat != null && d.seat === null).length;
    const tooMuch = moved > 40 || turnover > 20 || lostSeats > 40;
    add('variazioni', 'Entità dei cambiamenti', tooMuch ? 'blocco' : 'ok',
      `Rispetto alla versione precedente: ${moved} cambi di gruppo, ${turnover} tra entrati e cessati${lostSeats ? `, ${lostSeats} seggi persi` : ''}.` +
      (tooMuch ? ' Troppi per un solo aggiornamento: serve una conferma.' : ''));
  }
  return checks;
}

export const isBlocked = (checks: Check[]): boolean => checks.some((c) => c.level === 'blocco');
