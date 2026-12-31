// C_A Launcher web service worker (scope: site/).
// Offline only for OUR files: navigations and shell assets are
// NETWORK-FIRST (fresh page/i18n always wins online), cache is the
// offline fallback. Cross-origin requests (CheerpJ CDN, Minotar
// skins, server-status API) and non-GET go straight to the network
// and are never cached; user JARs are never touched or stored.
const CACHE = 'ca-launcher-web-v3-pwa';
const CACHE_PREFIX = 'ca-launcher-web-';
const FILES = ['./index.html', './demo.html', './browser.html', './offline.html',
  './manifest.webmanifest', './assets/style.css', './assets/voxel.js',
  './assets/cheerpj-exp.js', './assets/icon.svg', './assets/icon-maskable.svg',
  './assets/i18n.js', './assets/festas.js', './assets/pwa.js'];
const CACHEABLE = new Set(FILES.map((f) => new URL(f, self.registration.scope).pathname));

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE)
    .then((c) => Promise.allSettled(
      FILES.map((f) => c.add(new Request(f, { cache: 'reload' })))))
    .then(() => self.skipWaiting())));

self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys()
    .then((ks) => Promise.all(ks
      .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE)
      .map((k) => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // externo: rede direta
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(async () =>
      (await caches.match(request, { ignoreSearch: true })) ||
      (await caches.match('./index.html', { ignoreSearch: true })) ||
      caches.match('./offline.html', { ignoreSearch: true })));
    return;
  }
  if (!CACHEABLE.has(url.pathname)) return;
  e.respondWith(fetch(request)
    .then((response) => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((c) => c.put(request, copy));
      }
      return response;
    })
    .catch(() => caches.match(request, { ignoreSearch: true })));
});
