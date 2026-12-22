/** Quando ricordare il ripasso, e per quanti. Regole pure: le usa l'app Android per programmare le notifiche. */
import { SKILLS } from './modes.ts';
import type { Skill } from './modes.ts';
import { addDays, dayKey, isDue } from './progress.ts';
import type { Progress } from './progress.ts';

/** Quanti giorni di promemoria si programmano: poi, se l'app non viene più aperta, tace. */
export const REMINDER_DAYS = 30;

export const dueIds = (progress: Progress, ids: string[], skill: Skill, day: string): string[] =>
  ids.filter((id) => isDue(progress.cards[id]?.[skill], day));

/** Quanti deputati saranno da ripassare quel giorno, per una qualunque abilità. */
const dueCount = (progress: Progress, ids: string[], day: string): number =>
  new Set(SKILLS.flatMap((skill) => dueIds(progress, ids, skill, day))).size;

/** Per il widget del ripasso: il conteggio di oggi e dei giorni dopo, se l'app non viene più aperta. */
export const dueCalendar = (progress: Progress, ids: string[], from: string): { from: string; counts: number[] } =>
  ({ from, counts: Array.from({ length: REMINDER_DAYS }, (_, i) => dueCount(progress, ids, addDays(from, i))) });

export interface Reminder {
  at: Date;
  count: number;
}

/** Un promemoria per ogni giorno, all'ora `time` (HH:MM), in cui ci sarà almeno un deputato da ripassare. */
export function reminderPlan(progress: Progress, ids: string[], time: string, now: Date): Reminder[] {
  const [hours = 18, minutes = 0] = time.split(':').map(Number);
  const plan: Reminder[] = [];
  for (let i = 0; i < REMINDER_DAYS; i++) {
    const day = addDays(dayKey(now), i);
    const at = new Date(`${day}T00:00:00`);
    at.setHours(hours, minutes);
    const count = dueCount(progress, ids, day);
    if (count && at > now) plan.push({ at, count });
  }
  return plan;
}

/** Quanti deputati tiene in rotazione il widget. */
const WIDGET_SIZE = 40;

/** Per il widget: prima quelli da ripassare, poi quelli mai visti; se non bastano, tutti. */
export function widgetIds(progress: Progress, ids: string[], day: string): string[] {
  const due = dueIds(progress, ids, 'volto', day);
  const unseen = ids.filter((id) => !progress.cards[id]?.volto);
  const first = [...due, ...unseen];
  return (first.length >= 8 ? first : [...first, ...ids.filter((id) => !first.includes(id))]).slice(0, WIDGET_SIZE);
}
