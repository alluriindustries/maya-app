// Offline support: the app's own files are cached so MAYA opens with no network. Data lives in IndexedDB.
// GitHub API calls are never cached. A new VERSION replaces the cache on the next launch.
const VERSION = 'maya-pwa-0.11.2';
const FILES = ['./', 'index.html', 'app.js', 'app.css', 'local-api.mjs', 'logic.mjs', 'phone-sync.mjs', 'sync-core.mjs', 'db.mjs', 'version.mjs', 'sounds.mjs', 'ledger.mjs', 'nutrition.js', 'health.mjs', 'barcode.mjs', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // GitHub API: straight to network
  // Network first (so updates arrive), falling back to the cached copy when offline.
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
