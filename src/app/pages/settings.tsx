import { useState } from 'preact/hooks';
import { activeDeputies } from '../state/data.ts';
import { APK_URL, checkForUpdate, outdatedApp, installApp, installPrompt, photoDownload, downloadPhotos, stopPhotos, savedPhotos } from '../state/offline.ts';
import { href } from '../state/router.ts';
import { settings } from '../state/store.ts';
import type { Settings as Preferences, Theme } from '../state/store.ts';
import { Icon } from '../ui/icon.tsx';

const update = (changes: Partial<Preferences>) => (settings.value = { ...settings.value, ...changes });
const THEMES: [Theme, string][] = [['sistema', 'Come il dispositivo'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']];

export function Settings() {
  const { theme, sounds, autoNext } = settings.value;
  const [updateMessage, setUpdateMessage] = useState('');
  const download = photoDownload.value;
  const total = activeDeputies.value.length;
  return (
    <div class="settings">
      <h1>Impostazioni</h1>
      <section class="panel">
        <h2>Aspetto e gioco</h2>
        <fieldset class="switch">
          <legend>Tema</legend>
          {THEMES.map(([value, label]) => (
            <label key={value}><input type="radio" name="tema" value={value} checked={theme === value} onChange={() => update({ theme: value })} />{label}</label>
          ))}
        </fieldset>
        <label class="check"><input class="form-check-input" type="checkbox" name="suoni" checked={sounds} onChange={(e) => update({ sounds: e.currentTarget.checked })} />Suoni durante l'allenamento</label>
        <label class="check"><input class="form-check-input" type="checkbox" name="avanti" checked={autoNext} onChange={(e) => update({ autoNext: e.currentTarget.checked })} />Dopo una risposta giusta passa da solo alla domanda successiva</label>
      </section>
      <section class="panel">
        <h2>Senza connessione</h2>
        <p>{__APP__ ? "L'app funziona anche senza rete." : 'Il sito funziona anche senza rete dopo la prima visita.'} Le foto si salvano man mano che le vedi: qui puoi scaricarle tutte insieme (circa 35 MB).</p>
        {download.state === 'corso' ? (
          <>
            <label for="foto-avanzamento">{download.done} foto su {download.total}</label>
            <progress id="foto-avanzamento" value={download.done} max={download.total} />
            <button class="btn btn-outline-primary" type="button" onClick={stopPhotos}>Ferma</button>
          </>
        ) : (
          <button class="btn btn-outline-primary" type="button" onClick={() => void downloadPhotos(activeDeputies.value)} disabled={savedPhotos.value >= total}>
            {savedPhotos.value >= total ? 'Tutte le foto sono salvate' : 'Scarica tutte le foto'}
          </button>
        )}
        <p role="status">
          {download.state === 'fine' && (download.failed ? `${download.failed} foto non si sono scaricate: riprova più tardi.` : 'Foto pronte anche senza rete.')}
          {download.state === 'errore' && 'Non riesco a salvare le foto: lo spazio potrebbe essere esaurito. Ricarica la pagina e riprova.'}
        </p>
      </section>
      <section class="panel">
        <h2>App</h2>
        <div class="actions">
          {installPrompt.value && <button class="btn btn-outline-primary" type="button" onClick={() => void installApp()}>Installa l'app</button>}
          <button class="btn btn-outline-primary" type="button" onClick={async () => { setUpdateMessage('Controllo…'); setUpdateMessage(await checkForUpdate()); }}>Cerca aggiornamenti{__APP__ ? '' : " dell'app"}</button>
          {outdatedApp.value && __REPOSITORY__ && <a class="btn btn-outline-primary" href={APK_URL}>Scarica l'app per Android</a>}
        </div>
        <p role="status">{updateMessage}</p>
      </section>
      <section class="panel">
        <h2>Amministrazione</h2>
        <p><a href={href('/amministrazione')}><Icon name="lucchetto" /> Aggiorna e correggi i dati</a></p>
      </section>
    </div>
  );
}
