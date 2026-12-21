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

/** Sei foto alla volta; riprende da dove si era fermato, perché salta quelle già salvate. */
export async function downloadPhotos(deputies: DeputyView[]): Promise<void> {
  abort = new AbortController();
  const { signal: cancelled } = abort;
  const progress = { done: 0, failed: 0, total: deputies.length };
  const show = (state: Download['state']) => (photoDownload.value = { ...progress, state });
  show('corso');
  try {
    void navigator.storage?.persist?.();
    const cache = await caches.open(PHOTO_CACHE);
    const queue = [...deputies];
    const worker = async () => {
      for (let d = queue.shift(); d && !cancelled.aborted; d = queue.shift()) {
        if (!(await cache.match(d.photoUrl))) {
          try {
            await cache.put(d.photoUrl, await fetchPhoto(d.photoUrl, cancelled));
          } catch (error) {
            if (error instanceof DOMException && error.name === 'QuotaExceededError') throw error;
            progress.failed++;
          }
        }
        progress.done++;
        show('corso');
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    show(cancelled.aborted ? 'fermo' : 'fine');
  } catch {
    show('errore');
  }
  await countPhotos();
}

/** Se il server lo consente la risposta è leggibile e occupa poco; altrimenti si salva così com'è. */
async function fetchPhoto(url: string, signal: AbortSignal): Promise<Response> {
  const options = { signal, referrerPolicy: 'no-referrer' as const };
  const response = await fetch(url, options).catch(() => fetch(url, { ...options, mode: 'no-cors' }));
  if (!response.ok && response.type !== 'opaque') throw new Error(String(response.status));
  return response;
}
