/** Partita in corso. */
import { batch, computed, effect, signal } from '@preact/signals';
import type { Deputy } from '../../core/types.ts';
import { modeInfo } from '../../quiz/modes.ts';
import { isDue, knowledge, noteConfusion } from '../../quiz/progress.ts';
import { createSession, dailySession, evaluate, packSession, setupProblem, summarize, unpackSession } from '../../quiz/session.ts';
import type { Answer, Reply, Session } from '../../quiz/session.ts';
import { activeDeputies, deputiesById, filterDeputies, seatMap } from './data.ts';
import type { DeputyView } from './data.ts';
import { navigate } from './router.ts';
import { play, preloadSounds } from './sound.ts';
import { dailyResult, noteAnswer, noteRecord, progress, quizSetup, savedSession, selection, settings, today } from './store.ts';

export const session = signal<Session | null>(null);
/** Risposta appena data, finché si guarda la correzione. */
export const lastAnswer = signal<{ answer: Answer; reply: Reply } | null>(null);
export const previousRecord = signal<number | null>(null);
export const position = computed(() => (session.value ? session.value.answers.length - (lastAnswer.value ? 1 : 0) : 0));
export const finished = computed(() => !!session.value && !lastAnswer.value && session.value.answers.length >= session.value.questions.length);

const family = (d: Deputy): string => deputiesById.value.get(d.id)?.family ?? '';

/** Deputati che rispondono ai filtri scelti nella pagina iniziale. */
export const pool = computed<DeputyView[]>(() => {
  const { source, group, organ, region, study, mode } = quizSetup.value;
  if (source === 'selezione') return selection.value.flatMap((id) => deputiesById.value.get(id) ?? []).filter((d) => d.active);
  const found = filterDeputies(activeDeputies.value, { group, organ, region });
  if (!study) return found;
  const { skill } = modeInfo(mode);
  const day = today();
  return found.filter((d) => {
    if (study === 'da-ripassare') return isDue(progress.value.cards[d.id]?.[skill], day);
    const level = knowledge(progress.value, d.id, skill, settings.value.learnAfter);
    return study === 'nuovi' ? level === 'nuovo' : level !== 'imparato';
  });
});

/** Perché non si può iniziare con le scelte fatte, oppure `null`. */
export const problem = computed<string | null>(() => {
  const { source, group, mode, study } = quizSetup.value;
  if (source === 'selezione' && !selection.value.length) return 'Scegli prima i deputati da allenare.';
  if (source === 'tutti' && mode === 'gruppo' && group) return 'Hai già scelto un gruppo: togli quel filtro per indovinarlo.';
  if (source === 'tutti' && study && !pool.value.length) {
    return study === 'da-ripassare' ? 'Oggi non hai nessuno da ripassare qui.' : study === 'nuovi' ? 'Qui li hai già visti tutti.' : 'Qui li hai già imparati tutti.';
  }
  return setupProblem(pool.value, mode);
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
    limit: setup.limit,
    progress: progress.value,
    today: today(),
    map: seatMap.value!,
  });
  open();
}

function open(): void {
  lastAnswer.value = null;
  previousRecord.value = null;
  preloadSounds();
  play('inizio');
  navigate('/allenamento');
}

export const startTraining = (): void =>
  begin(pool.value, quizSetup.value.source === 'selezione' ? pool.value.length : quizSetup.value.rounds, false);

export function startDaily(): void {
  session.value = dailySession(activeDeputies.value, family, seatMap.value!, today());
  open();
}

/** C'è una partita iniziata e non finita. */
export const unfinished = computed(() => !!session.value && !finished.value);
export const resume = (): void => navigate('/allenamento');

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
  if (value.kind === 'scelta' && modeInfo(current.mode).skill === 'volto') {
    progress.value = noteConfusion(progress.value, answer.id, value.id, question.options.map((o) => o.id));
  }
  play(answer.correct ? 'giusto' : 'sbagliato');
  if (__APP__ && settings.value.vibration) void import('./device.ts').then((device) => device.vibrate(answer.correct));
}

export function next(): void {
  lastAnswer.value = null;
  if (!finished.value) return;
  const summary = summarize(session.value!);
  const { mode, daily, answers } = session.value!;
  if (daily) dailyResult.value = { day: daily, answers: answers.map((a) => a.correct) };
  previousRecord.value = summary.countsForRecord ? noteRecord(mode, summary.accuracy) : (progress.value.records[mode] ?? null);
}

export function leave(): void {
  session.value = null;
  lastAnswer.value = null;
}

/** Nelle carte la risposta si è già vista: si passa subito alla prossima. */
export const replyCard = (known: boolean): void => batch(() => {
  reply({ kind: 'carta', known });
  next();
});

// La partita salvata si riprende appena ci sono i dati, poi ogni risposta la aggiorna.
let restored = false;
effect(() => {
  if (!activeDeputies.value.length || !seatMap.value) return;
  if (!restored) {
    restored = true;
    session.value ??= unpackSession(savedSession.peek(), (id) => deputiesById.peek().get(id), today());
  }
  const current = session.value;
  savedSession.value = current && current.answers.length < current.questions.length ? packSession(current, today()) : null;
});
