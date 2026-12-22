/**
 * Solo nell'app Android. L'app contiene il sito com'era quando è stata costruita; a ogni apertura guarda se
 * sul sito c'è una versione diversa (codice o dati), la scarica e la usa dall'avvio successivo.
 * Se una versione scaricata non riesce a partire, il componente nativo torna da solo a quella di prima.
 */
import { App } from '@capacitor/app';
import { SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { effect } from '@preact/signals';
import { updateSites } from '../../core/sites.ts';
import { dataset } from './data.ts';
import { startDevice } from './device.ts';
import { settings } from './store.ts';
import { closeTour, tourOpen } from './tour.ts';

interface Release {
  versione: string;
  /** Versione minima dell'app installata: cresce solo quando il sito usa funzioni native nuove. */
  guscio: number;
}
interface RemoteRelease extends Release {
  zip: string;
  sha256: string;
}
export type Outcome = { state: 'aggiornata' } | { state: 'pronta'; apply: () => void } | { state: 'app-vecchia' } | { state: 'non-scaricata'; code: string | undefined };

const getJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.json()) as T;
};

/** La versione scaricata, da attivare alla prossima apertura: mai da sola a metà di un allenamento. */
const READY = 'versione-pronta';

/** Vero se l'app sta ripartendo con la versione scaricata la volta scorsa. Ci prova una volta sola. */
async function openReady(): Promise<boolean> {
  const id = localStorage.getItem(READY);
  if (!id) return false;
  localStorage.removeItem(READY);
  try {
    if ((await CapacitorUpdater.current()).bundle.id === id) return false;
    await CapacitorUpdater.set({ id });
    return true;
  } catch {
    return false; // non c'è più, per esempio dopo aver installato un APK nuovo
  }
}

let running: Promise<Outcome> | null = null;

/** Più richieste insieme (avvio, ritorno all'app, pulsante) fanno un solo controllo. */
export const checkRelease = (): Promise<Outcome> => (running ??= findRelease().finally(() => (running = null)));

/** L'ultima versione pubblicata e il sito da cui arriva: il primo che risponde. */
async function latest(): Promise<[RemoteRelease, site: string]> {
  let problem: unknown;
  for (const site of updateSites(__SITE__)) {
    try {
      return [await getJson<RemoteRelease>(`${site}/app/versione.json`), site];
    } catch (error) {
      problem = error;
    }
  }
  throw problem;
}

async function findRelease(): Promise<Outcome> {
  const [installed, [remote, site]] = await Promise.all([getJson<Release>('/versione.json'), latest()]);
  if (installed.versione === remote.versione) return { state: 'aggiornata' };
  if (Number((await App.getInfo()).build) < remote.guscio) return { state: 'app-vecchia' };
  const { bundles } = await CapacitorUpdater.list();
  // Già provata e tornata indietro: riprovarla a ogni apertura darebbe solo avvii lenti.
  if (bundles.some((b) => b.version === remote.versione && b.status === 'error')) return { state: 'aggiornata' };
  let bundle = bundles.find((b) => b.version === remote.versione && (b.status === 'pending' || b.status === 'success'));
  if (!bundle) {
    try {
      bundle = await CapacitorUpdater.download({ url: `${site}/app/${remote.zip}`, version: remote.versione, checksum: remote.sha256 });
    } catch (error) {
      // Il sito risponde, è lo scaricamento del telefono a non andare: non va detto che manca la rete.
      return { state: 'non-scaricata', code: (error as { code?: string }).code };
    }
    localStorage.setItem(READY, bundle.id);
    const { bundle: current } = await CapacitorUpdater.current();
    for (const old of bundles) if (old.id !== current.id && old.id !== 'builtin') await CapacitorUpdater.delete({ id: old.id }).catch(() => { /* ci si riprova la prossima volta */ });
  }
  const { id } = bundle;
  return { state: 'pronta', apply: () => void CapacitorUpdater.set({ id }) };
}

export async function startNative(onOutcome: (outcome: Outcome) => void): Promise<void> {
  // Va fatto prima di notifyAppReady, che altrimenti direbbe buona la versione nuova senza averla vista partire.
  if (await openReady()) return;
  startDevice();
  // La versione è buona solo se è arrivata a mostrare i deputati.
  const stop = effect(() => {
    if (dataset.value) void CapacitorUpdater.notifyAppReady();
  });
  addEventListener('pagehide', stop, { once: true });
  // La barra in alto sta sempre sul blu della testata. Quella dei pulsanti segue il tema scelto, ma con i browser
  // di sistema precedenti al 140 la pagina non arriva fin lì sotto: resta il blu dell'app, con i pulsanti chiari.
  const edgeToEdge = Number(/Chrome\/(\d+)/.exec(navigator.userAgent)?.[1]) >= 140;
  effect(() => {
    const style = { sistema: SystemBarsStyle.Default, chiaro: SystemBarsStyle.Light, scuro: SystemBarsStyle.Dark }[settings.value.theme];
    void SystemBars.setStyle({ style: edgeToEdge ? style : SystemBarsStyle.Dark, bar: SystemBarType.NavigationBar });
  });
  void App.addListener('backButton', ({ canGoBack }) => (tourOpen.value ? closeTour() : canGoBack ? history.back() : void App.minimizeApp()));
  const check = () => void checkRelease().then(onOutcome, () => { /* senza rete si resta alla versione che c'è */ });
  void App.addListener('resume', check);
  check();
}

export const shareText = (text: string): Promise<void> =>
  Share.share({ text }).then(() => {}, () => { /* chiuso senza scegliere */ });

export const shareLink = (title: string, url: string): Promise<void> =>
  Share.share({ title, url }).then(() => {}, () => { /* chiuso senza scegliere */ });

/** Nelle app Android i file non si scaricano: si passano al menu Condividi. */
export async function shareFile(name: string, text: string): Promise<void> {
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title: name, files: [uri] }).catch(() => { /* chiuso senza scegliere */ });
}
