import { useEffect, useMemo, useState } from 'preact/hooks';
import { MODES, modeInfo } from '../../quiz/modes.ts';
import type { Mode, Skill } from '../../quiz/modes.ts';
import { isDue, knowledge } from '../../quiz/progress.ts';
import { planSize } from '../../quiz/plan.ts';
import { addDays, streak } from '../../quiz/progress.ts';
import { dueCalendar } from '../../quiz/reminder.ts';
import { DAILY_ROUNDS, eligible, MAX_ROUNDS } from '../../quiz/session.ts';
import { activeDeputies, dataset, deputiesBySeat, formatDate, seatMap } from '../state/data.ts';
import { href } from '../state/router.ts';
import { dailyResult, LIMITS, progress, quizSetup, selection, settings, today } from '../state/store.ts';
import type { QuizSetup, Study } from '../state/store.ts';
import { EXTRA, leave, plan, pool, problem as currentProblem, resume, session, startDaily, startToday, startTraining, unfinished } from '../state/training.ts';
import { Board } from '../ui/board.tsx';
import { count, GroupSelect, OrganSelect, RegionSelect } from '../ui/bits.tsx';
import { InstallInvite } from '../ui/install.tsx';
import { ShareDaily } from '../ui/share-daily.tsx';
import { Icon } from '../ui/icon.tsx';
import type { IconName } from '../ui/icon.tsx';

const MODE_ICONS: Record<Mode, IconName> = {
  carte: 'carte', gruppo: 'gruppo', classica: 'deputati', volto: 'volto', manuale: 'modifica', 'chi-siede': 'posto', seggio: 'numero', mappa: 'mappa',
};

const update = (changes: Partial<QuizSetup>) => (quizSetup.value = { ...quizSetup.value, ...changes });

/** Con due colonne i filtri stanno a destra, sotto l'emiciclo: così si vede tutto senza scorrere. La stessa soglia è in pages.css. */
const twoColumns = matchMedia('(width >= 62rem)');

function useTwoColumns(): boolean {
  const [wide, setWide] = useState(twoColumns.matches);
  useEffect(() => {
    const change = () => setWide(twoColumns.matches);
    change();
    twoColumns.addEventListener('change', change);
    return () => twoColumns.removeEventListener('change', change);
  }, []);
  return wide;
}

export function Home() {
  const wide = useTwoColumns();
  const setup = quizSetup.value;
  const mode = modeInfo(setup.mode);
  const available = eligible(pool.value, setup.mode);
  const problem = currentProblem.value;
  const rounds = setup.source === 'selezione' ? available.length : Math.min(setup.rounds, available.length);
  const record = progress.value.records[setup.mode];
  const due = available.filter((d) => isDue(progress.value.cards[d.id]?.[mode.skill], today())).length;

  return (
    <div class="home">
      <header class="home-intro">
        <h1>Impara chi siede in Aula</h1>
        <p class="lead">Volti, gruppi e posti dei deputati della XIX legislatura.</p>
      </header>
      <Today />
      <div class="home-more">
        <Daily />
        <InstallInvite />
      </div>
      <form class="setup" id="scelte" onSubmit={(e) => { e.preventDefault(); if (!problem) startTraining(); }}>
        <fieldset class="modes">
          <legend>Oppure scegli tu come</legend>
          {MODES.map((m) => (
            <label key={m.id} class="mode">
              <input type="radio" name="modalita" value={m.id} checked={m.id === setup.mode} onChange={() => update({ mode: m.id })} />
              <Icon name={MODE_ICONS[m.id]} />
              <span class="mode-name">{m.name}</span>
              <span class="mode-level">{m.level}</span>
            </label>
          ))}
        </fieldset>
        <p class="mode-description" aria-live="polite">
          <strong>{mode.name}</strong> ({mode.level.toLowerCase()}): {mode.description}{record !== undefined && ` Il tuo record: ${record}% di risposte esatte.`}
        </p>
        {!wide && <Who />}
        <div class="start">
          <button type="submit" class="btn btn-primary" disabled={!!problem}>
            {problem ? 'Inizia' : `Inizia con ${count(rounds, 'domanda', 'domande')}`}
          </button>
          <p role="status">
            {problem ?? `${count(available.length, 'deputato', 'deputati')}${due ? `, ${due} da ripassare` : ''}`}
          </p>
        </div>
      </form>
      <div class="home-side">
        <section class="home-board panel" aria-label="Quanti ne riconosci">
          <KnowledgeBoard skill={mode.skill} />
        </section>
        {wide && <Who />}
      </div>
    </div>
  );
}

/** La cosa da fare adesso, con un tocco: riprendere la partita a metà o l'allenamento di oggi. */
function Today() {
  const current = session.value;
  if (current && unfinished.value) {
    return (
      <section class="today" aria-label="Allenamento a metà">
        <div>
          <h2>Hai un allenamento a metà</h2>
          <p>{current.plan ? 'Allenamento di oggi' : modeInfo(current.mode).name}, {current.answers.length} su {current.questions.length}</p>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-primary" onClick={resume}>Riprendi</button>
          <button type="button" class="btn btn-outline-primary" onClick={leave}>Lascia</button>
        </div>
      </section>
    );
  }
  const { reviews, fresh } = plan.value;
  const day = today();
  const run = streak(progress.value, day);
  const left = activeDeputies.value.filter((d) => !progress.value.cards[d.id]?.volto).length;
  if (planSize(plan.value)) {
    // Un volto nuovo sono due passi: la presentazione e la domanda.
    const minutes = Math.max(1, Math.round(((reviews.length + fresh.length * 2) * 8) / 60));
    const parts = [reviews.length > 0 && count(reviews.length, 'ripasso', 'ripassi'), fresh.length > 0 && count(fresh.length, 'volto nuovo', 'volti nuovi')].filter(Boolean);
    return (
      <section class="today" aria-label="Allenamento di oggi">
        <div>
          <h2>Allenamento di oggi</h2>
          <p>{parts.join(' e ')}, circa {count(minutes, 'minuto', 'minuti')}{run > 1 && `. Studi da ${run} giorni di fila`}</p>
        </div>
        <button type="button" class="btn btn-primary" onClick={() => startToday()}>Comincia</button>
      </section>
    );
  }
  const tomorrow = dueCalendar(progress.value, activeDeputies.value.map((d) => d.id), addDays(day, 1)).counts[0]!;
  return (
    <section class="today" data-fatto="" aria-label="Allenamento di oggi">
      <div>
        <h2>Per oggi hai finito</h2>
        <p>{tomorrow ? `Domani hai ${count(tomorrow, 'deputato', 'deputati')} da ripassare` : 'Domani niente ripassi'}{run > 1 && `. Studi da ${run} giorni di fila`}</p>
      </div>
      {left > 0 && <button type="button" class="btn btn-outline-primary" onClick={() => startToday(EXTRA)}>Altri {Math.min(EXTRA, left)} volti</button>}
    </section>
  );
}

function Daily() {
  const done = dailyResult.value?.day === today() ? dailyResult.value : null;
  return (
    <section class="strip" aria-label="Sfida del giorno">
      <Icon name="sfida" />
      <p>
        <strong>Sfida del giorno</strong>{' '}
        {done ? `Oggi ne hai indovinati ${done.answers.filter(Boolean).length} su ${done.answers.length}` : `${DAILY_ROUNDS} volti, uguali per tutti`}
      </p>
      <div class="actions">
        {done ? <ShareDaily result={done} /> : <button type="button" class="btn btn-primary" onClick={startDaily}>Gioca</button>}
      </div>
    </section>
  );
}

const STUDY: [Study, string][] = [['', 'Tutti'], ['nuovi', 'Mai visti'], ['da-imparare', 'Non ancora imparati'], ['da-ripassare', 'Da ripassare oggi']];

/** Chi allenare: tutte le scelte restano in vista, senza pannelli da aprire. */
function Who() {
  const setup = quizSetup.value;
  const chosen = setup.source === 'selezione';
  return (
    <fieldset class="who">
      <legend>Chi allenare</legend>
      <div class="who-fields">
        {!chosen && (
          <>
            <GroupSelect id="gruppo" value={setup.group} onChange={(group) => update({ group })} />
            <OrganSelect id="commissione" value={setup.organ} onChange={(organ) => update({ organ })} />
            <RegionSelect id="regione" value={setup.region} onChange={(region) => update({ region })} />
            <div class="field">
              <label for="studio">A che punto sei</label>
              <select class="form-select" id="studio" name="studio" value={setup.study} onChange={(e) => update({ study: e.currentTarget.value as Study })}>
                {STUDY.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div class="field">
              <label for="domande">Domande (1-{MAX_ROUNDS})</label>
              <input class="form-control"
                id="domande" name="domande" form="scelte" type="number" inputMode="numeric" min={1} max={MAX_ROUNDS} required value={setup.rounds}
                onChange={(e) => {
                  const value = Math.round(e.currentTarget.valueAsNumber);
                  const rounds = Number.isFinite(value) ? Math.max(1, Math.min(MAX_ROUNDS, value)) : setup.rounds;
                  e.currentTarget.value = String(rounds);
                  update({ rounds });
                }}
              />
            </div>
            <div class="field">
              <label for="ordine">Ordine</label>
              <select class="form-select" id="ordine" name="ordine" value={setup.order} onChange={(e) => update({ order: e.currentTarget.value as QuizSetup['order'] })}>
                <option value="mirato">Prima i ripassi</option>
                <option value="casuale">A caso</option>
              </select>
            </div>
          </>
        )}
        {setup.mode !== 'carte' && (
          <div class="field">
            <label for="tempo">Tempo a domanda</label>
            <select class="form-select" id="tempo" name="tempo" value={setup.limit} onChange={(e) => update({ limit: Number(e.currentTarget.value) })}>
              {LIMITS.map((s) => <option key={s} value={s}>{s ? `${s} secondi` : 'Senza limite'}</option>)}
            </select>
          </div>
        )}
        <div class="field">
          <label for="fonte">Deputati</label>
          <select class="form-select" id="fonte" name="fonte" value={setup.source} onChange={(e) => update({ source: e.currentTarget.value as QuizSetup['source'] })}>
            <option value="tutti">Tutti, con i filtri</option>
            <option value="selezione">Selezione personale</option>
          </select>
        </div>
        {chosen && <p class="who-selection"><a class="btn btn-outline-primary" href={href('/selezione')}>Scegli i deputati</a> {count(selection.value.length, 'deputato scelto', 'deputati scelti')}</p>}
      </div>
    </fieldset>
  );
}

/** Il tabellone: ogni deputato che impari accende il suo seggio. */
export function KnowledgeBoard({ skill }: { skill: Skill }) {
  const states = useMemo(
    () => new Map(activeDeputies.value.map((d) => [d.id, knowledge(progress.value, d.id, skill, settings.value.learnAfter)])),
    [activeDeputies.value, progress.value, settings.value.learnAfter, skill],
  );
  if (!seatMap.value) return null;
  const learned = [...states.values()].filter((s) => s === 'imparato').length;
  const studying = [...states.values()].filter((s) => s === 'in-studio').length;
  const total = states.size;
  return (
    <figure class="knowledge">
      <Board
        map={seatMap.value} numbers={false} label={`Mappa dell'Aula: ${learned} seggi accesi su ${total}`}
        look={(n) => {
          const d = deputiesBySeat.value.get(n);
          if (!d) return { label: '' };
          const state = states.get(d.id);
          return { color: d.color, hollow: state !== 'imparato', dim: state === 'nuovo', label: '' };
        }}
      />
      <figcaption>
        <p class="knowledge-count">
          {skill === 'volto' ? 'Ne riconosci ' : skill === 'gruppo' ? 'Sai il gruppo di ' : 'Sai dove siedono in '}<strong>{learned}</strong> su {total}
        </p>
        <p>{studying ? `${count(studying, 'altro è', 'altri sono')} in studio.` : ''} {learned === 0 && (settings.value.learnAfter === 1 ? 'Un seggio si accende quando indovini chi lo occupa.' : `Un seggio si accende quando indovini chi lo occupa ${settings.value.learnAfter} volte di fila.`)}</p>
      </figcaption>
    </figure>
  );
}

export function Freshness() {
  return dataset.value && <p class="freshness">Dati cambiati l'ultima volta il {formatDate(dataset.value.updatedAt)}. <a href={href('/novita')}>Novità e controlli</a></p>;
}
