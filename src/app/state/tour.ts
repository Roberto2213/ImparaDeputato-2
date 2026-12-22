/** Tutorial: si apre da solo la prima volta sulla pagina iniziale, poi solo su richiesta dalle impostazioni. */
import { signal } from '@preact/signals';

const KEY = 'tutorial';

const firstVisit = (): boolean => {
  try {
    return localStorage.getItem(KEY) === null && /\/(index\.html)?$/.test(location.pathname) && !location.search;
  } catch {
    return false; // senza memoria si riaprirebbe a ogni visita
  }
};

export const tourOpen = signal(firstVisit());

export function closeTour(): void {
  tourOpen.value = false;
  try {
    localStorage.setItem(KEY, 'visto');
  } catch { /* vedi sopra */ }
}
