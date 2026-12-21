/** Funzioni sui nomi: confronto senza accenti, maiuscole corrette, tolleranza agli errori di battitura. */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? all;
    const value = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return Number.isFinite(value) && value <= 0x10ffff ? String.fromCodePoint(value) : all;
  });
}

/** Testo leggibile da un frammento HTML. */
export function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/** Minuscolo, senza accenti, con gli apostrofi uniformati. */
export function fold(text: string): string {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’`´]/g, "'").toLowerCase();
}

export function tokens(text: string): string[] {
  return fold(text).match(/[a-z0-9]+/g) ?? [];
}

export function compact(text: string): string {
  return tokens(text).join('');
}

const FINAL_ACCENT: Record<string, string> = { a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù' };

/** Nei dati della Camera l'accento finale è un apostrofo: "MULE'" → "Mulè". */
function restoreAccents(text: string): string {
  return text.replace(/\b(\p{L}*ch)e'(?=$|[^\p{L}])/gu, '$1é').replace(/([aeiou])'(?=$|[^\p{L}])/gu, (_, vowel: string) => FINAL_ACCENT[vowel]!);
}

/** "DE LUCA" → "De Luca", "D'ORSO" → "D'Orso". I nomi già in maiuscolo/minuscolo restano come sono. */
export function properCase(text: string): string {
  const clean = text.replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
  if (clean !== clean.toUpperCase() && clean !== clean.toLowerCase()) return clean;
  return restoreAccents(clean.toLowerCase()).replace(/\p{L}+/gu, (w) => w[0]!.toUpperCase() + w.slice(1));
}

/** "SEGRETARIO DI PRESIDENZA" → "Segretario di presidenza". */
export function sentenceCase(text: string): string {
  const clean = restoreAccents(text.replace(/\s+/g, ' ').trim().toLowerCase());
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function levenshtein(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j]!;
      row[j] = Math.min(above + 1, row[j - 1]! + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length]!;
}

const PARTICLES = new Set(['de', 'di', 'del', 'della', 'dei', 'degli', 'da', 'la', 'lo', 'le', 'd', 'dal', 'dalla']);

/** Accetta il cognome senza accenti, spazi, apostrofi e particelle, con un errore di battitura da 5 lettere in su. */
export function surnameMatches(guess: string, surname: string): boolean {
  const typed = compact(guess);
  if (!typed) return false;
  const words = tokens(surname);
  const accepted = [words.join(''), words.filter((w) => !PARTICLES.has(w)).join('')].filter(Boolean);
  return accepted.some((s) => typed === s || (s.length >= 5 && levenshtein(typed, s) <= 1));
}

export const fullName = (d: { surname: string; name: string }): string => `${d.surname} ${d.name}`.trim();
