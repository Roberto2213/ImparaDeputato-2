import { useMemo, useState } from 'preact/hooks';
import { activeDeputies, deputiesBySeat, familyList, filterDeputies, seatMap } from '../state/data.ts';
import { href, navigate, route, withQuery } from '../state/router.ts';
import type { Seat } from '../../core/types.ts';
import { Board } from '../ui/board.tsx';
import { count, DeputyLine, DeputyLink, OrganSelect } from '../ui/bits.tsx';
import { Icon } from '../ui/icon.tsx';

/** I posti dei deputati, senza banchi del Governo e della Presidenza. */
const FREE = 'liberi';
const isFree = ([n, , , sector]: Seat) => /^S\d+$/.test(sector) && !deputiesBySeat.value.has(n);

const set = (changes: Record<string, string | null>) => navigate(withQuery(changes), { replace: true, keepScroll: true });

/** Mappa intera: si accendono i seggi che corrispondono a gruppi, commissione e nome cercato. */
export function Hemicycle() {
  const { query } = route.value;
  const groups = new Set((query.get('gruppi') ?? '').split('.').filter(Boolean));
  const organ = query.get('commissione') ?? '';
  const [text, setText] = useState('');
  const lit = useMemo(() => {
    const found = filterDeputies(activeDeputies.value, { organ, text });
    return new Set(found.filter((d) => !groups.size || groups.has(d.family)).map((d) => d.id));
  }, [activeDeputies.value, organ, text, query.get('gruppi')]);
  const free = useMemo(() => new Set(seatMap.value?.seats.filter(isFree).map((s) => s[0])), [seatMap.value, deputiesBySeat.value]);
  const filtered = groups.size > 0 || !!organ || !!text;
  const results = text && lit.size <= 6 ? activeDeputies.value.filter((d) => lit.has(d.id)) : [];
  const unseated = activeDeputies.value.filter((d) => d.seat === null && lit.has(d.id));
  const focus = text && lit.size === 1 ? (results[0]?.seat ?? null) : null;
  if (!seatMap.value) return null;

  const toggle = (key: string) => {
    const nextGroups = new Set(groups);
    if (!nextGroups.delete(key)) nextGroups.add(key);
    set({ gruppi: [...nextGroups].join('.') || null });
  };

  return (
    <div class="hemicycle">
      <div class="hemicycle-find">
        <h1>L'emiciclo</h1>
        <search class="filters">
          <div class="field field-search">
            <label for="cerca-mappa">Trova un deputato</label>
            <Icon name="cerca" />
            <input class="form-control" id="cerca-mappa" name="cerca-mappa" type="search" value={text} onInput={(e) => setText(e.currentTarget.value)} autocomplete="off" spellcheck={false} {...{ autocorrect: 'off' }} />
          </div>
          <OrganSelect id="mappa-commissione" value={organ} onChange={(v) => set({ commissione: v || null })} />
        </search>
        {results.length > 0 && (
          <ul class="people compact">
            {results.map((d) => <li key={d.id}><DeputyLink deputy={d} class="person"><DeputyLine deputy={d} /></DeputyLink></li>)}
          </ul>
        )}
      </div>
      <div class="hemicycle-map">
        <Board
          map={seatMap.value} zoomable focus={focus} label="Mappa dell'Aula. Usa le frecce per spostarti tra i seggi e Invio per aprire la scheda."
          look={(n) => {
            const d = deputiesBySeat.value.get(n);
            if (!d) return { ...(groups.has(FREE) && free.has(n) && { color: 'var(--evidenza)' }), label: free.has(n) ? `Seggio ${n}, libero` : `Posto ${n}` };
            const on = lit.has(d.id);
            return { color: d.color, dim: !on, hollow: !on, ...(focus === n && { mark: 'scelto' as const }), label: `${d.fullName}, ${d.groupName}, seggio ${n}` };
          }}
          onPick={(n) => {
            const d = deputiesBySeat.value.get(n);
            if (d) navigate(withQuery({ scheda: d.id }), { keepScroll: true });
          }}
        />
        <p class="hint">Tocca un seggio per aprire la scheda. Per ingrandire usa due dita, la rotellina o i pulsanti.</p>
        {unseated.length > 0 && (
          <p class="hint">Senza un seggio indicato dalla Camera: {unseated.map((d, i) => <span key={d.id}>{i > 0 && ', '}<DeputyLink deputy={d}>{d.fullName}</DeputyLink></span>)}.</p>
        )}
      </div>
      <div class="hemicycle-legend">
        <div class="legend" role="group" aria-label="Gruppi da accendere">
          {familyList.value.map((f) => (
            <button key={f.key} type="button" aria-pressed={groups.has(f.key)} style={{ '--c': f.color }} onClick={() => toggle(f.key)}>
              {f.short} <span>{activeDeputies.value.filter((d) => d.family === f.key).length}</span>
            </button>
          ))}
          <button type="button" aria-pressed={groups.has(FREE)} style={{ '--c': 'var(--evidenza)' }} onClick={() => toggle(FREE)}>
            Seggi liberi <span>{free.size}</span>
          </button>
        </div>
        {filtered && (
          <p role="status">
            {groups.has(FREE) && groups.size === 1 ? count(free.size, 'seggio libero', 'seggi liberi') : count(lit.size, 'deputato', 'deputati')}. <a href={href('/emiciclo')} data-resta onClick={() => setText('')}>Accendi tutti</a>
          </p>
        )}
      </div>
    </div>
  );
}
