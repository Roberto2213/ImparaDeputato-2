import { describe, expect, it } from 'vitest';
import { answerCard, dayKey, emptyProgress, INTERVALS, isDue, knowledge, parseProgress, recordAnswer, streak } from '../../src/quiz/progress.ts';
import { chooseDeputies, createSession, distractors, eligible, evaluate, seatPoints, setupProblem, summarize } from '../../src/quiz/session.ts';
import type { Setup } from '../../src/quiz/session.ts';
import { deputy, rowMap, seeded } from './helpers.ts';

const TODAY = '2026-12-21';
const everyone = Array.from({ length: 80 }, (_, i) => deputy(i + 1));
const map = rowMap(80);
const familyOf = (d: { group: string }) => d.group;
const setup = (extra: Partial<Setup> = {}): Setup => ({
  mode: 'classica', pool: everyone, everyone, closed: false, familyOf, rounds: 10, order: 'casuale', askGroup: true,
  progress: emptyProgress(), today: TODAY, map, random: seeded(), ...extra,
});

describe('domande', () => {
  it('prepara il numero richiesto di domande, senza ripetizioni', () => {
    const { questions } = createSession(setup({ rounds: 25 }));
    expect(new Set(questions.map((q) => q.deputy.id)).size).toBe(25);
  });
  it('non supera i deputati disponibili né il massimo', () => {
    expect(createSession(setup({ pool: everyone.slice(0, 6), rounds: 10 })).questions).toHaveLength(6);
    expect(createSession(setup({ rounds: 0 })).questions).toHaveLength(1);
  });
  it('dà sempre quattro opzioni diverse, dello stesso sesso, con quella giusta', () => {
    for (const { deputy: d, options } of createSession(setup({ rounds: 60 })).questions) {
      expect(new Set(options).size).toBe(4);
      expect(options).toContain(d);
      expect(options.every((o) => o.gender === d.gender)).toBe(true);
      expect(options.filter((o) => o.group === d.group).length).toBeGreaterThanOrEqual(3);
    }
  });
  it('con un filtro di gruppo le opzioni restano nel gruppo; se non bastano si completano', () => {
    const pool = everyone.filter((d) => d.group === '1');
    expect(distractors(pool[0]!, setup({ pool, closed: true }), seeded()).every((d) => d.group === '1')).toBe(true);
    const tiny = [everyone[0]!, everyone[1]!, everyone[2]!, everyone[3]!];
    expect(distractors(tiny[0]!, setup({ pool: tiny, closed: true }), seeded())).toHaveLength(3);
  });
  it('per i seggi propone i vicini di banco', () => {
    const near = distractors(everyone[39]!, setup({ mode: 'chi-siede' }), seeded());
    expect(near.every((d) => Math.abs(d.seat! - 40) <= 4)).toBe(true);
  });
  it('esclude i cessati e, dove serve, chi non ha un seggio', () => {
    const pool = [deputy(1), deputy(2, { active: false }), deputy(3, { seat: null })];
    expect(eligible(pool, 'classica')).toHaveLength(2);
    expect(eligible(pool, 'mappa')).toHaveLength(1);
    expect(setupProblem(pool, 'classica')).toMatch(/almeno 4/);
    expect(setupProblem([pool[2]!], 'seggio')).toMatch(/seggio/);
    expect(setupProblem(pool, 'manuale')).toBeNull();
  });
  it('in ordine mirato mette prima chi è da ripassare, ma lascia spazio ai nuovi', () => {
    const progress = emptyProgress();
    for (const d of everyone.slice(0, 40)) progress.cards[d.id] = { volto: { box: 1, due: '2026-12-01', seen: 1, missed: 0 } };
    for (const d of everyone.slice(40, 60)) progress.cards[d.id] = { volto: { box: 4, due: '2027-01-30', seen: 4, missed: 0 } };
    const chosen = chooseDeputies(everyone, 'volto', 12, 'mirato', progress, TODAY, seeded()).map((d) => Number(d.id));
    expect(chosen.filter((id) => id <= 40)).toHaveLength(8);
    expect(chosen.filter((id) => id > 60)).toHaveLength(4);
  });
});

describe('correzione', () => {
  const session = createSession(setup({ mode: 'manuale' }));
  const question = { deputy: deputy(7, { surname: 'De Luca', group: '1' }), options: [] };
  const context = { familyOf, map };

  it('nella Manuale servono cognome e gruppo, salvo gruppo già noto', () => {
    const reply = (surname: string, group: string | null) => ({ kind: 'testo' as const, surname, group });
    expect(evaluate(session, question, reply('luca', '1'), context).correct).toBe(true);
    expect(evaluate(session, question, reply('luca', '2'), context).correct).toBe(false);
    expect(evaluate({ ...session, askGroup: false }, question, reply('de luca', null), context).correct).toBe(true);
  });
  it('sulla mappa conta la vicinanza', () => {
    expect(seatPoints(map, 7, 7)).toBe(100);
    expect(seatPoints(map, 8, 7)).toBe(95);
    expect(seatPoints(map, 80, 1)).toBe(0);
    const answer = evaluate({ ...session, mode: 'mappa' }, question, { kind: 'seggio', seat: 9 }, context);
    expect(answer).toMatchObject({ correct: false, points: 91 });
  });
  it('riassume la partita; il ripasso e le partite brevi non fanno record', () => {
    const answers = session.questions.slice(0, 5).map((q, i) => ({ id: q.deputy.id, correct: i > 0, points: i > 0 ? 1 : 0 }));
    expect(summarize({ ...session, answers })).toMatchObject({ total: 5, correct: 4, accuracy: 80, points: 4, countsForRecord: true, mistakes: [session.questions[0]!.deputy] });
    expect(summarize({ ...session, answers, review: true }).countsForRecord).toBe(false);
    expect(summarize({ ...session, answers: answers.slice(0, 4) }).countsForRecord).toBe(false);
  });
});

describe('ripasso', () => {
  it('allunga gli intervalli a ogni risposta giusta e ricomincia dopo un errore', () => {
    let card = answerCard(undefined, true, TODAY);
    expect(card).toEqual({ box: 1, due: '2026-12-22', seen: 1, missed: 0, streak: 1 });
    expect(answerCard(card, true, TODAY)).toMatchObject({ box: 1, due: '2026-12-22', seen: 2 });
    for (let i = 0; i < 6; i++) card = answerCard(card, true, card.due);
    expect(card.box).toBe(INTERVALS.length - 1);
    expect(answerCard(card, false, card.due)).toMatchObject({ box: 0, due: card.due, missed: 1 });
    expect(isDue(undefined, TODAY)).toBe(false);
  });
  it('tiene separati volto e seggio e conta i giorni di fila', () => {
    let progress = recordAnswer(emptyProgress(), '1', 'volto', true, '2026-12-19');
    progress = recordAnswer(progress, '1', 'volto', true, '2026-12-20');
    progress = recordAnswer(progress, '1', 'volto', true, '2026-12-23');
    expect(knowledge(progress, '1', 'volto')).toBe('imparato');
    expect(knowledge(progress, '1', 'seggio')).toBe('nuovo');
    expect(streak(progress, '2026-12-21')).toBe(2);
    expect(streak(progress, '2026-12-23')).toBe(1);
    expect(progress.days['2026-12-19']).toEqual([1, 1]);
  });
  it('importa solo progressi validi', () => {
    const progress = recordAnswer(emptyProgress(), '1', 'volto', false, TODAY);
    expect(parseProgress(JSON.parse(JSON.stringify(progress)))).toEqual(progress);
    expect(parseProgress({ version: 2 })).toBeNull();
    expect(parseProgress(null)).toBeNull();
    expect(parseProgress({ version: 1, cards: { '1': { volto: { box: 99, due: 'x' } }, __proto__x: {} } })!.cards).toEqual({});
  });
  it('usa il giorno locale', () => expect(dayKey(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05'));
});

describe('soglia scelta nelle impostazioni', () => {
  it('conta le risposte esatte di fila, anche nello stesso giorno, e riparte dopo un errore', () => {
    let progress = emptyProgress();
    for (let i = 0; i < 4; i++) progress = recordAnswer(progress, '1', 'volto', true, '2026-03-10');
    expect(knowledge(progress, '1', 'volto', 4)).toBe('imparato');
    expect(knowledge(progress, '1', 'volto', 5)).toBe('in-studio');
    expect(progress.cards['1']!.volto!.box).toBe(1);
    progress = recordAnswer(progress, '1', 'volto', false, '2026-03-10');
    expect(knowledge(progress, '1', 'volto', 1)).toBe('in-studio');
  });
});
