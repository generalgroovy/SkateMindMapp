// Bump the version whenever any shipped file changes. Cache Storage is
// shared by every site on this origin, including other GitHub Pages apps.
const prefix = 'skatetree-offline:' + self.registration.scope + ':v';
const cacheName = prefix + '5';
const assets = [
  './', 'app.js', 'game.js', 'routes.js', 'rewards.js', 'lines.js', 'style.css', 'icons.svg', 'deck.svg',
  'park.js', 'decks.js', 'profile.js', 'sessions.js', 'journal.js', 'skate.js', 'skate.css', 'practice.css',
  'fonts/archivo.woff2', 'fonts/barlow-condensed.woff2',
  'icon.svg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest',
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  // Re-fetch the entire release, bypassing stale HTTP cache entries.
  // A failed request rejects the install and leaves the active worker intact.
  const requests = assets.map(url => new Request(url, { cache: 'reload', redirect: 'error' }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)));
});

async function removeOldCaches() {
  for (const name of await caches.keys()) {
    if (name === 'skatetree-offline-v1') {
      // The old unscoped cache may also contain a second SkateTree install.
      const legacy = await caches.open(name);
      if ((await legacy.keys()).every(request => assets.includes(request.url))) await caches.delete(name);
    } else if (name.startsWith(prefix) && name !== cacheName) {
      await caches.delete(name);
    }
  }
}

self.addEventListener('activate', event => {
  // Let existing tabs finish with their worker before retiring its cache.
  event.waitUntil(removeOldCaches().then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = ''; // All <use> references share the same cached SVG file.
  if (url.href === new URL('index.html', self.registration.scope).href) url.href = assets[0];
  if (!assets.includes(url.href)) return;

  // Never update a single file in place. If storage was evicted, try online.
  event.respondWith(caches.match(url.href, { cacheName })
    .catch(() => undefined)
    .then(cached => cached || fetch(event.request)));
});
