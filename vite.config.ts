import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { secure, SITE, updateSites } from './src/core/sites.ts';

/** Percorso del sito: "/" su un dominio proprio, "/nome-repo/" su GitHub Pages. */
const base = `/${(process.env['BASE_PATH'] ?? '').replace(/^\/|\/$/g, '')}/`.replace('//', '/');

/** Indirizzo pubblico del sito, da cui l'app Android prende le versioni nuove. */
const site = secure(process.env['SITE_URL'] || SITE);

/** Versione dell'app Android (versionCode in android/app/build.gradle) che il sito richiede: va alzata solo aggiungendo componenti nativi. */
const MIN_SHELL = 1;

/** Pagine con un indirizzo proprio: GitHub Pages non sa reindirizzarle a index.html, quindi ognuna ha la sua copia. */
const ROUTES = ['allenamento', 'selezione', 'deputati', 'gruppi', 'emiciclo', 'progressi', 'novita', 'impostazioni', 'privacy', 'amministrazione', '404'];

/** File serviti così come sono e necessari anche senza rete. */
const STATIC = ['manifest.webmanifest', 'icons/icona.svg', 'icons/icona-192.png', 'audio/inizio.mp3', 'audio/corretto.mp3', 'audio/sbagliato.mp3'];

const hash = (text: string | Uint8Array, format: 'base64' | 'hex' = 'hex') => createHash('sha256').update(text).digest(format);

/** Politica dei contenuti: solo script di questo sito, più quello in linea del tema riconosciuto dalla sua impronta. */
const contentPolicy = (app: boolean): Plugin => ({
  name: 'politica-contenuti',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${hash(m[1]!, 'base64')}'`);
      const policy = [
        "default-src 'self'", `script-src 'self' ${inline.join(' ')}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: https:",
        `connect-src 'self' ${app ? updateSites(site).map((s) => new URL(s).origin).join(' ') : `https://api.github.com ${SITE}`}`, "object-src 'none'", "base-uri 'none'", "form-action 'none'",
      ].join('; ');
      return html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${policy}">`);
    },
  },
});

/** Copie delle pagine e service worker con l'elenco esatto dei file: la versione cambia da sola quando cambia un file. */
const offline = (): Plugin => ({
  name: 'uso-senza-rete',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const index = bundle['index.html'];
    if (index?.type !== 'asset') throw new Error('index.html non generato');
    for (const route of ROUTES) this.emitFile({ type: 'asset', fileName: `${route}.html`, source: index.source });
    const built = Object.values(bundle).filter((f) => f.fileName !== 'index.html' && !f.fileName.endsWith('.map'));
    const contents = [index.source, ...built.map((f) => f.fileName), ...STATIC.map((f) => hash(readFileSync(`public/${f}`)))].join('\n');
    const worker = readFileSync('src/sw.js', 'utf8')
      .replace("'__VERSIONE__'", JSON.stringify(hash(contents).slice(0, 12)))
      .replace('[/* __FILE__ */]', JSON.stringify(['./', ...built.map((f) => f.fileName), ...STATIC]));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker });
  },
});

/** Per l'app Android: service worker per le sole foto e impronta della versione, calcolata su tutti i file. */
const androidApp = (): Plugin => ({
  name: 'app-android',
  apply: 'build',
  enforce: 'post',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync('src/sw.js', 'utf8').replace('__SOLO_FOTO__', 'si') });
    this.emitFile({ type: 'asset', fileName: 'errore.html', source: readFileSync('app/errore.html') });
  },
  closeBundle() {
    // Le foto si prendono dal sito: nel pacchetto peserebbero su ogni aggiornamento dell'app.
    rmSync('dist-app/foto', { recursive: true, force: true });
    const files = readdirSync('dist-app', { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && f.name !== 'versione.json').map((f) => `${f.parentPath}/${f.name}`).sort();
    const version = hash(files.map((f) => `${f} ${hash(readFileSync(f))}`).join('\n')).slice(0, 12);
    writeFileSync('dist-app/versione.json', JSON.stringify({ versione: version, guscio: MIN_SHELL }));
  },
});

export default defineConfig(({ mode }) => ({
  base: mode === 'app' ? '/' : base,
  plugins: mode === 'app' ? [contentPolicy(true), androidApp()] : [contentPolicy(false), offline()],
  // Su GitHub Actions è "proprietario/nome": l'area di amministrazione lo propone già compilato.
  define: {
    __REPOSITORY__: JSON.stringify(process.env['GITHUB_REPOSITORY'] ?? ''),
    __APP__: String(mode === 'app'),
    __SITE__: JSON.stringify(site),
  },
  // light-dark() resta com'è: la conversione per i browser vecchi non segue il tema scelto a mano.
  // Bootstrap Italia usa ancora @import: gli avvisi di Sass riguardano i suoi sorgenti, non i nostri.
  css: { preprocessorOptions: { scss: { loadPaths: ['node_modules/bootstrap-italia/src/scss'], quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'] } } },
  build: { outDir: mode === 'app' ? 'dist-app' : 'dist', target: 'es2022', cssTarget: ['chrome123', 'firefox120', 'safari17.5'], modulePreload: { polyfill: false } },
  test: { include: ['tests/unit/**/*.test.ts'] },
}));
