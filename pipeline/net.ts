/** Scaricamento con pause e nuovi tentativi: poche richieste alla volta, senza pesare sui server della Camera. */
import { inflateRawSync } from 'node:zlib';

const USER_AGENT = 'Mozilla/5.0 (compatible; dati-aperti-deputati/2.0)';
const RETRY_AFTER = [4_000, 15_000, 45_000];
const TIMEOUT = 60_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function download(url: string): Promise<Buffer> {
  let problem = '';
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'user-agent': USER_AGENT, 'accept-language': 'it' }, signal: AbortSignal.timeout(TIMEOUT) });
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      problem = `risposta ${response.status}`;
      // Il filtro della Camera respinge a caso qualche richiesta con 403: si riprova, ma senza insistere.
      if (response.status === 404 || response.status === 410) break;
    } catch (error) {
      problem = error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : String(error);
    }
    const pause = RETRY_AFTER[attempt];
    if (pause === undefined) break;
    await wait(pause);
  }
  throw new Error(`${new URL(url).host}: ${problem}`);
}

/** Una richiesta alla volta, con una pausa tra l'una e l'altra. */
export async function inSequence<T, R>(items: T[], pause: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (const [i, item] of items.entries()) {
    if (i) await wait(pause);
    results.push(await run(item));
  }
  return results;
}

/** Contenuto del primo file di un archivio zip (i dataset della Camera ne contengono uno solo). */
export function unzipFirst(zip: Buffer): string {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error('archivio zip non valido');
  const entry = zip.readUInt32LE(end + 16);
  const method = zip.readUInt16LE(entry + 10);
  const size = zip.readUInt32LE(entry + 20);
  const local = zip.readUInt32LE(entry + 42);
  const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  const body = zip.subarray(start, start + size);
  return (method === 8 ? inflateRawSync(body) : body).toString('utf8');
}
