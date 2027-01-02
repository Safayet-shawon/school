/*
 * Keeps one thing: the page that says there is no connection. Pages of the school, records, fees
 * and answers of the API are never stored, so nothing about anybody stays on a shared device.
 * tests/unit/pwa.test.ts holds this file to that.
 */
const cacheName = 'zerosoft26-offline-1';
const offlinePage = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.add(new Request(offlinePage, { cache: 'reload', credentials: 'omit' })),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((names) =>
          Promise.all(
            names.filter((name) => name !== cacheName).map((name) => caches.delete(name)),
          ),
        ),
      // The page is asked for while this file starts, so opening a page takes no longer than before.
      self.registration.navigationPreload?.enable(),
    ]),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Everything except opening a page goes to the network as if this file did not exist.
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  event.respondWith(
    (async () => {
      try {
        return (await event.preloadResponse) ?? (await fetch(request));
      } catch {
        return (await caches.match(offlinePage)) ?? Response.error();
      }
    })(),
  );
});
