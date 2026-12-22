import { deputies, filterDeputies } from '../state/data.ts';
import type { DeputyView } from '../state/data.ts';
import { goBack, href, navigate, route, withQuery } from '../state/router.ts';
import { quizSetup, selection } from '../state/store.ts';
import { useMemo } from 'preact/hooks';
import { count, DeputyLine, DeputyLink, GroupSelect, OrganSelect, Plate, RegionSelect } from '../ui/bits.tsx';
import { Icon } from '../ui/icon.tsx';

/** I filtri stanno nell'indirizzo: la ricerca si può condividere e resta tornando indietro. */
const setFilter = (key: string, value: string) => navigate(withQuery({ [key]: value || null }), { replace: true, keepScroll: true });

function useFilters() {
  const { query } = route.value;
  const filter = {
    text: query.get('cerca') ?? '', group: query.get('gruppo') ?? '', organ: query.get('commissione') ?? '', region: query.get('regione') ?? '', ended: query.get('cessati') === 'si',
  };
  return { filter, found: filterDeputies(deputies.value, filter) };
}

function Filters({ filter, withEnded = false }: { filter: ReturnType<typeof useFilters>['filter']; withEnded?: boolean }) {
  return (
    <search>
      <form class="filters" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
        <div class="field field-search">
          <label for="cerca">Cerca per nome, gruppo, commissione o seggio</label>
          <Icon name="cerca" />
          <input class="form-control"
            id="cerca" name="cerca" type="search" value={filter.text} autocomplete="off" spellcheck={false} enterkeyhint="search" {...{ autocorrect: 'off' }}
            onInput={(e) => setFilter('cerca', e.currentTarget.value)}
          />
        </div>
        <GroupSelect id="filtro-gruppo" value={filter.group} onChange={(v) => setFilter('gruppo', v)} />
        <OrganSelect id="filtro-commissione" value={filter.organ} onChange={(v) => setFilter('commissione', v)} />
        <RegionSelect id="filtro-regione" value={filter.region} onChange={(v) => setFilter('regione', v)} />
        {withEnded && (
          <label class="check">
            <input class="form-check-input" type="checkbox" name="cessati" checked={filter.ended} onChange={(e) => setFilter('cessati', e.currentTarget.checked ? 'si' : '')} />
            Includi i cessati
          </label>
        )}
      </form>
    </search>
  );
}

const Empty = () => (
  <p class="empty">Nessun deputato con questi filtri. Togline uno, oppure <a href={href(route.value.path)}>ricomincia da tutti</a>.</p>
);

export function Deputies() {
  const { filter, found } = useFilters();
  const shown = new Set(found);
  // Le righe si preparano una volta sola: scrivendo nella ricerca si mostrano e si nascondono, senza rifarle.
  const rows = useMemo(() => deputies.value.map((d) => [
    d, <DeputyLink deputy={d} class="person"><DeputyLine deputy={d} />{d.seat !== null && <Plate seat={d.seat} />}</DeputyLink>,
  ] as const), [deputies.value]);
  return (
    <>
      <div class="page-band">
        <div class="title-row"><h1>Deputati</h1><a href={href('/gruppi')}>Gruppi e commissioni</a></div>
        <Filters filter={filter} withEnded />
      </div>
      <p role="status" class="found">{count(found.length, 'deputato', 'deputati')}</p>
      {!found.length && <Empty />}
      <ul class="people gallery" hidden={!found.length}>
        {rows.map(([d, row]) => <li key={d.id} hidden={!shown.has(d)} style={{ '--c': d.color }}>{row}</li>)}
      </ul>
    </>
  );
}

/** Scelta a mano dei deputati da allenare. */
export function Selection() {
  const { filter, found } = useFilters();
  const chosen = new Set(selection.value);
  const toggle = (people: DeputyView[], on: boolean) => {
    const nextSelection = new Set(selection.value);
    for (const d of people) nextSelection[on ? 'add' : 'delete'](d.id);
    selection.value = [...nextSelection];
  };
  const visibleChosen = found.filter((d) => chosen.has(d.id)).length;
  return (
    <>
      <div class="page-band">
        <h1>Scegli chi allenare</h1>
        <p>La selezione resta salvata su questo dispositivo finché non la cambi.</p>
        <Filters filter={filter} />
      </div>
      <div class="found-bar">
        <p role="status" class="found">{count(found.length, 'deputato', 'deputati')}, {count(visibleChosen, 'scelto', 'scelti')}</p>
        <button class="btn btn-outline-primary" type="button" onClick={() => toggle(found, true)} disabled={visibleChosen === found.length}>Aggiungi tutti quelli in elenco</button>
        <button class="btn btn-outline-primary" type="button" onClick={() => toggle(found, false)} disabled={!visibleChosen}>Toglili</button>
      </div>
      {found.length ? (
        <ul class="people gallery">
          {found.map((d) => (
            <li key={d.id} style={{ '--c': d.color }}>
              <label class="person">
                <input class="form-check-input" type="checkbox" name="deputato" value={d.id} checked={chosen.has(d.id)} onChange={(e) => toggle([d], e.currentTarget.checked)} />
                <DeputyLine deputy={d} />
              </label>
            </li>
          ))}
        </ul>
      ) : <Empty />}
      <div class="bottom-bar">
        <p>{count(chosen.size, 'scelto', 'scelti')} in tutto</p>
        <button
          type="button" class="btn btn-primary"
          onClick={() => {
            quizSetup.value = { ...quizSetup.value, source: 'selezione' };
            goBack('/');
          }}
        >
          Usa questa selezione
        </button>
      </div>
    </>
  );
}
