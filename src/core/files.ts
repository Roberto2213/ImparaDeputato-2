/** Forma su disco dei file dati, uguale per la pipeline e per l'area di amministrazione. */

export const FILES = {
  data: 'public/dati/deputati.json',
  map: 'public/dati/emiciclo.json',
  changes: 'public/dati/novita.json',
  fixes: 'public/dati/correzioni.json',
  verification: 'public/dati/verifica.json',
} as const;

/** JSON con un elemento per riga: leggero, ma con differenze leggibili nella cronologia di Git. */
export function serialize(value: unknown): string {
  if (Array.isArray(value)) return `${lines(value)}\n`;
  const body = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${JSON.stringify(k)}: ${Array.isArray(v) && typeof v[0] === 'object' ? lines(v) : JSON.stringify(v)}`);
  return `{\n${body.join(',\n')}\n}\n`;
}

const lines = (items: unknown[]): string => (items.length ? `[\n${items.map((x) => JSON.stringify(x)).join(',\n')}\n]` : '[]');
