import { useMemo, useState } from 'preact/hooks';
import { MODES, modeInfo } from '../../quiz/modes.ts';
import type { Mode } from '../../quiz/modes.ts';
import { isDue, knowledge } from '../../quiz/progress.ts';
import { eligible, MAX_ROUNDS, setupProblem } from '../../quiz/session.ts';
import { activeDeputies, dataset, deputiesBySeat, familyList, formatDate, organsById, seatMap } from '../state/data.ts';
import { href } from '../state/router.ts';
import { progress, quizSetup, selection, settings, today } from '../state/store.ts';
import type { QuizSetup } from '../state/store.ts';
import { pool, startTraining } from '../state/training.ts';
import { Board } from '../ui/board.tsx';
import { count, GroupSelect, OrganSelect } from '../ui/bits.tsx';
import { Icon } from '../ui/icon.tsx';
import type { IconName } from '../ui/icon.tsx';

const MODE_ICONS: Record<Mode, IconName> = {
  classica: 'deputati', volto: 'volto', manuale: 'modifica', 'chi-siede': 'posto', seggio: 'numero', mappa: 'mappa',
};

const update = (changes: Partial<QuizSetup>) => (quizSetup.value = { ...quizSetup.value, ...changes });

export function Home() {
  const setup = quizSetup.value;
  const mode = modeInfo(setup.mode);
  const available = eligible(pool.value, setup.mode);
  const problem = setup.source === 'selezione' && !selection.value.length
    ? 'Scegli prima i deputati da allenare.' : setupProblem(pool.value, setup.mode);
  const rounds = setup.source === 'selezione' ? available.length : Math.min(setup.rounds, available.length);
  const record = progress.value.records[setup.mode];
  const due = available.filter((d) => isDue(progress.value.cards[d.id]?.[mode.skill], today())).length;

  return (
    <div class="home">
      <header class="home-intro">
        <h1>Impara chi siede in Aula</h1>
        <p class="lead">Volti, gruppi e posti dei deputati della XIX legislatura.</p>
      </header>
      <section class="home-board panel" aria-label="Quanti ne riconosci">
        <KnowledgeBoard skill={mode.skill} />
      </section>
      <form class="setup" onSubmit={(e) => { e.preventDefault(); if (!problem) startTraining(); }}>
        <fieldset class="modes">
          <legend>Come vuoi allenarti</legend>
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
          {mode.description}{record !== undefined && ` Il tuo record: ${record}% di risposte esatte.`}
        </p>
        <Who />
        <div class="start">
          <button type="submit" class="btn btn-primary" disabled={!!problem}>
            {problem ? 'Inizia' : `Inizia con ${count(rounds, 'domanda', 'domande')}`}
          </button>
          <p role="status">
            {problem ?? `${count(available.length, 'deputato', 'deputati')}${due ? `, ${due} da ripassare` : ''}`}
          </p>
        </div>
      </form>
    </div>
  );
}

/** Chi allenare. Se non ci sta nello schermo resta chiuso, con le scelte attuali nel titolo. */
function Who() {
  const setup = quizSetup.value;
  const [open] = useState(() => matchMedia('(min-width: 62rem) and (min-height: 58rem)').matches);
  const summary = setup.source === 'selezione'
    ? count(selection.value.length, 'deputato scelto', 'deputati scelti')
    : [
      familyList.value.find((f) => f.key === setup.group)?.short ?? 'Tutti i gruppi',
      organsById.value.get(setup.organ)?.label,
      count(setup.rounds, 'domanda', 'domande'),
    ].filter(Boolean).join(', ');
  return (
    <details class="accordion who" open={open}>
      <summary class="accordion-button"><strong>Chi allenare</strong> <span>{summary}</span></summary>
      <div class="who-fields">
        <div class="field">
          <label for="fonte">Deputati</label>
          <select class="form-select" id="fonte" name="fonte" value={setup.source} onChange={(e) => update({ source: e.currentTarget.value as QuizSetup['source'] })}>
            <option value="tutti">Tutti, con i filtri</option>
            <option value="selezione">Selezione personale</option>
          </select>
        </div>
        {setup.source === 'selezione' ? (
          <p class="who-selection"><a class="btn btn-outline-primary" href={href('/selezione')}>Scegli i deputati</a> {summary}</p>
        ) : (
          <>
            <GroupSelect id="gruppo" value={setup.group} onChange={(group) => update({ group })} />
            <OrganSelect id="commissione" value={setup.organ} onChange={(organ) => update({ organ })} />
            <div class="field">
              <label for="domande">Domande (da 1 a {MAX_ROUNDS})</label>
              <input class="form-control"
                id="domande" name="domande" type="number" inputMode="numeric" min={1} max={MAX_ROUNDS} required value={setup.rounds}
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
                <option value="mirato">Prima chi va ripassato</option>
                <option value="casuale">A caso</option>
              </select>
            </div>
          </>
        )}
      </div>
    </details>
  );
}

/** Il tabellone: ogni deputato che impari accende il suo seggio. */
export function KnowledgeBoard({ skill }: { skill: 'volto' | 'seggio' }) {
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
          {skill === 'volto' ? 'Ne riconosci ' : 'Sai dove siedono in '}<strong>{learned}</strong> su {total}
        </p>
        <p>{studying ? `${count(studying, 'altro è', 'altri sono')} in studio.` : ''} {learned === 0 && (settings.value.learnAfter === 1 ? 'Un seggio si accende quando indovini chi lo occupa.' : `Un seggio si accende quando indovini chi lo occupa ${settings.value.learnAfter} volte di fila.`)}</p>
      </figcaption>
    </figure>
  );
}

export function Freshness() {
  return dataset.value && <p class="freshness">Dati cambiati l'ultima volta il {formatDate(dataset.value.updatedAt)}. <a href={href('/novita')}>Novità e controlli</a></p>;
}
