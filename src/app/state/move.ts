/**
 * Cambio di indirizzo del sito. I progressi stanno nel browser e sono legati all'indirizzo: chi apre quello vecchio
 * viene portato al nuovo con i propri dati, scritti dopo il # e quindi mai inviati a un server.
 */
import { OLD_SITE, SITE } from '../../core/sites.ts';

const MARK = '#passaggio=';
const KEYS = ['preferenze', 'progressi', 'selezione', 'allenamento', 'partita', 'sfida', 'tutorial'];
type Luggage = Record<string, string>;

const through = async (bytes: Uint8Array<ArrayBuffer>, change: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(change)).arrayBuffer());

export async function pack(luggage: Luggage): Promise<string> {
  const bytes = await through(new TextEncoder().encode(JSON.stringify(luggage)), new CompressionStream('deflate-raw'));
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** Solo le voci conosciute; null se il testo non è leggibile. */
export async function unpack(text: string): Promise<Luggage | null> {
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    const raw = JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw')))) as Record<string, unknown>;
    return Object.fromEntries(KEYS.flatMap((key) => (typeof raw[key] === 'string' ? [[key, raw[key]]] : [])));
  } catch {
    return null;
  }
}

/** Arrivo sul nuovo indirizzo. Vero se la pagina sta ripartendo con i dati ricevuti. */
export async function moveIn(): Promise<boolean> {
  if (!location.hash.startsWith(MARK)) return false;
  const luggage = await unpack(location.hash.slice(MARK.length));
  history.replaceState(history.state, '', location.pathname + location.search);
  try {
    // Chi ha già cominciato qui tiene i progressi che ha: un collegamento non deve poterli sostituire.
    if (!luggage || localStorage.getItem('progressi')) return false;
    for (const [key, value] of Object.entries(luggage)) localStorage.setItem(key, value);
  } catch {
    return false;
  }
  location.reload();
  return true;
}

/** Partenza dal vecchio indirizzo, solo quando quello nuovo risponde davvero con i dati. */
export async function moveOut(): Promise<void> {
  if (location.origin !== new URL(OLD_SITE).origin) return;
  try {
    const response = await fetch(`${SITE}/dati/deputati.json`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!response.ok || !Array.isArray(((await response.json()) as { deputies?: unknown }).deputies)) return;
    const luggage = Object.fromEntries(KEYS.flatMap((key) => {
      const value = localStorage.getItem(key);
      return value === null ? [] : [[key, value]];
    }));
    const page = location.pathname.slice(import.meta.env.BASE_URL.length - 1);
    location.replace(`${SITE}${page}${location.search}${MARK}${await pack(luggage)}`);
  } catch { /* il nuovo indirizzo non è ancora pronto: si resta qui */ }
}
