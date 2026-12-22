/** Indirizzi veri con la cronologia del browser: ogni schermata si può condividere e il tasto Indietro funziona. */
import { computed, signal } from '@preact/signals';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

const read = () => {
  const path = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : location.pathname;
  return { path: path.replace(/(?:\/index)?\.html$|\/+$/, '') || '/', query: new URLSearchParams(location.search) };
};

export const route = signal(read());
export const path = computed(() => route.value.path);

const scrollKey = () => `scorrimento:${history.state?.key ?? 'inizio'}`;
const remember = () => {
  try {
    sessionStorage.setItem(scrollKey(), String(scrollY));
  } catch { /* memoria del browser non disponibile */ }
};

export function href(to: string): string {
  return BASE + to;
}

interface NavigateOptions {
  replace?: boolean;
  /** Resta alla stessa altezza della pagina (filtri, apertura di una scheda). */
  keepScroll?: boolean;
}

export function navigate(to: string, { replace = false, keepScroll = false }: NavigateOptions = {}): void {
  remember();
  const state = replace ? { ...history.state } : { key: String(Date.now()), inside: true };
  history[replace ? 'replaceState' : 'pushState'](state, '', href(to));
  route.value = read();
  if (!keepScroll) scrollTo(0, 0);
}

/** Torna indietro se si è arrivati qui da dentro il sito, altrimenti va alla pagina indicata. */
export function goBack(fallback: string): void {
  if (history.state?.inside) history.back();
  else navigate(fallback, { replace: true, keepScroll: true });
}

/** Cambia i parametri della pagina corrente; quelli vuoti spariscono dall'indirizzo. */
export function withQuery(changes: Record<string, string | null>): string {
  const query = new URLSearchParams(route.value.query);
  for (const [key, value] of Object.entries(changes)) {
    if (value) query.set(key, value);
    else query.delete(key);
  }
  const text = query.toString();
  return route.value.path + (text ? `?${text}` : '');
}

export function startRouter(): void {
  history.scrollRestoration = 'manual';
  addEventListener('popstate', () => {
    route.value = read();
    const y = Number(sessionStorage.getItem(scrollKey()) ?? 0);
    requestAnimationFrame(() => scrollTo(0, y));
  });
  addEventListener('scroll', remember, { passive: true });
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
    if (!link || link.target || link.hasAttribute('download') || link.origin !== location.origin || link.hash) return;
    if (BASE && !link.pathname.startsWith(`${BASE}/`)) return;
    event.preventDefault();
    const { scheda } = link.dataset;
    if (scheda) return navigate(withQuery({ scheda }), { keepScroll: true });
    navigate(link.pathname.slice(BASE.length) + link.search, { keepScroll: link.hasAttribute('data-resta') });
  });
}
