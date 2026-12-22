/**
 * Ripetizione dilazionata (metodo Leitner): chi sai torna sempre più di rado, chi sbagli torna subito.
 * Tutto resta nel dispositivo di chi studia.
 */
import type { Mode, Skill } from './modes.ts';

/** Giorni di attesa prima del ripasso, per ogni livello. */
export const INTERVALS = [0, 1, 3, 7, 16, 35];
/** Quante risposte esatte di fila servono, di norma, perché un deputato conti come imparato. Si sceglie nelle impostazioni. */
export const DEFAULT_LEARNED = 3;
export const MAX_LEARNED = 10;

export interface Card {
  box: number;
  /** Giorno del prossimo ripasso, AAAA-MM-GG. */
  due: string;
  seen: number;
  missed: number;
  /** Risposte esatte di fila. Manca nei progressi salvati prima che esistesse. */
  streak?: number;
}

export interface Progress {
  version: 1;
  cards: Record<string, Partial<Record<Skill, Card>>>;
  /** Precisione migliore per modalità, in percentuale. */
  records: Partial<Record<Mode, number>>;
  /** Risposte per giorno: [date, giuste]. */
  days: Record<string, [answered: number, correct: number]>;
}

export const emptyProgress = (): Progress => ({ version: 1, cards: {}, records: {}, days: {} });

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + days);
  return dayKey(date);
}

/** Nei progressi vecchi il livello di ripasso dice quante volte, almeno, è stato riconosciuto di fila. */
export const streakOf = (card: Card): number => card.streak ?? card.box;

export const isDue = (card: Card | undefined, today: string): boolean => !!card && card.due <= today;

/** Nuovo stato di una scheda dopo una risposta. Rispondere bene più volte nello stesso giorno non fa salire di livello. */
export function answerCard(card: Card | undefined, correct: boolean, today: string): Card {
  const seen = (card?.seen ?? 0) + 1;
  if (!correct) return { box: 0, due: today, seen, missed: (card?.missed ?? 0) + 1, streak: 0 };
  const streak = (card ? streakOf(card) : 0) + 1;
  // Il prossimo ripasso si allontana al più una volta al giorno; le risposte esatte si contano tutte.
  if (card && !isDue(card, today)) return { ...card, seen, streak };
  const box = Math.min((card?.box ?? 0) + 1, INTERVALS.length - 1);
  return { box, due: addDays(today, INTERVALS[box]!), seen, missed: card?.missed ?? 0, streak };
}

const KEEP_DAYS = 120;

export function recordAnswer(progress: Progress, id: string, skill: Skill, correct: boolean, today: string): Progress {
  const [answered, right] = progress.days[today] ?? [0, 0];
  const days = { ...progress.days, [today]: [answered + 1, right + (correct ? 1 : 0)] as [number, number] };
  const oldest = addDays(today, -KEEP_DAYS);
  for (const day of Object.keys(days)) if (day < oldest) delete days[day];
  return {
    ...progress,
    days,
    cards: { ...progress.cards, [id]: { ...progress.cards[id], [skill]: answerCard(progress.cards[id]?.[skill], correct, today) } },
  };
}

export type Knowledge = 'nuovo' | 'in-studio' | 'imparato';

export function knowledge(progress: Progress, id: string, skill: Skill, needed = DEFAULT_LEARNED): Knowledge {
  const card = progress.cards[id]?.[skill];
  if (!card) return 'nuovo';
  return streakOf(card) >= needed ? 'imparato' : 'in-studio';
}

/** Giorni consecutivi di studio fino a oggi (o a ieri, se oggi non si è ancora iniziato). */
export function streak(progress: Progress, today: string): number {
  let day = progress.days[today] ? today : addDays(today, -1);
  let count = 0;
  while (progress.days[day]) {
    count++;
    day = addDays(day, -1);
  }
  return count;
}

/** Controlla un file di progressi importato; scarta ciò che non riconosce. */
export function parseProgress(value: unknown): Progress | null {
  if (!value || typeof value !== 'object' || (value as Progress).version !== 1) return null;
  const raw = value as Record<string, unknown>;
  const result = emptyProgress();
  const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (!isObject(raw['cards'])) return null;
  for (const [id, skills] of Object.entries(raw['cards'])) {
    if (!/^\d+$/.test(id) || !isObject(skills)) continue;
    for (const skill of ['volto', 'seggio'] as const) {
      const card = skills[skill];
      if (!isObject(card) || !isDay(card['due'])) continue;
      (result.cards[id] ??= {})[skill] = {
        box: Math.min(count(card['box']), INTERVALS.length - 1), due: card['due'], seen: count(card['seen']), missed: count(card['missed']),
        ...(card['streak'] !== undefined && { streak: count(card['streak']) }),
      };
    }
  }
  if (isObject(raw['records'])) {
    for (const [mode, best] of Object.entries(raw['records'])) result.records[mode as Mode] = Math.min(count(best), 100);
  }
  if (isObject(raw['days'])) {
    for (const [day, pair] of Object.entries(raw['days'])) if (isDay(day) && Array.isArray(pair)) result.days[day] = [count(pair[0]), count(pair[1])];
  }
  return result;
}
