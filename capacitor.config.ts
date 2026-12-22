import type { CapacitorConfig } from '@capacitor/cli';

/** Sempre vero, tranne nella prova nell'emulatore, dove le versioni nuove arrivano da un server locale. */
const httpsOnly = !process.env['SITE_URL']?.startsWith('http://localhost');

const config: CapacitorConfig = {
  // Non va mai cambiato: per Android un identificativo diverso è un'altra app.
  appId: 'io.github.roberto2213.imparadeputato',
  appName: 'ImparaDeputato',
  webDir: 'dist-app',
  backgroundColor: '#0066cc',
  // Sotto questa versione del browser di sistema i colori non funzionano: si spiega come aggiornarlo.
  server: { errorPath: 'errore.html' },
  android: { minWebViewVersion: 123 },
  plugins: {
    LocalNotifications: { smallIcon: 'ic_stat', iconColor: '#0066cc' },
    SystemBars: { insetsHandling: 'css', style: 'DARK' },
    // Gli aggiornamenti arrivano solo dal nostro sito (src/app/state/native.ts): i server di Capgo restano spenti.
    CapacitorUpdater: { autoUpdate: 'off', updateUrl: '', statsUrl: '', channelUrl: '', appReadyTimeout: 15_000, autoDeleteFailed: false, httpsOnly },
  },
};

export default config;
