import { describe, expect, it } from 'vitest';
import { confusedWith, emptyProgress, noteConfusion, parseProgress, recordAnswer, writeNote } from '../../src/quiz/progress.ts';
import { createSession, dailySession, distractors, evaluate, packSession, summarize, unpackSession } from '../../src/quiz/session.ts';
import type { Setup } from '../../src/quiz/session.ts';
import { deputy, rowMap, seeded } from './helpers.ts';

const TODAY = '2026-12-22';
const everyone = Array.from({ length: 80 }, (_, i) => deputy(i + 1));
const map = rowMap(80);
const familyOf = (d: { group: string }) => d.group;
const setup = (extra: Partial<Setup> = {}): Setup => ({
  mode: 'classica', pool: everyone, everyone, closed: false, familyOf, rounds: 10, order: 'casuale', askGroup: true,
  progress: emptyProgress(), today: TODAY, map, random: seeded(), ...extra,
});
const ids = (s: ReturnType<typeof createSession>) => s.questions.map((q) => [q.deputy.id, ...q.options.map((o) => o.id)]);

describe('sfida del giorno', () => {
  it('è uguale per tutti, anche se l\'elenco arriva in un altro ordine, e cambia ogni giorno', () => {
    const one = dailySession(everyone, familyOf, map, TODAY);
    expect(ids(dailySession([...everyone].reverse(), familyOf, map, TODAY))).toEqual(ids(one));
    expect(ids(dailySession(everyone, familyOf, map, '2026-12-23'))).not.toEqual(ids(one));
    expect(new Set(one.questions.map((q) => q.deputy.id)).size).toBe(10);
  });
});

describe('partita a metà', () => {
  const find = (id: string) => everyone.find((d) => d.id === id);
  const played = () => {
    const s = createSession(setup({ limit: 10 }));
    return { ...s, answers: [{ id: s.questions[0]!.deputy.id, correct: true, points: 1 }] };
  };
  it('si salva e si riprende identica', () => {
    const s = played();
    expect(unpackSession(JSON.parse(JSON.stringify(packSession(s, TODAY))), find, TODAY)).toEqual(s);
  });
  it('non si riprende se è di ieri, se manca un deputato o se il testo è rovinato', () => {
    const saved = packSession(played(), TODAY);
    expect(unpackSession(saved, find, '2026-12-23')).toBeNull();
    expect(unpackSession(saved, () => undefined, TODAY)).toBeNull();
    for (const bad of [null, 3, {}, { day: TODAY }, { ...saved, mode: 'boh' }]) expect(unpackSession(bad, find, TODAY)).toBeNull();
  });
});

describe('volti confusi', () => {
  it('lo scambio vale nei due sensi e si dimentica quando li si distingue', () => {
    let p = noteConfusion(emptyProgress(), '10', '4', ['10', '4', '6', '8']);
    expect(confusedWith(p, '4')).toEqual(['10']);
    expect(confusedWith(p, '10')).toEqual(['4']);
    p = noteConfusion(p, '4', '4', ['4', '6', '8']);
    expect(confusedWith(p, '4')).toEqual(['10']);
    p = noteConfusion(p, '4', '4', ['4', '10']);
    expect(p.confused).toEqual({});
  });
  it('chi si confonde torna tra le opzioni', () => {
    const progress = noteConfusion(emptyProgress(), '10', '44', []);
    for (let seed = 1; seed < 20; seed++) expect(distractors(everyone[9]!, setup({ progress }), seeded(seed)).map((d) => d.id)).toContain('44');
  });
});

describe('modalità nuove', () => {
  const ask = (mode: 'gruppo' | 'carte') => createSession(setup({ mode, limit: 5 }));
  it('gruppo: conta solo il gruppo giusto; il tempo scaduto è un errore', () => {
    const s = ask('gruppo');
    const q = s.questions[0]!;
    const check = (reply: Parameters<typeof evaluate>[2]) => evaluate(s, q, reply, { familyOf, map }).correct;
    expect(check({ kind: 'gruppo', group: q.deputy.group })).toBe(true);
    expect(check({ kind: 'gruppo', group: 'altro' })).toBe(false);
    expect(check({ kind: 'scaduto' })).toBe(false);
    expect(s.limit).toBe(5);
  });
  it('carte: senza tempo e senza record', () => {
    const s = ask('carte');
    expect(s.limit).toBe(0);
    expect(summarize({ ...s, answers: s.questions.map((q) => ({ id: q.deputy.id, correct: true, points: 1 })) }).countsForRecord).toBe(false);
  });
});

it('appunti, scambi e abilità sul gruppo passano nella copia dei progressi', () => {
  let p = recordAnswer(writeNote(emptyProgress(), '7', 'occhiali tondi'), '7', 'gruppo', true, TODAY);
  p = noteConfusion(p, '7', '9', []);
  expect(parseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
  expect(writeNote(p, '7', '  ').notes).toEqual({});
  expect(parseProgress({ version: 1, cards: {}, notes: { x: 'a', 5: 3 }, confused: { '1-2': 'z', a: 1 } })).toEqual(emptyProgress());
});
