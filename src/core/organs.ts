import type { Organ, OrganKind } from './types.ts';
import { fold, sentenceCase } from './text.ts';

const PERMANENT = /^([IVX]+)\s+COMMISSIONE\s*\((.*)\)\s*$/;
const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10 };

export function romanToInt(roman: string): number {
  return [...roman].reduceRight(
    (acc, ch) => {
      const v = ROMAN[ch] ?? 0;
      return { total: acc.total + (v < acc.max ? -v : v), max: Math.max(acc.max, v) };
    },
    { total: 0, max: 0 },
  ).total;
}

export function organKind(name: string, type = ''): OrganKind {
  const n = fold(name).toUpperCase();
  const t = type.toUpperCase();
  if (PERMANENT.test(n)) return 'permanente';
  if (n.includes('INCHIESTA') || t.includes('INCHIESTA')) return 'inchiesta';
  if (t.includes('BICAMERALE') || t.includes('COMMISSIONE MISTA')) return 'bicamerale';
  if (n.startsWith('GIUNTA')) return 'giunta';
  if (n.startsWith('DELEGAZIONE') || t.includes('DELEGAZIONE') || n.startsWith('UNIONE INTER')) return 'delegazione';
  if (/PRESIDENZA|QUESTORI|CONFERENZA/.test(n) || t.includes('PRESIDENZA')) return 'presidenza';
  if (n.startsWith('COMITATO')) return 'comitato';
  return n.startsWith('COMMISSIONE PARLAMENTARE') ? 'bicamerale' : 'altro';
}

export const KIND_LABEL: Record<OrganKind, string> = {
  permanente: 'Commissioni permanenti',
  bicamerale: 'Commissioni bicamerali',
  inchiesta: "Commissioni d'inchiesta",
  giunta: 'Giunte',
  presidenza: 'Presidenza e conferenze',
  comitato: 'Comitati',
  delegazione: 'Delegazioni internazionali',
  altro: 'Altri organi',
};
export const KIND_ORDER = Object.keys(KIND_LABEL) as OrganKind[];

/** Nomi propri e sigle che la conversione in minuscolo rovinerebbe. */
const PROPER = [
  'Presidenza del Consiglio', 'Unione europea', "Consiglio d'Europa", 'David Rossi', 'Moby Prince',
  'Emanuela Orlandi', 'Mirella Gregori', 'Il Forteto', 'Italia', 'Schengen', 'Europol', 'SARS-CoV-2', 'NATO', 'OSCE',
  'INCE', 'PAM', 'AP-UPM', 'Agenda 2030', 'Artico', 'Africa', 'Indo-Mediterranea', 'Mediterraneo', 'Europa', 'Repubblica',
];
const PROPER_RE = new RegExp(`(?<![\\p{L}-])(${PROPER.join('|')})(?![\\p{L}-])`, 'giu');
const PROPER_BY_KEY = new Map(PROPER.map((p) => [p.toLowerCase(), p]));

/** Nome leggibile: "XI COMMISSIONE (LAVORO PUBBLICO E PRIVATO)" → "XI Lavoro pubblico e privato". */
export function organLabel(name: string): string {
  const permanent = PERMANENT.exec(name.replace(/\s+/g, ' ').trim());
  const text = permanent
    ? `${permanent[1]} ${sentenceCase(permanent[2]!)}`
    : sentenceCase(name.replace(/^COMMISSIONE PARLAMENTARE DI INCHIESTA/i, 'INCHIESTA'));
  return text
    .replace(PROPER_RE, (hit) => PROPER_BY_KEY.get(hit.toLowerCase()) ?? hit)
    .replace(/(?<=^[IVX]+ )(delle |della |dei |degli )/i, '');
}

/** Permanenti in ordine numerico, poi gli altri tipi in ordine alfabetico. */
export function sortOrgans<T extends Pick<Organ, 'name' | 'kind'>>(organs: T[]): T[] {
  const rank = (o: T) => {
    const roman = PERMANENT.exec(o.name);
    return KIND_ORDER.indexOf(o.kind) * 100 + (roman ? romanToInt(roman[1]!) : 0);
  };
  return [...organs].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'it'));
}

const ROLE_LABEL: Record<string, string> = {
  PRESIDENTE: 'Presidente', VICEPRESIDENTE: 'Vicepresidente', SEGRETARIO: 'Segretario', QUESTORE: 'Questore',
  CAPOGRUPPO: 'Capogruppo', 'VICEPRES. VICARIO': 'Vicepresidente vicario', "DELEGATO D'AULA": "Delegato d'Aula",
  "SEGRETARIO D'AULA": "Segretario d'Aula", 'MEMBRO DEL C.D.': 'Membro del direttivo',
  'PRESIDENTE - PORTAVOCE': 'Presidente e portavoce',
  'RAPPRESENTANTE COMPONENTE GRUPPO MISTO': 'Rappresentante di componente', PRESIDENTI: 'Presidente',
  VICEPRESIDENTI: 'Vicepresidente', SEGRETARI: 'Segretario', QUESTORI: 'Questore', CAPIGRUPPO: 'Capogruppo',
};
export const roleLabel = (raw: string): string => ROLE_LABEL[raw.trim().toUpperCase()] ?? sentenceCase(raw);
