import { useEffect, useState } from 'preact/hooks';
import type { Change, ChangeEntry, Check, Verification } from '../../core/types.ts';
import { dataset, deputiesById, formatDate, loadChanges, loadVerification } from '../state/data.ts';
import { count, DeputyLink } from '../ui/bits.tsx';

const TITLES: Record<Change['type'], string> = {
  entra: 'Nuovi deputati', cessa: 'Cessati dal mandato', gruppo: 'Cambi di gruppo', nome: 'Nomi corretti', seggio: 'Cambi di seggio', organi: 'Commissioni e altri organi',
};
const LEVELS = { ok: 'Coincide', avviso: 'Da sapere', blocco: 'Problema' };

/** Che cosa è cambiato in Aula e quanto ci si può fidare dei dati mostrati. */
export function News() {
  const [changes, setChanges] = useState<ChangeEntry[] | null>(null);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    loadChanges().then(setChanges, () => setFailed(true));
    loadVerification().then(setVerification, () => setFailed(true));
  }, []);
  return (
    <div class="news">
      <h1>Novità e controlli sui dati</h1>
      {verification && dataset.value && (
        <p class="lead">
          Dati confrontati con il sito della Camera il {formatDate(verification.checkedAt)}. L'ultimo cambiamento è del {formatDate(dataset.value.updatedAt)}.
        </p>
      )}
      {failed && <p role="alert">Le novità non si sono caricate. Controlla la connessione e ricarica la pagina.</p>}
      <div class="news-columns">
        <section class="panel">
          <h2>Che cosa è cambiato</h2>
          {changes?.length === 0 && <p>Nessun cambiamento registrato finora.</p>}
          {changes?.map((entry, i) => <Entry key={entry.date + i} entry={entry} open={i === 0} />)}
        </section>
        {verification && (
          <section class="panel">
            <h2>I controlli</h2>
            <p>Ogni aggiornamento viene pubblicato solo se questi controlli passano. Altrimenti restano i dati precedenti.</p>
            {verification.stopped && (
              <p class="alert alert-warning">
                L'aggiornamento del {formatDate(verification.stopped.at)} è stato fermato: {verification.stopped.checks.filter((c) => c.level === 'blocco').map((c) => c.detail).join(' ')} Finché non viene verificato, qui restano i dati precedenti.
              </p>
            )}
            <CheckList checks={verification.checks} />
            <h2>Le fonti</h2>
            <ul class="sources">
              {verification.sources.map((s) => (
                <li key={s.id}>{s.url ? <a href={s.url}>{s.label}</a> : s.label}: {s.detail}{!s.ok && ' (non disponibile)'}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

export const CheckList = ({ checks }: { checks: Check[] }) => (
  <ul class="checks">
    {checks.map((c) => (
      <li key={c.id} data-level={c.level}><h3>{c.title} <span class="badge">{LEVELS[c.level]}</span></h3><p>{c.detail}</p></li>
    ))}
  </ul>
);

function Entry({ entry, open }: { entry: ChangeEntry; open: boolean }) {
  return (
    <article class="change-entry">
      <h3><time dateTime={entry.date}>{formatDate(entry.date)}</time></h3>
      {entry.note && <p>{entry.note}</p>}
      <Changes changes={entry.changes} open={open} />
    </article>
  );
}

/** Cambiamenti divisi per tipo; aperti quelli che contano di più per chi studia. */
export function Changes({ changes, open }: { changes: Change[]; open: boolean }) {
  const types = (Object.keys(TITLES) as Change['type'][]).filter((t) => changes.some((c) => c.type === t));
  return (
    <>
      {types.map((type) => {
        const list = changes.filter((c) => c.type === type);
        return (
          <details key={type} class="accordion change-group" open={open && (type === 'entra' || type === 'cessa' || type === 'gruppo')}>
            <summary class="accordion-button">{TITLES[type]} <span>{count(list.length, 'deputato', 'deputati')}</span></summary>
            <ul>{list.map((c) => <li key={c.id}><Who change={c} /><Detail change={c} /></li>)}</ul>
          </details>
        );
      })}
    </>
  );
}

function Who({ change }: { change: Change }) {
  const deputy = deputiesById.value.get(change.id);
  return deputy ? <DeputyLink deputy={deputy}>{change.name}</DeputyLink> : <>{change.name}</>;
}

function Detail({ change: { type, from, to } }: { change: Change }) {
  if (type === 'entra') return <span>{to}</span>;
  if (type === 'cessa') return <span>era in {from}</span>;
  if (type === 'organi') return <span>{to && `Entra: ${to}. `}{from && `Lascia: ${from}.`}</span>;
  return <span>da {from} a {to}</span>;
}
