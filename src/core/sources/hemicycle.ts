/**
 * Pagina camera.it/deputati: è la fonte principale. Contiene chi siede dove, i gruppi,
 * i totali ufficiali (usati come verifica) e la geometria dei seggi.
 * Accetta anche i file che si potevano caricare a mano nella versione precedente.
 */
import { DataFormatError } from '../types.ts';
import type { Group, Seat, SeatMap } from '../types.ts';
import { decodeEntities, fold, stripTags } from '../text.ts';

export interface SeatEntry {
  seat: number;
  /** Nome come scritto sul seggio, "COGNOME NOME". */
  label: string;
  surname?: string;
  name?: string;
  id?: string;
  groupId?: string;
  groupCode?: string;
}

export interface OfficialTotals {
  women: number;
  men: number;
  byRegion: Record<string, number>;
}

export interface HemicyclePage {
  entries: SeatEntry[];
  groups: Group[];
  totals: OfficialTotals | null;
  map: SeatMap | null;
}

/** Legge `var nome = [ … ];` rispettando le stringhe, senza eseguire nulla. */
function readArray(html: string, variable: string): Record<string, unknown>[] {
  const start = new RegExp(`var\\s+${variable}\\s*=\\s*`).exec(html);
  if (!start) return [];
  const from = start.index + start[0].length;
  let depth = 0;
  let inString = false;
  for (let i = from; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '[' || ch === '{') depth++;
    else if (ch === ']' || ch === '}') {
      if (--depth > 0) continue;
      try {
        const value: unknown = JSON.parse(html.slice(from, i + 1));
        return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
      } catch {
        return [];
      }
    }
  }
  return [];
}

const text = (value: unknown): string => (value == null ? '' : String(value).trim());

function seatNumber(value: unknown): number | null {
  const m = /\d{1,3}/.exec(text(value));
  return m && Number(m[0]) > 0 ? Number(m[0]) : null;
}

const SEAT_TITLE = /^\s*(\d{1,3})\s*-\s*(.+?)\s+([A-Za-z][A-Za-z0-9\-+()]*)\s*$/;

function entryFromTitle(title: string): SeatEntry | null {
  const m = SEAT_TITLE.exec(title);
  if (!m || fold(m[2]!).includes('disabilitata')) return null;
  return { seat: Number(m[1]), label: m[2]!, groupCode: m[3]! };
}

function entriesFromItems(items: unknown[]): SeatEntry[] {
  return items.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const item = raw as Record<string, unknown>;
    if ('title' in item && 'id' in item) {
      const entry = item['vacante'] ? null : entryFromTitle(text(item['title']));
      return entry ? [entry] : [];
    }
    const seat = seatNumber(item['posto'] ?? item['seggio'] ?? item['seat']);
    if (!seat) return [];
    const surname = text(item['cognome']);
    const name = text(item['nome']);
    const id = text(item['idAulDeputato'] ?? item['idPersona'] ?? item['id_persona']);
    const groupId = text(item['idAulGruppo']);
    const groupCode = text(item['siglaGruppo']);
    return [{
      seat,
      label: text(item['name']) || `${surname} ${name}`.trim(),
      ...(surname && { surname }),
      ...(name && { name }),
      ...(/^\d+$/.test(id) && { id }),
      ...(groupId && { groupId }),
      ...(groupCode && { groupCode }),
    }];
  });
}

const attribute = (tag: string, name: string): string =>
  decodeEntities(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag)?.[1] ?? '');

/** Vecchio formato della pagina: collegamenti "Scheda del deputato …" oppure <title> dentro l'SVG. */
function entriesFromMarkup(html: string): SeatEntry[] {
  const linked = [...html.matchAll(/<a\b([^>]*aria-label="[^"]*"[^>]*)>([\s\S]*?)<\/a>/gi)].flatMap((m): SeatEntry[] => {
    const label = /scheda\s+del(?:la)?\s+deputat[oa]\s+(.+?)(?:\s*,\s*gruppo\s+(.+))?$/i.exec(attribute(` ${m[1]}`, 'aria-label').trim());
    if (!label) return [];
    const holder = [m[1]!, ...(m[2]!.match(/<[a-z][^>]*>/gi) ?? [])];
    const id = holder.map((t) => attribute(` ${t}`, 'data-posto') || attribute(` ${t}`, 'data-seggio') || attribute(` ${t}`, 'id')).find((v) => /\d/.test(v));
    const seat = seatNumber(id ?? stripTags(/<text\b[^>]*>([\s\S]*?)<\/text>/i.exec(m[2]!)?.[1] ?? ''));
    const person = /(?:idPersona=|\/deputati\/|\/d|19-)(\d{5,})/.exec(m[1]!)?.[1];
    return seat ? [{ seat, label: label[1]!, ...(person && { id: person }), ...(label[2] && { groupCode: label[2] }) }] : [];
  });
  if (linked.length) return linked;
  const titles = [
    ...[...html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => stripTags(m[1]!)),
    ...[...html.matchAll(/\stitle="([^"]*)"/gi)].map((m) => decodeEntities(m[1]!)),
  ];
  return titles.flatMap((t) => entryFromTitle(t) ?? []);
}

/** Posizioni dei seggi: cerchi numerati dentro il gruppo "Plenum", con il settore in cui stanno. */
export function parseSeatMap(html: string): SeatMap | null {
  const from = html.indexOf('id="Plenum"');
  if (from < 0) return null;
  const svg = html.slice(from, html.indexOf('</svg>', from));
  const path: string[] = [];
  const seats: Seat[] = [];
  let radius = 0;
  for (const m of svg.matchAll(/<g\b[^>]*>|<\/g>|<circle\b[^>]*>/g)) {
    const tag = m[0];
    if (tag.startsWith('</')) path.pop();
    else if (tag.startsWith('<g')) path.push(attribute(tag, 'id'));
    else {
      const id = attribute(tag, 'id');
      if (!/^\d+$/.test(id)) continue;
      radius = Number(attribute(tag, 'r')) || radius;
      const sector = path.findLast((p) => /^(S\d+|Presidenza|Ministri|Posti_Aggiuntivi|Banco_dei_Nove)$/.test(p)) ?? '';
      seats.push([Number(id), Number(attribute(tag, 'cx')), Number(attribute(tag, 'cy')), sector]);
    }
  }
  if (!seats.length) return null;
  const xs = seats.map((s) => s[1]);
  const ys = seats.map((s) => s[2]);
  const pad = radius * 2;
  const x = Math.floor(Math.min(...xs) - pad);
  const y = Math.floor(Math.min(...ys) - pad);
  return {
    radius,
    box: [x, y, Math.ceil(Math.max(...xs) + pad - x), Math.ceil(Math.max(...ys) + pad - y)],
    seats: seats.sort((a, b) => a[0] - b[0]),
  };
}

function parseTotals(html: string): OfficialTotals | null {
  const blocks = readArray(html, 'categorie');
  const values = (title: RegExp): Record<string, number> => {
    const block = blocks.find((b) => title.test(text(b['block_title'])));
    const rows = Array.isArray(block?.['block_data']) ? (block['block_data'] as Record<string, unknown>[]) : [];
    return Object.fromEntries(rows.map((r) => [text(r['label']), Number(r['val']) || 0]));
  };
  const gender = values(/genere/i);
  if (!gender['Donne'] || !gender['Uomini']) return null;
  return { women: gender['Donne'], men: gender['Uomini'], byRegion: values(/luogo di elezione/i) };
}

export function parseHemicycle(source: string): HemicyclePage {
  const trimmed = source.replace(/^\uFEFF/, '').trimStart();
  let entries: SeatEntry[];
  if (/^[[{]/.test(trimmed)) {
    let data: unknown;
    try {
      data = JSON.parse(trimmed);
    } catch {
      throw new DataFormatError('Il file dei seggi non è un JSON valido.');
    }
    const list = Array.isArray(data) ? data : (data as { deputati?: unknown }).deputati;
    entries = entriesFromItems(Array.isArray(list) ? list : []);
  } else {
    entries = entriesFromItems(readArray(source, 'deputati'));
    if (!entries.length) entries = entriesFromMarkup(source);
  }
  const bySeat = new Map(entries.toReversed().map((e) => [e.seat, e]));
  if (!bySeat.size) {
    throw new DataFormatError(
      'Nessun seggio trovato. Salva la pagina camera.it/deputati come "Pagina web completa" e carica il file HTML.',
    );
  }
  return {
    entries: [...bySeat.values()].sort((a, b) => a.seat - b.seat),
    groups: readArray(source, 'gruppi').map((g) => ({
      id: text(g['idAulGruppo']),
      code: text(g['siglaGruppo']),
      name: text(g['denominazioneGruppo']),
      color: /^#[0-9a-f]{6}$/i.test(text(g['coloreGruppo'])) ? text(g['coloreGruppo']) : '#7f7f7f',
      mixed: g['gruppoMisto'] === true || /^MISTO/i.test(text(g['siglaGruppo'])),
    })).filter((g) => g.id && g.code),
    totals: parseTotals(source),
    map: parseSeatMap(source),
  };
}
