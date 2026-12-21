/** Regole dei quiz, senza interfaccia: scelta delle domande, opzioni, correzione, punteggio. */
import type { Deputy, SeatMap } from '../core/types.ts';
import { surnameMatches } from '../core/text.ts';
import { modeInfo } from './modes.ts';
import type { Mode, Skill } from './modes.ts';
import { isDue } from './progress.ts';
import type { Progress } from './progress.ts';
import { shuffle } from './random.ts';
import type { Random } from './random.ts';

export const MAX_ROUNDS = 100;
export const MIN_ROUNDS_FOR_RECORD = 5;
const OPTIONS = 4;
/** Oltre questa distanza sulla mappa non si prendono punti (poco meno della larghezza dell'Aula). */
const MAX_DISTANCE = 2300;

export type Order = 'mirato' | 'casuale';

export interface Question {
  deputy: Deputy;
  options: Deputy[];
}

export interface Answer {
  id: string;
  correct: boolean;
  points: number;
}

export interface Session {
  mode: Mode;
  questions: Question[];
  answers: Answer[];
  /** Nella modalità Manuale si chiede anche il gruppo, a meno che non sia già noto dal filtro. */
  askGroup: boolean;
  /** Ripasso degli errori: non conta per il record. */
  review: boolean;
}

export interface Setup {
  mode: Mode;
  /** Deputati tra cui scegliere le domande. */
  pool: Deputy[];
  /** Tutti i deputati in carica, per completare le opzioni sbagliate. */
  everyone: Deputy[];
  /** Le opzioni sbagliate restano dentro `pool` (filtro per gruppo o selezione a mano). */
  closed: boolean;
  /** Deputati della stessa famiglia politica: rende le opzioni sbagliate credibili. */
  familyOf: (d: Deputy) => string;
  rounds: number;
  order: Order;
  askGroup: boolean;
  review?: boolean;
  progress: Progress;
  today: string;
  map: SeatMap;
  random?: Random;
}

/** Chi si può davvero chiedere in una modalità: solo in carica e, dove serve, con un seggio. */
export const eligible = (pool: Deputy[], mode: Mode): Deputy[] =>
  pool.filter((d) => d.active && (modeInfo(mode).skill !== 'seggio' || d.seat !== null));

/** Perché non si può iniziare, oppure `null`. */
export function setupProblem(pool: Deputy[], mode: Mode): string | null {
  const available = eligible(pool, mode);
  if (!available.length) {
    return modeInfo(mode).skill === 'seggio'
      ? 'Nessun deputato con un seggio in questa selezione.'
      : 'Nessun deputato in carica in questa selezione.';
  }
  if (modeInfo(mode).choice && available.length < OPTIONS) return `Per questa modalità servono almeno ${OPTIONS} deputati: allarga i filtri.`;
  return null;
}

/**
 * Ordine mirato: prima chi è da ripassare (dal più in ritardo), poi volti nuovi, poi gli altri.
 * Un terzo dei posti resta comunque ai nuovi, altrimenti chi è indietro non finirebbe mai il giro.
 */
export function chooseDeputies(pool: Deputy[], skill: Skill, rounds: number, order: Order, progress: Progress, today: string, random: Random): Deputy[] {
  const mixed = shuffle(pool, random);
  if (order === 'casuale' || mixed.length <= rounds) return mixed.slice(0, rounds);
  const card = (d: Deputy) => progress.cards[d.id]?.[skill];
  const byDue = (a: Deputy, b: Deputy) => card(a)!.due.localeCompare(card(b)!.due);
  const due = mixed.filter((d) => isDue(card(d), today)).sort(byDue);
  const fresh = mixed.filter((d) => !card(d));
  const later = mixed.filter((d) => card(d) && !isDue(card(d), today)).sort(byDue);
  const reserved = Math.min(fresh.length, Math.floor(rounds / 3));
  const chosen = due.slice(0, rounds - reserved);
  chosen.push(...fresh.slice(0, rounds - chosen.length));
  chosen.push(...later.slice(0, rounds - chosen.length));
  return shuffle(chosen, random);
}

const distance = (map: SeatMap, a: number, b: number): number => {
  const from = map.seats.find((s) => s[0] === a);
  const to = map.seats.find((s) => s[0] === b);
  return from && to ? Math.hypot(from[1] - to[1], from[2] - to[2]) : Infinity;
};

/** Opzioni sbagliate credibili: stesso sesso e, per due su tre, stesso gruppo; per i seggi, i vicini di banco. */
export function distractors(target: Deputy, setup: Pick<Setup, 'mode' | 'pool' | 'everyone' | 'closed' | 'familyOf' | 'map'>, random: Random): Deputy[] {
  const chosen: Deputy[] = [];
  const others = (list: Deputy[]) => list.filter((d) => d.active && d.id !== target.id && !chosen.includes(d));
  const take = (list: Deputy[], limit: number) => {
    for (const d of shuffle(others(list), random)) {
      if (chosen.length >= limit) return;
      chosen.push(d);
    }
  };
  const wanted = OPTIONS - 1;
  if (setup.mode === 'chi-siede') {
    const nearest = setup.everyone
      .filter((d) => d.active && d.seat !== null && d.id !== target.id)
      .map((d) => ({ d, far: distance(setup.map, d.seat!, target.seat!) }))
      .sort((a, b) => a.far - b.far)
      .slice(0, 8);
    take(nearest.map((n) => n.d), wanted);
  } else {
    const sameGender = (list: Deputy[]) => list.filter((d) => d.gender === target.gender);
    if (setup.closed) take(sameGender(setup.pool), wanted);
    else take(sameGender(setup.everyone).filter((d) => setup.familyOf(d) === setup.familyOf(target)), wanted - 1);
    take(sameGender(setup.everyone), wanted);
  }
  take(setup.everyone, wanted);
  return chosen;
}

export function createSession(setup: Setup): Session {
  const { mode, order, progress, today, random = Math.random } = setup;
  const info = modeInfo(mode);
  const rounds = Math.max(1, Math.min(MAX_ROUNDS, Math.floor(setup.rounds)));
  const deputies = chooseDeputies(eligible(setup.pool, mode), info.skill, rounds, order, progress, today, random);
  return {
    mode,
    answers: [],
    askGroup: setup.askGroup,
    review: setup.review ?? false,
    questions: deputies.map((deputy) => ({
      deputy,
      options: info.choice ? shuffle([deputy, ...distractors(deputy, setup, random)], random) : [],
    })),
  };
}

export type Reply =
  | { kind: 'scelta'; id: string }
  | { kind: 'testo'; surname: string; group: string | null }
  | { kind: 'seggio'; seat: number };

/** Punti per vicinanza: 100 solo al seggio esatto, poi a scalare con la distanza. */
export function seatPoints(map: SeatMap, guess: number, right: number): number {
  if (guess === right) return 100;
  return Math.max(0, Math.min(99, Math.floor(100 * (1 - distance(map, guess, right) / MAX_DISTANCE))));
}

export function evaluate(session: Session, question: Question, reply: Reply, context: { familyOf: (d: Deputy) => string; map: SeatMap }): Answer {
  const { deputy } = question;
  let correct = false;
  if (reply.kind === 'scelta') correct = reply.id === deputy.id;
  else if (reply.kind === 'testo') {
    correct = surnameMatches(reply.surname, deputy.surname) && (!session.askGroup || reply.group === context.familyOf(deputy));
  } else correct = reply.seat === deputy.seat;
  const points = session.mode === 'mappa' && reply.kind === 'seggio' && deputy.seat !== null
    ? seatPoints(context.map, reply.seat, deputy.seat)
    : Number(correct);
  return { id: deputy.id, correct, points };
}

export interface Summary {
  total: number;
  correct: number;
  accuracy: number;
  points: number;
  mistakes: Deputy[];
  countsForRecord: boolean;
}

export function summarize(session: Session): Summary {
  const total = session.answers.length;
  const correct = session.answers.filter((a) => a.correct).length;
  const wrong = new Set(session.answers.filter((a) => !a.correct).map((a) => a.id));
  return {
    total,
    correct,
    accuracy: total ? Math.round((correct / total) * 100) : 0,
    points: session.answers.reduce((sum, a) => sum + a.points, 0),
    mistakes: session.questions.map((q) => q.deputy).filter((d) => wrong.has(d.id)),
    countsForRecord: !session.review && total >= MIN_ROUNDS_FOR_RECORD,
  };
}
