/** Cornice comune: intestazione, navigazione, avvisi, piè di pagina. */
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { dataset, loadError } from '../state/data.ts';
import { appUrl, outdatedApp, updateReady } from '../state/offline.ts';
import { href, navigate, path } from '../state/router.ts';
import { settings } from '../state/store.ts';
import { adminUser } from '../state/session.ts';
import { inTraining } from '../pages/training.tsx';
import { Freshness } from '../pages/home.tsx';
import { DeputyCard } from './deputy-card.tsx';
import { Icon } from './icon.tsx';
import { Guide } from './guide.tsx';
import { InstallInstructions } from './install.tsx';
import type { IconName } from './icon.tsx';

const PAGES: [to: string, label: string, icon: IconName][] = [
  ['/', 'Allenati', 'allenati'],
  ['/deputati', 'Deputati', 'deputati'],
  ['/emiciclo', 'Emiciclo', 'emiciclo'],
  ['/progressi', 'Progressi', 'progressi'],
  ['/novita', 'Novità', 'novita'],
];

export function Shell({ children }: { children: ComponentChildren }) {
  const playing = inTraining();
  useEffect(() => {
    if (__APP__) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        navigate('/amministrazione');
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  const { sounds } = settings.value;
  const isCurrent = (to: string) => path.value === to || (to === '/' && (path.value === '/allenamento' || path.value === '/selezione')) || (to === '/deputati' && path.value === '/gruppi');
  return (
    <div class="shell" data-playing={playing ? '' : undefined}>
      <div class="skiplinks"><a href="#contenuto">Vai al contenuto</a></div>
      <header class="it-header-wrapper">
        <div class="it-header-slim-wrapper">
          <div class="wrap"><p>Progetto indipendente, non è un sito della Camera</p></div>
        </div>
        <div class="it-header-center-wrapper">
          <div class="wrap">
            <div class="it-brand-wrapper">
              <a href={href('/')}>
                <Icon name="emiciclo" size="lg" />
                <span class="it-brand-text">
                  <span class="it-brand-title">ImparaDeputato</span>
                  <span class="it-brand-tagline">Riconosci i deputati e il loro posto in Aula</span>
                </span>
              </a>
            </div>
            <div class="tools">
              <button
                type="button" class="btn-icona" aria-label={sounds ? 'Togli i suoni' : 'Attiva i suoni'}
                onClick={() => (settings.value = { ...settings.value, sounds: !sounds })}
              >
                <Icon name={sounds ? 'suono' : 'muto'} />
              </button>
              <a class="btn-icona" href={href('/impostazioni')} aria-label="Impostazioni" aria-current={path.value === '/impostazioni' ? 'page' : undefined}><Icon name="impostazioni" /></a>
              {adminUser.value && <a class="btn-icona" href={href('/amministrazione')} aria-label="Amministrazione"><Icon name="lucchetto" /></a>}
            </div>
          </div>
        </div>
        <div class="it-header-navbar-wrapper">
          <nav class="wrap" aria-label="Principale">
            <ul class="navbar-nav">
              {PAGES.map(([to, label]) => (
                <li key={to} class="nav-item"><a class={`nav-link${isCurrent(to) ? ' active' : ''}`} href={href(to)} aria-current={isCurrent(to) ? 'page' : undefined}>{label}</a></li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="contenuto" tabIndex={-1}>{children}</main>
      {!playing && (dataset.value || loadError.value) && (
        <footer class="it-footer">
          <div class="it-footer-main"><div class="wrap">
          <p><strong>ImparaDeputato</strong></p>
          <Freshness />
          <p>
            Progetto didattico indipendente, non affiliato né approvato dalla Camera dei deputati. Dati: <a href="https://dati.camera.it">dati.camera.it</a> e <a href="https://www.camera.it/deputati/">camera.it</a>, licenza CC BY-SA. Foto: Camera dei deputati, <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/deed.it">CC BY-NC-ND 4.0</a>.
          </p>
          <p>Realizzato da Roberto Bastevole. Codice con licenza CC BY-SA 4.0. Interfaccia con <a href="https://italia.github.io/bootstrap-italia/">Bootstrap Italia</a>. <a href={href('/privacy')}>Privacy</a></p>
          </div></div>
        </footer>
      )}
      {!playing && (
        <nav class="bottom-nav" aria-label="Principale">
          <ul>
            {PAGES.map(([to, label, icon]) => (
              <li key={to}><a class={isCurrent(to) ? 'active' : ''} href={href(to)} aria-current={isCurrent(to) ? 'page' : undefined}><Icon name={icon} /><span class="bottom-nav-label">{label}</span></a></li>
            ))}
          </ul>
        </nav>
      )}
      <DeputyCard />
      <Guide />
      <InstallInstructions />
      {updateReady.value && !playing && (
        <div class="avviso-versione" role="status">
          <p>{__APP__ ? 'Ci sono dati e pagine nuovi.' : 'È pronta una nuova versione del sito.'}</p>
          <button type="button" class="btn btn-primary" onClick={() => updateReady.value?.()}>Aggiorna</button>
        </div>
      )}
      {outdatedApp.value && !playing && (
        <div class="avviso-versione" role="status">
          <p>Questa app è troppo vecchia per ricevere i nuovi dati.</p>
          <a class="btn btn-primary" href={appUrl.value}>Scarica la nuova</a>
        </div>
      )}
    </div>
  );
}
