/**
 * L'Aula come un tabellone di luci: ogni seggio è un punto, acceso o spento.
 * È l'unica mappa del sito: cambia solo che cosa accende e che cosa succede quando si tocca un posto.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Seat, SeatMap } from '../../core/types.ts';
import { Icon } from './icon.tsx';

export interface SeatLook {
  /** Colore CSS; senza colore il seggio è spento. */
  color?: string;
  /** Solo il contorno: posto occupato ma non acceso. */
  hollow?: boolean;
  dim?: boolean;
  mark?: 'giusto' | 'sbagliato' | 'scelto';
  label: string;
}

interface Props {
  map: SeatMap;
  look: (seat: number) => SeatLook;
  label: string;
  onPick?: (seat: number) => void;
  zoomable?: boolean;
  /** Porta questo seggio al centro quando cambia. */
  focus?: number | null;
  numbers?: boolean;
}

type Box = [x: number, y: number, width: number, height: number];
const MAX_ZOOM = 8;
const NUMBERS_FROM = 2.4;

export function Board({ map, look, label, onPick, zoomable = false, focus = null, numbers = true }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState<Box>(map.box);
  const [current, setCurrent] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const zoom = map.box[2] / box[2];
  const byNumber = useMemo(() => new Map(map.seats.map((s) => [s[0], s])), [map]);

  const clampBox = ([x, y, w]: [number, number, number]): Box => {
    const [bx, by, bw, bh] = map.box;
    const width = Math.min(bw, Math.max(bw / MAX_ZOOM, w));
    const height = (width * bh) / bw;
    return [Math.min(bx + bw - width, Math.max(bx, x)), Math.min(by + bh - height, Math.max(by, y)), width, height];
  };
  const zoomAt = (factor: number, cx = box[0] + box[2] / 2, cy = box[1] + box[3] / 2) =>
    setBox(([x, y, w]) => {
      const width = Math.min(map.box[2], Math.max(map.box[2] / MAX_ZOOM, w / factor));
      const k = width / w;
      return clampBox([cx - (cx - x) * k, cy - (cy - y) * k, width]);
    });

  useEffect(() => {
    const seat = focus === null ? undefined : byNumber.get(focus);
    if (!seat || !zoomable) return;
    const width = map.box[2] / 3;
    setBox(clampBox([seat[1] - width / 2, seat[2] - (width * map.box[3]) / map.box[2] / 2, width]));
  }, [focus]);

  /** Punto dello schermo → coordinate della mappa. */
  const locate = (event: { clientX: number; clientY: number }): [number, number] => {
    const matrix = svg.current!.getScreenCTM()!.inverse();
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return [point.x, point.y];
  };
  const seatAt = (event: { clientX: number; clientY: number }): number | null => {
    const [x, y] = locate(event);
    let best: Seat | null = null;
    let distance = map.radius * 1.9;
    for (const seat of map.seats) {
      const d = Math.hypot(seat[1] - x, seat[2] - y);
      if (d < distance) [best, distance] = [seat, d];
    }
    return best?.[0] ?? null;
  };

  // Trascinamento con un dito o con il mouse, ingrandimento con due dita.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const travelled = useRef(0);
  const onPointerDown = (e: PointerEvent) => {
    if (!pointers.current.size) travelled.current = 0;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e: PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before) {
      if (onPick && e.pointerType === 'mouse') setHover(seatAt(e));
      return;
    }
    const others = [...pointers.current].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const scale = box[2] / svg.current!.clientWidth;
    travelled.current += Math.hypot(e.clientX - before.x, e.clientY - before.y);
    if (zoomable && others[0]) {
      const was = Math.hypot(before.x - others[0].x, before.y - others[0].y);
      const is = Math.hypot(e.clientX - others[0].x, e.clientY - others[0].y);
      const [cx, cy] = locate({ clientX: (e.clientX + others[0].x) / 2, clientY: (e.clientY + others[0].y) / 2 });
      if (was > 0) zoomAt(is / was, cx, cy);
    } else if (zoomable && zoom > 1 && travelled.current > 6) {
      svg.current!.setPointerCapture(e.pointerId);
      setBox(([x, y, w]) => clampBox([x - (e.clientX - before.x) * scale, y - (e.clientY - before.y) * scale, w]));
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerEnd = (e: PointerEvent) => pointers.current.delete(e.pointerId);

  useEffect(() => {
    const element = svg.current;
    if (!element || !zoomable) return;
    const onWheel = (e: WheelEvent) => {
      // Alla vista intera la rotellina verso il basso scorre la pagina, come altrove.
      if (box[2] >= map.box[2] && e.deltaY > 0) return;
      e.preventDefault();
      const [cx, cy] = locate(e);
      zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 180), cx, cy);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  });

  const onKeyDown = (e: KeyboardEvent) => {
    const steps: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const step = steps[e.key];
    const from = byNumber.get(active);
    if (step && from) {
      e.preventDefault();
      // Il più vicino nella direzione della freccia, penalizzando chi è di lato.
      let best: Seat | null = null;
      let cost = Infinity;
      for (const seat of map.seats) {
        const dx = seat[1] - from[1];
        const dy = seat[2] - from[2];
        const ahead = dx * step[0] + dy * step[1];
        const aside = Math.abs(dx * step[1]) + Math.abs(dy * step[0]);
        if (ahead > 1 && ahead + aside * 2.5 < cost) [best, cost] = [seat, ahead + aside * 2.5];
      }
      if (best) {
        setCurrent(best[0]);
        document.getElementById(`${id}-${best[0]}`)?.focus();
      }
    } else if ((e.key === 'Enter' || e.key === ' ') && onPick) {
      e.preventDefault();
      onPick(active);
    } else if (zoomable && (e.key === '+' || e.key === '-')) zoomAt(e.key === '+' ? 1.5 : 1 / 1.5, from?.[1], from?.[2]);
  };

  const id = useMemo(() => `posto-${Math.random().toString(36).slice(2, 7)}`, []);
  const active = current ?? map.seats[0]![0];
  const tip = hover ?? null;
  const tipSeat = tip === null ? undefined : byNumber.get(tip);

  // Trascinando o ingrandendo cambia solo l'inquadratura: i 660 seggi restano quelli già disegnati.
  const seats = useMemo(() => map.seats.map(([number, x, y]) => {
    const { color, hollow, dim, mark, label: name } = look(number);
    return (
      <circle
        key={number} cx={x} cy={y} r={mark ? map.radius * (zoomable ? 1.35 : 2) : map.radius} data-mark={mark} data-dim={dim && color ? '' : undefined}
        data-hollow={hollow ? '' : undefined} data-off={color ? undefined : ''}
        {...(color && { style: { '--c': color } })}
        {...(onPick && { id: `${id}-${number}`, role: 'button', tabIndex: number === active ? 0 : -1, 'aria-label': name, onFocus: () => setCurrent(number) })}
      />
    );
  }), [map, look, active, zoomable, !!onPick]);

  return (
    <div class="board" data-interactive={onPick ? '' : undefined}>
      <svg
        ref={svg} viewBox={box.join(' ')} role={onPick ? 'group' : 'img'} aria-label={label}
        style={{ touchAction: zoomable && zoom > 1 ? 'none' : zoomable ? 'pan-y' : 'auto' }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
        onPointerLeave={(e) => { onPointerEnd(e); setHover(null); }}
        {...(onPick && {
          onKeyDown,
          onClick: (e: MouseEvent) => {
            if (travelled.current > 6) return;
            const seat = seatAt(e);
            if (seat === null) return;
            setCurrent(seat);
            onPick(seat);
          },
        })}
      >
        {seats}
        {tipSeat && <circle cx={tipSeat[1]} cy={tipSeat[2]} r={map.radius} data-hover="" aria-hidden="true" />}
        {numbers && zoom >= NUMBERS_FROM && map.seats
          .filter(([, x, y]) => x > box[0] && x < box[0] + box[2] && y > box[1] && y < box[1] + box[3])
          .map(([number, x, y]) => <text key={number} x={x} y={y} aria-hidden="true">{number}</text>)}
      </svg>
      {tipSeat && (
        <span
          class="board-tip" aria-hidden="true"
          style={{ left: `${((tipSeat[1] - box[0]) / box[2]) * 100}%`, top: `${((tipSeat[2] - box[1]) / box[3]) * 100}%` }}
        >
          {look(tip!).label}
        </span>
      )}
      {zoomable && (
        <div class="board-zoom">
          <button class="btn btn-outline-primary" type="button" aria-label="Ingrandisci la mappa" onClick={() => zoomAt(1.6)} disabled={zoom >= MAX_ZOOM}><Icon name="piu" /></button>
          <button class="btn btn-outline-primary" type="button" aria-label="Rimpicciolisci la mappa" onClick={() => zoomAt(1 / 1.6)} disabled={zoom <= 1}><Icon name="meno" /></button>
          <button class="btn btn-outline-primary" type="button" aria-label="Mostra tutta la mappa" onClick={() => setBox(map.box)} disabled={zoom <= 1}><Icon name="intero" /></button>
        </div>
      )}
    </div>
  );
}

