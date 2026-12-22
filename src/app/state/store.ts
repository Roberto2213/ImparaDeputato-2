/** Memoria del dispositivo: preferenze, progressi e selezione personale. */
import { effect, signal } from '@preact/signals';
import type { Signal } from '@preact/signals';
import { dayKey, DEFAULT_LEARNED, emptyProgress, MAX_LEARNED, parseProgress, recordAnswer } from '../../quiz/progress.ts';
import type { Progress } from '../../quiz/progress.ts';
import type { Mode, Skill } from '../../quiz/modes.ts';
import { isMode } from '../../quiz/modes.ts';
import type { Order } from '../../quiz/session.ts';

const load = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

/** Segnale salvato nel browser a ogni modifica. Se lo spazio è pieno o vietato, vale solo per questa visita. */
function stored<T>(key: string, parse: (raw: unknown) => T): Signal<T> {
  const value = signal(parse(load(key)));
  let first = true;
  effect(() => {
    const text = JSON.stringify(value.value);
    if (first) return void (first = false);
    try {
      localStorage.setItem(key, text);
    } catch { /* vedi sopra */ }
  });
  // Due schede aperte non si sovrascrivono a vicenda.
  addEventListener('storage', (e) => {
    if (e.key === key) value.value = parse(load(key));
  });
  return value;
}

export type Theme = 'sistema' | 'chiaro' | 'scuro';

export interface Settings {
  theme: Theme;
  sounds: boolean;
  /** Dopo una risposta giusta passa da solo alla domanda successiva. */
  autoNext: boolean;
  /** Risposte esatte di fila perché un deputato conti come imparato. */
  learnAfter: number;
  /** Le tre voci che seguono valgono solo nell'app Android. */
  reminder: boolean;
  /** Ora del promemoria, HH:MM. */
  reminderTime: string;
  vibration: boolean;
}

const object = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {});

export const settings = stored<Settings>('preferenze', (raw) => {
  const r = object(raw);
  return {
    theme: r['theme'] === 'chiaro' || r['theme'] === 'scuro' ? r['theme'] : 'sistema',
    sounds: r['sounds'] !== false,
    autoNext: r['autoNext'] === true,
    learnAfter: Number.isInteger(r['learnAfter']) && (r['learnAfter'] as number) >= 1 && (r['learnAfter'] as number) <= MAX_LEARNED ? (r['learnAfter'] as number) : DEFAULT_LEARNED,
    reminder: r['reminder'] === true,
    reminderTime: typeof r['reminderTime'] === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(r['reminderTime']) ? r['reminderTime'] : '18:00',
    vibration: r['vibration'] !== false,
  };
});

export interface QuizSetup {
  mode: Mode;
  source: 'tutti' | 'selezione';
  group: string;
  organ: string;
  rounds: number;
  order: Order;
}

export const quizSetup = stored<QuizSetup>('allenamento', (raw) => {
  const r = object(raw);
  const text = (key: string) => (typeof r[key] === 'string' ? r[key] : '');
  return {
    mode: isMode(r['mode']) ? r['mode'] : 'classica',
    source: r['source'] === 'selezione' ? 'selezione' : 'tutti',
    group: text('group'),
    organ: text('organ'),
    rounds: typeof r['rounds'] === 'number' && r['rounds'] >= 1 ? Math.min(100, Math.floor(r['rounds'])) : 10,
    order: r['order'] === 'casuale' ? 'casuale' : 'mirato',
  };
});

export const selection = stored<string[]>('selezione', (raw) =>
  Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);

export const progress = stored<Progress>('progressi', (raw) => parseProgress(raw) ?? emptyProgress());

export const today = (): string => dayKey(new Date());

export function noteAnswer(id: string, skill: Skill, correct: boolean): void {
  progress.value = recordAnswer(progress.value, id, skill, correct, today());
}

/** Salva il record se la precisione è migliore; restituisce quello precedente. */
export function noteRecord(mode: Mode, accuracy: number): number | null {
  const best = progress.value.records[mode] ?? null;
  if (accuracy > (best ?? 0)) progress.value = { ...progress.value, records: { ...progress.value.records, [mode]: accuracy } };
  return best;
}

effect(() => {
  const { theme } = settings.value;
  document.documentElement.style.colorScheme = theme === 'sistema' ? 'light dark' : theme === 'chiaro' ? 'light' : 'dark';
});
