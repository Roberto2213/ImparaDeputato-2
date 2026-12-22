/** Gruppi parlamentari e commissioni: chi li guida, chi ne fa parte, con quali numeri. */
import { KIND_LABEL, KIND_ORDER } from '../../core/organs.ts';
import { activeDeputies, familyList, organList, organsById } from '../state/data.ts';
import type { DeputyView } from '../state/data.ts';
import { href, navigate, route } from '../state/router.ts';
import { quizSetup } from '../state/store.ts';
import { count, DeputyLink, DeputyLine } from '../ui/bits.tsx';

const women = (people: DeputyView[]) => count(people.filter((d) => d.gender === 'f').length, 'donna', 'donne');

export function Groups() {
  const organ = organsById.value.get(route.value.query.get('organo') ?? '');
  const family = familyList.value.find((f) => f.key === route.value.query.get('gruppo'));
  if (organ) {
    const members = activeDeputies.value.flatMap((d) => d.organs.filter((m) => m.o === organ.id).map((m) => ({ deputy: d, role: m.r })));
    return <Detail key={organ.id} title={organ.label} members={members} setup={{ organ: organ.id, group: '' }} map={`/emiciclo?commissione=${organ.id}`} mixed />;
  }
  if (family) {
    const members = activeDeputies.value.filter((d) => d.family === family.key).map((d) => ({ deputy: d, role: d.groupRole }));
    return <Detail key={family.key} title={family.short} members={members} setup={{ group: family.key, organ: '' }} map={`/emiciclo?gruppi=${family.key}`} />;
  }
  return <Index />;
}

function Index() {
  const people = activeDeputies.value;
  const most = Math.max(...familyList.value.map((f) => people.filter((d) => d.family === f.key).length));
  return (
    <div class="groups-page">
      <h1>Gruppi e commissioni</h1>
      <p>{count(people.length, 'deputato', 'deputati')} in carica, {women(people)}.</p>
      <section class="panel">
        <h2>Gruppi parlamentari</h2>
        <ul class="group-list">
          {familyList.value.map((f) => {
            const members = people.filter((d) => d.family === f.key);
            return (
              <li key={f.key} style={{ '--c': f.color, '--quota': members.length / most }}>
                <a href={href(`/gruppi?gruppo=${f.key}`)}>{f.short}</a>
                <span>{members.length}, {women(members)}</span>
                <span class="share" />
              </li>
            );
          })}
        </ul>
      </section>
      {KIND_ORDER.map((kind) => {
        const organs = organList.value.filter((o) => o.kind === kind);
        return organs.length > 0 && (
          <section class="panel" key={kind}>
            <h2>{KIND_LABEL[kind]}</h2>
            <ul class="organ-list">
              {organs.map((o) => {
                const members = people.filter((d) => d.organs.some((m) => m.o === o.id));
                const chair = members.find((d) => d.organs.some((m) => m.o === o.id && m.r === 'Presidente'));
                return (
                  <li key={o.id}>
                    <a href={href(`/gruppi?organo=${o.id}`)}>{o.label}</a>
                    <span>{count(members.length, 'deputato', 'deputati')}{chair && `, presiede ${chair.fullName}`}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

interface DetailProps {
  title: string;
  members: { deputy: DeputyView; role: string | undefined }[];
  setup: { group: string; organ: string };
  map: string;
  /** Ne fanno parte più gruppi: si mostra in che proporzione. */
  mixed?: boolean;
}

const RANK = ['Presidente', 'Capogruppo', 'Vicepresidente vicario', 'Vicepresidente', 'Questore', 'Segretario'];
const rank = (role: string) => (RANK.includes(role) ? RANK.indexOf(role) : RANK.length);

function Detail({ title, members, setup, map, mixed = false }: DetailProps) {
  const people = members.map((m) => m.deputy);
  const officers = members.filter((m) => m.role).sort((a, b) => rank(a.role!) - rank(b.role!));
  const others = members.filter((m) => !m.role);
  const parts = familyList.value.map((f) => ({ ...f, size: people.filter((d) => d.family === f.key).length })).filter((f) => f.size);
  const list = (items: DetailProps['members']) => (
    <ul class="people">
      {items.map(({ deputy, role }) => (
        <li key={deputy.id}><DeputyLink deputy={deputy} class="person"><DeputyLine deputy={deputy} />{role && <span class="outcome">{role}</span>}</DeputyLink></li>
      ))}
    </ul>
  );
  return (
    <div class="groups-page">
      <p><a href={href('/gruppi')}>Tutti i gruppi e le commissioni</a></p>
      <h1>{title}</h1>
      <p>{count(people.length, 'deputato', 'deputati')}, {women(people)}.</p>
      {mixed && people.length > 0 && (
        <div>
          <div class="parts" aria-hidden="true">{parts.map((p) => <span key={p.key} style={{ '--c': p.color, flexGrow: p.size }} />)}</div>
          <ul class="parts-legend">{parts.map((p) => <li key={p.key}><span class="group-name" style={{ '--c': p.color }}>{p.short}</span> {p.size}</li>)}</ul>
        </div>
      )}
      <div class="actions">
        <button
          type="button" class="btn btn-primary" disabled={!people.length}
          onClick={() => {
            const mode = setup.group && quizSetup.value.mode === 'gruppo' ? 'classica' : quizSetup.value.mode;
            quizSetup.value = { ...quizSetup.value, ...setup, mode, region: '', study: '', source: 'tutti' };
            navigate('/');
          }}
        >
          Allenati su questi
        </button>
        <a class="btn btn-outline-primary" href={href(map)}>Vedi dove siedono</a>
      </div>
      {officers.length > 0 && <section><h2>Incarichi</h2>{list(officers)}</section>}
      {others.length > 0 && <section><h2>{officers.length ? 'Componenti' : 'Deputati'}</h2>{list(others)}</section>}
    </div>
  );
}
