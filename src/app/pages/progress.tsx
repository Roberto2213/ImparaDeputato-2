import { useRef, useState } from 'preact/hooks';
import { MODE_FOR, MODES, SKILL_LABEL, SKILLS } from '../../quiz/modes.ts';
import type { Skill } from '../../quiz/modes.ts';
import { addDays, emptyProgress, isDue, knowledge, parseProgress, streak } from '../../quiz/progress.ts';
import { activeDeputies, deputiesById, familyList, formatDate } from '../state/data.ts';
import { progress, quizSetup, today, settings } from '../state/store.ts';
import { startReview } from '../state/training.ts';
import { count, DeputyLine, DeputyLink } from '../ui/bits.tsx';
import { KnowledgeBoard } from './home.tsx';

const DAYS = 14;

export function ProgressPage() {
  const [skill, setSkill] = useState<Skill>('volto');
  const data = progress.value;
  const day = today();
  const people = activeDeputies.value;
  const card = (id: string) => data.cards[id]?.[skill];
  const due = people.filter((d) => isDue(card(d.id), day));
  const hardest = people
    .filter((d) => (card(d.id)?.missed ?? 0) > 0 && knowledge(data, d.id, skill, settings.value.learnAfter) !== 'imparato')
    .sort((a, b) => card(b.id)!.missed / card(b.id)!.seen - card(a.id)!.missed / card(a.id)!.seen || card(b.id)!.missed - card(a.id)!.missed)
    .slice(0, 8);
  const review = (ids: string[]) => {
    const mode = MODES.find((m) => m.id === quizSetup.value.mode)!;
    if (mode.skill !== skill) quizSetup.value = { ...quizSetup.value, mode: MODE_FOR[skill] };
    startReview(ids);
  };
  const pairs = Object.entries(data.confused)
    .map(([key, times]) => ({ key, times, people: key.split('-').flatMap((id) => deputiesById.value.get(id) ?? []).filter((d) => d.active) }))
    .filter((p) => p.people.length === 2)
    .sort((a, b) => b.times - a.times)
    .slice(0, 5);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(day, i - DAYS + 1));
  const most = Math.max(10, ...days.map((d) => data.days[d]?.[0] ?? 0));
  const run = streak(data, day);
  // A questo ritmo, quando si saranno incontrati tutti almeno una volta.
  const unseen = people.filter((d) => !data.cards[d.id]?.volto).length;
  const pace = settings.value.newPerDay;
  const started = Object.keys(data.cards).length > 0;
  const saved = started || Object.keys(data.notes).length > 0;

  return (
    <div class="progress-page">
      <div class="progress-head">
        <h1>I tuoi progressi</h1>
        <fieldset class="switch">
          <legend class="visually-hidden">Che cosa guardare</legend>
          {SKILLS.map((value) => (
            <label key={value}><input type="radio" name="abilita" value={value} checked={skill === value} onChange={() => setSkill(value)} />{SKILL_LABEL[value]}</label>
          ))}
        </fieldset>
      </div>
      <section class="panel" aria-label="Quanti ne riconosci"><KnowledgeBoard skill={skill} /></section>
      {started ? (
        <>
          <section class="panel">
            <h2>Oggi</h2>
            <p>{due.length ? `${count(due.length, 'deputato è', 'deputati sono')} da ripassare.` : 'Nessun ripasso in sospeso.'} {run > 1 && `Studi da ${run} giorni di fila.`}</p>
            {due.length > 0 && (
              <button type="button" class="btn btn-primary" onClick={() => review(due.sort((a, b) => card(a.id)!.due.localeCompare(card(b.id)!.due)).slice(0, 20).map((d) => d.id))}>
                Ripassa {due.length > 20 ? 'i primi 20' : 'ora'}
              </button>
            )}
            {skill === 'volto' && unseen > 0 && pace > 0 && (
              <p>Ti mancano {count(unseen, 'volto', 'volti')} da incontrare: con {pace} al giorno li avrai visti tutti entro il {formatDate(addDays(day, Math.ceil(unseen / pace)))}.</p>
            )}
          </section>
          <section class="panel">
            <h2>Risposte negli ultimi {DAYS} giorni</h2>
            <ol class="days">
              {days.map((d) => {
                const [answered, right] = data.days[d] ?? [0, 0];
                return (
                  <li key={d} title={`${answered} risposte, ${right} giuste`}>
                    <span class="bar" style={{ '--h': answered / most, '--giuste': answered ? right / answered : 0 }} />
                    <span class="visually-hidden">{answered} risposte, {right} giuste, giorno </span>
                    <time dateTime={d}>{Number(d.slice(8))}</time>
                  </li>
                );
              })}
            </ol>
          </section>
          <section class="panel">
            <h2>Per gruppo</h2>
            <table class="table by-group">
              <thead><tr><th scope="col">Gruppo</th><th scope="col">Imparati</th><th scope="col"><span class="visually-hidden">Avanzamento</span></th></tr></thead>
              <tbody>
                {familyList.value.map((f) => {
                  const members = people.filter((d) => d.family === f.key);
                  const known = members.filter((d) => knowledge(data, d.id, skill, settings.value.learnAfter) === 'imparato').length;
                  const studying = members.filter((d) => knowledge(data, d.id, skill, settings.value.learnAfter) === 'in-studio').length;
                  return (
                    <tr key={f.key} style={{ '--c': f.color, '--sai': known / members.length, '--studi': (known + studying) / members.length }}>
                      <th scope="row"><span class="group-name">{f.short}</span></th>
                      <td>{known} su {members.length}</td>
                      <td><span class="meter" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
          {hardest.length > 0 && (
            <section class="panel">
              <h2>Quelli che ti sfuggono</h2>
              <ul class="people">
                {hardest.map((d) => (
                  <li key={d.id}><DeputyLink deputy={d} class="person"><DeputyLine deputy={d} /><span class="outcome">{card(d.id)!.missed} sbagliate su {card(d.id)!.seen}</span></DeputyLink></li>
                ))}
              </ul>
              <button class="btn btn-outline-primary" type="button" onClick={() => review(hardest.map((d) => d.id))}>Allenati su questi</button>
            </section>
          )}
          {skill === 'volto' && pairs.length > 0 && (
            <section class="panel">
              <h2>Volti che confondi</h2>
              <p>Tornano insieme tra le opzioni finché non li distingui.</p>
              <ul class="pairs">
                {pairs.map((p) => (
                  <li key={p.key}>
                    {p.people.map((d) => <DeputyLink key={d.id} deputy={d} class="person"><DeputyLine deputy={d} /></DeputyLink>)}
                  </li>
                ))}
              </ul>
              <button class="btn btn-outline-primary" type="button" onClick={() => review([...new Set(pairs.flatMap((p) => p.people.map((d) => d.id)))])}>Allenati a distinguerli</button>
            </section>
          )}
          <section class="panel">
            <h2>Record</h2>
            <ul class="records">
              {MODES.filter((m) => m.id !== 'carte').map((m) => <li key={m.id}>{m.name} <strong>{data.records[m.id] === undefined ? 'nessuno' : `${data.records[m.id]}%`}</strong></li>)}
            </ul>
          </section>
        </>
      ) : <p>Qui vedrai chi hai imparato e chi ripassare, dopo il primo allenamento.</p>}
      <Backup started={saved} />
    </div>
  );
}

function Backup({ started }: { started: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const download = async () => {
    const name = `progressi-${today()}.json`;
    const text = JSON.stringify(progress.value);
    if (__APP__) return (await import('../state/native.ts')).shareFile(name, text);
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    URL.revokeObjectURL(url);
  };
  const restore = async (file: File | undefined) => {
    if (!file) return;
    let parsed = null;
    try {
      parsed = parseProgress(JSON.parse(await file.text()));
    } catch { /* gestito sotto */ }
    if (!parsed) return setMessage('Questo file non contiene progressi di ImparaDeputato.');
    if (started && !confirm('I progressi e gli appunti su questo dispositivo saranno sostituiti da quelli del file. Continuare?')) return;
    progress.value = parsed;
    setMessage('Progressi ripristinati.');
  };
  return (
    <section class="panel backup">
      <h2>Copia dei progressi</h2>
      <p>I progressi e gli appunti stanno solo su questo dispositivo. Salvane una copia per portarli su un altro.</p>
      <div class="actions">
        <button class="btn btn-outline-primary" type="button" onClick={() => void download()} disabled={!started}>Salva una copia</button>
        <button class="btn btn-outline-primary" type="button" onClick={() => input.current?.click()}>Ripristina da una copia</button>
        <button
          type="button" class="btn btn-outline-primary" disabled={!started}
          onClick={() => { if (confirm('Cancellare tutti i progressi, i record e gli appunti da questo dispositivo?')) progress.value = emptyProgress(); }}
        >
          Azzera
        </button>
      </div>
      <input
        ref={input} type="file" accept="application/json,.json" hidden aria-label="File dei progressi"
        onChange={(e) => { void restore(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }}
      />
      <p role="status">{message}</p>
    </section>
  );
}
