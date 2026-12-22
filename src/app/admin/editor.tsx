import { useState } from 'preact/hooks';
import type { InputHTMLAttributes } from 'preact';
import { editFixes } from '../../core/fixes.ts';
import { longName } from '../../core/groups.ts';
import { KIND_LABEL, KIND_ORDER } from '../../core/organs.ts';
import type { EditableField, Membership } from '../../core/types.ts';
import { dataset, deputiesBySeat, organList, seatMap } from '../state/data.ts';
import { officialPhoto } from '../../core/photos.ts';
import type { DeputyView } from '../state/data.ts';
import { editArchive } from './repository.ts';

const ROLES = ['Presidente', 'Vicepresidente', 'Segretario', 'Capogruppo'];

/** Modifica della scheda: salva solo i campi diversi da quelli della Camera. */
export default function Editor({ deputy, onDone }: { deputy: DeputyView; onDone: () => void }) {
  const [organs, setOrgans] = useState<Membership[]>(deputy.organs);
  const [seat, setSeat] = useState(deputy.seat === null ? '' : String(deputy.seat));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const occupant = deputiesBySeat.value.get(Number(seat));
  const seats = seatMap.value!.seats;

  const save = async (change: Parameters<typeof editArchive>[1], message: string) => {
    setBusy(true);
    setError('');
    try {
      await editArchive(message, change);
      onDone();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setBusy(false);
    }
  };

  const submit = (form: FormData) => {
    const text = (name: string) => String(form.get(name) ?? '').trim();
    const number = seat ? Number(seat) : null;
    if (number !== null && !seats.some((s) => s[0] === number)) return setError(`Il seggio ${seat} non esiste nella mappa.`);
    const photo = text('foto');
    const rank = new Map(organList.value.map((o, i) => [o.id, i]));
    const edited: Partial<Record<EditableField, unknown>> = {
      surname: text('cognome'), name: text('nome'), gender: text('genere'), group: text('gruppo'), constituency: text('circoscrizione'), seat: number,
      active: form.get('in-carica') !== null, organs: [...organs].sort((a, b) => rank.get(a.o)! - rank.get(b.o)!),
      photo: photo && photo !== officialPhoto(deputy.id) ? photo : null,
    };
    void save(({ fixes, official }) => {
      const own = official.deputies.find((d) => d.id === deputy.id);
      if (!own) throw new Error('Questo deputato non è più in archivio. Ricarica la pagina.');
      return editFixes(fixes, own, edited, new Date().toISOString());
    }, `Corregge ${deputy.fullName}`);
  };

  return (
    <form class="editor" onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }}>
      <Text name="cognome" label="Cognome" value={deputy.surname} required />
      <Text name="nome" label="Nome" value={deputy.name} required />
      <div class="field">
        <label for="mod-gruppo">Gruppo</label>
        <select class="form-select" id="mod-gruppo" name="gruppo">
          {dataset.value!.groups.map((g) => <option key={g.id} value={g.id} selected={g.id === deputy.group}>{longName(g)}</option>)}
        </select>
      </div>
      <div class="field">
        <label for="mod-genere">Genere</label>
        <select class="form-select" id="mod-genere" name="genere">
          <option value="f" selected={deputy.gender === 'f'}>Donna</option>
          <option value="m" selected={deputy.gender === 'm'}>Uomo</option>
        </select>
      </div>
      <div class="field">
        <label for="mod-seggio">Seggio (vuoto se non ne ha uno)</label>
        <input class="form-control" id="mod-seggio" type="number" inputMode="numeric" min={seats[0]![0]} max={seats.at(-1)![0]} value={seat} onInput={(e) => setSeat(e.currentTarget.value)} aria-describedby="mod-seggio-nota" />
        <p id="mod-seggio-nota" class="hint" role="status">{occupant && occupant.id !== deputy.id && `Ora è di ${occupant.fullName}, che resterà senza seggio.`}</p>
      </div>
      <Text name="circoscrizione" label="Circoscrizione" value={deputy.constituency} />
      <Text name="foto" label="Indirizzo della foto (https)" value={deputy.photo ?? ''} type="url" pattern="https://.+" placeholder="Vuoto: foto ufficiale della Camera" />
      <label class="check"><input class="form-check-input" type="checkbox" name="in-carica" defaultChecked={deputy.active} />In carica</label>
      <details class="accordion editor-organs">
        <summary class="accordion-button">Commissioni e altri organi ({organs.length})</summary>
        {KIND_ORDER.map((kind) => {
          const list = organList.value.filter((o) => o.kind === kind);
          return list.length > 0 && (
            <fieldset key={kind}>
              <legend>{KIND_LABEL[kind]}</legend>
              {list.map((o) => {
                const own = organs.find((m) => m.o === o.id);
                return (
                  <div key={o.id}>
                    <label class="check">
                      <input class="form-check-input" type="checkbox" checked={!!own} onChange={(e) => setOrgans(e.currentTarget.checked ? [...organs, { o: o.id }] : organs.filter((m) => m.o !== o.id))} />
                      {o.label}
                    </label>
                    {own && (
                      <select
                        aria-label={`Carica in ${o.label}`} value={own.r ?? ''}
                        onChange={(e) => {
                          const role = e.currentTarget.value;
                          setOrgans(organs.map((m) => (m.o === o.id ? { o: m.o, ...(role && { r: role }) } : m)));
                        }}
                      >
                        <option value="">Componente</option>
                        {[...new Set([...ROLES, ...(own.r ? [own.r] : [])])].map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    )}
                  </div>
                );
              })}
            </fieldset>
          );
        })}
      </details>
      {error && <p role="alert" class="alert alert-danger">{error}</p>}
      <div class="actions">
        <button type="submit" class="btn btn-primary" disabled={busy}>{busy ? 'Salvo…' : 'Salva le modifiche'}</button>
        <button class="btn btn-outline-primary" type="button" disabled={busy} onClick={onDone}>Lascia com'era</button>
        {deputy.edited && (
          <button class="btn btn-outline-primary" type="button" disabled={busy} onClick={() => void save(({ fixes: { [deputy.id]: _, ...others } }) => others, `Annulla le correzioni: ${deputy.fullName}`)}>
            Ripristina i dati della Camera
          </button>
        )}
      </div>
    </form>
  );
}

function Text({ name, label, value, ...rest }: { name: string; label: string; value: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div class="field">
      <label for={`mod-${name}`}>{label}</label>
      <input class="form-control" id={`mod-${name}`} name={name} type="text" defaultValue={value} autocomplete="off" spellcheck={false} {...rest} />
    </div>
  );
}
