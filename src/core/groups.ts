import type { Dataset, Group } from './types.ts';
import { fold } from './text.ts';

/**
 * Nomi brevi e colori dei gruppi, riconosciuti dall'inizio della sigla ufficiale.
 * Un gruppo nuovo, non in elenco, compare comunque con nome e colore della Camera.
 * L'ordine è quello dei settori dell'Aula, da sinistra a destra.
 */
const KNOWN: { code: RegExp; name: RegExp; short: string; color: [light: string, dark: string] }[] = [
  { code: /^AVS/, name: /VERDI/, short: 'Verdi e Sinistra', color: ['#76ab2b', '#93c84e'] },
  { code: /^PD/, name: /PARTITO DEMOCRATICO/, short: 'Partito Democratico', color: ['#d92f2f', '#f0564e'] },
  { code: /^M5S/, name: /5 STELLE/, short: 'Movimento 5 Stelle', color: ['#f0bf00', '#ffd22e'] },
  { code: /^IV/, name: /ITALIA VIVA/, short: 'Italia Viva', color: ['#f48fbd', '#ffa6cc'] },
  { code: /^AZ/, name: /AZIONE/, short: 'Azione', color: ['#8145c2', '#b07cf0'] },
  { code: /^MISTO/, name: /^MISTO/, short: 'Misto', color: ['#87929a', '#9aa7ae'] },
  { code: /^NM/, name: /MODERATI/, short: 'Noi Moderati', color: ['#8f4413', '#c4733a'] },
  { code: /^FI/, name: /FORZA ITALIA/, short: 'Forza Italia', color: ['#45aeea', '#6cc6ff'] },
  { code: /^LEGA/, name: /LEGA/, short: 'Lega', color: ['#0c7549', '#2fa873'] },
  { code: /^FDI/, name: /FRATELLI D'ITALIA/, short: "Fratelli d'Italia", color: ['#1e3f96', '#5479e8'] },
];

const known = (g: Group) => (g.mixed ? KNOWN[5] : KNOWN.find((k) => k.code.test(g.code)));

export const shortName = (g: Group): string => known(g)?.short ?? g.name;
/** Colore CSS che si adatta al tema chiaro o scuro. */
export function groupColor(g: Group): string {
  const color = known(g)?.color;
  return color ? `light-dark(${color[0]}, ${color[1]})` : g.color;
}

/** "MISTO-Minoranze Linguistiche" → "Misto, Minoranze Linguistiche". */
export function longName(g: Group): string {
  if (!g.mixed) return g.name === g.name.toUpperCase() && g.name.length > 12 ? shortName(g) : g.name;
  const component = g.name.replace(/^MISTO-?/i, '');
  return component ? `Misto, ${component}` : 'Misto, non iscritto ad alcuna componente';
}

/** Chiave usata da filtri e quiz: le componenti del Misto contano come un solo gruppo. */
export const MIXED = 'misto';
export const familyOf = (g: Group): string => (g.mixed ? MIXED : g.id);

export interface Family {
  key: string;
  short: string;
  color: string;
}

/** Gruppi da mostrare nei filtri, nell'ordine dell'Aula, senza quelli rimasti vuoti. */
export function families(data: Dataset): Family[] {
  const used = new Set(data.deputies.filter((d) => d.active).map((d) => d.group));
  const byKey = new Map<string, Family & { rank: number }>();
  for (const g of data.groups) {
    if (!used.has(g.id) || byKey.has(familyOf(g))) continue;
    const rank = g.mixed ? 5 : KNOWN.findIndex((k) => k.code.test(g.code));
    byKey.set(familyOf(g), { key: familyOf(g), short: shortName(g), color: groupColor(g), rank: rank < 0 ? 4.5 : rank });
  }
  return [...byKey.values()].sort((a, b) => a.rank - b.rank).map(({ rank: _, ...family }) => family);
}

/** Toglie la data di adesione: "MOVIMENTO 5 STELLE (M5S) (18.10.2022" → "MOVIMENTO 5 STELLE (M5S)". */
export const cleanGroupName = (raw: string): string =>
  raw.replace(/\s*\(\s*\d{1,2}\.\d{1,2}\.\d{4}\s*\)?\s*$/, '').trim();

/** Trova il gruppo a partire dal nome, che le varie fonti scrivono in modi diversi. */
export function findGroup(groups: Group[], rawName: string): Group | undefined {
  const name = fold(cleanGroupName(rawName)).toUpperCase();
  if (!name) return undefined;
  const exact = groups.find((g) => fold(g.name).toUpperCase() === name || g.code.toUpperCase() === name);
  if (exact) return exact;
  if (name.startsWith('MISTO')) {
    const component = name.replace(/^MISTO[\s-]*/, '').replace(/^\(MISTO\)$/, '');
    const mixed = groups.filter((g) => g.mixed);
    const plain = mixed.find((g) => g.name.toUpperCase() === 'MISTO');
    if (!component) return plain;
    return mixed.find((g) => fold(g.name).toUpperCase().includes(component)) ?? plain;
  }
  const hit = KNOWN.find((k) => k.name.test(name));
  return hit && groups.find((g) => !g.mixed && hit.code.test(g.code));
}
