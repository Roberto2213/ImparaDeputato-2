import { describe, expect, it } from 'vitest';
import { buildDataset, disputedGroups, sourcesFromUploads } from '../../src/core/build.ts';
import { diffDatasets } from '../../src/core/diff.ts';
import { applyFixes, editFixes, withoutFixes } from '../../src/core/fixes.ts';
import { families, findGroup, longName } from '../../src/core/groups.ts';
import { matchByName } from '../../src/core/matching.ts';
import { organLabel, sortOrgans } from '../../src/core/organs.ts';
import { prepareRelease } from '../../src/core/publish.ts';
import { parseDeputyPage } from '../../src/core/sources/deputyPage.ts';
import { parseHemicycle } from '../../src/core/sources/hemicycle.ts';
import type { Organ } from '../../src/core/types.ts';
import { isBlocked, validate } from '../../src/core/validate.ts';
import { dataset, deputy, fixture, GROUPS, rowMap } from './helpers.ts';

const NOW = '2026-12-21T10:00:00.000Z';
const JUSTICE: Organ = { id: '3502', name: 'II COMMISSIONE (GIUSTIZIA)', kind: 'permanente' };

describe('unione delle fonti', () => {
  const page = parseHemicycle(fixture('emiciclo.html'));

  it('usa il nome con cui il deputato è conosciuto e il gruppo del seggio', () => {
    const data = buildDataset({
      page, people: [{ id: '308930', surname: 'SCHLEIN', name: 'ELENA ETHEL', gender: 'f' }],
      elections: new Map([['308930', 'EMILIA-ROMAGNA - P02']]),
    }, null, NOW);
    expect(data.deputies.find((d) => d.id === '308930')).toMatchObject({
      surname: 'Schlein', name: 'Elly', gender: 'f', group: '4136', seat: 68, constituency: 'Emilia-Romagna - P02', active: true,
    });
    expect(data.deputies.find((d) => d.id === '307130')!.surname).toBe('Mulè');
  });

  it("aggiunge chi è in carica ma non compare nell'emiciclo, con il gruppo della sua scheda", () => {
    const scheda = parseDeputyPage(fixture('scheda-301577.html'), '301577')!;
    const people = [{ id: '999', surname: 'FONTANA', name: 'LORENZO', gender: 'm' as const }];
    const data = buildDataset({ page, people, mandates: { active: new Set(['999']), ended: new Map() }, deputyPages: new Map([['999', { ...scheda, id: '999' }]]) }, null, NOW);
    expect(data.deputies.find((d) => d.id === '999')).toMatchObject({ seat: null, active: true, group: '4311' });
  });

  it('non perde seggi, commissioni e collegio se una fonte manca', () => {
    const previous = dataset([deputy(100, { organs: [{ o: '3502', r: 'Presidente' }], groupRole: 'Tesoriere' })], { organs: [JUSTICE] });
    const data = buildDataset({ people: [{ id: '100', surname: 'COGNOME100', name: 'NOME100', gender: 'm' }] }, previous, NOW);
    expect(data.deputies[0]).toMatchObject({ seat: 100, group: '1', constituency: 'Lazio 1 - P01', groupRole: 'Tesoriere', organs: [{ o: '3502', r: 'Presidente' }] });
  });

  it('tiene i componenti precedenti solo degli organi la cui pagina non si legge', () => {
    const other: Organ = { id: '3501', name: 'I COMMISSIONE (AFFARI COSTITUZIONALI)', kind: 'permanente' };
    const previous = dataset([deputy(100, { organs: [{ o: '3501' }, { o: '3502' }] })], { organs: [other, JUSTICE] });
    const data = buildDataset({ organMembers: new Map([['3501', null], ['3502', []]]) }, previous, NOW);
    expect(data.deputies[0]!.organs).toEqual([{ o: '3501' }]);
    expect(data.organs.map((o) => o.id)).toEqual(['3501']);
  });

  it('conserva come cessato chi non è più in carica', () => {
    const previous = dataset([deputy(100), deputy(101)]);
    const people = [{ id: '100', surname: 'COGNOME100', name: 'NOME100', gender: 'm' as const }];
    const data = buildDataset({ people, mandates: { active: new Set(['100']), ended: new Map([['101', '2026-11-03']]) } }, previous, NOW);
    expect(data.deputies.find((d) => d.id === '101')).toMatchObject({ active: false, endedOn: '2026-11-03', seat: null });
  });

  it('costruisce un archivio anche dai file caricati a mano', () => {
    const previous = dataset([deputy(100), deputy(101)], { organs: [JUSTICE] });
    const sources = sourcesFromUploads(
      [{ id: '100', surname: 'ROSSI', name: 'ANNA', gender: 'f', group: '2', constituency: 'LAZIO 2 - P01' }],
      { byPerson: new Map([['100', ['3502']]]), unknownOrgans: [] },
      parseHemicycle(JSON.stringify([{ id: '9', title: '9 - ROSSI ANNA PD-IDP' }])),
    );
    const data = buildDataset(sources, previous, NOW);
    expect(data.deputies[0]).toMatchObject({ surname: 'Rossi', seat: 9, group: '2', constituency: 'Lazio 2 - P01', organs: [{ o: '3502' }] });
    expect(data.deputies[1]).toMatchObject({ id: '101', active: false });
  });
});

describe('gruppi discordi tra le fonti', () => {
  const page = parseHemicycle(fixture('emiciclo.html'));
  it('li individua e segue la scheda personale', () => {
    const roster = [{ surname: 'MATONE', name: 'SIMONETTA', group: 'Lega - Salvini Premier', ended: false }, { surname: 'BOSCHI', name: 'MARIA ELENA', group: 'Italia Viva-Casa Riformista', ended: false }];
    expect(disputedGroups(page, roster)).toEqual(['308836']);
    const scheda = parseDeputyPage(fixture('scheda-307130.html'), '308836')!;
    const data = buildDataset({ page, deputyPages: new Map([['308836', { ...scheda, groupName: 'Lega - Salvini Premier' }]]) }, null, NOW);
    expect(data.deputies.find((d) => d.id === '308836')!.group).toBe('4132');
  });
});

describe('abbinamento per nome', () => {
  const people = [
    { surname: 'Schlein', name: 'Elena Ethel' }, { surname: 'Rossi', name: 'Angelo' }, { surname: 'Rossi', name: 'Andrea' }, { surname: 'Rossi Doria', name: 'Anna' },
  ];
  it('riconosce i nomi usati al posto di quelli anagrafici', () => {
    expect(matchByName(['SCHLEIN ELLY'], (l) => l, people).get('SCHLEIN ELLY')).toBe(people[0]);
  });
  it('distingue gli omonimi e non indovina nel dubbio', () => {
    const result = matchByName(['ROSSI ANDREA', 'ROSSI PIPPO'], (l) => l, people);
    expect(result.get('ROSSI ANDREA')).toBe(people[2]);
    expect(result.get('ROSSI PIPPO')).toBe(undefined);
  });
});

describe('gruppi e organi', () => {
  it('riconosce lo stesso gruppo scritto in modi diversi', () => {
    expect(findGroup(GROUPS, 'PARTITO DEMOCRATICO - ITALIA DEMOCRATICA E PROGRESSISTA (PD-IDP) (18.10.2022')?.id).toBe('2');
    expect(findGroup(GROUPS, 'MISTO-MINORANZE LINGUISTICHE')?.id).toBe('4');
    expect(findGroup(GROUPS, 'MISTO')?.id).toBe('3');
    expect(findGroup(GROUPS, 'PARTITO INESISTENTE')).toBeUndefined();
    expect(longName(GROUPS[3]!)).toBe('Misto, Minoranze Linguistiche');
  });
  it("raccoglie il Misto in una sola voce, nell'ordine dell'Aula", () => {
    const data = dataset([deputy(1, { group: '1' }), deputy(2, { group: '4' }), deputy(3, { group: '3' }), deputy(4, { group: '2' })]);
    expect(families(data).map((f) => f.short)).toEqual(['Partito Democratico', 'Misto', "Fratelli d'Italia"]);
  });
  it('un gruppo mai visto compare con nome e colore ufficiali', () => {
    const data = dataset([deputy(1, { group: '9' })], { groups: [{ id: '9', code: 'NUOVO', name: 'Gruppo Nuovo', color: '#123456', mixed: false }] });
    expect(families(data)).toEqual([{ key: '9', short: 'Gruppo Nuovo', color: '#123456' }]);
  });
  it('ordina e nomina le commissioni', () => {
    const names = ['X COMMISSIONE (ATTIVITA\'  PRODUTTIVE, COMMERCIO E TURISMO)', 'IX COMMISSIONE (TRASPORTI)', 'COMMISSIONE PARLAMENTARE DI INCHIESTA SULLA MORTE DI DAVID ROSSI', "XIV COMMISSIONE (POLITICHE DELL'UNIONE EUROPEA)"];
    const sorted = sortOrgans(names.map((name, i) => ({ id: String(i), name, kind: name.includes('INCHIESTA') ? 'inchiesta' as const : 'permanente' as const })));
    expect(sorted.map((o) => organLabel(o.name))).toEqual([
      'IX Trasporti', 'X Attività produttive, commercio e turismo', "XIV Politiche dell'Unione europea", 'Inchiesta sulla morte di David Rossi',
    ]);
  });
});

describe('correzioni manuali', () => {
  const official = dataset([deputy(100), deputy(101)]);

  it('si applicano, liberano il seggio occupato e si possono annullare', () => {
    const fixes = editFixes({}, official.deputies[0]!, { seat: 101, surname: 'Rossi', name: 'Nome100' }, NOW);
    expect(Object.keys(fixes['100']!)).toEqual(['seat', 'surname']);
    const { data, fixes: kept } = applyFixes(official, fixes);
    expect(data.deputies[0]).toMatchObject({ seat: 101, surname: 'Rossi', edited: ['seat', 'surname'] });
    expect(data.deputies[1]!.seat).toBeNull();
    expect(kept['100']!.seat!.displaced).toBe('101');
    expect(withoutFixes(data, kept)).toEqual(official);
    const restored = withoutFixes(data, kept).deputies[0]!;
    expect(editFixes(fixes, restored, { seat: 100, surname: 'Cognome100' }, NOW)).toEqual({});
  });
  it('cadono da sole quando la Camera riporta lo stesso valore', () => {
    const fixes = { '100': { surname: { value: 'Rossi', official: 'Rosi', at: NOW } } };
    const result = applyFixes(dataset([deputy(100, { surname: 'Rossi' })]), fixes);
    expect(result.fixes).toEqual({});
    expect(result.dropped).toEqual([{ id: '100', field: 'surname' }]);
  });
  it('sopravvivono a un aggiornamento che cambia il valore ufficiale', () => {
    const fixes = { '100': { surname: { value: 'Rossi', official: 'Rosi', at: NOW } } };
    const result = applyFixes(dataset([deputy(100, { surname: 'Rozzi' })]), fixes);
    expect(result.data.deputies[0]!.surname).toBe('Rossi');
    expect(result.fixes['100']!.surname!.official).toBe('Rozzi');
  });
});

describe('controlli e novità', () => {
  const organs: Organ[] = Array.from({ length: 14 }, (_, i) => ({ id: `35${String(i + 1).padStart(2, '0')}`, name: `COMMISSIONE ${i}`, kind: 'permanente' }));
  const chamber = () => Array.from({ length: 399 }, (_, i) => deputy(i + 1, { organs: [{ o: organs[i % 14]!.id }] }));
  const good = dataset(chamber(), { organs });
  const women = good.deputies.filter((d) => d.gender === 'f').length;
  const evidence = { previous: good, map: rowMap(420), totals: { women, men: 399 - women, byRegion: { LAZIO: 399 } } };
  const levelOf = (data: typeof good, id: string, extra = {}) => validate(data, { ...evidence, ...extra }).find((c) => c.id === id)!.level;

  it('un archivio coerente passa tutti i controlli', () => {
    expect(validate(good, evidence).filter((c) => c.level !== 'ok')).toEqual([]);
  });
  it.each([
    ['totale', 'troppo pochi deputati', { ...good, deputies: good.deputies.slice(0, 300) }],
    ['seggi', 'due deputati nello stesso seggio', { ...good, deputies: good.deputies.map((d) => (d.id === '2' ? { ...d, seat: 1 } : d)) }],
    ['seggi', 'seggio inesistente', { ...good, deputies: good.deputies.map((d) => (d.id === '2' ? { ...d, seat: 900 } : d)) }],
    ['gruppi', 'gruppo sconosciuto', { ...good, deputies: good.deputies.map((d) => (d.id === '2' ? { ...d, group: '77' } : d)) }],
    ['commissioni', 'commissioni sparite', { ...good, organs: organs.slice(0, 5) }],
    ['variazioni', 'cambi di gruppo in massa', { ...good, deputies: good.deputies.map((d) => ({ ...d, group: '2' })) }],
  ])('blocca (%s): %s', (id, _, data) => {
    expect(levelOf(data, id)).toBe('blocco');
    expect(isBlocked(validate(data, evidence))).toBe(true);
  });
  it('avvisa, senza bloccare, per una piccola differenza dal totale ufficiale', () => {
    expect(levelOf(good, 'totale', { totals: { women, men: 400 - women, byRegion: {} } })).toBe('avviso');
  });
  it('avvisa se un gruppo non coincide con la controprova', () => {
    const roster = good.deputies.map((d) => ({ surname: d.surname, name: d.name, group: d.id === '5' ? 'MISTO' : GROUPS.find((g) => g.id === d.group)!.name, ended: false }));
    const check = validate(good, { ...evidence, roster }).find((c) => c.id === 'controprova')!;
    expect(check.level).toBe('avviso');
    expect(check.detail).toContain('Cognome5 Nome5 (MISTO)');
    const settled = validate(good, { ...evidence, roster, confirmed: new Set(['5']) }).find((c) => c.id === 'controprova')!;
    expect(settled.level).toBe('ok');
  });

  it('riconosce quando è la tabella regionale della Camera a essere incompleta', () => {
    const check = (lazio: number) => validate(good, { ...evidence, totals: { women, men: 399 - women, byRegion: { LAZIO: lazio } } }).find((c) => c.id === 'regioni')!;
    expect(check(395).level).toBe('ok');
    expect(check(395).detail).toContain('395 su 399');
    expect(check(402).level).toBe('avviso');
  });

  it('racconta le differenze e non registra nulla se non cambia niente', () => {
    const next = { ...good, updatedAt: NOW, deputies: good.deputies.map((d) => (d.id === '3' ? { ...d, group: '3', seat: 410 } : d)) };
    expect(diffDatasets(good, next).map((c) => [c.type, c.from, c.to])).toEqual([
      ['gruppo', 'Partito Democratico - Italia Democratica e Progressista', 'Misto, non iscritto ad alcuna componente'], ['seggio', '3', '410'],
    ]);
    const release = prepareRelease(next, {}, good, [], evidence);
    expect(release).toMatchObject({ changed: true, latest: { date: '2026-12-21' } });
    const idle = prepareRelease({ ...good, updatedAt: NOW }, {}, good, [], evidence);
    expect(idle.changed).toBe(false);
    expect(idle.data).toBe(good);
    expect(idle.history).toEqual([]);
  });
});
