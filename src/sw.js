/**
 * Uso senza rete. I segnaposto sono riempiti durante la compilazione (vite.config.ts).
 *  - Sito: salvato tutto insieme, una copia per versione.
 *  - Dati: si mostra subito la copia salvata e intanto si controlla se ce n'è una nuova.
 *  - Foto: salvate man mano che si vedono. Sono copie ridotte del sito; dalla Camera arrivano solo quelle che mancano.
 */
const APP = `sito-${'__VERSIONE__'}`;
const DATA = 'dati';
const PHOTOS = 'foto';
const FILES = [/* __FILE__ */];
const DATA_FILES = ['dati/deputati.json', 'dati/emiciclo.json', 'dati/novita.json', 'dati/verifica.json'];
const PHOTO_HOST = 'documenti.camera.it';
const COPY = /\/foto\/\d+\/(\w+)\.webp$/;
/** Nell'app Android i file del sito sono già sul telefono: qui restano solo le foto. */
const PHOTOS_ONLY = '__SOLO_FOTO__' === 'si';
const scope = self.registration.scope;

self.addEventListener('install', (event) => {
  if (PHOTOS_ONLY) return void self.skipWaiting();
  event.waitUntil((async () => {
    const app = await caches.open(APP);
    await app.addAll(FILES.map((file) => new Request(new URL(file, scope), { cache: 'reload' })));
    const data = await caches.open(DATA);
    for (const file of DATA_FILES) {
      const url = new URL(file, scope).href;
      if (!(await data.match(url))) await data.add(url).catch(() => {});
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('sito-') && name !== APP) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'attiva') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (url.hostname === PHOTO_HOST || COPY.test(url.pathname)) {
    if (request.destination === 'image') event.respondWith(photo(request));
  } else if (PHOTOS_ONLY) {
    // Alla rete, o ai file dentro l'app.
  } else if (url.href.startsWith(`${scope}dati/`)) {
    event.respondWith(freshData(event, url.origin + url.pathname));
  } else if (url.href.startsWith(scope)) {
    event.respondWith(appFile(request, url));
  }
});

async function appFile(request, url) {
  const app = await caches.open(APP);
  const saved = await app.match(request.mode === 'navigate' ? scope : url.origin + url.pathname);
  return saved ?? fetch(request);
}

async function freshData(event, url) {
  const cache = await caches.open(DATA);
  const saved = await cache.match(url);
  const update = fetch(url, { cache: 'no-cache' }).then(async (response) => {
    if (!response.ok) return response;
    const changed = saved && (await saved.clone().text()) !== (await response.clone().text());
    if (changed || !saved) await cache.put(url, response.clone());
    if (changed) for (const client of await self.clients.matchAll()) client.postMessage('dati-nuovi');
    return response;
  });
  if (!saved) return update;
  event.waitUntil(update.catch(() => {}));
  return saved.clone();
}

async function photo(request) {
  const cache = await caches.open(PHOTOS);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') await cache.put(request.url, response.clone()).catch(() => {});
  const id = response.ok && COPY.exec(request.url)?.[1];
  // La copia ridotta prende il posto dell'originale salvato dalle versioni precedenti, dieci volte più pesante.
  if (id) for (const old of await cache.keys()) if (old.url.includes(PHOTO_HOST) && old.url.endsWith(`/d${id}.jpg`)) await cache.delete(old);
  return response;
}
