import { describe, expect, it } from 'vitest';
import { MAX_REVIEWS, planSession, todayPlan, withRetry } from '../../src/quiz/plan.ts';
import type { PlanInput } from '../../src/quiz/plan.ts';
import { emptyProgress, learnedToday, parseProgress, recordAnswer } from '../../src/quiz/progress.ts';
import { packSession, summarize, unpackSession } from '../../src/quiz/session.ts';
import { deputy, rowMap, seeded } from './helpers.ts';

const TODAY = '2026-12-22';
const everyone = Array.from({ length: 80 }, (_, i) => deputy(i + 1));
const input = (extra: Partial<PlanInput> = {}): PlanInput => ({ everyone, progress: emptyProgress(), today: TODAY, newPerDay: 10, prominence: () => 0, ...extra });
const context = { everyone, familyOf: (d: { group: string }) => d.group, map: rowMap(80), progress: emptyProgress(), random: seeded() };
const card = (box: number, due = TODAY) => ({ box, due, seen: 1, missed: 0 });

describe('piano di oggi', () => {
  it('chi è più noto si incontra prima; i volti nuovi già visti oggi si scalano', () => {
    expect(todayPlan(input({ prominence: (d) => Number(d.id === '50') })).fresh.map((d) => d.id).slice(0, 3)).toEqual(['50', '1', '2']);
    let progress = emptyProgress();
    for (const id of ['1', '2', '3']) progress = recordAnswer(progress, id, 'volto', true, TODAY);
    progress = recordAnswer(progress, '1', 'volto', true, TODAY);
    expect(learnedToday(progress, TODAY)).toBe(3);
    expect(todayPlan(input({ progress })).fresh).toHaveLength(7);
    expect(todayPlan(input({ progress, today: '2026-12-23' })).fresh).toHaveLength(10);
    expect(parseProgress(JSON.parse(JSON.stringify(progress)))).toEqual(progress);
  });
  it('i ripassi più in ritardo prima, al massimo venti, con difficoltà crescente', () => {
    const progress = emptyProgress();
    for (let i = 1; i <= 30; i++) progress.cards[i] = { volto: card(1, `2026-12-${String(22 - (i % 20)).padStart(2, '0')}`) };
    const { reviews } = todayPlan(input({ progress }));
    expect(reviews).toHaveLength(MAX_REVIEWS);
    expect(reviews[0]!.deputy.id).toBe('19');
    const mode = (box: number) => todayPlan(input({ progress: { ...emptyProgress(), cards: { 1: { volto: card(box) } } } })).reviews[0]!.mode;
    expect([mode(1), mode(2), mode(3)]).toEqual(['classica', 'volto', 'manuale']);
  });
  it('comprende gruppi e seggi in scadenza, ma non i seggi di chi non ne ha', () => {
    const list = [deputy(1), deputy(2, { seat: null }), ...everyone.slice(2)];
    const progress = { ...emptyProgress(), cards: { 1: { gruppo: card(1), seggio: card(1) }, 2: { seggio: card(1) } } };
    expect(todayPlan(input({ everyone: list, progress })).reviews.map((r) => r.mode).sort()).toEqual(['chi-siede', 'gruppo']);
  });
});

describe('partita di oggi', () => {
  it('ogni volto nuovo è presentato prima di essere chiesto, e non subito dopo', () => {
    const progress = { ...emptyProgress(), cards: Object.fromEntries(everyone.slice(0, 12).map((d) => [d.id, { volto: card(1) }])) };
    const plan = todayPlan(input({ progress }));
    const { questions } = planSession(plan, { ...context, progress });
    expect(questions).toHaveLength(12 + 10 * 2);
    for (const d of plan.fresh) {
      const [intro, asked, ...more] = questions.flatMap((q, i) => (q.deputy === d ? [i] : []));
      expect(more).toEqual([]);
      expect(questions[intro!]!.role).toBe('presenta');
      expect(asked! - intro!).toBeGreaterThan(1);
      expect(questions[asked!]!.options).toHaveLength(4);
    }
  });
  it('funziona anche con un solo volto nuovo o senza ripassi', () => {
    expect(planSession({ reviews: [], fresh: [everyone[0]!] }, context).questions).toHaveLength(2);
    expect(planSession({ reviews: [], fresh: [] }, context).questions).toEqual([]);
  });
  it('un errore torna in fondo al massimo due volte e non cambia il punteggio', () => {
    let s = planSession({ reviews: [{ deputy: everyone[0]!, mode: 'classica' }, { deputy: everyone[1]!, mode: 'classica' }], fresh: [] }, context);
    const [first, second] = s.questions;
    s = withRetry(s, first!);
    s = withRetry(s, s.questions[2]!);
    s = withRetry(s, s.questions[3]!);
    expect(s.questions).toHaveLength(4);
    const answer = (q: typeof first, correct: boolean) => ({ id: q!.deputy.id, correct, points: Number(correct) });
    const played = { ...s, answers: [answer(first, false), answer(second, true), answer(first, false), answer(first, true)] };
    expect(summarize(played)).toMatchObject({ total: 2, correct: 1, countsForRecord: false });
    const half = { ...played, answers: played.answers.slice(0, 2) };
    expect(unpackSession(JSON.parse(JSON.stringify(packSession(half, TODAY))), (id) => everyone.find((d) => d.id === id), TODAY)).toEqual(half);
  });
});
