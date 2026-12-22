import { describe, expect, it } from 'vitest';
import { pack, unpack } from '../../src/app/state/move.ts';
import { OLD_SITE, secure, SITE, updateSites } from '../../src/core/sites.ts';

describe('cambio di indirizzo', () => {
  it('i dati arrivano uguali, accenti compresi, e in poco spazio', async () => {
    const cards = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [300000 + i, { volto: { box: 3, due: '2027-01-05', seen: 9, missed: 2 }, seggio: { box: 1, due: '2026-12-29', seen: 2, missed: 1 } }]));
    const luggage = { progressi: JSON.stringify({ cards, notes: { 300001: 'è quello più alto' } }), tutorial: 'visto' };
    const text = await pack(luggage);
    expect(text).toMatch(/^[\w-]+$/);
    expect(text.length).toBeLessThan(20_000);
    expect(await unpack(text)).toEqual(luggage);
  });
  it('scarta voci sconosciute e testi rovinati', async () => {
    expect(await unpack(await pack({ sfida: '1', altro: 'x' }))).toEqual({ sfida: '1' });
    expect(await unpack('non-valido!')).toBeNull();
  });
  it("l'app conosce tutti e due gli indirizzi, ma nelle prove solo quello locale", () => {
    expect(updateSites(OLD_SITE)).toEqual([OLD_SITE, SITE]);
    expect(updateSites(SITE)).toEqual([SITE, OLD_SITE]);
    expect(updateSites('http://localhost:8099')).toEqual(['http://localhost:8099']);
    expect(secure('http://imparadeputati.it/')).toBe(SITE);
    expect(secure('http://localhost:8099')).toBe('http://localhost:8099');
  });
});
