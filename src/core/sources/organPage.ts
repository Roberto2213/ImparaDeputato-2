/** Pagina ufficiale di una commissione o di un altro organo: componenti in carica con la loro funzione. */
import { roleLabel } from '../organs.ts';
import { stripTags } from '../text.ts';

export interface OrganMember {
  id: string;
  role?: string;
  groupId?: string;
}

/** Restituisce `null` se la pagina non contiene la sezione "Composizione" (pagina d'errore o cambiata). */
export function parseOrganPage(html: string): OrganMember[] | null {
  const from = html.indexOf('id="composizioneOrgano"');
  if (from < 0) return null;
  const members = new Map<string, OrganMember>();
  let role = '';
  for (const m of html.slice(from).matchAll(/<h5[^>]*>([\s\S]*?)<\/h5>|<li\b[^>]*id="hcard-[\s\S]*?<\/li>/g)) {
    if (m[1] !== undefined) {
      const heading = stripTags(m[1]);
      role = /component|membri/i.test(heading) ? '' : roleLabel(heading);
      continue;
    }
    // I senatori delle commissioni bicamerali non hanno il collegamento alla scheda da deputato.
    const id = /tipoDoc=schedaDeputato[^"]*?idPersona=(\d+)/i.exec(m[0])?.[1];
    if (!id) continue;
    const groupId = /shadow_gruppi_parlamentari=(\d+)/i.exec(m[0])?.[1];
    const previous = members.get(id);
    members.set(id, { id, ...(previous?.role || role ? { role: previous?.role || role } : {}), ...(groupId && { groupId }) });
  }
  return [...members.values()];
}
