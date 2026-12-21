import { useState } from 'preact/hooks';
import type { DeputyView } from '../state/data.ts';
import { forgetPhoto } from '../state/offline.ts';

interface Props {
  deputy: DeputyView;
  /** Testo alternativo; vuoto se il nome è già scritto accanto. */
  alt?: string;
  lazy?: boolean;
  priority?: boolean;
}

/** Foto ufficiale, con una sagoma al suo posto finché carica e se non è disponibile. */
export function Photo({ deputy, alt = '', lazy = false, priority = false }: Props) {
  const [failed, setFailed] = useState('');
  const missing = failed === deputy.photoUrl;
  return (
    <span class="photo">
      <svg viewBox="0 0 96 128" aria-hidden="true"><circle cx="48" cy="50" r="21" /><path d="M10 128c0-27 17-42 38-42s38 15 38 42Z" /></svg>
      {missing ? (
        alt && <span class="visually-hidden">{alt} (foto non disponibile)</span>
      ) : (
        // La chiave fa ripartire l'immagine da zero: non si vede mai la foto della domanda precedente.
        <img
          key={deputy.photoUrl} src={deputy.photoUrl} alt={alt} width="96" height="128" decoding="async" referrerpolicy="no-referrer"
          {...(lazy && { loading: 'lazy' as const })} {...(priority && { fetchpriority: 'high' as const })}
          onError={() => { setFailed(deputy.photoUrl); void forgetPhoto(deputy.photoUrl); }}
        />
      )}
    </span>
  );
}

/** Scarica in anticipo le foto che serviranno tra poco. */
export function preloadPhotos(deputies: DeputyView[]): void {
  for (const d of deputies) {
    const image = new Image();
    image.referrerPolicy = 'no-referrer';
    image.src = d.photoUrl;
  }
}
