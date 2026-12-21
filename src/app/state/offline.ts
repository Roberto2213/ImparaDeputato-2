/** App installabile, uso senza rete e salvataggio delle foto. */
import { signal } from '@preact/signals';
import { loadData } from './data.ts';
import type { DeputyView } from './data.ts';
import { href } from './router.ts';

export const PHOTO_CACHE = 'foto';
export const updateReady = signal<ServiceWorker | null>(null);
export const installPrompt = signal<InstallPromptEvent | null>(null);
export const savedPhotos = signal(0);

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

let registration: ServiceWorkerRegistration | undefined;

export function startOffline(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt.value = e as InstallPromptEvent;
  });
  void countPhotos();
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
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
      if (worker.state === 'installed' && navigator.serviceWorker.controller) updateReady.value = worker;
    });
    if (reg.waiting && navigator.serviceWorker.controller) updateReady.value = reg.waiting;
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
  }, () => { /* senza service worker il sito funziona comunque, ma solo con la rete */ });
}

export const applyUpdate = (): void => updateReady.value?.postMessage('attiva');

export async function checkForUpdate(): Promise<string> {
  await loadData();
  if (!registration) return 'I dati sono stati ricaricati.';
  try {
    await registration.update();
  } catch {
    return 'Non riesco a controllare: sembra che non ci sia connessione.';
  }
  return updateReady.value || registration.installing ? "C'è una nuova versione: la trovi nell'avviso in basso." : "L'app è già aggiornata.";
}

export async function installApp(): Promise<void> {
  await installPrompt.value?.prompt();
  installPrompt.value = null;
}

async function countPhotos(): Promise<void> {
  try {
    if (await caches.has(PHOTO_CACHE)) savedPhotos.value = (await (await caches.open(PHOTO_CACHE)).keys()).length;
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
        if (!(await cache.match(d.photoUrl))) {
          if (!(await isPhoto(d.photoUrl))) {
            await forgetPhoto(d.photoUrl);
            progress.failed++;
          } else if (!(await cache.match(d.photoUrl))) throw new Error('spazio esaurito');
        }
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
