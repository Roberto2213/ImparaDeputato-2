import { useState } from 'preact/hooks';
import { constituencyLabel, deputiesById, deputiesBySeat, formatDate, neighbours, officialPage, organsById, seatMap } from '../state/data.ts';
import type { DeputyView } from '../state/data.ts';
import { goBack, route, withQuery } from '../state/router.ts';
import { progress } from '../state/store.ts';
import { adminUser } from '../state/session.ts';
import { Board } from './board.tsx';
import { DeputyLine, DeputyLink, GroupName, Plate } from './bits.tsx';
import { Dialog } from './dialog.tsx';
import { Icon } from './icon.tsx';
import { lazy } from './lazy.tsx';
import { Photo } from './photo.tsx';

const Editor = lazy(() => import('../admin/editor.tsx'));

/** Scheda del deputato indicato nell'indirizzo (`?scheda=307394`), sopra qualunque pagina. */
export function DeputyCard() {
  const id = route.value.query.get('scheda');
  const deputy = id ? deputiesById.value.get(id) : undefined;
  if (!deputy) return null;
  const close = () => goBack(withQuery({ scheda: null }));
  return <Dialog labelledBy="scheda-nome" onClose={close}><Card key={deputy.id} deputy={deputy} /></Dialog>;
}

function Card({ deputy }: { deputy: DeputyView }) {
  const [editing, setEditing] = useState(false);
  const { seat } = deputy;
  const beside = neighbours(deputy);
  const cards = progress.value.cards[deputy.id];
  return (
    <article class="card" style={{ '--c': deputy.color }}>
      <Photo deputy={deputy} alt={`Foto di ${deputy.fullName}`} priority />
      <header>
        <GroupName deputy={deputy} full />
        <h2 id="scheda-nome">{deputy.fullName}{!deputy.active && <span class="badge badge-cessato">Cessato</span>}</h2>
        {deputy.groupRole && <p>{deputy.groupRole} del gruppo</p>}
        {!deputy.active && deputy.endedOn && <p>Mandato terminato il {formatDate(deputy.endedOn)}</p>}
        {adminUser.value && !editing && (
          <button class="btn btn-outline-primary" type="button" onClick={() => setEditing(true)}><Icon name="modifica" /> Modifica i dati</button>
        )}
      </header>
      {editing ? (
        <Editor deputy={deputy} onDone={() => setEditing(false)} />
      ) : (
        <>
          <dl>
            <div><dt>Circoscrizione</dt><dd>{constituencyLabel(deputy.constituency) || 'Non indicata'}</dd></div>
            <div><dt>Genere</dt><dd>{deputy.gender === 'f' ? 'Donna' : 'Uomo'}</dd></div>
            {seat === null && deputy.active && <div><dt>Seggio</dt><dd>Non indicato dalla Camera</dd></div>}
            {deputy.organs.length > 0 && (
              <div class="card-organs"><dt>Commissioni e altri organi</dt><dd><ul>{deputy.organs.map((m) => (
                <li key={m.o}>{organsById.value.get(m.o)?.label}{m.r && <strong>{m.r}</strong>}</li>
              ))}</ul></dd></div>
            )}
            {cards && <div class="card-organs"><dt>I tuoi progressi</dt><dd>{(['volto', 'seggio'] as const).map((skill) => {
              const card = cards[skill];
              return card && <p key={skill}>{skill === 'volto' ? 'Volto' : 'Seggio'}: {card.seen - card.missed} giuste su {card.seen}, prossimo ripasso {formatDate(card.due)}</p>;
            })}</dd></div>}
          </dl>
          {seat !== null && seatMap.value && (
            <div class="card-body">
              <section class="card-seat">
                <h3>Seggio <Plate seat={seat} /></h3>
                <Board
                  map={seatMap.value} label={`Mappa dell'Aula: il seggio ${seat} è cerchiato, i posti del suo gruppo sono colorati`}
                  look={(n) => {
                    if (n === seat) return { color: deputy.color, mark: 'scelto', label: '' };
                    return deputiesBySeat.value.get(n)?.family === deputy.family ? { color: deputy.color, dim: true, label: '' } : { label: '' };
                  }}
                />
              </section>
              {beside.length > 0 && (
                <section>
                  <h3>Siede vicino a</h3>
                  <ul class="people compact">{beside.map((d) => <li key={d.id}><DeputyLink deputy={d} class="person"><DeputyLine deputy={d} />{d.seat !== null && <Plate seat={d.seat} />}</DeputyLink></li>)}</ul>
                </section>
              )}
            </div>
          )}
          <footer>
            <a href={officialPage(deputy.id)} target="_blank" rel="noopener">Scheda sul sito della Camera <Icon name="fuori" /></a>
            {deputy.edited && <span>Alcuni dati sono stati corretti a mano dall'amministratore.</span>}
          </footer>
        </>
      )}
    </article>
  );
}
