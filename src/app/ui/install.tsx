import type { ComponentChildren } from 'preact';
import { inviteToInstall, installApp, installWay, instructionsOpen, postponeInstall } from '../state/install.ts';
import type { InstallWay } from '../state/install-way.ts';
import { href } from '../state/router.ts';
import { progress } from '../state/store.ts';
import { Dialog } from './dialog.tsx';
import { Icon } from './icon.tsx';

/** Invito nella pagina iniziale: resta finché non si installa o si rimanda. */
export function InstallInvite() {
  if (!inviteToInstall.value) return null;
  return (
    <section class="strip install" aria-label="Installa l'app">
      <img src={href('/icons/icona.svg')} alt="" width="40" height="40" />
      <p><strong>Installa ImparaDeputato</strong> A tutto schermo, anche senza rete</p>
      <div class="actions">
        <button type="button" class="btn btn-primary" onClick={() => void installApp()}>Installa</button>
        <button type="button" class="btn-icona" aria-label="Non ora" onClick={postponeInstall}><Icon name="chiudi" /></button>
      </div>
    </section>
  );
}

const STEPS: Record<Exclude<InstallWay, 'finestra'>, ComponentChildren[]> = {
  iphone: [
    <>Tocca <strong>Condividi</strong>, il quadrato con la freccia in su. Se non lo vedi, tocca prima i tre puntini.</>,
    <>Scorri l'elenco e scegli <strong>Aggiungi alla schermata Home</strong>.</>,
    <>Conferma con <strong>Aggiungi</strong>.</>,
  ],
  mac: [<>Nella barra dei menu di Safari apri <strong>File</strong>.</>, <>Scegli <strong>Aggiungi al Dock</strong> e conferma.</>],
  'firefox-android': [<>Apri il menu di Firefox, i tre puntini.</>, <>Scegli <strong>Installa</strong> oppure <strong>Aggiungi a schermata Home</strong>.</>, <>Conferma.</>],
  chromium: [
    <>Apri il menu del browser, i tre puntini.</>,
    <>Cerca <strong>Installa</strong> o <strong>Aggiungi a schermata Home</strong>. Nei computer può essere sotto “Trasmetti, salva e condividi” o “App”.</>,
    <>Se trovi “Apri in ImparaDeputato”, l'app è già installata.</>,
  ],
  nessuno: [<>Questo browser non installa i siti come app.</>, <>Apri questa pagina con Chrome o Edge, oppure con Safari su iPhone, iPad e Mac, e torna qui.</>],
};

export function InstallInstructions() {
  if (!instructionsOpen.value || installWay.value === 'finestra') return null;
  const way = installWay.value;
  const close = () => (instructionsOpen.value = false);
  return (
    <Dialog labelledBy="installa-titolo" onClose={close}>
      <div class="install-steps">
        <h2 id="installa-titolo">Installa ImparaDeputato</h2>
        <ol>{STEPS[way].map((step, i) => <li key={i}>{step}</li>)}</ol>
        {(way === 'iphone' || way === 'mac') && Object.keys(progress.value.cards).length > 0 && (
          <p class="alert alert-warning">L'app installata parte da zero. Per portarci i tuoi progressi, prima salvane una copia dalla pagina <a href={href('/progressi')} onClick={close}>Progressi</a>, poi ripristinala nell'app.</p>
        )}
        <button type="button" class="btn btn-primary" onClick={close}>Ho capito</button>
      </div>
    </Dialog>
  );
}
