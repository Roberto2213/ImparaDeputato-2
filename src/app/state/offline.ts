/** Uso senza rete e salvataggio delle foto. */
import { computed, signal } from '@preact/signals';
import type { Outcome } from './native.ts';
import { activeDeputies, loadData } from './data.ts';
import type { DeputyView } from './data.ts';
import { href } from './router.ts';

export const PHOTO_CACHE = 'foto';
/** Passa alla versione nuova, quando ce n'è una pronta. */
export const updateReady = signal<(() => void) | null>(null);
/** L'app Android installata è troppo vecchia per le versioni nuove del sito: ne serve una nuova. */
export const outdatedApp = signal(false);
/** Da dove prendere l'app nuova: Google Play per chi l'ha installata da lì (lo impongono le sue regole), altrimenti l'APK. */
export const appUrl = signal(`https://github.com/${__REPOSITORY__}/releases/latest/download/ImparaDeputato.apk`);

const noteOutcome = (outcome: Outcome): void => {
  outdatedApp.value = outcome.state === 'app-vecchia';
  updateReady.value = outcome.state === 'pronta' ? outcome.apply : null;
};
/** Che cosa sa fare l'app Android installata; nel sito resta tutto falso. */
export const nativeFeatures = signal({ reminder: false, vibration: false, widget: false });
const savedUrls = signal<ReadonlySet<string>>(new Set());
/** Una persona, una foto: possono esserci ancora gli originali salvati prima delle copie ridotte. */
export const savedPhotos = computed(() => activeDeputies.value.filter((d) => savedUrls.value.has(d.photoUrl) || savedUrls.value.has(d.photoFallback)).length);

let registration: ServiceWorkerRegistration | undefined;

export function startOffline(): void {
  void countPhotos();
  if (__APP__) void import('./native.ts').then(({ startNative }) => startNative(noteOutcome));
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  if (__APP__) {
    // Nell'app i file ci sono già: il service worker salva solo le foto.
    void navigator.serviceWorker.register('/sw.js');
    return;
  }
  const controlled = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Alla prima visita non c'è nulla da ricaricare: la pagina è già quella nuova.
    if (!controlled || reloading) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data === 'dati-nuovi') void loadData();
  });
  navigator.serviceWorker.register(href('/sw.js')).then((reg) => {
    registration = reg;
    const watch = (worker: ServiceWorker | null) => worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) updateReady.value = () => worker.postMessage('attiva');
    });
    const { waiting } = reg;
    if (waiting && navigator.serviceWorker.controller) updateReady.value = () => waiting.postMessage('attiva');
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
  }, () => { /* senza service worker il sito funziona comunque, ma solo con la rete */ });
}

export async function checkForUpdate(): Promise<string> {
  if (__APP__) {
    const { checkRelease } = await import('./native.ts');
    try {
      const outcome = await checkRelease();
      noteOutcome(outcome);
      if (outcome.state === 'non-scaricata') {
        const code = outcome.code ? ` (${outcome.code})` : '';
        return `C'è una versione nuova, ma il telefono non è riuscito a scaricarla${code}. Spegni risparmio batteria, risparmio dati ed eventuale VPN, poi riprova.`;
      }
      return { aggiornata: "L'app e i dati sono già aggiornati.", pronta: "C'è una nuova versione: la trovi nell'avviso in basso.", 'app-vecchia': "Per continuare ad aggiornarti serve la nuova versione dell'app: scaricala da qui sotto." }[outcome.state];
    } catch {
      return 'Non riesco a raggiungere il sito degli aggiornamenti: controlla la connessione.';
    }
  }
  await loadData();
  if (!registration) return 'I dati sono stati ricaricati.';
  try {
    await registration.update();
  } catch {
    // Con la rete attiva il problema è altrove: per esempio il sito ha cambiato indirizzo, e un sito installato non può seguirlo.
    return navigator.onLine
      ? "La rete c'è, ma il sito non risponde al controllo. Riprova più tardi oppure apri imparadeputati.it dal browser."
      : "Non riesco a controllare: non c'è connessione.";
  }
  return updateReady.value || registration.installing ? "C'è una nuova versione: la trovi nell'avviso in basso." : "L'app è già aggiornata.";
}

async function countPhotos(): Promise<void> {
  try {
    if (await caches.has(PHOTO_CACHE)) savedUrls.value = new Set((await (await caches.open(PHOTO_CACHE)).keys()).map((r) => r.url));
  } catch { /* cache non disponibile */ }
}

interface Download {
  state: 'fermo' | 'corso' | 'fine' | 'errore';
  done: number;
  total: number;
  failed: number;
}
export const photoDownload = signal<Download>({ state: 'fermo', done: 0, total: 0, failed: 0 });
let abort: AbortController | null = null;

export const stopPhotos = (): void => abort?.abort();

/**
 * Sei foto alla volta; riprende da dove si era fermato, perché salta quelle già salvate.
 * Il server della Camera non dice al codice se una risposta è una foto o un errore: per saperlo la si fa
 * disegnare al browser, e intanto il service worker la salva.
 */
export async function downloadPhotos(deputies: DeputyView[]): Promise<void> {
  abort = new AbortController();
  const { signal: cancelled } = abort;
  const progress = { done: 0, failed: 0, total: deputies.length };
  const show = (state: Download['state']) => (photoDownload.value = { ...progress, state });
  show('corso');
  try {
    if (!navigator.serviceWorker.controller) throw new Error('service worker non attivo');
    void navigator.storage?.persist?.();
    const cache = await caches.open(PHOTO_CACHE);
    const queue = [...deputies];
    const worker = async () => {
      for (let d = queue.shift(); d && !cancelled.aborted; d = queue.shift()) {
        if (!(await savePhoto(cache, d.photoUrl)) && !(await savePhoto(cache, d.photoFallback))) progress.failed++;
        progress.done++;
        show('corso');
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    show(cancelled.aborted ? 'fermo' : 'fine');
  } catch {
    abort.abort();
    show('errore');
  }
  await countPhotos();
}

/** Falso se l'indirizzo non dà una foto. */
async function savePhoto(cache: Cache, url: string): Promise<boolean> {
  if (await cache.match(url)) return true;
  if (!(await isPhoto(url))) {
    await forgetPhoto(url);
    return false;
  }
  if (!(await cache.match(url))) throw new Error('spazio esaurito');
  return true;
}

function isPhoto(url: string): Promise<boolean> {
  const image = new Image();
  image.referrerPolicy = 'no-referrer';
  image.src = url;
  return image.decode().then(() => true, () => false);
}

/** Una risposta sbagliata non deve restare salvata al posto della foto. */
export async function forgetPhoto(url: string): Promise<void> {
  try {
    if (await caches.has(PHOTO_CACHE)) await (await caches.open(PHOTO_CACHE)).delete(url);
  } catch { /* cache non disponibile */ }
}
