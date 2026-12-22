import { useState } from 'preact/hooks';
import { constituencyLabel, deputiesById, deputiesBySeat, formatDate, neighbours, officialPage, organsById, seatMap } from '../state/data.ts';
import type { DeputyView } from '../state/data.ts';
import { goBack, href, route, withQuery } from '../state/router.ts';
import { progress } from '../state/store.ts';
import { SKILL_LABEL, SKILLS } from '../../quiz/modes.ts';
import { MAX_NOTE, writeNote } from '../../quiz/progress.ts';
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
        <h2 id="scheda-nome">{deputy.fullName}{!deputy.active && <span class="badge badge-cessato">Cessato</span>}</h2>
        <GroupName deputy={deputy} full />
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
            {deputy.organs.length > 0 && <Organs organs={deputy.organs} />}
            {cards && <div class="card-organs"><dt>I tuoi progressi</dt><dd>{SKILLS.map((skill) => {
              const card = cards[skill];
              return card && <p key={skill}>{SKILL_LABEL[skill]}: {card.seen - card.missed} giuste su {card.seen}, prossimo ripasso {formatDate(card.due)}</p>;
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
          <Note deputy={deputy} />
          <footer>
            {(__APP__ || 'share' in navigator) && <button class="btn btn-outline-primary" type="button" onClick={() => void share(deputy)}><Icon name="condividi" /> Condividi</button>}
            <a href={officialPage(deputy.id)} target="_blank" rel="noopener">Scheda sul sito della Camera <Icon name="fuori" /></a>
            {deputy.edited && <span>Alcuni dati sono stati corretti a mano dall'amministratore.</span>}
          </footer>
        </>
      )}
    </article>
  );
}

/** Un aggancio per la memoria: ricompare dopo ogni risposta e nelle carte. Si salva mentre si scrive. */
const Note = ({ deputy: { id, gender } }: { deputy: DeputyView }) => (
  <div class="card-note field">
    <label for="appunto">Il tuo appunto per {gender === 'f' ? 'ricordarla' : 'ricordarlo'}</label>
    <textarea
      class="form-control" id="appunto" name="appunto" rows={2} maxLength={MAX_NOTE} defaultValue={progress.peek().notes[id] ?? ''}
      placeholder="Per esempio: occhiali tondi, siede in prima fila" onInput={(e) => (progress.value = writeNote(progress.value, id, e.currentTarget.value))}
    />
  </div>
);

/** L'indirizzo è quello del sito: chi lo riceve apre la scheda anche senza l'app. */
async function share(deputy: DeputyView): Promise<void> {
  const url = `${__SITE__}/deputati?scheda=${deputy.id}`;
  if (__APP__) return (await import('../state/native.ts')).shareLink(deputy.fullName, url);
  await navigator.share({ title: deputy.fullName, url }).catch(() => { /* chiuso senza scegliere */ });
}

/** Le prime due sempre; le altre, sul telefono, si aprono: così sotto si vede subito il posto in Aula. */
function Organs({ organs }: { organs: DeputyView['organs'] }) {
  const [wide] = useState(() => matchMedia('(width >= 40rem)').matches);
  const list = (items: DeputyView['organs']) => (
    <ul>{items.map((m) => <li key={m.o}><a href={href(`/gruppi?organo=${m.o}`)}>{organsById.value.get(m.o)?.label}</a>{m.r && <strong>{m.r}</strong>}</li>)}</ul>
  );
  const first = wide || organs.length <= 3 ? organs.length : 2;
  return (
    <div class="card-organs">
      <dt>Commissioni e altri organi</dt>
      <dd>
        {list(organs.slice(0, first))}
        {first < organs.length && (
          <details class="more">
            <summary>Mostra altre {organs.length - first}</summary>
            {list(organs.slice(first))}
          </details>
        )}
      </dd>
    </div>
  );
}
