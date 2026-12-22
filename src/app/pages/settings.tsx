import { useState } from 'preact/hooks';
import { activeDeputies } from '../state/data.ts';
import { MAX_LEARNED } from '../../quiz/progress.ts';
import { appUrl, checkForUpdate, outdatedApp, nativeFeatures, photoDownload, downloadPhotos, stopPhotos, savedPhotos } from '../state/offline.ts';
import { canInstall, installApp } from '../state/install.ts';
import { href } from '../state/router.ts';
import { NEW_PER_DAY, settings } from '../state/store.ts';
import type { Settings as Preferences, Theme } from '../state/store.ts';
import { tourOpen } from '../state/tour.ts';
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
        <div class="field">
          <label for="soglia">Un deputato è imparato dopo</label>
          <select class="form-select" id="soglia" name="soglia" value={settings.value.learnAfter} onChange={(e) => update({ learnAfter: Number(e.currentTarget.value) })}>
            {Array.from({ length: MAX_LEARNED }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 1 ? '1 risposta esatta' : `${n} risposte esatte di fila`}</option>)}
          </select>
        </div>
        <div class="field">
          <label for="nuovi">Volti nuovi nell'allenamento di oggi</label>
          <select class="form-select" id="nuovi" name="nuovi" value={settings.value.newPerDay} onChange={(e) => update({ newPerDay: Number(e.currentTarget.value) })}>
            {NEW_PER_DAY.map((n) => <option key={n} value={n}>{n ? `${n} al giorno` : 'Nessuno, solo ripassi'}</option>)}
          </select>
        </div>
        {nativeFeatures.value.vibration && (
          <label class="check"><input class="form-check-input" type="checkbox" name="vibrazione" checked={settings.value.vibration} onChange={(e) => update({ vibration: e.currentTarget.checked })} />Vibrazione quando rispondi</label>
        )}
      </section>
      {__APP__ && nativeFeatures.value.reminder && <Reminders />}
      {__APP__ && nativeFeatures.value.widget && <Widgets />}
      <section class="panel offline">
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
          <button class="btn btn-outline-primary" type="button" onClick={() => (tourOpen.value = true)}>Rivedi la guida</button>
          {canInstall.value && <button class="btn btn-outline-primary" type="button" onClick={() => void installApp()}>Installa l'app</button>}
          <button class="btn btn-outline-primary" type="button" onClick={async () => { setUpdateMessage('Controllo…'); setUpdateMessage(await checkForUpdate()); }}>Cerca aggiornamenti{__APP__ ? '' : " dell'app"}</button>
          {outdatedApp.value && __REPOSITORY__ && <a class="btn btn-outline-primary" href={appUrl.value}>Scarica l'app per Android</a>}
        </div>
        <p role="status">{updateMessage}</p>
      </section>
      {!__APP__ && (
        <section class="panel">
          <h2>Amministrazione</h2>
          <p><a href={href('/amministrazione')}><Icon name="lucchetto" /> Aggiorna e correggi i dati</a></p>
        </section>
      )}
      <p><a href={href('/privacy')}>Informativa sulla privacy</a></p>
    </div>
  );
}

/** Solo nell'app Android. */
function Widgets() {
  const add = async (name: 'chi-e' | 'ripasso') => (await import('../state/device.ts')).addWidget(name);
  return (
    <section class="panel widgets">
      <h2>Widget</h2>
      <p>Allenati dalla schermata principale del telefono, senza aprire l'app.</p>
      <div class="actions">
        <button class="btn btn-outline-primary" type="button" onClick={() => void add('chi-e')}>Aggiungi “Chi è?”</button>
        <button class="btn btn-outline-primary" type="button" onClick={() => void add('ripasso')}>Aggiungi “Da ripassare”</button>
      </div>
    </section>
  );
}

/** Solo nell'app Android. */
function Reminders() {
  const { reminder, reminderTime } = settings.value;
  const [denied, setDenied] = useState(false);
  const toggle = async (input: HTMLInputElement) => {
    const on = input.checked && (await (await import('../state/device.ts')).askReminderPermission());
    setDenied(input.checked && !on);
    input.checked = on;
    update({ reminder: on });
  };
  return (
    <section class="panel reminders">
      <h2>Promemoria di ripasso</h2>
      <label class="check"><input class="form-check-input" type="checkbox" name="promemoria" checked={reminder} onChange={(e) => void toggle(e.currentTarget)} />Ricordami di ripassare</label>
      {reminder && (
        <div class="field">
          <label for="ora">A che ora</label>
          <input class="form-control" id="ora" name="ora" type="time" required value={reminderTime} onChange={(e) => e.currentTarget.value && update({ reminderTime: e.currentTarget.value })} />
        </div>
      )}
      <p>La notifica arriva solo nei giorni in cui hai qualcuno da ripassare.</p>
      <p role="status">{denied && 'Le notifiche sono bloccate: consentile nelle impostazioni di Android per questa app.'}</p>
    </section>
  );
}
