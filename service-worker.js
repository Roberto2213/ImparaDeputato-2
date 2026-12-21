// Incrementa la versione a ogni modifica di questo file: le vecchie cache dell'app vengono eliminate.
// La cache delle foto NON dipende dalla versione, così le foto scaricate per l'offline restano.
const APP_CACHE = 'impara-deputato-app-v8';
const PHOTO_CACHE = 'impara-deputato-photos';

const APP_SHELL = [
  '/',
  '/emiciclo',
  '/static/vendor/bootstrap-italia/css/bootstrap-italia.min.css',
  '/static/training_styles.css',
  '/static/institutional.css',
  '/static/vendor/bootstrap-italia/svg/sprites.svg',
  '/static/vendor/bootstrap-italia/fonts/Titillium_Web/titillium-web-v10-latin-ext_latin-regular.woff2',
  '/static/vendor/bootstrap-italia/fonts/Titillium_Web/titillium-web-v10-latin-ext_latin-600.woff2',
  '/static/vendor/bootstrap-italia/fonts/Titillium_Web/titillium-web-v10-latin-ext_latin-700.woff2',
  '/static/training_logic.js',
  '/static/manifest.json',
  '/static/seggi.json',
  '/static/vendor/panzoom.min.js',
  '/static/audio/correct.wav',
  '/static/audio/incorrect.wav',
  '/static/audio/round_start.wav',
  '/static/icons/icon-192x192.png'
];

const PHOTO_HOSTS = ['documenti.camera.it'];
const CDN_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(APP_CACHE)
      // un singolo file mancante non deve bloccare l'installazione
      .then(cache => Promise.allSettled(APP_SHELL.map(url => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(
        names.filter(n => n !== APP_CACHE && n !== PHOTO_CACHE).map(n => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

// Il parametro anti-cache "t" non deve creare una voce di cache nuova a ogni richiesta.
function cacheKey(request) {
  const url = new URL(request.url);
  url.searchParams.delete('t');
  return url.toString();
}

async function networkFirst(request) {
  const cache = await caches.open(APP_CACHE);
  const key = cacheKey(request);
  try {
    const response = await fetch(request);
    // 206 (risposte parziali, es. audio) non è memorizzabile: cache.put lancerebbe un errore.
    if (response.status === 200) cache.put(key, response.clone()).catch(() => {});
    return response;
  } catch (err) {
    const cached = await cache.match(key) || await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const home = await cache.match('/');
      if (home) return home;
    }
    throw err;
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: true });
  const network = fetch(request)
    .then(response => {
      if (response.status === 200 || response.type === 'opaque') cache.put(request, response.clone()).catch(() => {});
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request.url);
  if (cached) return cached;
  // Prima in modalità CORS: le risposte "opache" vengono contate dal browser con ~7 MB l'una
  // e con 400 foto saturano la quota. Se il server non invia gli header CORS si ripiega sulla richiesta originale.
  let response;
  try {
    response = await fetch(request.url, { mode: 'cors' });
  } catch (e) {
    response = await fetch(request);
  }
  // Le foto della Camera arrivano come risposte "opache" (cross-origin senza CORS): vanno salvate comunque.
  if (response.status === 200 || response.type === 'opaque') cache.put(request.url, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (PHOTO_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(request, PHOTO_CACHE));
    return;
  }
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(request, APP_CACHE));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Stato di login e operazioni GodMode non vanno mai servite dalla cache
  if (url.pathname.startsWith('/api/godmode')) return;

  // File dell'app e dati (modificabili da GodMode): sempre dalla rete se online,
  // così ogni aggiornamento è visibile subito; la cache serve solo offline.
  event.respondWith(networkFirst(request));
});
