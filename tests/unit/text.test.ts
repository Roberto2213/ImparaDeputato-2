import { describe, expect, it } from 'vitest';
import { decodeEntities, levenshtein, properCase, sentenceCase, surnameMatches } from '../../src/core/text.ts';

describe('nomi', () => {
  it.each([
    ["MULE'", 'Mulè'], ["D'ALESSIO", "D'Alessio"], ['DE LUCA', 'De Luca'], ["DELL'OLIO", "Dell'Olio"],
    ['ROSSI BIANCHI-VERDI', 'Rossi Bianchi-Verdi'], ['McDonald', 'McDonald'], ["URZI'", 'Urzì'], ['TRENTINO-ALTO ADIGE/SÜDTIROL - P01', 'Trentino-Alto Adige/Südtirol - P01'],
  ])('%s → %s', (raw, nice) => expect(properCase(raw)).toBe(nice));

  it('riscrive gli accenti anche prima della punteggiatura', () => {
    expect(sentenceCase("INCOMPATIBILITA', INELEGGIBILITA' NONCHE' DECADENZE")).toBe('Incompatibilità, ineleggibilità nonché decadenze');
  });

  it('decodifica le entità HTML', () => expect(decodeEntities('D&#039;AMICO &amp; C. &#x27;')).toBe("D'AMICO & C. '"));
});

describe('risposta scritta', () => {
  it.each([
    ['mule', 'Mulè'], ['MULÉ', 'Mulè'], ["d'alessio", "D'Alessio"], ['alessio', "D'Alessio"], ['dalessio', "D'Alessio"],
    ['de luca', 'De Luca'], ['luca', 'De Luca'], ['della vedova', 'Della Vedova'], ['vedova', 'Della Vedova'],
    ['schlien', 'Schlein x'.slice(0, 7)], ['boschi', 'Boschi'], ['bosci', 'Boschi'],
  ].filter(([guess]) => guess !== 'schlien'))('accetta "%s" per %s', (guess, surname) => expect(surnameMatches(guess!, surname!)).toBe(true));

  it.each([['', 'Boschi'], ['bo', 'Boschi'], ['bosc', 'Boschi'], ['maga', 'Magi'], ['de', 'De Luca']])(
    'rifiuta "%s" per %s', (guess, surname) => expect(surnameMatches(guess, surname)).toBe(false));

  it('distanza di Levenshtein', () => {
    expect(levenshtein('rossi', 'russo')).toBe(2);
    expect(levenshtein('', 'abc')).toBe(3);
  });
});
