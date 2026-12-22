/** Partita in corso. */
import { computed, signal } from '@preact/signals';
import type { Deputy } from '../../core/types.ts';
import { modeInfo } from '../../quiz/modes.ts';
import { createSession, evaluate, summarize } from '../../quiz/session.ts';
import type { Answer, Reply, Session } from '../../quiz/session.ts';
import { activeDeputies, deputiesById, filterDeputies, seatMap } from './data.ts';
import type { DeputyView } from './data.ts';
import { navigate } from './router.ts';
import { play, preloadSounds } from './sound.ts';
import { noteAnswer, noteRecord, progress, quizSetup, selection, settings, today } from './store.ts';

export const session = signal<Session | null>(null);
/** Risposta appena data, finché si guarda la correzione. */
export const lastAnswer = signal<{ answer: Answer; reply: Reply } | null>(null);
export const previousRecord = signal<number | null>(null);
export const position = computed(() => (session.value ? session.value.answers.length - (lastAnswer.value ? 1 : 0) : 0));
export const finished = computed(() => !!session.value && !lastAnswer.value && session.value.answers.length >= session.value.questions.length);

const family = (d: Deputy): string => deputiesById.value.get(d.id)?.family ?? '';

/** Deputati che rispondono ai filtri scelti nella pagina iniziale. */
export const pool = computed<DeputyView[]>(() => {
  const { source, group, organ } = quizSetup.value;
  if (source === 'selezione') return selection.value.flatMap((id) => deputiesById.value.get(id) ?? []).filter((d) => d.active);
  return filterDeputies(activeDeputies.value, { group, organ });
});

function begin(deputies: DeputyView[], rounds: number, review: boolean): void {
  const setup = quizSetup.value;
  const byGroup = setup.source === 'tutti' && setup.group !== '';
  session.value = createSession({
    mode: setup.mode,
    pool: deputies,
    everyone: activeDeputies.value,
    // Come nel sito originale: con un gruppo scelto, o almeno quattro nomi scelti a mano, le opzioni restano lì dentro.
    closed: !review && (byGroup || (setup.source === 'selezione' && deputies.length >= 4)),
    familyOf: family,
    rounds,
    order: review ? 'casuale' : setup.order,
    askGroup: !byGroup || review,
    review,
    progress: progress.value,
    today: today(),
    map: seatMap.value!,
  });
  lastAnswer.value = null;
  previousRecord.value = null;
  preloadSounds();
  play('inizio');
  navigate('/allenamento');
}

export const startTraining = (): void =>
  begin(pool.value, quizSetup.value.source === 'selezione' ? pool.value.length : quizSetup.value.rounds, false);

export function startReview(ids: string[]): void {
  const deputies = ids.flatMap((id) => deputiesById.value.get(id) ?? []);
  if (deputies.length) begin(deputies, deputies.length, true);
}

export function reply(value: Reply): void {
  const current = session.value;
  const question = current?.questions[position.value];
  if (!current || !question || lastAnswer.value) return;
  const answer = evaluate(current, question, value, { familyOf: family, map: seatMap.value! });
  session.value = { ...current, answers: [...current.answers, answer] };
  lastAnswer.value = { answer, reply: value };
  noteAnswer(answer.id, modeInfo(current.mode).skill, answer.correct);
  play(answer.correct ? 'giusto' : 'sbagliato');
  if (__APP__ && settings.value.vibration) void import('./device.ts').then((device) => device.vibrate(answer.correct));
}

export function next(): void {
  lastAnswer.value = null;
  if (!finished.value) return;
  const summary = summarize(session.value!);
  const { mode } = session.value!;
  previousRecord.value = summary.countsForRecord ? noteRecord(mode, summary.accuracy) : (progress.value.records[mode] ?? null);
}

export function leave(): void {
  session.value = null;
  lastAnswer.value = null;
}
