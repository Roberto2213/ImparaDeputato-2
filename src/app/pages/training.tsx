import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { modeInfo } from '../../quiz/modes.ts';
import { summarize } from '../../quiz/session.ts';
import type { Question, Session } from '../../quiz/session.ts';
import { deputiesById, deputiesBySeat, familyList, neighbours, organsById, seatMap } from '../state/data.ts';
import type { DeputyView } from '../state/data.ts';
import { navigate, route } from '../state/router.ts';
import { dailyResult, progress, settings } from '../state/store.ts';
import { finished, lastAnswer, leave, next, position, previousRecord, reply, replyCard, session, startReview } from '../state/training.ts';
import { Board } from '../ui/board.tsx';
import type { SeatLook } from '../ui/board.tsx';
import { count, DeputyLine, DeputyLink, GroupName, Plate } from '../ui/bits.tsx';
import { Photo, preloadPhotos } from '../ui/photo.tsx';
import { ShareDaily } from '../ui/share-daily.tsx';

const view = (id: string): DeputyView => deputiesById.value.get(id)!;

export function Training() {
  const current = session.value;
  useEffect(() => {
    if (!current) navigate('/', { replace: true });
  }, [current]);
  if (!current) return null;
  return finished.value ? <Results session={current} /> : <Round key={position.value} session={current} question={current.questions[position.value]!} />;
}

/** Con il dito la tastiera si apre solo toccando la casella: aprirla subito coprirebbe la foto. */
const touch = () => matchMedia('(pointer: coarse)').matches;

const quit = () => {
  navigate('/');
  leave();
};

function Round({ session: current, question }: { session: Session; question: Question }) {
  const info = modeInfo(current.mode);
  const answered = lastAnswer.value;
  const deputy = view(question.deputy.id);
  const upcoming = current.questions[position.value + 1];
  const points = current.answers.reduce((sum, a) => sum + a.points, 0);
  const showPhoto = current.mode === 'classica' || current.mode === 'manuale' || current.mode === 'seggio' || current.mode === 'carte' || current.mode === 'gruppo';
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!upcoming) return;
    preloadPhotos((current.mode === 'volto' ? upcoming.options : [upcoming.deputy]).map((d) => view(d.id)));
  }, [upcoming]);
  // A ogni domanda il lettore di schermo riparte dal testo della domanda; dove si scrive, il focus va nella casella.
  useEffect(() => {
    scrollTo(0, 0);
    if (touch() || (current.mode !== 'manuale' && current.mode !== 'seggio')) heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!answered?.answer.correct || !settings.value.autoNext) return;
    const timer = setTimeout(next, 1400);
    return () => clearTimeout(timer);
  }, [answered]);
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
      const target = e.target as Element;
      if (lastAnswer.value) {
        if ((e.key === 'Enter' || e.key === ' ') && !target.closest('a, button')) {
          e.preventDefault();
          next();
        }
      } else if (/^\d$/.test(e.key) && !target.closest('input, select, textarea')) {
        const index = (Number(e.key) + 9) % 10; // lo 0 vale 10
        if (question.options[index]) reply({ kind: 'scelta', id: question.options[index].id });
        else if (current.mode === 'gruppo' && familyList.value[index]) reply({ kind: 'gruppo', group: familyList.value[index].key });
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  return (
    <div class="round" data-mode={current.mode} data-answered={answered ? '' : undefined}>
      <header class="round-bar">
        <p>Domanda {position.value + 1} di {current.questions.length}</p>
        <Track session={current} />
        {current.limit > 0 && !answered && <Countdown seconds={current.limit} />}
        <p>{current.mode === 'mappa' ? `${points} punti` : count(points, 'giusta', 'giuste')}</p>
        <button class="btn btn-outline-primary" type="button" onClick={quit}>Esci</button>
      </header>
      {showPhoto && <div class="round-photo"><Photo deputy={deputy} alt="Foto del deputato da riconoscere" priority /></div>}
      <div class="round-main">
        <h1 ref={heading} tabIndex={-1}>
          {current.mode === 'mappa' ? <>Dove siede <strong>{deputy.fullName}</strong>?</>
            : current.mode === 'volto' ? <>Chi di loro è <strong>{deputy.fullName}</strong>?</>
              : current.mode === 'gruppo' ? <>Di che gruppo è <strong>{deputy.fullName}</strong>?</> : info.question}
        </h1>
        {current.mode === 'volto' && !answered && <GroupName deputy={deputy} />}
        {current.mode === 'mappa' && !answered && <p>Tocca il suo posto nella mappa: 100 punti se è quello giusto, di meno se ci vai vicino.</p>}
        {question.options.length > 0 && <Options question={question} />}
        {current.mode === 'gruppo' && !answered && <GroupOptions />}
        {current.mode === 'carte' && <FlashCard deputy={deputy} />}
        {current.mode === 'manuale' && !answered && <SurnameForm deputy={deputy} askGroup={current.askGroup} />}
        {current.mode === 'seggio' && !answered && <SeatForm />}
        {answered && <Feedback deputy={deputy} hidePhoto={showPhoto || current.mode === 'volto'} />}
      </div>
      {(current.mode === 'mappa' || current.mode === 'chi-siede') && <SeatQuestion session={current} deputy={deputy} />}
    </div>
  );
}

/** Secondi che restano. Si ferma mentre la pagina non è in vista. */
function Countdown({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) setLeft((s) => s - 1); }, 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { if (left <= 0) reply({ kind: 'scaduto' }); }, [left]);
  return <p class="countdown" role="timer" data-poco={left <= 3 ? '' : undefined}>{Math.max(0, left)} <abbr title="secondi">s</abbr></p>;
}

const GroupOptions = () => (
  <div class="options groups">
    {familyList.value.map((f, i) => (
      <button key={f.key} type="button" onClick={() => reply({ kind: 'gruppo', group: f.key })}>
        {i < 10 && <kbd aria-hidden="true">{(i + 1) % 10}</kbd>}<span class="group-name" style={{ '--c': f.color }}>{f.short}</span>
      </button>
    ))}
  </div>
);

/** Si prova a ricordare, si gira la carta e ci si giudica da soli. */
function FlashCard({ deputy }: { deputy: DeputyView }) {
  const [turned, setTurned] = useState(false);
  const answer = useRef<HTMLElement>(null);
  useEffect(() => { if (turned) answer.current?.focus(); }, [turned]);
  if (!turned) return <button type="button" class="btn btn-primary turn" onClick={() => setTurned(true)}>Gira la carta</button>;
  return (
    <section class="feedback flashcard" ref={answer} tabIndex={-1} aria-label="Risposta">
      <WhoIs deputy={deputy} hidePhoto />
      <div class="judge">
        <button type="button" class="btn btn-outline-primary" onClick={() => replyCard(false)}>Non lo sapevo</button>
        <button type="button" class="btn btn-primary" onClick={() => replyCard(true)}>Lo sapevo</button>
      </div>
    </section>
  );
}

/** Una tacca per domanda: verde, rossa o ancora da fare. */
const Track = ({ session: s }: { session: Session }) => (
  <ol class="track" aria-hidden="true">
    {s.questions.map((q, i) => <li key={q.deputy.id} data-state={s.answers[i] ? (s.answers[i].correct ? 'giusto' : 'sbagliato') : i === position.value ? 'ora' : undefined} />)}
  </ol>
);

function Options({ question }: { question: Question }) {
  const answered = lastAnswer.value;
  const chosen = answered?.reply.kind === 'scelta' ? answered.reply.id : null;
  const faces = session.value!.mode === 'volto';
  return (
    <div class={faces ? 'options faces' : 'options'}>
      {question.options.map((option, i) => {
        const d = view(option.id);
        const state = answered ? (d.id === question.deputy.id ? 'giusto' : d.id === chosen ? 'sbagliato' : 'altro') : undefined;
        return (
          <button key={d.id} type="button" data-state={state} disabled={!!answered} onClick={() => reply({ kind: 'scelta', id: d.id })}>
            <kbd aria-hidden="true">{i + 1}</kbd>
            {faces ? (
              <><Photo deputy={d} alt={answered ? '' : `Volto ${i + 1}`} />{answered && <span class="option-name">{d.fullName}</span>}</>
            ) : (
              <span class="person-text"><span class="person-name">{d.fullName}</span><GroupName deputy={d} /></span>
            )}
            {state === 'giusto' && <span class="visually-hidden">Risposta giusta</span>}
            {state === 'sbagliato' && <span class="visually-hidden">La tua risposta, sbagliata</span>}
          </button>
        );
      })}
    </div>
  );
}

function SurnameForm({ deputy, askGroup }: { deputy: DeputyView; askGroup: boolean }) {
  const [hints, setHints] = useState({ group: false, initial: false });
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!touch()) input.current?.focus({ preventScroll: true }); }, []);
  return (
    <form
      class="answer-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        reply({ kind: 'testo', surname: String(form.get('cognome')), group: askGroup ? String(form.get('gruppo-risposta')) : null });
      }}
    >
      <div class="field">
        <label for="cognome">Cognome</label>
        <input class="form-control" ref={input} id="cognome" name="cognome" type="text" required autocomplete="off" autocapitalize="words" spellcheck={false} enterkeyhint="done" {...{ autocorrect: 'off' }} />
      </div>
      {askGroup && (
        <div class="field">
          <label for="gruppo-risposta">Gruppo parlamentare</label>
          <select class="form-select" id="gruppo-risposta" name="gruppo-risposta" required>
            <option value="">Scegli il gruppo</option>
            {familyList.value.map((f) => <option key={f.key} value={f.key}>{f.short}</option>)}
          </select>
        </div>
      )}
      <div class="hints" aria-live="polite">
        {hints.initial ? <p>Il cognome inizia per <strong>{deputy.surname[0]}</strong></p>
          : <button class="btn btn-outline-primary" type="button" onClick={() => setHints({ ...hints, initial: true })}>Aiuto: iniziale</button>}
        {hints.group ? <p>Gruppo: <GroupName deputy={deputy} /></p>
          : <button class="btn btn-outline-primary" type="button" onClick={() => setHints({ ...hints, group: true })}>Aiuto: gruppo</button>}
      </div>
      <button type="submit" class="btn btn-primary">Conferma</button>
    </form>
  );
}

function SeatForm() {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!touch()) input.current?.focus({ preventScroll: true }); }, []);
  const numbers = seatMap.value!.seats.map((s) => s[0]);
  return (
    <form
      class="answer-form"
      onSubmit={(e) => {
        e.preventDefault();
        reply({ kind: 'seggio', seat: input.current!.valueAsNumber });
      }}
    >
      <div class="field">
        <label for="numero-seggio">Numero del seggio (da {numbers[0]} a {numbers.at(-1)})</label>
        <input class="form-control" ref={input} id="numero-seggio" name="numero-seggio" type="number" inputMode="numeric" min={numbers[0]} max={numbers.at(-1)} step={1} required autocomplete="off" enterkeyhint="done" />
      </div>
      <button type="submit" class="btn btn-primary">Conferma</button>
    </form>
  );
}

/** Mappa neutra: nessun colore di gruppo, che darebbe la risposta. */
function SeatQuestion({ session: s, deputy }: { session: Session; deputy: DeputyView }) {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = lastAnswer.value;
  const guess = answered?.reply.kind === 'seggio' ? answered.reply.seat : picked;
  const onMap = s.mode === 'mappa';
  // Con il dito è facile sbagliare di un posto: prima si sceglie, poi si conferma. Con il mouse basta un clic.
  const needsConfirm = touch();
  const look = (n: number): SeatLook => {
    const label = `Seggio ${n}`;
    if (answered || !onMap) {
      if (n === deputy.seat) return { color: answered ? 'var(--giusto)' : 'var(--evidenza)', mark: answered ? 'giusto' : 'scelto', label };
      if (answered && n === guess) return { color: 'var(--sbagliato)', mark: 'sbagliato', label };
    }
    if (n === picked && !answered) return { color: 'var(--evidenza)', mark: 'scelto', label };
    return { ...(deputiesBySeat.value.has(n) && { color: 'var(--neutro)', dim: !onMap }), label };
  };
  return (
    <div class="round-map">
      <Board
        map={seatMap.value!} look={look} zoomable
        label={onMap ? "Mappa dell'Aula: scegli un seggio" : `Mappa dell'Aula con il seggio ${deputy.seat} acceso`}
        {...(onMap && !answered && {
          onPick: (seat: number) => {
            if (needsConfirm) setPicked(seat);
            else reply({ kind: 'seggio', seat });
          },
        })}
      />
      {onMap && !answered && needsConfirm && (
        <button type="button" class="btn btn-primary" disabled={picked === null} onClick={() => reply({ kind: 'seggio', seat: picked! })}>
          {picked === null ? 'Tocca un seggio' : `Conferma il seggio ${picked}`}
        </button>
      )}
    </div>
  );
}

/** Ciò che serve per ricordare la persona, compreso il proprio appunto. */
function WhoIs({ deputy, hidePhoto }: { deputy: DeputyView; hidePhoto: boolean }) {
  const roles = deputy.organs.filter((m) => m.r && m.r !== 'Capogruppo');
  const main = roles[0] ?? deputy.organs[0];
  const beside = neighbours(deputy);
  const note = progress.value.notes[deputy.id];
  return (
    <div class="who-is">
      {!hidePhoto && <Photo deputy={deputy} />}
      <div>
        <p class="person-name"><DeputyLink deputy={deputy}>{deputy.fullName}</DeputyLink></p>
        <GroupName deputy={deputy} full />
        {deputy.groupRole && <p>{deputy.groupRole} del gruppo</p>}
        {main && <p>{main.r ? `${main.r}, ` : ''}{organsById.value.get(main.o)?.label}</p>}
        {deputy.seat !== null && <p>Seggio <Plate seat={deputy.seat} />{beside.length > 0 && ` accanto a ${beside.map((d) => d.fullName).join(' e ')}`}</p>}
        {note && <p class="note">Il tuo appunto: {note}</p>}
      </div>
    </div>
  );
}

/** Dopo la risposta: esito e ciò che serve per ricordare la persona. */
function Feedback({ deputy, hidePhoto }: { deputy: DeputyView; hidePhoto: boolean }) {
  const { answer, reply: given } = lastAnswer.value!;
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  useEffect(() => button.current?.scrollIntoView({ block: 'nearest' }), []);
  const mode = session.value!.mode;
  const verdict = answer.correct ? 'Giusto!'
    : given.kind === 'scaduto' ? 'Tempo scaduto.'
    : mode === 'mappa' ? `Non è quello: ${count(answer.points, 'punto', 'punti')} per la vicinanza.`
      : given.kind === 'gruppo' ? `Sbagliato: hai scelto ${familyList.value.find((f) => f.key === given.group)?.short}.`
      : given.kind === 'testo' && given.surname.trim() ? `Sbagliato: hai scritto “${given.surname.trim()}”.` : 'Sbagliato.';
  return (
    <section class="feedback" data-correct={answer.correct ? '' : undefined} aria-label="Risposta">
      <p class="verdict" role="status">{verdict}{!answer.correct && <span class="visually-hidden"> La risposta era {deputy.fullName}{deputy.seat && `, seggio ${deputy.seat}`}.</span>}</p>
      <WhoIs deputy={deputy} hidePhoto={hidePhoto} />
      <button ref={button} type="button" class="btn btn-primary" onClick={next}>
        {position.value + 1 < session.value!.questions.length ? 'Avanti' : 'Vedi il risultato'}
      </button>
    </section>
  );
}

function Results({ session: s }: { session: Session }) {
  const summary = summarize(s);
  const info = modeInfo(s.mode);
  const best = previousRecord.value;
  const isRecord = summary.countsForRecord && (best === null || summary.accuracy > best) && summary.accuracy > 0;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div class="results">
      <h1 ref={heading} tabIndex={-1}>
        {summary.correct === summary.total ? 'Tutte giuste' : `${summary.correct} giuste su ${summary.total}`}
      </h1>
      <p class="results-line">
        {s.mode === 'mappa' && <>Hai fatto <strong>{summary.points} punti</strong> su {summary.total * 100}. </>}
        {s.daily ? 'Sfida del giorno: precisione' : 'Precisione'} <strong>{summary.accuracy}%</strong> in modalità {info.name}.{' '}
        {isRecord ? <strong>Nuovo record!</strong> : best !== null ? `Il tuo record è ${best}%.` : ''}
        {!summary.countsForRecord && !s.review && s.mode !== 'carte' && ' Il record conta da 5 domande in su.'}
      </p>
      {s.daily && dailyResult.value && <div class="actions"><ShareDaily result={dailyResult.value} /></div>}
      <div class="actions">
        {summary.mistakes.length > 0 && (
          <button type="button" class="btn btn-primary" onClick={() => startReview(summary.mistakes.map((d) => d.id))}>
            Ripassa {count(summary.mistakes.length, 'errore', 'errori')}
          </button>
        )}
        <button type="button" class={`btn btn-${summary.mistakes.length ? 'outline-primary' : 'primary'}`} onClick={quit}>Nuovo allenamento</button>
      </div>
      <h2>Le tue risposte</h2>
      <ul class="people">
        {s.questions.map((q, i) => {
          const answer = s.answers[i]!;
          return (
            <li key={q.deputy.id}>
              <DeputyLink deputy={view(q.deputy.id)} class="person">
                <DeputyLine deputy={view(q.deputy.id)} />
                <span class="outcome" data-state={answer.correct ? 'giusto' : 'sbagliato'}>
                  {answer.correct ? 'Giusta' : 'Sbagliata'}{s.mode === 'mappa' && `, ${answer.points} pt`}
                </span>
              </DeputyLink>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** La partita si perde solo uscendo davvero: aprire una scheda e tornare indietro non la interrompe. */
export const inTraining = (): boolean => route.value.path === '/allenamento' && !!session.value && !finished.value;
