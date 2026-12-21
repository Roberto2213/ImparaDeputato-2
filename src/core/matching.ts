/** Abbinamento per nome tra fonti che non condividono l'id, dal criterio più sicuro al meno sicuro. */
import { tokens } from './text.ts';

export interface Named {
  surname: string;
  name: string;
}

const containsRun = (haystack: string[], needle: string[]): boolean =>
  needle.length > 0 && haystack.some((_, i) => needle.every((n, j) => haystack[i + j] === n));

/**
 * Abbina ogni etichetta ("COGNOME NOME") a una persona:
 *  1. stesse parole, in qualunque ordine;
 *  2. cognome contenuto nell'etichetta, unico oppure distinto dal nome ("SCHLEIN ELLY" / "Schlein Elena Ethel").
 * Nel dubbio non abbina: meglio un dato mancante che uno sbagliato.
 */
export function matchByName<L, P extends Named>(labels: L[], labelOf: (l: L) => string, people: P[]): Map<L, P> {
  const result = new Map<L, P>();
  const taken = new Set<P>();
  const bag = (words: string[]) => [...words].sort().join(' ');
  const byBag = Map.groupBy(people, (p) => bag(tokens(`${p.surname} ${p.name}`)));
  for (const label of labels) {
    const hits = (byBag.get(bag(tokens(labelOf(label)))) ?? []).filter((p) => !taken.has(p));
    if (hits.length !== 1) continue;
    result.set(label, hits[0]!);
    taken.add(hits[0]!);
  }
  const claims = new Map<P, L[]>();
  for (const label of labels) {
    if (result.has(label)) continue;
    const words = tokens(labelOf(label));
    let hits = people.filter((p) => containsRun(words, tokens(p.surname)));
    if (hits.length > 1) hits = hits.filter((p) => tokens(p.name).some((t) => words.includes(t)));
    hits = hits.filter((p) => !taken.has(p));
    if (hits.length === 1) claims.set(hits[0]!, [...(claims.get(hits[0]!) ?? []), label]);
  }
  for (const [person, claimed] of claims) if (claimed.length === 1) result.set(claimed[0]!, person);
  return result;
}
