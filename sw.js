// Only cache SkateTree's own files. Progress stays in local storage.
const cacheName = 'skatetree-offline-v1';
const assets = [
  './', 'app.js', 'game.js', 'style.css', 'icons.svg', 'deck.svg',
  'fonts/archivo.woff2', 'fonts/barlow-condensed.woff2',
  'icon.svg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest',
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = ''; // All <use> references share the same cached SVG file.
  if (url.href === new URL('index.html', self.registration.scope).href) url.href = assets[0];
  if (!assets.includes(url.href)) return;

  // Prefer GitHub Pages on reload, and keep the last good response for the park.
  const network = fetch(event.request);
  const cached = () => caches.match(url.href, { cacheName });
  event.respondWith(network.then(async response => {
    return response.ok ? response : (await cached()) || response;
  }, cached));
  event.waitUntil(network.then(response => {
    if (!response.ok || response.redirected) return;
    const copy = response.clone();
    return caches.open(cacheName).then(cache => cache.put(url.href, copy));
  }).catch(() => {}));
});
