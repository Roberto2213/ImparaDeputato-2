/** Guida al primo utilizzo: attraversa le pagine vere e illumina una funzione alla volta. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { dataset, seatMap } from '../state/data.ts';
import { installApp } from '../state/install.ts';
import { navigate, path, route } from '../state/router.ts';
import { closeTour, tourOpen } from '../state/tour.ts';
import { guideSteps } from './guide-steps.tsx';
import { Icon } from './icon.tsx';

const GAP = 12;
/** Margine tra il bordo illuminato e l'elemento. */
const PAD = 6;
/** Per quanto tempo si insegue l'elemento dopo un cambio di passo: la pagina può ancora caricarsi o animarsi. */
const SETTLE_MS = 700;

/** Rettangolo che contiene tutti gli elementi visibili indicati. */
function areaOf(selector: string | undefined): DOMRect | null {
  if (!selector) return null;
  const boxes = [...document.querySelectorAll(selector)].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map((r) => r.left));
  const top = Math.min(...boxes.map((r) => r.top));
  return new DOMRect(left, top, Math.max(...boxes.map((r) => r.right)) - left, Math.max(...boxes.map((r) => r.bottom)) - top);
}

/** Porta l'elemento in vista e mette il riquadro dove non lo copre: di lato, sotto, sopra. */
function place(target: string | undefined, light: HTMLElement, bubble: HTMLElement): void {
  const width = document.documentElement.clientWidth;
  // Nell'app il riquadro non deve finire sotto le barre di sistema: il loro spazio è nei margini interni della finestra.
  const { paddingTop, paddingBottom } = getComputedStyle(bubble.parentElement!);
  const start = parseFloat(paddingTop);
  const height = innerHeight - parseFloat(paddingBottom);
  const { width: w, height: h } = bubble.getBoundingClientRect();
  const put = (x: number, y: number) => {
    bubble.style.left = `${Math.max(GAP, Math.min(x, width - w - GAP))}px`;
    bubble.style.top = `${Math.max(start + GAP, Math.min(y, height - h - GAP))}px`;
  };
  let area = areaOf(target);
  light.toggleAttribute('data-vuoto', !area);
  if (!area) return put((width - w) / 2, (height - h) / 2);

  const beside = width - area.right >= w + GAP * 3 || area.left >= w + GAP * 3;
  // Di lato c'è posto per entrambi: basta centrare. Altrimenti l'elemento va in alto e il riquadro sotto.
  const wanted = beside ? Math.max(start + GAP * 2, (height - area.height) / 2) : Math.max(start + GAP * 2, Math.min(height * .12, (height - area.height - h - GAP * 3) / 2));
  scrollBy({ top: area.top - wanted, behavior: 'instant' });
  area = areaOf(target)!;

  const top = Math.max(area.top - PAD, 0);
  let bottom = Math.min(area.bottom + PAD, height);
  if (beside) put(width - area.right >= w + GAP * 3 ? area.right + PAD + GAP : area.left - PAD - GAP - w, (top + bottom - h) / 2);
  else if (height - bottom >= h + GAP * 2 || top < start + h + GAP * 2) {
    // Se l'elemento è troppo alto se ne illumina la parte che resta scoperta.
    bottom = Math.min(bottom, height - h - GAP * 2);
    put((area.left + area.right - w) / 2, bottom + GAP);
  } else {
    put((area.left + area.right - w) / 2, top - GAP - h);
  }
  const left = Math.max(area.left - PAD, 0);
  Object.assign(light.style, {
    left: `${left}px`, top: `${top}px`, width: `${Math.min(area.right + PAD, width) - left}px`, height: `${Math.max(bottom - top, 0)}px`,
  });
}

export function Guide() {
  return tourOpen.value && dataset.value && seatMap.value ? <Spotlight /> : null;
}

function Spotlight() {
  const steps = guideSteps();
  const [index, setIndex] = useState(0);
  const [start] = useState(() => path.value + (route.value.query.size ? `?${route.value.query}` : ''));
  const step = steps[Math.min(index, steps.length - 1)]!;
  const last = index >= steps.length - 1;
  const dialog = useRef<HTMLDialogElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  /** Chi salta torna dov'era; chi arriva in fondo resta sulla pagina iniziale, pronto a cominciare. */
  const skip = () => {
    closeTour();
    if (path.value !== start.split('?')[0]) navigate(start, { replace: true });
  };

  // Finestra modale: la pagina sotto resta visibile ma non si può toccare, e il focus non esce dal riquadro.
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // Con il tasto Indietro del browser la guida si chiude sulla pagina a cui si torna.
    addEventListener('popstate', closeTour);
    return () => {
      removeEventListener('popstate', closeTour);
      element.close();
    };
  }, []);

  useLayoutEffect(() => {
    if (path.value !== step.page) navigate(step.page, { replace: true });
    const update = () => place(step.target, light.current!, bubble.current!);
    const until = performance.now() + SETTLE_MS;
    let frame = 0;
    const follow = () => {
      update();
      if (performance.now() < until) frame = requestAnimationFrame(follow);
    };
    follow();
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    observer.observe(bubble.current!);
    addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      removeEventListener('resize', update);
    };
  }, [index]);
  // A ogni passo il lettore di schermo riparte dal titolo.
  useEffect(() => {
    bubble.current!.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [index]);

  const go = (by: number) => setIndex(Math.max(0, Math.min(index + by, steps.length - 1)));
  return (
    <dialog
      ref={dialog} class="guide" aria-labelledby="guida-titolo"
      onCancel={(e) => { e.preventDefault(); skip(); }}
      onClose={() => { if (dialog.current?.isConnected) closeTour(); }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); }}
    >
      <div class="guide-light" ref={light} aria-hidden="true" />
      <div class="tour" ref={bubble}>
        <div class="guide-top">
          <p>Passo {index + 1} di {steps.length}</p>
          <button type="button" class="btn-icona" aria-label="Chiudi la guida" onClick={skip}><Icon name="chiudi" /></button>
          <progress value={index + 1} max={steps.length} aria-hidden="true" />
        </div>
        <div class="tour-step" key={index}>
          <h2 id="guida-titolo" ref={heading} tabIndex={-1}>{step.title}</h2>
          {step.body}
          {step.install && <button type="button" class="btn btn-primary" onClick={() => { closeTour(); void installApp(); }}>Installa ora</button>}
        </div>
        <div class="tour-actions">
          {index > 0
            ? <button type="button" class="btn btn-outline-primary" onClick={() => go(-1)}>Indietro</button>
            : <button type="button" class="btn btn-outline-primary" onClick={skip}>Salta</button>}
          <button type="button" class={`btn ${step.install ? 'btn-outline-primary' : 'btn-primary'}`} onClick={() => (last ? closeTour() : go(1))}>{last ? 'Ho capito' : step.install ? 'Non ora' : index ? 'Avanti' : 'Fammi vedere'}</button>
        </div>
      </div>
    </dialog>
  );
}
