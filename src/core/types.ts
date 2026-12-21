/** Modello dei dati condiviso da pipeline, sito e area di amministrazione. */

export const LEGISLATURE = 19;
export const DATA_SCHEMA = 1;

export type Gender = 'f' | 'm';

/** Gruppo parlamentare, oppure componente del Misto (`mixed`). L'id è quello della Camera. */
export interface Group {
  id: string;
  code: string;
  name: string;
  color: string;
  mixed: boolean;
}

export type OrganKind = 'permanente' | 'inchiesta' | 'bicamerale' | 'giunta' | 'comitato' | 'presidenza' | 'delegazione' | 'altro';

export interface Organ {
  id: string;
  name: string;
  kind: OrganKind;
}

/** Appartenenza a un organo: `r` è l'eventuale carica (Presidente, Segretario…). */
export interface Membership {
  o: string;
  r?: string;
}

export interface Deputy {
  id: string;
  surname: string;
  name: string;
  gender: Gender;
  group: string;
  /** Carica nel gruppo, es. "Presidente". */
  groupRole?: string;
  active: boolean;
  /** Data di fine mandato (AAAA-MM-GG), se cessato. */
  endedOn?: string;
  constituency: string;
  organs: Membership[];
  seat: number | null;
  /** Solo se diversa dall'indirizzo ufficiale ricavabile dall'id. */
  photo?: string;
  /** Campi corretti a mano dall'amministratore. */
  edited?: EditableField[];
}

export interface Dataset {
  schema: number;
  legislature: number;
  /** Ultima volta in cui i dati sono cambiati davvero. */
  updatedAt: string;
  groups: Group[];
  organs: Organ[];
  deputies: Deputy[];
}

/** Seggio sulla mappa: numero, x, y, settore. */
export type Seat = [number: number, x: number, y: number, sector: string];

export interface SeatMap {
  /** Raggio di un seggio nelle stesse unità delle coordinate. */
  radius: number;
  box: [x: number, y: number, width: number, height: number];
  seats: Seat[];
}

export type CheckLevel = 'ok' | 'avviso' | 'blocco';

export interface Check {
  id: string;
  level: CheckLevel;
  title: string;
  detail: string;
}

export interface SourceStatus {
  id: string;
  label: string;
  url: string;
  ok: boolean;
  detail: string;
}

/** Esito dell'ultimo controllo sui dati: aggiornato anche quando i dati non cambiano. */
export interface Verification {
  checkedAt: string;
  sources: SourceStatus[];
  checks: Check[];
  /** Ultimo aggiornamento fermato dai controlli, finché uno successivo non riesce. */
  stopped?: { at: string; checks: Check[]; changes: Change[] };
}

export type ChangeType = 'entra' | 'cessa' | 'gruppo' | 'seggio' | 'organi' | 'nome';

export interface Change {
  type: ChangeType;
  id: string;
  name: string;
  from?: string;
  to?: string;
}

export interface ChangeEntry {
  date: string;
  note?: string;
  changes: Change[];
}

export type EditableField =
  | 'surname' | 'name' | 'gender' | 'seat' | 'group' | 'active' | 'constituency' | 'organs' | 'photo';

/** Correzione manuale di un campo: `official` è il valore della Camera, per poterla annullare. */
export interface FieldFix {
  value: unknown;
  official: unknown;
  at: string;
  /** Solo per il seggio: chi lo occupava secondo la Camera, per ridarglielo se si annulla. */
  displaced?: string;
}

export type Fixes = Record<string, Partial<Record<EditableField, FieldFix>>>;

/** Riga dell'anagrafica caricata a mano, prima dell'unione. */
export interface RawDeputy {
  id: string;
  surname: string;
  name: string;
  gender: Gender;
  group?: string;
  constituency?: string;
  organs?: Membership[];
}

export class DataFormatError extends Error {}
