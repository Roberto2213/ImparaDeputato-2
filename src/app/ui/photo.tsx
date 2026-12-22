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

/** Copia ridotta della foto ufficiale, o l'originale se manca; una sagoma al suo posto finché carica e se non è disponibile. */
export function Photo({ deputy, alt = '', lazy = false, priority = false }: Props) {
  const [failed, setFailed] = useState<string[]>([]);
  const url = [deputy.photoUrl, deputy.photoFallback].find((u) => !failed.includes(u));
  return (
    <span class="photo">
      {!url ? (
        alt && <span class="visually-hidden">{alt} (foto non disponibile)</span>
      ) : (
        // La chiave fa ripartire l'immagine da zero: non si vede mai la foto della domanda precedente.
        <img
          key={url} src={url} alt={alt} width="96" height="128" decoding="async" referrerpolicy="no-referrer"
          {...(lazy && { loading: 'lazy' as const })} {...(priority && { fetchpriority: 'high' as const })}
          onError={() => { setFailed([...failed, url]); void forgetPhoto(url); }}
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
