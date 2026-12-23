// Keeps a copy of the app files, so the app also opens without signal.
// The network comes first: with a connection you always get the latest version.
// It also shows the rest-end notification.
const CACHE = 'forkout-files';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2',
  'icons/icon-180.png', 'icons/icon-192.png',
  'js/vendor/supabase.js', 'js/app.js', 'js/config.js', 'js/db.js', 'js/device.js', 'js/load-drawing.js', 'js/rest-alert.js', 'js/state.js', 'js/storage.js', 'js/ui.js', 'js/workout.js',
  'js/screens/exercises.js', 'js/screens/login.js', 'js/screens/programs.js', 'js/screens/today.js', 'js/screens/workout.js'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

let slowUntil = 0; // after one slow answer, use the copies for a while
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return; // Supabase is not cached
  event.respondWith(answer(event, request));
});

async function answer(event, request) {
  const cache = await caches.open(CACHE), copy = await cache.match(request, { ignoreSearch: true });
  const fresh = fetch(request.url, { cache: 'no-cache' }).then(response => {
    if (response.ok) event.waitUntil(cache.put(request.url, response.clone()));
    return response;
  });
  if (!copy) return fresh;
  if (Date.now() < slowUntil) { fresh.catch(() => {}); return copy; }
  const timeout = new Promise(resolve => setTimeout(resolve, 3000));
  const first = await Promise.race([fresh.catch(() => null), timeout]);
  if (first?.ok) return first;
  slowUntil = Date.now() + 20000;
  return copy;
}

// Rest-end notification, sent by the Edge Function "rest-alert".
self.addEventListener('push', event => {
  const { message = '' } = event.data?.json() ?? {};
  event.waitUntil(self.registration.showNotification('Recupero finito', { body: message, icon: 'icons/icon-192.png', tag: 'rest', renotify: true }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(([open]) => open ? open.focus() : self.clients.openWindow('./')));
});
