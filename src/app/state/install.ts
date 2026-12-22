/** Invito a installare il sito come app: quando proporlo e come si fa su questo browser. */
import { computed, signal } from '@preact/signals';
import { addDays } from '../../quiz/progress.ts';
import { manualWay } from './install-way.ts';
import type { InstallWay } from './install-way.ts';
import { today } from './store.ts';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const KEY = 'invito-installa';
/** Dopo un "Non ora" l'invito torna, senza insistere. */
export const QUIET_DAYS = 30;

const readHiddenUntil = (): string => {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};

const prompt = signal<InstallPromptEvent | null>(null);
const hiddenUntil = signal(readHiddenUntil());
const installed = signal(__APP__ || matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
const manual = manualWay({ agent: navigator.userAgent, touchPoints: navigator.maxTouchPoints, canPrompt: 'onbeforeinstallprompt' in window });

export const instructionsOpen = signal(false);
export const canInstall = computed(() => !installed.value);
export const installWay = computed<InstallWay>(() => (prompt.value ? 'finestra' : manual));
/** Si propone solo dove si può davvero: se Chrome non offre la finestra, di solito l'app c'è già. */
export const inviteToInstall = computed(() => canInstall.value && installWay.value !== 'nessuno' && installWay.value !== 'chromium' && hiddenUntil.value <= today());

export function startInstall(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt.value = e as InstallPromptEvent;
  });
  addEventListener('appinstalled', () => {
    installed.value = true;
    prompt.value = null;
  });
}

export function postponeInstall(): void {
  hiddenUntil.value = addDays(today(), QUIET_DAYS);
  try {
    localStorage.setItem(KEY, hiddenUntil.value);
  } catch { /* senza memoria l'invito torna alla prossima visita */ }
}

/** Apre la finestra del browser, oppure le istruzioni dove non esiste. */
export async function installApp(): Promise<void> {
  const event = prompt.value;
  if (!event) {
    instructionsOpen.value = true;
    return;
  }
  prompt.value = null; // vale una volta sola
  await event.prompt();
  if ((await event.userChoice).outcome === 'dismissed') postponeInstall();
}
