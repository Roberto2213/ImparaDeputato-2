/** Scheda ufficiale di un singolo deputato: usata per chi manca nella pagina dell'emiciclo. */
import type { Membership } from '../types.ts';
import { roleLabel } from '../organs.ts';
import { decodeEntities, stripTags } from '../text.ts';

export interface DeputyPage {
  id: string;
  fullName: string;
  groupName?: string;
  /** Falso se l'ultima iscrizione a un gruppo è terminata, cioè se il mandato è finito. */
  active: boolean;
  organs: Membership[];
  constituency?: string;
}

export function parseDeputyPage(html: string, id: string): DeputyPage | null {
  const fullName = decodeEntities(/class="deputato-nome"\s+title="([^"]*)"/.exec(html)?.[1] ?? '').trim();
  if (!fullName) return null;

  const section = (title: string): { html: string; text: string }[] => {
    const block = new RegExp(`<h3>\\s*${title}\\s*</h3>\\s*<ul[^>]*>([\\s\\S]*?)</ul>`, 'i').exec(html)?.[1] ?? '';
    return [...block.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => ({ html: m[1]!, text: stripTags(m[1]!) }));
  };
  /** In corso = "dal …" senza "al …" subito dopo la prima data. */
  const current = (row: { text: string }) => !/dal\s+\d{1,2}\s+\S+\s+\d{4}\s+al\s+\d/i.test(row.text);
  const organId = (row: { html: string }) => /shadow_organo_parlamentare=(\d+)/.exec(row.html)?.[1];

  // Il più recente è il primo; per chi è cessato è l'ultimo gruppo di cui ha fatto parte.
  const memberships = section('GRUPPO PARLAMENTARE');
  const group = memberships.find(current) ?? memberships[0];
  const roles = new Map(section('UFFICI PARLAMENTARI').filter(current).flatMap((row) => {
    const organ = organId(row);
    const role = /<strong>([^<]*)<\/strong>/.exec(row.html)?.[1];
    return organ && role ? [[organ, roleLabel(decodeEntities(role))] as const] : [];
  }));
  const organs = section('COMPONENTE DEGLI ORGANI PARLAMENTARI').filter(current).flatMap((row) => {
    const organ = organId(row);
    return organ ? [{ o: organ, ...(roles.has(organ) && { r: roles.get(organ)! }) }] : [];
  });
  const field = (label: string) =>
    stripTags(new RegExp(`<span>\\s*${label}\\s*</span>\\s*<strong>([^<]*)</strong>`, 'i').exec(html)?.[1] ?? '');
  const constituency = field('COLLEGIO DI ELEZIONE').replace(/^collegio (uni|pluri)nominale\s+/i, '');
  return {
    id,
    fullName,
    active: memberships.some(current),
    organs,
    // Per le componenti del Misto l'id nel collegamento è quello del Misto: fa fede il nome.
    ...(group && { groupName: group.text.replace(/\s+dal\s+\d.*$/, '') }),
    ...(constituency && { constituency }),
  };
}
