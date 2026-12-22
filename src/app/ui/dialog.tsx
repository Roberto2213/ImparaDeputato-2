import { useLayoutEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Icon } from './icon.tsx';

interface Props {
  labelledBy: string;
  onClose: () => void;
  children: ComponentChildren;
}

/** Finestra modale nativa: il browser trattiene il focus, gestisce Esc e restituisce il focus alla chiusura. */
export function Dialog({ labelledBy, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  // Prima del disegno: così Esc funziona dal primo istante.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    dialog.focus();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement || opener instanceof SVGElement) opener.focus({ preventScroll: true });
    };
  }, []);
  /** Safari non conosce ancora `closedby`: lì si riconosce a mano il clic fuori dalla finestra. */
  const onClick = (event: MouseEvent) => {
    if ('closedBy' in HTMLDialogElement.prototype || event.target !== ref.current) return;
    const box = ref.current!.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) onClose();
  };
  return (
    <dialog
      ref={ref} aria-labelledby={labelledBy} tabIndex={-1} onClick={onClick} {...{ closedby: 'any' }}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClose={() => { if (ref.current?.isConnected) onClose(); }}
    >
      <button type="button" class="btn-icona dialog-close" aria-label="Chiudi" onClick={onClose}><Icon name="chiudi" /></button>
      {children}
    </dialog>
  );
}
