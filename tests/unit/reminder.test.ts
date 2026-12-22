import { dueCalendar, widgetIds } from '../../src/quiz/reminder.ts';
import { describe, expect, it } from 'vitest';
import { emptyProgress } from '../../src/quiz/progress.ts';
import { REMINDER_DAYS, reminderPlan } from '../../src/quiz/reminder.ts';

const card = (due: string) => ({ box: 1, due, seen: 1, missed: 0 });
const now = new Date('2026-03-10T12:00:00');

describe('promemoria di ripasso', () => {
  it('non ne programma se non c’è nulla da ripassare', () => {
    expect(reminderPlan(emptyProgress(), ['1'], '18:00', now)).toEqual([]);
  });

  it('parte dal giorno della scadenza e conta ogni deputato una volta sola', () => {
    const progress = { ...emptyProgress(), cards: { '1': { volto: card('2026-03-12'), seggio: card('2026-03-12') }, '2': { volto: card('2026-03-13') } } };
    const plan = reminderPlan(progress, ['1', '2'], '08:30', now);
    expect(plan).toHaveLength(REMINDER_DAYS - 2);
    expect([plan[0]!.at.getDate(), plan[0]!.at.getHours(), plan[0]!.at.getMinutes(), plan[0]!.count]).toEqual([12, 8, 30, 1]);
    expect(plan[1]!.count).toBe(2);
  });

  it('salta l’ora di oggi già passata e chi non è più in carica', () => {
    const progress = { ...emptyProgress(), cards: { '1': { volto: card('2026-03-10') }, '9': { volto: card('2026-03-10') } } };
    expect(reminderPlan(progress, ['1'], '09:00', now)[0]!.at.getDate()).toBe(11);
    expect(reminderPlan(progress, ['1'], '18:00', now)[0]).toMatchObject({ count: 1 });
  });
});

describe('elenco del widget', () => {
  const ids = Array.from({ length: 60 }, (_, i) => String(i));
  const card = (due: string) => ({ volto: { box: 1, due, seen: 1, missed: 0 } });

  it('mette prima quelli da ripassare e salta quelli che non lo sono ancora', () => {
    const list = widgetIds({ version: 1, cards: { '5': card('2026-01-01'), '6': card('2099-01-01') }, records: {}, days: {}, notes: {}, confused: {}, fresh: { day: '', count: 0 } }, ids, '2026-06-01');
    expect(list[0]).toBe('5');
    expect(list).not.toContain('6');
    expect(list).toHaveLength(40);
  });

  it('senza candidati usa tutti', () => {
    const cards = Object.fromEntries(ids.map((id) => [id, card('2099-01-01')]));
    expect(widgetIds({ version: 1, cards, records: {}, days: {}, notes: {}, confused: {}, fresh: { day: '', count: 0 } }, ids, '2026-06-01')).toHaveLength(40);
  });
});

it('calendario del ripasso: conta una volta chi è da ripassare per volto e seggio', () => {
  const skill = (due: string) => ({ box: 1, due, seen: 1, missed: 0 });
  const cards = { a: { volto: skill('2026-06-01'), seggio: skill('2026-06-01') }, b: { volto: skill('2026-06-03') } };
  const { from, counts } = dueCalendar({ version: 1, cards, records: {}, days: {}, notes: {}, confused: {}, fresh: { day: '', count: 0 } }, ['a', 'b'], '2026-06-01');
  expect(from).toBe('2026-06-01');
  expect(counts.slice(0, 3)).toEqual([1, 1, 2]);
});
