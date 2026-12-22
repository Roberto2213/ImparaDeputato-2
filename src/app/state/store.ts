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

export const NEW_PER_DAY = [0, 5, 10, 20, 30];
export type Theme = 'sistema' | 'chiaro' | 'scuro';

export interface Settings {
  theme: Theme;
  sounds: boolean;
  /** Dopo una risposta giusta passa da solo alla domanda successiva. */
  autoNext: boolean;
  /** Risposte esatte di fila perché un deputato conti come imparato. */
  learnAfter: number;
  /** Volti nuovi nell'allenamento di oggi. */
  newPerDay: number;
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
    newPerDay: NEW_PER_DAY.includes(r['newPerDay'] as number) ? (r['newPerDay'] as number) : 10,
    reminder: r['reminder'] === true,
    reminderTime: typeof r['reminderTime'] === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(r['reminderTime']) ? r['reminderTime'] : '18:00',
    vibration: r['vibration'] !== false,
  };
});

/** A che punto si è con un deputato, nell'abilità della modalità scelta. */
export type Study = '' | 'nuovi' | 'da-imparare' | 'da-ripassare';
/** Secondi per rispondere tra cui scegliere; 0 = senza limite. */
export const LIMITS = [0, 5, 10, 20];

export interface QuizSetup {
  mode: Mode;
  source: 'tutti' | 'selezione';
  group: string;
  organ: string;
  region: string;
  study: Study;
  limit: number;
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
    region: text('region'),
    study: ['nuovi', 'da-imparare', 'da-ripassare'].includes(text('study')) ? (text('study') as Study) : '',
    limit: LIMITS.includes(r['limit'] as number) ? (r['limit'] as number) : 0,
    rounds: typeof r['rounds'] === 'number' && r['rounds'] >= 1 ? Math.min(100, Math.floor(r['rounds'])) : 10,
    order: r['order'] === 'casuale' ? 'casuale' : 'mirato',
  };
});

export const selection = stored<string[]>('selezione', (raw) =>
  Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);

export const progress = stored<Progress>('progressi', (raw) => parseProgress(raw) ?? emptyProgress());

/** Partita a metà: se il telefono chiude l'app, o si ricarica la pagina, si riprende da lì. */
export const savedSession = stored<unknown>('partita', (raw) => raw);

/** Esito dell'ultima sfida del giorno finita. */
export interface DailyResult {
  day: string;
  answers: boolean[];
}
export const dailyResult = stored<DailyResult | null>('sfida', (raw) => {
  const r = object(raw);
  return typeof r['day'] === 'string' && Array.isArray(r['answers']) ? { day: r['day'], answers: r['answers'].map((a) => a === true) } : null;
});

const clock = signal(dayKey(new Date()));
const checkDay = () => (clock.value = dayKey(new Date()));
document.addEventListener('visibilitychange', checkDay);
setInterval(checkDay, 60_000);
/** Il giorno di oggi. Chi lo usa si aggiorna da solo a mezzanotte, o riaprendo l'app il giorno dopo. */
export const today = (): string => (clock.value, dayKey(new Date()));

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
  if (theme === 'sistema') delete document.documentElement.dataset['tema'];
  else document.documentElement.dataset['tema'] = theme;
});
