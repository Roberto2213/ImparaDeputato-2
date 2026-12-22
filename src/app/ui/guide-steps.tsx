import type { ComponentChildren } from 'preact';
import { MODES } from '../../quiz/modes.ts';
import { inviteToInstall } from '../state/install.ts';
import { nativeFeatures } from '../state/offline.ts';
import { settings } from '../state/store.ts';

export interface GuideStep {
  /** Pagina su cui avviene il passo. */
  page: string;
  /** Che cosa illuminare: tutti gli elementi visibili che corrispondono. Senza, il passo sta al centro. */
  target?: string;
  title: string;
  body: ComponentChildren;
  /** L'ultimo passo può proporre l'installazione. */
  install?: boolean;
}

/** Il giro completo, nell'ordine in cui le cose servono. */
export function guideSteps(): GuideStep[] {
  const { learnAfter } = settings.value;
  const steps: (GuideStep | false)[] = [
    { page: '/', title: 'Benvenuto in ImparaDeputato', body: (
      <>
        <p>Qui impari a riconoscere i deputati: il volto, il gruppo e il posto in Aula. Ti mostro dov'è ogni cosa, in un paio di minuti.</p>
        <p>È un progetto indipendente: non rappresenta la Camera dei deputati né altri enti pubblici.</p>
      </>
    ) },
    { page: '/', target: '.today', title: 'Allenamento di oggi', body: (
      <>
        <p>Parti sempre da qui: bastano pochi minuti al giorno.</p>
        <p>Ti presenta alcuni volti nuovi e te li chiede poco dopo. Riporta chi devi ripassare e chi hai appena sbagliato.</p>
      </>
    ) },
    { page: '/', target: '.strip:not(.install)', title: 'Sfida del giorno', body: <p>Dieci volti, uguali per tutti, una volta al giorno. Alla fine puoi condividere il risultato.</p> },
    { page: '/', target: '.modes', title: 'Otto modi di allenarti', body: (
      <dl class="guide-modes">{MODES.map((m) => <div key={m.id}><dt>{m.name} <span>{m.level}</span></dt><dd>{m.description}</dd></div>)}</dl>
    ) },
    { page: '/', target: '.who', title: 'Chi allenare', body: (
      <>
        <p>Restringi per gruppo, commissione, regione o per chi non hai ancora imparato. Scegli anche quante domande e quanto tempo hai.</p>
        <p>Con “Selezione personale” indichi tu i deputati, uno per uno.</p>
      </>
    ) },
    { page: '/', target: '.start', title: 'Inizia', body: <p>Fa partire l'allenamento con la modalità e i filtri che hai scelto. Se esci a metà, lo ritrovi in cima a questa pagina.</p> },
    { page: '/deputati', target: '.filters', title: 'Cerca un deputato', body: <p>Scrivi un nome, un gruppo, una commissione o il numero di un seggio. Bastano le prime lettere, anche senza accenti. Puoi includere chi ha cessato il mandato.</p> },
    { page: '/deputati', target: '.people > li:first-child', title: 'La scheda', body: <p>Tocca un deputato per aprirla: incarichi, commissioni, posto in Aula e vicini di seggio. C'è uno spazio per un tuo appunto, che ricompare quando rispondi.</p> },
    { page: '/deputati', target: '.title-row a', title: 'Gruppi e commissioni', body: <p>Qui vedi chi compone ogni gruppo e ogni commissione, con i presidenti in evidenza, e puoi allenarti solo su quelli.</p> },
    { page: '/emiciclo', target: '.hemicycle-map .board', title: "L'emiciclo", body: <p>Ogni punto è un seggio, con il colore del gruppo. Toccalo per sapere chi ci siede. Ingrandisci con due dita, la rotellina o i pulsanti.</p> },
    { page: '/emiciclo', target: '.hemicycle-legend .legend', title: 'Accendi i gruppi', body: <p>Tocca uno o più gruppi per vedere dove siedono. “Seggi liberi” mostra i posti vuoti.</p> },
    { page: '/progressi', target: '.knowledge', title: 'I tuoi progressi', body: (
      <>
        <p>Il seggio di un deputato si accende quando rispondi bene {learnAfter === 1 ? 'una volta' : `${learnAfter} volte di fila`}. Volti, gruppi e posti si contano a parte.</p>
        <p>Dopo il primo allenamento qui trovi anche ripassi, errori frequenti, volti che confondi e record.</p>
      </>
    ) },
    { page: '/progressi', target: '.backup', title: 'Copia dei progressi', body: <p>I progressi restano solo su questo dispositivo. Salvane una copia per non perderli o per portarli su un altro.</p> },
    { page: '/novita', target: '.news-columns > :first-child', title: 'Novità', body: <p>Chi entra, chi esce, chi cambia gruppo o posto. Nella stessa pagina trovi i controlli fatti sui dati e le fonti.</p> },
    { page: '/impostazioni', target: '.settings > .panel:first-of-type', title: 'Impostazioni', body: <p>Tema chiaro o scuro, suoni, passaggio automatico alla domanda dopo, quanti volti nuovi al giorno e quando un deputato conta come imparato.</p> },
    __APP__ && nativeFeatures.value.reminder && { page: '/impostazioni', target: '.reminders', title: 'Promemoria', body: <p>Una notifica all'ora che scegli, solo nei giorni in cui hai qualcuno da ripassare.</p> },
    __APP__ && nativeFeatures.value.widget && { page: '/impostazioni', target: '.widgets', title: 'Widget e scorciatoie', body: <p>Allenati dalla schermata principale del telefono. Tenendo premuta l'icona dell'app trovi le scorciatoie.</p> },
    { page: '/impostazioni', target: '.offline', title: 'Senza connessione', body: <p>{__APP__ ? "L'app" : 'Il sito'} funziona anche senza rete. Con un tocco scarichi tutte le foto prima di partire.</p> },
    { page: '/impostazioni', target: '.tools', title: 'Sempre a portata di mano', body: <p>Da qui togli o rimetti i suoni e torni alle impostazioni. Lì trovi anche il pulsante per rivedere questa guida.</p> },
    inviteToInstall.value && { page: '/', target: '.install', title: "Installala come un'app", install: true, body: <p>Si apre con la sua icona, a tutto schermo e anche senza rete. È gratis e non passa da nessuno store. Se preferisci, puoi farlo più avanti dalle impostazioni.</p> },
    { page: '/', target: '.today', title: 'Ora tocca a te', body: <p>Comincia dall'allenamento di oggi e torna domani: sono i ripassi a fissare i volti nella memoria.</p> },
  ];
  return steps.filter((step) => step !== false);
}
