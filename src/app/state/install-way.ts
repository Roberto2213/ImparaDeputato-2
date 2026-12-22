/** Come si installa: con la finestra del browser, a mano seguendo le istruzioni, oppure non si può. */
export type InstallWay = 'finestra' | 'iphone' | 'mac' | 'firefox-android' | 'chromium' | 'nessuno';

interface Browser {
  agent: string;
  touchPoints: number;
  /** Il browser sa aprire da solo la finestra di installazione (Chrome, Edge, Samsung Internet…). */
  canPrompt: boolean;
}

/** Senza un segnale del browser, l'unico modo di dare le istruzioni giuste è riconoscerlo dal nome. */
export function manualWay({ agent, touchPoints, canPrompt }: Browser): Exclude<InstallWay, 'finestra'> {
  // L'iPad si presenta come un Mac, ma ha lo schermo che si tocca.
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touchPoints > 1)) return 'iphone';
  if (canPrompt) return 'chromium';
  if (/Android/.test(agent) && /Firefox/.test(agent)) return 'firefox-android';
  if (/Macintosh/.test(agent) && /Version\/(1[7-9]|[2-9]\d)[\d.]* Safari/.test(agent)) return 'mac';
  return 'nessuno';
}
