/** Caricamento di file scaricati a mano, per quando la Camera non risponde alle richieste automatiche. */
import { useState } from 'preact/hooks';
import { buildDataset, sourcesFromUploads } from '../../core/build.ts';
import { prepareRelease } from '../../core/publish.ts';
import type { Release } from '../../core/publish.ts';
import { parseHemicycle } from '../../core/sources/hemicycle.ts';
import { parseMemberships, parseRegistry } from '../../core/sources/tables.ts';
import type { SeatMap, Verification } from '../../core/types.ts';
import { isBlocked } from '../../core/validate.ts';
import { Changes, CheckList } from '../pages/news.tsx';
import { count } from '../ui/bits.tsx';
import { ORGANS_QUERY, REGISTRY_QUERY } from './queries.ts';
import { loadArchive, publish } from './repository.ts';
import type { Archive } from './repository.ts';

/** Le pagine salvate con browser vecchi su Windows non sono in UTF-8. */
async function readText(file: FormDataEntryValue | null): Promise<string | null> {
  if (!(file instanceof File) || !file.size) return null;
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

interface Preview {
  from: Archive;
  release: Release;
  verification: Verification;
  map?: SeatMap;
}

async function prepare(form: FormData): Promise<Preview> {
  const [registryText, organsText, pageText] = await Promise.all([readText(form.get('anagrafica')), readText(form.get('commissioni')), readText(form.get('pagina'))]);
  if (!registryText) throw new Error("Scegli almeno il file dell'anagrafica.");
  const from = await loadArchive();
  const now = new Date().toISOString();
  const page = pageText ? parseHemicycle(pageText) : undefined;
  const registry = parseRegistry(registryText, page?.groups.length ? page.groups : from.official.groups, from.official.organs);
  const memberships = organsText ? parseMemberships(organsText, from.official.organs) : undefined;
  const release = prepareRelease(
    buildDataset(sourcesFromUploads(registry, memberships, page), from.official, now), from.fixes, from.data, from.history,
    { map: page?.map ?? from.map, ...(page && { totals: page.totals }) },
  );
  const files = ['anagrafica', organsText && 'commissioni', pageText && 'pagina dei seggi'].filter(Boolean).join(', ');
  return {
    from, release, ...(page?.map && { map: page.map }),
    verification: { checkedAt: now, checks: release.checks, sources: [{ id: 'manuale', label: 'File caricati a mano', url: '', ok: true, detail: `${files}; ${registry.length} deputati` }] },
  };
}

export function Upload() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState<{ text: string; failed?: boolean }>({ text: '' });
  const [busy, setBusy] = useState(false);
  const attempt = async (task: () => Promise<string>) => {
    setBusy(true);
    setMessage({ text: '' });
    try {
      setMessage({ text: await task() });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : String(error), failed: true });
    }
    setBusy(false);
  };
  const blocked = !!preview && isBlocked(preview.release.checks);
  return (
    <section class="panel">
      <h2>Caricare i dati a mano</h2>
      <p>Serve solo se la Camera non risponde alle richieste automatiche. Scarica i file con il tuo browser, poi caricali qui: vedrai che cosa cambia prima di pubblicare.</p>
      <details class="accordion upload">
        <summary class="accordion-button">Mostra la procedura</summary>
        <div>
          <ol class="steps">
            <li>Apri <a href="https://dati.camera.it/sparql" target="_blank" rel="noopener">dati.camera.it/sparql</a>, incolla la prima interrogazione, scegli JSON o CSV e salva il risultato. <Copy text={REGISTRY_QUERY} label="Copia l'interrogazione dell'anagrafica" /></li>
            <li>Facoltativo: ripeti con la seconda, per le commissioni. <Copy text={ORGANS_QUERY} label="Copia l'interrogazione delle commissioni" /></li>
            <li>Facoltativo: apri <a href="https://www.camera.it/deputati/" target="_blank" rel="noopener">camera.it/deputati</a> e salva la pagina (solo HTML), per seggi e gruppi.</li>
          </ol>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              void attempt(async () => (setPreview(await prepare(form)), ''));
            }}
            onChange={() => setPreview(null)}
          >
            <FileField name="anagrafica" label="Anagrafica (JSON o CSV)" accept=".json,.csv,.txt" required />
            <FileField name="commissioni" label="Commissioni (JSON o CSV)" accept=".json,.csv,.txt" />
            <FileField name="pagina" label="Pagina dei deputati (HTML)" accept=".html,.htm" />
            <button type="submit" class="btn btn-primary" disabled={busy}>Controlla i file</button>
          </form>
          {preview && (
            <div class="preview">
              <h3>{preview.release.latest ? count(preview.release.latest.changes.length, 'cambiamento', 'cambiamenti') : 'Nessun cambiamento rispetto ai dati online'}</h3>
              {preview.release.latest && <Changes changes={preview.release.latest.changes} open />}
              <CheckList checks={preview.release.checks} />
              <button
                type="button" class="btn btn-primary" disabled={busy || !preview.release.changed}
                onClick={() => {
                  if (blocked && !confirm('I controlli hanno trovato un problema. Pubblicare lo stesso?')) return;
                  void attempt(async () => {
                    const { from, release, verification, map } = preview;
                    await publish(from, release, 'Dati caricati a mano', { verification, force: blocked, ...(map && { map }) });
                    setPreview(null);
                    return 'Dati pubblicati. Saranno online tra un paio di minuti.';
                  });
                }}
              >
                {blocked ? 'Pubblica comunque' : 'Pubblica'}
              </button>
            </div>
          )}
          <p role="status" {...(message.text && { class: `alert alert-${message.failed ? 'danger' : 'success'}` })}>{busy ? 'Un momento…' : message.text}</p>
        </div>
      </details>
    </section>
  );
}

const FileField = ({ name, label, accept, required = false }: { name: string; label: string; accept: string; required?: boolean }) => (
  <div class="field"><label for={`file-${name}`}>{label}</label><input class="form-control" id={`file-${name}`} name={name} type="file" accept={accept} required={required} /></div>
);

function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button class="btn btn-outline-primary" type="button" onClick={() => void navigator.clipboard.writeText(text).then(() => setDone(true), () => prompt('Copia questo testo:', text))}>
      {done ? 'Copiata' : label}
    </button>
  );
}
