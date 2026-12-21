// Service worker: deja la app andando sin conexión.
const VERSION = 'stock-v8';
const APP = ['./', 'index.html', 'styles.css', 'app.js', 'pronostico.js', 'config.js', 'catalogo.json', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('googleusercontent.com')) return; // backend: siempre red
  const esFuente = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !esFuente) return;
  // primero la caché (rápido y offline), y se actualiza en segundo plano
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const enCache = await cache.match(e.request, { ignoreSearch: !esFuente });
    const deRed = fetch(e.request).then((r) => { if (r && (r.ok || r.type === 'opaque')) cache.put(e.request, r.clone()); return r; }).catch(() => enCache);
    return enCache || deRed;
  }));
});
