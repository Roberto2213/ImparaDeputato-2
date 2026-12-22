/** Quando ricordare il ripasso, e per quanti. Regole pure: le usa l'app Android per programmare le notifiche. */
import type { Skill } from './modes.ts';
import { addDays, dayKey, isDue } from './progress.ts';
import type { Progress } from './progress.ts';

/** Quanti giorni di promemoria si programmano: poi, se l'app non viene più aperta, tace. */
export const REMINDER_DAYS = 30;

export const dueIds = (progress: Progress, ids: string[], skill: Skill, day: string): string[] =>
  ids.filter((id) => isDue(progress.cards[id]?.[skill], day));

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
    const count = new Set([...dueIds(progress, ids, 'volto', day), ...dueIds(progress, ids, 'seggio', day)]).size;
    if (count && at > now) plan.push({ at, count });
  }
  return plan;
}
