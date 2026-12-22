/** Pezzi piccoli usati in più pagine. */
import type { ComponentChildren } from 'preact';
import { familyList, organList, regionList } from '../state/data.ts';
import type { DeputyView } from '../state/data.ts';
import { KIND_LABEL, KIND_ORDER } from '../../core/organs.ts';
import { withQuery } from '../state/router.ts';
import { href } from '../state/router.ts';
import { Photo } from './photo.tsx';

/** Targhetta con il numero del seggio. */
export const Plate = ({ seat }: { seat: number }) => (
  <span class="plate"><span class="visually-hidden">Seggio </span>{seat}</span>
);

export const GroupName = ({ deputy, full = false }: { deputy: DeputyView; full?: boolean }) => (
  <span class="group-name" style={{ '--c': deputy.color }}>
    {full ? deputy.groupName : (familyList.value.find((f) => f.key === deputy.family)?.short ?? deputy.groupName)}
  </span>
);

interface SelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

export const GroupSelect = ({ id, value, onChange, all = 'Tutti i gruppi' }: SelectProps & { all?: string }) => (
  <div class="field">
    <label for={id}>Gruppo parlamentare</label>
    <select class="form-select" id={id} name={id} value={value} onChange={(e) => onChange(e.currentTarget.value)}>
      <option value="">{all}</option>
      {familyList.value.map((f) => <option key={f.key} value={f.key}>{f.short}</option>)}
    </select>
  </div>
);

export const OrganSelect = ({ id, value, onChange }: SelectProps) => (
  <div class="field">
    <label for={id}>Commissione o organo</label>
    <select class="form-select" id={id} name={id} value={value} onChange={(e) => onChange(e.currentTarget.value)}>
      <option value="">Tutte le commissioni</option>
      {KIND_ORDER.map((kind) => {
        const organs = organList.value.filter((o) => o.kind === kind);
        return organs.length > 0 && (
          <optgroup key={kind} label={KIND_LABEL[kind]}>
            {organs.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </optgroup>
        );
      })}
    </select>
  </div>
);

export const RegionSelect = ({ id, value, onChange }: SelectProps) => (
  <div class="field">
    <label for={id}>Regione di elezione</label>
    <select class="form-select" id={id} name={id} value={value} onChange={(e) => onChange(e.currentTarget.value)}>
      <option value="">Tutte le regioni</option>
      {regionList.value.map((r) => <option key={r} value={r}>{r}</option>)}
    </select>
  </div>
);

/** Collegamento che apre la scheda sopra la pagina corrente. */
export const DeputyLink = ({ deputy, children, class: className }: { deputy: DeputyView; children: ComponentChildren; class?: string }) => (
  <a href={href(withQuery({ scheda: deputy.id }))} data-resta {...(className && { class: className })}>{children}</a>
);

export const DeputyLine = ({ deputy }: { deputy: DeputyView }) => (
  <>
    <Photo deputy={deputy} lazy />
    <span class="person-text">
      <span class="person-name">{deputy.fullName}{!deputy.active && <span class="badge badge-cessato">Cessato</span>}</span>
      <GroupName deputy={deputy} />
    </span>
  </>
);

export const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
