import { describe, expect, it } from 'vitest';
import { parseDeputyPage } from '../../src/core/sources/deputyPage.ts';
import { parseMandates, parsePeople } from '../../src/core/sources/dumps.ts';
import { parseHemicycle } from '../../src/core/sources/hemicycle.ts';
import { parseOrganPage } from '../../src/core/sources/organPage.ts';
import { parseMemberships, parseRegistry, parseRoster, readRows } from '../../src/core/sources/tables.ts';
import { DataFormatError } from '../../src/core/types.ts';
import { organKind } from '../../src/core/organs.ts';
import { fixture, GROUPS } from './helpers.ts';

describe("pagina dell'emiciclo", () => {
  const page = parseHemicycle(fixture('emiciclo.html'));

  it('legge deputati, gruppi e totali', () => {
    expect(page.entries.find((e) => e.id === '308930')).toMatchObject({ surname: 'SCHLEIN', name: 'ELLY', seat: 68, groupCode: 'PD-IDP' });
    expect(page.groups).toHaveLength(14);
    expect(page.groups.filter((g) => g.mixed)).toHaveLength(5);
    expect(page.totals).toMatchObject({ women: 133, men: 266 });
    expect(Object.values(page.totals!.byRegion).reduce((a, b) => a + b)).toBeGreaterThan(390);
  });

  it('legge le posizioni dei seggi e scarta i cerchi senza numero', () => {
    const numbers = page.map!.seats.map((s) => s[0]);
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 639, 640, 642, 643]);
    expect(page.map!.seats[0]).toEqual([1, 697.3, 1489, 'S1']);
    expect(page.map!.seats.at(-1)![3]).toBe('Presidenza');
  });

  it('accetta il vecchio seggi.json, saltando i posti vuoti', () => {
    const { entries } = parseHemicycle(JSON.stringify([
      { id: '7', x: 1, y: 2, title: '7 - DORI DEVIS AVS', gruppo: 'AVS', vacante: false },
      { id: '8', x: 1, y: 2, title: '8', gruppo: 'vacante', vacante: true },
    ]));
    expect(entries).toEqual([{ seat: 7, label: 'DORI DEVIS', groupCode: 'AVS' }]);
  });

  it('accetta la vecchia pagina con i collegamenti alle schede', () => {
    const { entries } = parseHemicycle('<svg><a href="/deputati/elenco/19-306160" aria-label="Scheda della deputata BOSCHI MARIA ELENA, gruppo IV-CR"><circle id="196"/></a></svg>');
    expect(entries).toEqual([{ seat: 196, label: 'BOSCHI MARIA ELENA', id: '306160', groupCode: 'IV-CR' }]);
  });

  it('spiega cosa fare se non trova seggi', () => {
    expect(() => parseHemicycle('<html></html>')).toThrow(DataFormatError);
    expect(() => parseHemicycle('[{')).toThrow(/JSON valido/);
  });
});

describe('pagina di una commissione', () => {
  it('legge componenti, funzioni e gruppo', () => {
    const members = parseOrganPage(fixture('organo-3511.html'))!;
    expect(members).toHaveLength(8);
    expect(members[0]).toEqual({ id: '305688', role: 'Presidente', groupId: '4133' });
    expect(members.filter((m) => m.role === 'Vicepresidente')).toHaveLength(2);
    expect(members.filter((m) => !m.role)).toHaveLength(3);
  });
  it('distingue una pagina non valida da un organo vuoto', () => {
    expect(parseOrganPage('<html>Error 403</html>')).toBeNull();
    expect(parseOrganPage('<div id="composizioneOrgano"></div>')).toEqual([]);
  });
});

describe('scheda personale', () => {
  it('tiene solo gli incarichi in corso', () => {
    const page = parseDeputyPage(fixture('scheda-307130.html'), '307130')!;
    expect(page).toMatchObject({ fullName: "GIORGIO MULE'", active: true, constituency: 'Sicilia 1 - P01' });
    expect(page.organs).toContainEqual({ o: '3541', r: 'Vicepresidente' });
    expect(page.organs.map((m) => m.o)).toEqual(['3541', '3781', '3504', '3507']);
  });
  it('usa il nome della componente del Misto', () => {
    expect(parseDeputyPage(fixture('scheda-301577.html'), '301577')!.groupName).toBe("MISTO-+Europa - Stati Uniti d'Europa");
  });
  it("restituisce null se la pagina è d'errore", () => expect(parseDeputyPage('<h2>Error 403</h2>', '1')).toBeNull());
});

describe('dataset in triple', () => {
  it('distingue i mandati in corso da quelli terminati', () => {
    const { active, ended } = parseMandates(fixture('mandati.nt'));
    expect([...active]).toEqual(['307394']);
    expect([...ended]).toEqual([['308883', '2025-12-03']]);
  });
  it('legge le sequenze di escape', () => {
    const uri = '<http://dati.camera.it/ocd/deputato.rdf/d1234_19>';
    const nt = [`${uri}\t<http://xmlns.com/foaf/0.1/surname>\t"S\\u00DCD \\"X\\"" .`, `${uri}\t<http://xmlns.com/foaf/0.1/gender>\t"female" .`].join('\n');
    expect(parsePeople(nt)).toEqual([{ id: '1234', surname: 'SÜD "X"', name: '', gender: 'f' }]);
  });
  it('rifiuta un file che non contiene triple', () => expect(() => parsePeople('<html>')).toThrow(DataFormatError));
});

describe('file caricati a mano', () => {
  const organs = [{ id: '3502', name: 'II COMMISSIONE (GIUSTIZIA)', kind: organKind('II COMMISSIONE (GIUSTIZIA)') }];
  const persona = (id: number) => `http://dati.camera.it/ocd/persona.rdf/p${id}`;

  it('legge il JSON SPARQL', () => {
    const json = JSON.stringify({ results: { bindings: [
      { persona: { value: persona(300100) }, cognome: { value: 'ROSSI' }, nome: { value: 'ANNA' }, genere: { value: 'female' }, collegio: { value: 'LAZIO 1 - P01' }, nomeGruppo: { value: 'PARTITO DEMOCRATICO (PD-IDP) (18.10.2022' } },
    ] } });
    expect(parseRegistry(json, GROUPS, organs)).toEqual([{ id: '300100', surname: 'ROSSI', name: 'ANNA', gender: 'f', group: '2', constituency: 'LAZIO 1 - P01' }]);
  });
  it('legge il CSV con virgolette, punto e virgola e più righe per persona', () => {
    const csv = `"persona";"cognome";"nome";"genere";"commissione"\r\n${persona(300100)};"ROSSI; DE";ANNA;female;\r\n${persona(300100)};"ROSSI; DE";ANNA;female;II COMMISSIONE (GIUSTIZIA)\r\n`;
    expect(parseRegistry(csv, GROUPS, organs)).toEqual([{ id: '300100', surname: 'ROSSI; DE', name: 'ANNA', gender: 'f', organs: [{ o: '3502' }] }]);
  });
  it('legge le commissioni e segnala quelle sconosciute', () => {
    const table = parseMemberships(`persona,commissione\n${persona(300100)},II  COMMISSIONE (GIUSTIZIA)\n${persona(300100)},COMMISSIONE NUOVA`, organs);
    expect(table.byPerson.get('300100')).toEqual(['3502']);
    expect(table.unknownOrgans).toEqual(['COMMISSIONE NUOVA']);
  });
  it('rifiuta i file sbagliati con un messaggio chiaro', () => {
    expect(() => parseRegistry('a,b\n1,2', GROUPS, organs)).toThrow(/cognome/);
    expect(() => readRows('{"x":1}')).toThrow(/SPARQL/);
    expect(() => readRows('{"x":')).toThrow(/JSON/);
    expect(() => parseRoster('no')).toThrow(DataFormatError);
  });
});
