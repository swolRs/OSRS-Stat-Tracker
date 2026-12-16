// Service worker: lets the app install on phones and open offline.
// Network first (stats change often), cached copy when offline.
const CACHE = 'ost-v7';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/app.js', './js/data.js', './js/format.js', './js/chart.js', './js/theme.js', './js/theme-page.js', './js/fx.js', './js/pets.js',
  './lib/gains.js', './lib/hiscores.js', './lib/xp.js', './lib/records.js', './lib/milestones.js', './lib/goals.js', './lib/luck.js', './lib/droprates.js', './lib/ge.js', './js/ge.js', './lib/heatmap.js', './lib/wiki.js',
  './map.html', './js/map.js', './vendor/leaflet/leaflet.js', './vendor/leaflet/leaflet.css',
  './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // wiki images, Wise Old Man: straight to network
  // Always ask the server whether a file changed (cheap with ETags), so a
  // phone never keeps running an old stylesheet or script after an update.
  const fresh = e.request.mode === 'navigate'
    ? fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
    : fetch(e.request, { cache: 'no-cache' });
  e.respondWith(
    fresh
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          const key = url.pathname + (url.pathname.endsWith('.json') ? '' : url.search); // data files: one cached copy
          caches.open(CACHE).then((c) => c.put(key, copy));
        }
        return res;
      })
      .catch(() => caches.match(url.pathname.endsWith('.json') ? url.pathname : e.request).then((r) => r || caches.match('./index.html'))),
  );
});
