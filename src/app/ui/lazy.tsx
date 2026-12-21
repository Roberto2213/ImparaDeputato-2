import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';

/** Componente scaricato solo quando serve (l'area di amministrazione non pesa su chi studia). */
export function lazy<P extends object>(load: () => Promise<{ default: ComponentType<P> }>): ComponentType<P> {
  let Loaded: ComponentType<P> | undefined;
  return function Lazy(props: P) {
    const [state, setState] = useState<'attesa' | 'pronto' | 'errore'>(Loaded ? 'pronto' : 'attesa');
    useEffect(() => {
      if (Loaded) return;
      load().then((module) => { Loaded = module.default; setState('pronto'); }, () => setState('errore'));
    }, []);
    if (Loaded) return <Loaded {...props} />;
    return <p role="status">{state === 'errore' ? 'Questa parte non si è caricata. Controlla la connessione e ricarica la pagina.' : 'Un momento…'}</p>;
  };
}
