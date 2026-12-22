/**
 * Copie leggere delle foto ufficiali: `npm run foto`.
 * La licenza della Camera (CC BY-NC-ND 4.0) le vuole integre: si cambia solo il formato, senza ritagli né ritocchi.
 * Prepara solo quelle che mancano; con --tutte le riscarica, con --mancanti dice soltanto se ce ne sono (codice 3).
 * Con --originali CARTELLA usa file già scaricati, uno per deputato (id.jpg).
 * Una foto che non si riesce a prendere non ferma le altre: il sito usa quella della Camera finché manca la copia.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { FILES } from '../src/core/files.ts';
import { officialPhoto, photoFile } from '../src/core/photos.ts';
import { LEGISLATURE } from '../src/core/types.ts';
import type { Dataset } from '../src/core/types.ts';
import { download, inSequence } from './net.ts';

/** Gli originali sono larghi 250 punti: si riduce il peso, non la misura. Il limite vale se un giorno fossero più grandi. */
const WIDTH = 480;
const QUALITY = 84;
const PAUSE = 700;

const { values: options } = parseArgs({
  options: { tutte: { type: 'boolean' }, mancanti: { type: 'boolean' }, originali: { type: 'string' } },
});

const target = (id: string) => `public/${photoFile(id)}`;
const { deputies } = JSON.parse(readFileSync(FILES.data, 'utf8')) as Dataset;
const wanted = deputies.map((d) => d.id).filter((id) => options.tutte || !existsSync(target(id)));

if (options.mancanti) {
  console.log(`${wanted.length} foto da preparare`);
  process.exitCode = wanted.length ? 3 : 0;
} else if (wanted.length) {
  // Serve solo qui: l'aggiornamento dei dati deve funzionare senza installare nulla.
  const { default: sharp } = await import('sharp');
  mkdirSync(`public/foto/${LEGISLATURE}`, { recursive: true });
  let failed = 0;
  let bytes = 0;
  await inSequence(wanted, options.originali ? 0 : PAUSE, async (id) => {
    try {
      const original = options.originali ? readFileSync(`${options.originali}/${id}.jpg`) : await download(officialPhoto(id));
      // Se il server risponde con una pagina di errore, qui si ferma: non è un'immagine.
      const small = await sharp(original).rotate().resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: QUALITY, effort: 6, smartSubsample: true }).toBuffer();
      writeFileSync(`${target(id)}.tmp`, small);
      renameSync(`${target(id)}.tmp`, target(id));
      bytes += small.length;
    } catch (error) {
      failed++;
      console.error(`✗ ${id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
  console.log(`${wanted.length - failed} foto pronte (${(bytes / 1e6).toFixed(1)} MB), ${failed} non riuscite`);
}
