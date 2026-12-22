/**
 * L'allenamento di oggi: prima i ripassi in scadenza, poi pochi volti nuovi.
 * I nuovi vengono presentati e chiesti poco dopo; più uno è conosciuto, più la domanda è difficile.
 */
import type { Deputy, SeatMap } from '../core/types.ts';
import type { Mode } from './modes.ts';
import { isDue, learnedToday } from './progress.ts';
import type { Progress } from './progress.ts';
import { shuffle } from './random.ts';
import type { Random } from './random.ts';
import { distractors, OPTIONS } from './session.ts';
import type { Question, Session } from './session.ts';

/** Ripassi al massimo in un allenamento: oltre stanca, il resto si fa nel successivo. */
export const MAX_REVIEWS = 20;
/** Quanti altri volti passano tra la presentazione di uno nuovo e la sua domanda. */
const GAP = 3;
/** Da questo livello di ripasso si passa a scrivere il cognome: ricordare vale più che riconoscere. */
const RECALL_FROM = 3;

export interface PlanInput {
  everyone: Deputy[];
  progress: Progress;
  today: string;
  /** Volti nuovi al giorno. */
  newPerDay: number;
  /** Volti nuovi in più, chiesti dopo aver finito quelli di oggi. */
  extra?: number;
  /** Chi è più noto o ha un incarico si incontra prima. */
  prominence: (d: Deputy) => number;
}

export interface Plan {
  reviews: { deputy: Deputy; mode: Mode }[];
  fresh: Deputy[];
}

export function todayPlan({ everyone, progress, today, newPerDay, extra = 0, prominence }: PlanInput): Plan {
  const active = everyone.filter((d) => d.active);
  const due: { deputy: Deputy; mode: Mode; since: string }[] = [];
  for (const deputy of active) {
    const cards = progress.cards[deputy.id];
    if (!cards) continue;
    const { volto, gruppo, seggio } = cards;
    if (volto && isDue(volto, today)) {
      const mode = volto.box >= RECALL_FROM ? 'manuale' : volto.box === 2 || volto.seen % 2 === 0 ? 'volto' : 'classica';
      due.push({ deputy, mode, since: volto.due });
    }
    if (gruppo && isDue(gruppo, today)) due.push({ deputy, mode: 'gruppo', since: gruppo.due });
    if (seggio && deputy.seat !== null && isDue(seggio, today)) due.push({ deputy, mode: 'chi-siede', since: seggio.due });
  }
  due.sort((a, b) => a.since.localeCompare(b.since));
  const room = Math.max(0, newPerDay - learnedToday(progress, today)) + extra;
  const fresh = active
    .filter((d) => !progress.cards[d.id]?.volto)
    .sort((a, b) => prominence(b) - prominence(a) || Number(a.id) - Number(b.id))
    .slice(0, room);
  return { reviews: due.slice(0, MAX_REVIEWS).map(({ deputy, mode }) => ({ deputy, mode })), fresh };
}

export const planSize = ({ reviews, fresh }: Plan): number => reviews.length + fresh.length;

interface SessionInput {
  everyone: Deputy[];
  familyOf: (d: Deputy) => string;
  map: SeatMap;
  progress: Progress;
  random?: Random;
}

/** Mette in fila il piano: tra un ripasso e l'altro si presenta un volto nuovo, e lo si chiede poco dopo. */
export function planSession(plan: Plan, { everyone, familyOf, map, progress, random = Math.random }: SessionInput): Session {
  const ask = (deputy: Deputy, mode: Mode): Question => {
    const choice = mode === 'classica' || mode === 'volto' || mode === 'chi-siede';
    const others = choice ? distractors(deputy, { mode, pool: everyone, everyone, closed: false, familyOf, map, progress }, random) : [];
    // Con meno di quattro volti in tutto la scelta non avrebbe senso.
    return { deputy, mode, options: others.length === OPTIONS - 1 ? shuffle([deputy, ...others], random) : [] };
  };
  const reviews = shuffle(plan.reviews, random).map((r) => ask(r.deputy, r.mode));
  const waiting: { at: number; question: Question }[] = [];
  const questions: Question[] = [];
  const fresh = [...plan.fresh];
  while (reviews.length || fresh.length || waiting.length) {
    const ready = waiting[0] && (waiting[0].at <= questions.length || (!reviews.length && !fresh.length));
    if (ready) questions.push(waiting.shift()!.question);
    // Un volto nuovo ogni due passi, finché ci sono ripassi con cui alternarlo.
    else if (fresh.length && (!reviews.length || questions.length % 2 === 0)) {
      const deputy = fresh.shift()!;
      questions.push({ deputy, mode: 'carte', options: [], role: 'presenta' });
      waiting.push({ at: questions.length + GAP, question: ask(deputy, 'classica') });
    } else questions.push(reviews.shift() ?? waiting.shift()!.question);
  }
  return { mode: 'classica', plan: true, questions, answers: [], askGroup: false, review: false, limit: 0 };
}

/** Quante volte, al massimo, un errore torna nella stessa partita. */
const MAX_RETRIES = 2;

/** Dopo un errore la domanda torna in fondo alla partita, con le opzioni rimescolate. */
export function withRetry(session: Session, question: Question, random: Random = Math.random): Session {
  const tries = session.questions.filter((q) => q.role === 'riprova' && q.deputy.id === question.deputy.id && q.mode === question.mode).length;
  if (!session.plan || tries >= MAX_RETRIES) return session;
  return { ...session, questions: [...session.questions, { ...question, options: shuffle(question.options, random), role: 'riprova' }] };
}
