import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { MODES } from '../../quiz/modes.ts';
import { settings } from '../state/store.ts';
import { closeTour, tourOpen } from '../state/tour.ts';
import { Dialog } from './dialog.tsx';

const steps = (): [title: string, body: ComponentChildren][] => [
  ['Benvenuto in ImparaDeputato', (
    <>
      <p>Qui impari a riconoscere i deputati: il volto, il gruppo e il posto in Aula. Il giro dura meno di un minuto.</p>
      <p>È un progetto indipendente: non rappresenta la Camera dei deputati né altri enti pubblici.</p>
    </>
  )],
  ['Allenamento di oggi', (
    <>
      <p>È il modo più rapido per imparare: tocca “Comincia” in cima alla pagina, bastano pochi minuti al giorno.</p>
      <p>Ti presenta alcuni volti nuovi e te li chiede poco dopo. Riporta chi devi ripassare e chi hai appena sbagliato. Quando conosci bene un volto, ti chiede di scriverne il cognome.</p>
    </>
  )],
  ['Otto modi di allenarti', (
    <dl class="tour-modes">
      {MODES.map((m) => <div key={m.id}><dt>{m.name} <span>{m.level}</span></dt><dd>{m.description}</dd></div>)}
    </dl>
  )],
  ['Scegli chi allenare', (
    <>
      <p>Sotto le modalità scegli gruppo, commissione, regione, chi non hai ancora imparato, quante domande fare e in quanto tempo.</p>
      <p>Con “Selezione personale” ti alleni solo sui deputati che scegli tu. Poi tocca “Inizia”.</p>
      <p>C'è anche la sfida del giorno: dieci volti, uguali per tutti.</p>
    </>
  )],
  ['Ripasso e progressi', (
    <>
      <p>Chi sbagli torna presto, chi sai torna dopo qualche giorno.</p>
      <p>Il suo seggio si accende quando rispondi bene {settings.value.learnAfter === 1 ? 'una volta' : `${settings.value.learnAfter} volte di fila`}: il numero si cambia nelle impostazioni. In “Progressi” vedi a che punto sei.</p>
    </>
  )],
  ['Deputati ed Emiciclo', (
    <>
      <p>In “Deputati” cerchi per nome, gruppo, commissione o seggio: la scheda mostra dove siede e ha uno spazio per i tuoi appunti.</p>
      <p>In “Emiciclo” esplori l'Aula toccando i posti.</p>
      {__APP__ && <p>Nelle impostazioni trovi il promemoria di ripasso e i widget. Tenendo premuta l'icona dell'app trovi le scorciatoie.</p>}
    </>
  )],
];

export function Tour() {
  return tourOpen.value ? <Dialog labelledBy="tutorial-titolo" onClose={closeTour}><Steps /></Dialog> : null;
}

function Steps() {
  const [index, setIndex] = useState(0);
  const all = steps();
  const [title, body] = all[index]!;
  const last = index === all.length - 1;
  const heading = useRef<HTMLHeadingElement>(null);
  // A ogni passo il lettore di schermo riparte dal titolo.
  useEffect(() => heading.current?.focus(), [index]);
  return (
    <div class="tour">
      <p class="tour-count">Passo {index + 1} di {all.length}</p>
      <div class="tour-step" key={index}>
        <h2 id="tutorial-titolo" ref={heading} tabIndex={-1}>{title}</h2>
        {body}
      </div>
      <div class="tour-actions">
        {index > 0
          ? <button type="button" class="btn btn-outline-primary" onClick={() => setIndex(index - 1)}>Indietro</button>
          : <button type="button" class="btn btn-outline-primary" onClick={closeTour}>Salta</button>}
        <button type="button" class="btn btn-primary" onClick={() => (last ? closeTour() : setIndex(index + 1))}>{last ? 'Ho capito' : 'Avanti'}</button>
      </div>
    </div>
  );
}
