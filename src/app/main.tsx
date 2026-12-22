import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import './styles/bootstrap-italia.scss';
import './styles/main.css';
import { dataset, loadData, loadError, seatMap } from './state/data.ts';
import { startInstall } from './state/install.ts';
import { moveIn, moveOut } from './state/move.ts';
import { startOffline } from './state/offline.ts';
import { href, path, startRouter } from './state/router.ts';
import { Groups } from './pages/groups.tsx';
import { Home } from './pages/home.tsx';
import { Training } from './pages/training.tsx';
import { Deputies, Selection } from './pages/deputies.tsx';
import { Hemicycle } from './pages/hemicycle.tsx';
import { Privacy } from './pages/privacy.tsx';
import { ProgressPage } from './pages/progress.tsx';
import { News } from './pages/news.tsx';
import { Settings } from './pages/settings.tsx';
import { lazy } from './ui/lazy.tsx';
import { Shell } from './ui/shell.tsx';
import { fullTitle, PAGES } from '../core/pages.ts';
import type { PagePath } from '../core/pages.ts';
import type { ComponentType } from 'preact';

const ROUTES: Partial<Record<string, ComponentType>> = {
  '/': Home,
  '/allenamento': Training,
  '/selezione': Selection,
  '/deputati': Deputies,
  '/gruppi': Groups,
  '/emiciclo': Hemicycle,
  '/progressi': ProgressPage,
  '/novita': News,
  '/impostazioni': Settings,
  '/privacy': Privacy,
  // I dati si correggono dal sito: nell'app non serve, e chi la controlla per Google Play non potrebbe entrarci.
  ...(__APP__ ? {} : { '/amministrazione': lazy(() => import('./admin/admin.tsx')) }),
} satisfies Partial<Record<PagePath, ComponentType>>;

const NotFound = () => (
  <><h1>Questa pagina non esiste</h1><p>L'indirizzo potrebbe essere sbagliato. <a href={href('/')}>Vai agli allenamenti</a></p></>
);

function App() {
  const Page = ROUTES[path.value] ?? NotFound;
  const title = fullTitle(PAGES[Page === NotFound ? '/404' : (path.value as PagePath)]);
  useEffect(() => {
    document.title = title;
  }, [title]);
  if (loadError.value) {
    return (
      <Shell>
        <h1>I dati non si sono caricati</h1>
        <p>Controlla la connessione e riprova.</p>
        <button type="button" class="btn btn-primary" onClick={() => void loadData()}>Riprova</button>
      </Shell>
    );
  }
  return <Shell>{dataset.value && seatMap.value ? <Page key={path.value} /> : <p role="status" class="loading">Carico i deputati…</p>}</Shell>;
}

// Se sono appena arrivati i dati dal vecchio indirizzo la pagina riparte, e non c'è nulla da mostrare.
if (__APP__ || !(await moveIn())) {
  startRouter();
  if (!__APP__) startInstall();
  render(<App />, document.getElementById('app')!);
  void loadData();
  startOffline();
  if (!__APP__) void moveOut();
}
