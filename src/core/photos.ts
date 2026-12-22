import { LEGISLATURE } from './types.ts';

/** Foto originale sul sito della Camera. */
export const officialPhoto = (id: string): string =>
  `https://documenti.camera.it/_dati/leg${LEGISLATURE}/schededeputatinuovosito/fotoDefinitivo/big/d${id}.jpg`;

/** Copia ridotta pubblicata con il sito. La legislatura è nel percorso: chi è rieletto ha una foto nuova. */
export const photoFile = (id: string): string => `foto/${LEGISLATURE}/${id}.webp`;
