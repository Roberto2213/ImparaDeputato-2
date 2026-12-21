import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { longName } from '../../core/groups.ts';
import { organLabel } from '../../core/organs.ts';
import { fullName } from '../../core/text.ts';
import type { Dataset, EditableField } from '../../core/types.ts';
import { formatDate } from '../state/data.ts';
import { href } from '../state/router.ts';
import { adminUser, setAdminUser } from '../state/session.ts';
import { Changes, CheckList } from '../pages/news.tsx';
import { count } from '../ui/bits.tsx';
import { signIn } from './github.ts';
import { archive, editArchive, loadArchive } from './repository.ts';
import { resumeUpdate, runUpdate, update } from './update.ts';
import { Upload } from './upload.tsx';

declare const __REPOSITORY__: string;

export const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export default function Admin() {
  return adminUser.value ? <Panel /> : <SignIn />;
}

/** Su GitHub Pages l'indirizzo del sito dice già di quale repository si tratta. */
function guessRepository(): string {
  if (__REPOSITORY__) return __REPOSITORY__;
  const owner = /^([^.]+)\.github\.io$/.exec(location.hostname)?.[1];
  return owner ? `${owner}/${location.pathname.split('/')[1] || location.hostname}` : '';
}

function SignIn() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const tokenPage = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
    name: 'ImparaDeputato', description: 'Aggiornare e correggere i dati dal sito', expires_in: '90', contents: 'write', actions: 'write',
  })}`;
  return (
    <div class="sign-in">
      <h1>Amministrazione</h1>
      <p>I dati del sito stanno nel suo repository GitHub. Per aggiornarli o correggerli da qui serve un token personale che possa scrivere solo lì.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setBusy(true);
          setError('');
          try {
            setAdminUser(await signIn(String(form.get('token')).trim(), String(form.get('repository')).trim()));
          } catch (reason) {
            setError(errorText(reason));
          }
          setBusy(false);
        }}
      >
        <div class="field">
          <label for="repository">Repository</label>
          <input class="form-control" id="repository" name="repository" type="text" required pattern="[\w.\-]+/[\w.\-]+" placeholder="nome-utente/nome-repository" defaultValue={guessRepository()} autocomplete="off" autocapitalize="none" spellcheck={false} />
        </div>
        <div class="field">
          <label for="token">Token</label>
          <input class="form-control" id="token" name="token" type="password" required autocomplete="current-password" aria-describedby="token-nota" />
          <p id="token-nota" class="hint">Resta solo in questa scheda del browser e viene inviato solo a GitHub. Chiudendo la scheda esci.</p>
        </div>
        {error && <p role="alert" class="alert alert-danger">{error}</p>}
        <button type="submit" class="btn btn-primary" disabled={busy}>{busy ? 'Controllo…' : 'Accedi'}</button>
      </form>
      <section class="panel">
        <h2>Come ottenere il token</h2>
        <ol class="steps">
          <li>Apri <a href={tokenPage} target="_blank" rel="noopener">la pagina di GitHub già compilata</a>.</li>
          <li>In “Repository access” scegli “Only select repositories” e indica solo questo repository.</li>
          <li>Controlla che tra i permessi ci siano Contents e Actions, in lettura e scrittura.</li>
          <li>Genera il token, copialo e incollalo qui.</li>
        </ol>
      </section>
    </div>
  );
}

function Panel() {
  const [error, setError] = useState('');
  const load = () => {
    setError('');
    loadArchive().then(() => void resumeUpdate(), (reason) => setError(errorText(reason)));
  };
  useEffect(load, []);
  const current = archive.value;
  return (
    <div class="admin">
      <header>
        <div>
          <h1>Amministrazione</h1>
          <p>Dati nel repository <a href={`https://github.com/${adminUser.value!.repo}`} target="_blank" rel="noopener">{adminUser.value!.repo}</a></p>
        </div>
        <button class="btn btn-outline-primary" type="button" onClick={() => { setAdminUser(null); archive.value = null; }}>Esci</button>
      </header>
      {error && <p role="alert" class="alert alert-danger">{error} <button class="btn btn-outline-primary" type="button" onClick={load}>Riprova</button></p>}
      {!current && !error && <p role="status">Leggo i dati dal repository…</p>}
      {current && (
        <>
          <Numbers data={current.data} checkedAt={current.verification?.checkedAt} fixes={Object.keys(current.fixes).length} />
          <Update />
          <Fixes />
          <Upload />
        </>
      )}
    </div>
  );
}

function Numbers({ data, checkedAt, fixes }: { data: Dataset; checkedAt: string | undefined; fixes: number }) {
  const active = data.deputies.filter((d) => d.active);
  const rows: [string, ComponentChildren][] = [
    ['In carica', active.length],
    ['Con un seggio', active.filter((d) => d.seat !== null).length],
    ['Cessati', data.deputies.length - active.length],
    ['Corretti a mano', fixes],
    ['Ultimo controllo', checkedAt ? formatDate(checkedAt) : 'mai'],
    ['Ultimo cambiamento', formatDate(data.updatedAt)],
  ];
  return <dl class="numbers">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function Update() {
  const { phase, steps, changes, message, url } = update.value;
  const running = phase === 'avvio' || phase === 'corso';
  const stopped = archive.value?.verification?.stopped;
  const warnings = archive.value?.verification?.checks.filter((c) => c.level !== 'ok') ?? [];
  return (
    <section class="panel">
      <h2>Aggiornamento dal sito della Camera</h2>
      <p>Parte da solo il 1° e il 15 di ogni mese. Puoi anche avviarlo ora: scarica i dati, li controlla e pubblica solo se tornano. Ci vogliono alcuni minuti.</p>
      <button type="button" class="btn btn-primary" disabled={running} onClick={() => void runUpdate()}>{running ? 'Aggiornamento in corso…' : 'Aggiorna ora'}</button>
      {steps.length > 0 && (
        <ol class="run-steps">
          {steps.map((s, i) => (
            <li key={i} data-state={s.status === 'completed' ? s.conclusion : s.status}>
              {s.name}<span class="visually-hidden">{s.status === 'in_progress' ? ', in corso' : s.conclusion === 'success' ? ', fatto' : s.conclusion === 'failure' ? ', non riuscito' : ''}</span>
            </li>
          ))}
        </ol>
      )}
      <div role="status" class="run-outcome">
        {phase === 'avvio' && <p>Chiedo a GitHub di partire…</p>}
        {phase === 'riuscito' && <p class="alert alert-success">{changes.length ? `Pubblicati ${count(changes.length, 'cambiamento', 'cambiamenti')}.` : 'Tutto controllato: i dati erano già aggiornati.'}</p>}
        {phase === 'errore' && <p class="alert alert-danger">{message}</p>}
        {url && phase !== 'fermo' && <p><a href={url} target="_blank" rel="noopener">Registro completo su GitHub</a></p>}
      </div>
      {!running && stopped && (
        <div class="stopped">
          <h3>Fermato dai controlli il {formatDate(stopped.at)}</h3>
          <CheckList checks={stopped.checks.filter((c) => c.level === 'blocco')} />
          <Changes changes={stopped.changes} open />
          <p>Se hai verificato che questi cambiamenti sono reali, puoi pubblicarli lo stesso.</p>
          <button class="btn btn-outline-primary" type="button" onClick={() => { if (confirm('Pubblicare i dati anche se i controlli lo sconsigliano?')) void runUpdate(true); }}>Pubblica comunque</button>
        </div>
      )}
      {!running && phase === 'riuscito' && changes.length > 0 && <Changes changes={changes} open />}
      {warnings.length > 0 && <CheckList checks={warnings} />}
    </section>
  );
}

const FIELD_LABEL: Record<EditableField, string> = {
  surname: 'Cognome', name: 'Nome', gender: 'Genere', seat: 'Seggio', group: 'Gruppo', active: 'In carica', constituency: 'Circoscrizione', organs: 'Commissioni', photo: 'Foto',
};

function describe(field: EditableField, value: unknown, data: Dataset): string {
  if (value === null || value === undefined || value === '') return field === 'photo' ? 'quella ufficiale' : 'nessuno';
  if (field === 'gender') return value === 'f' ? 'donna' : 'uomo';
  if (field === 'active') return value ? 'sì' : 'no';
  if (field === 'group') {
    const group = data.groups.find((g) => g.id === value);
    return group ? longName(group) : 'sconosciuto';
  }
  if (field === 'organs') {
    const list = value as { o: string; r?: string }[];
    return list.map((m) => organLabel(data.organs.find((o) => o.id === m.o)?.name ?? m.o) + (m.r ? ` (${m.r})` : '')).join('; ') || 'nessuna';
  }
  return String(value);
}

function Fixes() {
  const [message, setMessage] = useState<{ text: string; failed?: boolean }>({ text: '' });
  const [busy, setBusy] = useState(false);
  const { fixes, data } = archive.value!;
  const entries = Object.entries(fixes);
  const undo = async (id: string, name: string) => {
    if (!confirm(`Riportare ${name} ai dati della Camera?`)) return;
    setBusy(true);
    try {
      await editArchive(`Annulla le correzioni: ${name}`, ({ fixes: { [id]: _, ...others } }) => others);
      setMessage({ text: `${name}: ripristinati i dati della Camera. Online tra un paio di minuti.` });
    } catch (error) {
      setMessage({ text: errorText(error), failed: true });
    }
    setBusy(false);
  };
  return (
    <section class="panel">
      <h2>Correzioni a mano</h2>
      <p>Si sommano ai dati ufficiali e restano dopo ogni aggiornamento, finché la Camera non riporta lo stesso valore. Per correggere un deputato <a href={href('/deputati')}>cercalo</a>, apri la scheda e scegli “Modifica i dati”.</p>
      {entries.length === 0 && <p>Nessuna correzione attiva.</p>}
      <ul class="fixes">
        {entries.map(([id, fields]) => {
          const deputy = data.deputies.find((d) => d.id === id);
          const name = deputy ? fullName(deputy) : id;
          return (
            <li key={id}>
              <div>
                <h3><a href={href(`/amministrazione?scheda=${id}`)} data-resta>{name}</a></h3>
                {Object.entries(fields).map(([field, fix]) => (
                  <p key={field}>{FIELD_LABEL[field as EditableField]}: <strong>{describe(field as EditableField, fix.value, data)}</strong>, per la Camera {describe(field as EditableField, fix.official, data)}. Corretto il {formatDate(fix.at)}.</p>
                ))}
              </div>
              <button class="btn btn-outline-primary" type="button" disabled={busy} onClick={() => void undo(id, name)}>Annulla</button>
            </li>
          );
        })}
      </ul>
      <p role="status" {...(message.text && { class: `alert alert-${message.failed ? 'danger' : 'success'}` })}>{message.text}</p>
    </section>
  );
}
