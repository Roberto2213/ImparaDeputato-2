import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Percorso del sito: "/" su un dominio proprio, "/nome-repo/" su GitHub Pages. */
const base = `/${(process.env['BASE_PATH'] ?? '').replace(/^\/|\/$/g, '')}/`.replace('//', '/');

/** Pagine con un indirizzo proprio: GitHub Pages non sa reindirizzarle a index.html, quindi ognuna ha la sua copia. */
const ROUTES = ['allenamento', 'selezione', 'deputati', 'emiciclo', 'progressi', 'novita', 'impostazioni', 'amministrazione', '404'];

/** File serviti così come sono e necessari anche senza rete. */
const STATIC = ['manifest.webmanifest', 'icons/icona.svg', 'icons/icona-192.png', 'audio/inizio.mp3', 'audio/corretto.mp3', 'audio/sbagliato.mp3'];

const hash = (text: string | Uint8Array, format: 'base64' | 'hex' = 'hex') => createHash('sha256').update(text).digest(format);

/** Politica dei contenuti: solo script di questo sito, più quello in linea del tema riconosciuto dalla sua impronta. */
const contentPolicy = (): Plugin => ({
  name: 'politica-contenuti',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${hash(m[1]!, 'base64')}'`);
      const policy = [
        "default-src 'self'", `script-src 'self' ${inline.join(' ')}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: https:",
        "connect-src 'self' https://api.github.com", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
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

export default defineConfig({
  base,
  plugins: [contentPolicy(), offline()],
  // Su GitHub Actions è "proprietario/nome": l'area di amministrazione lo propone già compilato.
  define: { __REPOSITORY__: JSON.stringify(process.env['GITHUB_REPOSITORY'] ?? '') },
  // light-dark() resta com'è: la conversione per i browser vecchi non segue il tema scelto a mano.
  // Bootstrap Italia usa ancora @import: gli avvisi di Sass riguardano i suoi sorgenti, non i nostri.
  css: { preprocessorOptions: { scss: { loadPaths: ['node_modules/bootstrap-italia/src/scss'], quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'] } } },
  build: { target: 'es2022', cssTarget: ['chrome123', 'firefox120', 'safari17.5'], modulePreload: { polyfill: false } },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
